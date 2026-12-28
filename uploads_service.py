"""
Secure Medical Document Upload, Validation, Storage, and Text Extraction Service.
Files are stored privately outside static web roots and accessed only by their owner.
"""

import os
import tempfile
from uuid import uuid4

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MAX_UPLOAD_BYTES = 8 * 1024 * 1024
ALLOWED_EXTENSIONS = {
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
}


def resolve_upload_root():
    """Return a private directory outside static folders for storing user uploads."""
    custom = os.environ.get('HEALTHPULSE_UPLOAD_DIR', '').strip()
    if custom:
        return os.path.abspath(custom)
    is_vercel = bool(os.environ.get('VERCEL') or os.environ.get('VERCEL_ENV'))
    if is_vercel or not os.access(BASE_DIR, os.W_OK):
        return os.path.join(tempfile.gettempdir(), 'healthpulse_private_uploads')
    return os.path.join(BASE_DIR, 'private_uploads')


def validate_uploaded_file(filename, file_bytes):
    """Validate extension, size, and magic-byte signature."""
    safe_name = os.path.basename(filename or 'report')
    ext = os.path.splitext(safe_name)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError('Unsupported file type. Upload a PDF, JPG, JPEG, or PNG file.')
    if not file_bytes:
        raise ValueError('The uploaded file is empty.')
    if len(file_bytes) > MAX_UPLOAD_BYTES:
        raise ValueError('The file is too large. Maximum size is 8 MB.')

    mime_type = ALLOWED_EXTENSIONS[ext]
    if ext == '.png' and not file_bytes.startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError('The uploaded file does not have a valid PNG signature.')
    if ext in {'.jpg', '.jpeg'} and not file_bytes.startswith(b'\xff\xd8\xff'):
        raise ValueError('The uploaded file does not have a valid JPEG signature.')
    if ext == '.pdf' and b'%PDF-' not in file_bytes[:1024]:
        raise ValueError('The uploaded file does not have a valid PDF signature.')

    return safe_name, ext, mime_type


def extract_text_from_pdf(file_bytes):
    """Extract selectable text from an unlocked PDF using pypdf."""
    from io import BytesIO
    try:
        from pypdf import PdfReader
    except ImportError as exc:
        raise RuntimeError('PDF text extraction requires pypdf.') from exc

    try:
        reader = PdfReader(BytesIO(file_bytes))
        if reader.is_encrypted:
            raise ValueError('This PDF is encrypted. Upload an unlocked copy.')
        return '\n'.join(page.extract_text() or '' for page in reader.pages).strip()
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError('The PDF could not be read. Upload a valid, unlocked PDF.') from exc


def save_private_upload(user_id, filename, ext, file_bytes):
    """Persist validated file bytes in a user-scoped private directory."""
    root = resolve_upload_root()
    user_dir = os.path.join(root, f'user_{int(user_id)}')
    os.makedirs(user_dir, exist_ok=True)
    report_id = f'RPT-{uuid4().hex[:12]}'
    stored_name = f'{report_id}{ext}'
    full_path = os.path.join(user_dir, stored_name)
    with open(full_path, 'wb') as handle:
        handle.write(file_bytes)
    return report_id, full_path


def remove_private_file(stored_path):
    """Safely remove a stored private upload file if it exists."""
    if not stored_path:
        return
    try:
        if os.path.isfile(stored_path):
            os.remove(stored_path)
    except OSError:
        pass
