"""Authentication endpoints: sign-up, e-mail verification, login, logout, password reset (WBS-3.1, WBS-4.1)."""
from flask import Blueprint, Response, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from ..errors import APIError
from ..extensions import db
from ..models import User
from ..services.auth_service import (
    enforce_email_rate_limit,
    generate_reset_token,
    generate_verification_token,
    hash_password,
    issue_access_token,
    load_reset_token,
    load_verification_token,
    next_session_cutoff,
    normalize_email,
    utcnow,
    validate_itu_email,
    validate_name,
    validate_password,
    verify_password,
)
from ..services.email_service import send_password_reset_email, send_verification_email

bp = Blueprint("auth", __name__)

GENERIC_LOGIN_ERROR = "Invalid e-mail or password."
GENERIC_RESET_MESSAGE = "If an account exists for this e-mail, a password reset link has been sent."


def _wants_html() -> bool:
    best = request.accept_mimetypes.best_match(["text/html", "application/json"])
    return best == "text/html" and request.accept_mimetypes[best] > request.accept_mimetypes["application/json"]


def _html_page(title: str, message: str, status_code: int) -> Response:
    html = (
        "<!doctype html><html lang='en'><head><meta charset='utf-8'>"
        "<meta name='viewport' content='width=device-width,initial-scale=1'>"
        f"<title>{title} — Clublibrary</title>"
        "<style>body{font-family:system-ui,sans-serif;max-width:480px;margin:4rem auto;padding:0 1.5rem;"
        "color:#111827;line-height:1.5}h1{font-size:1.5rem;margin-bottom:.75rem}p{color:#4b5563}</style>"
        f"</head><body><h1>{title}</h1><p>{message}</p></body></html>"
    )
    return Response(html, status=status_code, mimetype="text/html")


@bp.post("/register")
def register():
    data = request.get_json(silent=True) or {}
    name = validate_name(data.get("name"))
    email = validate_itu_email(data.get("email"))
    password = validate_password(data.get("password"))

    existing = User.query.filter_by(email=email).first()
    if existing is not None:
        if existing.is_verified:
            raise APIError("An account with this e-mail address already exists.", 409)
        # FR-04: overwrite unverified account name & password and resend verification e-mail
        enforce_email_rate_limit(existing)
        existing.name = name
        existing.password_hash = hash_password(password)
        existing.last_email_sent_at = utcnow()
        user = existing
    else:
        # FR-33: sign-up never creates a Platform Administrator account
        user = User(
            email=email,
            name=name,
            password_hash=hash_password(password),
            is_verified=False,
            is_admin=False,
            last_email_sent_at=utcnow(),
        )
        db.session.add(user)
        db.session.flush()

    token = generate_verification_token(user)
    send_verification_email(to=user.email, name=user.name, token=token)
    db.session.commit()

    return jsonify({"message": "Verification e-mail sent. Please check your inbox."}), 201


@bp.route("/verify-email", methods=["GET", "POST"])
def verify_email():
    if request.method == "GET":
        token = (request.args.get("token") or "").strip()
    else:
        data = request.get_json(silent=True) or {}
        token = (data.get("token") or "").strip() if isinstance(data.get("token"), str) else ""

    try:
        if not token:
            raise APIError("Verification token is required.", 400)
        payload = load_verification_token(token)
        user = db.session.get(User, payload.get("uid"))
        if user is None or user.email != payload.get("email"):
            raise APIError("This verification link is invalid. Please request a new one.", 400)

        if not user.is_verified:
            user.is_verified = True
            db.session.commit()
    except APIError as exc:
        if request.method == "GET" and _wants_html():
            return _html_page("Verification failed", exc.message, exc.status_code)
        raise

    message = "Your e-mail address has been verified. You can now log in to Clublibrary."
    if request.method == "GET" and _wants_html():
        return _html_page("E-mail verified", message, 200)
    return jsonify({"message": message}), 200


@bp.post("/resend-verification")
def resend_verification():
    data = request.get_json(silent=True) or {}
    raw_email = data.get("email")
    if not isinstance(raw_email, str) or not raw_email.strip():
        raise APIError("E-mail address is required.", 400)

    email = normalize_email(raw_email)
    user = User.query.filter_by(email=email).first()
    if user is None:
        return jsonify({"message": "If an unverified account exists for this e-mail, a new verification link has been sent."}), 200

    if user.is_verified:
        raise APIError("This account is already verified. Please log in.", 400)

    enforce_email_rate_limit(user)
    user.last_email_sent_at = utcnow()
    token = generate_verification_token(user)
    send_verification_email(to=user.email, name=user.name, token=token)
    db.session.commit()

    return jsonify({"message": "Verification e-mail sent. Please check your inbox."}), 200


@bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    raw_email = data.get("email")
    password = data.get("password")

    if not isinstance(raw_email, str) or not raw_email.strip() or not isinstance(password, str) or not password:
        raise APIError("E-mail address and password are required.", 400)

    email = normalize_email(raw_email)
    user = User.query.filter_by(email=email).first()

    # FR-14: identical error message for unknown e-mail and wrong password
    if user is None or not verify_password(password, user.password_hash):
        raise APIError(GENERIC_LOGIN_ERROR, 401)

    # FR-12: refuse login for unverified accounts with 403
    if not user.is_verified:
        raise APIError("Please verify your e-mail address before logging in.", 403)

    access_token = issue_access_token(user)
    return jsonify({"access_token": access_token, "user": user.to_dict()}), 200


@bp.post("/logout")
@jwt_required()
def logout():
    user = db.session.get(User, int(get_jwt_identity()))
    if user is None:
        raise APIError("Your session has ended. Please log in again.", 401)

    # FR-15: invalidate all existing sessions for this user on the server
    user.sessions_valid_after = next_session_cutoff(user.sessions_valid_after)
    db.session.commit()
    return jsonify({"message": "Logged out successfully."}), 200


@bp.get("/me")
@jwt_required()
def me():
    user = db.session.get(User, int(get_jwt_identity()))
    if user is None:
        raise APIError("Your session has ended. Please log in again.", 401)
    return jsonify({"user": user.to_dict()}), 200


@bp.post("/forgot-password")
def forgot_password():
    data = request.get_json(silent=True) or {}
    raw_email = data.get("email")
    if not isinstance(raw_email, str) or not raw_email.strip():
        raise APIError("E-mail address is required.", 400)

    email = normalize_email(raw_email)
    user = User.query.filter_by(email=email).first()

    # FR-17: unregistered addresses receive the same confirmation and send no e-mail
    if user is None:
        return jsonify({"message": GENERIC_RESET_MESSAGE}), 200

    enforce_email_rate_limit(user)
    user.last_email_sent_at = utcnow()
    token = generate_reset_token(user)
    send_password_reset_email(to=user.email, name=user.name, token=token)
    db.session.commit()

    return jsonify({"message": GENERIC_RESET_MESSAGE}), 200


@bp.post("/reset-password")
def reset_password():
    data = request.get_json(silent=True) or {}
    raw_token = data.get("token")
    if not isinstance(raw_token, str) or not raw_token.strip():
        raise APIError("Reset token is required.", 400)

    password = validate_password(data.get("password"))
    payload = load_reset_token(raw_token.strip())

    user = db.session.get(User, payload.get("uid"))
    # FR-19: reject tokens issued before the password was last changed
    if user is None or payload.get("pw") != user.password_hash[-16:]:
        raise APIError("This password reset link is invalid or has expired. Please request a new one.", 400)

    user.password_hash = hash_password(password)
    user.sessions_valid_after = next_session_cutoff(user.sessions_valid_after)
    db.session.commit()

    return jsonify({"message": "Password updated successfully. You can now log in."}), 200
