"""Club lists shown on user profiles and who may see them (T-05, FR-20, FR-22, FR-48).

The club-visibility rule lives only here, so every endpoint that puts a user's clubs on a
profile filters them the same way, on the server.
"""
from ..errors import APIError
from ..extensions import db
from ..models import Club, Membership, User

CLUB_VISIBILITY_VALUES = ("clubs_and_roles", "clubs_only", "hidden")


def club_card(club: Club) -> dict:
    """Short club summary used in profile lists."""
    return {
        "id": club.id,
        "name": club.name,
        "kind": club.kind,
        "category": club.category,
        "logo_url": club.logo_url,
    }


def club_name_order():
    """Club names in alphabetical order with Turkish letters in place (DatabaseSchema.md, "Sorting").

    TiDB sorts with utf8mb4_0900_ai_ci; SQLite in the tests has no such collation.
    """
    if db.engine.dialect.name == "mysql":
        return Club.name.collate("utf8mb4_0900_ai_ci").asc()
    return Club.name.asc()


def validate_club_visibility(value) -> str:
    if not isinstance(value, str) or value not in CLUB_VISIBILITY_VALUES:
        raise APIError("Club visibility must be one of: clubs_and_roles, clubs_only, hidden.", 400)
    return value


def visible_clubs_for(profile_user: User, viewer: User | None) -> tuple[list[dict] | None, bool]:
    """Return (clubs, clubs_hidden) as the viewer is allowed to see them.

    Only approved clubs are listed. The owner and Platform Administrators always get the
    clubs with roles; everyone else gets what the profile user's club_visibility allows.
    With "clubs_only" the "role" key is left out; with "hidden" the clubs are None.
    """
    is_owner = viewer is not None and viewer.id == profile_user.id
    is_admin = viewer is not None and viewer.is_admin
    visibility = profile_user.club_visibility

    if not (is_owner or is_admin) and visibility == "hidden":
        return None, True

    rows = (
        db.session.query(Membership, Club)
        .join(Club, Club.id == Membership.club_id)
        .filter(Membership.user_id == profile_user.id, Club.status == "approved")
        .order_by(club_name_order(), Club.id.asc())
        .all()
    )

    if is_owner or is_admin or visibility == "clubs_and_roles":
        return [club_card(club) | {"role": membership.role} for membership, club in rows], False
    return [club_card(club) for _membership, club in rows], False  # clubs_only: no "role" key
