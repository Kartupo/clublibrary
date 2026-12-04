"""Repeatable dummy-data seed script for Clublibrary (WBS-19.1, R-03).

Populates an empty (or partially populated) migrated database with realistic ITU
users, Platform Administrator, approved/pending/rejected clubs and project teams,
memberships and roles, membership requests, follows, events, RSVPs, posts with
media, likes, and comments — using UTC timestamps and pre-verified demo accounts.

Usage (from repository root or backend/):
    python backend/scripts/seed.py
"""
from datetime import timedelta
from pathlib import Path
import sys

# Allow running directly as `python backend/scripts/seed.py` or `python scripts/seed.py`
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from api import create_app  # noqa: E402
from api.extensions import db  # noqa: E402
from api.models import (  # noqa: E402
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
from api.services.auth_service import hash_password, utcnow  # noqa: E402

DEMO_PASSWORD = "Clublibrary123!"


def _get_or_create_user(spec: dict, password_hash: str) -> tuple[User, bool]:
    email = spec["email"].strip().lower()
    existing = User.query.filter_by(email=email).first()
    if existing is not None:
        return existing, False

    user = User(
        email=email,
        password_hash=password_hash,
        name=spec["name"],
        department=spec.get("department"),
        study_year=spec.get("study_year"),
        interests=spec.get("interests"),
        is_verified=spec.get("is_verified", True),
        is_admin=spec.get("is_admin", False),
    )
    db.session.add(user)
    db.session.flush()
    return user, True


def _get_or_create_club(spec: dict, users_by_email: dict[str, User]) -> tuple[Club, bool]:
    requester = users_by_email.get(spec["requested_by"]) if spec.get("requested_by") else None
    reviewer = users_by_email.get(spec["reviewed_by"]) if spec.get("reviewed_by") else None

    # Match naturally by exact (name, status, requested_by_id) so duplicate pending names
    # from different requesters remain distinct while repeated runs stay idempotent.
    existing = Club.query.filter_by(
        name=spec["name"],
        status=spec["status"],
        requested_by_id=requester.id if requester else None,
    ).first()
    if existing is not None:
        return existing, False

    club = Club(
        name=spec["name"],
        kind=spec["kind"],
        category=spec["category"],
        description=spec.get("description"),
        contact_info=spec.get("contact_info"),
        proof_url=spec.get("proof_url"),
        proof_public_id=spec.get("proof_public_id"),
        status=spec["status"],
        rejection_reason=spec.get("rejection_reason"),
        requested_by_id=requester.id if requester else None,
        reviewed_by_id=reviewer.id if reviewer else None,
        reviewed_at=spec.get("reviewed_at"),
    )
    db.session.add(club)
    db.session.flush()
    return club, True


def seed_database() -> dict[str, int]:
    """Insert realistic demo data idempotently inside an active Flask app context.

    Returns a dictionary of total row counts per entity after seeding.
    """
    now = utcnow()
    # Hash the shared demo password once so seeding stays fast
    shared_hash = hash_password(DEMO_PASSWORD)

    # 1. Users (1 Platform Admin + 8 verified ITU students + 1 unverified student)
    user_specs = [
        {
            "email": "admin@itu.edu.tr",
            "name": "Clublibrary Admin",
            "department": "Student Affairs",
            "is_verified": True,
            "is_admin": True,
        },
        {
            "email": "elif.demir@itu.edu.tr",
            "name": "Elif Demir",
            "department": "Computer Engineering",
            "study_year": 3,
            "interests": "Artificial Intelligence, Robotics, Open Source",
        },
        {
            "email": "kerem.yilmaz@itu.edu.tr",
            "name": "Kerem Yılmaz",
            "department": "Electronics and Communication Engineering",
            "study_year": 4,
            "interests": "Embedded Systems, Drones, Signal Processing",
        },
        {
            "email": "zeynep.kaya@itu.edu.tr",
            "name": "Zeynep Kaya",
            "department": "Environmental Engineering",
            "study_year": 2,
            "interests": "Sustainability, Climate Action, Photography",
        },
        {
            "email": "mert.arslan@itu.edu.tr",
            "name": "Mert Arslan",
            "department": "Mechanical Engineering",
            "study_year": 3,
            "interests": "Autonomous Vehicles, Sailing, CAD",
        },
        {
            "email": "selin.ozturk@itu.edu.tr",
            "name": "Selin Öztürk",
            "department": "Industrial Engineering",
            "study_year": 2,
            "interests": "Entrepreneurship, Product Management, Startups",
        },
        {
            "email": "can.celik@itu.edu.tr",
            "name": "Can Çelik",
            "department": "Physics Engineering",
            "study_year": 4,
            "interests": "Quantum Computing, Photography, Music",
        },
        {
            "email": "ayse.sahin@itu.edu.tr",
            "name": "Ayşe Şahin",
            "department": "Architecture",
            "study_year": 1,
            "interests": "Photography, Urban Design, Sailing",
        },
        {
            "email": "deniz.aksoy@itu.edu.tr",
            "name": "Deniz Aksoy",
            "department": "Aeronautical Engineering",
            "study_year": 3,
            "interests": "Rocketry, AI, Startups",
        },
        {
            "email": "unverified@itu.edu.tr",
            "name": "Bekleyen Öğrenci",
            "department": "Computer Engineering",
            "study_year": 1,
            "is_verified": False,
        },
    ]

    users_by_email: dict[str, User] = {}
    for spec in user_specs:
        user, _ = _get_or_create_user(spec, shared_hash)
        users_by_email[user.email] = user

    # 2. Clubs & Project Teams (6 approved, 3 pending incl. 2 duplicate names, 1 rejected)
    club_specs = [
        {
            "key": "ai",
            "name": "İTÜ Yapay Zeka Kulübü",
            "kind": "club",
            "category": "technology",
            "description": "İTÜ öğrencileri için yapay zeka, makine öğrenmesi ve derin öğrenme seminerleri, atölyeleri ve yarışma ekipleri.",
            "contact_info": "ai@itu.edu.tr",
            "status": "approved",
            "requested_by": "elif.demir@itu.edu.tr",
            "reviewed_by": "admin@itu.edu.tr",
            "reviewed_at": now - timedelta(days=30),
        },
        {
            "key": "robotics",
            "name": "ITU Robotics Team",
            "kind": "project_team",
            "category": "engineering",
            "description": "Autonomous mobile robots and international robotics competition project team at Ayazağa Campus.",
            "contact_info": "robotics@itu.edu.tr",
            "status": "approved",
            "requested_by": "kerem.yilmaz@itu.edu.tr",
            "reviewed_by": "admin@itu.edu.tr",
            "reviewed_at": now - timedelta(days=28),
        },
        {
            "key": "cevre",
            "name": "İTÜ Çevre ve Sürdürülebilirlik Kulübü",
            "kind": "club",
            "category": "science",
            "description": "Kampüste sıfır atık, iklim farkındalığı ve sürdürülebilir yaşam projeleri üreten öğrenci topluluğu.",
            "contact_info": "cevre@itu.edu.tr",
            "status": "approved",
            "requested_by": "zeynep.kaya@itu.edu.tr",
            "reviewed_by": "admin@itu.edu.tr",
            "reviewed_at": now - timedelta(days=25),
        },
        {
            "key": "isik",
            "name": "İTÜ Işık Fotoğrafçılık Kulübü",
            "kind": "club",
            "category": "arts",
            "description": "Analog ve dijital fotoğrafçılık atölyeleri, kampüs sergileri ve hafta sonu fotoğraf gezileri.",
            "contact_info": "isikfoto@itu.edu.tr",
            "status": "approved",
            "requested_by": "can.celik@itu.edu.tr",
            "reviewed_by": "admin@itu.edu.tr",
            "reviewed_at": now - timedelta(days=22),
        },
        {
            "key": "entrepreneurship",
            "name": "ITU Entrepreneurship Society",
            "kind": "club",
            "category": "entrepreneurship",
            "description": "Connecting student founders with mentors, startup weekends, and investor talks across ITU.",
            "contact_info": "girisim@itu.edu.tr",
            "status": "approved",
            "requested_by": "selin.ozturk@itu.edu.tr",
            "reviewed_by": "admin@itu.edu.tr",
            "reviewed_at": now - timedelta(days=20),
        },
        {
            "key": "sailing",
            "name": "İTÜ Yelken Kulübü",
            "kind": "club",
            "category": "sports",
            "description": "Denizcilik kültürünü yaygınlaştıran, eğitim ve üniversiteler arası yarışlara katılan yelken kulübü.",
            "contact_info": "yelken@itu.edu.tr",
            "status": "approved",
            "requested_by": "mert.arslan@itu.edu.tr",
            "reviewed_by": "admin@itu.edu.tr",
            "reviewed_at": now - timedelta(days=18),
        },
        # Pending requests (two share the same name case-insensitively for FR-27)
        {
            "key": "pending_quantum_1",
            "name": "ITU Quantum Project Team",
            "kind": "project_team",
            "category": "science",
            "description": "Student research team focused on quantum algorithms and Qiskit workshops.",
            "contact_info": "quantum1@itu.edu.tr",
            "proof_url": "https://res.cloudinary.com/demo/image/authenticated/v1/clublibrary/proofs/quantum_advisor_1.pdf",
            "proof_public_id": "clublibrary/proofs/quantum_advisor_1",
            "status": "pending",
            "requested_by": "can.celik@itu.edu.tr",
        },
        {
            "key": "pending_quantum_2",
            "name": "itu quantum project team",
            "kind": "project_team",
            "category": "science",
            "description": "Duplicate pending request submitted by another student to test FR-27 duplicate marking.",
            "contact_info": "quantum2@itu.edu.tr",
            "proof_url": "https://res.cloudinary.com/demo/image/authenticated/v1/clublibrary/proofs/quantum_advisor_2.pdf",
            "proof_public_id": "clublibrary/proofs/quantum_advisor_2",
            "status": "pending",
            "requested_by": "deniz.aksoy@itu.edu.tr",
        },
        {
            "key": "pending_music",
            "name": "İTÜ Müzik ve Sahne Kulübü",
            "kind": "club",
            "category": "music",
            "description": "Kampüs konserleri, akustik akşamlar ve enstrüman çalışma grupları.",
            "contact_info": "muzik@itu.edu.tr",
            "proof_url": "https://res.cloudinary.com/demo/image/authenticated/v1/clublibrary/proofs/muzik_proof.png",
            "proof_public_id": "clublibrary/proofs/muzik_proof",
            "status": "pending",
            "requested_by": "ayse.sahin@itu.edu.tr",
        },
        # Rejected request (with rejection_reason for FR-26 / FR-29)
        {
            "key": "rejected_rocket",
            "name": "ITU Unverified Rocket Group",
            "kind": "project_team",
            "category": "engineering",
            "description": "Experimental propulsion group.",
            "proof_url": "https://res.cloudinary.com/demo/image/authenticated/v1/clublibrary/proofs/rocket_draft.pdf",
            "proof_public_id": "clublibrary/proofs/rocket_draft",
            "status": "rejected",
            "rejection_reason": "The attached document does not include signed academic advisor approval.",
            "requested_by": "deniz.aksoy@itu.edu.tr",
            "reviewed_by": "admin@itu.edu.tr",
            "reviewed_at": now - timedelta(days=5),
        },
    ]

    clubs_by_key: dict[str, Club] = {}
    for spec in club_specs:
        club, _ = _get_or_create_club(spec, users_by_email)
        clubs_by_key[spec["key"]] = club

    # 3. Memberships (exactly one Captain per approved club, plus Managers and Members)
    membership_specs = [
        # İTÜ Yapay Zeka Kulübü
        ("ai", "elif.demir@itu.edu.tr", "captain"),
        ("ai", "kerem.yilmaz@itu.edu.tr", "manager"),
        ("ai", "deniz.aksoy@itu.edu.tr", "member"),
        ("ai", "can.celik@itu.edu.tr", "member"),
        # ITU Robotics Team
        ("robotics", "kerem.yilmaz@itu.edu.tr", "captain"),
        ("robotics", "mert.arslan@itu.edu.tr", "manager"),
        ("robotics", "elif.demir@itu.edu.tr", "member"),
        # İTÜ Çevre ve Sürdürülebilirlik Kulübü
        ("cevre", "zeynep.kaya@itu.edu.tr", "captain"),
        ("cevre", "ayse.sahin@itu.edu.tr", "manager"),
        ("cevre", "selin.ozturk@itu.edu.tr", "member"),
        # İTÜ Işık Fotoğrafçılık Kulübü
        ("isik", "can.celik@itu.edu.tr", "captain"),
        ("isik", "zeynep.kaya@itu.edu.tr", "manager"),
        ("isik", "ayse.sahin@itu.edu.tr", "member"),
        # ITU Entrepreneurship Society
        ("entrepreneurship", "selin.ozturk@itu.edu.tr", "captain"),
        ("entrepreneurship", "deniz.aksoy@itu.edu.tr", "manager"),
        ("entrepreneurship", "elif.demir@itu.edu.tr", "member"),
        # İTÜ Yelken Kulübü
        ("sailing", "mert.arslan@itu.edu.tr", "captain"),
        ("sailing", "ayse.sahin@itu.edu.tr", "member"),
    ]

    member_pairs: set[tuple[int, int]] = set()
    for club_key, email, role in membership_specs:
        club = clubs_by_key[club_key]
        user = users_by_email[email]
        member_pairs.add((user.id, club.id))
        existing = Membership.query.filter_by(user_id=user.id, club_id=club.id).first()
        if existing is None:
            db.session.add(Membership(user_id=user.id, club_id=club.id, role=role))
    db.session.flush()

    # 4. Membership Requests (pending & rejected requests from non-members)
    join_request_specs = [
        ("ai", "selin.ozturk@itu.edu.tr", "pending", None),
        ("robotics", "deniz.aksoy@itu.edu.tr", "pending", None),
        ("sailing", "zeynep.kaya@itu.edu.tr", "pending", None),
        ("entrepreneurship", "mert.arslan@itu.edu.tr", "rejected", "selin.ozturk@itu.edu.tr"),
    ]
    for club_key, email, status, decider_email in join_request_specs:
        club = clubs_by_key[club_key]
        user = users_by_email[email]
        if (user.id, club.id) in member_pairs:
            continue
        existing = MembershipRequest.query.filter_by(
            user_id=user.id, club_id=club.id, status=status
        ).first()
        if existing is None:
            decider = users_by_email[decider_email] if decider_email else None
            db.session.add(
                MembershipRequest(
                    user_id=user.id,
                    club_id=club.id,
                    status=status,
                    decided_by_id=decider.id if decider else None,
                    decided_at=(now - timedelta(days=2)) if decider else None,
                )
            )
    db.session.flush()

    # 5. Follows (students following approved clubs without being members)
    follow_specs = [
        ("ai", "ayse.sahin@itu.edu.tr"),
        ("ai", "zeynep.kaya@itu.edu.tr"),
        ("robotics", "can.celik@itu.edu.tr"),
        ("robotics", "selin.ozturk@itu.edu.tr"),
        ("cevre", "elif.demir@itu.edu.tr"),
        ("cevre", "mert.arslan@itu.edu.tr"),
        ("isik", "elif.demir@itu.edu.tr"),
        ("entrepreneurship", "kerem.yilmaz@itu.edu.tr"),
        ("sailing", "elif.demir@itu.edu.tr"),
        ("sailing", "deniz.aksoy@itu.edu.tr"),
    ]
    for club_key, email in follow_specs:
        club = clubs_by_key[club_key]
        user = users_by_email[email]
        if db.session.get(Follow, (user.id, club.id)) is None:
            db.session.add(Follow(user_id=user.id, club_id=club.id))
    db.session.flush()

    # 6. Events (all 4 event_types, public & members visibilities, upcoming & past, UTC)
    event_specs = [
        {
            "key": "ai_lecture",
            "club": "ai",
            "creator": "elif.demir@itu.edu.tr",
            "title": "LLM Uygulamaları ve RAG Mimarisi Semineri",
            "description": "Üretken yapay zeka sistemlerinin üretim ortamında kurulumu üzerine açık seminer.",
            "event_type": "lecture",
            "starts_at": now + timedelta(days=3, hours=2),
            "ends_at": now + timedelta(days=3, hours=4),
            "location": "MED A-101, Ayazağa Kampüsü",
            "visibility": "public",
        },
        {
            "key": "ai_members_meeting",
            "club": "ai",
            "creator": "kerem.yilmaz@itu.edu.tr",
            "title": "Dönem Sonu Proje Sprint Toplantısı",
            "description": "Sadece kulüp üyelerine açık proje ekibi dağılımı ve GPU erişim planlaması.",
            "event_type": "meeting",
            "starts_at": now + timedelta(days=5, hours=3),
            "ends_at": now + timedelta(days=5, hours=5),
            "location": "BBF Lab 3102",
            "visibility": "members",
        },
        {
            "key": "robotics_workshop",
            "club": "robotics",
            "creator": "kerem.yilmaz@itu.edu.tr",
            "title": "ROS 2 & SLAM Hands-On Workshop",
            "description": "Bring your laptop! We will configure a simulated mobile robot with Nav2.",
            "event_type": "workshop",
            "starts_at": now + timedelta(days=4, hours=1),
            "ends_at": now + timedelta(days=4, hours=4),
            "location": "EEB 2104 Robotics Lab",
            "visibility": "public",
        },
        {
            "key": "robotics_internal",
            "club": "robotics",
            "creator": "mert.arslan@itu.edu.tr",
            "title": "Rover Chassis Assembly Session",
            "description": "Members-only mechanical assembly and wiring check before competition.",
            "event_type": "workshop",
            "starts_at": now + timedelta(days=6, hours=2),
            "ends_at": now + timedelta(days=6, hours=5),
            "location": "Teknokent Arı-3 Atölye",
            "visibility": "members",
        },
        {
            "key": "cevre_social",
            "club": "cevre",
            "creator": "zeynep.kaya@itu.edu.tr",
            "title": "Gölet Çevresi Kahve & Sürdürülebilirlik Buluşması",
            "description": "Yeni dönem projelerimizi konuşmak ve tanışmak için herkesi bekliyoruz.",
            "event_type": "social",
            "starts_at": now + timedelta(days=2, hours=4),
            "ends_at": now + timedelta(days=2, hours=6),
            "location": "İTÜ Gölet Amfi",
            "visibility": "public",
        },
        {
            "key": "isik_workshop",
            "club": "isik",
            "creator": "can.celik@itu.edu.tr",
            "title": "Karanlık Oda ve Analog Baskı Atölyesi",
            "description": "35mm film banyosu ve temel pozlama teknikleri üzerine uygulamalı çalışma.",
            "event_type": "workshop",
            "starts_at": now + timedelta(days=7, hours=2),
            "ends_at": now + timedelta(days=7, hours=5),
            "location": "SDKM Fotoğraf Stüdyosu",
            "visibility": "public",
        },
        {
            "key": "ent_lecture",
            "club": "entrepreneurship",
            "creator": "selin.ozturk@itu.edu.tr",
            "title": "ITU Founders Fireside Chat",
            "description": "Q&A with ITU alumni founders on building early-stage B2B SaaS products.",
            "event_type": "lecture",
            "starts_at": now + timedelta(days=8, hours=3),
            "ends_at": now + timedelta(days=8, hours=5),
            "location": "İTÜ Çekirdek Konferans Salonu",
            "visibility": "public",
        },
        {
            "key": "sailing_social",
            "club": "sailing",
            "creator": "mert.arslan@itu.edu.tr",
            "title": "Hafta Sonu Boğaz Antrenmanı ve Tanışma",
            "description": "Yelken sporuna meraklı tüm İTÜ öğrencileri için temel tanıtım buluşması.",
            "event_type": "social",
            "starts_at": now + timedelta(days=9, hours=1),
            "ends_at": now + timedelta(days=9, hours=4),
            "location": "Kalamış Marina İskelesi",
            "visibility": "public",
        },
        # Past event (to test upcoming-only filtering)
        {
            "key": "ai_past_kickoff",
            "club": "ai",
            "creator": "elif.demir@itu.edu.tr",
            "title": "Güz Dönemi Açılış Toplantısı",
            "description": "Dönem başı tanışma ve ekip tanıtımı.",
            "event_type": "social",
            "starts_at": now - timedelta(days=10),
            "ends_at": now - timedelta(days=10) + timedelta(hours=2),
            "location": "SDKM Büyük Salon",
            "visibility": "public",
        },
    ]

    events_by_key: dict[str, Event] = {}
    for spec in event_specs:
        club = clubs_by_key[spec["club"]]
        existing = Event.query.filter_by(club_id=club.id, title=spec["title"]).first()
        if existing is not None:
            events_by_key[spec["key"]] = existing
            continue
        event = Event(
            club_id=club.id,
            created_by_id=users_by_email[spec["creator"]].id,
            title=spec["title"],
            description=spec["description"],
            event_type=spec["event_type"],
            starts_at=spec["starts_at"],
            ends_at=spec["ends_at"],
            location=spec["location"],
            visibility=spec["visibility"],
        )
        db.session.add(event)
        db.session.flush()
        events_by_key[spec["key"]] = event

    # 7. RSVPs (respecting FR-58: only members RSVP to member-only events)
    rsvp_specs = [
        ("ai_lecture", "elif.demir@itu.edu.tr", "going"),
        ("ai_lecture", "kerem.yilmaz@itu.edu.tr", "going"),
        ("ai_lecture", "ayse.sahin@itu.edu.tr", "going"),
        ("ai_lecture", "selin.ozturk@itu.edu.tr", "not_going"),
        ("ai_members_meeting", "elif.demir@itu.edu.tr", "going"),
        ("ai_members_meeting", "deniz.aksoy@itu.edu.tr", "going"),
        ("ai_members_meeting", "can.celik@itu.edu.tr", "not_going"),
        ("robotics_workshop", "kerem.yilmaz@itu.edu.tr", "going"),
        ("robotics_workshop", "mert.arslan@itu.edu.tr", "going"),
        ("robotics_workshop", "can.celik@itu.edu.tr", "going"),
        ("robotics_internal", "kerem.yilmaz@itu.edu.tr", "going"),
        ("robotics_internal", "elif.demir@itu.edu.tr", "going"),
        ("cevre_social", "zeynep.kaya@itu.edu.tr", "going"),
        ("cevre_social", "elif.demir@itu.edu.tr", "going"),
        ("isik_workshop", "can.celik@itu.edu.tr", "going"),
        ("isik_workshop", "ayse.sahin@itu.edu.tr", "going"),
        ("ent_lecture", "selin.ozturk@itu.edu.tr", "going"),
        ("sailing_social", "mert.arslan@itu.edu.tr", "going"),
        ("sailing_social", "deniz.aksoy@itu.edu.tr", "going"),
    ]
    for event_key, email, response in rsvp_specs:
        event = events_by_key[event_key]
        user = users_by_email[email]
        if db.session.get(RSVP, (user.id, event.id)) is None:
            db.session.add(RSVP(user_id=user.id, event_id=event.id, response=response))
    db.session.flush()

    # 8. Posts & PostMedia (staggered UTC timestamps for newest-first feed ordering)
    post_specs = [
        {
            "key": "post_ai_rag",
            "club": "ai",
            "author": "elif.demir@itu.edu.tr",
            "body": "Bu hafta MED A-101'de LLM & RAG seminerimizde buluşuyoruz! Katılım tüm İTÜ öğrencilerine açıktır.",
            "created_at": now - timedelta(hours=3),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/demo/image/upload/v1/clublibrary/posts/ai_rag_poster.jpg",
                    "public_id": "clublibrary/posts/ai_rag_poster",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_robotics_rover",
            "club": "robotics",
            "author": "kerem.yilmaz@itu.edu.tr",
            "body": "Our new autonomous rover passed its first outdoor navigation test on Ayazağa Campus!",
            "created_at": now - timedelta(hours=8),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/demo/image/upload/v1/clublibrary/posts/rover_test_1.jpg",
                    "public_id": "clublibrary/posts/rover_test_1",
                    "position": 0,
                },
                {
                    "media_type": "video",
                    "url": "https://res.cloudinary.com/demo/video/upload/v1/clublibrary/posts/rover_run.mp4",
                    "public_id": "clublibrary/posts/rover_run",
                    "position": 1,
                },
            ],
        },
        {
            "key": "post_cevre_golet",
            "club": "cevre",
            "author": "zeynep.kaya@itu.edu.tr",
            "body": "Gölet çevresi sıfır atık buluşmamız için kayıtlar açık. Termosunu kap gel!",
            "created_at": now - timedelta(days=1, hours=2),
            "media": [],
        },
        {
            "key": "post_isik_exhibition",
            "club": "isik",
            "author": "can.celik@itu.edu.tr",
            "body": "Güz dönemi kampüs fotoğraf sergimizden kareler. Haftaya karanlık oda atölyesinde görüşmek üzere!",
            "created_at": now - timedelta(days=2),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/demo/image/upload/v1/clublibrary/posts/isik_sergi.jpg",
                    "public_id": "clublibrary/posts/isik_sergi",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_ent_founders",
            "club": "entrepreneurship",
            "author": "selin.ozturk@itu.edu.tr",
            "body": "ITU Founders Fireside Chat is next week at İTÜ Çekirdek. Drop your questions in the comments!",
            "created_at": now - timedelta(days=3),
            "media": [],
        },
        {
            "key": "post_sailing_bosphorus",
            "club": "sailing",
            "author": "mert.arslan@itu.edu.tr",
            "body": "Rüzgar harika! Hafta sonu Kalamış antrenmanımız için kontenjan açıldı.",
            "created_at": now - timedelta(days=4),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/demo/image/upload/v1/clublibrary/posts/sailing_training.jpg",
                    "public_id": "clublibrary/posts/sailing_training",
                    "position": 0,
                }
            ],
        },
    ]

    posts_by_key: dict[str, Post] = {}
    for spec in post_specs:
        club = clubs_by_key[spec["club"]]
        existing = Post.query.filter_by(club_id=club.id, body=spec["body"]).first()
        if existing is not None:
            posts_by_key[spec["key"]] = existing
            continue
        post = Post(
            club_id=club.id,
            author_id=users_by_email[spec["author"]].id,
            body=spec["body"],
            created_at=spec["created_at"],
        )
        db.session.add(post)
        db.session.flush()
        for m in spec["media"]:
            db.session.add(
                PostMedia(
                    post_id=post.id,
                    media_type=m["media_type"],
                    url=m["url"],
                    public_id=m["public_id"],
                    position=m["position"],
                )
            )
        posts_by_key[spec["key"]] = post
    db.session.flush()

    # 9. Likes (varied counts per post so Discover "popular posts" ranking is meaningful)
    like_specs = [
        # post_robotics_rover: 6 likes (top popular)
        ("post_robotics_rover", "elif.demir@itu.edu.tr"),
        ("post_robotics_rover", "kerem.yilmaz@itu.edu.tr"),
        ("post_robotics_rover", "mert.arslan@itu.edu.tr"),
        ("post_robotics_rover", "zeynep.kaya@itu.edu.tr"),
        ("post_robotics_rover", "selin.ozturk@itu.edu.tr"),
        ("post_robotics_rover", "deniz.aksoy@itu.edu.tr"),
        # post_ai_rag: 4 likes
        ("post_ai_rag", "elif.demir@itu.edu.tr"),
        ("post_ai_rag", "kerem.yilmaz@itu.edu.tr"),
        ("post_ai_rag", "can.celik@itu.edu.tr"),
        ("post_ai_rag", "ayse.sahin@itu.edu.tr"),
        # post_sailing_bosphorus: 3 likes
        ("post_sailing_bosphorus", "mert.arslan@itu.edu.tr"),
        ("post_sailing_bosphorus", "ayse.sahin@itu.edu.tr"),
        ("post_sailing_bosphorus", "deniz.aksoy@itu.edu.tr"),
        # post_cevre_golet: 2 likes
        ("post_cevre_golet", "zeynep.kaya@itu.edu.tr"),
        ("post_cevre_golet", "elif.demir@itu.edu.tr"),
        # post_isik_exhibition: 1 like
        ("post_isik_exhibition", "ayse.sahin@itu.edu.tr"),
    ]
    for post_key, email in like_specs:
        post = posts_by_key[post_key]
        user = users_by_email[email]
        if db.session.get(Like, (user.id, post.id)) is None:
            db.session.add(Like(user_id=user.id, post_id=post.id))
    db.session.flush()

    # 10. Comments (staggered UTC timestamps for oldest-first display)
    comment_specs = [
        ("post_ai_rag", "can.celik@itu.edu.tr", "Sunum slaytları etkinlik sonrası paylaşılacak mı?", now - timedelta(hours=2, minutes=30)),
        ("post_ai_rag", "elif.demir@itu.edu.tr", "Evet! Etkinlikten sonra GitHub repomuzda paylaşacağız.", now - timedelta(hours=2)),
        ("post_ai_rag", "ayse.sahin@itu.edu.tr", "Harika görünüyor, mutlaka geliyorum!", now - timedelta(hours=1)),
        ("post_robotics_rover", "elif.demir@itu.edu.tr", "Congrats team, autonomous navigation looks super smooth!", now - timedelta(hours=6)),
        ("post_robotics_rover", "mert.arslan@itu.edu.tr", "Thanks! Next week we are integrating the new LiDAR mount.", now - timedelta(hours=5)),
        ("post_cevre_golet", "selin.ozturk@itu.edu.tr", "Termosumu hazırladım, Gölet'te görüşürüz!", now - timedelta(hours=20)),
        ("post_ent_founders", "deniz.aksoy@itu.edu.tr", "Will there be a networking session after the Q&A?", now - timedelta(days=2, hours=12)),
    ]
    for post_key, email, body, created_at in comment_specs:
        post = posts_by_key[post_key]
        user = users_by_email[email]
        existing = Comment.query.filter_by(post_id=post.id, user_id=user.id, body=body).first()
        if existing is None:
            db.session.add(
                Comment(
                    post_id=post.id,
                    user_id=user.id,
                    body=body,
                    created_at=created_at,
                )
            )

    db.session.commit()

    return {
        "users": User.query.count(),
        "clubs": Club.query.count(),
        "memberships": Membership.query.count(),
        "membership_requests": MembershipRequest.query.count(),
        "follows": Follow.query.count(),
        "events": Event.query.count(),
        "rsvps": RSVP.query.count(),
        "posts": Post.query.count(),
        "post_media": PostMedia.query.count(),
        "likes": Like.query.count(),
        "comments": Comment.query.count(),
    }


def main() -> None:
    app = create_app()
    with app.app_context():
        counts = seed_database()

    print("Clublibrary seed completed successfully:")
    for table, count in counts.items():
        print(f"  - {table}: {count}")
    print(f"\nDemo accounts (password: {DEMO_PASSWORD}):")
    print("  - Platform Admin : admin@itu.edu.tr")
    print("  - AI Captain     : elif.demir@itu.edu.tr")
    print("  - Robotics Capt. : kerem.yilmaz@itu.edu.tr")
    print("  - Student        : ayse.sahin@itu.edu.tr")


if __name__ == "__main__":
    main()
