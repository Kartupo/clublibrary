"""Full end-to-end HTTP integration workflow spanning T-03 through T-18 and FR-80 (WBS-19.2)."""
from datetime import timedelta
import re

from api.extensions import db
from api.models import User
from api.services.auth_service import hash_password, issue_access_token, utcnow


def _register_verify_login(client, outbox, *, email: str, name: str, password: str = "CampusPass123!") -> tuple[int, dict]:
    reg = client.post("/api/auth/register", json={"email": email, "password": password, "name": name})
    assert reg.status_code == 201, reg.get_json()
    match = re.search(r"token=([^\s]+)", outbox[-1]["body"])
    assert match, "Verification token missing from e-mail body"
    verify = client.post("/api/auth/verify-email", json={"token": match.group(1)})
    assert verify.status_code == 200, verify.get_json()

    login = client.post("/api/auth/login", json={"email": email, "password": password})
    assert login.status_code == 200, login.get_json()
    body = login.get_json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def _create_admin(app) -> dict:
    with app.app_context():
        admin = User(
            email="admin.e2e@itu.edu.tr",
            name="Platform Admin",
            password_hash=hash_password("AdminPass123!"),
            is_verified=True,
            is_admin=True,
        )
        db.session.add(admin)
        db.session.commit()
        return {"Authorization": f"Bearer {issue_access_token(admin)}"}


class TestEndToEndCampusLifecycle:
    def test_full_campus_journey_from_signup_to_handover(self, app, client, outbox):
        """Exercise T-03..T-18 & FR-80 purely through HTTP endpoints with zero shortcut DB writes."""
        admin_h = _create_admin(app)

        # 1. T-03 & T-04: Three students sign up, verify e-mail, and log in
        alice_id, alice_h = _register_verify_login(client, outbox, email="alice.e2e@itu.edu.tr", name="Alice Kaya")
        bob_id, bob_h = _register_verify_login(client, outbox, email="bob.e2e@itu.edu.tr", name="Bob Demir")
        _, carol_h = _register_verify_login(client, outbox, email="carol.e2e@itu.edu.tr", name="Carol Celik")

        # 2. T-05 & FR-80: Alice updates her profile and sets club visibility
        prof = client.patch(
            "/api/users/me",
            json={
                "department": "Computer Engineering",
                "study_year": 3,
                "interests": "AI, Security",
                "club_visibility": "clubs_only",
            },
            headers=alice_h,
        )
        assert prof.status_code == 200
        assert prof.get_json()["user"]["club_visibility"] == "clubs_only"

        # 3. T-06: Alice signs a club_proof upload and submits a club request
        sign_res = client.post("/api/uploads/sign", json={"purpose": "club_proof"}, headers=alice_h)
        assert sign_res.status_code == 200
        assert sign_res.get_json()["upload_type"] == "authenticated"

        req_res = client.post(
            "/api/club-requests",
            json={
                "name": "İTÜ Çevre İnovasyon Takımı",
                "kind": "project_team",
                "category": "science",
                "description": "Campus sustainability engineering project team.",
                "proof_url": "https://res.cloudinary.com/test_cloud/image/authenticated/v1/clublibrary/proofs/cevre.pdf",
                "proof_public_id": "clublibrary/proofs/cevre",
                "proof_size_bytes": 512_000,
            },
            headers=alice_h,
        )
        assert req_res.status_code == 201
        club_id = req_res.get_json()["club_request"]["id"]

        # Pending club is NOT in Discover yet (FR-25, FR-78)
        assert client.get("/api/discover/clubs?q=cevre", headers=bob_h).get_json()["clubs"] == []

        # 4. T-07: Admin inspects pending queue + proof link and approves atomically
        queue = client.get("/api/admin/club-requests", headers=admin_h).get_json()["requests"]
        assert any(r["id"] == club_id and r["proof_signed_url"] for r in queue)

        approve = client.post(f"/api/admin/club-requests/{club_id}/approve", headers=admin_h)
        assert approve.status_code == 200
        assert approve.get_json()["captain_membership"]["user_id"] == alice_id
        assert approve.get_json()["captain_membership"]["role"] == "captain"

        # 5. T-18, T-11, T-10: Bob discovers the club via Turkish search, follows it, and requests to join
        found = client.get("/api/discover/clubs?q=cevre&category=science", headers=bob_h).get_json()["clubs"]
        assert [c["id"] for c in found] == [club_id]

        assert client.post(f"/api/clubs/{club_id}/follow", headers=bob_h).status_code == 201
        join_res = client.post(f"/api/clubs/{club_id}/membership-requests", headers=bob_h)
        assert join_res.status_code == 201
        join_req_id = join_res.get_json()["membership_request"]["id"]

        # 6. T-09, T-10, T-08: Captain Alice edits club profile, approves Bob, and promotes Bob to Manager
        assert client.patch(
            f"/api/clubs/{club_id}",
            json={"contact_info": "cevre-team@itu.edu.tr"},
            headers=alice_h,
        ).status_code == 200
        assert client.post(
            f"/api/clubs/{club_id}/membership-requests/{join_req_id}/approve",
            headers=alice_h,
        ).status_code == 200
        assert client.patch(
            f"/api/clubs/{club_id}/members/{bob_id}/role",
            json={"role": "manager"},
            headers=alice_h,
        ).status_code == 200

        # 7. T-12 & T-15: Manager Bob creates a public event, a member-only event, and a post with media
        now = utcnow()
        pub_ev = client.post(
            f"/api/clubs/{club_id}/events",
            json={
                "title": "Sürdürülebilir Kampüs Semineri",
                "description": "Open seminar for all ITU students",
                "event_type": "lecture",
                "starts_at": (now + timedelta(days=3)).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "ends_at": (now + timedelta(days=3, hours=2)).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "location": "MED A-101",
                "visibility": "public",
            },
            headers=bob_h,
        )
        assert pub_ev.status_code == 201
        pub_event_id = pub_ev.get_json()["event"]["id"]

        priv_ev = client.post(
            f"/api/clubs/{club_id}/events",
            json={
                "title": "Internal Lab Planning",
                "description": "Members only",
                "event_type": "meeting",
                "starts_at": (now + timedelta(days=4)).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "location": "Lab 202",
                "visibility": "members",
            },
            headers=bob_h,
        )
        assert priv_ev.status_code == 201
        priv_event_id = priv_ev.get_json()["event"]["id"]

        post_res = client.post(
            f"/api/clubs/{club_id}/posts",
            json={
                "body": "Join our campus sustainability seminar this week!",
                "media": [
                    {
                        "media_type": "image",
                        "url": "https://res.cloudinary.com/test_cloud/image/upload/v1/clublibrary/posts/poster.jpg",
                        "public_id": "clublibrary/posts/poster",
                        "position": 0,
                    }
                ],
            },
            headers=bob_h,
        )
        assert post_res.status_code == 201
        post_id = post_res.get_json()["post"]["id"]
        assert "author" not in post_res.get_data(as_text=True)

        # 8. T-11, T-13, T-14, T-16, T-17, T-18: Non-member Carol follows, RSVPs, views calendar/feed/Discover, likes & comments
        assert client.post(f"/api/clubs/{club_id}/follow", headers=carol_h).status_code == 201

        # Club page gives Carol full public event + teaser-only private event
        club_page = client.get(f"/api/clubs/{club_id}", headers=carol_h).get_json()["club"]
        by_ev_id = {ev["id"]: ev for ev in club_page["upcoming_events"]}
        assert by_ev_id[pub_event_id]["is_teaser"] is False
        assert by_ev_id[priv_event_id]["is_teaser"] is True
        assert "location" not in by_ev_id[priv_event_id]

        # Carol cannot RSVP to member-only event (403), CAN RSVP 'going' to public event
        assert client.put(f"/api/events/{priv_event_id}/rsvp", json={"response": "going"}, headers=carol_h).status_code == 403
        assert client.put(f"/api/events/{pub_event_id}/rsvp", json={"response": "going"}, headers=carol_h).status_code == 200

        # Carol's personal calendar shows ONLY the public event, highlighted as going
        cal = client.get("/api/calendar", headers=carol_h).get_json()["events"]
        assert [ev["id"] for ev in cal] == [pub_event_id]
        assert cal[0]["highlighted"] is True

        # Carol sees the post in her Home Feed & likes + comments on it
        feed = client.get("/api/feed", headers=carol_h).get_json()["posts"]
        assert [p["id"] for p in feed] == [post_id]
        assert client.post(f"/api/posts/{post_id}/like", headers=carol_h).status_code == 201
        comment_res = client.post(f"/api/posts/{post_id}/comments", json={"body": "Excited to attend!"}, headers=carol_h)
        assert comment_res.status_code == 201
        comment_id = comment_res.get_json()["comment"]["id"]

        # Discover posts ranks the liked post at #1
        pop = client.get("/api/discover/posts", headers=carol_h).get_json()["posts"]
        assert pop[0]["id"] == post_id and pop[0]["like_count"] == 1

        # 9. T-16 & T-08 & T-10: Manager Bob moderates Carol's comment; Captain Alice hands over Captaincy and leaves
        assert client.delete(f"/api/posts/{post_id}/comments/{comment_id}", headers=bob_h).status_code == 200
        assert client.post(f"/api/clubs/{club_id}/leave", headers=alice_h).status_code == 400  # Captain must hand over first
        assert client.post(f"/api/clubs/{club_id}/captain-handover", json={"new_captain_id": bob_id}, headers=alice_h).status_code == 200
        assert client.post(f"/api/clubs/{club_id}/leave", headers=alice_h).status_code == 200
        assert client.get(f"/api/clubs/{club_id}/my-role", headers=bob_h).get_json()["role"] == "captain"
        assert client.get(f"/api/clubs/{club_id}/my-role", headers=alice_h).get_json()["role"] == "student"
