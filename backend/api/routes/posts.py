"""Posts & media CRUD (WBS-15.1) and Club / Personal Home Feeds (WBS-17.1) (FR-63..67, FR-71..73)."""
import math
from urllib.parse import urlparse

from flask import Blueprint, g, jsonify, request
from sqlalchemy import func

from ..authz import club_role_required, login_required
from ..errors import APIError
from ..extensions import db
from ..models import Club, Comment, Follow, Like, Membership, Post, PostMedia
from ..services.media_service import delete_cloudinary_asset

bp = Blueprint("posts", __name__)

MAX_MEDIA_PER_POST = 10
MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB (FR-64)
MAX_VIDEO_BYTES = 50 * 1024 * 1024  # 50 MB (FR-64)
ALLOWED_IMAGE_FORMATS = {"jpg", "jpeg", "png", "webp"}
ALLOWED_VIDEO_FORMATS = {"mp4", "mov"}

DEFAULT_PER_PAGE = 20  # FR-73: 20 posts per page
MAX_PER_PAGE = 100


def _iso_utc(dt) -> str | None:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ") if dt else None


def _parse_pagination() -> tuple[int, int]:
    """Parse ?page and ?per_page query parameters (defaults to 20 per page, FR-73)."""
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


def _extract_extension(url: str) -> str | None:
    path = urlparse(url).path
    if "." not in path.rsplit("/", 1)[-1]:
        return None
    ext = path.rsplit(".", 1)[-1].lower()
    return ext if ext.isalnum() and len(ext) <= 10 else None


def _validate_post_body(raw_body) -> str | None:
    if raw_body is None:
        return None
    if not isinstance(raw_body, str):
        raise APIError("Post body must be text.", 400)
    cleaned = raw_body.strip()
    if not cleaned:
        return None
    if len(cleaned) > 10000:
        raise APIError("Post body must be at most 10000 characters.", 400)
    return cleaned


def _validate_media_list(raw_media) -> list[dict]:
    """Validate media attachment descriptors against FR-64 rules."""
    if raw_media is None:
        return []
    if not isinstance(raw_media, list):
        raise APIError("Media must be a list of items.", 400)
    if len(raw_media) > MAX_MEDIA_PER_POST:
        raise APIError(f"A post can contain at most {MAX_MEDIA_PER_POST} photos or videos.", 400)

    validated: list[dict] = []
    for index, item in enumerate(raw_media):
        if not isinstance(item, dict):
            raise APIError("Each media item must be an object.", 400)

        media_type = item.get("media_type")
        if media_type not in ("image", "video"):
            raise APIError("Media type must be 'image' or 'video'.", 400)

        url = item.get("url")
        if not isinstance(url, str) or not url.strip():
            raise APIError("Each media item must include a valid http(s) URL.", 400)
        url = url.strip()
        if len(url) > 500 or not (url.startswith("https://") or url.startswith("http://")):
            raise APIError("Each media item must include a valid http(s) URL (max 500 characters).", 400)

        public_id = item.get("public_id")
        if public_id is not None:
            if not isinstance(public_id, str) or len(public_id.strip()) > 255:
                raise APIError("Media public_id must be text (max 255 characters).", 400)
            public_id = public_id.strip() or None

        # Validate file format if provided explicitly or inferable from the URL extension (FR-64)
        raw_format = item.get("format")
        fmt = (
            raw_format.strip().lower().lstrip(".")
            if isinstance(raw_format, str) and raw_format.strip()
            else _extract_extension(url)
        )
        allowed_formats = ALLOWED_IMAGE_FORMATS if media_type == "image" else ALLOWED_VIDEO_FORMATS
        if fmt is not None and fmt not in allowed_formats:
            if media_type == "image":
                raise APIError("Photos must be in JPEG, PNG, or WebP format.", 400)
            raise APIError("Videos must be in MP4 or MOV format.", 400)

        # Validate reported file size when supplied (FR-64)
        file_size = item.get("file_size", item.get("bytes"))
        if file_size is not None:
            if isinstance(file_size, bool) or not isinstance(file_size, (int, float)) or file_size <= 0:
                raise APIError("Media file size must be a positive number.", 400)
            max_bytes = MAX_IMAGE_BYTES if media_type == "image" else MAX_VIDEO_BYTES
            if file_size > max_bytes:
                limit_mb = max_bytes // (1024 * 1024)
                label = "Photos" if media_type == "image" else "Videos"
                raise APIError(f"{label} must be at most {limit_mb} MB.", 400)

        position = item.get("position", index)
        if isinstance(position, bool) or not isinstance(position, int) or position < 0:
            raise APIError("Media position must be a non-negative integer.", 400)

        validated.append(
            {
                "media_type": media_type,
                "url": url,
                "public_id": public_id,
                "position": position,
            }
        )

    validated.sort(key=lambda m: m["position"])
    for idx, item in enumerate(validated):
        item["position"] = idx
    return validated


def _require_club_manager_or_captain(club_id: int) -> Membership:
    if g.current_user.is_admin:
        raise APIError("You do not have permission to manage posts for this club.", 403)
    membership = Membership.query.filter_by(user_id=g.current_user.id, club_id=club_id).first()
    if membership is None or membership.role not in ("captain", "manager"):
        raise APIError("Only the Captain and Managers of this club can manage its posts.", 403)
    return membership


def serialize_posts(posts: list[Post], *, viewer_id: int | None, viewer_is_admin: bool = False) -> list[dict]:
    """Batch-serialize posts with club info, media, like/comment counts, and liked flag (FR-67)."""
    if not posts:
        return []

    post_ids = [p.id for p in posts]
    club_ids = list({p.club_id for p in posts})

    clubs_by_id = {c.id: c for c in Club.query.filter(Club.id.in_(club_ids)).all()}

    media_by_post: dict[int, list[dict]] = {pid: [] for pid in post_ids}
    media_rows = (
        PostMedia.query.filter(PostMedia.post_id.in_(post_ids))
        .order_by(PostMedia.post_id.asc(), PostMedia.position.asc(), PostMedia.id.asc())
        .all()
    )
    for m in media_rows:
        media_by_post[m.post_id].append(
            {
                "id": m.id,
                "media_type": m.media_type,
                "url": m.url,
                "public_id": m.public_id,
                "position": m.position,
            }
        )

    like_counts = dict(
        db.session.query(Like.post_id, func.count(Like.user_id))
        .filter(Like.post_id.in_(post_ids))
        .group_by(Like.post_id)
        .all()
    )
    comment_counts = dict(
        db.session.query(Comment.post_id, func.count(Comment.id))
        .filter(Comment.post_id.in_(post_ids))
        .group_by(Comment.post_id)
        .all()
    )

    liked_post_ids: set[int] = set()
    if viewer_id is not None and not viewer_is_admin:
        liked_post_ids = {
            pid
            for (pid,) in db.session.query(Like.post_id)
            .filter(Like.user_id == viewer_id, Like.post_id.in_(post_ids))
            .all()
        }

    result = []
    for post in posts:
        club = clubs_by_id.get(post.club_id)
        result.append(
            {
                "id": post.id,
                "club_id": post.club_id,
                "author_id": post.author_id,
                "body": post.body,
                "media": media_by_post.get(post.id, []),
                "like_count": like_counts.get(post.id, 0),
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
                }
                if club
                else None,
            }
        )
    return result


# ---------------------------------------------------------------------------
# WBS-15.1: Posts & Media CRUD
# ---------------------------------------------------------------------------


@bp.post("/clubs/<int:club_id>/posts")
@club_role_required("captain", "manager")
def create_post(club_id: int):
    """Publish a post with text, media, or both on behalf of a club (FR-63, FR-64)."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise APIError("Request body must be a JSON object.", 400)

    body = _validate_post_body(data.get("body"))
    media_items = _validate_media_list(data.get("media"))

    if body is None and not media_items:
        raise APIError("A post must contain text, at least one photo or video, or both.", 400)

    post = Post(club_id=club_id, author_id=g.current_user.id, body=body)
    db.session.add(post)
    db.session.flush()

    for item in media_items:
        db.session.add(
            PostMedia(
                post_id=post.id,
                media_type=item["media_type"],
                url=item["url"],
                public_id=item["public_id"],
                position=item["position"],
            )
        )

    db.session.commit()
    serialized = serialize_posts([post], viewer_id=g.current_user.id, viewer_is_admin=g.current_user.is_admin)[0]
    return jsonify({"post": serialized}), 201


@bp.get("/posts/<int:post_id>")
@login_required
def get_post(post_id: int):
    """Retrieve a single post from an approved club (FR-67)."""
    row = (
        db.session.query(Post)
        .join(Club, Club.id == Post.club_id)
        .filter(Post.id == post_id, Club.status == "approved")
        .first()
    )
    if row is None:
        raise APIError("Post not found.", 404)

    serialized = serialize_posts([row], viewer_id=g.current_user.id, viewer_is_admin=g.current_user.is_admin)[0]
    return jsonify({"post": serialized}), 200


@bp.patch("/posts/<int:post_id>")
@login_required
def update_post(post_id: int):
    """Edit a post's text and/or media list; removed media are deleted from Cloudinary (FR-66)."""
    post = (
        db.session.query(Post)
        .join(Club, Club.id == Post.club_id)
        .filter(Post.id == post_id, Club.status == "approved")
        .first()
    )
    if post is None:
        raise APIError("Post not found.", 404)

    _require_club_manager_or_captain(post.club_id)

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise APIError("Request body must be a JSON object.", 400)

    new_body = post.body
    if "body" in data:
        new_body = _validate_post_body(data["body"])

    removed_assets: list[tuple[str, str]] = []

    if "media" in data:
        new_media_items = _validate_media_list(data["media"])
        if new_body is None and not new_media_items:
            raise APIError("A post must contain text, at least one photo or video, or both.", 400)

        new_public_ids = {m["public_id"] for m in new_media_items if m["public_id"]}
        for existing in list(post.media):
            if existing.public_id and existing.public_id not in new_public_ids:
                removed_assets.append((existing.public_id, existing.media_type))

        post.media.clear()
        db.session.flush()
        for item in new_media_items:
            post.media.append(
                PostMedia(
                    media_type=item["media_type"],
                    url=item["url"],
                    public_id=item["public_id"],
                    position=item["position"],
                )
            )
    else:
        if new_body is None and len(post.media) == 0:
            raise APIError("A post must contain text, at least one photo or video, or both.", 400)

    post.body = new_body
    db.session.commit()

    # Delete removed files from Cloudinary after DB commit succeeds (FR-66)
    for public_id, media_type in removed_assets:
        delete_cloudinary_asset(public_id, resource_type=media_type)

    serialized = serialize_posts([post], viewer_id=g.current_user.id, viewer_is_admin=g.current_user.is_admin)[0]
    return jsonify({"post": serialized}), 200


@bp.delete("/posts/<int:post_id>")
@login_required
def delete_post(post_id: int):
    """Delete a post, its likes, comments, and Cloudinary media files (FR-66)."""
    post = (
        db.session.query(Post)
        .join(Club, Club.id == Post.club_id)
        .filter(Post.id == post_id, Club.status == "approved")
        .first()
    )
    if post is None:
        raise APIError("Post not found.", 404)

    _require_club_manager_or_captain(post.club_id)

    assets_to_delete = [(m.public_id, m.media_type) for m in post.media if m.public_id]

    # Explicitly delete likes as well so cascade works identically on SQLite and TiDB
    Like.query.filter_by(post_id=post.id).delete(synchronize_session=False)
    db.session.delete(post)
    db.session.commit()

    for public_id, media_type in assets_to_delete:
        delete_cloudinary_asset(public_id, resource_type=media_type)

    return jsonify({"message": "Post deleted successfully."}), 200


# ---------------------------------------------------------------------------
# WBS-17.1: Club Feed & Personal Home Feed
# ---------------------------------------------------------------------------


@bp.get("/clubs/<int:club_id>/posts")
@login_required
def get_club_feed(club_id: int):
    """Paginated feed for one approved club, newest first (20/page, FR-71, FR-73)."""
    club = db.session.get(Club, club_id)
    if club is None or club.status != "approved":
        raise APIError("Club not found.", 404)

    page, per_page = _parse_pagination()
    base_query = Post.query.filter(Post.club_id == club.id)
    total = base_query.count()
    total_pages = math.ceil(total / per_page) if total > 0 else 0

    posts = (
        base_query.order_by(Post.created_at.desc(), Post.id.desc())
        .offset((page - 1) * per_page)
        .limit(per_page)
        .all()
    )

    return jsonify(
        {
            "club_id": club.id,
            "posts": serialize_posts(posts, viewer_id=g.current_user.id, viewer_is_admin=g.current_user.is_admin),
            "total": total,
            "page": page,
            "per_page": per_page,
            "total_pages": total_pages,
            "has_next": page < total_pages,
        }
    ), 200


@bp.get("/feed")
@login_required
def get_home_feed():
    """Paginated personal home feed from joined and followed approved clubs, newest first (FR-72, FR-73)."""
    user = g.current_user
    page, per_page = _parse_pagination()

    if user.is_admin:
        return jsonify(
            {
                "posts": [],
                "total": 0,
                "page": page,
                "per_page": per_page,
                "total_pages": 0,
                "has_next": False,
            }
        ), 200

    joined_ids = {
        cid for (cid,) in db.session.query(Membership.club_id).filter(Membership.user_id == user.id).all()
    }
    followed_ids = {
        cid for (cid,) in db.session.query(Follow.club_id).filter(Follow.user_id == user.id).all()
    }
    club_ids = joined_ids | followed_ids

    if not club_ids:
        return jsonify(
            {
                "posts": [],
                "total": 0,
                "page": page,
                "per_page": per_page,
                "total_pages": 0,
                "has_next": False,
            }
        ), 200

    base_query = (
        db.session.query(Post)
        .join(Club, Club.id == Post.club_id)
        .filter(Club.status == "approved", Post.club_id.in_(club_ids))
    )
    total = base_query.count()
    total_pages = math.ceil(total / per_page) if total > 0 else 0

    posts = (
        base_query.order_by(Post.created_at.desc(), Post.id.desc())
        .offset((page - 1) * per_page)
        .limit(per_page)
        .all()
    )

    return jsonify(
        {
            "posts": serialize_posts(posts, viewer_id=user.id, viewer_is_admin=False),
            "total": total,
            "page": page,
            "per_page": per_page,
            "total_pages": total_pages,
            "has_next": page < total_pages,
        }
    ), 200
