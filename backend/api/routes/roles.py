"""Club role query and Captain role-management endpoints (WBS-8.1, FR-36..39)."""
from flask import Blueprint, g, jsonify, request

from ..authz import club_role_required, get_user_club_role, login_required
from ..errors import APIError
from ..extensions import db
from ..models import Club, Membership

bp = Blueprint("roles", __name__)


@bp.get("/<int:club_id>/my-role")
@login_required
def my_club_role(club_id: int):
    club = db.session.get(Club, club_id)
    if club is None or club.status != "approved":
        raise APIError("Club not found.", 404)

    role = get_user_club_role(g.current_user, club.id)
    return jsonify({"club_id": club.id, "role": role}), 200


@bp.patch("/<int:club_id>/members/<int:user_id>/role")
@club_role_required("captain")
def update_member_role(club_id: int, user_id: int):
    """Promote a Member to Manager or demote a Manager back to Member (Captain only, FR-37)."""
    data = request.get_json(silent=True) or {}
    new_role = data.get("role")
    if new_role not in ("member", "manager"):
        raise APIError("Role must be either 'member' or 'manager'.", 400)

    if user_id == g.current_user.id:
        raise APIError("Use captain handover to change the Captain role.", 400)

    target = Membership.query.filter_by(club_id=club_id, user_id=user_id).first()
    if target is None:
        raise APIError("User is not a member of this club.", 404)

    target.role = new_role
    db.session.commit()

    return jsonify(
        {
            "membership": {
                "user_id": target.user_id,
                "club_id": target.club_id,
                "role": target.role,
                "joined_at": target.joined_at.strftime("%Y-%m-%dT%H:%M:%SZ") if target.joined_at else None,
            }
        }
    ), 200


@bp.post("/<int:club_id>/captain-handover")
@club_role_required("captain")
def captain_handover(club_id: int):
    """Hand over the Captain role to another current member in one atomic transaction (FR-38)."""
    data = request.get_json(silent=True) or {}
    new_captain_id = data.get("new_captain_id")
    if not isinstance(new_captain_id, int) or isinstance(new_captain_id, bool):
        raise APIError("A valid new_captain_id is required.", 400)

    if new_captain_id == g.current_user.id:
        raise APIError("You are already the Captain of this club.", 400)

    target = Membership.query.filter_by(club_id=club_id, user_id=new_captain_id).first()
    if target is None:
        raise APIError("The new Captain must already be a member of this club.", 400)

    current_captain = g.membership

    # Demote the old Captain BEFORE promoting the new one inside one transaction
    # so UNIQUE(captain_flag, club_id) is never violated on intermediate statements.
    current_captain.role = "member"
    db.session.flush()
    target.role = "captain"
    db.session.commit()

    return jsonify(
        {
            "message": "Captain role handed over successfully.",
            "club_id": club_id,
            "captain_id": target.user_id,
            "previous_captain_id": current_captain.user_id,
        }
    ), 200
