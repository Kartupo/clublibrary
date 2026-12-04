"""Post likes and comments endpoints with club moderation (WBS-16.1, FR-68..70, UC-17)."""
import math

from flask import Blueprint, g, jsonify, request
from sqlalchemy.exc import IntegrityError

from ..authz import get_user_club_role, login_required, student_only
from ..errors import APIError
from ..extensions import db
from ..models import Club, Comment, Like, Post, User

bp = Blueprint("post_interactions", __name__)

MAX_COMMENT_LENGTH = 2000
DEFAULT_COMMENTS_PER_PAGE = 20
MAX_COMMENTS_PER_PAGE = 100


def _iso_utc(dt) -> str | None:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ") if dt else None


def _get_visible_post_or_404(post_id: int) -> tuple[Post, Club]:
    """Return (Post, Club) for a post belonging to an approved club, or raise 404."""
    row = (
        db.session.query(Post, Club)
        .join(Club, Club.id == Post.club_id)
        .filter(Post.id == post_id, Club.status == "approved")
        .first()
    )
    if row is None:
        raise APIError("Post not found.", 404)
    return row


def _parse_pagination() -> tuple[int, int]:
    raw_page = request.args.get("page", "1")
    raw_per_page = request.args.get("per_page", str(DEFAULT_COMMENTS_PER_PAGE))
    try:
        page = int(raw_page)
        per_page = int(raw_per_page)
    except ValueError as exc:
        raise APIError("Pagination parameters 'page' and 'per_page' must be integers.", 400) from exc

    if page < 1:
        raise APIError("Parameter 'page' must be at least 1.", 400)
    if per_page < 1 or per_page > MAX_COMMENTS_PER_PAGE:
        raise APIError(f"Parameter 'per_page' must be between 1 and {MAX_COMMENTS_PER_PAGE}.", 400)
    return page, per_page


def _serialize_comment(comment: Comment, author: User | None, *, current_user: User, is_club_moderator: bool) -> dict:
    can_delete = (not current_user.is_admin) and (
        comment.user_id == current_user.id or is_club_moderator
    )
    return {
        "id": comment.id,
        "post_id": comment.post_id,
        "body": comment.body,
        "created_at": _iso_utc(comment.created_at),
        "author": {
            "id": author.id,
            "name": author.name,
            "photo_url": author.photo_url,
        }
        if author is not None
        else None,
        "can_delete": can_delete,
    }


# ---------------------------------------------------------------------------
# Likes (FR-68, UC-17)
# ---------------------------------------------------------------------------


@bp.get("/<int:post_id>/like")
@login_required
def get_like_status(post_id: int):
    """Return like count and whether the current user has liked the post (FR-68)."""
    post, _ = _get_visible_post_or_404(post_id)
    user = g.current_user

    liked = False
    if not user.is_admin:
        liked = db.session.get(Like, (user.id, post.id)) is not None

    like_count = Like.query.filter_by(post_id=post.id).count()
    return jsonify({"post_id": post.id, "liked": liked, "like_count": like_count}), 200


@bp.post("/<int:post_id>/like")
@student_only
def like_post(post_id: int):
    """Like a post (idempotent: at most one like per user and post, FR-68, UC-17 E2)."""
    post, _ = _get_visible_post_or_404(post_id)
    user = g.current_user

    existing = db.session.get(Like, (user.id, post.id))
    if existing is not None:
        like_count = Like.query.filter_by(post_id=post.id).count()
        return jsonify(
            {
                "message": "Post already liked.",
                "post_id": post.id,
                "liked": True,
                "like_count": like_count,
            }
        ), 200

    like = Like(user_id=user.id, post_id=post.id)
    db.session.add(like)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        like_count = Like.query.filter_by(post_id=post.id).count()
        return jsonify(
            {
                "message": "Post already liked.",
                "post_id": post.id,
                "liked": True,
                "like_count": like_count,
            }
        ), 200

    like_count = Like.query.filter_by(post_id=post.id).count()
    return jsonify(
        {
            "message": "Post liked.",
            "post_id": post.id,
            "liked": True,
            "like_count": like_count,
        }
    ), 201


@bp.delete("/<int:post_id>/like")
@student_only
def unlike_post(post_id: int):
    """Unlike a post (idempotent, FR-68, UC-17 A1)."""
    post, _ = _get_visible_post_or_404(post_id)
    user = g.current_user

    existing = db.session.get(Like, (user.id, post.id))
    if existing is not None:
        db.session.delete(existing)
        db.session.commit()

    like_count = Like.query.filter_by(post_id=post.id).count()
    return jsonify(
        {
            "message": "Post unliked.",
            "post_id": post.id,
            "liked": False,
            "like_count": like_count,
        }
    ), 200


# ---------------------------------------------------------------------------
# Comments & Moderation (FR-69, FR-70, UC-17)
# ---------------------------------------------------------------------------


@bp.get("/<int:post_id>/comments")
@login_required
def list_post_comments(post_id: int):
    """List comments under a post, oldest first, with author name/photo/time (FR-69)."""
    post, club = _get_visible_post_or_404(post_id)
    page, per_page = _parse_pagination()

    user = g.current_user
    is_club_moderator = (not user.is_admin) and get_user_club_role(user, club.id) in ("captain", "manager")

    total = Comment.query.filter_by(post_id=post.id).count()
    total_pages = math.ceil(total / per_page) if total > 0 else 0
    offset = (page - 1) * per_page

    rows = (
        db.session.query(Comment, User)
        .join(User, User.id == Comment.user_id)
        .filter(Comment.post_id == post.id)
        .order_by(Comment.created_at.asc(), Comment.id.asc())
        .offset(offset)
        .limit(per_page)
        .all()
    )

    return jsonify(
        {
            "post_id": post.id,
            "comment_count": total,
            "page": page,
            "per_page": per_page,
            "total_pages": total_pages,
            "has_next": page < total_pages,
            "comments": [
                _serialize_comment(
                    comment,
                    author,
                    current_user=user,
                    is_club_moderator=is_club_moderator,
                )
                for comment, author in rows
            ],
        }
    ), 200


@bp.post("/<int:post_id>/comments")
@student_only
def create_post_comment(post_id: int):
    """Add a non-empty comment to a post (FR-69, UC-17)."""
    post, club = _get_visible_post_or_404(post_id)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise APIError("Request body must be a JSON object.", 400)

    raw_body = data.get("body")
    if not isinstance(raw_body, str) or not raw_body.strip():
        raise APIError("Comment text cannot be empty.", 400)

    cleaned_body = raw_body.strip()
    if len(cleaned_body) > MAX_COMMENT_LENGTH:
        raise APIError(f"Comment must be at most {MAX_COMMENT_LENGTH} characters.", 400)

    user = g.current_user
    comment = Comment(post_id=post.id, user_id=user.id, body=cleaned_body)
    db.session.add(comment)
    db.session.commit()

    is_club_moderator = get_user_club_role(user, club.id) in ("captain", "manager")
    comment_count = Comment.query.filter_by(post_id=post.id).count()
    return jsonify(
        {
            "comment": _serialize_comment(
                comment,
                user,
                current_user=user,
                is_club_moderator=is_club_moderator,
            ),
            "comment_count": comment_count,
        }
    ), 201


@bp.delete("/<int:post_id>/comments/<int:comment_id>")
@student_only
def delete_post_comment(post_id: int, comment_id: int):
    """Delete own comment or moderate any comment on the club's post as Captain/Manager (FR-69, FR-70)."""
    post, club = _get_visible_post_or_404(post_id)
    comment = Comment.query.filter_by(id=comment_id, post_id=post.id).first()
    if comment is None:
        raise APIError("Comment not found.", 404)

    user = g.current_user
    is_owner = comment.user_id == user.id
    is_club_moderator = get_user_club_role(user, club.id) in ("captain", "manager")

    if not is_owner and not is_club_moderator:
        raise APIError("You do not have permission to delete this comment.", 403)

    db.session.delete(comment)
    db.session.commit()

    comment_count = Comment.query.filter_by(post_id=post.id).count()
    return jsonify(
        {
            "message": "Comment deleted.",
            "comment_id": comment_id,
            "post_id": post.id,
            "comment_count": comment_count,
        }
    ), 200
