"""Automated API tests for RBAC, role management (WBS-8.1), uploads, and user profiles (WBS-5.1)."""
from api.extensions import db
from api.models import Club, Membership, User
from api.services.auth_service import hash_password, issue_access_token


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
        token = issue_access_token(user) if is_verified else ""
        return user.id, ({"Authorization": f"Bearer {token}"} if token else {})


def _create_club_with_roles(app, *, captain_id: int, manager_id: int | None = None, member_id: int | None = None, status: str = "approved") -> int:
    with app.app_context():
        club = Club(
            name="ITU Robotics Club",
            kind="club",
            category="technology",
            description="Robotics and embedded systems.",
            status=status,
            requested_by_id=captain_id,
        )
        db.session.add(club)
        db.session.flush()

        db.session.add(Membership(user_id=captain_id, club_id=club.id, role="captain"))
        if manager_id is not None:
            db.session.add(Membership(user_id=manager_id, club_id=club.id, role="manager"))
        if member_id is not None:
            db.session.add(Membership(user_id=member_id, club_id=club.id, role="member"))
        db.session.commit()
        return club.id


class TestRBACAndRoleManagement:
    def test_my_role_returns_effective_role_for_each_actor(self, client, app):
        captain_id, captain_h = _create_user(app, email="cap@itu.edu.tr", name="Captain")
        manager_id, manager_h = _create_user(app, email="mgr@itu.edu.tr", name="Manager")
        member_id, member_h = _create_user(app, email="mem@itu.edu.tr", name="Member")
        _, student_h = _create_user(app, email="stu@itu.edu.tr", name="Student")
        _, admin_h = _create_user(app, email="admin@clublibrary.test", name="Admin", is_admin=True)

        club_id = _create_club_with_roles(app, captain_id=captain_id, manager_id=manager_id, member_id=member_id)

        assert client.get(f"/api/clubs/{club_id}/my-role").status_code == 401
        assert client.get(f"/api/clubs/{club_id}/my-role", headers=captain_h).get_json()["role"] == "captain"
        assert client.get(f"/api/clubs/{club_id}/my-role", headers=manager_h).get_json()["role"] == "manager"
        assert client.get(f"/api/clubs/{club_id}/my-role", headers=member_h).get_json()["role"] == "member"
        assert client.get(f"/api/clubs/{club_id}/my-role", headers=student_h).get_json()["role"] == "student"
        assert client.get(f"/api/clubs/{club_id}/my-role", headers=admin_h).get_json()["role"] == "admin"

    def test_captain_promotes_and_demotes_manager_and_blocks_other_roles(self, client, app):
        captain_id, captain_h = _create_user(app, email="cap2@itu.edu.tr", name="Captain")
        manager_id, manager_h = _create_user(app, email="mgr2@itu.edu.tr", name="Manager")
        member_id, member_h = _create_user(app, email="mem2@itu.edu.tr", name="Member")
        _, student_h = _create_user(app, email="stu2@itu.edu.tr", name="Student")
        _, admin_h = _create_user(app, email="admin2@clublibrary.test", name="Admin", is_admin=True)

        club_id = _create_club_with_roles(app, captain_id=captain_id, manager_id=manager_id, member_id=member_id)
        url = f"/api/clubs/{club_id}/members/{member_id}/role"

        # Non-captains must receive 403 (FR-39)
        for headers in (manager_h, member_h, student_h, admin_h):
            assert client.patch(url, json={"role": "manager"}, headers=headers).status_code == 403

        # Captain promotes Member -> Manager (FR-37)
        res = client.patch(url, json={"role": "manager"}, headers=captain_h)
        assert res.status_code == 200
        assert res.get_json()["membership"]["role"] == "manager"

        # Role change takes effect immediately on next request without re-login (FR-39)
        assert client.get(f"/api/clubs/{club_id}/my-role", headers=member_h).get_json()["role"] == "manager"

        # Captain demotes Manager -> Member (FR-37)
        res2 = client.patch(url, json={"role": "member"}, headers=captain_h)
        assert res2.status_code == 200
        assert res2.get_json()["membership"]["role"] == "member"
        assert client.get(f"/api/clubs/{club_id}/my-role", headers=member_h).get_json()["role"] == "member"

        # Cannot set 'captain' via role endpoint or target self
        assert client.patch(url, json={"role": "captain"}, headers=captain_h).status_code == 400
        assert client.patch(
            f"/api/clubs/{club_id}/members/{captain_id}/role",
            json={"role": "member"},
            headers=captain_h,
        ).status_code == 400

    def test_captain_handover_is_atomic_and_immediate(self, client, app):
        captain_id, captain_h = _create_user(app, email="cap3@itu.edu.tr", name="Old Captain")
        member_id, member_h = _create_user(app, email="mem3@itu.edu.tr", name="New Captain")
        outsider_id, _ = _create_user(app, email="out3@itu.edu.tr", name="Outsider")

        club_id = _create_club_with_roles(app, captain_id=captain_id, member_id=member_id)
        url = f"/api/clubs/{club_id}/captain-handover"

        # Non-captain cannot hand over
        assert client.post(url, json={"new_captain_id": captain_id}, headers=member_h).status_code == 403

        # Cannot hand over to a non-member or self
        assert client.post(url, json={"new_captain_id": outsider_id}, headers=captain_h).status_code == 400
        assert client.post(url, json={"new_captain_id": captain_id}, headers=captain_h).status_code == 400

        # Valid handover (FR-38)
        res = client.post(url, json={"new_captain_id": member_id}, headers=captain_h)
        assert res.status_code == 200
        assert res.get_json()["captain_id"] == member_id
        assert res.get_json()["previous_captain_id"] == captain_id

        # Immediate role switch without re-login (FR-39)
        assert client.get(f"/api/clubs/{club_id}/my-role", headers=member_h).get_json()["role"] == "captain"
        assert client.get(f"/api/clubs/{club_id}/my-role", headers=captain_h).get_json()["role"] == "member"

        # Old captain immediately loses captain permissions
        assert client.patch(
            f"/api/clubs/{club_id}/members/{member_id}/role",
            json={"role": "member"},
            headers=captain_h,
        ).status_code == 403

        # New captain immediately has captain permissions
        assert client.patch(
            f"/api/clubs/{club_id}/members/{captain_id}/role",
            json={"role": "manager"},
            headers=member_h,
        ).status_code == 200

    def test_pending_club_hidden_from_role_endpoints(self, client, app):
        captain_id, captain_h = _create_user(app, email="pendcap@itu.edu.tr", name="Pending Cap")
        club_id = _create_club_with_roles(app, captain_id=captain_id, status="pending")
        assert client.get(f"/api/clubs/{club_id}/my-role", headers=captain_h).status_code == 404


class TestCloudinaryUploadSigning:
    def test_sign_upload_all_purposes_and_never_leaks_secret(self, client, app):
        _, headers = _create_user(app, email="up@itu.edu.tr", name="Uploader")

        assert client.post("/api/uploads/sign", json={"purpose": "profile_photo"}).status_code == 401

        for purpose, expected_type in [
            ("profile_photo", "upload"),
            ("club_logo", "upload"),
            ("club_proof", "authenticated"),
            ("post_image", "upload"),
            ("post_video", "upload"),
        ]:
            res = client.post("/api/uploads/sign", json={"purpose": purpose}, headers=headers)
            assert res.status_code == 200, res.get_json()
            data = res.get_json()
            assert data["cloud_name"] == "test_cloud"
            assert data["api_key"] == "test_api_key"
            assert data["upload_type"] == expected_type
            assert data["signature"]
            assert "test_api_secret" not in str(data)

        # Invalid purpose rejected
        assert client.post("/api/uploads/sign", json={"purpose": "invalid"}, headers=headers).status_code == 400

    def test_sign_upload_returns_503_when_unconfigured(self, client, app):
        _, headers = _create_user(app, email="up2@itu.edu.tr", name="Uploader")
        app.config["CLOUDINARY_URL"] = None
        assert client.post("/api/uploads/sign", json={"purpose": "profile_photo"}, headers=headers).status_code == 503


class TestUserProfiles:
    def test_view_edit_and_photo_lifecycle(self, client, app):
        user_id, headers = _create_user(app, email="elif@itu.edu.tr", name="Elif Demir")
        _, other_headers = _create_user(app, email="ahmet@itu.edu.tr", name="Ahmet Koc")

        # Unauthenticated -> 401
        assert client.get("/api/users/me").status_code == 401
        assert client.get(f"/api/users/{user_id}").status_code == 401

        # Update profile fields + upload first photo (FR-21)
        res = client.patch(
            "/api/users/me",
            json={
                "name": "Elif D.",
                "department": "Computer Engineering",
                "study_year": 3,
                "interests": "Robotics, AI",
                "photo_url": "https://res.cloudinary.com/test_cloud/image/upload/v1/clublibrary/profiles/p1.jpg",
                "photo_public_id": "clublibrary/profiles/p1",
            },
            headers=headers,
        )
        assert res.status_code == 200
        body = res.get_json()["user"]
        assert body["name"] == "Elif D."
        assert body["department"] == "Computer Engineering"
        assert body["study_year"] == 3
        assert body["interests"] == "Robotics, AI"
        assert body["photo_url"].endswith("p1.jpg")
        assert "password_hash" not in body

        # Replace photo -> old photo_public_id must be deleted from Cloudinary (FR-21)
        res2 = client.patch(
            "/api/users/me",
            json={
                "photo_url": "https://res.cloudinary.com/test_cloud/image/upload/v2/clublibrary/profiles/p2.jpg",
                "photo_public_id": "clublibrary/profiles/p2",
            },
            headers=headers,
        )
        assert res2.status_code == 200
        deleted = app.extensions.get("deleted_media", [])
        assert len(deleted) == 1
        assert deleted[0]["public_id"] == "clublibrary/profiles/p1"

        # Remove photo -> deletes current photo and clears URL (UC-04 A2, FR-21)
        res3 = client.patch("/api/users/me", json={"photo_url": None}, headers=headers)
        assert res3.status_code == 200
        assert res3.get_json()["user"]["photo_url"] is None
        assert len(deleted) == 2
        assert deleted[1]["public_id"] == "clublibrary/profiles/p2"

        # Another logged-in user can view public profile in read-only form without private email (FR-22)
        pub_res = client.get(f"/api/users/{user_id}", headers=other_headers)
        assert pub_res.status_code == 200
        pub = pub_res.get_json()["user"]
        assert pub["name"] == "Elif D."
        assert pub["department"] == "Computer Engineering"
        assert pub["study_year"] == 3
        assert pub["is_own_profile"] is False
        assert "email" not in pub
        assert "password_hash" not in pub

    def test_profile_validation_rejects_bad_inputs(self, client, app):
        _, headers = _create_user(app, email="val@itu.edu.tr", name="Valid Name")
        unverified_id, _ = _create_user(app, email="unv@itu.edu.tr", name="Unverified", is_verified=False)

        # Empty name rejected (FR-21)
        assert client.patch("/api/users/me", json={"name": "   "}, headers=headers).status_code == 400
        # Invalid study_year rejected
        assert client.patch("/api/users/me", json={"study_year": -1}, headers=headers).status_code == 400
        assert client.patch("/api/users/me", json={"study_year": "three"}, headers=headers).status_code == 400
        # Invalid photo URL rejected
        assert client.patch("/api/users/me", json={"photo_url": "ftp://bad.example/x.jpg"}, headers=headers).status_code == 400
        # Unverified or missing user profile -> 404
        assert client.get(f"/api/users/{unverified_id}", headers=headers).status_code == 404
        assert client.get("/api/users/999999", headers=headers).status_code == 404


class TestProfileClubVisibility:
    """Who can see a user's clubs on their profile (T-05): clubs_and_roles, clubs_only, hidden."""

    def _setup(self, app):
        owner_id, owner_h = _create_user(app, email="vis.owner@itu.edu.tr", name="Visible Owner")
        _, viewer_h = _create_user(app, email="vis.viewer@itu.edu.tr", name="Viewer")
        _, admin_h = _create_user(app, email="vis.admin@clublibrary.test", name="Admin", is_admin=True)
        with app.app_context():
            approved = Club(name="Approved Club", kind="club", category="technology", status="approved")
            team = Club(name="Approved Team", kind="project_team", category="engineering", status="approved")
            pending = Club(name="Pending Club", kind="club", category="arts", status="pending")
            rejected = Club(name="Rejected Club", kind="club", category="music", status="rejected")
            db.session.add_all([approved, team, pending, rejected])
            db.session.flush()
            db.session.add_all([
                Membership(user_id=owner_id, club_id=approved.id, role="captain"),
                Membership(user_id=owner_id, club_id=team.id, role="member"),
                Membership(user_id=owner_id, club_id=pending.id, role="captain"),
                Membership(user_id=owner_id, club_id=rejected.id, role="manager"),
            ])
            db.session.commit()
        return owner_id, owner_h, viewer_h, admin_h

    @staticmethod
    def _set(client, headers, value):
        res = client.patch("/api/users/me", json={"club_visibility": value}, headers=headers)
        assert res.status_code == 200, res.get_json()
        assert res.get_json()["user"]["club_visibility"] == value

    def test_default_is_clubs_and_roles_and_viewer_sees_roles(self, client, app):
        owner_id, owner_h, viewer_h, _ = self._setup(app)
        assert client.get("/api/users/me", headers=owner_h).get_json()["user"]["club_visibility"] == "clubs_and_roles"

        user = client.get(f"/api/users/{owner_id}", headers=viewer_h).get_json()["user"]
        assert user["clubs_hidden"] is False
        assert [(c["name"], c["role"]) for c in user["clubs"]] == [("Approved Club", "captain"), ("Approved Team", "member")]
        assert set(user["clubs"][0]) == {"id", "name", "kind", "category", "logo_url", "role"}

    def test_clubs_only_omits_role_key(self, client, app):
        owner_id, owner_h, viewer_h, _ = self._setup(app)
        self._set(client, owner_h, "clubs_only")

        user = client.get(f"/api/users/{owner_id}", headers=viewer_h).get_json()["user"]
        assert user["clubs_hidden"] is False
        assert [c["name"] for c in user["clubs"]] == ["Approved Club", "Approved Team"]
        assert all("role" not in c for c in user["clubs"])

    def test_hidden_returns_null_clubs(self, client, app):
        owner_id, owner_h, viewer_h, _ = self._setup(app)
        self._set(client, owner_h, "hidden")

        res = client.get(f"/api/users/{owner_id}", headers=viewer_h)
        user = res.get_json()["user"]
        assert user["clubs"] is None
        assert user["clubs_hidden"] is True
        assert "Approved Club" not in res.get_data(as_text=True)

    def test_owner_and_admin_always_get_full_data(self, client, app):
        owner_id, owner_h, _, admin_h = self._setup(app)
        for value in ("clubs_and_roles", "clubs_only", "hidden"):
            self._set(client, owner_h, value)
            for headers in (owner_h, admin_h):
                user = client.get(f"/api/users/{owner_id}", headers=headers).get_json()["user"]
                assert user["clubs_hidden"] is False, value
                assert [(c["name"], c["role"]) for c in user["clubs"]] == [
                    ("Approved Club", "captain"),
                    ("Approved Team", "member"),
                ], value
            # Own club list keeps the roles whatever the setting
            mine = client.get("/api/users/me/clubs", headers=owner_h).get_json()
            assert [m["role"] for m in mine["memberships"]] == ["captain", "member"]

    def test_pending_and_rejected_clubs_never_appear(self, client, app):
        owner_id, owner_h, viewer_h, admin_h = self._setup(app)
        for value in ("clubs_and_roles", "clubs_only"):
            self._set(client, owner_h, value)
            for headers in (owner_h, viewer_h, admin_h):
                text = client.get(f"/api/users/{owner_id}", headers=headers).get_data(as_text=True)
                assert "Pending Club" not in text
                assert "Rejected Club" not in text

    def test_patch_rejects_invalid_values_and_saves_valid_ones(self, client, app):
        _, owner_h, _, _ = self._setup(app)
        for bad in ("public", "", None, 1, True, ["hidden"], "HIDDEN"):
            res = client.patch("/api/users/me", json={"club_visibility": bad}, headers=owner_h)
            assert res.status_code == 400, bad
            assert "error" in res.get_json()
        assert client.get("/api/users/me", headers=owner_h).get_json()["user"]["club_visibility"] == "clubs_and_roles"

        self._set(client, owner_h, "clubs_only")
        assert client.get("/api/users/me", headers=owner_h).get_json()["user"]["club_visibility"] == "clubs_only"
        # Unauthenticated users cannot change anyone's setting
        assert client.patch("/api/users/me", json={"club_visibility": "hidden"}).status_code == 401

    def test_other_profile_never_contains_club_visibility(self, client, app):
        owner_id, owner_h, viewer_h, admin_h = self._setup(app)
        for value in ("clubs_and_roles", "clubs_only", "hidden"):
            self._set(client, owner_h, value)
            for headers in (viewer_h, admin_h):
                res = client.get(f"/api/users/{owner_id}", headers=headers)
                assert "club_visibility" not in res.get_json()["user"]
                assert "club_visibility" not in res.get_data(as_text=True)
