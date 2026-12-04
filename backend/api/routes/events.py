"""Event management (WBS-12.1), RSVP (WBS-13.1), and Personal Calendar (WBS-14.1) endpoints (FR-51..62)."""
from datetime import datetime, timezone

from flask import Blueprint, g, jsonify, request
from sqlalchemy import and_, or_

from ..authz import club_role_required, get_user_club_role, login_required, student_only
from ..errors import APIError
from ..extensions import db
from ..models import Club, Event, Follow, Membership, RSVP, User
from ..services.auth_service import utcnow

bp = Blueprint("events", __name__)

VALID_EVENT_TYPES = ("social", "lecture", "meeting", "workshop")
VALID_VISIBILITIES = ("public", "members")
VALID_RSVP_RESPONSES = ("going", "not_going")


def _iso_utc(dt: datetime | None) -> str | None:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ") if dt else None


def _parse_iso_utc(raw_value, *, field_name: str) -> datetime:
    """Parse an ISO 8601 datetime string and normalize to naive UTC datetime."""
    if not isinstance(raw_value, str) or not raw_value.strip():
        raise APIError(f"{field_name} is required.", 400)

    text = raw_value.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"

    try:
        dt = datetime.fromisoformat(text)
    except ValueError as exc:
        raise APIError(f"{field_name} must be a valid ISO 8601 date and time.", 400) from exc

    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _validate_required_text(value, *, field_name: str, max_length: int) -> str:
    if not isinstance(value, str) or not value.strip():
        raise APIError(f"{field_name} is required.", 400)
    cleaned = value.strip()
    if len(cleaned) > max_length:
        raise APIError(f"{field_name} must be at most {max_length} characters.", 400)
    return cleaned


def _validate_optional_text(value, *, field_name: str, max_length: int) -> str | None:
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


def _get_event_and_approved_club(event_id: int) -> tuple[Event, Club]:
    row = (
        db.session.query(Event, Club)
        .join(Club, Club.id == Event.club_id)
        .filter(Event.id == event_id, Club.status == "approved")
        .first()
    )
    if row is None:
        raise APIError("Event not found.", 404)
    return row


def _require_club_manager_or_captain(club_id: int) -> Membership:
    if g.current_user.is_admin:
        raise APIError("You do not have permission to manage events for this club.", 403)
    membership = Membership.query.filter_by(user_id=g.current_user.id, club_id=club_id).first()
    if membership is None or membership.role not in ("captain", "manager"):
        raise APIError("Only the Captain and Managers of this club can manage its events.", 403)
    return membership


def _is_club_member(user: User, club_id: int) -> bool:
    if user.is_admin:
        return False
    return Membership.query.filter_by(user_id=user.id, club_id=club_id).first() is not None


def _serialize_event_teaser(event: Event) -> dict:
    """Teaser representation of a member-only event for non-members (FR-55)."""
    return {
        "id": event.id,
        "club_id": event.club_id,
        "title": event.title,
        "event_type": event.event_type,
        "starts_at": _iso_utc(event.starts_at),
        "visibility": event.visibility,
        "is_teaser": True,
    }


def _serialize_event_full(event: Event, club: Club | None = None) -> dict:
    payload = {
        "id": event.id,
        "club_id": event.club_id,
        "created_by_id": event.created_by_id,
        "title": event.title,
        "description": event.description,
        "event_type": event.event_type,
        "starts_at": _iso_utc(event.starts_at),
        "ends_at": _iso_utc(event.ends_at),
        "location": event.location,
        "visibility": event.visibility,
        "is_teaser": False,
        "created_at": _iso_utc(event.created_at),
        "updated_at": _iso_utc(event.updated_at),
    }
    if club is not None:
        payload["club"] = {
            "id": club.id,
            "name": club.name,
            "logo_url": club.logo_url,
            "kind": club.kind,
            "category": club.category,
        }
    return payload


def _build_rsvp_lists(event_id: int) -> tuple[list[dict], list[dict]]:
    rows = (
        db.session.query(RSVP, User)
        .join(User, User.id == RSVP.user_id)
        .filter(RSVP.event_id == event_id)
        .order_by(RSVP.responded_at.asc())
        .all()
    )
    going: list[dict] = []
    not_going: list[dict] = []
    for rsvp, user in rows:
        entry = {
            "user_id": user.id,
            "name": user.name,
            "photo_url": user.photo_url,
            "department": user.department,
            "study_year": user.study_year,
            "responded_at": _iso_utc(rsvp.responded_at),
        }
        if rsvp.response == "going":
            going.append(entry)
        else:
            not_going.append(entry)
    return going, not_going


# ---------------------------------------------------------------------------
# WBS-12.1: Event Management
# ---------------------------------------------------------------------------


@bp.post("/clubs/<int:club_id>/events")
@club_role_required("captain", "manager")
def create_event(club_id: int):
    """Create a new event for an approved club (Captain and Managers only, FR-51, FR-52)."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise APIError("Request body must be a JSON object.", 400)

    title = _validate_required_text(data.get("title"), field_name="Title", max_length=200)
    location = _validate_required_text(data.get("location"), field_name="Location", max_length=255)
    description = _validate_optional_text(data.get("description"), field_name="Description", max_length=5000)

    event_type = data.get("event_type")
    if event_type not in VALID_EVENT_TYPES:
        raise APIError(f"Event type must be one of: {', '.join(VALID_EVENT_TYPES)}.", 400)

    visibility = data.get("visibility")
    if visibility not in VALID_VISIBILITIES:
        raise APIError(f"Visibility must be one of: {', '.join(VALID_VISIBILITIES)}.", 400)

    starts_at = _parse_iso_utc(data.get("starts_at"), field_name="Start date and time")
    if starts_at <= utcnow():
        raise APIError("Event start time cannot be in the past.", 400)

    ends_at = None
    if data.get("ends_at") is not None and data.get("ends_at") != "":
        ends_at = _parse_iso_utc(data.get("ends_at"), field_name="End date and time")
        if ends_at < starts_at:
            raise APIError("Event end time cannot be earlier than start time.", 400)

    event = Event(
        club_id=club_id,
        created_by_id=g.current_user.id,
        title=title,
        description=description,
        event_type=event_type,
        starts_at=starts_at,
        ends_at=ends_at,
        location=location,
        visibility=visibility,
    )
    db.session.add(event)
    db.session.commit()

    return jsonify({"event": _serialize_event_full(event, g.club)}), 201


@bp.get("/clubs/<int:club_id>/events")
@login_required
def list_club_events(club_id: int):
    """List an approved club's events with teaser filtering for non-members (FR-41, FR-54, FR-55)."""
    club = db.session.get(Club, club_id)
    if club is None or club.status != "approved":
        raise APIError("Club not found.", 404)

    include_past = request.args.get("include_past", "false").lower() == "true"
    query = Event.query.filter(Event.club_id == club.id)
    if not include_past:
        query = query.filter(Event.starts_at >= utcnow())

    events = query.order_by(Event.starts_at.asc()).all()
    is_member = get_user_club_role(g.current_user, club.id) in ("member", "manager", "captain")

    items = [
        _serialize_event_teaser(ev)
        if (ev.visibility == "members" and not is_member)
        else _serialize_event_full(ev)
        for ev in events
    ]
    return jsonify({"club_id": club.id, "events": items}), 200


@bp.get("/events/<int:event_id>")
@login_required
def get_event_detail(event_id: int):
    """View full event page with RSVP counts and lists (FR-54, FR-59)."""
    event, club = _get_event_and_approved_club(event_id)
    user = g.current_user

    if event.visibility == "members" and not _is_club_member(user, club.id):
        raise APIError("This event is only visible to members of the club.", 403)

    going, not_going = _build_rsvp_lists(event.id)
    my_rsvp = None
    if not user.is_admin:
        rsvp_row = db.session.get(RSVP, (user.id, event.id))
        my_rsvp = rsvp_row.response if rsvp_row else None

    payload = _serialize_event_full(event, club)
    payload["my_rsvp"] = my_rsvp
    payload["rsvp_counts"] = {"going": len(going), "not_going": len(not_going)}
    payload["going"] = going
    payload["not_going"] = not_going

    return jsonify({"event": payload}), 200


@bp.patch("/events/<int:event_id>")
@login_required
def update_event(event_id: int):
    """Edit an event (Captain and Managers only, FR-52, FR-53)."""
    event, club = _get_event_and_approved_club(event_id)
    _require_club_manager_or_captain(club.id)

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise APIError("Request body must be a JSON object.", 400)

    old_visibility = event.visibility

    if "title" in data:
        event.title = _validate_required_text(data["title"], field_name="Title", max_length=200)

    if "location" in data:
        event.location = _validate_required_text(data["location"], field_name="Location", max_length=255)

    if "description" in data:
        event.description = _validate_optional_text(data["description"], field_name="Description", max_length=5000)

    if "event_type" in data:
        if data["event_type"] not in VALID_EVENT_TYPES:
            raise APIError(f"Event type must be one of: {', '.join(VALID_EVENT_TYPES)}.", 400)
        event.event_type = data["event_type"]

    if "visibility" in data:
        if data["visibility"] not in VALID_VISIBILITIES:
            raise APIError(f"Visibility must be one of: {', '.join(VALID_VISIBILITIES)}.", 400)
        event.visibility = data["visibility"]

    if "starts_at" in data:
        event.starts_at = _parse_iso_utc(data["starts_at"], field_name="Start date and time")

    if "ends_at" in data:
        if data["ends_at"] is None or data["ends_at"] == "":
            event.ends_at = None
        else:
            event.ends_at = _parse_iso_utc(data["ends_at"], field_name="End date and time")

    # FR-52: start time cannot be in the past on edit, and end time cannot precede start time
    if event.starts_at <= utcnow():
        db.session.rollback()
        raise APIError("Event start time cannot be in the past.", 400)

    if event.ends_at is not None and event.ends_at < event.starts_at:
        db.session.rollback()
        raise APIError("Event end time cannot be earlier than start time.", 400)

    # FR-53: changing a public event to member-only deletes RSVPs of non-members
    if old_visibility == "public" and event.visibility == "members":
        member_ids_subq = (
            db.session.query(Membership.user_id)
            .filter(Membership.club_id == club.id)
            .subquery()
        )
        RSVP.query.filter(
            RSVP.event_id == event.id,
            ~RSVP.user_id.in_(db.session.query(member_ids_subq.c.user_id)),
        ).delete(synchronize_session=False)

    db.session.commit()
    return jsonify({"event": _serialize_event_full(event, club)}), 200


@bp.delete("/events/<int:event_id>")
@login_required
def delete_event(event_id: int):
    """Delete an event and cascade-delete all of its RSVPs (Captain and Managers only, FR-53)."""
    event, club = _get_event_and_approved_club(event_id)
    _require_club_manager_or_captain(club.id)

    db.session.delete(event)
    db.session.commit()
    return jsonify({"message": "Event deleted successfully."}), 200


# ---------------------------------------------------------------------------
# WBS-13.1: RSVP
# ---------------------------------------------------------------------------


@bp.route("/events/<int:event_id>/rsvp", methods=["PUT", "POST"])
@student_only
def upsert_rsvp(event_id: int):
    """Submit or update a going / not_going RSVP before the event starts (FR-57, FR-58)."""
    event, club = _get_event_and_approved_club(event_id)
    user = g.current_user

    data = request.get_json(silent=True) or {}
    response_value = data.get("response")
    if response_value not in VALID_RSVP_RESPONSES:
        raise APIError("RSVP response must be 'going' or 'not_going'.", 400)

    if event.visibility == "members" and not _is_club_member(user, club.id):
        raise APIError("Only members of this club can RSVP to member-only events.", 403)

    # FR-57: RSVPs are accepted only until the event starts
    if event.starts_at <= utcnow():
        raise APIError("RSVPs are closed once the event has started.", 400)

    rsvp = db.session.get(RSVP, (user.id, event.id))
    if rsvp is None:
        rsvp = RSVP(user_id=user.id, event_id=event.id, response=response_value)
        db.session.add(rsvp)
    else:
        rsvp.response = response_value
        rsvp.responded_at = utcnow()

    db.session.commit()

    going, not_going = _build_rsvp_lists(event.id)
    return jsonify(
        {
            "rsvp": {
                "user_id": rsvp.user_id,
                "event_id": rsvp.event_id,
                "response": rsvp.response,
                "responded_at": _iso_utc(rsvp.responded_at),
            },
            "rsvp_counts": {"going": len(going), "not_going": len(not_going)},
        }
    ), 200


@bp.get("/events/<int:event_id>/rsvps")
@login_required
def list_event_rsvps(event_id: int):
    """Return the going and not_going counts and lists for an event (FR-59)."""
    event, club = _get_event_and_approved_club(event_id)

    if event.visibility == "members" and not _is_club_member(g.current_user, club.id):
        raise APIError("This event is only visible to members of the club.", 403)

    going, not_going = _build_rsvp_lists(event.id)
    return jsonify(
        {
            "event_id": event.id,
            "counts": {"going": len(going), "not_going": len(not_going)},
            "going": going,
            "not_going": not_going,
        }
    ), 200


# ---------------------------------------------------------------------------
# WBS-14.1: Personal Calendar
# ---------------------------------------------------------------------------


@bp.get("/calendar")
@login_required
def get_personal_calendar():
    """Return the user's upcoming authorized events in chronological order (FR-60..62).

    Includes:
    - All upcoming events (public and member-only) of clubs the user belongs to
    - Upcoming public events of clubs the user follows
    - Every other upcoming public event the user answered 'going' to
    Events the user answered 'going' to are flagged with `highlighted: true`.
    """
    user = g.current_user
    if user.is_admin:
        return jsonify({"events": []}), 200

    now = utcnow()
    range_from = now
    if request.args.get("from"):
        parsed_from = _parse_iso_utc(request.args.get("from"), field_name="from")
        # Never expose past events in the upcoming personal calendar (FR-60)
        range_from = max(now, parsed_from)

    range_to = None
    if request.args.get("to"):
        range_to = _parse_iso_utc(request.args.get("to"), field_name="to")

    member_club_ids = [
        cid for (cid,) in db.session.query(Membership.club_id).filter(Membership.user_id == user.id).all()
    ]
    followed_club_ids = [
        cid for (cid,) in db.session.query(Follow.club_id).filter(Follow.user_id == user.id).all()
    ]
    user_rsvps = {
        rsvp.event_id: rsvp.response
        for rsvp in RSVP.query.filter(RSVP.user_id == user.id).all()
    }
    going_event_ids = [eid for eid, resp in user_rsvps.items() if resp == "going"]

    conditions = []
    if member_club_ids:
        conditions.append(Event.club_id.in_(member_club_ids))
    if followed_club_ids:
        conditions.append(and_(Event.club_id.in_(followed_club_ids), Event.visibility == "public"))
    if going_event_ids:
        conditions.append(and_(Event.id.in_(going_event_ids), Event.visibility == "public"))

    if not conditions:
        return jsonify({"events": []}), 200

    query = (
        db.session.query(Event, Club)
        .join(Club, Club.id == Event.club_id)
        .filter(
            Club.status == "approved",
            Event.starts_at >= range_from,
            or_(*conditions),
        )
    )
    if range_to is not None:
        query = query.filter(Event.starts_at <= range_to)

    rows = query.order_by(Event.starts_at.asc(), Event.id.asc()).all()

    events = []
    for event, club in rows:
        item = _serialize_event_full(event, club)
        my_rsvp = user_rsvps.get(event.id)
        item["my_rsvp"] = my_rsvp
        item["highlighted"] = my_rsvp == "going"
        events.append(item)

    return jsonify({"events": events}), 200
