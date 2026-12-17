"""A user's month on Clublibrary, told as a short story ("Wrapped"): the events they said they are
going to, the club they went with most, their busiest weekday, and the clubs they joined, followed,
liked and commented on that month.

Months and weekdays are counted in Istanbul time. Türkiye keeps UTC+3 all year (no summer time
since 2016), so a fixed offset is enough and no time zone data is needed on the server.
"""
import re
from collections import Counter
from datetime import datetime, timedelta, timezone

from sqlalchemy import func

from ..errors import APIError
from ..extensions import db
from ..models import RSVP, Club, Comment, Event, Follow, Like, Membership, User
from .profile_service import club_card

ISTANBUL = timezone(timedelta(hours=3))
MONTH_PATTERN = re.compile(r"^(\d{4})-(0[1-9]|1[0-2])$")


def _iso_utc(dt: datetime | None) -> str | None:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ") if dt else None


def _local(dt: datetime) -> datetime:
    """A naive UTC time from the database, in Istanbul time."""
    return dt.replace(tzinfo=timezone.utc).astimezone(ISTANBUL)


def parse_month(value: str | None, now: datetime) -> tuple[int, int]:
    """"2026-12" -> (2026, 12); no value means this month in Istanbul. A month after this one is refused."""
    today = _local(now)
    if value is None or value == "":
        return today.year, today.month
    match = MONTH_PATTERN.match(value.strip()) if isinstance(value, str) else None
    if not match:
        raise APIError("Month must look like 2026-12.", 400)
    year, month = int(match.group(1)), int(match.group(2))
    if (year, month) > (today.year, today.month):
        raise APIError("That month has not started yet.", 400)
    return year, month


def month_bounds(year: int, month: int) -> tuple[datetime, datetime]:
    """The month's first moment and the next month's first moment, as naive UTC times."""
    start = datetime(year, month, 1, tzinfo=ISTANBUL)
    end = datetime(year + month // 12, month % 12 + 1, 1, tzinfo=ISTANBUL)
    to_utc = lambda dt: dt.astimezone(timezone.utc).replace(tzinfo=None)  # noqa: E731
    return to_utc(start), to_utc(end)


def build_wrapped(user: User, year: int, month: int, now: datetime) -> dict:
    start, end = month_bounds(year, month)
    in_month = lambda column: (column >= start) & (column < end)  # noqa: E731

    rows = (
        db.session.query(Event, Club)
        .join(RSVP, (RSVP.event_id == Event.id) & (RSVP.user_id == user.id) & (RSVP.response == "going"))
        .join(Club, Club.id == Event.club_id)
        .filter(in_month(Event.starts_at), Club.status == "approved")
        .order_by(Event.starts_at, Event.id)
        .all()
    )

    clubs: dict[int, Club] = {club.id: club for _, club in rows}
    per_club = Counter(club.id for _, club in rows)
    per_weekday = Counter(_local(event.starts_at).weekday() for event, _ in rows)
    per_type = Counter(event.event_type for event, _ in rows)
    minutes = sum(int((event.ends_at - event.starts_at).total_seconds() // 60) for event, _ in rows if event.ends_at)

    top_club = None
    if per_club:
        # Most events first; on a tie, the club whose first event came first
        first_seen = {}
        for index, (_, club) in enumerate(rows):
            first_seen.setdefault(club.id, index)
        club_id = min(per_club, key=lambda cid: (-per_club[cid], first_seen[cid]))
        top_club = {**club_card(clubs[club_id]), "events": per_club[club_id]}

    busiest = None
    if per_weekday:
        weekday = min(per_weekday, key=lambda day: (-per_weekday[day], day))
        busiest = {"weekday": weekday, "events": per_weekday[weekday]}  # 0 = Monday

    favourite_type = None
    if per_type:
        event_type = min(per_type, key=lambda kind: (-per_type[kind], kind))
        favourite_type = {"event_type": event_type, "events": per_type[event_type]}

    def new_clubs(model, column):
        found = (
            db.session.query(Club)
            .join(model, model.club_id == Club.id)
            .filter(model.user_id == user.id, in_month(column), Club.status == "approved")
            .order_by(column, Club.id)
            .all()
        )
        return [club_card(club) for club in found]

    likes = db.session.query(func.count()).select_from(Like).filter(Like.user_id == user.id, in_month(Like.created_at)).scalar()
    comments = db.session.query(func.count()).select_from(Comment).filter(Comment.user_id == user.id, in_month(Comment.created_at)).scalar()

    return {
        "month": f"{year:04d}-{month:02d}",
        "is_current_month": (year, month) == (_local(now).year, _local(now).month),
        "events": {
            "going": len(rows),
            "attended": sum(1 for event, _ in rows if event.starts_at <= now),
            "upcoming": sum(1 for event, _ in rows if event.starts_at > now),
            "hours": round(minutes / 60, 1),
            "clubs": len(per_club),
            "list": [
                {
                    "id": event.id,
                    "title": event.title,
                    "event_type": event.event_type,
                    "starts_at": _iso_utc(event.starts_at),
                    "club": club_card(club),
                }
                for event, club in rows
            ],
        },
        "top_club": top_club,
        "busiest_weekday": busiest,
        "favourite_type": favourite_type,
        "joined_clubs": new_clubs(Membership, Membership.joined_at),
        "followed_clubs": new_clubs(Follow, Follow.created_at),
        "likes": likes or 0,
        "comments": comments or 0,
    }
