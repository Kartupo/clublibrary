"""Automated API tests for Club Requests (WBS-6.1) and Admin Approval & Captain Change (WBS-7.1)."""
import time
from urllib.parse import parse_qs, urlparse

from api.extensions import db
from api.models import Club, Membership, User
from api.services.auth_service import hash_password, issue_access_token


def _create_user(app, *, email: str, name: str, is_admin: bool = False) -> tuple[int, dict]:
    with app.app_context():
        user = User(
            email=email.lower(),
            name=name,
            password_hash=hash_password("Password123!"),
            is_verified=True,
            is_admin=is_admin,
        )
        db.session.add(user)
        db.session.commit()
        token = issue_access_token(user)
        return user.id, {"Authorization": f"Bearer {token}"}


def _valid_request_payload(name: str = "ITU Quantum Team", **overrides) -> dict:
    payload = {
        "name": name,
        "kind": "project_team",
        "category": "science",
        "description": "Quantum computing student research group.",
        "contact_info": "quantum@itu.edu.tr",
        "proof_url": "https://res.cloudinary.com/test_cloud/image/authenticated/v1/clublibrary/proofs/doc.pdf",
        "proof_public_id": "clublibrary/proofs/doc",
        "proof_size_bytes": 2 * 1024 * 1024,
    }
    payload.update(overrides)
    return payload


class TestClubRequests:
    def test_submit_list_and_privacy_of_club_requests(self, client, app):
        s1_id, s1_h = _create_user(app, email="req1@itu.edu.tr", name="Requester One")
        _, s2_h = _create_user(app, email="req2@itu.edu.tr", name="Other Student")
        _, admin_h = _create_user(app, email="adm1@clublibrary.test", name="Admin", is_admin=True)

        # Unauthenticated -> 401; Admin -> 403 for student-only endpoints
        assert client.post("/api/club-requests", json=_valid_request_payload()).status_code == 401
        assert client.get("/api/club-requests/mine").status_code == 401
        assert client.post("/api/club-requests", json=_valid_request_payload(), headers=admin_h).status_code == 403
        assert client.get("/api/club-requests/mine", headers=admin_h).status_code == 403

        # Student 1 submits a valid request (FR-23, FR-25)
        res = client.post("/api/club-requests", json=_valid_request_payload(), headers=s1_h)
        assert res.status_code == 201, res.get_json()
        req = res.get_json()["club_request"]
        req_id = req["id"]
        assert req["status"] == "pending"
        assert req["requested_by_id"] == s1_id
        assert req["has_proof"] is True

        # Pending club is NOT visible via public club endpoint (FR-25)
        assert client.get(f"/api/clubs/{req_id}", headers=s2_h).status_code == 404
        assert client.get(f"/api/clubs/{req_id}", headers=s1_h).status_code == 404

        # Appears in requester's "My requests" list (FR-26)
        mine = client.get("/api/club-requests/mine", headers=s1_h)
        assert mine.status_code == 200
        assert len(mine.get_json()["requests"]) == 1
        assert mine.get_json()["requests"][0]["id"] == req_id

        # Other student's "My requests" is empty
        assert client.get("/api/club-requests/mine", headers=s2_h).get_json()["requests"] == []

        # Proof & request detail privacy: requester and admin allowed, other student -> 403 (FR-25)
        assert client.get(f"/api/club-requests/{req_id}", headers=s2_h).status_code == 403
        assert client.get(f"/api/club-requests/{req_id}/proof", headers=s2_h).status_code == 403

        for headers in (s1_h, admin_h):
            detail = client.get(f"/api/club-requests/{req_id}", headers=headers)
            assert detail.status_code == 200
            assert detail.get_json()["club_request"]["proof_signed_url"]
            assert "test_api_secret" not in str(detail.get_json())

            proof_res = client.get(f"/api/club-requests/{req_id}/proof", headers=headers)
            assert proof_res.status_code == 200
            proof_link = proof_res.get_json()["proof_signed_url"]
            # An expiring private download link through Cloudinary's API (a signed delivery URL
            # would ignore the expiry), valid for about 5 minutes
            assert proof_link.startswith("https://api.cloudinary.com/v1_1/test_cloud/image/download?")
            query = parse_qs(urlparse(proof_link).query)
            assert query["type"] == ["authenticated"]
            assert query["format"] == ["pdf"]
            assert 0 < int(query["expires_at"][0]) - time.time() <= 300
            assert "test_api_secret" not in str(proof_res.get_json())

    def test_validation_and_duplicate_name_rules(self, client, app):
        s1_id, s1_h = _create_user(app, email="val1@itu.edu.tr", name="Student 1")
        _, s2_h = _create_user(app, email="val2@itu.edu.tr", name="Student 2")

        # Seed one already-approved club and one rejected request
        with app.app_context():
            approved = Club(
                name="ITU Chess Club",
                kind="club",
                category="culture",
                status="approved",
                requested_by_id=s1_id,
            )
            rejected = Club(
                name="ITU Drone Team",
                kind="project_team",
                category="engineering",
                status="rejected",
                rejection_reason="Incomplete proof",
                requested_by_id=s1_id,
            )
            db.session.add_all([approved, rejected])
            db.session.commit()

        # FR-24 invalid payloads -> 400
        bad_payloads = [
            _valid_request_payload(name="   "),
            _valid_request_payload(kind="invalid_kind"),
            _valid_request_payload(category="unknown_cat"),
            _valid_request_payload(proof_url=None),
            _valid_request_payload(proof_public_id=""),
            _valid_request_payload(
                proof_url="https://res.cloudinary.com/test_cloud/raw/authenticated/v1/clublibrary/proofs/file.docx"
            ),
            _valid_request_payload(proof_size_bytes=12 * 1024 * 1024),  # 12 MB > 10 MB
        ]
        for payload in bad_payloads:
            res = client.post("/api/club-requests", json=payload, headers=s1_h)
            assert res.status_code == 400, f"Expected 400 for {payload}, got {res.status_code}: {res.get_json()}"

        # FR-24: Name used by an APPROVED club is rejected (case-insensitive) -> 409
        res_dup_approved = client.post(
            "/api/club-requests",
            json=_valid_request_payload(name="itu chess club"),
            headers=s2_h,
        )
        assert res_dup_approved.status_code == 409

        # FR-24: Name used by a REJECTED request IS allowed -> 201
        res_rejected_name = client.post(
            "/api/club-requests",
            json=_valid_request_payload(name="ITU Drone Team"),
            headers=s2_h,
        )
        assert res_rejected_name.status_code == 201

        # FR-24 & UC-05 A1: Name used by a PENDING request IS allowed -> 201
        res_pending_dup = client.post(
            "/api/club-requests",
            json=_valid_request_payload(name="itu drone team"),
            headers=s1_h,
        )
        assert res_pending_dup.status_code == 201


class TestAdminClubReviewAndCaptainChange:
    def test_non_admin_blocked_from_all_admin_endpoints(self, client, app):
        _, student_h = _create_user(app, email="noadm@itu.edu.tr", name="Student")

        assert client.get("/api/admin/club-requests").status_code == 401
        assert client.get("/api/admin/club-requests", headers=student_h).status_code == 403
        assert client.post("/api/admin/club-requests/1/approve", headers=student_h).status_code == 403
        assert client.post("/api/admin/club-requests/1/reject", json={"reason": "No"}, headers=student_h).status_code == 403
        assert client.get("/api/admin/clubs", headers=student_h).status_code == 403
        assert client.post("/api/admin/clubs/1/captain", json={"new_captain_id": 2}, headers=student_h).status_code == 403

    def test_duplicate_pending_marking_approval_and_rejection(self, client, app):
        s1_id, s1_h = _create_user(app, email="rev1@itu.edu.tr", name="Alice")
        s2_id, s2_h = _create_user(app, email="rev2@itu.edu.tr", name="Bob")
        _, s3_h = _create_user(app, email="rev3@itu.edu.tr", name="Carol")
        _, admin_h = _create_user(app, email="revadm@clublibrary.test", name="Platform Admin", is_admin=True)

        # Two pending requests with the SAME name (different case) + one unique request
        r1_id = client.post("/api/club-requests", json=_valid_request_payload(name="ITU Space Club"), headers=s1_h).get_json()["club_request"]["id"]
        r2_id = client.post("/api/club-requests", json=_valid_request_payload(name="itu space club"), headers=s2_h).get_json()["club_request"]["id"]
        r3_id = client.post("/api/club-requests", json=_valid_request_payload(name="ITU Music Club"), headers=s3_h).get_json()["club_request"]["id"]

        # FR-27: Admin sees pending list with requester, proof_signed_url, and duplicate pending flag
        list_res = client.get("/api/admin/club-requests", headers=admin_h)
        assert list_res.status_code == 200
        by_id = {item["id"]: item for item in list_res.get_json()["requests"]}
        assert set(by_id.keys()) == {r1_id, r2_id, r3_id}
        assert by_id[r1_id]["has_duplicate_pending_name"] is True
        assert by_id[r2_id]["has_duplicate_pending_name"] is True
        assert by_id[r3_id]["has_duplicate_pending_name"] is False
        assert by_id[r1_id]["requester"]["email"] == "rev1@itu.edu.tr"
        assert by_id[r1_id]["proof_signed_url"].startswith("https://")

        # FR-28: Admin approves r1 -> club becomes approved AND Alice becomes Captain atomically
        app_res = client.post(f"/api/admin/club-requests/{r1_id}/approve", headers=admin_h)
        assert app_res.status_code == 200
        assert app_res.get_json()["club_request"]["status"] == "approved"
        assert app_res.get_json()["captain_membership"]["user_id"] == s1_id
        assert app_res.get_json()["captain_membership"]["role"] == "captain"

        # Club is now publicly visible and Alice is its Captain
        assert client.get(f"/api/clubs/{r1_id}", headers=s3_h).status_code == 200
        assert client.get(f"/api/clubs/{r1_id}/my-role", headers=s1_h).get_json()["role"] == "captain"

        # Re-approving r1 fails with 400
        assert client.post(f"/api/admin/club-requests/{r1_id}/approve", headers=admin_h).status_code == 400

        # FR-28 / UC-06 E2: Approving r2 (same name as now-approved r1) is refused with 409,
        # r2 stays pending and NO membership is created for Bob
        dup_app = client.post(f"/api/admin/club-requests/{r2_id}/approve", headers=admin_h)
        assert dup_app.status_code == 409
        with app.app_context():
            r2 = db.session.get(Club, r2_id)
            assert r2.status == "pending"
            assert Membership.query.filter_by(club_id=r2_id, user_id=s2_id).first() is None

        # FR-29: Rejecting without a reason is refused (400)
        assert client.post(f"/api/admin/club-requests/{r2_id}/reject", json={}, headers=admin_h).status_code == 400
        assert client.post(f"/api/admin/club-requests/{r2_id}/reject", json={"reason": "   "}, headers=admin_h).status_code == 400

        # FR-29: Rejecting with a reason succeeds and requester sees reason in /mine (FR-26)
        rej_res = client.post(
            f"/api/admin/club-requests/{r2_id}/reject",
            json={"reason": "Duplicate of an already approved club."},
            headers=admin_h,
        )
        assert rej_res.status_code == 200
        assert rej_res.get_json()["club_request"]["status"] == "rejected"
        assert rej_res.get_json()["club_request"]["rejection_reason"] == "Duplicate of an already approved club."

        bob_mine = client.get("/api/club-requests/mine", headers=s2_h).get_json()["requests"]
        assert len(bob_mine) == 1
        assert bob_mine[0]["status"] == "rejected"
        assert bob_mine[0]["rejection_reason"] == "Duplicate of an already approved club."

        # Rejected club remains hidden on /api/clubs/<id>
        assert client.get(f"/api/clubs/{r2_id}", headers=s2_h).status_code == 404

    def test_admin_lists_approved_clubs_and_changes_captain(self, client, app):
        cap_id, cap_h = _create_user(app, email="acap@itu.edu.tr", name="Old Captain")
        mem_id, mem_h = _create_user(app, email="amem@itu.edu.tr", name="New Captain")
        out_id, _ = _create_user(app, email="aout@itu.edu.tr", name="Non Member")
        _, admin_h = _create_user(app, email="cadm@clublibrary.test", name="Admin", is_admin=True)

        # Create approved club via request + admin approval, plus one pending club
        club_id = client.post("/api/club-requests", json=_valid_request_payload(name="ITU Bio Club"), headers=cap_h).get_json()["club_request"]["id"]
        pending_id = client.post("/api/club-requests", json=_valid_request_payload(name="Pending Bio"), headers=mem_h).get_json()["club_request"]["id"]
        assert client.post(f"/api/admin/club-requests/{club_id}/approve", headers=admin_h).status_code == 200

        # Add mem_id as regular Member
        with app.app_context():
            db.session.add(Membership(user_id=mem_id, club_id=club_id, role="member"))
            db.session.commit()

        # Admin club list shows ONLY approved clubs with captain & member_count
        clubs_res = client.get("/api/admin/clubs", headers=admin_h)
        assert clubs_res.status_code == 200
        clubs = clubs_res.get_json()["clubs"]
        assert [c["id"] for c in clubs] == [club_id]
        assert clubs[0]["member_count"] == 2
        assert clubs[0]["captain"]["user_id"] == cap_id

        # Pending club -> 404
        assert client.post(f"/api/admin/clubs/{pending_id}/captain", json={"new_captain_id": mem_id}, headers=admin_h).status_code == 404

        # FR-31: Non-member rejected (400) and roles unchanged
        assert client.post(f"/api/admin/clubs/{club_id}/captain", json={"new_captain_id": out_id}, headers=admin_h).status_code == 400
        assert client.get(f"/api/clubs/{club_id}/my-role", headers=cap_h).get_json()["role"] == "captain"

        # Already captain rejected (400)
        assert client.post(f"/api/admin/clubs/{club_id}/captain", json={"new_captain_id": cap_id}, headers=admin_h).status_code == 400

        # FR-30: Valid captain change -> atomic swap, previous captain becomes member
        swap_res = client.post(
            f"/api/admin/clubs/{club_id}/captain",
            json={"new_captain_id": mem_id},
            headers=admin_h,
        )
        assert swap_res.status_code == 200
        body = swap_res.get_json()
        assert body["captain_id"] == mem_id
        assert body["previous_captain_id"] == cap_id
        roles_by_uid = {m["user_id"]: m["role"] for m in body["members"]}
        assert roles_by_uid == {mem_id: "captain", cap_id: "member"}

        # Immediate RBAC effect without re-login (FR-39)
        assert client.get(f"/api/clubs/{club_id}/my-role", headers=mem_h).get_json()["role"] == "captain"
        assert client.get(f"/api/clubs/{club_id}/my-role", headers=cap_h).get_json()["role"] == "member"
        assert client.patch(f"/api/clubs/{club_id}", json={"description": "Old cap edit"}, headers=cap_h).status_code == 403
        assert client.patch(f"/api/clubs/{club_id}", json={"description": "New cap edit"}, headers=mem_h).status_code == 200
