"""Cloudinary signed direct-upload and asset cleanup helpers (WBS-5.1, WBS-9.1, WBS-15.1)."""
import time
from pathlib import PurePosixPath
from urllib.parse import urlparse

import cloudinary
import cloudinary.uploader
import cloudinary.utils
from flask import current_app

from ..errors import APIError

UPLOAD_POLICIES = {
    "profile_photo": {
        "folder": "clublibrary/profiles",
        "resource_type": "image",
        "allowed_formats": ["jpg", "jpeg", "png", "webp"],
        "max_bytes": 10 * 1024 * 1024,  # 10 MB (FR-21)
        "upload_type": "upload",
    },
    "club_logo": {
        "folder": "clublibrary/logos",
        "resource_type": "image",
        "allowed_formats": ["jpg", "jpeg", "png", "webp"],
        "max_bytes": 10 * 1024 * 1024,  # 10 MB
        "upload_type": "upload",
    },
    "club_proof": {
        "folder": "clublibrary/proofs",
        "resource_type": "auto",
        "allowed_formats": ["pdf", "jpg", "jpeg", "png"],
        "max_bytes": 10 * 1024 * 1024,  # 10 MB (FR-23)
        "upload_type": "authenticated",  # non-public; opened via signed URL only
    },
    "post_image": {
        "folder": "clublibrary/posts",
        "resource_type": "image",
        "allowed_formats": ["jpg", "jpeg", "png", "webp"],
        "max_bytes": 10 * 1024 * 1024,  # 10 MB (FR-64)
        "upload_type": "upload",
    },
    "post_video": {
        "folder": "clublibrary/posts",
        "resource_type": "video",
        "allowed_formats": ["mp4", "mov"],
        "max_bytes": 50 * 1024 * 1024,  # 50 MB (FR-64)
        "upload_type": "upload",
    },
}


def _parse_cloudinary_url() -> tuple[str, str, str]:
    raw_url = current_app.config.get("CLOUDINARY_URL")
    if not raw_url:
        raise APIError("Media upload service is not configured.", 503)

    parsed = urlparse(raw_url)
    if parsed.scheme != "cloudinary" or not parsed.hostname or not parsed.username or not parsed.password:
        raise APIError("Media upload service configuration is invalid.", 503)

    # cloudinary://API_KEY:API_SECRET@CLOUD_NAME
    return parsed.hostname, parsed.username, parsed.password


def generate_upload_signature(purpose: str) -> dict:
    """Create signed Cloudinary direct-upload parameters for the requested upload purpose."""
    if not isinstance(purpose, str) or purpose not in UPLOAD_POLICIES:
        allowed = ", ".join(sorted(UPLOAD_POLICIES))
        raise APIError(f"Invalid upload purpose. Must be one of: {allowed}.", 400)

    cloud_name, api_key, api_secret = _parse_cloudinary_url()
    policy = UPLOAD_POLICIES[purpose]
    timestamp = int(time.time())

    params_to_sign = {
        "timestamp": timestamp,
        "folder": policy["folder"],
        "allowed_formats": ",".join(policy["allowed_formats"]),
    }
    if policy["upload_type"] != "upload":
        params_to_sign["type"] = policy["upload_type"]

    signature = cloudinary.utils.api_sign_request(params_to_sign, api_secret)

    return {
        "purpose": purpose,
        "cloud_name": cloud_name,
        "api_key": api_key,
        "timestamp": timestamp,
        "signature": signature,
        "folder": policy["folder"],
        "resource_type": policy["resource_type"],
        "upload_type": policy["upload_type"],
        "allowed_formats": policy["allowed_formats"],
        "max_bytes": policy["max_bytes"],
        "upload_url": f"https://api.cloudinary.com/v1_1/{cloud_name}/{policy['resource_type']}/upload",
    }


def delete_cloudinary_asset(public_id: str | None, *, resource_type: str = "image", delivery_type: str = "upload") -> None:
    """Delete an obsolete file from Cloudinary (or record deletion in test/local mode)."""
    if not public_id:
        return

    if current_app.config.get("MEDIA_SUPPRESS_DELETE"):
        deleted = current_app.extensions.setdefault("deleted_media", [])
        deleted.append({"public_id": public_id, "resource_type": resource_type, "type": delivery_type})
        return

    raw_url = current_app.config.get("CLOUDINARY_URL")
    if not raw_url:
        current_app.logger.warning("Skipping Cloudinary delete for %s: CLOUDINARY_URL not set.", public_id)
        return

    cloud_name, api_key, api_secret = _parse_cloudinary_url()
    cloudinary.config(cloud_name=cloud_name, api_key=api_key, api_secret=api_secret, secure=True)
    try:
        cloudinary.uploader.destroy(public_id, resource_type=resource_type, type=delivery_type, invalidate=True)
    except Exception as exc:
        # Log cleanup errors without breaking the user's already-committed DB update
        current_app.logger.error("Failed to delete Cloudinary asset %s: %s", public_id, exc)


def _configure_cloudinary() -> None:
    cloud_name, api_key, api_secret = _parse_cloudinary_url()
    cloudinary.config(cloud_name=cloud_name, api_key=api_key, api_secret=api_secret, secure=True)


def _url_format(url: str | None) -> str:
    """File extension of a Cloudinary URL without the dot ("jpg"), or "" when it has none."""
    if not url:
        return ""
    return PurePosixPath(urlparse(url).path).suffix.lstrip(".").lower()


def signed_proof_url(
    public_id: str,
    *,
    proof_url: str | None = None,
    resource_type: str = "image",
    expires_in: int = 300,
) -> str:
    """Create a link to an authenticated club proof file that stops working after expires_in seconds.

    A signed delivery URL (res.cloudinary.com/.../s--sig--/...) ignores expires_at on Cloudinary's
    free plan, so it would never expire. A private download URL goes through Cloudinary's API and
    is refused once expires_at has passed.
    """
    _configure_cloudinary()
    # A raw file keeps its extension in its public_id; images and PDFs take it as the format
    file_format = "" if resource_type == "raw" else _url_format(proof_url)
    return cloudinary.utils.private_download_url(
        public_id,
        file_format,
        resource_type=resource_type,
        type="authenticated",
        expires_at=int(time.time()) + expires_in,
    )
