"""Follow / unfollow endpoints for approved clubs and project teams (WBS-11.1, FR-48..50)."""
from flask import Blueprint, g, jsonify
from sqlalchemy.exc import IntegrityError

from ..authz import login_required, student_only
from ..errors import APIError
from ..extensions import db
from ..models import Club, Follow

bp = Blueprint("follows", __name__)


def _iso_utc(dt) -> str | None:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ") if dt else None


def _get_approved_club_or_404(club_id: int) -> Club:
    club = db.session.get(Club, club_id)
    if club is None or club.status != "approved":
        raise APIError("Club not found.", 404)
    return club


@bp.get("/<int:club_id>/follow")
@login_required
def get_follow_status(club_id: int):
    """Return whether the current user follows this approved club and its follower count (FR-49)."""
    club = _get_approved_club_or_404(club_id)
    user = g.current_user

    is_following = False
    if not user.is_admin:
        is_following = db.session.get(Follow, (user.id, club.id)) is not None

    follower_count = Follow.query.filter_by(club_id=club.id).count()
    return jsonify(
        {
            "club_id": club.id,
            "is_following": is_following,
            "follower_count": follower_count,
        }
    ), 200


@bp.post("/<int:club_id>/follow")
@student_only
def follow_club(club_id: int):
    """Follow an approved club or project team (FR-49, FR-50, UC-12).

    Idempotent: a second follow request does not create a duplicate follow (UC-12 E1).
    Following does not grant access to member-only events.
    """
    club = _get_approved_club_or_404(club_id)
    user = g.current_user

    existing = db.session.get(Follow, (user.id, club.id))
    if existing is not None:
        return jsonify(
            {
                "message": "Already following this club.",
                "club_id": club.id,
                "is_following": True,
                "followed_at": _iso_utc(existing.created_at),
            }
        ), 200

    follow = Follow(user_id=user.id, club_id=club.id)
    db.session.add(follow)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        existing = db.session.get(Follow, (user.id, club.id))
        return jsonify(
            {
                "message": "Already following this club.",
                "club_id": club.id,
                "is_following": True,
                "followed_at": _iso_utc(existing.created_at) if existing else None,
            }
        ), 200

    return jsonify(
        {
            "message": "Club followed.",
            "club_id": club.id,
            "is_following": True,
            "followed_at": _iso_utc(follow.created_at),
        }
    ), 201


@bp.delete("/<int:club_id>/follow")
@student_only
def unfollow_club(club_id: int):
    """Unfollow an approved club or project team (FR-49, UC-12 A1)."""
    club = _get_approved_club_or_404(club_id)
    user = g.current_user

    existing = db.session.get(Follow, (user.id, club.id))
    if existing is not None:
        db.session.delete(existing)
        db.session.commit()

    return jsonify(
        {
            "message": "Club unfollowed.",
            "club_id": club.id,
            "is_following": False,
        }
    ), 200
