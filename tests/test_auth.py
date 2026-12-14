"""Automated API tests for sign-up, verification, login, logout, and password reset (T-03, T-04)."""
from datetime import timedelta
import re

from api.extensions import db
from api.models import User
from api.services.auth_service import utcnow


def _extract_token(email_body: str) -> str:
    match = re.search(r"token=([^\s]+)", email_body)
    assert match, f"No token found in e-mail body:\n{email_body}"
    return match.group(1)


def _register_and_verify(client, outbox, *, email="elif@itu.edu.tr", password="Password123!", name="Elif Demir"):
    res = client.post(
        "/api/auth/register",
        json={"email": email, "password": password, "name": name},
    )
    assert res.status_code == 201, res.get_json()
    token = _extract_token(outbox[-1]["body"])
    verify_res = client.get(f"/api/auth/verify-email?token={token}")
    assert verify_res.status_code == 200, verify_res.get_json()
    return token


class TestSignUpAndVerification:
    def test_register_happy_path_and_verify(self, client, app, outbox):
        res = client.post(
            "/api/auth/register",
            json={"email": "Elif@ITU.edu.tr", "password": "Password123!", "name": "Elif Demir", "is_admin": True},
        )
        assert res.status_code == 201
        assert len(outbox) == 1
        assert outbox[0]["to"] == "elif@itu.edu.tr"

        with app.app_context():
            user = User.query.filter_by(email="elif@itu.edu.tr").one()
            assert user.is_verified is False
            assert user.is_admin is False  # FR-33: never admin via sign-up
            assert user.password_hash != "Password123!"

        token = _extract_token(outbox[0]["body"])
        verify_res = client.post("/api/auth/verify-email", json={"token": token})
        assert verify_res.status_code == 200

        with app.app_context():
            user = User.query.filter_by(email="elif@itu.edu.tr").one()
            assert user.is_verified is True

    def test_verification_email_links_to_the_website(self, client, outbox):
        # FR-09: the website's page offers a new link when this one has expired
        client.post(
            "/api/auth/register",
            json={"email": "link@itu.edu.tr", "password": "Password123!", "name": "Link User"},
        )
        assert "https://clublibrary.test/verify?token=" in outbox[-1]["body"]
        assert "api.clublibrary.test" not in outbox[-1]["body"]

    def test_verify_email_browser_html_response(self, client, outbox):
        client.post(
            "/api/auth/register",
            json={"email": "browser@itu.edu.tr", "password": "Password123!", "name": "Browser User"},
        )
        token = _extract_token(outbox[-1]["body"])
        res = client.get(f"/api/auth/verify-email?token={token}", headers={"Accept": "text/html"})
        assert res.status_code == 200
        assert "text/html" in res.content_type
        assert b"E-mail verified" in res.data

    def test_reject_empty_name_and_non_itu_email(self, client):
        res = client.post(
            "/api/auth/register",
            json={"email": "elif@itu.edu.tr", "password": "Password123!", "name": "   "},
        )
        assert res.status_code == 400
        assert "error" in res.get_json()

        res = client.post(
            "/api/auth/register",
            json={"email": "elif@gmail.com", "password": "Password123!", "name": "Elif"},
        )
        assert res.status_code == 400
        assert "@itu.edu.tr" in res.get_json()["error"]

    def test_password_length_limits_including_turkish_multibyte(self, client):
        # FR-05: 7 characters rejected
        res = client.post(
            "/api/auth/register",
            json={"email": "a@itu.edu.tr", "password": "1234567", "name": "Test"},
        )
        assert res.status_code == 400
        assert "8 characters" in res.get_json()["error"]

        # FR-05: 73 ASCII bytes rejected
        res = client.post(
            "/api/auth/register",
            json={"email": "a@itu.edu.tr", "password": "a" * 73, "name": "Test"},
        )
        assert res.status_code == 400
        assert "72 bytes" in res.get_json()["error"]

        # FR-05: 37 Turkish 'ğ' letters = 74 UTF-8 bytes rejected without 500
        res = client.post(
            "/api/auth/register",
            json={"email": "a@itu.edu.tr", "password": "ğ" * 37, "name": "Test"},
        )
        assert res.status_code == 400
        assert "72 bytes" in res.get_json()["error"]

        # Exactly 8 characters accepted
        res = client.post(
            "/api/auth/register",
            json={"email": "ok8@itu.edu.tr", "password": "12345678", "name": "Test"},
        )
        assert res.status_code == 201

    def test_duplicate_verified_email_rejected_case_insensitive(self, client, outbox):
        _register_and_verify(client, outbox, email="elif@itu.edu.tr")
        res = client.post(
            "/api/auth/register",
            json={"email": "ELIF@ITU.EDU.TR", "password": "NewPassword1!", "name": "Other"},
        )
        assert res.status_code == 409

    def test_unverified_resignup_overwrites_account(self, client, app, outbox):
        res1 = client.post(
            "/api/auth/register",
            json={"email": "pending@itu.edu.tr", "password": "OldPassword1!", "name": "Old Name"},
        )
        assert res1.status_code == 201

        # Move last_email_sent_at back beyond 30s cooldown to test FR-04 overwrite
        with app.app_context():
            user = User.query.filter_by(email="pending@itu.edu.tr").one()
            user.last_email_sent_at = utcnow() - timedelta(seconds=60)
            db.session.commit()

        res2 = client.post(
            "/api/auth/register",
            json={"email": "PENDING@itu.edu.tr", "password": "NewPassword2!", "name": "New Name"},
        )
        assert res2.status_code == 201

        with app.app_context():
            users = User.query.filter_by(email="pending@itu.edu.tr").all()
            assert len(users) == 1
            assert users[0].name == "New Name"

        token = _extract_token(outbox[-1]["body"])
        assert client.post("/api/auth/verify-email", json={"token": token}).status_code == 200

        # Old password must fail, new password must work
        assert client.post("/api/auth/login", json={"email": "pending@itu.edu.tr", "password": "OldPassword1!"}).status_code == 401
        assert client.post("/api/auth/login", json={"email": "pending@itu.edu.tr", "password": "NewPassword2!"}).status_code == 200

    def test_resend_verification_and_rate_limit(self, client, app, outbox):
        client.post(
            "/api/auth/register",
            json={"email": "rate@itu.edu.tr", "password": "Password123!", "name": "Rate User"},
        )
        # Immediate resend within 30s -> 429 (FR-11)
        res_fast = client.post("/api/auth/resend-verification", json={"email": "rate@itu.edu.tr"})
        assert res_fast.status_code == 429
        assert len(outbox) == 1

        # After 30s -> succeeds
        with app.app_context():
            user = User.query.filter_by(email="rate@itu.edu.tr").one()
            user.last_email_sent_at = utcnow() - timedelta(seconds=31)
            db.session.commit()

        res_ok = client.post("/api/auth/resend-verification", json={"email": "rate@itu.edu.tr"})
        assert res_ok.status_code == 200
        assert len(outbox) == 2

    def test_expired_and_invalid_verification_token(self, client, app, outbox):
        client.post(
            "/api/auth/register",
            json={"email": "exp@itu.edu.tr", "password": "Password123!", "name": "Exp User"},
        )
        token = _extract_token(outbox[-1]["body"])

        # Invalid token
        assert client.post("/api/auth/verify-email", json={"token": "not-a-valid-token"}).status_code == 400

        # Simulate expired verification link (FR-09)
        app.config["EMAIL_VERIFICATION_MAX_AGE"] = -1
        res = client.post("/api/auth/verify-email", json={"token": token})
        assert res.status_code == 400
        assert "expired" in res.get_json()["error"].lower()


class TestLoginLogoutAndPasswordReset:
    def test_unverified_login_returns_403(self, client):
        client.post(
            "/api/auth/register",
            json={"email": "unv@itu.edu.tr", "password": "Password123!", "name": "Unverified"},
        )
        res = client.post("/api/auth/login", json={"email": "unv@itu.edu.tr", "password": "Password123!"})
        assert res.status_code == 403

    def test_login_generic_error_and_long_password_safe(self, client, outbox):
        _register_and_verify(client, outbox, email="user@itu.edu.tr", password="Password123!")

        res_wrong_pw = client.post("/api/auth/login", json={"email": "user@itu.edu.tr", "password": "WrongPassword!"})
        res_unknown = client.post("/api/auth/login", json={"email": "nobody@itu.edu.tr", "password": "WrongPassword!"})
        res_huge_pw = client.post("/api/auth/login", json={"email": "user@itu.edu.tr", "password": "x" * 100})

        assert res_wrong_pw.status_code == 401
        assert res_unknown.status_code == 401
        assert res_huge_pw.status_code == 401
        # FR-14: identical message
        assert res_wrong_pw.get_json()["error"] == res_unknown.get_json()["error"]

    def test_login_me_logout_and_token_revocation(self, client, outbox):
        _register_and_verify(client, outbox, email="sess@itu.edu.tr", password="Password123!")

        # Unauthenticated request -> 401 (FR-35)
        assert client.get("/api/auth/me").status_code == 401

        login_res = client.post("/api/auth/login", json={"email": "SESS@ITU.EDU.TR", "password": "Password123!"})
        assert login_res.status_code == 200
        body = login_res.get_json()
        assert "access_token" in body
        assert body["user"]["email"] == "sess@itu.edu.tr"
        assert body["user"]["verified"] is True
        assert "password_hash" not in body["user"]

        headers = {"Authorization": f"Bearer {body['access_token']}"}
        me_res = client.get("/api/auth/me", headers=headers)
        assert me_res.status_code == 200
        assert "password_hash" not in me_res.get_json()["user"]

        # Logout revokes token on server (FR-15)
        logout_res = client.post("/api/auth/logout", headers=headers)
        assert logout_res.status_code == 200

        # Old token must now be refused with 401
        assert client.get("/api/auth/me", headers=headers).status_code == 401

        # Re-login immediately produces a working token
        login2 = client.post("/api/auth/login", json={"email": "sess@itu.edu.tr", "password": "Password123!"})
        assert login2.status_code == 200
        headers2 = {"Authorization": f"Bearer {login2.get_json()['access_token']}"}
        assert client.get("/api/auth/me", headers=headers2).status_code == 200

    def test_forgot_and_reset_password_flow(self, client, app, outbox):
        _register_and_verify(client, outbox, email="reset@itu.edu.tr", password="OldPassword1!")

        # Log in first to check old session gets invalidated after reset
        old_token = client.post(
            "/api/auth/login",
            json={"email": "reset@itu.edu.tr", "password": "OldPassword1!"},
        ).get_json()["access_token"]

        # FR-17: unregistered email gets identical response and sends no email
        outbox_before = len(outbox)
        res_unknown = client.post("/api/auth/forgot-password", json={"email": "ghost@itu.edu.tr"})
        assert res_unknown.status_code == 200
        assert len(outbox) == outbox_before

        # Clear 30s rate limit from registration e-mail
        with app.app_context():
            user = User.query.filter_by(email="reset@itu.edu.tr").one()
            user.last_email_sent_at = utcnow() - timedelta(seconds=60)
            db.session.commit()

        res_known = client.post("/api/auth/forgot-password", json={"email": "RESET@itu.edu.tr"})
        assert res_known.status_code == 200
        assert res_known.get_json()["message"] == res_unknown.get_json()["message"]
        assert len(outbox) == outbox_before + 1

        # Immediate second forgot-password within 30s -> 429 (FR-11)
        assert client.post("/api/auth/forgot-password", json={"email": "reset@itu.edu.tr"}).status_code == 429

        reset_token = _extract_token(outbox[-1]["body"])

        # Short password rejected on reset (FR-18 / FR-05)
        assert client.post("/api/auth/reset-password", json={"token": reset_token, "password": "short"}).status_code == 400

        # Valid password reset succeeds
        res_reset = client.post("/api/auth/reset-password", json={"token": reset_token, "password": "BrandNewPassword1!"})
        assert res_reset.status_code == 200

        # Reusing the same reset token after password change must fail (FR-19)
        res_reuse = client.post("/api/auth/reset-password", json={"token": reset_token, "password": "AnotherPassword2!"})
        assert res_reuse.status_code == 400

        # Old session is invalidated; old password fails; new password succeeds
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_token}"}).status_code == 401
        assert client.post("/api/auth/login", json={"email": "reset@itu.edu.tr", "password": "OldPassword1!"}).status_code == 401
        assert client.post("/api/auth/login", json={"email": "reset@itu.edu.tr", "password": "BrandNewPassword1!"}).status_code == 200

    def test_expired_reset_token_rejected(self, client, app, outbox):
        _register_and_verify(client, outbox, email="expreset@itu.edu.tr", password="OldPassword1!")
        with app.app_context():
            user = User.query.filter_by(email="expreset@itu.edu.tr").one()
            user.last_email_sent_at = utcnow() - timedelta(seconds=60)
            db.session.commit()

        client.post("/api/auth/forgot-password", json={"email": "expreset@itu.edu.tr"})
        reset_token = _extract_token(outbox[-1]["body"])

        app.config["PASSWORD_RESET_MAX_AGE"] = -1
        res = client.post("/api/auth/reset-password", json={"token": reset_token, "password": "BrandNewPassword1!"})
        assert res.status_code == 400
        assert "expired" in res.get_json()["error"].lower()
