"""Role-Based Access Control (RBAC) helpers and route decorators (WBS-8.1, FR-32, FR-35..39).

All role checks query the database on every request so role changes take effect
immediately without requiring the user to log in again (FR-39).
"""
from functools import wraps

from flask import g
from flask_jwt_extended import get_jwt_identity, jwt_required

from .errors import APIError
from .extensions import db
from .models import Club, Membership, User


def get_current_user() -> User:
    """Return the authenticated, verified User for the current JWT and attach to flask.g."""
    raw_id = get_jwt_identity()
    try:
        user_id = int(raw_id)
    except (TypeError, ValueError) as exc:
        raise APIError("Invalid authentication token. Please log in again.", 401) from exc

    user = db.session.get(User, user_id)
    if user is None or not user.is_verified:
        raise APIError("Authentication required. Please log in.", 401)

    g.current_user = user
    return user


def get_user_club_role(user: User, club_id: int) -> str:
    """Return the user's current effective role in an approved club.

    Possible values: 'admin', 'captain', 'manager', 'member', or 'student' (non-member).
    """
    if user.is_admin:
        return "admin"

    membership = Membership.query.filter_by(user_id=user.id, club_id=club_id).first()
    if membership is None:
        return "student"
    return membership.role


def login_required(fn):
    """Require a valid JWT belonging to a verified user (FR-35)."""

    @wraps(fn)
    @jwt_required()
    def wrapper(*args, **kwargs):
        get_current_user()
        return fn(*args, **kwargs)

    return wrapper


def student_only(fn):
    """Require a verified non-admin student account (FR-39: admins have no student social actions)."""

    @wraps(fn)
    @login_required
    def wrapper(*args, **kwargs):
        if g.current_user.is_admin:
            raise APIError("Platform Administrators cannot perform this action.", 403)
        return fn(*args, **kwargs)

    return wrapper


def admin_required(fn):
    """Require a Platform Administrator account (FR-32)."""

    @wraps(fn)
    @login_required
    def wrapper(*args, **kwargs):
        if not g.current_user.is_admin:
            raise APIError("Platform Administrator privileges are required.", 403)
        return fn(*args, **kwargs)

    return wrapper


def club_role_required(*allowed_roles: str):
    """Require the caller to hold one of `allowed_roles` in the approved club (`club_id` route param).

    Populates `g.club` and `g.membership` for downstream handlers.
    """
    allowed = set(allowed_roles)

    def decorator(fn):
        @wraps(fn)
        @login_required
        def wrapper(*args, **kwargs):
            club_id = kwargs.get("club_id")
            if club_id is None:
                raise APIError("Club identifier is missing from route.", 500)

            club = db.session.get(Club, club_id)
            if club is None or club.status != "approved":
                raise APIError("Club not found.", 404)

            if g.current_user.is_admin:
                raise APIError("You do not have permission to perform this action in this club.", 403)

            membership = Membership.query.filter_by(
                user_id=g.current_user.id,
                club_id=club.id,
            ).first()
            if membership is None or membership.role not in allowed:
                raise APIError("You do not have permission to perform this action in this club.", 403)

            g.club = club
            g.membership = membership
            return fn(*args, **kwargs)

        return wrapper

    return decorator
