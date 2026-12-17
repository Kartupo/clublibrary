"""Automated API tests for Likes and Comments with club moderation (WBS-16.1, FR-68..70)."""
from datetime import timedelta

from api.extensions import db
from api.models import Club, Comment, Like, Membership, Post, User
from api.services.auth_service import hash_password, issue_access_token, utcnow


def _create_user(
    app,
    *,
    email: str,
    name: str,
    is_admin: bool = False,
    photo_url: str | None = None,
) -> tuple[int, dict]:
    with app.app_context():
        user = User(
            email=email.lower(),
            name=name,
            password_hash=hash_password("Password123!"),
            photo_url=photo_url,
            is_verified=True,
            is_admin=is_admin,
        )
        db.session.add(user)
        db.session.commit()
        token = issue_access_token(user)
        return user.id, {"Authorization": f"Bearer {token}"}


def _create_club_and_post(
    app,
    *,
    captain_id: int,
    name: str = "ITU AI Club",
    status: str = "approved",
    members: list[tuple[int, str]] | None = None,
    body: str = "Welcome to our new semester!",
) -> tuple[int, int]:
    with app.app_context():
        club = Club(
            name=name,
            kind="club",
            category="technology",
            status=status,
            requested_by_id=captain_id,
        )
        db.session.add(club)
        db.session.flush()
        if status == "approved":
            db.session.add(Membership(user_id=captain_id, club_id=club.id, role="captain"))
            for uid, role in (members or []):
                db.session.add(Membership(user_id=uid, club_id=club.id, role=role))
        post = Post(club_id=club.id, author_id=captain_id, body=body)
        db.session.add(post)
        db.session.commit()
        return club.id, post.id


class TestPostLikes:
    def test_like_unlike_idempotency_and_permissions(self, client, app):
        cap_id, _ = _create_user(app, email="lcap@itu.edu.tr", name="Captain")
        s1_id, s1_h = _create_user(app, email="ls1@itu.edu.tr", name="Student 1")
        _, s2_h = _create_user(app, email="ls2@itu.edu.tr", name="Student 2")
        _, admin_h = _create_user(app, email="ladm@clublibrary.test", name="Admin", is_admin=True)

        _, post_id = _create_club_and_post(app, captain_id=cap_id)
        _, pending_post_id = _create_club_and_post(
            app, captain_id=cap_id, name="Hidden Club", status="pending"
        )

        # Unauthenticated -> 401
        assert client.get(f"/api/posts/{post_id}/like").status_code == 401
        assert client.post(f"/api/posts/{post_id}/like").status_code == 401
        assert client.delete(f"/api/posts/{post_id}/like").status_code == 401

        # Platform Admin cannot like or unlike (UC-17 E4)
        assert client.post(f"/api/posts/{post_id}/like", headers=admin_h).status_code == 403
        assert client.delete(f"/api/posts/{post_id}/like", headers=admin_h).status_code == 403

        # Missing or pending-club post -> 404
        assert client.post("/api/posts/999999/like", headers=s1_h).status_code == 404
        assert client.post(f"/api/posts/{pending_post_id}/like", headers=s1_h).status_code == 404
        assert client.get(f"/api/posts/{pending_post_id}/like", headers=s1_h).status_code == 404

        # Initial state
        st0 = client.get(f"/api/posts/{post_id}/like", headers=s1_h)
        assert st0.status_code == 200
        assert st0.get_json() == {"post_id": post_id, "liked": False, "like_count": 0}

        # Student 1 likes -> 201, count=1 (FR-68)
        r1 = client.post(f"/api/posts/{post_id}/like", headers=s1_h)
        assert r1.status_code == 201
        assert r1.get_json()["liked"] is True
        assert r1.get_json()["like_count"] == 1

        # Second like by Student 1 is idempotent -> 200, count stays 1 (FR-68, UC-17 E2)
        r2 = client.post(f"/api/posts/{post_id}/like", headers=s1_h)
        assert r2.status_code == 200
        assert r2.get_json()["liked"] is True
        assert r2.get_json()["like_count"] == 1
        with app.app_context():
            assert Like.query.filter_by(user_id=s1_id, post_id=post_id).count() == 1

        # Student 2 likes -> count=2
        r3 = client.post(f"/api/posts/{post_id}/like", headers=s2_h)
        assert r3.status_code == 201
        assert r3.get_json()["like_count"] == 2

        # Admin GET status sees count=2 and liked=False
        adm_st = client.get(f"/api/posts/{post_id}/like", headers=admin_h)
        assert adm_st.status_code == 200
        assert adm_st.get_json() == {"post_id": post_id, "liked": False, "like_count": 2}

        # Student 1 unlikes -> count=1 (UC-17 A1)
        u1 = client.delete(f"/api/posts/{post_id}/like", headers=s1_h)
        assert u1.status_code == 200
        assert u1.get_json()["liked"] is False
        assert u1.get_json()["like_count"] == 1

        # Unliking again is idempotent -> 200, count stays 1
        u2 = client.delete(f"/api/posts/{post_id}/like", headers=s1_h)
        assert u2.status_code == 200
        assert u2.get_json()["like_count"] == 1


class TestPostComments:
    def test_add_list_oldest_first_pagination_and_validation(self, client, app):
        cap_id, _ = _create_user(app, email="ccap@itu.edu.tr", name="Captain")
        s1_id, s1_h = _create_user(
            app,
            email="cs1@itu.edu.tr",
            name="Elif Demir",
            photo_url="https://res.cloudinary.com/test_cloud/image/upload/v1/elif.jpg",
        )
        s2_id, s2_h = _create_user(app, email="cs2@itu.edu.tr", name="Kerem Yilmaz")
        _, admin_h = _create_user(app, email="cadm@clublibrary.test", name="Admin", is_admin=True)

        _, post_id = _create_club_and_post(app, captain_id=cap_id)

        # Unauthenticated -> 401; Admin cannot create comment -> 403 (UC-17 E4)
        assert client.get(f"/api/posts/{post_id}/comments").status_code == 401
        assert client.post(f"/api/posts/{post_id}/comments", json={"body": "Hi"}).status_code == 401
        assert client.post(f"/api/posts/{post_id}/comments", json={"body": "Hi"}, headers=admin_h).status_code == 403

        # Empty / whitespace / too-long comments rejected with 400 (FR-69, UC-17 E1)
        for bad_body in ("", "   ", None, 123, "a" * 2001):
            res = client.post(f"/api/posts/{post_id}/comments", json={"body": bad_body}, headers=s1_h)
            assert res.status_code == 400

        # Create 3 comments with distinct timestamps to assert oldest-first order (FR-69)
        now = utcnow()
        with app.app_context():
            c1 = Comment(post_id=post_id, user_id=s1_id, body="First comment", created_at=now - timedelta(minutes=10))
            c2 = Comment(post_id=post_id, user_id=s2_id, body="Second comment", created_at=now - timedelta(minutes=5))
            db.session.add_all([c1, c2])
            db.session.commit()

        c3_res = client.post(
            f"/api/posts/{post_id}/comments",
            json={"body": "  Third comment  "},
            headers=s1_h,
        )
        assert c3_res.status_code == 201
        assert c3_res.get_json()["comment"]["body"] == "Third comment"
        assert c3_res.get_json()["comment_count"] == 3

        # List comments -> oldest first with author name, photo, and time (FR-69)
        list_res = client.get(f"/api/posts/{post_id}/comments", headers=s2_h)
        assert list_res.status_code == 200
        data = list_res.get_json()
        assert data["comment_count"] == 3
        comments = data["comments"]
        assert [c["body"] for c in comments] == ["First comment", "Second comment", "Third comment"]
        assert comments[0]["author"] == {
            "id": s1_id,
            "name": "Elif Demir",
            "photo_url": "https://res.cloudinary.com/test_cloud/image/upload/v1/elif.jpg",
        }
        assert "email" not in comments[0]["author"]
        assert comments[0]["can_delete"] is False  # s2 cannot delete s1's comment
        assert comments[1]["can_delete"] is True   # s2 can delete own comment

        # Pagination works cleanly
        p1 = client.get(f"/api/posts/{post_id}/comments?page=1&per_page=2", headers=admin_h).get_json()
        assert len(p1["comments"]) == 2
        assert p1["has_next"] is True
        assert p1["total_pages"] == 2
        assert all(c["can_delete"] is False for c in p1["comments"])

        p2 = client.get(f"/api/posts/{post_id}/comments?page=2&per_page=2", headers=admin_h).get_json()
        assert [c["body"] for c in p2["comments"]] == ["Third comment"]
        assert p2["has_next"] is False

    def test_comment_deletion_self_and_club_moderation_rules(self, client, app):
        cap_id, cap_h = _create_user(app, email="mcap@itu.edu.tr", name="Club Captain")
        mgr_id, mgr_h = _create_user(app, email="mmgr@itu.edu.tr", name="Club Manager")
        mem_id, mem_h = _create_user(app, email="mmem@itu.edu.tr", name="Club Member")
        other_cap_id, other_cap_h = _create_user(app, email="ocap@itu.edu.tr", name="Other Club Captain")
        _, stu_h = _create_user(app, email="mstu@itu.edu.tr", name="Student")
        _, admin_h = _create_user(app, email="madm@clublibrary.test", name="Admin", is_admin=True)

        _, post_id = _create_club_and_post(
            app,
            captain_id=cap_id,
            name="Target Club",
            members=[(mgr_id, "manager"), (mem_id, "member")],
        )
        # Another club where other_cap_id is Captain (must NOT moderate Target Club!)
        _, other_post_id = _create_club_and_post(
            app, captain_id=other_cap_id, name="Other Club"
        )

        # Student adds 3 comments
        c1 = client.post(f"/api/posts/{post_id}/comments", json={"body": "Own delete"}, headers=stu_h).get_json()["comment"]["id"]
        c2 = client.post(f"/api/posts/{post_id}/comments", json={"body": "Manager moderates"}, headers=stu_h).get_json()["comment"]["id"]
        c3 = client.post(f"/api/posts/{post_id}/comments", json={"body": "Captain moderates"}, headers=stu_h).get_json()["comment"]["id"]

        # Unauthorized deletions -> 403 (Member, Other Club Captain, Admin) (UC-17 E3, FR-39)
        assert client.delete(f"/api/posts/{post_id}/comments/{c2}", headers=mem_h).status_code == 403
        assert client.delete(f"/api/posts/{post_id}/comments/{c2}", headers=other_cap_h).status_code == 403
        assert client.delete(f"/api/posts/{post_id}/comments/{c2}", headers=admin_h).status_code == 403

        # Wrong post_id for comment -> 404
        assert client.delete(f"/api/posts/{other_post_id}/comments/{c2}", headers=other_cap_h).status_code == 404

        # Author deletes own comment (FR-69, UC-17 A2)
        del1 = client.delete(f"/api/posts/{post_id}/comments/{c1}", headers=stu_h)
        assert del1.status_code == 200
        assert del1.get_json()["comment_count"] == 2

        # Club Manager deletes student's comment (FR-70, UC-17 A3)
        del2 = client.delete(f"/api/posts/{post_id}/comments/{c2}", headers=mgr_h)
        assert del2.status_code == 200
        assert del2.get_json()["comment_count"] == 1

        # Club Captain deletes student's comment (FR-70)
        del3 = client.delete(f"/api/posts/{post_id}/comments/{c3}", headers=cap_h)
        assert del3.status_code == 200
        assert del3.get_json()["comment_count"] == 0

        # Deleting already-deleted comment -> 404
        assert client.delete(f"/api/posts/{post_id}/comments/{c3}", headers=cap_h).status_code == 404
