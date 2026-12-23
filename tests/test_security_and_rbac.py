"""Cross-cutting Security, JWT lifecycle, RBAC matrix, and secret/PII leak tests (WBS-19.2, R-01, R-08)."""
from datetime import timedelta
import re

from flask_jwt_extended import create_access_token

from api.extensions import db
from api.models import Club, Event, Membership, Post, User
from api.services.auth_service import hash_password, issue_access_token, utcnow
from scripts.seed import DEMO_PASSWORD, seed_database

# Only these API routes are intentionally accessible without a Bearer JWT
PUBLIC_API_ROUTES = {
    ("/api/health", "GET"),
    ("/api/health/db", "GET"),
    ("/api/auth/register", "POST"),
    ("/api/auth/verify-email", "GET"),
    ("/api/auth/verify-email", "POST"),
    ("/api/auth/resend-verification", "POST"),
    ("/api/auth/login", "POST"),
    ("/api/auth/forgot-password", "POST"),
    ("/api/auth/reset-password", "POST"),
}


def _materialize_rule(rule: str) -> str:
    """Replace Flask <int:...> path converters with '1' for unauthenticated probing."""
    return re.sub(r"<[^>]+>", "1", rule)


def _create_user(app, *, email: str, name: str, is_verified: bool = True, is_admin: bool = False) -> tuple[int, dict]:
    with app.app_context():
        user = User(
            email=email.lower(),
            name=name,
            password_hash=hash_password("Password123!"),
            is_verified=is_verified,
            is_admin=is_admin,
        )
        db.session.add(user)
        db.session.commit()
        token = issue_access_token(user)
        return user.id, {"Authorization": f"Bearer {token}"}


class TestAuthenticationAndTokenLifecycle:
    def test_every_protected_api_route_rejects_missing_token_with_401(self, app, client):
        """Auto-discover every /api/* route in Flask and ensure none accidentally lack auth (FR-35)."""
        checked = 0
        for rule in app.url_map.iter_rules():
            if not rule.rule.startswith("/api"):
                continue
            for method in sorted(m for m in rule.methods if m not in ("HEAD", "OPTIONS")):
                if (rule.rule, method) in PUBLIC_API_ROUTES:
                    continue
                path = _materialize_rule(rule.rule)
                res = client.open(path, method=method, json={} if method in ("POST", "PUT", "PATCH") else None)
                assert res.status_code == 401, (
                    f"Protected endpoint {method} {rule.rule} returned {res.status_code} without token"
                )
                assert "error" in res.get_json()
                checked += 1

        # Sanity check: all ~52 protected route-methods were verified
        assert checked >= 45

    def test_malformed_expired_revoked_and_unverified_tokens_return_401(self, app, client):
        user_id, valid_headers = _create_user(app, email="tok@itu.edu.tr", name="Token User")
        unverified_id, _ = _create_user(app, email="unvtok@itu.edu.tr", name="Unverified", is_verified=False)

        protected_paths = ["/api/users/me", "/api/users/me/wrapped", "/api/discover/clubs", "/api/feed", "/api/calendar"]

        # 1. Malformed / tampered JWT -> 401
        bad_headers = {"Authorization": "Bearer not.a.real.jwt.token"}
        for path in protected_paths:
            assert client.get(path, headers=bad_headers).status_code == 401

        # 2. Expired JWT -> 401 (Section 1.4 Security requirement)
        with app.app_context():
            expired_token = create_access_token(
                identity=str(user_id),
                expires_delta=timedelta(seconds=-5),
            )
        expired_headers = {"Authorization": f"Bearer {expired_token}"}
        for path in protected_paths:
            res = client.get(path, headers=expired_headers)
            assert res.status_code == 401, f"Expected 401 for expired token on {path}, got {res.status_code}"

        # 3. Token belonging to an unverified account -> 401
        with app.app_context():
            unverified_token = create_access_token(identity=str(unverified_id))
        unverified_headers = {"Authorization": f"Bearer {unverified_token}"}
        for path in protected_paths:
            assert client.get(path, headers=unverified_headers).status_code == 401

        # 4. Logout revokes JWT across ALL non-auth protected endpoints -> 401 (FR-15)
        assert client.get("/api/users/me", headers=valid_headers).status_code == 200
        assert client.post("/api/auth/logout", headers=valid_headers).status_code == 200
        for path in protected_paths:
            assert client.get(path, headers=valid_headers).status_code == 401


class TestRBACMatrixAndAdminIsolation:
    def test_admin_blocked_from_all_student_social_actions(self, app, client):
        """Platform Administrators get no memberships, follows, RSVPs, likes, or comments (FR-39)."""
        with app.app_context():
            seed_database()
            admin = User.query.filter_by(email="admin@itu.edu.tr").one()
            club = Club.query.filter_by(status="approved").first()
            event = Event.query.filter_by(club_id=club.id, visibility="public").filter(Event.starts_at > utcnow()).first()
            post = Post.query.filter_by(club_id=club.id).first()
            admin_h = {"Authorization": f"Bearer {issue_access_token(admin)}"}
            club_id, event_id, post_id = club.id, event.id, post.id

        student_only_calls = [
            ("POST", "/api/club-requests", {"name": "Admin Club", "kind": "club", "category": "other", "proof_url": "https://example.com/a.pdf", "proof_public_id": "p/a"}),
            ("GET", "/api/club-requests/mine", None),
            ("POST", f"/api/clubs/{club_id}/follow", None),
            ("DELETE", f"/api/clubs/{club_id}/follow", None),
            ("POST", f"/api/clubs/{club_id}/membership-requests", None),
            ("PUT", f"/api/events/{event_id}/rsvp", {"response": "going"}),
            ("POST", f"/api/posts/{post_id}/like", None),
            ("DELETE", f"/api/posts/{post_id}/like", None),
            ("POST", f"/api/posts/{post_id}/comments", {"body": "Admin comment"}),
            ("PATCH", f"/api/clubs/{club_id}", {"description": "Admin edit"}),
            ("POST", f"/api/clubs/{club_id}/events", {"title": "Admin event", "event_type": "social", "starts_at": (utcnow() + timedelta(days=5)).strftime("%Y-%m-%dT%H:%M:%SZ"), "location": "MED", "visibility": "public"}),
            ("POST", f"/api/clubs/{club_id}/posts", {"body": "Admin post"}),
        ]
        for method, path, payload in student_only_calls:
            res = client.open(path, method=method, json=payload, headers=admin_h)
            assert res.status_code == 403, f"Admin should be blocked (403) on {method} {path}, got {res.status_code}"

    def test_lower_club_roles_blocked_from_management_and_admin_actions(self, app, client):
        cap_id, cap_h = _create_user(app, email="rcap@itu.edu.tr", name="Captain")
        mgr_id, mgr_h = _create_user(app, email="rmgr@itu.edu.tr", name="Manager")
        mem_id, mem_h = _create_user(app, email="rmem@itu.edu.tr", name="Member")
        _, stu_h = _create_user(app, email="rstu@itu.edu.tr", name="Student")

        with app.app_context():
            club = Club(name="RBAC Test Club", kind="club", category="technology", status="approved", requested_by_id=cap_id)
            db.session.add(club)
            db.session.flush()
            db.session.add_all([
                Membership(user_id=cap_id, club_id=club.id, role="captain"),
                Membership(user_id=mgr_id, club_id=club.id, role="manager"),
                Membership(user_id=mem_id, club_id=club.id, role="member"),
            ])
            db.session.commit()
            club_id = club.id

        # All non-admins (including Captain and Manager) get 403 on every /api/admin/* endpoint (FR-32)
        for headers in (stu_h, mem_h, mgr_h, cap_h):
            assert client.get("/api/admin/club-requests", headers=headers).status_code == 403
            assert client.get("/api/admin/clubs", headers=headers).status_code == 403
            assert client.post(f"/api/admin/clubs/{club_id}/captain", json={"new_captain_id": mem_id}, headers=headers).status_code == 403

        # Student & Member get 403 on Manager/Captain endpoints (FR-39)
        future_iso = (utcnow() + timedelta(days=3)).strftime("%Y-%m-%dT%H:%M:%SZ")
        for headers in (stu_h, mem_h):
            assert client.patch(f"/api/clubs/{club_id}", json={"description": "Nope"}, headers=headers).status_code == 403
            assert client.get(f"/api/clubs/{club_id}/membership-requests", headers=headers).status_code == 403
            assert client.post(f"/api/clubs/{club_id}/events", json={"title": "X", "event_type": "social", "starts_at": future_iso, "location": "MED", "visibility": "public"}, headers=headers).status_code == 403
            assert client.post(f"/api/clubs/{club_id}/posts", json={"body": "Nope"}, headers=headers).status_code == 403

        # Manager gets 403 on Captain-only role management & handover (FR-37, FR-38)
        assert client.patch(f"/api/clubs/{club_id}/members/{mem_id}/role", json={"role": "manager"}, headers=mgr_h).status_code == 403
        assert client.post(f"/api/clubs/{club_id}/captain-handover", json={"new_captain_id": mgr_id}, headers=mgr_h).status_code == 403


class TestSecretAndPrivacyLeakAudit:
    def test_no_endpoint_leaks_password_hash_secrets_or_club_proofs(self, app, client):
        """Verify across all read endpoints that password hashes, API secrets, and proof URLs never leak (R-01, FR-25)."""
        with app.app_context():
            seed_database()
            student = User.query.filter_by(email="elif.demir@itu.edu.tr").one()
            other_user = User.query.filter_by(email="kerem.yilmaz@itu.edu.tr").one()
            club = Club.query.filter_by(status="approved").first()
            event = Event.query.filter_by(club_id=club.id, visibility="public").filter(Event.starts_at > utcnow()).first()
            post = Post.query.filter_by(club_id=club.id).first()
            club_id, other_id, event_id, post_id = club.id, other_user.id, event.id, post.id

        login_res = client.post(
            "/api/auth/login",
            json={"email": "elif.demir@itu.edu.tr", "password": DEMO_PASSWORD},
        )
        assert login_res.status_code == 200
        token = login_res.get_json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        forbidden_substrings = [
            "password_hash",
            "$2b$",  # bcrypt hash prefix
            "test_api_secret",
            "test-secret-key-for-pytest-only",
            "proof_url",
            "proof_public_id",
        ]

        responses = [
            ("POST /api/auth/login", login_res),
            ("POST /api/uploads/sign", client.post("/api/uploads/sign", json={"purpose": "profile_photo"}, headers=headers)),
        ]
        read_paths = [
            "/api/auth/me",
            "/api/users/me",
            "/api/users/me/wrapped",
            f"/api/users/{other_id}",
            "/api/users/me/clubs",
            f"/api/clubs/{club_id}",
            f"/api/clubs/{club_id}/members",
            f"/api/clubs/{club_id}/events",
            f"/api/clubs/{club_id}/posts",
            f"/api/events/{event_id}",
            f"/api/events/{event_id}/rsvps",
            f"/api/posts/{post_id}",
            f"/api/posts/{post_id}/comments",
            "/api/feed",
            "/api/calendar",
            "/api/discover/clubs",
            "/api/discover/events",
            "/api/discover/posts",
        ]
        for path in read_paths:
            responses.append((f"GET {path}", client.get(path, headers=headers)))

        for label, res in responses:
            assert res.status_code == 200, f"{label} failed with {res.status_code}: {res.get_json()}"
            raw_text = res.get_data(as_text=True)
            for secret in forbidden_substrings:
                assert secret not in raw_text, f"Sensitive token '{secret}' leaked in {label}"

    def test_sql_injection_and_script_inputs_treated_strictly_as_plain_data(self, app, client):
        """NFR-06: SQL commands and <script> tags in search, profile, and comments are stored/returned as plain data."""
        with app.app_context():
            seed_database()
            student = User.query.filter_by(email="elif.demir@itu.edu.tr").one()
            club = Club.query.filter_by(status="approved").first()
            post = Post.query.filter_by(club_id=club.id).first()
            headers = {"Authorization": f"Bearer {issue_access_token(student)}"}
            post_id = post.id

        sqli_payload = "' OR '1'='1"
        xss_payload = "<script>alert('xss')</script>"

        # SQL injection in Discover club & event search must not dump all rows or crash (NFR-06)
        club_search = client.get("/api/discover/clubs", query_string={"q": sqli_payload}, headers=headers)
        assert club_search.status_code == 200
        assert club_search.get_json()["clubs"] == []

        event_search = client.get("/api/discover/events", query_string={"q": sqli_payload}, headers=headers)
        assert event_search.status_code == 200
        assert event_search.get_json()["events"] == []

        # SQLi & XSS in profile interests are stored literally as plain text
        patch_res = client.patch(
            "/api/users/me",
            json={"interests": f"{sqli_payload}, {xss_payload}"},
            headers=headers,
        )
        assert patch_res.status_code == 200
        assert patch_res.get_json()["user"]["interests"] == f"{sqli_payload}, {xss_payload}"

        # XSS payload in post comment is stored and returned verbatim as JSON data without server error
        comment_res = client.post(
            f"/api/posts/{post_id}/comments",
            json={"body": xss_payload},
            headers=headers,
        )
        assert comment_res.status_code == 201
        assert comment_res.get_json()["comment"]["body"] == xss_payload
        assert "application/json" in comment_res.content_type

        # Verify database tables remain intact after SQL injection probes
        with app.app_context():
            assert User.query.count() >= 5
            assert Club.query.filter_by(status="approved").count() >= 5
