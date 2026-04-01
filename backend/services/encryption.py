"""
Symmetric encryption for stored credentials using Fernet.
Key is derived from the app SECRET_KEY so no separate key management is needed.
"""
import base64
import hashlib
from cryptography.fernet import Fernet
from core.config import settings


def _fernet() -> Fernet:
    # Derive a URL-safe 32-byte key from SECRET_KEY
    key = hashlib.sha256(settings.SECRET_KEY.encode()).digest()
    return Fernet(base64.urlsafe_b64encode(key))


def encrypt(plaintext: str) -> str:
    if not plaintext:
        return ""
    return _fernet().encrypt(plaintext.encode()).decode()


def decrypt(ciphertext: str) -> str:
    if not ciphertext:
        return ""
    return _fernet().decrypt(ciphertext.encode()).decode()
