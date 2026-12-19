"""Automated API tests for Discover, Search & Filtering (WBS-18.1, FR-75..79)."""
from datetime import timedelta

from api.extensions import db
from api.models import Club, Comment, Event, Like, Membership, Post, PostMedia, User
from api.services.auth_service import hash_password, issue_access_token, utcnow
from scripts.seed import seed_database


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


class TestDiscoverClubs:
    def test_browse_turkish_search_filters_and_hides_unapproved(self, client, app):
        with app.app_context():
            seed_database()
            student = User.query.filter_by(email="ayse.sahin@itu.edu.tr").one()
            token = issue_access_token(student)
            headers = {"Authorization": f"Bearer {token}"}

        # Unauthenticated -> 401
        assert client.get("/api/discover/clubs").status_code == 401

        # FR-75 & FR-78: Only approved clubs appear (13 approved; 3 pending & 1 rejected excluded)
        res = client.get("/api/discover/clubs", headers=headers)
        assert res.status_code == 200
        body = res.get_json()
        assert body["total"] == 13
        names = [c["name"] for c in body["clubs"]]
        assert all("Quantum" not in n and "Müzik" not in n and "Rocket" not in n for n in names)
        for c in body["clubs"]:
            assert "proof_url" not in c
            assert "proof_public_id" not in c

        # FR-76: Turkish-aware case- and accent-insensitive search ('cevre' -> Çevre, 'isik' -> Işık)
        res_cevre = client.get("/api/discover/clubs?q=cevre", headers=headers)
        assert [c["name"] for c in res_cevre.get_json()["clubs"]] == ["İTÜ Çevre ve Sürdürülebilirlik Kulübü"]

        res_isik = client.get("/api/discover/clubs?q=isik", headers=headers)
        assert [c["name"] for c in res_isik.get_json()["clubs"]] == ["İTÜ Işık Fotoğrafçılık Kulübü"]

        # FR-76: Pending/rejected clubs never appear even when explicitly searched
        assert client.get("/api/discover/clubs?q=quantum", headers=headers).get_json()["clubs"] == []
        assert client.get("/api/discover/clubs?q=rocket", headers=headers).get_json()["clubs"] == []

        # FR-77: Filter by category, by kind, and combined search + filter
        res_eng = client.get("/api/discover/clubs?category=engineering", headers=headers)
        assert {c["name"] for c in res_eng.get_json()["clubs"]} == {"ITU Robotics Team", "ITU Solar Car Team"}

        res_team = client.get("/api/discover/clubs?kind=project_team", headers=headers)
        assert {c["name"] for c in res_team.get_json()["clubs"]} == {
            "ITU Robotics Team",
            "ITU Solar Car Team",
            "ITU Albatros UAV Team",
        }

        res_combo_match = client.get("/api/discover/clubs?q=robot&category=engineering", headers=headers)
        assert len(res_combo_match.get_json()["clubs"]) == 1

        res_combo_miss = client.get("/api/discover/clubs?q=robot&category=sports", headers=headers)
        assert res_combo_miss.get_json()["clubs"] == []

        # Invalid filter / pagination -> 400
        assert client.get("/api/discover/clubs?category=bad", headers=headers).status_code == 400
        assert client.get("/api/discover/clubs?kind=bad", headers=headers).status_code == 400
        assert client.get("/api/discover/clubs?page=0", headers=headers).status_code == 400
        assert client.get("/api/discover/clubs?per_page=101", headers=headers).status_code == 400

    def test_clubs_pagination_20_per_page(self, client, app):
        cap_id, headers = _create_user(app, email="pclub@itu.edu.tr", name="Paginate User")
        with app.app_context():
            for i in range(25):
                db.session.add(
                    Club(
                        name=f"ITU Club {i:02d}",
                        kind="club",
                        category="technology",
                        status="approved",
                        requested_by_id=cap_id,
                    )
                )
            db.session.commit()

        # FR-79: Default 20 items per page
        p1 = client.get("/api/discover/clubs?page=1", headers=headers).get_json()
        assert len(p1["clubs"]) == 20
        assert p1["total"] == 25
        assert p1["total_pages"] == 2
        assert p1["has_next"] is True

        p2 = client.get("/api/discover/clubs?page=2", headers=headers).get_json()
        assert len(p2["clubs"]) == 5
        assert p2["has_next"] is False


class TestDiscoverEvents:
    def test_upcoming_public_soonest_first_search_and_filter(self, client, app):
        with app.app_context():
            seed_database()
            student = User.query.filter_by(email="elif.demir@itu.edu.tr").one()
            token = issue_access_token(student)
            headers = {"Authorization": f"Bearer {token}"}

        assert client.get("/api/discover/events").status_code == 401

        # FR-75 & FR-78: Only upcoming public events of approved clubs, soonest first
        res = client.get("/api/discover/events", headers=headers)
        assert res.status_code == 200
        events = res.get_json()["events"]
        # Seed has 48 events total: 38 upcoming public, 7 upcoming members-only, 3 past public.
        # A page holds 20, so the public ones fill two pages.
        assert len(events) == 20
        assert res.get_json()["total"] == 38
        events += client.get("/api/discover/events?page=2", headers=headers).get_json()["events"]
        assert len(events) == 38
        assert all(ev["visibility"] == "public" for ev in events)
        # Soonest first
        starts = [ev["starts_at"] for ev in events]
        assert starts == sorted(starts)
        # Member-only & past event titles never appear
        titles = [ev["title"] for ev in events]
        assert "Dönem Sonu Proje Sprint Toplantısı" not in titles
        assert "Rover Chassis Assembly Session" not in titles
        assert "Güz Dönemi Açılış Toplantısı" not in titles

        # FR-76: Search by title (Turkish & case insensitive)
        res_search = client.get("/api/discover/events?q=golet", headers=headers)
        assert len(res_search.get_json()["events"]) == 1
        assert "Gölet" in res_search.get_json()["events"][0]["title"]

        # FR-77: Filter by event_type (and combined with search)
        res_ws = client.get("/api/discover/events?event_type=workshop", headers=headers)
        ws_events = res_ws.get_json()["events"]
        assert len(ws_events) == 7
        assert all(ev["event_type"] == "workshop" for ev in ws_events)

        res_combo = client.get("/api/discover/events?q=ros&event_type=workshop", headers=headers)
        assert len(res_combo.get_json()["events"]) == 1
        assert res_combo.get_json()["events"][0]["title"] == "ROS 2 & SLAM Hands-On Workshop"

        res_miss = client.get("/api/discover/events?q=ros&event_type=social", headers=headers)
        assert res_miss.get_json()["events"] == []

        # Invalid event_type -> 400
        assert client.get("/api/discover/events?event_type=concert", headers=headers).status_code == 400

    def test_events_pagination_and_pending_club_exclusion(self, client, app):
        cap_id, headers = _create_user(app, email="pev@itu.edu.tr", name="Event Paginator")
        now = utcnow()
        with app.app_context():
            approved = Club(name="Approved Ev Club", kind="club", category="technology", status="approved", requested_by_id=cap_id)
            pending = Club(name="Pending Ev Club", kind="club", category="technology", status="pending", requested_by_id=cap_id)
            db.session.add_all([approved, pending])
            db.session.flush()

            # Event on pending club must NEVER show up
            db.session.add(
                Event(
                    club_id=pending.id,
                    created_by_id=cap_id,
                    title="Hidden Pending Event",
                    event_type="social",
                    starts_at=now + timedelta(days=1),
                    location="Room 0",
                    visibility="public",
                )
            )
            for i in range(23):
                db.session.add(
                    Event(
                        club_id=approved.id,
                        created_by_id=cap_id,
                        title=f"Public Event {i:02d}",
                        event_type="lecture",
                        starts_at=now + timedelta(days=1, hours=i + 1),
                        location="MED",
                        visibility="public",
                    )
                )
            db.session.commit()

        p1 = client.get("/api/discover/events?page=1", headers=headers).get_json()
        assert len(p1["events"]) == 20
        assert p1["total"] == 23
        assert p1["has_next"] is True
        assert all(ev["title"] != "Hidden Pending Event" for ev in p1["events"])

        p2 = client.get("/api/discover/events?page=2", headers=headers).get_json()
        assert len(p2["events"]) == 3
        assert p2["has_next"] is False


class TestDiscoverPopularPosts:
    def test_popular_posts_ranked_by_likes_with_newest_tiebreaker(self, client, app):
        with app.app_context():
            seed_database()
            student = User.query.filter_by(email="elif.demir@itu.edu.tr").one()
            admin = User.query.filter_by(email="admin@itu.edu.tr").one()
            stu_h = {"Authorization": f"Bearer {issue_access_token(student)}"}
            adm_h = {"Authorization": f"Bearer {issue_access_token(admin)}"}

        assert client.get("/api/discover/posts").status_code == 401

        # FR-75 & FR-67: Ranked by likes descending with club, media, like_count, comment_count
        res = client.get("/api/discover/posts?per_page=100", headers=stu_h)
        assert res.status_code == 200
        posts = res.get_json()["posts"]
        assert len(posts) == 58
        like_counts = [p["like_count"] for p in posts]
        assert like_counts == sorted(like_counts, reverse=True)
        assert like_counts[0] == 9
        assert like_counts[-1] == 0

        top_post = posts[0]
        assert top_post["club"]["name"] == "ITU Robotics Team"
        assert len(top_post["media"]) == 2
        assert top_post["media"][0]["position"] == 0
        assert top_post["comment_count"] == 2
        assert top_post["liked"] is True  # elif liked post_robotics_rover

        # Admin sees same popular posts with liked=False
        adm_posts = client.get("/api/discover/posts?per_page=100", headers=adm_h).get_json()["posts"]
        assert len(adm_posts) == 58
        assert all(p["liked"] is False for p in adm_posts)

        # Category filter on popular posts
        tech_posts = client.get("/api/discover/posts?category=technology", headers=stu_h).get_json()["posts"]
        assert len(tech_posts) == 9
        assert all(p["club"]["category"] == "technology" for p in tech_posts)

        # Invalid category -> 400
        assert client.get("/api/discover/posts?category=invalid", headers=stu_h).status_code == 400

    def test_popular_posts_exclude_pending_clubs_and_tiebreak_by_newest(self, client, app):
        cap_id, headers = _create_user(app, email="ppost@itu.edu.tr", name="Post User")
        now = utcnow()
        with app.app_context():
            approved = Club(name="Open Club", kind="club", category="arts", status="approved", requested_by_id=cap_id)
            pending = Club(name="Secret Club", kind="club", category="arts", status="pending", requested_by_id=cap_id)
            db.session.add_all([approved, pending])
            db.session.flush()
            db.session.add(Membership(user_id=cap_id, club_id=approved.id, role="captain"))

            older_post = Post(club_id=approved.id, author_id=cap_id, body="Older tied post", created_at=now - timedelta(hours=5))
            newer_post = Post(club_id=approved.id, author_id=cap_id, body="Newer tied post", created_at=now - timedelta(hours=1))
            hidden_post = Post(club_id=pending.id, author_id=cap_id, body="Pending club post", created_at=now)
            db.session.add_all([older_post, newer_post, hidden_post])
            db.session.flush()
            db.session.add(PostMedia(post_id=newer_post.id, media_type="image", url="https://example.com/a.jpg", position=0))
            db.session.add(Like(user_id=cap_id, post_id=older_post.id))
            db.session.add(Like(user_id=cap_id, post_id=newer_post.id))
            db.session.add(Comment(post_id=newer_post.id, user_id=cap_id, body="Nice!"))
            db.session.commit()

        posts = client.get("/api/discover/posts", headers=headers).get_json()["posts"]
        assert [p["body"] for p in posts] == ["Newer tied post", "Older tied post"]
        assert posts[0]["comment_count"] == 1
        assert len(posts[0]["media"]) == 1
