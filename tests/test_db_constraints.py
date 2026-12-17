"""Direct database constraint and cascade integrity tests (WBS-19.2, D-05)."""
from datetime import timedelta

import pytest
from sqlalchemy.exc import IntegrityError

from api.extensions import db
from api.models import (
    Club,
    Comment,
    Event,
    Follow,
    Like,
    Membership,
    MembershipRequest,
    Post,
    PostMedia,
    RSVP,
    User,
)
from api.services.auth_service import hash_password, utcnow


def _add_user(email: str, name: str = "Test User") -> User:
    user = User(email=email, name=name, password_hash=hash_password("Password123!"), is_verified=True)
    db.session.add(user)
    db.session.flush()
    return user


def _add_club(name: str, *, status: str = "approved", requester_id: int | None = None) -> Club:
    club = Club(
        name=name,
        kind="club",
        category="technology",
        status=status,
        requested_by_id=requester_id,
    )
    db.session.add(club)
    db.session.flush()
    return club


class TestDatabaseConstraints:
    def test_user_email_unique_and_lowercase_check_constraint(self, app):
        with app.app_context():
            _add_user("alice@itu.edu.tr", "Alice")
            db.session.commit()

            # Duplicate email -> IntegrityError
            db.session.add(User(email="alice@itu.edu.tr", name="Alice 2", password_hash="x", is_verified=True))
            with pytest.raises(IntegrityError):
                db.session.commit()
            db.session.rollback()

            # Uppercase email violates CHECK(email = LOWER(email))
            db.session.add(User(email="Bob@ITU.edu.tr", name="Bob", password_hash="x", is_verified=True))
            with pytest.raises(IntegrityError):
                db.session.commit()
            db.session.rollback()

    def test_club_approved_name_unique_allows_duplicate_pending_and_rejected(self, app):
        with app.app_context():
            u1 = _add_user("c1@itu.edu.tr")
            _add_club("ITU AI Club", status="approved", requester_id=u1.id)
            db.session.commit()

            # Second APPROVED club with same name (different case) violates UNIQUE(approved_name)
            with pytest.raises(IntegrityError):
                _add_club("itu ai club", status="approved", requester_id=u1.id)
                db.session.commit()
            db.session.rollback()

            # Pending and rejected requests MAY share names (approved_name is NULL)
            _add_club("ITU Quantum", status="pending", requester_id=u1.id)
            _add_club("itu quantum", status="pending", requester_id=u1.id)
            _add_club("ITU Quantum", status="rejected", requester_id=u1.id)
            db.session.commit()
            assert Club.query.filter(Club.status != "approved").count() == 3

    def test_membership_unique_user_club_and_single_captain_constraint(self, app):
        with app.app_context():
            u1 = _add_user("m1@itu.edu.tr")
            u2 = _add_user("m2@itu.edu.tr")
            u3 = _add_user("m3@itu.edu.tr")
            club = _add_club("Single Captain Club", requester_id=u1.id)
            db.session.add(Membership(user_id=u1.id, club_id=club.id, role="captain"))
            db.session.commit()

            # Duplicate membership for same (user_id, club_id) -> IntegrityError
            db.session.add(Membership(user_id=u1.id, club_id=club.id, role="member"))
            with pytest.raises(IntegrityError):
                db.session.commit()
            db.session.rollback()

            # Second Captain in same club violates UNIQUE(captain_flag, club_id)
            db.session.add(Membership(user_id=u2.id, club_id=club.id, role="captain"))
            with pytest.raises(IntegrityError):
                db.session.commit()
            db.session.rollback()

            # Multiple Managers/Members ARE allowed (captain_flag is NULL)
            db.session.add(Membership(user_id=u2.id, club_id=club.id, role="manager"))
            db.session.add(Membership(user_id=u3.id, club_id=club.id, role="manager"))
            db.session.commit()
            assert Membership.query.filter_by(club_id=club.id).count() == 3

    def test_membership_request_one_pending_constraint(self, app):
        with app.app_context():
            u1 = _add_user("mr1@itu.edu.tr")
            club = _add_club("Join Request Club", requester_id=u1.id)
            db.session.add(MembershipRequest(user_id=u1.id, club_id=club.id, status="pending"))
            db.session.commit()

            # Second pending request for same (user_id, club_id) violates UNIQUE(pending_flag, user_id, club_id)
            db.session.add(MembershipRequest(user_id=u1.id, club_id=club.id, status="pending"))
            with pytest.raises(IntegrityError):
                db.session.commit()
            db.session.rollback()

            # Multiple rejected requests do NOT conflict (pending_flag is NULL)
            db.session.add(MembershipRequest(user_id=u1.id, club_id=club.id, status="rejected"))
            db.session.add(MembershipRequest(user_id=u1.id, club_id=club.id, status="rejected"))
            db.session.commit()
            assert MembershipRequest.query.filter_by(user_id=u1.id, club_id=club.id).count() == 3

    def test_event_end_after_start_check_constraint(self, app):
        now = utcnow()
        with app.app_context():
            u1 = _add_user("ev1@itu.edu.tr")
            club = _add_club("Event Check Club", requester_id=u1.id)

            # ends_at earlier than starts_at violates CHECK(ends_at IS NULL OR ends_at >= starts_at)
            db.session.add(
                Event(
                    club_id=club.id,
                    created_by_id=u1.id,
                    title="Invalid Time Event",
                    event_type="meeting",
                    starts_at=now + timedelta(days=2),
                    ends_at=now + timedelta(days=1),
                    location="Room 1",
                    visibility="public",
                )
            )
            with pytest.raises(IntegrityError):
                db.session.commit()
            db.session.rollback()

            # ends_at == starts_at and ends_at is None are both valid
            db.session.add_all(
                [
                    Event(
                        club_id=club.id,
                        created_by_id=u1.id,
                        title="Exact End Event",
                        event_type="social",
                        starts_at=now + timedelta(days=2),
                        ends_at=now + timedelta(days=2),
                        location="Room 1",
                        visibility="public",
                    ),
                    Event(
                        club_id=club.id,
                        created_by_id=u1.id,
                        title="Open End Event",
                        event_type="lecture",
                        starts_at=now + timedelta(days=3),
                        ends_at=None,
                        location="Room 2",
                        visibility="public",
                    ),
                ]
            )
            db.session.commit()
            assert Event.query.filter_by(club_id=club.id).count() == 2

    def test_composite_primary_keys_on_follow_rsvp_and_like(self, app):
        now = utcnow()
        with app.app_context():
            u1 = _add_user("cpk@itu.edu.tr")
            club = _add_club("Composite PK Club", requester_id=u1.id)
            ev = Event(
                club_id=club.id,
                created_by_id=u1.id,
                title="Demo Event",
                event_type="workshop",
                starts_at=now + timedelta(days=2),
                location="Lab",
                visibility="public",
            )
            post = Post(club_id=club.id, author_id=u1.id, body="Demo Post")
            db.session.add_all([ev, post])
            db.session.flush()

            db.session.add(Follow(user_id=u1.id, club_id=club.id))
            db.session.add(RSVP(user_id=u1.id, event_id=ev.id, response="going"))
            db.session.add(Like(user_id=u1.id, post_id=post.id))
            db.session.commit()

            # Duplicate Follow
            db.session.add(Follow(user_id=u1.id, club_id=club.id))
            with pytest.raises(IntegrityError):
                db.session.commit()
            db.session.rollback()

            # Duplicate RSVP
            db.session.add(RSVP(user_id=u1.id, event_id=ev.id, response="not_going"))
            with pytest.raises(IntegrityError):
                db.session.commit()
            db.session.rollback()

            # Duplicate Like
            db.session.add(Like(user_id=u1.id, post_id=post.id))
            with pytest.raises(IntegrityError):
                db.session.commit()
            db.session.rollback()

    def test_orm_cascade_deletes_children_cleanly(self, app):
        now = utcnow()
        with app.app_context():
            u1 = _add_user("cas@itu.edu.tr")
            club = _add_club("Cascade Club", requester_id=u1.id)
            ev = Event(
                club_id=club.id,
                created_by_id=u1.id,
                title="Cascade Event",
                event_type="social",
                starts_at=now + timedelta(days=2),
                location="Yard",
                visibility="public",
            )
            post = Post(club_id=club.id, author_id=u1.id, body="Cascade Post")
            db.session.add_all([ev, post])
            db.session.flush()

            db.session.add(RSVP(user_id=u1.id, event_id=ev.id, response="going"))
            db.session.add(PostMedia(post_id=post.id, media_type="image", url="https://example.com/1.jpg", position=0))
            db.session.add(Comment(post_id=post.id, user_id=u1.id, body="Will cascade"))
            db.session.commit()

            # Deleting Event cascades RSVP
            db.session.delete(ev)
            db.session.commit()
            assert RSVP.query.count() == 0

            # Deleting Post cascades PostMedia and Comment
            db.session.delete(post)
            db.session.commit()
            assert PostMedia.query.count() == 0
            assert Comment.query.count() == 0
