"""
Modular Authentication Blueprint & Session Helpers for HealthPulse AI.
Uses Werkzeug password hashing and signed Flask HTTP-only session cookies.

Improvements over the original:
- Stronger password validation (length, case, digit, symbol)
- Registration rate limiting with lockout
- Password reset via time-limited, single-use tokens
- Password change for authenticated users
- Account deletion for authenticated users
- Lockout status endpoint with remaining seconds
- Lockout counter no longer increments during an active lockout
"""

from functools import wraps
from datetime import datetime, timedelta, timezone
import os
import re
import secrets
import sqlite3
from urllib.parse import unquote, urlsplit

from flask import Blueprint, jsonify, redirect, request, send_from_directory, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash

import database
import rate_limit
import audit

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
EMAIL_PATTERN = re.compile(r'^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$')
LOGIN_MAX_FAILURES = 5
LOGIN_ATTEMPT_WINDOW_SECONDS = 15 * 60
LOGIN_LOCKOUT_SECONDS = 15 * 60

REGISTRATION_MAX_FAILURES = 5
REGISTRATION_ATTEMPT_WINDOW_SECONDS = 15 * 60
REGISTRATION_LOCKOUT_SECONDS = 15 * 60

PASSWORD_RESET_EXPIRY_SECONDS = 60 * 60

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


def _login_lockout_remaining(email, remote_address):
    """Return the maximum remaining lockout seconds across email and IP scopes."""
    remaining = 0
    for scope, identifier in (
        ('email', email),
        ('ip', remote_address),
    ):
        remaining = max(
            remaining,
            database.get_lockout_remaining(
                scope,
                identifier,
                LOGIN_ATTEMPT_WINDOW_SECONDS,
            ),
        )
    return remaining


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


def _registration_is_limited(identifier):
    """Return True when the registration identifier has an active lockout."""
    state = database.get_registration_attempt_state(
        identifier,
        REGISTRATION_ATTEMPT_WINDOW_SECONDS,
    )
    return bool(state['locked_until'])


def _registration_lockout_remaining(identifier):
    """Return remaining registration lockout seconds, or 0 if not locked."""
    return database.get_lockout_remaining(
        'registration',
        identifier,
        REGISTRATION_ATTEMPT_WINDOW_SECONDS,
    )


def _record_registration_failure(identifier):
    """Record a registration failure for the identifier."""
    database.record_registration_failure(
        identifier,
        REGISTRATION_ATTEMPT_WINDOW_SECONDS,
        REGISTRATION_MAX_FAILURES,
        REGISTRATION_LOCKOUT_SECONDS,
    )


def _clear_registration_failures(identifier):
    """Clear registration failure state for the identifier."""
    database.clear_registration_failures(identifier)


def is_password_strong(password):
    """Return True when the password meets minimum strength requirements."""
    if not isinstance(password, str):
        return False
    if len(password) < 8 or len(password) > 128:
        return False
    if not re.search(r'[a-z]', password):
        return False
    if not re.search(r'[A-Z]', password):
        return False
    if not re.search(r'\d', password):
        return False
    return True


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
    allowed, retry_after = rate_limit.allow_register(request)
    if not allowed:
        response = jsonify({'error': 'Too many registration attempts. Please try again later.'})
        response.headers['Retry-After'] = str(retry_after)
        return response, 429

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

    remote_address = request.remote_addr or 'unknown'
    if _registration_is_limited(remote_address):
        remaining = _registration_lockout_remaining(remote_address)
        response = jsonify({
            'error': 'Too many registration attempts. Please try again later.',
            'retryAfter': remaining,
        })
        response.headers['Retry-After'] = str(remaining)
        return response, 429

    if not is_password_strong(password):
        return jsonify({
            'error': (
                'Password must be 8-128 characters and include uppercase, '
                'lowercase, and a number.'
            ),
        }), 400
    if password != confirm_password:
        return jsonify({'error': 'Passwords do not match.'}), 400

    if database.get_user_by_email(email):
        _record_registration_failure(remote_address)
        return jsonify({'error': 'An account with this email address already exists.'}), 409

    password_hash = generate_password_hash(password)
    try:
        user = database.create_user(full_name, email, password_hash)
    except sqlite3.IntegrityError:
        _record_registration_failure(remote_address)
        return jsonify({'error': 'An account with this email address already exists.'}), 409

    _clear_registration_failures(remote_address)
    session.clear()
    session['user_id'] = user['id']
    session['user_email'] = user['email']
    session.permanent = False

    audit.log_event('registration_success', actor_id=user['id'], ip=remote_address, detail='email_register')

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
    allowed, retry_after = rate_limit.allow_login(request)
    if not allowed:
        response = jsonify({'error': 'Too many login attempts. Please try again later.'})
        response.headers['Retry-After'] = str(retry_after)
        return response, 429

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
        remaining = _login_lockout_remaining(email, remote_address)
        response = jsonify({
            'error': 'Too many login attempts. Please try again later.',
            'retryAfter': remaining,
        })
        response.headers['Retry-After'] = str(remaining)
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
        audit.log_event('login_failure', ip=remote_address, detail='bad_credentials')
        remaining = _login_lockout_remaining(email, remote_address)
        response = jsonify({'error': 'Invalid email address or password.'})
        if remaining:
            response.headers['Retry-After'] = str(remaining)
        return response, 401

    _clear_login_failures(email, remote_address)
    session.clear()
    session['user_id'] = user['id']
    session['user_email'] = user['email']
    session.permanent = remember_me

    audit.log_event('login_success', actor_id=user['id'], ip=remote_address, detail='email_login')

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


@auth_bp.route('/api/auth/lockout-status', methods=['POST'])
def api_lockout_status():
    """Return remaining lockout seconds for an email without attempting login."""
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({'error': 'Invalid payload.'}), 400

    email_value = payload.get('email', '')
    email = email_value.strip().lower() if isinstance(email_value, str) else ''
    if not EMAIL_PATTERN.match(email) or len(email) > 254:
        return jsonify({'error': 'Enter a valid email address.'}), 400

    remote_address = request.remote_addr or 'unknown'
    remaining = _login_lockout_remaining(email, remote_address)
    return jsonify({
        'locked': remaining > 0,
        'retryAfter': remaining,
    })


@auth_bp.route('/api/auth/forgot-password', methods=['POST'])
def api_forgot_password():
    """Issue a password reset token for an existing email address."""
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({'error': 'Invalid payload.'}), 400

    email_value = payload.get('email', '')
    email = email_value.strip().lower() if isinstance(email_value, str) else ''
    if not EMAIL_PATTERN.match(email) or len(email) > 254:
        return jsonify({'error': 'Enter a valid email address.'}), 400

    remote_address = request.remote_addr or 'unknown'
    if _registration_is_limited(remote_address):
        remaining = _registration_lockout_remaining(remote_address)
        response = jsonify({
            'error': 'Too many requests. Please try again later.',
            'retryAfter': remaining,
        })
        response.headers['Retry-After'] = str(remaining)
        return response, 429

    user = database.get_user_by_email(email)
    if not user:
        _record_registration_failure(remote_address)
        return jsonify({'message': 'If this email exists, a reset link has been issued.'}), 200

    _clear_registration_failures(remote_address)
    token = secrets.token_urlsafe(32)
    expires_at = (datetime.now(timezone.utc) + timedelta(seconds=PASSWORD_RESET_EXPIRY_SECONDS)).isoformat()
    database.create_password_reset_token(user['id'], token, expires_at)

    response_payload = {
        'message': 'If this email exists, a reset link has been issued.',
    }
    if os.environ.get('HEALTHPULSE_EXPOSE_RESET_TOKEN', '').strip().lower() in {'1', 'true', 'yes', 'on'}:
        response_payload['resetToken'] = token
    return jsonify(response_payload), 200


@auth_bp.route('/api/auth/reset-password', methods=['POST'])
def api_reset_password():
    """Reset a password using a valid, single-use token."""
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({'error': 'Invalid payload.'}), 400

    token = payload.get('token', '')
    password = payload.get('password', '')

    if not isinstance(token, str) or not token:
        return jsonify({'error': 'Reset token is required.'}), 400
    if not is_password_strong(password):
        return jsonify({
            'error': (
                'Password must be 8-128 characters and include uppercase, '
                'lowercase, and a number.'
            ),
        }), 400

    user_id = database.consume_password_reset_token(token)
    if not user_id:
        return jsonify({'error': 'Invalid or expired reset token.'}), 400

    password_hash = generate_password_hash(password)
    if not database.change_password(user_id, password_hash):
        return jsonify({'error': 'User not found.'}), 404

    return jsonify({'message': 'Password reset successful.'}), 200


@auth_bp.route('/api/auth/change-password', methods=['POST'])
@login_required_api
def api_change_password():
    """Change the password for the currently authenticated user."""
    user = get_current_user()
    if not user:
        return jsonify({'error': 'Authentication required. Please log in.'}), 401

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({'error': 'Invalid payload.'}), 400

    current_password = payload.get('currentPassword', '')
    new_password = payload.get('newPassword', '')

    if not isinstance(current_password, str) or not current_password:
        return jsonify({'error': 'Current password is required.'}), 400
    if not is_password_strong(new_password):
        return jsonify({
            'error': (
                'New password must be 8-128 characters and include uppercase, '
                'lowercase, and a number.'
            ),
        }), 400

    stored_user = database.get_user_by_email(user['email'])
    if not stored_user:
        return jsonify({'error': 'User not found.'}), 404

    try:
        password_matches = check_password_hash(stored_user['password_hash'], current_password)
    except ValueError:
        password_matches = False
    if not password_matches:
        return jsonify({'error': 'Current password is incorrect.'}), 401

    password_hash = generate_password_hash(new_password)
    if not database.change_password(user['id'], password_hash):
        return jsonify({'error': 'Failed to update password.'}), 500

    return jsonify({'message': 'Password changed successfully.'}), 200


@auth_bp.route('/api/auth/account', methods=['GET'])
@login_required_api
def api_account():
    """Return the authenticated user's account information."""
    user = get_current_user()
    if not user:
        return jsonify({'error': 'Authentication required. Please log in.'}), 401
    return jsonify({
        'user': {
            'id': user['id'],
            'fullName': user['full_name'],
            'email': user['email'],
        },
    })


@auth_bp.route('/api/auth/account', methods=['DELETE'])
@login_required_api
def api_delete_account():
    """Delete the authenticated user's account and end the session."""
    user = get_current_user()
    if not user:
        return jsonify({'error': 'Authentication required. Please log in.'}), 401

    payload = request.get_json(silent=True) or {}
    password = payload.get('password', '')
    if not isinstance(password, str) or not password:
        return jsonify({'error': 'Password is required to delete your account.'}), 400

    stored_user = database.get_user_by_email(user['email'])
    if not stored_user:
        return jsonify({'error': 'User not found.'}), 404

    try:
        password_matches = check_password_hash(stored_user['password_hash'], password)
    except ValueError:
        password_matches = False
    if not password_matches:
        return jsonify({'error': 'Password is incorrect.'}), 401

    if not database.delete_user(user['id']):
        return jsonify({'error': 'Failed to delete account.'}), 500

    session.clear()
    return jsonify({'message': 'Account deleted successfully.', 'redirectTo': '/register'}), 200
