"""Platform Administrator endpoints: club request approval/rejection and captain change (WBS-7.1, FR-27..32)."""
from collections import Counter

from flask import Blueprint, g, jsonify, request
from sqlalchemy import case, func
from sqlalchemy.exc import IntegrityError

from ..authz import admin_required
from ..errors import APIError
from ..extensions import db
from ..models import Club, Membership, User
from ..services.auth_service import utcnow
from .club_requests import build_proof_signed_url

bp = Blueprint("admin", __name__)

ROLE_ORDER = case(
    (Membership.role == "captain", 0),
    (Membership.role == "manager", 1),
    else_=2,
)


def _iso_utc(dt) -> str | None:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ") if dt else None


def _serialize_requester(user: User | None) -> dict | None:
    if user is None:
        return None
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "department": user.department,
        "study_year": user.study_year,
        "photo_url": user.photo_url,
    }


def _serialize_admin_request(
    club: Club,
    requester: User | None,
    *,
    pending_name_counts: Counter[str] | None = None,
    include_proof_link: bool = True,
) -> dict:
    duplicate_count = 0
    if club.status == "pending" and pending_name_counts is not None:
        duplicate_count = pending_name_counts[club.name.strip().lower()]

    payload = {
        "id": club.id,
        "name": club.name,
        "kind": club.kind,
        "category": club.category,
        "description": club.description,
        "contact_info": club.contact_info,
        "status": club.status,
        "rejection_reason": club.rejection_reason,
        "requested_by_id": club.requested_by_id,
        "requester": _serialize_requester(requester),
        "reviewed_by_id": club.reviewed_by_id,
        "has_proof": bool(club.proof_public_id),
        "has_duplicate_pending_name": duplicate_count > 1,
        "duplicate_pending_count": duplicate_count if duplicate_count > 1 else 0,
        "created_at": _iso_utc(club.created_at),
        "reviewed_at": _iso_utc(club.reviewed_at),
    }
    if include_proof_link:
        payload["proof_signed_url"] = build_proof_signed_url(club)
    return payload


def _serialize_member_rows(club_id: int) -> list[dict]:
    rows = (
        db.session.query(Membership, User)
        .join(User, User.id == Membership.user_id)
        .filter(Membership.club_id == club_id)
        .order_by(ROLE_ORDER, Membership.joined_at.asc())
        .all()
    )
    return [
        {
            "user_id": user.id,
            "name": user.name,
            "email": user.email,
            "photo_url": user.photo_url,
            "department": user.department,
            "study_year": user.study_year,
            "role": membership.role,
            "joined_at": _iso_utc(membership.joined_at),
        }
        for membership, user in rows
    ]


@bp.get("/club-requests")
@admin_required
def list_club_requests():
    """List club/project team requests for Platform Administrators (FR-27, FR-32).

    Defaults to pending requests and marks requests sharing a name with another pending request.
    """
    status_filter = request.args.get("status", "pending")
    if status_filter not in ("pending", "approved", "rejected", "all"):
        raise APIError("Status filter must be one of: pending, approved, rejected, all.", 400)

    # Compute duplicate pending names across all currently pending requests (FR-27)
    pending_names = (
        db.session.query(Club.name)
        .filter(Club.status == "pending")
        .all()
    )
    pending_name_counts = Counter(name.strip().lower() for (name,) in pending_names if name)

    query = (
        db.session.query(Club, User)
        .outerjoin(User, User.id == Club.requested_by_id)
    )
    if status_filter != "all":
        query = query.filter(Club.status == status_filter)

    if status_filter == "pending":
        query = query.order_by(Club.created_at.asc())
    else:
        query = query.order_by(Club.created_at.desc())

    rows = query.all()
    return jsonify(
        {
            "requests": [
                _serialize_admin_request(
                    club,
                    requester,
                    pending_name_counts=pending_name_counts,
                    include_proof_link=True,
                )
                for club, requester in rows
            ]
        }
    ), 200


@bp.post("/club-requests/<int:request_id>/approve")
@admin_required
def approve_club_request(request_id: int):
    """Approve a pending club request and make the requester Captain in one transaction (FR-28, FR-32)."""
    club = db.session.get(Club, request_id)
    if club is None:
        raise APIError("Club request not found.", 404)

    if club.status != "pending":
        raise APIError("This club request has already been reviewed.", 400)

    if club.requested_by_id is None:
        raise APIError("Cannot approve a club request without an active requester.", 400)

    requester = db.session.get(User, club.requested_by_id)
    if requester is None or requester.is_admin:
        raise APIError("Cannot approve a club request for an invalid requester account.", 400)

    # FR-28: Refuse approval if an approved club already uses the same name (case-insensitive)
    existing_approved = (
        Club.query.filter(
            Club.status == "approved",
            Club.id != club.id,
            func.lower(Club.name) == club.name.strip().lower(),
        ).first()
    )
    if existing_approved is not None:
        raise APIError("An approved club or project team with this name already exists.", 409)

    club.status = "approved"
    club.rejection_reason = None
    club.reviewed_by_id = g.current_user.id
    club.reviewed_at = utcnow()

    captain_membership = Membership(
        user_id=requester.id,
        club_id=club.id,
        role="captain",
    )
    db.session.add(captain_membership)

    try:
        db.session.commit()
    except IntegrityError as exc:
        db.session.rollback()
        raise APIError("An approved club or project team with this name already exists.", 409) from exc
    except Exception:
        db.session.rollback()
        raise

    return jsonify(
        {
            "message": "Club request approved.",
            "club_request": _serialize_admin_request(club, requester, include_proof_link=False),
            "captain_membership": {
                "user_id": captain_membership.user_id,
                "club_id": captain_membership.club_id,
                "role": captain_membership.role,
                "joined_at": _iso_utc(captain_membership.joined_at),
            },
        }
    ), 200


@bp.post("/club-requests/<int:request_id>/reject")
@admin_required
def reject_club_request(request_id: int):
    """Reject a pending club request with a required reason (FR-29, FR-32)."""
    club = db.session.get(Club, request_id)
    if club is None:
        raise APIError("Club request not found.", 404)

    if club.status != "pending":
        raise APIError("This club request has already been reviewed.", 400)

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise APIError("Request body must be a JSON object.", 400)

    raw_reason = data.get("reason") if "reason" in data else data.get("rejection_reason")
    if not isinstance(raw_reason, str) or not raw_reason.strip():
        raise APIError("A rejection reason is required.", 400)

    reason = raw_reason.strip()
    if len(reason) > 500:
        raise APIError("Rejection reason must be at most 500 characters.", 400)

    club.status = "rejected"
    club.rejection_reason = reason
    club.reviewed_by_id = g.current_user.id
    club.reviewed_at = utcnow()
    db.session.commit()

    requester = db.session.get(User, club.requested_by_id) if club.requested_by_id else None
    return jsonify(
        {
            "message": "Club request rejected.",
            "club_request": _serialize_admin_request(club, requester, include_proof_link=False),
        }
    ), 200


@bp.get("/clubs")
@admin_required
def list_approved_clubs_for_admin():
    """List approved clubs with their current Captain and member count for admin management (UC-07)."""
    clubs = Club.query.filter_by(status="approved").order_by(Club.name.asc()).all()
    if not clubs:
        return jsonify({"clubs": []}), 200

    club_ids = [club.id for club in clubs]
    member_counts = dict(
        db.session.query(Membership.club_id, func.count(Membership.id))
        .filter(Membership.club_id.in_(club_ids))
        .group_by(Membership.club_id)
        .all()
    )
    captain_rows = (
        db.session.query(Membership.club_id, User)
        .join(User, User.id == Membership.user_id)
        .filter(Membership.club_id.in_(club_ids), Membership.role == "captain")
        .all()
    )
    captains_by_club = {
        club_id: {
            "user_id": user.id,
            "name": user.name,
            "email": user.email,
        }
        for club_id, user in captain_rows
    }

    return jsonify(
        {
            "clubs": [
                {
                    "id": club.id,
                    "name": club.name,
                    "kind": club.kind,
                    "category": club.category,
                    "logo_url": club.logo_url,
                    "member_count": member_counts.get(club.id, 0),
                    "captain": captains_by_club.get(club.id),
                    "created_at": _iso_utc(club.created_at),
                }
                for club in clubs
            ]
        }
    ), 200


@bp.post("/clubs/<int:club_id>/captain")
@admin_required
def change_club_captain(club_id: int):
    """Reassign an approved club's Captain to another current member atomically (FR-30, FR-31, FR-32)."""
    club = db.session.get(Club, club_id)
    if club is None or club.status != "approved":
        raise APIError("Club not found.", 404)

    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict):
        raise APIError("Request body must be a JSON object.", 400)

    new_captain_id = data.get("new_captain_id")
    if not isinstance(new_captain_id, int) or isinstance(new_captain_id, bool):
        raise APIError("A valid new_captain_id is required.", 400)

    target = Membership.query.filter_by(club_id=club.id, user_id=new_captain_id).first()
    if target is None:
        raise APIError("The new Captain must already be a member of this club.", 400)

    if target.role == "captain":
        raise APIError("This user is already the Captain of this club.", 400)

    current_captain = Membership.query.filter_by(club_id=club.id, role="captain").first()
    previous_captain_id = current_captain.user_id if current_captain else None

    # Demote the old Captain BEFORE promoting the new one in one transaction
    # so UNIQUE(captain_flag, club_id) is never violated on intermediate statements.
    if current_captain is not None:
        current_captain.role = "member"
        db.session.flush()

    target.role = "captain"
    db.session.commit()

    return jsonify(
        {
            "message": "Club Captain updated successfully.",
            "club_id": club.id,
            "captain_id": target.user_id,
            "previous_captain_id": previous_captain_id,
            "members": _serialize_member_rows(club.id),
        }
    ), 200
