from flask import Flask
from sqlalchemy import event

from .config import Config
from .errors import register_error_handlers
from .extensions import cors, db, jwt, migrate
from .services.auth_service import dt_to_epoch_us


def create_app(test_config: dict | None = None):
    app = Flask(__name__)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)
        # Ensure engine options match overridden test URI (e.g. sqlite in pytest)
        uri = app.config.get("SQLALCHEMY_DATABASE_URI") or ""
        if not uri.startswith("mysql"):
            app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {}
        if "SECRET_KEY" in test_config and "JWT_SECRET_KEY" not in test_config:
            app.config["JWT_SECRET_KEY"] = test_config["SECRET_KEY"]

    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    cors.init_app(app, resources={r"/api/*": {"origins": app.config.get("CORS_ORIGINS", "*")}})

    # Import the models so Flask-Migrate can see every table
    from . import models  # noqa: F401
    from .models import User

    # Keep MySQL/TiDB session time zone in UTC so CURRENT_TIMESTAMP is always UTC
    uri = app.config.get("SQLALCHEMY_DATABASE_URI") or ""
    if uri.startswith("mysql"):
        with app.app_context():
            @event.listens_for(db.engine, "connect")
            def _set_mysql_utc(dbapi_connection, _connection_record):
                cursor = dbapi_connection.cursor()
                cursor.execute("SET time_zone = '+00:00'")
                cursor.close()

    @jwt.token_in_blocklist_loader
    def _is_token_revoked(_jwt_header, jwt_payload):
        try:
            user_id = int(jwt_payload["sub"])
        except (KeyError, TypeError, ValueError):
            return True

        user = db.session.get(User, user_id)
        if user is None or not user.is_verified:
            return True

        if user.sessions_valid_after is not None:
            issued_at_us = jwt_payload.get("issued_at_us")
            if issued_at_us is None:
                issued_at_us = int(jwt_payload.get("iat", 0)) * 1_000_000
            if issued_at_us <= dt_to_epoch_us(user.sessions_valid_after):
                return True

        return False

    register_error_handlers(app, jwt)

    from .routes.admin import bp as admin_bp
    from .routes.auth import bp as auth_bp
    from .routes.club_requests import bp as club_requests_bp
    from .routes.clubs import bp as clubs_bp
    from .routes.discover import bp as discover_bp
    from .routes.events import bp as events_bp
    from .routes.follows import bp as follows_bp
    from .routes.health import bp as health_bp
    from .routes.post_interactions import bp as post_interactions_bp
    from .routes.posts import bp as posts_bp
    from .routes.roles import bp as roles_bp
    from .routes.uploads import bp as uploads_bp
    from .routes.users import bp as users_bp

    app.register_blueprint(health_bp, url_prefix="/api")
    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(users_bp, url_prefix="/api/users")
    app.register_blueprint(uploads_bp, url_prefix="/api/uploads")
    app.register_blueprint(clubs_bp, url_prefix="/api/clubs")
    app.register_blueprint(roles_bp, url_prefix="/api/clubs")
    app.register_blueprint(posts_bp, url_prefix="/api")
    app.register_blueprint(post_interactions_bp, url_prefix="/api/posts")
    app.register_blueprint(events_bp, url_prefix="/api")
    app.register_blueprint(follows_bp, url_prefix="/api/clubs")
    app.register_blueprint(club_requests_bp, url_prefix="/api/club-requests")
    app.register_blueprint(admin_bp, url_prefix="/api/admin")
    app.register_blueprint(discover_bp, url_prefix="/api/discover")

    return app
