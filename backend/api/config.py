from datetime import timedelta
import os
from pathlib import Path

import certifi
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")


def _engine_options(database_url: str | None) -> dict:
    if database_url and database_url.startswith("mysql"):
        return {
            # Check each connection before use; cloud databases drop idle ones
            "pool_pre_ping": True,
            "pool_recycle": 280,
            # Encrypted connection; TiDB Cloud's certificate is publicly trusted
            "connect_args": {"ssl": {"ca": certifi.where()}},
        }
    return {}


def _parse_cors_origins(raw: str) -> list[str] | str:
    raw = raw.strip()
    if raw == "*":
        return "*"
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-insecure-change-me")
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY") or SECRET_KEY
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(days=7)  # FR-13: 7-day login session

    SQLALCHEMY_DATABASE_URI = os.getenv("DATABASE_URL")
    SQLALCHEMY_ENGINE_OPTIONS = _engine_options(SQLALCHEMY_DATABASE_URI)

    # URLs used when generating verification and password-reset links
    APP_WEB_URL = os.getenv("APP_WEB_URL", "http://localhost:3000").rstrip("/")
    APP_API_URL = os.getenv("APP_API_URL", "http://localhost:5000").rstrip("/")
    CORS_ORIGINS = _parse_cors_origins(
        os.getenv("CORS_ORIGINS", "http://localhost:3000,http://localhost:8081")
    )

    # Auth limits (FR-09, FR-11, FR-19)
    EMAIL_RATE_LIMIT_SECONDS = 30
    EMAIL_VERIFICATION_MAX_AGE = 24 * 60 * 60  # 24 hours
    PASSWORD_RESET_MAX_AGE = 30 * 60  # 30 minutes

    # Photo and video storage; the SDK reads this URL
    CLOUDINARY_URL = os.getenv("CLOUDINARY_URL")

    # Gmail SMTP for verification and password-reset e-mails
    MAIL_SERVER = os.getenv("MAIL_SERVER", "smtp.gmail.com")
    MAIL_PORT = int(os.getenv("MAIL_PORT", 587))
    MAIL_USE_TLS = True
    MAIL_USERNAME = os.getenv("MAIL_USERNAME")
    MAIL_PASSWORD = os.getenv("MAIL_PASSWORD")
    MAIL_DEFAULT_SENDER = os.getenv("MAIL_DEFAULT_SENDER") or MAIL_USERNAME
    MAIL_SUPPRESS_SEND = os.getenv("MAIL_SUPPRESS_SEND", "false").lower() == "true"
