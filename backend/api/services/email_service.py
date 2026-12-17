"""Transactional e-mail delivery via Gmail SMTP (or local/test outbox)."""
from email.message import EmailMessage
import smtplib

from flask import current_app


def send_email(*, to: str, subject: str, body: str) -> None:
    """Send a plain-text e-mail via SMTP, or record it when MAIL_SUPPRESS_SEND is True."""
    sender = current_app.config.get("MAIL_DEFAULT_SENDER") or current_app.config.get("MAIL_USERNAME") or "noreply@clublibrary.local"

    if current_app.config.get("MAIL_SUPPRESS_SEND"):
        outbox = current_app.extensions.setdefault("mail_outbox", [])
        outbox.append({"to": to, "from": sender, "subject": subject, "body": body})
        if current_app.debug:
            current_app.logger.info("[MAIL_SUPPRESS_SEND] To: %s | Subject: %s\n%s", to, subject, body)
        return

    username = current_app.config.get("MAIL_USERNAME")
    password = current_app.config.get("MAIL_PASSWORD")
    server = current_app.config.get("MAIL_SERVER", "smtp.gmail.com")
    port = int(current_app.config.get("MAIL_PORT", 587))

    if not username or not password:
        raise RuntimeError("SMTP credentials (MAIL_USERNAME / MAIL_PASSWORD) are not configured.")

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = sender
    msg["To"] = to
    msg.set_content(body)

    with smtplib.SMTP(server, port, timeout=15) as smtp:
        if current_app.config.get("MAIL_USE_TLS", True):
            smtp.starttls()
        smtp.login(username, password)
        smtp.send_message(msg)


def send_verification_email(*, to: str, name: str, token: str) -> None:
    # The website's page (frontend/app/verify) checks the token with POST /api/auth/verify-email and
    # offers a new link when this one has expired (FR-09). Links in e-mails sent before this change
    # open GET /api/auth/verify-email, which still works.
    web_url = current_app.config["APP_WEB_URL"]
    verify_link = f"{web_url}/verify?token={token}"
    subject = "Verify your Clublibrary e-mail address"
    body = (
        f"Hello {name},\n\n"
        "Welcome to Clublibrary! Please open the link below to verify your ITU e-mail address "
        "and activate your account:\n\n"
        f"{verify_link}\n\n"
        "This link expires in 24 hours. If you did not create a Clublibrary account, "
        "you can ignore this e-mail.\n"
    )
    send_email(to=to, subject=subject, body=body)


def send_password_reset_email(*, to: str, name: str, token: str) -> None:
    web_url = current_app.config["APP_WEB_URL"]
    reset_link = f"{web_url}/reset-password?token={token}"
    subject = "Reset your Clublibrary password"
    body = (
        f"Hello {name},\n\n"
        "We received a request to reset your Clublibrary password. "
        "Open the link below on the web:\n\n"
        f"{reset_link}\n\n"
        "Or paste this reset code into the Clublibrary mobile app:\n\n"
        f"{token}\n\n"
        "This link and code expire in 30 minutes and stop working once your password is changed. "
        "If you did not request a password reset, you can ignore this e-mail.\n"
    )
    send_email(to=to, subject=subject, body=body)
