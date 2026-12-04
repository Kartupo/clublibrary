"""Automated API tests for Events (WBS-12.1), RSVP (WBS-13.1), and Personal Calendar (WBS-14.1)."""
from datetime import timedelta

from api.extensions import db
from api.models import Club, Event, Follow, Membership, RSVP, User
from api.services.auth_service import hash_password, issue_access_token, utcnow


def _iso(dt) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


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


def _create_club(app, *, captain_id: int, name: str, members: list[tuple[int, str]] | None = None) -> int:
    with app.app_context():
        club = Club(
            name=name,
            kind="club",
            category="technology",
            status="approved",
            requested_by_id=captain_id,
        )
        db.session.add(club)
        db.session.flush()
        db.session.add(Membership(user_id=captain_id, club_id=club.id, role="captain"))
        for uid, role in (members or []):
            db.session.add(Membership(user_id=uid, club_id=club.id, role=role))
        db.session.commit()
        return club.id


class TestEventManagement:
    def test_create_edit_delete_event_and_validation_rules(self, client, app):
        cap_id, cap_h = _create_user(app, email="evcap@itu.edu.tr", name="Captain")
        mgr_id, mgr_h = _create_user(app, email="evmgr@itu.edu.tr", name="Manager")
        mem_id, mem_h = _create_user(app, email="evmem@itu.edu.tr", name="Member")
        _, stu_h = _create_user(app, email="evstu@itu.edu.tr", name="Student")
        _, adm_h = _create_user(app, email="evadm@clublibrary.test", name="Admin", is_admin=True)

        club_id = _create_club(app, captain_id=cap_id, name="ITU Robotics", members=[(mgr_id, "manager"), (mem_id, "member")])
        future_start = utcnow() + timedelta(days=3)
        future_end = future_start + timedelta(hours=2)

        valid_payload = {
            "title": "ROS2 Workshop",
            "description": "Hands-on robotics workshop",
            "event_type": "workshop",
            "starts_at": _iso(future_start),
            "ends_at": _iso(future_end),
            "location": "EEB 2104",
            "visibility": "public",
        }

        # Member, Student, Admin cannot create events (FR-39)
        for headers in (mem_h, stu_h, adm_h):
            assert client.post(f"/api/clubs/{club_id}/events", json=valid_payload, headers=headers).status_code == 403

        # FR-52: past start time rejected
        past_payload = {**valid_payload, "starts_at": _iso(utcnow() - timedelta(hours=1)), "ends_at": None}
        assert client.post(f"/api/clubs/{club_id}/events", json=past_payload, headers=mgr_h).status_code == 400

        # FR-52: end time before start time rejected
        bad_end = {**valid_payload, "ends_at": _iso(future_start - timedelta(minutes=10))}
        assert client.post(f"/api/clubs/{club_id}/events", json=bad_end, headers=mgr_h).status_code == 400

        # FR-52: missing required field rejected
        missing_loc = {k: v for k, v in valid_payload.items() if k != "location"}
        assert client.post(f"/api/clubs/{club_id}/events", json=missing_loc, headers=mgr_h).status_code == 400

        # Manager creates valid event (FR-51)
        res = client.post(f"/api/clubs/{club_id}/events", json=valid_payload, headers=mgr_h)
        assert res.status_code == 201
        event_id = res.get_json()["event"]["id"]

        # Non-member student RSVPs to public event, member also RSVPs
        assert client.put(f"/api/events/{event_id}/rsvp", json={"response": "going"}, headers=stu_h).status_code == 200
        assert client.put(f"/api/events/{event_id}/rsvp", json={"response": "going"}, headers=mem_h).status_code == 200

        # Edit with past start time rejected (FR-52)
        assert client.patch(
            f"/api/events/{event_id}",
            json={"starts_at": _iso(utcnow() - timedelta(minutes=5))},
            headers=cap_h,
        ).status_code == 400

        # FR-53: Changing public -> members deletes non-member RSVPs, keeps member RSVPs
        edit_res = client.patch(
            f"/api/events/{event_id}",
            json={"title": "Members ROS2 Lab", "visibility": "members"},
            headers=cap_h,
        )
        assert edit_res.status_code == 200
        assert edit_res.get_json()["event"]["title"] == "Members ROS2 Lab"

        rsvps_res = client.get(f"/api/events/{event_id}/rsvps", headers=mem_h)
        assert rsvps_res.status_code == 200
        going_ids = [u["user_id"] for u in rsvps_res.get_json()["going"]]
        assert going_ids == [mem_id]  # student's RSVP was deleted!

        # Non-member and Admin now get 403 on detail & rsvps for member-only event (FR-54, FR-59)
        assert client.get(f"/api/events/{event_id}", headers=stu_h).status_code == 403
        assert client.get(f"/api/events/{event_id}/rsvps", headers=stu_h).status_code == 403
        assert client.get(f"/api/events/{event_id}", headers=adm_h).status_code == 403

        # Club events list gives non-member ONLY teaser (FR-55)
        list_stu = client.get(f"/api/clubs/{club_id}/events", headers=stu_h).get_json()["events"]
        assert len(list_stu) == 1
        assert list_stu[0]["is_teaser"] is True
        assert "location" not in list_stu[0]

        # Delete event cascades RSVPs (FR-53)
        assert client.delete(f"/api/events/{event_id}", headers=mem_h).status_code == 403
        assert client.delete(f"/api/events/{event_id}", headers=mgr_h).status_code == 200
        with app.app_context():
            assert RSVP.query.filter_by(event_id=event_id).count() == 0


class TestRSVPAndPersonalCalendar:
    def test_rsvp_upsert_cutoff_and_permissions(self, client, app):
        cap_id, cap_h = _create_user(app, email="rcap@itu.edu.tr", name="Cap")
        mem_id, mem_h = _create_user(app, email="rmem@itu.edu.tr", name="Mem")
        _, stu_h = _create_user(app, email="rstu@itu.edu.tr", name="Stu")
        _, adm_h = _create_user(app, email="radm@clublibrary.test", name="Adm", is_admin=True)

        club_id = _create_club(app, captain_id=cap_id, name="ITU Music", members=[(mem_id, "member")])

        with app.app_context():
            pub_ev = Event(
                club_id=club_id, created_by_id=cap_id, title="Open Jam",
                event_type="social", starts_at=utcnow() + timedelta(days=2),
                location="Garden", visibility="public",
            )
            priv_ev = Event(
                club_id=club_id, created_by_id=cap_id, title="Band Rehearsal",
                event_type="meeting", starts_at=utcnow() + timedelta(days=2),
                location="Studio", visibility="members",
            )
            started_ev = Event(
                club_id=club_id, created_by_id=cap_id, title="Started Concert",
                event_type="social", starts_at=utcnow() - timedelta(minutes=1),
                location="Hall", visibility="public",
            )
            db.session.add_all([pub_ev, priv_ev, started_ev])
            db.session.commit()
            pub_id, priv_id, started_id = pub_ev.id, priv_ev.id, started_ev.id

        # Admin cannot RSVP (FR-39)
        assert client.put(f"/api/events/{pub_id}/rsvp", json={"response": "going"}, headers=adm_h).status_code == 403

        # Non-member cannot RSVP to member-only event (FR-58)
        assert client.put(f"/api/events/{priv_id}/rsvp", json={"response": "going"}, headers=stu_h).status_code == 403

        # Cannot RSVP after event has started (FR-57)
        assert client.put(f"/api/events/{started_id}/rsvp", json={"response": "going"}, headers=mem_h).status_code == 400

        # Student RSVPs going then updates to not_going (upsert keeps 1 row, FR-57)
        r1 = client.put(f"/api/events/{pub_id}/rsvp", json={"response": "going"}, headers=stu_h)
        assert r1.status_code == 200
        assert r1.get_json()["rsvp_counts"] == {"going": 1, "not_going": 0}

        r2 = client.put(f"/api/events/{pub_id}/rsvp", json={"response": "not_going"}, headers=stu_h)
        assert r2.status_code == 200
        assert r2.get_json()["rsvp_counts"] == {"going": 0, "not_going": 1}

        # Member RSVPs going to member-only event & sees detail page with RSVP lists (FR-59)
        assert client.put(f"/api/events/{priv_id}/rsvp", json={"response": "going"}, headers=mem_h).status_code == 200
        detail = client.get(f"/api/events/{priv_id}", headers=cap_h).get_json()["event"]
        assert detail["rsvp_counts"] == {"going": 1, "not_going": 0}
        assert [u["user_id"] for u in detail["going"]] == [mem_id]

    def test_personal_calendar_aggregates_deduplicates_orders_and_highlights(self, client, app):
        cap_id, _ = _create_user(app, email="ccap@itu.edu.tr", name="Cap")
        user_id, user_h = _create_user(app, email="cuser@itu.edu.tr", name="Elif")
        _, adm_h = _create_user(app, email="cadm@clublibrary.test", name="Admin", is_admin=True)

        joined_club = _create_club(app, captain_id=cap_id, name="Joined Club", members=[(user_id, "member")])
        followed_club = _create_club(app, captain_id=cap_id, name="Followed Club")
        other_club = _create_club(app, captain_id=cap_id, name="Other Club")

        with app.app_context():
            # User also follows joined_club to verify deduplication
            db.session.add_all(
                [
                    Follow(user_id=user_id, club_id=joined_club),
                    Follow(user_id=user_id, club_id=followed_club),
                ]
            )
            now = utcnow()
            e_joined_priv = Event(
                club_id=joined_club, created_by_id=cap_id, title="1. Joined Private",
                event_type="meeting", starts_at=now + timedelta(days=1), location="A", visibility="members",
            )
            e_followed_pub = Event(
                club_id=followed_club, created_by_id=cap_id, title="2. Followed Public",
                event_type="lecture", starts_at=now + timedelta(days=2), location="B", visibility="public",
            )
            e_followed_priv = Event(
                club_id=followed_club, created_by_id=cap_id, title="Hidden Followed Private",
                event_type="meeting", starts_at=now + timedelta(days=2, hours=1), location="C", visibility="members",
            )
            e_other_going = Event(
                club_id=other_club, created_by_id=cap_id, title="3. Other Going Public",
                event_type="social", starts_at=now + timedelta(days=3), location="D", visibility="public",
            )
            e_other_not_going = Event(
                club_id=other_club, created_by_id=cap_id, title="Hidden Other Not Going",
                event_type="social", starts_at=now + timedelta(days=3, hours=1), location="E", visibility="public",
            )
            e_past = Event(
                club_id=joined_club, created_by_id=cap_id, title="Hidden Past",
                event_type="meeting", starts_at=now - timedelta(days=1), location="F", visibility="public",
            )
            db.session.add_all([e_joined_priv, e_followed_pub, e_followed_priv, e_other_going, e_other_not_going, e_past])
            db.session.flush()

            db.session.add_all(
                [
                    RSVP(user_id=user_id, event_id=e_joined_priv.id, response="going"),
                    RSVP(user_id=user_id, event_id=e_other_going.id, response="going"),
                    RSVP(user_id=user_id, event_id=e_other_not_going.id, response="not_going"),
                ]
            )
            db.session.commit()

        # Admin gets empty calendar
        assert client.get("/api/calendar", headers=adm_h).get_json()["events"] == []

        # Student calendar (FR-60, FR-61): exact 3 events in chronological order, highlighted where going
        res = client.get("/api/calendar", headers=user_h)
        assert res.status_code == 200
        events = res.get_json()["events"]
        assert [e["title"] for e in events] == [
            "1. Joined Private",
            "2. Followed Public",
            "3. Other Going Public",
        ]
        assert [e["highlighted"] for e in events] == [True, False, True]
        assert [e["my_rsvp"] for e in events] == ["going", None, "going"]
