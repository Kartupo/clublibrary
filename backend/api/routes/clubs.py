"""Club profile (WBS-9.1) and membership management (WBS-10.1) endpoints (FR-41..47, FR-55)."""
from flask import Blueprint, g, jsonify, request
from sqlalchemy import case
from sqlalchemy.exc import IntegrityError

from ..authz import club_role_required, get_user_club_role, login_required, student_only
from ..errors import APIError
from ..extensions import db
from ..models import Club, Event, Follow, Membership, MembershipRequest, RSVP, User
from ..services.auth_service import utcnow
from ..services.media_service import delete_cloudinary_asset

bp = Blueprint("clubs", __name__)

ROLE_ORDER = case(
    (Membership.role == "captain", 0),
    (Membership.role == "manager", 1),
    else_=2,
)


def _iso_utc(dt) -> str | None:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ") if dt else None


def _get_approved_club_or_404(club_id: int) -> Club:
    club = db.session.get(Club, club_id)
    if club is None or club.status != "approved":
        raise APIError("Club not found.", 404)
    return club


def _serialize_club_summary(club: Club) -> dict:
    """Public approved club fields (never exposes proof_url or proof_public_id)."""
    return {
        "id": club.id,
        "name": club.name,
        "kind": club.kind,
        "category": club.category,
        "description": club.description,
        "logo_url": club.logo_url,
        "contact_info": club.contact_info,
        "created_at": _iso_utc(club.created_at),
    }


def _member_list_for(club_id: int, viewer: User, viewer_role: str) -> tuple[list[dict], int]:
    """Return (members, hidden_count) as the viewer is allowed to see them (FR-41, FR-80).

    The Captain, the Managers and Platform Administrators need every member with their role to
    run the club. Everyone else, other members included, gets what each member's
    club_visibility allows: with "hidden" the member is left out and only counted, with
    "clubs_only" the "role" key is left out. The Captain is always listed, so each club has a
    visible person responsible for it, and viewers always see themselves in full.

    "hidden_from_others" is sent only where the viewer sees a member others do not.
    """
    sees_everyone = viewer_role in ("admin", "captain", "manager")
    rows = (
        db.session.query(Membership, User)
        .join(User, User.id == Membership.user_id)
        .filter(Membership.club_id == club_id)
        .order_by(ROLE_ORDER, Membership.joined_at.asc(), Membership.id.asc())
        .all()
    )

    members: list[dict] = []
    without_role: list[dict] = []
    hidden_count = 0
    for membership, user in rows:
        is_captain = membership.role == "captain"
        hidden = user.club_visibility == "hidden" and not is_captain
        role_hidden = user.club_visibility == "clubs_only" and not is_captain
        in_full = sees_everyone or user.id == viewer.id
        if hidden and not in_full:
            hidden_count += 1
            continue
        entry = {
            "user_id": user.id,
            "name": user.name,
            "photo_url": user.photo_url,
            "department": user.department,
            "study_year": user.study_year,
            "joined_at": _iso_utc(membership.joined_at),
        }
        if hidden:
            entry["hidden_from_others"] = True
        if role_hidden and not in_full:
            without_role.append(entry)
        else:
            members.append(entry | {"role": membership.role})

    # A member without a role goes among the ordinary members by joining date: in their old
    # place, right after the Managers, the order would give the role away
    if without_role:
        leaders = [m for m in members if m["role"] != "member"]
        ordinary = [m for m in members if m["role"] == "member"] + without_role
        members = leaders + sorted(ordinary, key=lambda m: (m["joined_at"], m["user_id"]))
    return members, hidden_count


def _serialize_event_for_club_page(event: Event, *, is_member: bool) -> dict:
    """Serialize an upcoming event for the club profile page (FR-41, FR-54, FR-55).

    Non-members receive ONLY teaser fields for member-only events: title, type, start time.
    """
    if event.visibility == "members" and not is_member:
        return {
            "id": event.id,
            "club_id": event.club_id,
            "title": event.title,
            "event_type": event.event_type,
            "starts_at": _iso_utc(event.starts_at),
            "visibility": event.visibility,
            "is_teaser": True,
        }

    return {
        "id": event.id,
        "club_id": event.club_id,
        "title": event.title,
        "description": event.description,
        "event_type": event.event_type,
        "starts_at": _iso_utc(event.starts_at),
        "ends_at": _iso_utc(event.ends_at),
        "location": event.location,
        "visibility": event.visibility,
        "is_teaser": False,
    }


def _serialize_membership_request(req: MembershipRequest, user: User | None = None) -> dict:
    payload = {
        "id": req.id,
        "club_id": req.club_id,
        "user_id": req.user_id,
        "status": req.status,
        "decided_by_id": req.decided_by_id,
        "decided_at": _iso_utc(req.decided_at),
        "created_at": _iso_utc(req.created_at),
    }
    if user is not None:
        payload["user"] = user.to_public_dict()
    return payload


def _delete_upcoming_member_only_rsvps(user_id: int, club_id: int) -> None:
    """Delete a user's RSVPs to a club's upcoming member-only events (FR-46, FR-47).

    RSVPs to public events and past member-only events are preserved.
    """
    upcoming_member_events = (
        db.session.query(Event.id)
        .filter(
            Event.club_id == club_id,
            Event.visibility == "members",
            Event.starts_at > utcnow(),
        )
        .subquery()
    )
    RSVP.query.filter(
        RSVP.user_id == user_id,
        RSVP.event_id.in_(db.session.query(upcoming_member_events.c.id)),
    ).delete(synchronize_session=False)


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


def _validate_logo_url(value) -> str:
    if not isinstance(value, str) or not value.strip():
        raise APIError("Logo URL must be a valid http(s) URL.", 400)
    url = value.strip()
    if len(url) > 500 or not (url.startswith("https://") or url.startswith("http://")):
        raise APIError("Logo URL must be a valid http(s) URL (max 500 characters).", 400)
    return url


# ---------------------------------------------------------------------------
# WBS-9.1: Club / Project Team Profile
# ---------------------------------------------------------------------------


@bp.get("/<int:club_id>")
@login_required
def get_club_profile(club_id: int):
    """Public profile page for an approved club or project team (FR-41, FR-55)."""
    club = _get_approved_club_or_404(club_id)
    user = g.current_user
    my_role = get_user_club_role(user, club.id)
    is_member = my_role in ("member", "manager", "captain")

    members, hidden_count = _member_list_for(club.id, user, my_role)
    now = utcnow()
    upcoming_events = (
        Event.query.filter(Event.club_id == club.id, Event.starts_at >= now)
        .order_by(Event.starts_at.asc())
        .all()
    )
    # Past events, newest first, with the same teaser rule as upcoming ones (FR-55)
    past_events = (
        Event.query.filter(Event.club_id == club.id, Event.starts_at < now)
        .order_by(Event.starts_at.desc())
        .all()
    )

    is_following = False
    has_pending_request = False
    if not user.is_admin:
        is_following = (
            db.session.get(Follow, (user.id, club.id)) is not None
        )
        if not is_member:
            has_pending_request = (
                MembershipRequest.query.filter_by(
                    user_id=user.id,
                    club_id=club.id,
                    status="pending",
                ).first()
                is not None
            )

    club_data = _serialize_club_summary(club)
    club_data.update(
        {
            # The size of the club, hidden members included
            "member_count": len(members) + hidden_count,
            "hidden_member_count": hidden_count,
            "my_role": my_role,
            "is_following": is_following,
            "has_pending_membership_request": has_pending_request,
            "members": members,
            "upcoming_events": [
                _serialize_event_for_club_page(event, is_member=is_member)
                for event in upcoming_events
            ],
            "past_events": [
                _serialize_event_for_club_page(event, is_member=is_member)
                for event in past_events
            ],
        }
    )
    return jsonify({"club": club_data}), 200


@bp.patch("/<int:club_id>")
@club_role_required("captain", "manager")
def update_club_profile(club_id: int):
    """Edit club description, logo, and contact info (Captain and Managers only, FR-42)."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise APIError("Request body must be a JSON object.", 400)

    club: Club = g.club
    old_logo_public_id: str | None = None

    if "description" in data:
        club.description = _clean_optional_text(
            data["description"], field_name="Description", max_length=5000
        )

    if "contact_info" in data:
        club.contact_info = _clean_optional_text(
            data["contact_info"], field_name="Contact info", max_length=255
        )

    if data.get("remove_logo") is True or ("logo_url" in data and data["logo_url"] is None):
        if club.logo_public_id:
            old_logo_public_id = club.logo_public_id
        club.logo_url = None
        club.logo_public_id = None
    elif "logo_url" in data:
        new_url = _validate_logo_url(data["logo_url"])
        new_public_id = _clean_optional_text(
            data.get("logo_public_id"), field_name="Logo public ID", max_length=255
        )
        if club.logo_public_id and club.logo_public_id != new_public_id:
            old_logo_public_id = club.logo_public_id
        club.logo_url = new_url
        club.logo_public_id = new_public_id

    db.session.commit()

    if old_logo_public_id:
        delete_cloudinary_asset(old_logo_public_id, resource_type="image")

    return jsonify({"club": _serialize_club_summary(club)}), 200


# ---------------------------------------------------------------------------
# WBS-10.1: Membership Management
# ---------------------------------------------------------------------------


@bp.get("/<int:club_id>/members")
@login_required
def list_club_members(club_id: int):
    """Return the member list of an approved club, as the viewer may see it (FR-41, FR-80)."""
    club = _get_approved_club_or_404(club_id)
    viewer = g.current_user
    members, hidden_count = _member_list_for(club.id, viewer, get_user_club_role(viewer, club.id))
    return jsonify(
        {
            "club_id": club.id,
            "member_count": len(members) + hidden_count,
            "hidden_member_count": hidden_count,
            "members": members,
        }
    ), 200


@bp.post("/<int:club_id>/membership-requests")
@student_only
def create_membership_request(club_id: int):
    """Submit a join request to an approved club (non-member students only, FR-43, FR-44)."""
    club = _get_approved_club_or_404(club_id)
    user = g.current_user

    if Membership.query.filter_by(user_id=user.id, club_id=club.id).first() is not None:
        raise APIError("You are already a member of this club.", 409)

    existing_pending = MembershipRequest.query.filter_by(
        user_id=user.id, club_id=club.id, status="pending"
    ).first()
    if existing_pending is not None:
        raise APIError("You already have a pending membership request for this club.", 409)

    req = MembershipRequest(user_id=user.id, club_id=club.id, status="pending")
    db.session.add(req)
    try:
        db.session.commit()
    except IntegrityError as exc:
        db.session.rollback()
        raise APIError("You already have a pending membership request for this club.", 409) from exc

    return jsonify({"membership_request": _serialize_membership_request(req)}), 201


@bp.get("/<int:club_id>/membership-requests")
@club_role_required("captain", "manager")
def list_membership_requests(club_id: int):
    """List membership requests for this club (Captain and Managers only, FR-45)."""
    status_filter = request.args.get("status", "pending")
    if status_filter not in ("pending", "approved", "rejected", "all"):
        raise APIError("Status filter must be one of: pending, approved, rejected, all.", 400)

    query = (
        db.session.query(MembershipRequest, User)
        .join(User, User.id == MembershipRequest.user_id)
        .filter(MembershipRequest.club_id == club_id)
    )
    if status_filter != "all":
        query = query.filter(MembershipRequest.status == status_filter)

    rows = query.order_by(MembershipRequest.created_at.asc()).all()
    return jsonify(
        {
            "club_id": club_id,
            "requests": [_serialize_membership_request(req, user) for req, user in rows],
        }
    ), 200


@bp.post("/<int:club_id>/membership-requests/<int:request_id>/approve")
@club_role_required("captain", "manager")
def approve_membership_request(club_id: int, request_id: int):
    """Approve a pending join request and add the user as a Member in one transaction (FR-45)."""
    req = MembershipRequest.query.filter_by(id=request_id, club_id=club_id).first()
    if req is None:
        raise APIError("Membership request not found.", 404)
    if req.status != "pending":
        raise APIError("This membership request has already been decided.", 400)

    if Membership.query.filter_by(user_id=req.user_id, club_id=club_id).first() is not None:
        raise APIError("This user is already a member of the club.", 409)

    req.status = "approved"
    req.decided_by_id = g.current_user.id
    req.decided_at = utcnow()

    membership = Membership(user_id=req.user_id, club_id=club_id, role="member")
    db.session.add(membership)
    try:
        db.session.commit()
    except IntegrityError as exc:
        db.session.rollback()
        raise APIError("This user is already a member of the club.", 409) from exc

    requester = db.session.get(User, req.user_id)
    return jsonify(
        {
            "message": "Membership request approved.",
            "membership_request": _serialize_membership_request(req, requester),
            "membership": {
                "user_id": membership.user_id,
                "club_id": membership.club_id,
                "role": membership.role,
                "joined_at": _iso_utc(membership.joined_at),
            },
        }
    ), 200


@bp.post("/<int:club_id>/membership-requests/<int:request_id>/reject")
@club_role_required("captain", "manager")
def reject_membership_request(club_id: int, request_id: int):
    """Reject a pending join request (Captain and Managers only, FR-45)."""
    req = MembershipRequest.query.filter_by(id=request_id, club_id=club_id).first()
    if req is None:
        raise APIError("Membership request not found.", 404)
    if req.status != "pending":
        raise APIError("This membership request has already been decided.", 400)

    req.status = "rejected"
    req.decided_by_id = g.current_user.id
    req.decided_at = utcnow()
    db.session.commit()

    requester = db.session.get(User, req.user_id)
    return jsonify(
        {
            "message": "Membership request rejected.",
            "membership_request": _serialize_membership_request(req, requester),
        }
    ), 200


@bp.post("/<int:club_id>/leave")
@club_role_required("member", "manager", "captain")
def leave_club(club_id: int):
    """Leave a club (FR-46). Captains must hand over the Captain role first."""
    membership: Membership = g.membership
    if membership.role == "captain":
        raise APIError("You must hand over the Captain role to another member before leaving the club.", 400)

    user_id = g.current_user.id
    db.session.delete(membership)
    _delete_upcoming_member_only_rsvps(user_id, club_id)
    db.session.commit()

    return jsonify({"message": "You have left the club."}), 200


@bp.delete("/<int:club_id>/members/<int:user_id>")
@club_role_required("captain", "manager")
def remove_member(club_id: int, user_id: int):
    """Remove a member from the club (FR-47).

    Captains and Managers can remove Members; only the Captain can remove a Manager;
    nobody can remove the Captain. Upcoming member-only RSVPs are also deleted.
    """
    target = Membership.query.filter_by(club_id=club_id, user_id=user_id).first()
    if target is None:
        raise APIError("User is not a member of this club.", 404)

    if target.role == "captain":
        raise APIError("The Captain cannot be removed from the club.", 403)

    if g.membership.role == "manager" and target.role != "member":
        raise APIError("Managers can only remove regular Members.", 403)

    db.session.delete(target)
    _delete_upcoming_member_only_rsvps(user_id, club_id)
    db.session.commit()

    return jsonify({"message": "Member removed from the club."}), 200
