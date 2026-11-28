import sys
from pathlib import Path

import pytest

# Make backend/ importable when running pytest from repository root
BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from api import create_app  # noqa: E402
from api.extensions import db  # noqa: E402


@pytest.fixture()
def app(tmp_path):
    db_file = tmp_path / "test.db"
    application = create_app(
        {
            "TESTING": True,
            "SECRET_KEY": "test-secret-key-for-pytest-only-32bytes!",
            "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_file}",
            "MAIL_SUPPRESS_SEND": True,
            "APP_WEB_URL": "https://clublibrary.test",
            "APP_API_URL": "https://api.clublibrary.test",
        }
    )

    with application.app_context():
        db.create_all()
        yield application
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()


@pytest.fixture()
def outbox(app):
    return app.extensions.setdefault("mail_outbox", [])
