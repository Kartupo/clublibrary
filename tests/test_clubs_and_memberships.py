"""Automated API tests for Club Profile (WBS-9.1) and Membership Management (WBS-10.1)."""
from datetime import timedelta

from api.extensions import db
from api.models import Club, Event, Follow, Membership, RSVP, User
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


def _create_club(app, *, captain_id: int, name: str = "ITU AI Club", status: str = "approved", members: list[tuple[int, str]] | None = None) -> int:
    with app.app_context():
        club = Club(
            name=name,
            kind="club",
            category="technology",
            description="Artificial intelligence research and talks.",
            contact_info="ai@itu.edu.tr",
            proof_url="https://res.cloudinary.com/test_cloud/authenticated/proof.pdf",
            proof_public_id="clublibrary/proofs/secret_proof",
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


class TestClubProfile:
    def test_club_profile_shows_full_events_to_members_and_teasers_to_non_members(self, client, app):
        captain_id, captain_h = _create_user(app, email="cap@itu.edu.tr", name="Captain")
        member_id, member_h = _create_user(app, email="mem@itu.edu.tr", name="Member")
        _, student_h = _create_user(app, email="stu@itu.edu.tr", name="Student")
        _, admin_h = _create_user(app, email="adm@clublibrary.test", name="Admin", is_admin=True)

        club_id = _create_club(app, captain_id=captain_id, members=[(member_id, "member")])
        pending_club_id = _create_club(app, captain_id=captain_id, name="Pending Club", status="pending")

        with app.app_context():
            # Upcoming public event, upcoming member-only event, and a past event
            db.session.add_all(
                [
                    Event(
                        club_id=club_id,
                        created_by_id=captain_id,
                        title="Public Tech Talk",
                        description="Open to all ITU students",
                        event_type="lecture",
                        starts_at=utcnow() + timedelta(days=2),
                        ends_at=utcnow() + timedelta(days=2, hours=2),
                        location="MED A-101",
                        visibility="public",
                    ),
                    Event(
                        club_id=club_id,
                        created_by_id=captain_id,
                        title="Secret Lab Meeting",
                        description="Internal project planning",
                        event_type="meeting",
                        starts_at=utcnow() + timedelta(days=3),
                        ends_at=utcnow() + timedelta(days=3, hours=1),
                        location="EEB Lab 305",
                        visibility="members",
                    ),
                    Event(
                        club_id=club_id,
                        created_by_id=captain_id,
                        title="Past Workshop",
                        description="Already happened",
                        event_type="workshop",
                        starts_at=utcnow() - timedelta(days=1),
                        location="SDKM",
                        visibility="public",
                    ),
                ]
            )
            db.session.commit()

        # Pending club is hidden (404)
        assert client.get(f"/api/clubs/{pending_club_id}", headers=captain_h).status_code == 404

        # Non-member student sees public event in full, member-only event ONLY as teaser (FR-41, FR-55)
        res_stu = client.get(f"/api/clubs/{club_id}", headers=student_h)
        assert res_stu.status_code == 200
        club_stu = res_stu.get_json()["club"]
        assert club_stu["my_role"] == "student"
        assert club_stu["member_count"] == 2
        assert "proof_url" not in club_stu
        assert "proof_public_id" not in club_stu

        events_stu = club_stu["upcoming_events"]
        assert len(events_stu) == 2  # past event excluded
        assert events_stu[0]["title"] == "Public Tech Talk"
        assert events_stu[0]["is_teaser"] is False
        assert events_stu[0]["location"] == "MED A-101"

        teaser = events_stu[1]
        assert teaser["title"] == "Secret Lab Meeting"
        assert teaser["event_type"] == "meeting"
        assert teaser["is_teaser"] is True
        assert "location" not in teaser
        assert "description" not in teaser
        assert "ends_at" not in teaser

        # Past events come separately, newest first
        past_stu = club_stu["past_events"]
        assert [e["title"] for e in past_stu] == ["Past Workshop"]
        assert past_stu[0]["is_teaser"] is False

        # Admin also sees member-only event ONLY as teaser (FR-39)
        res_adm = client.get(f"/api/clubs/{club_id}", headers=admin_h)
        assert res_adm.status_code == 200
        assert res_adm.get_json()["club"]["upcoming_events"][1]["is_teaser"] is True
        assert "location" not in res_adm.get_json()["club"]["upcoming_events"][1]

        # Member sees member-only event in full (FR-41, FR-54)
        res_mem = client.get(f"/api/clubs/{club_id}", headers=member_h)
        assert res_mem.status_code == 200
        full_member_event = res_mem.get_json()["club"]["upcoming_events"][1]
        assert full_member_event["is_teaser"] is False
        assert full_member_event["location"] == "EEB Lab 305"
        assert full_member_event["description"] == "Internal project planning"

    def test_edit_club_profile_permissions_and_logo_cleanup(self, client, app):
        captain_id, captain_h = _create_user(app, email="ecap@itu.edu.tr", name="Cap")
        manager_id, manager_h = _create_user(app, email="emgr@itu.edu.tr", name="Mgr")
        member_id, member_h = _create_user(app, email="emem@itu.edu.tr", name="Mem")
        _, student_h = _create_user(app, email="estu@itu.edu.tr", name="Stu")
        _, admin_h = _create_user(app, email="eadm@clublibrary.test", name="Adm", is_admin=True)

        club_id = _create_club(app, captain_id=captain_id, members=[(manager_id, "manager"), (member_id, "member")])

        # Member, Student, Admin rejected with 403 (FR-39, FR-42)
        for headers in (member_h, student_h, admin_h):
            assert client.patch(f"/api/clubs/{club_id}", json={"description": "Nope"}, headers=headers).status_code == 403

        # Manager updates description, contact info, and logo (FR-42)
        res1 = client.patch(
            f"/api/clubs/{club_id}",
            json={
                "description": "Updated club bio",
                "contact_info": "contact@itu.edu.tr",
                "logo_url": "https://res.cloudinary.com/test_cloud/image/upload/v1/clublibrary/logos/l1.png",
                "logo_public_id": "clublibrary/logos/l1",
            },
            headers=manager_h,
        )
        assert res1.status_code == 200
        assert res1.get_json()["club"]["description"] == "Updated club bio"

        # Captain replaces logo -> old logo_public_id deleted from Cloudinary (FR-42)
        res2 = client.patch(
            f"/api/clubs/{club_id}",
            json={
                "logo_url": "https://res.cloudinary.com/test_cloud/image/upload/v2/clublibrary/logos/l2.png",
                "logo_public_id": "clublibrary/logos/l2",
            },
            headers=captain_h,
        )
        assert res2.status_code == 200
        deleted = app.extensions.get("deleted_media", [])
        assert len(deleted) == 1
        assert deleted[0]["public_id"] == "clublibrary/logos/l1"


class TestMembershipManagement:
    def test_join_request_approve_reject_and_duplicate_guards(self, client, app):
        captain_id, captain_h = _create_user(app, email="mcap@itu.edu.tr", name="Cap")
        manager_id, manager_h = _create_user(app, email="mmgr@itu.edu.tr", name="Mgr")
        s1_id, s1_h = _create_user(app, email="s1@itu.edu.tr", name="Student 1")
        s2_id, s2_h = _create_user(app, email="s2@itu.edu.tr", name="Student 2")
        _, admin_h = _create_user(app, email="madm@clublibrary.test", name="Admin", is_admin=True)

        club_id = _create_club(app, captain_id=captain_id, members=[(manager_id, "manager")])

        # Admin cannot send a membership request (FR-39)
        assert client.post(f"/api/clubs/{club_id}/membership-requests", headers=admin_h).status_code == 403
        # Existing member cannot send a membership request (FR-44)
        assert client.post(f"/api/clubs/{club_id}/membership-requests", headers=manager_h).status_code == 409

        # Student 1 sends join request (FR-43)
        req1_res = client.post(f"/api/clubs/{club_id}/membership-requests", headers=s1_h)
        assert req1_res.status_code == 201
        req1_id = req1_res.get_json()["membership_request"]["id"]

        # Duplicate pending request rejected with 409 (FR-44)
        assert client.post(f"/api/clubs/{club_id}/membership-requests", headers=s1_h).status_code == 409

        # Student 2 sends join request
        req2_id = client.post(f"/api/clubs/{club_id}/membership-requests", headers=s2_h).get_json()["membership_request"]["id"]

        # Non-manager cannot view requests
        assert client.get(f"/api/clubs/{club_id}/membership-requests", headers=s1_h).status_code == 403

        # Manager sees both pending requests (FR-45)
        list_res = client.get(f"/api/clubs/{club_id}/membership-requests", headers=manager_h)
        assert list_res.status_code == 200
        assert len(list_res.get_json()["requests"]) == 2

        # Manager approves Student 1 -> becomes Member (FR-45)
        app_res = client.post(f"/api/clubs/{club_id}/membership-requests/{req1_id}/approve", headers=manager_h)
        assert app_res.status_code == 200
        assert app_res.get_json()["membership"]["role"] == "member"

        # Already decided request cannot be approved again
        assert client.post(f"/api/clubs/{club_id}/membership-requests/{req1_id}/approve", headers=captain_h).status_code == 400

        # Captain rejects Student 2 -> Student 2 can re-apply afterwards (unique pending_flag cleared)
        rej_res = client.post(f"/api/clubs/{club_id}/membership-requests/{req2_id}/reject", headers=captain_h)
        assert rej_res.status_code == 200
        assert rej_res.get_json()["membership_request"]["status"] == "rejected"

        reapply_res = client.post(f"/api/clubs/{club_id}/membership-requests", headers=s2_h)
        assert reapply_res.status_code == 201

        # Member list now contains Captain, Manager, Student 1 (FR-41)
        members_res = client.get(f"/api/clubs/{club_id}/members", headers=s1_h)
        assert members_res.status_code == 200
        member_ids = [m["user_id"] for m in members_res.get_json()["members"]]
        assert member_ids == [captain_id, manager_id, s1_id]

    def test_leave_and_remove_rules_and_rsvp_cleanup(self, client, app):
        captain_id, captain_h = _create_user(app, email="lcap@itu.edu.tr", name="Cap")
        mgr1_id, mgr1_h = _create_user(app, email="lmgr1@itu.edu.tr", name="Mgr 1")
        mgr2_id, mgr2_h = _create_user(app, email="lmgr2@itu.edu.tr", name="Mgr 2")
        mem1_id, mem1_h = _create_user(app, email="lmem1@itu.edu.tr", name="Mem 1")
        mem2_id, _ = _create_user(app, email="lmem2@itu.edu.tr", name="Mem 2")

        club_id = _create_club(
            app,
            captain_id=captain_id,
            members=[(mgr1_id, "manager"), (mgr2_id, "manager"), (mem1_id, "member"), (mem2_id, "member")],
        )

        # Create 3 events: upcoming member-only, upcoming public, past member-only
        with app.app_context():
            ev_up_mem = Event(
                club_id=club_id, created_by_id=captain_id, title="Upcoming Private",
                event_type="meeting", starts_at=utcnow() + timedelta(days=2),
                location="Room 1", visibility="members",
            )
            ev_up_pub = Event(
                club_id=club_id, created_by_id=captain_id, title="Upcoming Public",
                event_type="social", starts_at=utcnow() + timedelta(days=2),
                location="Room 2", visibility="public",
            )
            ev_past_mem = Event(
                club_id=club_id, created_by_id=captain_id, title="Past Private",
                event_type="meeting", starts_at=utcnow() - timedelta(days=2),
                location="Room 3", visibility="members",
            )
            db.session.add_all([ev_up_mem, ev_up_pub, ev_past_mem])
            db.session.flush()

            for uid in (mem1_id, mem2_id):
                db.session.add_all(
                    [
                        RSVP(user_id=uid, event_id=ev_up_mem.id, response="going"),
                        RSVP(user_id=uid, event_id=ev_up_pub.id, response="going"),
                        RSVP(user_id=uid, event_id=ev_past_mem.id, response="going"),
                    ]
                )
            db.session.commit()
            up_mem_id, up_pub_id, past_mem_id = ev_up_mem.id, ev_up_pub.id, ev_past_mem.id

        # Captain cannot leave until handing over Captaincy (FR-46)
        assert client.post(f"/api/clubs/{club_id}/leave", headers=captain_h).status_code == 400

        # Member 1 leaves -> upcoming member-only RSVP deleted, public & past RSVPs kept (FR-46)
        assert client.post(f"/api/clubs/{club_id}/leave", headers=mem1_h).status_code == 200
        with app.app_context():
            assert db.session.get(RSVP, (mem1_id, up_mem_id)) is None
            assert db.session.get(RSVP, (mem1_id, up_pub_id)) is not None
            assert db.session.get(RSVP, (mem1_id, past_mem_id)) is not None

        # Manager cannot remove another Manager or the Captain (FR-47)
        assert client.delete(f"/api/clubs/{club_id}/members/{mgr2_id}", headers=mgr1_h).status_code == 403
        assert client.delete(f"/api/clubs/{club_id}/members/{captain_id}", headers=mgr1_h).status_code == 403
        # Captain also cannot remove Captain
        assert client.delete(f"/api/clubs/{club_id}/members/{captain_id}", headers=captain_h).status_code == 403

        # Manager removes Member 2 -> Member 2's upcoming member-only RSVP deleted, others kept (FR-47)
        assert client.delete(f"/api/clubs/{club_id}/members/{mem2_id}", headers=mgr1_h).status_code == 200
        with app.app_context():
            assert db.session.get(RSVP, (mem2_id, up_mem_id)) is None
            assert db.session.get(RSVP, (mem2_id, up_pub_id)) is not None
            assert db.session.get(RSVP, (mem2_id, past_mem_id)) is not None

        # Captain CAN remove Manager 2 (FR-47)
        assert client.delete(f"/api/clubs/{club_id}/members/{mgr2_id}", headers=captain_h).status_code == 200

    def test_my_clubs_endpoint_groups_memberships_follows_and_pending(self, client, app):
        cap_id, _ = _create_user(app, email="mycap@itu.edu.tr", name="Cap")
        stu_id, stu_h = _create_user(app, email="mystu@itu.edu.tr", name="Student")

        joined_club = _create_club(app, captain_id=cap_id, name="Joined Club", members=[(stu_id, "member")])
        followed_club = _create_club(app, captain_id=cap_id, name="Followed Club")
        pending_club = _create_club(app, captain_id=cap_id, name="Pending Join Club")

        with app.app_context():
            db.session.add(Follow(user_id=stu_id, club_id=followed_club))
            db.session.commit()

        assert client.post(f"/api/clubs/{pending_club}/membership-requests", headers=stu_h).status_code == 201

        res = client.get("/api/users/me/clubs", headers=stu_h)
        assert res.status_code == 200
        data = res.get_json()
        assert [m["club"]["id"] for m in data["memberships"]] == [joined_club]
        assert data["memberships"][0]["role"] == "member"
        assert [f["club"]["id"] for f in data["following"]] == [followed_club]
        assert [p["club"]["id"] for p in data["pending_requests"]] == [pending_club]


class TestHiddenMembersInClubLists:
    """Member lists follow each member's club_visibility (T-05, FR-41, FR-80)."""

    def _setup(self, app):
        people = {}
        for key in ("captain", "manager", "quiet_manager", "member", "hidden", "student"):
            people[key] = _create_user(app, email=f"{key.replace('_', '.')}@itu.edu.tr", name=key)
        people["admin"] = _create_user(app, email="admin@clublibrary.test", name="admin", is_admin=True)
        club_id = _create_club(
            app,
            captain_id=people["captain"][0],
            members=[
                (people["manager"][0], "manager"),
                (people["quiet_manager"][0], "manager"),
                (people["member"][0], "member"),
                (people["hidden"][0], "member"),
            ],
        )
        with app.app_context():
            joined = utcnow() - timedelta(days=30)
            # quiet_manager joined after the ordinary member, hidden last
            for days, key in enumerate(("captain", "manager", "member", "quiet_manager", "hidden")):
                Membership.query.filter_by(user_id=people[key][0], club_id=club_id).one().joined_at = joined + timedelta(days=days)
            db.session.get(User, people["quiet_manager"][0]).club_visibility = "clubs_only"
            db.session.get(User, people["hidden"][0]).club_visibility = "hidden"
            db.session.commit()
        return people, club_id

    @staticmethod
    def _lists(client, club_id, headers):
        """The same list from both endpoints that send it."""
        page = client.get(f"/api/clubs/{club_id}", headers=headers)
        listing = client.get(f"/api/clubs/{club_id}/members", headers=headers)
        assert page.status_code == listing.status_code == 200
        club, data = page.get_json()["club"], listing.get_json()
        for key in ("members", "member_count", "hidden_member_count"):
            assert club[key] == data[key], key
        return data, page.get_data(as_text=True) + listing.get_data(as_text=True)

    def test_students_and_ordinary_members_get_no_hidden_member_and_no_hidden_role(self, client, app):
        people, club_id = self._setup(app)
        for viewer in ("student", "member"):
            data, text = self._lists(client, club_id, people[viewer][1])
            # quiet_manager stands among the ordinary members by joining date, without a role
            assert [(m["name"], m.get("role")) for m in data["members"]] == [
                ("captain", "captain"),
                ("manager", "manager"),
                ("member", "member"),
                ("quiet_manager", None),
            ], viewer
            assert "role" not in data["members"][3]
            assert (data["member_count"], data["hidden_member_count"]) == (5, 1), viewer
            # Not the name, and not that the setting of anybody else is the reason
            assert '"hidden"' not in text
            assert "hidden_from_others" not in text
            assert "club_visibility" not in text

    def test_captain_managers_and_admins_get_everyone_and_who_is_hidden(self, client, app):
        people, club_id = self._setup(app)
        for viewer in ("captain", "manager", "quiet_manager", "admin"):
            data, _ = self._lists(client, club_id, people[viewer][1])
            assert [(m["name"], m["role"]) for m in data["members"]] == [
                ("captain", "captain"),
                ("manager", "manager"),
                ("quiet_manager", "manager"),
                ("member", "member"),
                ("hidden", "member"),
            ], viewer
            assert [m["name"] for m in data["members"] if m.get("hidden_from_others")] == ["hidden"]
            assert (data["member_count"], data["hidden_member_count"]) == (5, 0)

    def test_hidden_member_sees_themselves(self, client, app):
        people, club_id = self._setup(app)
        data, _ = self._lists(client, club_id, people["hidden"][1])
        own = next(m for m in data["members"] if m["user_id"] == people["hidden"][0])
        assert own["role"] == "member"
        assert own["hidden_from_others"] is True
        assert (data["member_count"], data["hidden_member_count"]) == (5, 0)
        # Still an ordinary member: the role others hide stays hidden from them
        quiet = next(m for m in data["members"] if m["name"] == "quiet_manager")
        assert "role" not in quiet

    def test_captain_is_always_listed_with_the_role(self, client, app):
        people, club_id = self._setup(app)
        for value in ("hidden", "clubs_only"):
            res = client.patch("/api/users/me", json={"club_visibility": value}, headers=people["captain"][1])
            assert res.status_code == 200
            for viewer in ("student", "manager"):
                data, _ = self._lists(client, club_id, people[viewer][1])
                assert (data["members"][0]["name"], data["members"][0]["role"]) == ("captain", "captain")
                # Nothing is hidden, so there is nothing to warn the Managers about
                assert "hidden_from_others" not in data["members"][0]
            # The profile still follows the setting
            profile = client.get(f"/api/users/{people['captain'][0]}", headers=people["student"][1]).get_json()["user"]
            assert profile["clubs_hidden"] is (value == "hidden")

    def test_managers_can_still_remove_a_hidden_member(self, client, app):
        people, club_id = self._setup(app)
        res = client.delete(f"/api/clubs/{club_id}/members/{people['hidden'][0]}", headers=people["manager"][1])
        assert res.status_code == 200
        data, _ = self._lists(client, club_id, people["student"][1])
        assert (data["member_count"], data["hidden_member_count"]) == (4, 0)
