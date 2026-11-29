"""Authentication utilities: validation, bcrypt hashing, signed tokens, and JWT sessions."""
from datetime import datetime, timedelta, timezone
import re

import bcrypt
from flask import current_app
from flask_jwt_extended import create_access_token
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from ..errors import APIError

UNIVERSITY_DOMAIN = "@itu.edu.tr"
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
MIN_PASSWORD_CHARS = 8
MAX_PASSWORD_BYTES = 72

VERIFY_SALT = "email-verify"
RESET_SALT = "password-reset"


def utcnow() -> datetime:
    """Current UTC time as naive datetime (matches SQLAlchemy DateTime columns)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def dt_to_epoch_us(dt: datetime) -> int:
    """Convert naive UTC datetime to integer epoch microseconds."""
    return int(dt.replace(tzinfo=timezone.utc).timestamp() * 1_000_000)


def next_session_cutoff(previous: datetime | None = None) -> datetime:
    """Return a whole-second UTC cutoff strictly in the future of the current second.

    MySQL/TiDB DATETIME truncates microseconds; ceiling to the next whole second
    ensures tokens issued earlier in the same second are always revoked immediately.
    """
    cutoff = utcnow().replace(microsecond=0) + timedelta(seconds=1)
    if previous is not None and cutoff <= previous:
        cutoff = previous.replace(microsecond=0) + timedelta(seconds=1)
    return cutoff


def normalize_email(email: str) -> str:
    return email.strip().lower()


def validate_itu_email(raw_email) -> str:
    if not isinstance(raw_email, str) or not raw_email.strip():
        raise APIError("Please enter your @itu.edu.tr university e-mail address.", 400)
    email = normalize_email(raw_email)
    if not EMAIL_PATTERN.match(email) or not email.endswith(UNIVERSITY_DOMAIN):
        raise APIError("Please use your @itu.edu.tr university e-mail address.", 400)
    if len(email) > 255:
        raise APIError("E-mail address is too long.", 400)
    return email


def validate_name(raw_name) -> str:
    if not isinstance(raw_name, str) or not raw_name.strip():
        raise APIError("Full name is required.", 400)
    name = raw_name.strip()
    if len(name) > 100:
        raise APIError("Full name must be at most 100 characters.", 400)
    return name


def validate_password(password) -> str:
    """Enforce FR-05: 8 characters minimum, 72 UTF-8 bytes maximum (bcrypt limit)."""
    if not isinstance(password, str) or len(password) < MIN_PASSWORD_CHARS:
        raise APIError(f"Password must be at least {MIN_PASSWORD_CHARS} characters long.", 400)
    if len(password.encode("utf-8")) > MAX_PASSWORD_BYTES:
        raise APIError(
            f"Password must be at most {MAX_PASSWORD_BYTES} bytes long "
            "(Turkish characters count as 2 bytes).",
            400,
        )
    return password


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    if not isinstance(password, str):
        return False
    encoded = password.encode("utf-8")
    # Guard against bcrypt ValueError when verifying passwords longer than 72 bytes
    if len(encoded) > MAX_PASSWORD_BYTES:
        return False
    return bcrypt.checkpw(encoded, password_hash.encode("utf-8"))


def _serializer() -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(current_app.config["SECRET_KEY"])


def generate_verification_token(user) -> str:
    return _serializer().dumps({"uid": user.id, "email": user.email}, salt=VERIFY_SALT)


def load_verification_token(token: str) -> dict:
    max_age = current_app.config.get("EMAIL_VERIFICATION_MAX_AGE", 24 * 60 * 60)
    try:
        return _serializer().loads(token, salt=VERIFY_SALT, max_age=max_age)
    except SignatureExpired as exc:
        raise APIError("This verification link has expired. Please request a new one.", 400) from exc
    except BadSignature as exc:
        raise APIError("This verification link is invalid. Please request a new one.", 400) from exc


def generate_reset_token(user) -> str:
    # Include a short suffix of password_hash so changing the password invalidates all earlier reset links (FR-19)
    return _serializer().dumps(
        {"uid": user.id, "pw": user.password_hash[-16:]},
        salt=RESET_SALT,
    )


def load_reset_token(token: str) -> dict:
    max_age = current_app.config.get("PASSWORD_RESET_MAX_AGE", 30 * 60)
    try:
        return _serializer().loads(token, salt=RESET_SALT, max_age=max_age)
    except SignatureExpired as exc:
        raise APIError("This password reset link has expired. Please request a new one.", 400) from exc
    except BadSignature as exc:
        raise APIError("This password reset link is invalid. Please request a new one.", 400) from exc


def enforce_email_rate_limit(user) -> None:
    """Enforce FR-11: at most one verification or reset e-mail per 30 seconds."""
    if user.last_email_sent_at is None:
        return
    cooldown = current_app.config.get("EMAIL_RATE_LIMIT_SECONDS", 30)
    elapsed = (utcnow() - user.last_email_sent_at).total_seconds()
    if elapsed < cooldown:
        raise APIError("Please wait 30 seconds before requesting another e-mail.", 429)


def issue_access_token(user) -> str:
    """Issue a 7-day JWT with a microsecond timestamp that cooperates with sessions_valid_after."""
    now_us = dt_to_epoch_us(utcnow())
    if user.sessions_valid_after is not None:
        cutoff_us = dt_to_epoch_us(user.sessions_valid_after)
        if now_us <= cutoff_us:
            now_us = cutoff_us + 1
    return create_access_token(
        identity=str(user.id),
        additional_claims={"is_admin": user.is_admin, "issued_at_us": now_us},
    )
