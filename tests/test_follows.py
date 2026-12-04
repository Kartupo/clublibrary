"""Automated API tests for Follow / Unfollow endpoints (WBS-11.1, FR-48..50)."""
from datetime import timedelta

from api.extensions import db
from api.models import Club, Event, Follow, Membership, User
from api.services.auth_service import hash_password, issue_access_token, utcnow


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


def _create_club(app, *, captain_id: int, name: str = "ITU Sailing Club", status: str = "approved") -> int:
    with app.app_context():
        club = Club(
            name=name,
            kind="club",
            category="sports",
            description="Sailing and maritime activities.",
            status=status,
            requested_by_id=captain_id,
        )
        db.session.add(club)
        db.session.flush()
        if status == "approved":
            db.session.add(Membership(user_id=captain_id, club_id=club.id, role="captain"))
        db.session.commit()
        return club.id


class TestFollowUnfollow:
    def test_follow_unfollow_lifecycle_and_idempotency(self, client, app):
        captain_id, _ = _create_user(app, email="fcap@itu.edu.tr", name="Captain")
        student_id, student_h = _create_user(app, email="fstu@itu.edu.tr", name="Student")
        _, admin_h = _create_user(app, email="fadm@clublibrary.test", name="Admin", is_admin=True)

        club_id = _create_club(app, captain_id=captain_id)
        pending_id = _create_club(app, captain_id=captain_id, name="Pending Club", status="pending")

        # Unauthenticated -> 401
        assert client.get(f"/api/clubs/{club_id}/follow").status_code == 401
        assert client.post(f"/api/clubs/{club_id}/follow").status_code == 401
        assert client.delete(f"/api/clubs/{club_id}/follow").status_code == 401

        # Pending or missing club -> 404
        assert client.post(f"/api/clubs/{pending_id}/follow", headers=student_h).status_code == 404
        assert client.delete(f"/api/clubs/{pending_id}/follow", headers=student_h).status_code == 404
        assert client.get(f"/api/clubs/{pending_id}/follow", headers=student_h).status_code == 404
        assert client.post("/api/clubs/999999/follow", headers=student_h).status_code == 404

        # Platform Admin cannot follow or unfollow (UC-12 E2)
        assert client.post(f"/api/clubs/{club_id}/follow", headers=admin_h).status_code == 403
        assert client.delete(f"/api/clubs/{club_id}/follow", headers=admin_h).status_code == 403

        # Initially not following
        st0 = client.get(f"/api/clubs/{club_id}/follow", headers=student_h)
        assert st0.status_code == 200
        assert st0.get_json() == {"club_id": club_id, "is_following": False, "follower_count": 0}

        # Follow -> 201 (FR-49)
        res1 = client.post(f"/api/clubs/{club_id}/follow", headers=student_h)
        assert res1.status_code == 201
        assert res1.get_json()["is_following"] is True

        # Second follow is idempotent -> 200 and no duplicate row (UC-12 E1)
        res2 = client.post(f"/api/clubs/{club_id}/follow", headers=student_h)
        assert res2.status_code == 200
        assert res2.get_json()["is_following"] is True
        with app.app_context():
            assert Follow.query.filter_by(user_id=student_id, club_id=club_id).count() == 1

        # Club profile and /api/users/me/clubs reflect follow state (FR-48, FR-49)
        profile_res = client.get(f"/api/clubs/{club_id}", headers=student_h)
        assert profile_res.status_code == 200
        assert profile_res.get_json()["club"]["is_following"] is True

        my_clubs = client.get("/api/users/me/clubs", headers=student_h).get_json()
        assert [item["club"]["id"] for item in my_clubs["following"]] == [club_id]

        # Admin checking status sees follower_count=1 and is_following=False
        adm_st = client.get(f"/api/clubs/{club_id}/follow", headers=admin_h).get_json()
        assert adm_st == {"club_id": club_id, "is_following": False, "follower_count": 1}

        # Unfollow -> 200 (UC-12 A1)
        del1 = client.delete(f"/api/clubs/{club_id}/follow", headers=student_h)
        assert del1.status_code == 200
        assert del1.get_json()["is_following"] is False

        # Unfollow again is idempotent -> 200
        del2 = client.delete(f"/api/clubs/{club_id}/follow", headers=student_h)
        assert del2.status_code == 200
        assert del2.get_json()["is_following"] is False

        assert client.get(f"/api/clubs/{club_id}", headers=student_h).get_json()["club"]["is_following"] is False
        assert client.get("/api/users/me/clubs", headers=student_h).get_json()["following"] == []

    def test_following_does_not_grant_member_only_event_access(self, client, app):
        captain_id, _ = _create_user(app, email="fprivcap@itu.edu.tr", name="Cap")
        _, student_h = _create_user(app, email="fprivstu@itu.edu.tr", name="Follower")
        club_id = _create_club(app, captain_id=captain_id, name="ITU Robotics")

        with app.app_context():
            db.session.add(
                Event(
                    club_id=club_id,
                    created_by_id=captain_id,
                    title="Members Only Sprint",
                    description="Private workshop details",
                    event_type="workshop",
                    starts_at=utcnow() + timedelta(days=2),
                    location="Lab 404",
                    visibility="members",
                )
            )
            db.session.commit()

        assert client.post(f"/api/clubs/{club_id}/follow", headers=student_h).status_code == 201

        # FR-50: Follower still sees member-only event ONLY as teaser
        club_data = client.get(f"/api/clubs/{club_id}", headers=student_h).get_json()["club"]
        assert club_data["is_following"] is True
        assert club_data["my_role"] == "student"
        event = club_data["upcoming_events"][0]
        assert event["is_teaser"] is True
        assert "location" not in event
        assert "description" not in event
