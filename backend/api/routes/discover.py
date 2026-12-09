"""Discover, search, and filtering endpoints for clubs, public events, and popular posts (WBS-18.1, FR-75..79)."""
import math
import unicodedata

from flask import Blueprint, g, jsonify, request
from sqlalchemy import func

from ..authz import login_required
from ..errors import APIError
from ..extensions import db
from ..models import Club, Comment, Event, Follow, Like, Membership, Post, PostMedia, RSVP
from ..services.auth_service import utcnow

bp = Blueprint("discover", __name__)

VALID_CLUB_KINDS = ("club", "project_team")
VALID_CLUB_CATEGORIES = (
    "technology",
    "engineering",
    "science",
    "arts",
    "music",
    "sports",
    "culture",
    "social",
    "career",
    "entrepreneurship",
    "other",
)
VALID_EVENT_TYPES = ("social", "lecture", "meeting", "workshop")

DEFAULT_PER_PAGE = 20  # FR-79: 20 items per page
MAX_PER_PAGE = 100

# Turkish-aware fold map used on SQLite (tests) where utf8mb4_0900_ai_ci is unavailable
_TURKISH_FOLD_TABLE = str.maketrans(
    {
        "ı": "i",
        "İ": "i",
        "I": "i",
        "ç": "c",
        "Ç": "c",
        "ğ": "g",
        "Ğ": "g",
        "ö": "o",
        "Ö": "o",
        "ş": "s",
        "Ş": "s",
        "ü": "u",
        "Ü": "u",
    }
)


def _iso_utc(dt) -> str | None:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ") if dt else None


def _is_mysql_dialect() -> bool:
    return db.engine.dialect.name == "mysql"


def _turkish_fold(text: str) -> str:
    """Fold Turkish letters, diacritics, and case so 'cevre' matches 'Çevre' and 'isik' matches 'Işık'."""
    folded = text.translate(_TURKISH_FOLD_TABLE).casefold()
    normalized = unicodedata.normalize("NFKD", folded)
    return "".join(ch for ch in normalized if not unicodedata.combining(ch))


def _parse_pagination() -> tuple[int, int]:
    raw_page = request.args.get("page", "1")
    raw_per_page = request.args.get("per_page", str(DEFAULT_PER_PAGE))
    try:
        page = int(raw_page)
        per_page = int(raw_per_page)
    except ValueError as exc:
        raise APIError("Pagination parameters 'page' and 'per_page' must be integers.", 400) from exc

    if page < 1:
        raise APIError("Parameter 'page' must be at least 1.", 400)
    if per_page < 1 or per_page > MAX_PER_PAGE:
        raise APIError(f"Parameter 'per_page' must be between 1 and {MAX_PER_PAGE}.", 400)
    return page, per_page


def _parse_search_term() -> str | None:
    raw = request.args.get("q")
    if raw is None:
        return None
    cleaned = raw.strip()
    return cleaned or None


def _validate_category(raw: str | None) -> str | None:
    if raw is None or raw == "":
        return None
    if raw not in VALID_CLUB_CATEGORIES:
        raise APIError(f"Category must be one of: {', '.join(VALID_CLUB_CATEGORIES)}.", 400)
    return raw


def _validate_kind(raw: str | None) -> str | None:
    if raw is None or raw == "":
        return None
    if raw not in VALID_CLUB_KINDS:
        raise APIError("Type (kind) must be either 'club' or 'project_team'.", 400)
    return raw


def _validate_event_type(raw: str | None) -> str | None:
    if raw is None or raw == "":
        return None
    if raw not in VALID_EVENT_TYPES:
        raise APIError(f"Event type must be one of: {', '.join(VALID_EVENT_TYPES)}.", 400)
    return raw


def _apply_mysql_turkish_contains(query, column, term: str):
    """Apply TiDB/MySQL Turkish-aware case/accent-insensitive substring filter (DatabaseSchema.md)."""
    searchable = func.replace(column, "ı", "i").collate("utf8mb4_0900_ai_ci")
    return query.filter(searchable.contains(term.replace("ı", "i"), autoescape=True))


# ---------------------------------------------------------------------------
# GET /api/discover/clubs
# ---------------------------------------------------------------------------


@bp.get("/clubs")
@login_required
def discover_clubs():
    """Browse, search, and filter approved clubs and project teams (FR-75..79)."""
    page, per_page = _parse_pagination()
    term = _parse_search_term()
    category = _validate_category(request.args.get("category"))
    kind = _validate_kind(request.args.get("kind"))

    # FR-78: Never show pending or rejected clubs in Discover
    query = Club.query.filter(Club.status == "approved")
    if category is not None:
        query = query.filter(Club.category == category)
    if kind is not None:
        query = query.filter(Club.kind == kind)

    if _is_mysql_dialect():
        if term is not None:
            query = _apply_mysql_turkish_contains(query, Club.name, term)
        total = query.count()
        clubs = (
            query.order_by(Club.name.collate("utf8mb4_0900_ai_ci").asc(), Club.id.asc())
            .offset((page - 1) * per_page)
            .limit(per_page)
            .all()
        )
    else:
        all_clubs = query.all()
        if term is not None:
            folded_term = _turkish_fold(term)
            all_clubs = [c for c in all_clubs if folded_term in _turkish_fold(c.name)]
        all_clubs.sort(key=lambda c: (_turkish_fold(c.name), c.id))
        total = len(all_clubs)
        start = (page - 1) * per_page
        clubs = all_clubs[start : start + per_page]

    total_pages = math.ceil(total / per_page) if total > 0 else 0

    if not clubs:
        return jsonify(
            {
                "clubs": [],
                "total": total,
                "page": page,
                "per_page": per_page,
                "total_pages": total_pages,
                "has_next": page < total_pages,
            }
        ), 200

    club_ids = [club.id for club in clubs]
    user = g.current_user

    member_counts = dict(
        db.session.query(Membership.club_id, func.count(Membership.id))
        .filter(Membership.club_id.in_(club_ids))
        .group_by(Membership.club_id)
        .all()
    )
    follower_counts = dict(
        db.session.query(Follow.club_id, func.count(Follow.user_id))
        .filter(Follow.club_id.in_(club_ids))
        .group_by(Follow.club_id)
        .all()
    )

    roles_by_club: dict[int, str] = {}
    followed_club_ids: set[int] = set()
    if not user.is_admin:
        roles_by_club = dict(
            db.session.query(Membership.club_id, Membership.role)
            .filter(Membership.user_id == user.id, Membership.club_id.in_(club_ids))
            .all()
        )
        followed_club_ids = {
            cid
            for (cid,) in db.session.query(Follow.club_id)
            .filter(Follow.user_id == user.id, Follow.club_id.in_(club_ids))
            .all()
        }

    items = []
    for club in clubs:
        my_role = "admin" if user.is_admin else roles_by_club.get(club.id, "student")
        items.append(
            {
                "id": club.id,
                "name": club.name,
                "kind": club.kind,
                "category": club.category,
                "description": club.description,
                "logo_url": club.logo_url,
                "contact_info": club.contact_info,
                "member_count": member_counts.get(club.id, 0),
                "follower_count": follower_counts.get(club.id, 0),
                "my_role": my_role,
                "is_following": club.id in followed_club_ids,
                "created_at": _iso_utc(club.created_at),
            }
        )

    return jsonify(
        {
            "clubs": items,
            "total": total,
            "page": page,
            "per_page": per_page,
            "total_pages": total_pages,
            "has_next": page < total_pages,
        }
    ), 200


# ---------------------------------------------------------------------------
# GET /api/discover/events
# ---------------------------------------------------------------------------


@bp.get("/events")
@login_required
def discover_events():
    """Browse, search, and filter upcoming public events, soonest first (FR-75..79)."""
    page, per_page = _parse_pagination()
    term = _parse_search_term()
    raw_event_type = request.args.get("event_type") or request.args.get("type")
    event_type = _validate_event_type(raw_event_type)
    category = _validate_category(request.args.get("category"))

    now = utcnow()
    # FR-78: Only upcoming public events of approved clubs ever appear in Discover
    query = (
        db.session.query(Event, Club)
        .join(Club, Club.id == Event.club_id)
        .filter(
            Club.status == "approved",
            Event.visibility == "public",
            Event.starts_at >= now,
        )
    )
    if event_type is not None:
        query = query.filter(Event.event_type == event_type)
    if category is not None:
        query = query.filter(Club.category == category)

    if _is_mysql_dialect():
        if term is not None:
            query = _apply_mysql_turkish_contains(query, Event.title, term)
        total = query.count()
        rows = (
            query.order_by(Event.starts_at.asc(), Event.id.asc())
            .offset((page - 1) * per_page)
            .limit(per_page)
            .all()
        )
    else:
        all_rows = query.order_by(Event.starts_at.asc(), Event.id.asc()).all()
        if term is not None:
            folded_term = _turkish_fold(term)
            all_rows = [(ev, cl) for ev, cl in all_rows if folded_term in _turkish_fold(ev.title)]
        total = len(all_rows)
        start = (page - 1) * per_page
        rows = all_rows[start : start + per_page]

    total_pages = math.ceil(total / per_page) if total > 0 else 0

    if not rows:
        return jsonify(
            {
                "events": [],
                "total": total,
                "page": page,
                "per_page": per_page,
                "total_pages": total_pages,
                "has_next": page < total_pages,
            }
        ), 200

    event_ids = [ev.id for ev, _ in rows]
    user = g.current_user

    rsvp_count_rows = (
        db.session.query(RSVP.event_id, RSVP.response, func.count(RSVP.user_id))
        .filter(RSVP.event_id.in_(event_ids))
        .group_by(RSVP.event_id, RSVP.response)
        .all()
    )
    counts_by_event: dict[int, dict[str, int]] = {eid: {"going": 0, "not_going": 0} for eid in event_ids}
    for eid, resp, cnt in rsvp_count_rows:
        counts_by_event[eid][resp] = cnt

    my_rsvps: dict[int, str] = {}
    if not user.is_admin:
        my_rsvps = dict(
            db.session.query(RSVP.event_id, RSVP.response)
            .filter(RSVP.user_id == user.id, RSVP.event_id.in_(event_ids))
            .all()
        )

    items = []
    for ev, club in rows:
        items.append(
            {
                "id": ev.id,
                "club_id": ev.club_id,
                "title": ev.title,
                "description": ev.description,
                "event_type": ev.event_type,
                "starts_at": _iso_utc(ev.starts_at),
                "ends_at": _iso_utc(ev.ends_at),
                "location": ev.location,
                "visibility": ev.visibility,
                "created_at": _iso_utc(ev.created_at),
                "club": {
                    "id": club.id,
                    "name": club.name,
                    "logo_url": club.logo_url,
                    "kind": club.kind,
                    "category": club.category,
                },
                "rsvp_counts": counts_by_event[ev.id],
                "my_rsvp": my_rsvps.get(ev.id),
            }
        )

    return jsonify(
        {
            "events": items,
            "total": total,
            "page": page,
            "per_page": per_page,
            "total_pages": total_pages,
            "has_next": page < total_pages,
        }
    ), 200


# ---------------------------------------------------------------------------
# GET /api/discover/posts
# ---------------------------------------------------------------------------


@bp.get("/posts")
@login_required
def discover_popular_posts():
    """Browse popular posts from approved clubs ranked by number of likes (FR-67, FR-75, FR-78, FR-79)."""
    page, per_page = _parse_pagination()
    category = _validate_category(request.args.get("category"))

    like_counts_subq = (
        db.session.query(
            Like.post_id.label("post_id"),
            func.count(Like.user_id).label("like_count"),
        )
        .group_by(Like.post_id)
        .subquery()
    )

    like_count_expr = func.coalesce(like_counts_subq.c.like_count, 0)

    base_query = (
        db.session.query(Post, Club, like_count_expr.label("like_count"))
        .join(Club, Club.id == Post.club_id)
        .outerjoin(like_counts_subq, like_counts_subq.c.post_id == Post.id)
        .filter(Club.status == "approved")
    )
    if category is not None:
        base_query = base_query.filter(Club.category == category)

    total = base_query.count()
    total_pages = math.ceil(total / per_page) if total > 0 else 0

    rows = (
        base_query.order_by(like_count_expr.desc(), Post.created_at.desc(), Post.id.desc())
        .offset((page - 1) * per_page)
        .limit(per_page)
        .all()
    )

    if not rows:
        return jsonify(
            {
                "posts": [],
                "total": total,
                "page": page,
                "per_page": per_page,
                "total_pages": total_pages,
                "has_next": page < total_pages,
            }
        ), 200

    post_ids = [post.id for post, _, _ in rows]
    user = g.current_user

    comment_counts = dict(
        db.session.query(Comment.post_id, func.count(Comment.id))
        .filter(Comment.post_id.in_(post_ids))
        .group_by(Comment.post_id)
        .all()
    )

    media_rows = (
        PostMedia.query.filter(PostMedia.post_id.in_(post_ids))
        .order_by(PostMedia.post_id.asc(), PostMedia.position.asc(), PostMedia.id.asc())
        .all()
    )
    media_by_post: dict[int, list[dict]] = {pid: [] for pid in post_ids}
    for m in media_rows:
        media_by_post[m.post_id].append(
            {
                "id": m.id,
                "media_type": m.media_type,
                "url": m.url,
                "position": m.position,
            }
        )

    liked_post_ids: set[int] = set()
    if not user.is_admin:
        liked_post_ids = {
            pid
            for (pid,) in db.session.query(Like.post_id)
            .filter(Like.user_id == user.id, Like.post_id.in_(post_ids))
            .all()
        }

    items = []
    for post, club, like_count in rows:
        items.append(
            {
                "id": post.id,
                "club_id": post.club_id,
                "author_id": post.author_id,
                "body": post.body,
                "media": media_by_post[post.id],
                "like_count": int(like_count),
                "comment_count": comment_counts.get(post.id, 0),
                "liked": post.id in liked_post_ids,
                "created_at": _iso_utc(post.created_at),
                "updated_at": _iso_utc(post.updated_at),
                "club": {
                    "id": club.id,
                    "name": club.name,
                    "logo_url": club.logo_url,
                    "kind": club.kind,
                    "category": club.category,
                },
            }
        )

    return jsonify(
        {
            "posts": items,
            "total": total,
            "page": page,
            "per_page": per_page,
            "total_pages": total_pages,
            "has_next": page < total_pages,
        }
    ), 200
