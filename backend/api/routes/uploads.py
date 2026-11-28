"""Signed Cloudinary upload parameter endpoint (WBS-5.1, WBS-9.1, WBS-15.1)."""
from flask import Blueprint, jsonify, request

from ..authz import login_required
from ..services.media_service import generate_upload_signature

bp = Blueprint("uploads", __name__)


@bp.post("/sign")
@login_required
def sign_upload():
    data = request.get_json(silent=True) or {}
    payload = generate_upload_signature(data.get("purpose"))
    return jsonify(payload), 200
