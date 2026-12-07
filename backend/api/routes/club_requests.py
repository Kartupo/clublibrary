"""Club / project team creation request endpoints for students (WBS-6.1, FR-23..26)."""
from pathlib import PurePosixPath
from urllib.parse import urlparse

from flask import Blueprint, g, jsonify, request
from sqlalchemy import func

from ..authz import login_required, student_only
from ..errors import APIError
from ..extensions import db
from ..models import Club
from ..services.media_service import signed_proof_url

bp = Blueprint("club_requests", __name__)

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
ALLOWED_PROOF_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}
MAX_PROOF_BYTES = 10 * 1024 * 1024  # 10 MB (FR-23, FR-24)
PROOF_URL_TTL_SECONDS = 300


def _iso_utc(dt) -> str | None:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ") if dt else None


def _proof_resource_type(proof_url: str | None) -> str:
    """Infer Cloudinary resource_type from the stored proof URL."""
    if proof_url and "/raw/" in proof_url:
        return "raw"
    return "image"


def build_proof_signed_url(club: Club, *, expires_in: int = PROOF_URL_TTL_SECONDS) -> str | None:
    """Generate a short-lived signed Cloudinary URL for a club request's authenticated proof."""
    if not club.proof_public_id:
        return None
    return signed_proof_url(
        club.proof_public_id,
        proof_url=club.proof_url,
        resource_type=_proof_resource_type(club.proof_url),
        expires_in=expires_in,
    )


def _clean_required_text(value, *, field_name: str, max_length: int) -> str:
    if not isinstance(value, str) or not value.strip():
        raise APIError(f"{field_name} is required.", 400)
    cleaned = value.strip()
    if len(cleaned) > max_length:
        raise APIError(f"{field_name} must be at most {max_length} characters.", 400)
    return cleaned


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


def _validate_proof_fields(data: dict) -> tuple[str, str]:
    raw_url = data.get("proof_url")
    if not isinstance(raw_url, str) or not raw_url.strip():
        raise APIError("A proof file (PDF, JPEG, or PNG, max 10 MB) is required.", 400)

    url = raw_url.strip()
    if len(url) > 500 or not (url.startswith("https://") or url.startswith("http://")):
        raise APIError("Proof URL must be a valid http(s) URL (max 500 characters).", 400)

    suffix = PurePosixPath(urlparse(url).path).suffix.lower()
    if suffix and suffix not in ALLOWED_PROOF_EXTENSIONS:
        raise APIError("Proof file must be a PDF, JPEG, or PNG file.", 400)

    raw_public_id = data.get("proof_public_id")
    if not isinstance(raw_public_id, str) or not raw_public_id.strip():
        raise APIError("Proof public ID is required.", 400)
    public_id = raw_public_id.strip()
    if len(public_id) > 255:
        raise APIError("Proof public ID must be at most 255 characters.", 400)

    if "proof_size_bytes" in data and data["proof_size_bytes"] is not None:
        size = data["proof_size_bytes"]
        if isinstance(size, bool) or not isinstance(size, int) or size <= 0:
            raise APIError("Proof file size must be a positive integer.", 400)
        if size > MAX_PROOF_BYTES:
            raise APIError("Proof file must be at most 10 MB.", 400)

    return url, public_id


def _serialize_club_request(club: Club, *, include_proof_link: bool = False) -> dict:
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
        "reviewed_by_id": club.reviewed_by_id,
        "has_proof": bool(club.proof_public_id),
        "created_at": _iso_utc(club.created_at),
        "reviewed_at": _iso_utc(club.reviewed_at),
    }
    if include_proof_link:
        payload["proof_signed_url"] = build_proof_signed_url(club)
    return payload


@bp.post("")
@student_only
def create_club_request():
    """Submit a new club or project team request with a proof file (FR-23, FR-24, FR-25)."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise APIError("Request body must be a JSON object.", 400)

    name = _clean_required_text(data.get("name"), field_name="Club name", max_length=150)

    kind = data.get("kind")
    if not isinstance(kind, str) or kind not in VALID_CLUB_KINDS:
        raise APIError("Type (kind) must be either 'club' or 'project_team'.", 400)

    category = data.get("category")
    if not isinstance(category, str) or category not in VALID_CLUB_CATEGORIES:
        allowed = ", ".join(VALID_CLUB_CATEGORIES)
        raise APIError(f"Category must be one of: {allowed}.", 400)

    description = _clean_optional_text(data.get("description"), field_name="Description", max_length=5000)
    contact_info = _clean_optional_text(data.get("contact_info"), field_name="Contact info", max_length=255)
    proof_url, proof_public_id = _validate_proof_fields(data)

    # FR-24: Reject if an APPROVED club already uses the same name (case-insensitive).
    # Pending and rejected requests with the same name do NOT block a new request.
    existing_approved = (
        Club.query.filter(
            Club.status == "approved",
            func.lower(Club.name) == name.lower(),
        ).first()
    )
    if existing_approved is not None:
        raise APIError("An approved club or project team with this name already exists.", 409)

    club = Club(
        name=name,
        kind=kind,
        category=category,
        description=description,
        contact_info=contact_info,
        proof_url=proof_url,
        proof_public_id=proof_public_id,
        status="pending",
        requested_by_id=g.current_user.id,
    )
    db.session.add(club)
    db.session.commit()

    return jsonify({"club_request": _serialize_club_request(club)}), 201


@bp.get("/mine")
@student_only
def list_my_club_requests():
    """List all club/project team requests submitted by the logged-in student (FR-26)."""
    status_filter = request.args.get("status", "all")
    if status_filter not in ("all", "pending", "approved", "rejected"):
        raise APIError("Status filter must be one of: all, pending, approved, rejected.", 400)

    query = Club.query.filter(Club.requested_by_id == g.current_user.id)
    if status_filter != "all":
        query = query.filter(Club.status == status_filter)

    clubs = query.order_by(Club.created_at.desc()).all()
    return jsonify({"requests": [_serialize_club_request(club) for club in clubs]}), 200


@bp.get("/<int:request_id>")
@login_required
def get_club_request(request_id: int):
    """View a club request (only accessible to the requester or a Platform Administrator, FR-25)."""
    club = db.session.get(Club, request_id)
    if club is None:
        raise APIError("Club request not found.", 404)

    user = g.current_user
    if not user.is_admin and club.requested_by_id != user.id:
        raise APIError("You do not have permission to view this club request.", 403)

    return jsonify({"club_request": _serialize_club_request(club, include_proof_link=True)}), 200


@bp.get("/<int:request_id>/proof")
@login_required
def get_club_request_proof(request_id: int):
    """Return a short-lived signed Cloudinary URL for a club request proof (requester & admin only, FR-25)."""
    club = db.session.get(Club, request_id)
    if club is None:
        raise APIError("Club request not found.", 404)

    user = g.current_user
    if not user.is_admin and club.requested_by_id != user.id:
        raise APIError("You do not have permission to view this proof file.", 403)

    signed_url = build_proof_signed_url(club)
    if signed_url is None:
        raise APIError("No proof file is attached to this request.", 404)

    return jsonify(
        {
            "club_request_id": club.id,
            "proof_signed_url": signed_url,
            "expires_in": PROOF_URL_TTL_SECONDS,
        }
    ), 200
