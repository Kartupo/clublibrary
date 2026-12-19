"""Automated API tests for the monthly summary ("Wrapped", GET /api/users/me/wrapped)."""
from datetime import datetime, timedelta

import pytest

from api.errors import APIError
from api.extensions import db
from api.models import RSVP, Club, Comment, Event, Follow, Like, Membership, Post, User
from api.services.auth_service import hash_password, issue_access_token, utcnow
from api.services.wrapped_service import build_wrapped, month_bounds, parse_month
from scripts.seed import seed_database

# 17 December 2026, 15:00 in Istanbul
NOW = datetime(2026, 12, 17, 12, 0)


def _user(email: str, name: str = "Test User") -> User:
    user = User(email=email, name=name, password_hash=hash_password("Password123!"), is_verified=True)
    db.session.add(user)
    db.session.flush()
    return user


def _club(name: str, owner: User, category: str = "technology", status: str = "approved") -> Club:
    club = Club(name=name, kind="club", category=category, status=status, requested_by_id=owner.id)
    db.session.add(club)
    db.session.flush()
    return club


def _event(club: Club, creator: User, starts_at: datetime, hours: float = 2, event_type: str = "social", title: str = "Event") -> Event:
    event = Event(
        club_id=club.id,
        created_by_id=creator.id,
        title=title,
        event_type=event_type,
        starts_at=starts_at,
        ends_at=starts_at + timedelta(hours=hours),
        location="MED A-101",
        visibility="public",
    )
    db.session.add(event)
    db.session.flush()
    return event


class TestMonths:
    def test_months_are_counted_in_istanbul_time(self):
        start, end = month_bounds(2026, 12)
        assert start == datetime(2026, 11, 30, 21, 0)  # 1 December, 00:00 in Istanbul
        assert end == datetime(2026, 12, 31, 21, 0)
        assert month_bounds(2026, 1)[0] == datetime(2025, 12, 31, 21, 0)

    def test_no_month_is_this_month_in_istanbul(self):
        assert parse_month(None, NOW) == (2026, 12)
        assert parse_month("", NOW) == (2026, 12)
        # 31 December, 22:00 UTC is already 1 January in Istanbul
        assert parse_month(None, datetime(2026, 12, 31, 22, 0)) == (2027, 1)

    @pytest.mark.parametrize("value", ["2026-13", "2026-1", "dec", "2026/12", "12-2026"])
    def test_a_month_must_look_like_year_dash_month(self, value):
        with pytest.raises(APIError) as error:
            parse_month(value, NOW)
        assert error.value.status_code == 400

    def test_a_month_that_has_not_started_is_refused(self):
        assert parse_month("2026-11", NOW) == (2026, 11)
        with pytest.raises(APIError):
            parse_month("2027-01", NOW)


class TestBuildWrapped:
    def test_counts_the_month_of_one_user(self, app):
        with app.app_context():
            me = _user("me@itu.edu.tr", "Deniz Arslan")
            other = _user("other@itu.edu.tr")
            ai = _club("AI Club", other, "technology")
            jazz = _club("Jazz Club", other, "music")
            hidden = _club("Pending Club", other, status="pending")

            going = [
                # 1 December 01:00 in Istanbul (30 November in UTC): in December
                _event(ai, other, datetime(2026, 11, 30, 22, 0), hours=2, event_type="lecture"),
                _event(ai, other, datetime(2026, 12, 2, 15, 0), hours=3, event_type="workshop"),  # Wednesday
                _event(jazz, other, datetime(2026, 12, 9, 17, 0), hours=2.5, event_type="social"),  # Wednesday
                _event(ai, other, datetime(2026, 12, 20, 9, 0), hours=1, event_type="workshop"),  # Sunday, later
            ]
            not_counted = [
                _event(jazz, other, datetime(2026, 11, 30, 20, 0)),  # 30 November, 23:00 in Istanbul
                _event(jazz, other, datetime(2027, 1, 2, 12, 0)),  # next month
                _event(hidden, other, datetime(2026, 12, 3, 12, 0)),  # a club that is not approved
            ]
            said_no = _event(jazz, other, datetime(2026, 12, 5, 12, 0))
            someone_elses = _event(jazz, other, datetime(2026, 12, 6, 12, 0))
            for event in going + not_counted:
                db.session.add(RSVP(user_id=me.id, event_id=event.id, response="going"))
            db.session.add(RSVP(user_id=me.id, event_id=said_no.id, response="not_going"))
            db.session.add(RSVP(user_id=other.id, event_id=someone_elses.id, response="going"))

            db.session.add(Membership(user_id=me.id, club_id=ai.id, role="student", joined_at=datetime(2026, 12, 3, 9, 0)))
            db.session.add(Membership(user_id=me.id, club_id=hidden.id, role="student", joined_at=datetime(2026, 12, 3, 9, 0)))
            db.session.add(Follow(user_id=me.id, club_id=jazz.id, created_at=datetime(2026, 12, 4, 9, 0)))
            older = _club("Old Club", other, "sports")
            db.session.add(Follow(user_id=me.id, club_id=older.id, created_at=datetime(2026, 10, 1, 9, 0)))

            post = Post(club_id=jazz.id, author_id=other.id, body="Concert", created_at=datetime(2026, 12, 1, 9, 0))
            old_post = Post(club_id=jazz.id, author_id=other.id, body="Old", created_at=datetime(2026, 11, 1, 9, 0))
            db.session.add_all([post, old_post])
            db.session.flush()
            db.session.add(Like(user_id=me.id, post_id=post.id, created_at=datetime(2026, 12, 2, 9, 0)))
            db.session.add(Like(user_id=me.id, post_id=old_post.id, created_at=datetime(2026, 11, 2, 9, 0)))
            db.session.add(Comment(post_id=post.id, user_id=me.id, body="Nice", created_at=datetime(2026, 12, 2, 10, 0)))
            db.session.add(Comment(post_id=post.id, user_id=me.id, body="See you", created_at=datetime(2026, 12, 3, 10, 0)))
            db.session.commit()

            wrapped = build_wrapped(me, 2026, 12, NOW)

        assert wrapped["month"] == "2026-12"
        assert wrapped["is_current_month"] is True
        events = wrapped["events"]
        assert events["going"] == 4
        assert events["attended"] == 3
        assert events["upcoming"] == 1
        assert events["hours"] == 8.5
        assert events["clubs"] == 2
        assert [event["starts_at"] for event in events["list"]] == [
            "2026-11-30T22:00:00Z",
            "2026-12-02T15:00:00Z",
            "2026-12-09T17:00:00Z",
            "2026-12-20T09:00:00Z",
        ]
        assert events["list"][0]["club"]["name"] == "AI Club"
        assert wrapped["top_club"]["name"] == "AI Club"
        assert wrapped["top_club"]["events"] == 3
        assert wrapped["busiest_weekday"] == {"weekday": 2, "events": 2}  # Wednesday
        assert wrapped["favourite_type"] == {"event_type": "workshop", "events": 2}
        assert [club["name"] for club in wrapped["joined_clubs"]] == ["AI Club"]
        assert [club["name"] for club in wrapped["followed_clubs"]] == ["Jazz Club"]
        assert wrapped["likes"] == 1
        assert wrapped["comments"] == 2

    def test_on_a_tie_the_club_and_day_that_came_first_win(self, app):
        with app.app_context():
            me = _user("tie@itu.edu.tr")
            b_club = _club("B Club", me)
            a_club = _club("A Club", me)
            for event in [
                _event(b_club, me, datetime(2026, 12, 4, 12, 0), event_type="meeting"),  # Friday
                _event(a_club, me, datetime(2026, 12, 7, 12, 0), event_type="lecture"),  # Monday
            ]:
                db.session.add(RSVP(user_id=me.id, event_id=event.id, response="going"))
            db.session.commit()
            wrapped = build_wrapped(me, 2026, 12, NOW)
        assert wrapped["top_club"]["name"] == "B Club"  # its event came first
        assert wrapped["busiest_weekday"] == {"weekday": 0, "events": 1}  # Monday comes first in the week
        assert wrapped["favourite_type"]["event_type"] == "lecture"  # alphabetical on a tie

    def test_a_quiet_month_has_nothing_in_it(self, app):
        with app.app_context():
            me = _user("quiet@itu.edu.tr")
            db.session.commit()
            wrapped = build_wrapped(me, 2026, 11, NOW)
        assert wrapped["is_current_month"] is False
        assert wrapped["events"] == {"going": 0, "attended": 0, "upcoming": 0, "hours": 0.0, "clubs": 0, "list": []}
        assert wrapped["top_club"] is None
        assert wrapped["busiest_weekday"] is None
        assert wrapped["favourite_type"] is None
        assert wrapped["joined_clubs"] == [] and wrapped["followed_clubs"] == []
        assert wrapped["likes"] == 0 and wrapped["comments"] == 0


class TestWrappedEndpoint:
    def test_needs_a_session_and_a_valid_month(self, client, app):
        assert client.get("/api/users/me/wrapped").status_code == 401
        with app.app_context():
            me = _user("ask@itu.edu.tr")
            db.session.commit()
            headers = {"Authorization": f"Bearer {issue_access_token(me)}"}
        res = client.get("/api/users/me/wrapped", headers=headers)
        assert res.status_code == 200
        wrapped = res.get_json()["wrapped"]
        now = utcnow() + timedelta(hours=3)
        assert wrapped["month"] == f"{now.year:04d}-{now.month:02d}"
        assert wrapped["is_current_month"] is True
        assert client.get("/api/users/me/wrapped?month=december", headers=headers).status_code == 400
        assert client.get("/api/users/me/wrapped?month=2999-01", headers=headers).status_code == 400
        assert client.get("/api/users/me/wrapped?month=2026-01", headers=headers).get_json()["wrapped"]["month"] == "2026-01"

    def test_the_demo_student_has_a_month_to_show(self, client, app):
        with app.app_context():
            seed_database()
            student = User.query.filter_by(email="elif.demir@itu.edu.tr").one()
            headers = {"Authorization": f"Bearer {issue_access_token(student)}"}
        wrapped = client.get("/api/users/me/wrapped", headers=headers).get_json()["wrapped"]
        # The seed puts her events around today, so this month always has some of them
        assert wrapped["events"]["going"] >= 3
        assert wrapped["top_club"] is not None
        assert wrapped["busiest_weekday"] is not None
        assert wrapped["likes"] > 0
