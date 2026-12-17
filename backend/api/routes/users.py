"""User profile endpoints: view/edit own profile and view other users' profiles (WBS-5.1, FR-20..22)."""
from flask import Blueprint, g, jsonify, request

from ..authz import login_required
from ..errors import APIError
from ..extensions import db
from ..models import Club, Follow, Membership, MembershipRequest, User
from ..services.auth_service import utcnow, validate_name
from ..services.media_service import delete_cloudinary_asset
from ..services.profile_service import club_card, club_name_order, validate_club_visibility, visible_clubs_for
from ..services.wrapped_service import build_wrapped, parse_month

bp = Blueprint("users", __name__)

MIN_STUDY_YEAR = 0  # 0 = prep / hazırlık
MAX_STUDY_YEAR = 8


def _clean_optional_text(value, *, field_name: str, max_length: int) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise APIError(f"{field_name} must be text.", 400)
    cleaned = value.strip()
    if not cleaned:
        return None
    if len(cleaned) > max_length:
        raise APIError(f"{field_name} must be at most {max_length} characters.", 400)
    return cleaned


def _validate_study_year(value) -> int | None:
    if value is None or value == "":
        return None
    if isinstance(value, bool) or not isinstance(value, int):
        raise APIError("Year of study must be an integer.", 400)
    if value < MIN_STUDY_YEAR or value > MAX_STUDY_YEAR:
        raise APIError(f"Year of study must be between {MIN_STUDY_YEAR} and {MAX_STUDY_YEAR}.", 400)
    return value


def _validate_photo_url(value) -> str:
    if not isinstance(value, str) or not value.strip():
        raise APIError("Photo URL must be a valid http(s) URL.", 400)
    url = value.strip()
    if len(url) > 500 or not (url.startswith("https://") or url.startswith("http://")):
        raise APIError("Photo URL must be a valid http(s) URL (max 500 characters).", 400)
    return url


@bp.get("/me")
@login_required
def get_own_profile():
    return jsonify({"user": g.current_user.to_dict()}), 200


@bp.get("/me/wrapped")
@login_required
def get_own_wrapped():
    """The logged-in user's month on Clublibrary ("Wrapped"); ?month=2026-12, this month by default."""
    now = utcnow()
    year, month = parse_month(request.args.get("month"), now)
    return jsonify({"wrapped": build_wrapped(g.current_user, year, month, now)}), 200


@bp.patch("/me")
@login_required
def update_own_profile():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise APIError("Request body must be a JSON object.", 400)

    user: User = g.current_user
    old_public_id_to_delete: str | None = None

    if "name" in data:
        user.name = validate_name(data["name"])

    if "department" in data:
        user.department = _clean_optional_text(data["department"], field_name="Department", max_length=150)

    if "study_year" in data:
        user.study_year = _validate_study_year(data["study_year"])

    if "interests" in data:
        user.interests = _clean_optional_text(data["interests"], field_name="Interests", max_length=500)

    # Who can see my clubs on my profile (T-05); only ever changes the logged-in user's own row
    if "club_visibility" in data:
        user.club_visibility = validate_club_visibility(data["club_visibility"])

    # Photo removal (UC-04 A2, FR-21)
    if data.get("remove_photo") is True or ("photo_url" in data and data["photo_url"] is None):
        if user.photo_public_id:
            old_public_id_to_delete = user.photo_public_id
        user.photo_url = None
        user.photo_public_id = None
    elif "photo_url" in data:
        new_url = _validate_photo_url(data["photo_url"])
        new_public_id = _clean_optional_text(
            data.get("photo_public_id"),
            field_name="Photo public ID",
            max_length=255,
        )
        if user.photo_public_id and user.photo_public_id != new_public_id:
            old_public_id_to_delete = user.photo_public_id
        user.photo_url = new_url
        user.photo_public_id = new_public_id

    db.session.commit()

    # Delete obsolete file from Cloudinary only after DB update succeeds (FR-21)
    if old_public_id_to_delete:
        delete_cloudinary_asset(old_public_id_to_delete, resource_type="image")

    return jsonify({"user": user.to_dict()}), 200


@bp.get("/me/clubs")
@login_required
def get_my_clubs():
    """Return the user's memberships (with role), followed clubs, and pending join requests (FR-48)."""
    user: User = g.current_user

    membership_rows = (
        db.session.query(Membership, Club)
        .join(Club, Club.id == Membership.club_id)
        .filter(Membership.user_id == user.id, Club.status == "approved")
        .order_by(club_name_order())
        .all()
    )
    follow_rows = (
        db.session.query(Follow, Club)
        .join(Club, Club.id == Follow.club_id)
        .filter(Follow.user_id == user.id, Club.status == "approved")
        .order_by(club_name_order())
        .all()
    )
    pending_rows = (
        db.session.query(MembershipRequest, Club)
        .join(Club, Club.id == MembershipRequest.club_id)
        .filter(
            MembershipRequest.user_id == user.id,
            MembershipRequest.status == "pending",
            Club.status == "approved",
        )
        .order_by(MembershipRequest.created_at.desc())
        .all()
    )

    return jsonify(
        {
            "memberships": [
                {
                    "club": club_card(club),
                    "role": membership.role,
                    "joined_at": membership.joined_at.strftime("%Y-%m-%dT%H:%M:%SZ") if membership.joined_at else None,
                }
                for membership, club in membership_rows
            ],
            "following": [
                {
                    "club": club_card(club),
                    "followed_at": follow.created_at.strftime("%Y-%m-%dT%H:%M:%SZ") if follow.created_at else None,
                }
                for follow, club in follow_rows
            ],
            "pending_requests": [
                {
                    "request_id": req.id,
                    "status": req.status,
                    "created_at": req.created_at.strftime("%Y-%m-%dT%H:%M:%SZ") if req.created_at else None,
                    "club": club_card(club),
                }
                for req, club in pending_rows
            ],
        }
    ), 200


@bp.get("/<int:user_id>")
@login_required
def get_user_profile(user_id: int):
    """View another user's profile in read-only form (FR-22).

    The clubs are filtered on the server by the user's club_visibility (T-05);
    club_visibility itself is never included here.
    """
    target = db.session.get(User, user_id)
    if target is None or not target.is_verified:
        raise APIError("User not found.", 404)

    profile = target.to_public_dict()
    profile["is_own_profile"] = target.id == g.current_user.id
    profile["clubs"], profile["clubs_hidden"] = visible_clubs_for(target, g.current_user)
    return jsonify({"user": profile}), 200
