"""Automated tests for the repeatable dummy-data seed script (WBS-19.1)."""
from api.models import Club, Comment, Event, Follow, Like, Membership, RSVP, User
from scripts.seed import DEMO_PASSWORD, seed_database


class TestSeedScript:
    def test_seed_populates_all_entities_and_is_idempotent(self, app, client):
        # First run on an empty database
        with app.app_context():
            counts_first = seed_database()

        for table in (
            "users",
            "clubs",
            "memberships",
            "membership_requests",
            "follows",
            "events",
            "rsvps",
            "posts",
            "post_media",
            "likes",
            "comments",
        ):
            assert counts_first[table] > 0, f"Expected seeded rows in {table}"

        # Second run must succeed with identical counts (repeatable / idempotent)
        with app.app_context():
            counts_second = seed_database()
        assert counts_second == counts_first

        # Verify domain invariants on seeded data
        with app.app_context():
            # Platform Admin exists, is verified, and has zero student social records
            admin = User.query.filter_by(email="admin@itu.edu.tr").one()
            assert admin.is_admin is True
            assert admin.is_verified is True
            assert Membership.query.filter_by(user_id=admin.id).count() == 0
            assert Follow.query.filter_by(user_id=admin.id).count() == 0
            assert RSVP.query.filter_by(user_id=admin.id).count() == 0
            assert Like.query.filter_by(user_id=admin.id).count() == 0
            assert Comment.query.filter_by(user_id=admin.id).count() == 0

            # Approved, pending (with duplicate names for FR-27), and rejected clubs exist
            approved_clubs = Club.query.filter_by(status="approved").all()
            pending_clubs = Club.query.filter_by(status="pending").all()
            rejected_clubs = Club.query.filter_by(status="rejected").all()
            assert len(approved_clubs) >= 5
            assert len(pending_clubs) >= 2
            assert len(rejected_clubs) >= 1
            assert all(c.rejection_reason for c in rejected_clubs)

            pending_lower_names = [c.name.strip().lower() for c in pending_clubs]
            assert len(pending_lower_names) != len(set(pending_lower_names))

            # Every approved club has exactly one Captain
            for club in approved_clubs:
                captains = Membership.query.filter_by(club_id=club.id, role="captain").all()
                assert len(captains) == 1, f"Club {club.name} must have exactly 1 captain"

            # All 4 event types and both visibilities are represented
            events = Event.query.all()
            assert {e.event_type for e in events} == {"social", "lecture", "meeting", "workshop"}
            assert {e.visibility for e in events} == {"public", "members"}

            # Every RSVP to a member-only event belongs to a member of that club (FR-58)
            for event in events:
                if event.visibility == "members":
                    member_ids = {
                        m.user_id for m in Membership.query.filter_by(club_id=event.club_id).all()
                    }
                    rsvp_user_ids = {r.user_id for r in RSVP.query.filter_by(event_id=event.id).all()}
                    assert rsvp_user_ids.issubset(member_ids)

        # Pre-verified demo user can log in immediately; unverified demo account is blocked (R-03)
        ok_login = client.post(
            "/api/auth/login",
            json={"email": "elif.demir@itu.edu.tr", "password": DEMO_PASSWORD},
        )
        assert ok_login.status_code == 200

        blocked_login = client.post(
            "/api/auth/login",
            json={"email": "unverified@itu.edu.tr", "password": DEMO_PASSWORD},
        )
        assert blocked_login.status_code == 403


class TestSeedEvents:
    """The demo events read like real ones, whatever time of day the script runs."""

    def test_events_have_set_istanbul_times_and_valid_creators(self, app):
        from datetime import timedelta

        from api.services.auth_service import utcnow

        with app.app_context():
            seed_database()
            now = utcnow()
            events = Event.query.all()
            upcoming = [e for e in events if e.starts_at > now]
            past = [e for e in events if e.starts_at <= now]

            # Enough upcoming events, spread over several weeks, for a full calendar
            assert len(upcoming) >= 40
            assert max(e.starts_at for e in upcoming) - now >= timedelta(days=50)
            assert len(past) >= 3

            for event in events:
                # A set clock time in Istanbul (UTC+3): on the hour or half past, between 08:00 and 23:59
                local = event.starts_at + timedelta(hours=3)
                assert local.minute in (0, 30) and local.second == 0, f"{event.title} starts at {local:%H:%M:%S}"
                assert 8 <= local.hour <= 23, f"{event.title} starts at {local:%H:%M}"
                # An end, after the start
                assert event.ends_at is not None and event.ends_at > event.starts_at, event.title

                # Created by the Captain or a Manager of its club (FR-51)
                creator = Membership.query.filter_by(club_id=event.club_id, user_id=event.created_by_id).one_or_none()
                assert creator is not None and creator.role in ("captain", "manager"), event.title

            # Several events on the same day, as in a real calendar
            days = [(e.starts_at + timedelta(hours=3)).date() for e in upcoming]
            assert max(days.count(day) for day in set(days)) >= 2

    def test_demo_student_has_a_calendar_with_going_and_not_going(self, app):
        with app.app_context():
            seed_database()
            elif_demir = User.query.filter_by(email="elif.demir@itu.edu.tr").one()
            answers = RSVP.query.filter_by(user_id=elif_demir.id).all()
            assert sum(a.response == "going" for a in answers) >= 10
            assert any(a.response == "not_going" for a in answers)
