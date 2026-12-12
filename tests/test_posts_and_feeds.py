"""Automated API tests for Posts & Media (WBS-15.1) and Club / Personal Home Feeds (WBS-17.1)."""
from datetime import timedelta

from api.extensions import db
from api.models import Club, Comment, Follow, Like, Membership, Post, User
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


def _create_club(
    app,
    *,
    captain_id: int,
    name: str,
    category: str = "technology",
    kind: str = "club",
    status: str = "approved",
    members: list[tuple[int, str]] | None = None,
) -> int:
    with app.app_context():
        club = Club(
            name=name,
            kind=kind,
            category=category,
            status=status,
            requested_by_id=captain_id,
        )
        db.session.add(club)
        db.session.flush()
        db.session.add(Membership(user_id=captain_id, club_id=club.id, role="captain"))
        for uid, role in (members or []):
            db.session.add(Membership(user_id=uid, club_id=club.id, role=role))
        db.session.commit()
        return club.id


class TestPostsAndMedia:
    def test_create_edit_delete_post_validation_and_cloudinary_cleanup(self, client, app):
        cap_id, cap_h = _create_user(app, email="pcap@itu.edu.tr", name="Cap")
        mgr_id, mgr_h = _create_user(app, email="pmgr@itu.edu.tr", name="Mgr")
        mem_id, mem_h = _create_user(app, email="pmem@itu.edu.tr", name="Mem")
        stu_id, stu_h = _create_user(app, email="pstu@itu.edu.tr", name="Stu")
        _, adm_h = _create_user(app, email="padm@clublibrary.test", name="Adm", is_admin=True)

        club_id = _create_club(app, captain_id=cap_id, name="ITU Aero", members=[(mgr_id, "manager"), (mem_id, "member")])

        # Non-managers cannot publish (FR-39)
        for headers in (mem_h, stu_h, adm_h):
            assert client.post(f"/api/clubs/{club_id}/posts", json={"body": "Hi"}, headers=headers).status_code == 403

        # FR-64 validations: empty post, >10 files, >10 MB photo, >50 MB video, GIF rejected
        assert client.post(f"/api/clubs/{club_id}/posts", json={"body": "   ", "media": []}, headers=mgr_h).status_code == 400
        too_many = [{"media_type": "image", "url": f"https://res.cloudinary.com/t/image/upload/p{i}.jpg"} for i in range(11)]
        assert client.post(f"/api/clubs/{club_id}/posts", json={"media": too_many}, headers=mgr_h).status_code == 400
        assert client.post(
            f"/api/clubs/{club_id}/posts",
            json={"media": [{"media_type": "image", "url": "https://res.cloudinary.com/t/a.jpg", "file_size": 12 * 1024 * 1024}]},
            headers=mgr_h,
        ).status_code == 400
        assert client.post(
            f"/api/clubs/{club_id}/posts",
            json={"media": [{"media_type": "video", "url": "https://res.cloudinary.com/t/v.mp4", "file_size": 60 * 1024 * 1024}]},
            headers=mgr_h,
        ).status_code == 400
        assert client.post(
            f"/api/clubs/{club_id}/posts",
            json={"media": [{"media_type": "image", "url": "https://res.cloudinary.com/t/anim.gif"}]},
            headers=mgr_h,
        ).status_code == 400

        # FR-63: text-only, media-only, and mixed posts all succeed
        assert client.post(f"/api/clubs/{club_id}/posts", json={"body": "Text only"}, headers=mgr_h).status_code == 201
        assert client.post(
            f"/api/clubs/{club_id}/posts",
            json={"media": [{"media_type": "image", "url": "https://res.cloudinary.com/t/only.webp", "public_id": "clublibrary/posts/only"}]},
            headers=mgr_h,
        ).status_code == 201

        res = client.post(
            f"/api/clubs/{club_id}/posts",
            json={
                "body": "Launch day!",
                "media": [
                    {"media_type": "image", "url": "https://res.cloudinary.com/t/img1.jpg", "public_id": "clublibrary/posts/img1"},
                    {"media_type": "video", "url": "https://res.cloudinary.com/t/vid1.mp4", "public_id": "clublibrary/posts/vid1"},
                ],
            },
            headers=cap_h,
        )
        assert res.status_code == 201
        post_id = res.get_json()["post"]["id"]

        # Verify seamless integration with likes & comments endpoints (WBS-16.1 + FR-67)
        assert client.post(f"/api/posts/{post_id}/like", headers=stu_h).status_code == 201
        assert client.post(f"/api/posts/{post_id}/comments", json={"body": "Awesome!"}, headers=stu_h).status_code == 201

        # Non-member sees post card with club info, media, counts, liked flag (FR-67)
        get_res = client.get(f"/api/posts/{post_id}", headers=stu_h)
        assert get_res.status_code == 200
        card = get_res.get_json()["post"]
        assert card["club"]["name"] == "ITU Aero"
        assert len(card["media"]) == 2
        assert card["like_count"] == 1
        assert card["comment_count"] == 1
        assert card["liked"] is True

        # Edit post removing img1 -> img1 deleted from Cloudinary, vid1 kept (FR-66)
        patch_res = client.patch(
            f"/api/posts/{post_id}",
            json={
                "body": "Launch day updated!",
                "media": [
                    {"media_type": "video", "url": "https://res.cloudinary.com/t/vid1.mp4", "public_id": "clublibrary/posts/vid1"},
                ],
            },
            headers=mgr_h,
        )
        assert patch_res.status_code == 200
        deleted = app.extensions.get("deleted_media", [])
        assert len(deleted) == 1
        assert deleted[0] == {"public_id": "clublibrary/posts/img1", "resource_type": "image", "type": "upload"}

        # Delete post -> removes likes, comments, and remaining video from Cloudinary (FR-66)
        assert client.delete(f"/api/posts/{post_id}", headers=mem_h).status_code == 403
        assert client.delete(f"/api/posts/{post_id}", headers=cap_h).status_code == 200
        assert len(deleted) == 2
        assert deleted[1] == {"public_id": "clublibrary/posts/vid1", "resource_type": "video", "type": "upload"}
        with app.app_context():
            assert Like.query.filter_by(post_id=post_id).count() == 0
            assert Comment.query.filter_by(post_id=post_id).count() == 0


class TestFeeds:
    def test_club_and_home_feed_pagination_order_and_deduplication(self, client, app):
        cap_id, _ = _create_user(app, email="fcap@itu.edu.tr", name="Cap")
        user_id, user_h = _create_user(app, email="fuser@itu.edu.tr", name="Ece")
        _, new_user_h = _create_user(app, email="fnew@itu.edu.tr", name="Newbie")

        # Ece belongs to AND follows club_a (must not duplicate posts, FR-72), follows club_b, ignores club_c
        club_a = _create_club(app, captain_id=cap_id, name="Club A", members=[(user_id, "member")])
        club_b = _create_club(app, captain_id=cap_id, name="Club B")
        club_c = _create_club(app, captain_id=cap_id, name="Club C")

        with app.app_context():
            db.session.add_all([Follow(user_id=user_id, club_id=club_a), Follow(user_id=user_id, club_id=club_b)])
            base = utcnow() - timedelta(hours=50)
            # 45 posts across club_a (30) and club_b (15) to verify 20, 20, 5 pagination (FR-73)
            for i in range(45):
                cid = club_a if i < 30 else club_b
                db.session.add(Post(club_id=cid, author_id=cap_id, body=f"Post #{i}", created_at=base + timedelta(minutes=i)))
            # Unrelated club post must not appear in home feed
            db.session.add(Post(club_id=club_c, author_id=cap_id, body="Unrelated", created_at=base + timedelta(hours=5)))
            db.session.commit()

        # New user without clubs gets empty feed
        empty = client.get("/api/feed", headers=new_user_h).get_json()
        assert empty["posts"] == []
        assert empty["total"] == 0

        # Home feed: 3 pages of 20, 20, 5, newest first, no duplicates (FR-72, FR-73)
        p1 = client.get("/api/feed?page=1", headers=user_h).get_json()
        p2 = client.get("/api/feed?page=2", headers=user_h).get_json()
        p3 = client.get("/api/feed?page=3", headers=user_h).get_json()

        assert [len(p1["posts"]), len(p2["posts"]), len(p3["posts"])] == [20, 20, 5]
        assert p1["total"] == 45
        assert p1["total_pages"] == 3
        assert p1["has_next"] is True
        assert p3["has_next"] is False
        assert p1["posts"][0]["body"] == "Post #44"
        assert p3["posts"][-1]["body"] == "Post #0"

        all_ids = [p["id"] for page in (p1, p2, p3) for p in page["posts"]]
        assert len(all_ids) == len(set(all_ids)) == 45

        # Club feed for club_a: 30 posts newest first (FR-71)
        ca1 = client.get(f"/api/clubs/{club_a}/posts?page=1", headers=user_h).get_json()
        ca2 = client.get(f"/api/clubs/{club_a}/posts?page=2", headers=user_h).get_json()
        assert [len(ca1["posts"]), len(ca2["posts"])] == [20, 10]
        assert ca1["posts"][0]["body"] == "Post #29"


class TestPostAuthorIsNotSent:
    def test_no_post_answer_says_who_wrote_it(self, client, app):
        """Only the Captain and Managers write posts, so the author would give away a Manager
        who keeps their clubs private (T-05, FR-80). Posts are shown as the club's."""
        cap_id, _ = _create_user(app, email="acap@itu.edu.tr", name="Captain")
        mgr_id, mgr_h = _create_user(app, email="amgr@itu.edu.tr", name="Quiet Manager")
        reader_id, reader_h = _create_user(app, email="aread@itu.edu.tr", name="Reader")
        club_id = _create_club(app, captain_id=cap_id, name="Club A", members=[(mgr_id, "manager")])
        with app.app_context():
            db.session.add(Follow(user_id=reader_id, club_id=club_id))
            db.session.commit()

        created = client.post(f"/api/clubs/{club_id}/posts", json={"body": "Hello"}, headers=mgr_h)
        assert created.status_code == 201
        post_id = created.get_json()["post"]["id"]
        with app.app_context():
            # Still kept in the database
            assert db.session.get(Post, post_id).author_id == mgr_id

        answers = [created, client.patch(f"/api/posts/{post_id}", json={"body": "Hello again"}, headers=mgr_h)]
        answers += [
            client.get(path, headers=reader_h)
            for path in (f"/api/posts/{post_id}", f"/api/clubs/{club_id}/posts", "/api/feed", "/api/discover/posts")
        ]
        for res in answers:
            assert res.status_code in (200, 201), res.request.path
            text = res.get_data(as_text=True)
            assert "Hello" in text, res.request.path
            assert "author" not in text, res.request.path
