"""
Modular Authentication Blueprint & Session Helpers for HealthPulse AI.
Uses Werkzeug password hashing and signed Flask HTTP-only session cookies.
"""

from functools import wraps
import os
import re
import sqlite3
from urllib.parse import unquote, urlsplit

from flask import Blueprint, jsonify, redirect, request, send_from_directory, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash

import database

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
EMAIL_PATTERN = re.compile(r'^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$')
LOGIN_MAX_FAILURES = 5
LOGIN_ATTEMPT_WINDOW_SECONDS = 15 * 60
LOGIN_LOCKOUT_SECONDS = 15 * 60

auth_bp = Blueprint('auth', __name__)


def _safe_next_url(candidate):
    """Allow only local relative redirect targets to prevent open redirects."""
    if not isinstance(candidate, str) or not candidate.strip():
        return '/'
    candidate = candidate.strip()
    if (
        '\\' in candidate
        or any(ord(character) < 32 or ord(character) == 127 for character in candidate)
    ):
        return '/'
    decoded_candidate = unquote(candidate)
    if (
        '\\' in decoded_candidate
        or decoded_candidate.startswith('//')
        or any(
            ord(character) < 32 or ord(character) == 127
            for character in decoded_candidate
        )
    ):
        return '/'
    parsed = urlsplit(decoded_candidate)
    if (
        parsed.scheme
        or parsed.netloc
        or not parsed.path.startswith('/')
        or parsed.path.startswith('//')
    ):
        return '/'
    if parsed.path in ('/login', '/register'):
        return '/'
    return parsed.path + (f'?{parsed.query}' if parsed.query else '')


def _login_is_limited(email, remote_address):
    """Return True when the email or remote address has an active lockout."""
    for scope, identifier in (
        ('email', email),
        ('ip', remote_address),
    ):
        state = database.get_login_attempt_state(
            scope,
            identifier,
            LOGIN_ATTEMPT_WINDOW_SECONDS,
        )
        if state['locked_until']:
            return True
    return False


def _record_login_failure(email, remote_address):
    """Record failures for both the account and source address."""
    for scope, identifier in (
        ('email', email),
        ('ip', remote_address),
    ):
        database.record_login_failure(
            scope,
            identifier,
            LOGIN_ATTEMPT_WINDOW_SECONDS,
            LOGIN_MAX_FAILURES,
            LOGIN_LOCKOUT_SECONDS,
        )


def _clear_login_failures(email, remote_address):
    """Clear failure counters after a successful login."""
    for scope, identifier in (
        ('email', email),
        ('ip', remote_address),
    ):
        database.clear_login_failures(scope, identifier)


def get_current_user():
    """Return the currently authenticated user dict or None."""
    user_id = session.get('user_id')
    if not user_id:
        return None
    user = database.get_user_by_id(user_id)
    if not user:
        session.clear()
        return None
    return user


def login_required_page(view):
    """Redirect unauthenticated HTML page requests to /login."""
    @wraps(view)
    def wrapped(*args, **kwargs):
        if not get_current_user():
            next_target = request.full_path.rstrip('?') if request.query_string else request.path
            return redirect(url_for('auth.login_page', next=_safe_next_url(next_target)))
        return view(*args, **kwargs)
    return wrapped


def login_required_api(view):
    """Return HTTP 401 JSON for unauthenticated protected API requests."""
    @wraps(view)
    def wrapped(*args, **kwargs):
        if not get_current_user():
            return jsonify({'error': 'Authentication required. Please log in.'}), 401
        return view(*args, **kwargs)
    return wrapped


@auth_bp.route('/login', methods=['GET'])
def login_page():
    if get_current_user():
        return redirect(_safe_next_url(request.args.get('next')))
    return send_from_directory(BASE_DIR, 'login.html')


@auth_bp.route('/register', methods=['GET'])
def register_page():
    if get_current_user():
        return redirect('/')
    return send_from_directory(BASE_DIR, 'register.html')


@auth_bp.route('/logout', methods=['GET'])
def logout_redirect():
    session.clear()
    return redirect(url_for('auth.login_page'))


@auth_bp.route('/api/auth/me', methods=['GET'])
def auth_me():
    user = get_current_user()
    if not user:
        return jsonify({'authenticated': False, 'user': None}), 401
    return jsonify({
        'authenticated': True,
        'user': {
            'id': user['id'],
            'fullName': user['full_name'],
            'email': user['email'],
        },
    })


@auth_bp.route('/api/auth/register', methods=['POST'])
def api_register():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({'error': 'Invalid registration payload.'}), 400

    full_name_value = payload.get('fullName', '')
    email_value = payload.get('email', '')
    full_name = full_name_value.strip() if isinstance(full_name_value, str) else ''
    email = email_value.strip().lower() if isinstance(email_value, str) else ''
    password = payload.get('password', '')
    confirm_password = payload.get('confirmPassword', '')

    if len(full_name) < 2 or len(full_name) > 100:
        return jsonify({'error': 'Full name must be between 2 and 100 characters.'}), 400
    if not EMAIL_PATTERN.match(email) or len(email) > 254:
        return jsonify({'error': 'Enter a valid email address.'}), 400
    if not isinstance(password, str) or len(password) < 8 or len(password) > 128:
        return jsonify({'error': 'Password must be between 8 and 128 characters.'}), 400
    if not (re.search(r'[A-Za-z]', password) and re.search(r'\d', password)):
        return jsonify({'error': 'Password must include at least one letter and one number.'}), 400
    if password != confirm_password:
        return jsonify({'error': 'Passwords do not match.'}), 400

    if database.get_user_by_email(email):
        return jsonify({'error': 'An account with this email address already exists.'}), 409

    password_hash = generate_password_hash(password)
    try:
        user = database.create_user(full_name, email, password_hash)
    except sqlite3.IntegrityError:
        return jsonify({'error': 'An account with this email address already exists.'}), 409

    session.clear()
    session['user_id'] = user['id']
    session['user_email'] = user['email']
    session.permanent = False

    return jsonify({
        'message': 'Registration successful.',
        'user': {
            'id': user['id'],
            'fullName': user['full_name'],
            'email': user['email'],
        },
        'redirectTo': '/',
    }), 201


@auth_bp.route('/api/auth/login', methods=['POST'])
def api_login():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({'error': 'Invalid login payload.'}), 400

    email_value = payload.get('email', '')
    email = email_value.strip().lower() if isinstance(email_value, str) else ''
    password = payload.get('password', '')
    remember_me = payload.get('rememberMe', False)

    if not EMAIL_PATTERN.match(email) or len(email) > 254:
        return jsonify({'error': 'Enter a valid email address.'}), 400
    if not isinstance(password, str) or not password or len(password) > 128:
        return jsonify({'error': 'Enter your password.'}), 400
    if not isinstance(remember_me, bool):
        return jsonify({'error': 'Remember-me preference must be true or false.'}), 400

    remote_address = request.remote_addr or 'unknown'
    if _login_is_limited(email, remote_address):
        response = jsonify({'error': 'Too many login attempts. Please try again later.'})
        response.headers['Retry-After'] = str(LOGIN_LOCKOUT_SECONDS)
        return response, 429

    user = database.get_user_by_email(email)
    if not user:
        _record_login_failure(email, remote_address)
        return jsonify({'error': 'Invalid email address or password.'}), 401

    try:
        password_matches = check_password_hash(user['password_hash'], password)
    except ValueError:
        password_matches = False
    if not password_matches:
        _record_login_failure(email, remote_address)
        return jsonify({'error': 'Invalid email address or password.'}), 401

    _clear_login_failures(email, remote_address)
    session.clear()
    session['user_id'] = user['id']
    session['user_email'] = user['email']
    session.permanent = remember_me

    next_url = _safe_next_url(payload.get('next'))
    return jsonify({
        'message': 'Login successful.',
        'user': {
            'id': user['id'],
            'fullName': user['full_name'],
            'email': user['email'],
        },
        'redirectTo': next_url,
    })


@auth_bp.route('/api/auth/logout', methods=['POST'])
def api_logout():
    session.clear()
    return jsonify({'message': 'Logged out successfully.', 'redirectTo': '/login'})
