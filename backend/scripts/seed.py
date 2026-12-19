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
        if spec.get("photo_url") and not existing.photo_url:
            existing.photo_url = spec["photo_url"]
            existing.photo_public_id = spec.get("photo_public_id")
        desired_vis = spec.get("club_visibility")
        if desired_vis and desired_vis != "clubs_and_roles" and existing.club_visibility == "clubs_and_roles":
            existing.club_visibility = desired_vis
        return existing, False

    user = User(
        email=email,
        password_hash=password_hash,
        name=spec["name"],
        department=spec.get("department"),
        study_year=spec.get("study_year"),
        interests=spec.get("interests"),
        photo_url=spec.get("photo_url"),
        photo_public_id=spec.get("photo_public_id"),
        is_verified=spec.get("is_verified", True),
        is_admin=spec.get("is_admin", False),
        club_visibility=spec.get("club_visibility", "clubs_and_roles"),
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
        if spec.get("logo_url") and not existing.logo_url:
            existing.logo_url = spec["logo_url"]
            existing.logo_public_id = spec.get("logo_public_id")
        return existing, False

    club = Club(
        name=spec["name"],
        kind=spec["kind"],
        category=spec["category"],
        description=spec.get("description"),
        logo_url=spec.get("logo_url"),
        logo_public_id=spec.get("logo_public_id"),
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

    # 1. Users (1 Platform Admin + 23 verified ITU students + 1 unverified student)
    user_specs = [
        {
            "email": "admin@itu.edu.tr",
            "name": "Clublibrary Admin",
            "department": "Student Affairs",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796971755/clublibrary/seed/profiles/admin.jpg",
            "photo_public_id": "clublibrary/seed/profiles/admin",
            "is_verified": True,
            "is_admin": True,
        },
        {
            "email": "elif.demir@itu.edu.tr",
            "name": "Elif Demir",
            "department": "Computer Engineering",
            "study_year": 3,
            "interests": "Artificial Intelligence, Robotics, Open Source",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796971759/clublibrary/seed/profiles/elif_demir.jpg",
            "photo_public_id": "clublibrary/seed/profiles/elif_demir",
        },
        {
            "email": "kerem.yilmaz@itu.edu.tr",
            "name": "Kerem Yılmaz",
            "department": "Electronics and Communication Engineering",
            "study_year": 4,
            "interests": "Embedded Systems, Drones, Signal Processing",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796971760/clublibrary/seed/profiles/kerem_yilmaz.jpg",
            "photo_public_id": "clublibrary/seed/profiles/kerem_yilmaz",
        },
        {
            "email": "zeynep.kaya@itu.edu.tr",
            "name": "Zeynep Kaya",
            "department": "Environmental Engineering",
            "study_year": 2,
            "interests": "Sustainability, Climate Action, Photography",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797008719/clublibrary/seed/profiles/zeynep_kaya.jpg",
            "photo_public_id": "clublibrary/seed/profiles/zeynep_kaya",
            "club_visibility": "clubs_only",
        },
        {
            "email": "mert.arslan@itu.edu.tr",
            "name": "Mert Arslan",
            "department": "Mechanical Engineering",
            "study_year": 3,
            "interests": "Autonomous Vehicles, Sailing, CAD",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797008717/clublibrary/seed/profiles/mert_arslan.jpg",
            "photo_public_id": "clublibrary/seed/profiles/mert_arslan",
            "club_visibility": "clubs_only",
        },
        {
            "email": "selin.ozturk@itu.edu.tr",
            "name": "Selin Öztürk",
            "department": "Industrial Engineering",
            "study_year": 2,
            "interests": "Entrepreneurship, Product Management, Startups",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797008718/clublibrary/seed/profiles/selin_ozturk.jpg",
            "photo_public_id": "clublibrary/seed/profiles/selin_ozturk",
        },
        {
            "email": "can.celik@itu.edu.tr",
            "name": "Can Çelik",
            "department": "Physics Engineering",
            "study_year": 4,
            "interests": "Quantum Computing, Photography, Music",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796971757/clublibrary/seed/profiles/can_celik.jpg",
            "photo_public_id": "clublibrary/seed/profiles/can_celik",
        },
        {
            "email": "ayse.sahin@itu.edu.tr",
            "name": "Ayşe Şahin",
            "department": "Architecture",
            "study_year": 1,
            "interests": "Photography, Urban Design, Sailing",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797008716/clublibrary/seed/profiles/ayse_sahin.jpg",
            "photo_public_id": "clublibrary/seed/profiles/ayse_sahin",
            "club_visibility": "hidden",
        },
        {
            "email": "deniz.aksoy@itu.edu.tr",
            "name": "Deniz Aksoy",
            "department": "Aeronautical Engineering",
            "study_year": 3,
            "interests": "Rocketry, AI, Startups",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797026313/clublibrary/seed/profiles/deniz_aksoy.jpg",
            "photo_public_id": "clublibrary/seed/profiles/deniz_aksoy",
            "club_visibility": "hidden",
        },
        {
            "email": "baris.tunc@itu.edu.tr",
            "name": "Barış Tunç",
            "department": "Control and Automation Engineering",
            "study_year": 4,
            "interests": "Electric Vehicles, Power Electronics, Telemetry",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797026311/clublibrary/seed/profiles/baris_tunc.jpg",
            "photo_public_id": "clublibrary/seed/profiles/baris_tunc",
            "club_visibility": "clubs_and_roles",
        },
        {
            "email": "defne.karaca@itu.edu.tr",
            "name": "Defne Karaca",
            "department": "Landscape Architecture",
            "study_year": 2,
            "interests": "Jazz, Violin, Urban Sketching, Sustainability",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797026312/clublibrary/seed/profiles/defne_karaca.jpg",
            "photo_public_id": "clublibrary/seed/profiles/defne_karaca",
            "club_visibility": "clubs_only",
        },
        {
            "email": "emre.yildiz@itu.edu.tr",
            "name": "Emre Yıldız",
            "department": "Naval Architecture and Marine Engineering",
            "study_year": 3,
            "interests": "Theatre, Literature, Sailing",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797026314/clublibrary/seed/profiles/emre_yildiz.jpg",
            "photo_public_id": "clublibrary/seed/profiles/emre_yildiz",
            "club_visibility": "clubs_and_roles",
        },
        {
            "email": "melis.aydin@itu.edu.tr",
            "name": "Melis Aydın",
            "department": "Chemical Engineering",
            "study_year": 4,
            "interests": "Career Mentoring, Biotechnology, Product Strategy",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796971760/clublibrary/seed/profiles/melis_aydin.jpg",
            "photo_public_id": "clublibrary/seed/profiles/melis_aydin",
            "club_visibility": "clubs_and_roles",
        },
        {
            "email": "arda.kilic@itu.edu.tr",
            "name": "Arda Kılıç",
            "department": "Mathematical Engineering",
            "study_year": 2,
            "interests": "Chess, Board Games, Algorithms",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796971756/clublibrary/seed/profiles/arda_kilic.jpg",
            "photo_public_id": "clublibrary/seed/profiles/arda_kilic",
            "club_visibility": "hidden",
        },
        {
            "email": "ece.polat@itu.edu.tr",
            "name": "Ece Polat",
            "department": "Civil Engineering",
            "study_year": 3,
            "interests": "Volunteering, Community Projects, Hiking",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796971758/clublibrary/seed/profiles/ece_polat.jpg",
            "photo_public_id": "clublibrary/seed/profiles/ece_polat",
            "club_visibility": "clubs_only",
        },
        {
            "email": "kaan.dogan@itu.edu.tr",
            "name": "Kaan Doğan",
            "department": "Astronautical Engineering",
            "study_year": 4,
            "interests": "UAVs, Avionics, Flight Control",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797026315/clublibrary/seed/profiles/kaan_dogan.jpg",
            "photo_public_id": "clublibrary/seed/profiles/kaan_dogan",
            "club_visibility": "clubs_and_roles",
        },
        {
            "email": "sude.koc@itu.edu.tr",
            "name": "Sude Koç",
            "department": "Textile Engineering",
            "study_year": 1,
            "interests": "Theatre, Cinema, Volunteering, Design",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797026316/clublibrary/seed/profiles/sude_koc.jpg",
            "photo_public_id": "clublibrary/seed/profiles/sude_koc",
            "club_visibility": "hidden",
        },
        {
            "email": "betul.akpinar@itu.edu.tr",
            "name": "Betül Akpınar",
            "department": "Molecular Biology and Genetics",
            "study_year": 3,
            "interests": "Biotechnology, Sustainability, Academic Research",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797026930/clublibrary/seed/profiles/betul_akpinar.jpg",
            "photo_public_id": "clublibrary/seed/profiles/betul_akpinar",
            "club_visibility": "clubs_and_roles",
        },
        {
            "email": "sumeyye.yildirim@itu.edu.tr",
            "name": "Sümeyye Yıldırım",
            "department": "Urban and Regional Planning",
            "study_year": 2,
            "interests": "Urban Design, Analog Photography, Volunteering",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797044042/clublibrary/seed/profiles/sumeyye_yildirim.jpg",
            "photo_public_id": "clublibrary/seed/profiles/sumeyye_yildirim",
            "club_visibility": "clubs_only",
        },
        {
            "email": "esra.karahan@itu.edu.tr",
            "name": "Esra Karahan",
            "department": "Management Engineering",
            "study_year": 4,
            "interests": "Product Strategy, Entrepreneurship, Career Mentoring",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797044039/clublibrary/seed/profiles/esra_karahan.jpg",
            "photo_public_id": "clublibrary/seed/profiles/esra_karahan",
            "club_visibility": "hidden",
        },
        {
            "email": "merve.ozkan@itu.edu.tr",
            "name": "Merve Özkan",
            "department": "Food Engineering",
            "study_year": 1,
            "interests": "Zero Waste, Community Projects, Classical Music",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797044041/clublibrary/seed/profiles/merve_ozkan.jpg",
            "photo_public_id": "clublibrary/seed/profiles/merve_ozkan",
            "club_visibility": "clubs_and_roles",
        },
        {
            "email": "yusuf.demirci@itu.edu.tr",
            "name": "Yusuf Demirci",
            "department": "Metallurgical and Materials Engineering",
            "study_year": 4,
            "interests": "Composites, Solar Vehicles, Chess",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797026932/clublibrary/seed/profiles/yusuf_demirci.jpg",
            "photo_public_id": "clublibrary/seed/profiles/yusuf_demirci",
            "club_visibility": "hidden",
        },
        {
            "email": "furkan.korkmaz@itu.edu.tr",
            "name": "Furkan Korkmaz",
            "department": "Geomatics Engineering",
            "study_year": 3,
            "interests": "GIS, Drones, Outdoor Photography, Hiking",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797026931/clublibrary/seed/profiles/furkan_korkmaz.jpg",
            "photo_public_id": "clublibrary/seed/profiles/furkan_korkmaz",
            "club_visibility": "hidden",
        },
        {
            "email": "ilayda.sen@itu.edu.tr",
            "name": "İlayda Şen",
            "department": "Economics",
            "study_year": 2,
            "interests": "Startups, Jazz, Theatre, Board Games",
            "photo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797044040/clublibrary/seed/profiles/ilayda_sen.jpg",
            "photo_public_id": "clublibrary/seed/profiles/ilayda_sen",
            "club_visibility": "clubs_only",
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

    # 2. Clubs & Project Teams (13 approved covering all 11 Discover categories, 3 pending, 1 rejected)
    club_specs = [
        {
            "key": "ai",
            "name": "İTÜ Yapay Zeka Kulübü",
            "kind": "club",
            "category": "technology",
            "description": "İTÜ öğrencileri için yapay zeka, makine öğrenmesi ve derin öğrenme seminerleri, atölyeleri ve yarışma ekipleri.",
            "logo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796998838/clublibrary/seed/logos/ai.jpg",
            "logo_public_id": "clublibrary/seed/logos/ai",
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
            "logo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796971752/clublibrary/seed/logos/robotics.jpg",
            "logo_public_id": "clublibrary/seed/logos/robotics",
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
            "logo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796971748/clublibrary/seed/logos/cevre.jpg",
            "logo_public_id": "clublibrary/seed/logos/cevre",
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
            "logo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796971750/clublibrary/seed/logos/isik.jpg",
            "logo_public_id": "clublibrary/seed/logos/isik",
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
            "logo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796971749/clublibrary/seed/logos/entrepreneurship.jpg",
            "logo_public_id": "clublibrary/seed/logos/entrepreneurship",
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
            "logo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796971753/clublibrary/seed/logos/sailing.jpg",
            "logo_public_id": "clublibrary/seed/logos/sailing",
            "contact_info": "yelken@itu.edu.tr",
            "status": "approved",
            "requested_by": "mert.arslan@itu.edu.tr",
            "reviewed_by": "admin@itu.edu.tr",
            "reviewed_at": now - timedelta(days=18),
        },
        {
            "key": "solar_car",
            "name": "ITU Solar Car Team",
            "kind": "project_team",
            "category": "engineering",
            "description": "Student engineering team designing solar-powered electric vehicles, carbon composites, and custom telemetry systems.",
            "logo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796971754/clublibrary/seed/logos/solar_car.jpg",
            "logo_public_id": "clublibrary/seed/logos/solar_car",
            "contact_info": "solarcar@itu.edu.tr",
            "status": "approved",
            "requested_by": "baris.tunc@itu.edu.tr",
            "reviewed_by": "admin@itu.edu.tr",
            "reviewed_at": now - timedelta(days=17),
        },
        {
            "key": "uav",
            "name": "ITU Albatros UAV Team",
            "kind": "project_team",
            "category": "technology",
            "description": "Fixed-wing and VTOL autonomous unmanned aerial vehicle team building avionics and computer vision payloads.",
            "logo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796998854/clublibrary/seed/logos/uav.jpg",
            "logo_public_id": "clublibrary/seed/logos/uav",
            "contact_info": "albatros@itu.edu.tr",
            "status": "approved",
            "requested_by": "kaan.dogan@itu.edu.tr",
            "reviewed_by": "admin@itu.edu.tr",
            "reviewed_at": now - timedelta(days=16),
        },
        {
            "key": "jazz",
            "name": "İTÜ Caz ve Orkestra Topluluğu",
            "kind": "club",
            "category": "music",
            "description": "Maçka ve Ayazağa kampüslerinde canlı caz akşamları, oda orkestrası provaları ve enstrüman atölyeleri.",
            "logo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796971751/clublibrary/seed/logos/jazz.jpg",
            "logo_public_id": "clublibrary/seed/logos/jazz",
            "contact_info": "caz@itu.edu.tr",
            "status": "approved",
            "requested_by": "defne.karaca@itu.edu.tr",
            "reviewed_by": "admin@itu.edu.tr",
            "reviewed_at": now - timedelta(days=15),
        },
        {
            "key": "theatre",
            "name": "İTÜ Sahne ve Tiyatro Kulübü",
            "kind": "club",
            "category": "culture",
            "description": "Taşkışla ve Gümüşsuyu sahnelerinde dönemlik oyunlar, doğaçlama atölyeleri ve dramaturji okumaları.",
            "logo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796971755/clublibrary/seed/logos/theatre.jpg",
            "logo_public_id": "clublibrary/seed/logos/theatre",
            "contact_info": "tiyatro@itu.edu.tr",
            "status": "approved",
            "requested_by": "emre.yildiz@itu.edu.tr",
            "reviewed_by": "admin@itu.edu.tr",
            "reviewed_at": now - timedelta(days=14),
        },
        {
            "key": "social_impact",
            "name": "İTÜ Sosyal Sorumluluk ve Gönüllülük Kulübü",
            "kind": "club",
            "category": "social",
            "description": "Köy okulu kütüphaneleri, kan bağışı kampanyaları ve eğitim eşitliği için gönüllü öğrenci projeleri.",
            "logo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796998850/clublibrary/seed/logos/social_impact.jpg",
            "logo_public_id": "clublibrary/seed/logos/social_impact",
            "contact_info": "gonullu@itu.edu.tr",
            "status": "approved",
            "requested_by": "ece.polat@itu.edu.tr",
            "reviewed_by": "admin@itu.edu.tr",
            "reviewed_at": now - timedelta(days=13),
        },
        {
            "key": "career",
            "name": "İTÜ Kariyer ve Gelişim Kulübü",
            "kind": "club",
            "category": "career",
            "description": "Mühendislik ve teknoloji kariyer zirveleri, teknik mülakat simülasyonları ve mezun mentorluk programları.",
            "logo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796998842/clublibrary/seed/logos/career.jpg",
            "logo_public_id": "clublibrary/seed/logos/career",
            "contact_info": "kariyer@itu.edu.tr",
            "status": "approved",
            "requested_by": "melis.aydin@itu.edu.tr",
            "reviewed_by": "admin@itu.edu.tr",
            "reviewed_at": now - timedelta(days=12),
        },
        {
            "key": "boardgames",
            "name": "İTÜ Strateji ve Kutu Oyunları Kulübü",
            "kind": "club",
            "category": "other",
            "description": "Haftalık blitz satranç turnuvaları, strateji kutu oyunu akşamları ve masaüstü rol yapma oturumları.",
            "logo_url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796998840/clublibrary/seed/logos/boardgames.jpg",
            "logo_public_id": "clublibrary/seed/logos/boardgames",
            "contact_info": "strateji@itu.edu.tr",
            "status": "approved",
            "requested_by": "arda.kilic@itu.edu.tr",
            "reviewed_by": "admin@itu.edu.tr",
            "reviewed_at": now - timedelta(days=11),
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
        ("ai", "arda.kilic@itu.edu.tr", "member"),
        # ITU Robotics Team
        ("robotics", "kerem.yilmaz@itu.edu.tr", "captain"),
        ("robotics", "mert.arslan@itu.edu.tr", "manager"),
        ("robotics", "elif.demir@itu.edu.tr", "member"),
        ("robotics", "baris.tunc@itu.edu.tr", "member"),
        # İTÜ Çevre ve Sürdürülebilirlik Kulübü
        ("cevre", "zeynep.kaya@itu.edu.tr", "captain"),
        ("cevre", "ayse.sahin@itu.edu.tr", "manager"),
        ("cevre", "selin.ozturk@itu.edu.tr", "member"),
        ("cevre", "defne.karaca@itu.edu.tr", "member"),
        # İTÜ Işık Fotoğrafçılık Kulübü
        ("isik", "can.celik@itu.edu.tr", "captain"),
        ("isik", "zeynep.kaya@itu.edu.tr", "manager"),
        ("isik", "ayse.sahin@itu.edu.tr", "member"),
        ("isik", "sude.koc@itu.edu.tr", "member"),
        # ITU Entrepreneurship Society
        ("entrepreneurship", "selin.ozturk@itu.edu.tr", "captain"),
        ("entrepreneurship", "deniz.aksoy@itu.edu.tr", "manager"),
        ("entrepreneurship", "elif.demir@itu.edu.tr", "member"),
        ("entrepreneurship", "melis.aydin@itu.edu.tr", "member"),
        # İTÜ Yelken Kulübü
        ("sailing", "mert.arslan@itu.edu.tr", "captain"),
        ("sailing", "emre.yildiz@itu.edu.tr", "manager"),
        ("sailing", "ayse.sahin@itu.edu.tr", "member"),
        # ITU Solar Car Team
        ("solar_car", "baris.tunc@itu.edu.tr", "captain"),
        ("solar_car", "mert.arslan@itu.edu.tr", "manager"),
        ("solar_car", "kaan.dogan@itu.edu.tr", "member"),
        ("solar_car", "melis.aydin@itu.edu.tr", "member"),
        # ITU Albatros UAV Team
        ("uav", "kaan.dogan@itu.edu.tr", "captain"),
        ("uav", "deniz.aksoy@itu.edu.tr", "manager"),
        ("uav", "kerem.yilmaz@itu.edu.tr", "member"),
        ("uav", "baris.tunc@itu.edu.tr", "member"),
        # İTÜ Caz ve Orkestra Topluluğu
        ("jazz", "defne.karaca@itu.edu.tr", "captain"),
        ("jazz", "can.celik@itu.edu.tr", "manager"),
        ("jazz", "sude.koc@itu.edu.tr", "member"),
        ("jazz", "ece.polat@itu.edu.tr", "member"),
        # İTÜ Sahne ve Tiyatro Kulübü
        ("theatre", "emre.yildiz@itu.edu.tr", "captain"),
        ("theatre", "sude.koc@itu.edu.tr", "manager"),
        ("theatre", "defne.karaca@itu.edu.tr", "member"),
        ("theatre", "ayse.sahin@itu.edu.tr", "member"),
        # İTÜ Sosyal Sorumluluk ve Gönüllülük Kulübü
        ("social_impact", "ece.polat@itu.edu.tr", "captain"),
        ("social_impact", "zeynep.kaya@itu.edu.tr", "manager"),
        ("social_impact", "sude.koc@itu.edu.tr", "member"),
        ("social_impact", "melis.aydin@itu.edu.tr", "member"),
        # İTÜ Kariyer ve Gelişim Kulübü
        ("career", "melis.aydin@itu.edu.tr", "captain"),
        ("career", "selin.ozturk@itu.edu.tr", "manager"),
        ("career", "baris.tunc@itu.edu.tr", "member"),
        ("career", "ece.polat@itu.edu.tr", "member"),
        # İTÜ Strateji ve Kutu Oyunları Kulübü
        ("boardgames", "arda.kilic@itu.edu.tr", "captain"),
        ("boardgames", "elif.demir@itu.edu.tr", "manager"),
        ("boardgames", "emre.yildiz@itu.edu.tr", "member"),
        ("boardgames", "kaan.dogan@itu.edu.tr", "member"),
        # Additional memberships for expanded student roster
        ("cevre", "betul.akpinar@itu.edu.tr", "member"),
        ("cevre", "merve.ozkan@itu.edu.tr", "member"),
        ("isik", "sumeyye.yildirim@itu.edu.tr", "member"),
        ("isik", "furkan.korkmaz@itu.edu.tr", "member"),
        ("entrepreneurship", "esra.karahan@itu.edu.tr", "member"),
        ("solar_car", "yusuf.demirci@itu.edu.tr", "member"),
        ("uav", "furkan.korkmaz@itu.edu.tr", "member"),
        ("jazz", "merve.ozkan@itu.edu.tr", "member"),
        ("jazz", "ilayda.sen@itu.edu.tr", "member"),
        ("theatre", "ilayda.sen@itu.edu.tr", "member"),
        ("social_impact", "sumeyye.yildirim@itu.edu.tr", "member"),
        ("social_impact", "merve.ozkan@itu.edu.tr", "member"),
        ("career", "betul.akpinar@itu.edu.tr", "member"),
        ("career", "esra.karahan@itu.edu.tr", "member"),
        ("boardgames", "yusuf.demirci@itu.edu.tr", "member"),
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
        ("solar_car", "elif.demir@itu.edu.tr", "pending", None),
        ("uav", "arda.kilic@itu.edu.tr", "pending", None),
        ("jazz", "emre.yildiz@itu.edu.tr", "pending", None),
        ("career", "can.celik@itu.edu.tr", "rejected", "melis.aydin@itu.edu.tr"),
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
        ("ai", "melis.aydin@itu.edu.tr"),
        ("robotics", "can.celik@itu.edu.tr"),
        ("robotics", "selin.ozturk@itu.edu.tr"),
        ("robotics", "kaan.dogan@itu.edu.tr"),
        ("cevre", "elif.demir@itu.edu.tr"),
        ("cevre", "mert.arslan@itu.edu.tr"),
        ("cevre", "ece.polat@itu.edu.tr"),
        ("isik", "elif.demir@itu.edu.tr"),
        ("isik", "defne.karaca@itu.edu.tr"),
        ("entrepreneurship", "kerem.yilmaz@itu.edu.tr"),
        ("entrepreneurship", "baris.tunc@itu.edu.tr"),
        ("sailing", "elif.demir@itu.edu.tr"),
        ("sailing", "deniz.aksoy@itu.edu.tr"),
        ("solar_car", "kerem.yilmaz@itu.edu.tr"),
        ("solar_car", "zeynep.kaya@itu.edu.tr"),
        ("uav", "elif.demir@itu.edu.tr"),
        ("uav", "mert.arslan@itu.edu.tr"),
        ("jazz", "elif.demir@itu.edu.tr"),
        ("jazz", "ayse.sahin@itu.edu.tr"),
        ("theatre", "selin.ozturk@itu.edu.tr"),
        ("theatre", "zeynep.kaya@itu.edu.tr"),
        ("social_impact", "ayse.sahin@itu.edu.tr"),
        ("social_impact", "emre.yildiz@itu.edu.tr"),
        ("career", "elif.demir@itu.edu.tr"),
        ("career", "arda.kilic@itu.edu.tr"),
        ("boardgames", "deniz.aksoy@itu.edu.tr"),
        ("boardgames", "sude.koc@itu.edu.tr"),
        ("ai", "betul.akpinar@itu.edu.tr"),
        ("ai", "esra.karahan@itu.edu.tr"),
        ("social_impact", "betul.akpinar@itu.edu.tr"),
        ("cevre", "sumeyye.yildirim@itu.edu.tr"),
        ("theatre", "sumeyye.yildirim@itu.edu.tr"),
        ("jazz", "esra.karahan@itu.edu.tr"),
        ("isik", "merve.ozkan@itu.edu.tr"),
        ("boardgames", "merve.ozkan@itu.edu.tr"),
        ("robotics", "yusuf.demirci@itu.edu.tr"),
        ("uav", "yusuf.demirci@itu.edu.tr"),
        ("robotics", "furkan.korkmaz@itu.edu.tr"),
        ("sailing", "furkan.korkmaz@itu.edu.tr"),
        ("entrepreneurship", "ilayda.sen@itu.edu.tr"),
        ("boardgames", "ilayda.sen@itu.edu.tr"),
    ]
    for club_key, email in follow_specs:
        club = clubs_by_key[club_key]
        user = users_by_email[email]
        if db.session.get(Follow, (user.id, club.id)) is None:
            db.session.add(Follow(user_id=user.id, club_id=club.id))
    db.session.flush()

    # Events start at set Istanbul times (UTC+3) on days counted from today, so they read like real
    # ones whenever the script runs; past events keep their place before now
    today_utc = now.replace(hour=0, minute=0, second=0, microsecond=0)

    def istanbul(days: int, hour: int, minute: int = 0):
        return today_utc + timedelta(days=days, hours=hour - 3, minutes=minute)

    # 6. Events (22 here: 15 upcoming public, 4 upcoming members-only, 3 past public; UTC; 26 more below)
    event_specs = [
        {
            "key": "ai_lecture",
            "club": "ai",
            "creator": "elif.demir@itu.edu.tr",
            "title": "LLM Uygulamaları ve RAG Mimarisi Semineri",
            "description": "Üretken yapay zeka sistemlerinin üretim ortamında kurulumu üzerine açık seminer.",
            "event_type": "lecture",
            "starts_at": istanbul(3, 14),
            "ends_at": istanbul(3, 14) + timedelta(hours=2),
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
            "starts_at": istanbul(5, 16),
            "ends_at": istanbul(5, 16) + timedelta(hours=2),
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
            "starts_at": istanbul(4, 11),
            "ends_at": istanbul(4, 11) + timedelta(hours=3),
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
            "starts_at": istanbul(6, 14),
            "ends_at": istanbul(6, 14) + timedelta(hours=3),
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
            "starts_at": istanbul(2, 17),
            "ends_at": istanbul(2, 17) + timedelta(hours=2),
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
            "starts_at": istanbul(7, 14),
            "ends_at": istanbul(7, 14) + timedelta(hours=3),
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
            "starts_at": istanbul(8, 16),
            "ends_at": istanbul(8, 16) + timedelta(hours=2),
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
            "starts_at": istanbul(9, 11),
            "ends_at": istanbul(9, 11) + timedelta(hours=3),
            "location": "Kalamış Marina İskelesi",
            "visibility": "public",
        },
        {
            "key": "solar_lecture",
            "club": "solar_car",
            "creator": "baris.tunc@itu.edu.tr",
            "title": "Güneş Arabalarında Kompozit Şasi ve Aerodinamik",
            "description": "ARIBA XI aracının karbon fiber üretim süreci ve rüzgar tüneli sonuçları üzerine teknik söyleşi.",
            "event_type": "lecture",
            "starts_at": istanbul(5, 19),
            "ends_at": istanbul(5, 19) + timedelta(hours=2),
            "location": "Gümüşsuyu Makina Fakültesi Amfi",
            "visibility": "public",
        },
        {
            "key": "solar_internal",
            "club": "solar_car",
            "creator": "baris.tunc@itu.edu.tr",
            "title": "Battery Pack BMS Bench Test",
            "description": "Members-only cell balancing, thermal sensor verification, and CAN-bus telemetry check.",
            "event_type": "meeting",
            "starts_at": istanbul(7, 19),
            "ends_at": istanbul(7, 19) + timedelta(hours=3),
            "location": "Ayazağa Güneş Arabası Atölyesi",
            "visibility": "members",
        },
        {
            "key": "uav_workshop",
            "club": "uav",
            "creator": "kaan.dogan@itu.edu.tr",
            "title": "PX4 Autopilot & Telemetry Ground Station Workshop",
            "description": "Hands-on SITL flight simulation, mission planning in QGroundControl, and MAVLink scripting.",
            "event_type": "workshop",
            "starts_at": istanbul(6, 17),
            "ends_at": istanbul(6, 17) + timedelta(hours=3),
            "location": "Uçak ve Uzay Bilimleri Lab 204",
            "visibility": "public",
        },
        {
            "key": "uav_internal",
            "club": "uav",
            "creator": "deniz.aksoy@itu.edu.tr",
            "title": "Pre-Flight Range Check & Wing Load Test",
            "description": "Members-only structural load verification and RC failsafe testing prior to weekend flight.",
            "event_type": "workshop",
            "starts_at": istanbul(10, 14),
            "ends_at": istanbul(10, 14) + timedelta(hours=3),
            "location": "Ayazağa Stadyum Sahası",
            "visibility": "members",
        },
        {
            "key": "jazz_social",
            "club": "jazz",
            "creator": "defne.karaca@itu.edu.tr",
            "title": "Maçka Bahçe Akşamı: Canlı Caz Dinletisi",
            "description": "Açık hava caz performansı ve doğaçlama jam session. Tüm kampüse açık!",
            "event_type": "social",
            "starts_at": istanbul(4, 20),
            "ends_at": istanbul(4, 20) + timedelta(hours=2),
            "location": "Maçka Kampüsü Bahçesi",
            "visibility": "public",
        },
        {
            "key": "theatre_workshop",
            "club": "theatre",
            "creator": "emre.yildiz@itu.edu.tr",
            "title": "Doğaçlama Tiyatro ve Sahne Nefesi Atölyesi",
            "description": "Sahne korkusunu aşma, beden dili ve grup doğaçlaması üzerine başlangıç seviyesi çalışma.",
            "event_type": "workshop",
            "starts_at": istanbul(10, 18),
            "ends_at": istanbul(10, 18) + timedelta(hours=2),
            "location": "Taşkışla 109 Nolu Salon",
            "visibility": "public",
        },
        {
            "key": "social_meeting",
            "club": "social_impact",
            "creator": "ece.polat@itu.edu.tr",
            "title": "Köy Okulu Kütüphanesi Kitap Toplama Koordinasyonu",
            "description": "Bağış stantlarının nöbet planlaması ve gönderim kolilerinin hazırlanması toplantısı.",
            "event_type": "meeting",
            "starts_at": istanbul(3, 19),
            "ends_at": istanbul(3, 19) + timedelta(hours=2),
            "location": "MED B-204",
            "visibility": "public",
        },
        {
            "key": "career_lecture",
            "club": "career",
            "creator": "melis.aydin@itu.edu.tr",
            "title": "İTÜ Mühendislik ve Teknoloji Kariyer Zirvesi '26",
            "description": "Sektör liderleriyle paneller, CV geri bildirim masaları ve staj ağ kurma oturumu.",
            "event_type": "lecture",
            "starts_at": istanbul(12, 14),
            "ends_at": istanbul(12, 14) + timedelta(hours=5),
            "location": "Süleyman Demirel Kültür Merkezi",
            "visibility": "public",
        },
        {
            "key": "boardgames_social",
            "club": "boardgames",
            "creator": "arda.kilic@itu.edu.tr",
            "title": "Ayazağa Gece Kutu Oyunu ve Blitz Satranç Turnuvası",
            "description": "5+0 satranç eşleşmeleri ve Catan, Wingspan, Terraforming Mars masaları!",
            "event_type": "social",
            "starts_at": istanbul(11, 19),
            "ends_at": istanbul(11, 19) + timedelta(hours=3),
            "location": "Ayazağa Öğrenci Merkezi 2. Kat",
            "visibility": "public",
        },
        {
            "key": "ai_vision_workshop",
            "club": "ai",
            "creator": "elif.demir@itu.edu.tr",
            "title": "PyTorch ile Bilgisayarlı Görü Uygulamaları",
            "description": "Sıfırdan nesne tespiti ve görüntü sınıflandırma modeli eğitimi.",
            "event_type": "workshop",
            "starts_at": istanbul(13, 16),
            "ends_at": istanbul(13, 16) + timedelta(hours=3),
            "location": "BBF Amfi 1",
            "visibility": "public",
        },
        {
            "key": "ent_pitch_meeting",
            "club": "entrepreneurship",
            "creator": "selin.ozturk@itu.edu.tr",
            "title": "Campus Startup Pitch Night — Open Mic",
            "description": "3-minute student pitches with live feedback from İTÜ Çekirdek mentors.",
            "event_type": "meeting",
            "starts_at": istanbul(14, 17),
            "ends_at": istanbul(14, 17) + timedelta(hours=2),
            "location": "İTÜ Çekirdek Açık Alan",
            "visibility": "public",
        },
        # Past events (to test upcoming-only filtering and club past-events tab)
        {
            "key": "ai_past_kickoff",
            "club": "ai",
            "creator": "elif.demir@itu.edu.tr",
            "title": "Güz Dönemi Açılış Toplantısı",
            "description": "Dönem başı tanışma ve ekip tanıtımı.",
            "event_type": "social",
            "starts_at": istanbul(-10, 18),
            "ends_at": istanbul(-10, 18) + timedelta(hours=2),
            "location": "SDKM Büyük Salon",
            "visibility": "public",
        },
        {
            "key": "jazz_past_concert",
            "club": "jazz",
            "creator": "defne.karaca@itu.edu.tr",
            "title": "Kış Dönemi Oda Müziği ve Caz Gecesi",
            "description": "İTÜ Caz Topluluğu ve konuk müzisyenlerin kış konseri.",
            "event_type": "social",
            "starts_at": istanbul(-14, 18),
            "ends_at": istanbul(-14, 18) + timedelta(hours=3),
            "location": "SDKM Konser Salonu",
            "visibility": "public",
        },
        {
            "key": "career_past_cv",
            "club": "career",
            "creator": "melis.aydin@itu.edu.tr",
            "title": "CV İnceleme ve Teknik Mülakat Hazırlık Günü",
            "description": "Mezun mühendislerle birebir özgeçmiş değerlendirme ve mock interview oturumları.",
            "event_type": "workshop",
            "starts_at": istanbul(-7, 18),
            "ends_at": istanbul(-7, 18) + timedelta(hours=4),
            "location": "MED A-202",
            "visibility": "public",
        },
    ]

    # More upcoming events, spread over the next eight weeks, so the calendar and Discover look
    # lived in. Times are Istanbul times (UTC+3) on days counted from today.
    def extra(key, club, creator, title, description, event_type, days, hour, minute, hours, location, visibility="public"):
        start = istanbul(days, hour, minute)
        return {
            "key": key,
            "club": club,
            "creator": creator,
            "title": title,
            "description": description,
            "event_type": event_type,
            "starts_at": start,
            "ends_at": start + timedelta(hours=hours),
            "location": location,
            "visibility": visibility,
        }

    event_specs += [
        extra("ai_kaggle", "ai", "elif.demir@itu.edu.tr", "Kaggle Takımları Kuruluyor",
              "Bahar dönemi Kaggle yarışmaları için takım eşleştirmesi ve yarışma tanıtımı.",
              "meeting", 1, 18, 0, 2, "MED A-103, Ayazağa Kampüsü"),
        extra("career_photo", "career", "melis.aydin@itu.edu.tr", "Ücretsiz LinkedIn Profil Fotoğrafı Çekimi",
              "Profesyonel fotoğrafçımızla CV ve LinkedIn için vesikalık çekim. Sıra sistemi uygulanacaktır.",
              "social", 1, 12, 30, 3, "Ayazağa Öğrenci Merkezi Fuaye"),
        extra("robotics_arduino", "robotics", "kerem.yilmaz@itu.edu.tr", "Arduino'ya Giriş: Sensörler ve Motorlar",
              "Hiç deneyimi olmayanlar için uygulamalı atölye. Kitler kulüp tarafından sağlanır.",
              "workshop", 2, 14, 0, 3, "EEB 1302"),
        extra("jazz_jam", "jazz", "defne.karaca@itu.edu.tr", "Akşam Jam Session",
              "Enstrümanını al gel! Herkese açık doğaçlama caz akşamı.",
              "social", 3, 20, 0, 3, "Maçka Kampüsü Kafeterya"),
        extra("sailing_safety", "sailing", "mert.arslan@itu.edu.tr", "Kış Sezonu Deniz Güvenliği Eğitimi",
              "Soğuk havada yelken, can yeleği ve temel kurtarma teknikleri üzerine eğitim.",
              "lecture", 4, 11, 0, 2, "İTÜ Denizcilik Fakültesi, Tuzla"),
        extra("boardgames_catan", "boardgames", "arda.kilic@itu.edu.tr", "Catan Turnuvası Ön Elemeleri",
              "Dört kişilik masalarda ön eleme turları. Kazananlar final masasına kalır.",
              "social", 5, 18, 30, 3, "Ayazağa Öğrenci Merkezi 2. Kat"),
        extra("ent_pitch_deck", "entrepreneurship", "selin.ozturk@itu.edu.tr", "Yatırımcıya Sunum Nasıl Hazırlanır?",
              "Melek yatırımcılarla iyi bir pitch deck'in on slaytı üzerine konuşma.",
              "lecture", 6, 17, 0, 2, "İTÜ Çekirdek Konferans Salonu"),
        extra("isik_sunset", "isik", "can.celik@itu.edu.tr", "Gün Batımı Fotoğraf Yürüyüşü",
              "Gölet çevresinde altın saat çekimi. Telefon kamerası da yeterli.",
              "social", 7, 15, 30, 2, "İTÜ Gölet"),
        extra("social_stationery", "social_impact", "ece.polat@itu.edu.tr", "Köy Okulları Kırtasiye Kampanyası Paketleme",
              "Toplanan kırtasiye malzemelerini okul okul paketliyoruz. Gönüllülere ihtiyacımız var!",
              "meeting", 8, 13, 0, 3, "Mustafa İnan Kütüphanesi Önü"),
        extra("theatre_reading", "theatre", "emre.yildiz@itu.edu.tr", "Kış Oyunu Okuma Provası",
              "Yeni oyunun ilk masa başı okuması. Sadece kulüp üyelerine açıktır.",
              "meeting", 8, 18, 0, 3, "Taşkışla 109 Nolu Salon", "members"),
        extra("ai_hackathon", "ai", "kerem.yilmaz@itu.edu.tr", "24 Saat Yapay Zeka Hackathon'u",
              "Üç-dört kişilik takımlarla 24 saatlik hackathon. Yemek ve GPU kredisi bizden.",
              "workshop", 10, 10, 0, 24, "Arı Teknokent Arı-1 Etkinlik Alanı"),
        extra("cevre_recycling", "cevre", "zeynep.kaya@itu.edu.tr", "Kampüs Atık Ayrıştırma Gönüllü Günü",
              "Fakülte binalarındaki geri dönüşüm kutularını birlikte düzenliyoruz.",
              "social", 12, 11, 0, 3, "Ayazağa Kampüsü Merkez Çim Alan"),
        extra("jazz_bigband", "jazz", "defne.karaca@itu.edu.tr", "Kış Konseri: İTÜ Big Band",
              "Dönemin büyük konseri. Swing klasikleri ve kulüp üyelerinin bestelerinden oluşan program.",
              "social", 14, 19, 30, 2, "SDKM Konser Salonu"),
        extra("uav_planning", "uav", "kaan.dogan@itu.edu.tr", "Kış Uçuş Testleri Planlama",
              "Ocak ayı test uçuşlarının takvimi ve görev dağılımı.",
              "meeting", 15, 10, 0, 2, "Uçak ve Uzay Bilimleri Fakültesi Lab 204", "members"),
        extra("boardgames_marathon", "boardgames", "elif.demir@itu.edu.tr", "Kutu Oyunu Maratonu",
              "Sekiz saat boyunca 40'tan fazla oyun. Gel, öğren, oyna.",
              "social", 17, 14, 0, 8, "Ayazağa Öğrenci Merkezi 2. Kat"),
        extra("ai_study", "ai", "elif.demir@itu.edu.tr", "Final Haftası Birlikte Çalışma: Makine Öğrenmesi",
              "BLG 454E ve benzeri dersler için soru çözümü. Üst dönem öğrencileri yardımcı olacak.",
              "meeting", 19, 16, 0, 4, "Mustafa İnan Kütüphanesi Grup Çalışma Odası 3"),
        extra("career_internship", "career", "melis.aydin@itu.edu.tr", "Yaz Stajı Başvuruları Soru-Cevap",
              "Geçen yaz staj yapan öğrencilerle başvuru süreci, mülakatlar ve ipuçları.",
              "lecture", 20, 12, 30, 1, "MED A-202"),
        extra("robotics_lab", "robotics", "mert.arslan@itu.edu.tr", "Final Öncesi Laboratuvar Toplantısı",
              "Yarışma robotunun dönem sonu durumu ve tatil çalışma planı.",
              "meeting", 21, 17, 0, 2, "EEB 2104 Robotics Lab", "members"),
        extra("solar_camp", "solar_car", "baris.tunc@itu.edu.tr", "Kış Kampı Hazırlık Toplantısı",
              "Sömestr tatilindeki üretim kampı için bilgilendirme. Yeni üyeler de davetlidir.",
              "meeting", 23, 15, 0, 2, "Ayazağa Güneş Arabası Atölyesi"),
        extra("isik_exhibition", "isik", "can.celik@itu.edu.tr", "Kampüste Kış Fotoğrafları Sergisi Açılışı",
              "Üyelerimizin kampüste çektiği kış fotoğraflarından seçkiler.",
              "social", 27, 18, 0, 2, "SDKM Fuaye"),
        extra("ent_startup_weekend", "entrepreneurship", "deniz.aksoy@itu.edu.tr", "Startup Weekend Bilgilendirme",
              "Sömestrdeki Startup Weekend için takım kurma ve başvuru bilgilendirmesi.",
              "lecture", 30, 18, 0, 2, "İTÜ Çekirdek Açık Alan"),
        extra("theatre_improv_show", "theatre", "emre.yildiz@itu.edu.tr", "Doğaçlama Gösterisi: Finaller Bitti!",
              "Seyircinin önerileriyle kurulan sahneler. Giriş ücretsiz.",
              "social", 36, 20, 0, 2, "Taşkışla 109 Nolu Salon"),
        extra("sailing_camp", "sailing", "mert.arslan@itu.edu.tr", "Sömestr Yelken Kampı Tanıtımı",
              "Tatil kampının programı, ücreti ve kayıt koşulları.",
              "lecture", 38, 14, 0, 1, "Ayazağa Öğrenci Merkezi Konferans Salonu"),
        extra("cevre_hike", "cevre", "ayse.sahin@itu.edu.tr", "Belgrad Ormanı Doğa Yürüyüşü",
              "Yaklaşık 10 km'lik kolay parkur. Kampüsten servis kalkacak.",
              "social", 40, 9, 0, 6, "Belgrad Ormanı Neşetsuyu Girişi"),
        extra("uav_tryouts", "uav", "kaan.dogan@itu.edu.tr", "Teknofest Takım Seçmeleri",
              "Bahar döneminde Teknofest'e hazırlanacak alt takımlara katılmak isteyenler için seçmeler.",
              "meeting", 45, 13, 0, 3, "Uçak ve Uzay Bilimleri Fakültesi Amfi"),
        extra("ai_spring_fair", "ai", "elif.demir@itu.edu.tr", "Bahar Dönemi Tanışma ve Proje Fuarı",
              "Kulübün dönem projeleri stantlarda. Yeni üyelerle tanışma ve proje ekiplerine katılım.",
              "social", 56, 17, 0, 3, "MED Fuaye"),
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
        ("ai_lecture", "arda.kilic@itu.edu.tr", "going"),
        ("ai_members_meeting", "elif.demir@itu.edu.tr", "going"),
        ("ai_members_meeting", "deniz.aksoy@itu.edu.tr", "going"),
        ("ai_members_meeting", "can.celik@itu.edu.tr", "not_going"),
        ("robotics_workshop", "kerem.yilmaz@itu.edu.tr", "going"),
        ("robotics_workshop", "mert.arslan@itu.edu.tr", "going"),
        ("robotics_workshop", "can.celik@itu.edu.tr", "going"),
        ("robotics_workshop", "baris.tunc@itu.edu.tr", "going"),
        ("robotics_internal", "kerem.yilmaz@itu.edu.tr", "going"),
        ("robotics_internal", "elif.demir@itu.edu.tr", "going"),
        ("robotics_internal", "baris.tunc@itu.edu.tr", "going"),
        ("cevre_social", "zeynep.kaya@itu.edu.tr", "going"),
        ("cevre_social", "elif.demir@itu.edu.tr", "going"),
        ("cevre_social", "defne.karaca@itu.edu.tr", "going"),
        ("isik_workshop", "can.celik@itu.edu.tr", "going"),
        ("isik_workshop", "ayse.sahin@itu.edu.tr", "going"),
        ("isik_workshop", "sude.koc@itu.edu.tr", "going"),
        ("ent_lecture", "selin.ozturk@itu.edu.tr", "going"),
        ("ent_lecture", "melis.aydin@itu.edu.tr", "going"),
        ("sailing_social", "mert.arslan@itu.edu.tr", "going"),
        ("sailing_social", "deniz.aksoy@itu.edu.tr", "going"),
        ("sailing_social", "emre.yildiz@itu.edu.tr", "going"),
        ("solar_lecture", "baris.tunc@itu.edu.tr", "going"),
        ("solar_lecture", "mert.arslan@itu.edu.tr", "going"),
        ("solar_lecture", "kaan.dogan@itu.edu.tr", "going"),
        ("solar_internal", "baris.tunc@itu.edu.tr", "going"),
        ("solar_internal", "melis.aydin@itu.edu.tr", "going"),
        ("uav_workshop", "kaan.dogan@itu.edu.tr", "going"),
        ("uav_workshop", "deniz.aksoy@itu.edu.tr", "going"),
        ("uav_workshop", "kerem.yilmaz@itu.edu.tr", "going"),
        ("uav_internal", "kaan.dogan@itu.edu.tr", "going"),
        ("uav_internal", "baris.tunc@itu.edu.tr", "not_going"),
        ("jazz_social", "defne.karaca@itu.edu.tr", "going"),
        ("jazz_social", "can.celik@itu.edu.tr", "going"),
        ("jazz_social", "sude.koc@itu.edu.tr", "going"),
        ("jazz_social", "elif.demir@itu.edu.tr", "going"),
        ("theatre_workshop", "emre.yildiz@itu.edu.tr", "going"),
        ("theatre_workshop", "sude.koc@itu.edu.tr", "going"),
        ("theatre_workshop", "ayse.sahin@itu.edu.tr", "going"),
        ("social_meeting", "ece.polat@itu.edu.tr", "going"),
        ("social_meeting", "zeynep.kaya@itu.edu.tr", "going"),
        ("career_lecture", "melis.aydin@itu.edu.tr", "going"),
        ("career_lecture", "selin.ozturk@itu.edu.tr", "going"),
        ("career_lecture", "elif.demir@itu.edu.tr", "going"),
        ("career_lecture", "baris.tunc@itu.edu.tr", "going"),
        ("boardgames_social", "arda.kilic@itu.edu.tr", "going"),
        ("boardgames_social", "emre.yildiz@itu.edu.tr", "going"),
        ("boardgames_social", "kaan.dogan@itu.edu.tr", "going"),
        ("ai_vision_workshop", "elif.demir@itu.edu.tr", "going"),
        ("ai_vision_workshop", "arda.kilic@itu.edu.tr", "going"),
        ("ent_pitch_meeting", "selin.ozturk@itu.edu.tr", "going"),
        ("ent_pitch_meeting", "deniz.aksoy@itu.edu.tr", "going"),
        ("cevre_social", "betul.akpinar@itu.edu.tr", "going"),
        ("cevre_social", "merve.ozkan@itu.edu.tr", "going"),
        ("career_lecture", "betul.akpinar@itu.edu.tr", "going"),
        ("career_lecture", "esra.karahan@itu.edu.tr", "going"),
        ("isik_workshop", "sumeyye.yildirim@itu.edu.tr", "going"),
        ("isik_workshop", "furkan.korkmaz@itu.edu.tr", "going"),
        ("social_meeting", "sumeyye.yildirim@itu.edu.tr", "going"),
        ("ent_lecture", "esra.karahan@itu.edu.tr", "going"),
        ("jazz_social", "merve.ozkan@itu.edu.tr", "going"),
        ("jazz_social", "ilayda.sen@itu.edu.tr", "going"),
        ("solar_lecture", "yusuf.demirci@itu.edu.tr", "going"),
        ("solar_internal", "yusuf.demirci@itu.edu.tr", "going"),
        ("boardgames_social", "yusuf.demirci@itu.edu.tr", "going"),
        ("uav_workshop", "furkan.korkmaz@itu.edu.tr", "going"),
        ("uav_internal", "furkan.korkmaz@itu.edu.tr", "going"),
        ("theatre_workshop", "ilayda.sen@itu.edu.tr", "going"),
        ("ent_pitch_meeting", "ilayda.sen@itu.edu.tr", "going"),
    ]
    rsvp_specs += [
        # The demo student went to the three past events too, so her month has a story ("Wrapped")
        ("ai_past_kickoff", "elif.demir@itu.edu.tr", "going"),
        ("jazz_past_concert", "elif.demir@itu.edu.tr", "going"),
        ("career_past_cv", "elif.demir@itu.edu.tr", "going"),
        ("ai_kaggle", "elif.demir@itu.edu.tr", "going"),
        ("ai_kaggle", "kerem.yilmaz@itu.edu.tr", "going"),
        ("ai_kaggle", "arda.kilic@itu.edu.tr", "going"),
        ("career_photo", "melis.aydin@itu.edu.tr", "going"),
        ("career_photo", "ayse.sahin@itu.edu.tr", "going"),
        ("robotics_arduino", "elif.demir@itu.edu.tr", "going"),
        ("robotics_arduino", "baris.tunc@itu.edu.tr", "going"),
        ("robotics_arduino", "mert.arslan@itu.edu.tr", "going"),
        ("jazz_jam", "elif.demir@itu.edu.tr", "not_going"),
        ("jazz_jam", "defne.karaca@itu.edu.tr", "going"),
        ("jazz_jam", "can.celik@itu.edu.tr", "going"),
        ("boardgames_catan", "elif.demir@itu.edu.tr", "going"),
        ("boardgames_catan", "arda.kilic@itu.edu.tr", "going"),
        ("boardgames_catan", "yusuf.demirci@itu.edu.tr", "going"),
        ("ent_pitch_deck", "selin.ozturk@itu.edu.tr", "going"),
        ("ent_pitch_deck", "ilayda.sen@itu.edu.tr", "going"),
        ("isik_sunset", "elif.demir@itu.edu.tr", "going"),
        ("isik_sunset", "can.celik@itu.edu.tr", "going"),
        ("isik_sunset", "zeynep.kaya@itu.edu.tr", "going"),
        ("social_stationery", "ece.polat@itu.edu.tr", "going"),
        ("social_stationery", "zeynep.kaya@itu.edu.tr", "going"),
        ("theatre_reading", "emre.yildiz@itu.edu.tr", "going"),
        ("theatre_reading", "sude.koc@itu.edu.tr", "going"),
        ("ai_hackathon", "elif.demir@itu.edu.tr", "going"),
        ("ai_hackathon", "kerem.yilmaz@itu.edu.tr", "going"),
        ("ai_hackathon", "can.celik@itu.edu.tr", "going"),
        ("ai_hackathon", "ayse.sahin@itu.edu.tr", "going"),
        ("ai_hackathon", "deniz.aksoy@itu.edu.tr", "not_going"),
        ("cevre_recycling", "zeynep.kaya@itu.edu.tr", "going"),
        ("cevre_recycling", "ayse.sahin@itu.edu.tr", "going"),
        ("jazz_bigband", "elif.demir@itu.edu.tr", "going"),
        ("jazz_bigband", "defne.karaca@itu.edu.tr", "going"),
        ("jazz_bigband", "melis.aydin@itu.edu.tr", "going"),
        ("jazz_bigband", "selin.ozturk@itu.edu.tr", "going"),
        ("uav_planning", "kaan.dogan@itu.edu.tr", "going"),
        ("uav_planning", "deniz.aksoy@itu.edu.tr", "going"),
        ("boardgames_marathon", "elif.demir@itu.edu.tr", "going"),
        ("boardgames_marathon", "arda.kilic@itu.edu.tr", "going"),
        ("ai_study", "elif.demir@itu.edu.tr", "going"),
        ("ai_study", "kerem.yilmaz@itu.edu.tr", "going"),
        ("career_internship", "melis.aydin@itu.edu.tr", "going"),
        ("career_internship", "selin.ozturk@itu.edu.tr", "going"),
        ("robotics_lab", "kerem.yilmaz@itu.edu.tr", "going"),
        ("robotics_lab", "mert.arslan@itu.edu.tr", "going"),
        ("solar_camp", "baris.tunc@itu.edu.tr", "going"),
        ("isik_exhibition", "can.celik@itu.edu.tr", "going"),
        ("ent_startup_weekend", "elif.demir@itu.edu.tr", "going"),
        ("ent_startup_weekend", "selin.ozturk@itu.edu.tr", "going"),
        ("theatre_improv_show", "emre.yildiz@itu.edu.tr", "going"),
        ("cevre_hike", "zeynep.kaya@itu.edu.tr", "going"),
        ("uav_tryouts", "kaan.dogan@itu.edu.tr", "going"),
        ("ai_spring_fair", "elif.demir@itu.edu.tr", "going"),
    ]
    for event_key, email, response in rsvp_specs:
        event = events_by_key[event_key]
        user = users_by_email[email]
        if db.session.get(RSVP, (user.id, event.id)) is None:
            db.session.add(RSVP(user_id=user.id, event_id=event.id, response=response))
    db.session.flush()

    # 8. Posts & PostMedia (58 posts across all 13 approved clubs, incl. 20 carousels; UTC)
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
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796998864/clublibrary/seed/posts/post_ai_rag.jpg",
                    "public_id": "clublibrary/seed/posts/post_ai_rag",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797637789/clublibrary/seed/posts/post_ai_rag_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_ai_rag_2",
                    "position": 1,
                },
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
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796998871/clublibrary/seed/posts/post_robotics_rover_1.jpg",
                    "public_id": "clublibrary/seed/posts/post_robotics_rover_1",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796998874/clublibrary/seed/posts/post_robotics_rover_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_robotics_rover_2",
                    "position": 1,
                },
            ],
        },
        {
            "key": "post_solar_telemetry",
            "club": "solar_car",
            "author": "baris.tunc@itu.edu.tr",
            "body": "ARIBA XI güneş aracımızın karbon fiber üst gövde kalıbı tamamlandı! Bu hafta Gümüşsuyu'nda aerodinamik seminerinde detayları paylaşıyoruz.",
            "created_at": now - timedelta(hours=11),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796998877/clublibrary/seed/posts/post_solar_telemetry.jpg",
                    "public_id": "clublibrary/seed/posts/post_solar_telemetry",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797637799/clublibrary/seed/posts/post_solar_telemetry_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_solar_telemetry_2",
                    "position": 1,
                },
            ],
        },
        {
            "key": "post_uav_flight",
            "club": "uav",
            "author": "kaan.dogan@itu.edu.tr",
            "body": "Albatros-V autonomous VTOL transition test succeeded at 18 m/s cruise speed. Join our PX4 autopilot workshop this week!",
            "created_at": now - timedelta(hours=16),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796998879/clublibrary/seed/posts/post_uav_flight.jpg",
                    "public_id": "clublibrary/seed/posts/post_uav_flight",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_cevre_golet",
            "club": "cevre",
            "author": "zeynep.kaya@itu.edu.tr",
            "body": "Gölet çevresi sıfır atık buluşmamız için kayıtlar açık. Termosunu kap gel!",
            "created_at": now - timedelta(days=1, hours=2),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796998866/clublibrary/seed/posts/post_cevre_golet.jpg",
                    "public_id": "clublibrary/seed/posts/post_cevre_golet",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_jazz_concert",
            "club": "jazz",
            "author": "defne.karaca@itu.edu.tr",
            "body": "Maçka Bahçesi'nde canlı caz akşamı! Enstrümanını al jam session'a katıl ya da çimlerde müziğin tadını çıkar.",
            "created_at": now - timedelta(days=1, hours=7),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797008726/clublibrary/seed/posts/post_jazz_concert.jpg",
                    "public_id": "clublibrary/seed/posts/post_jazz_concert",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797637793/clublibrary/seed/posts/post_jazz_concert_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_jazz_concert_2",
                    "position": 1,
                },
            ],
        },
        {
            "key": "post_career_summit",
            "club": "career",
            "author": "melis.aydin@itu.edu.tr",
            "body": "İTÜ Kariyer Zirvesi '26 kayıtları açıldı! 25+ teknoloji şirketinden mühendislik liderleri SDKM'de buluşuyor.",
            "created_at": now - timedelta(days=1, hours=14),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797008721/clublibrary/seed/posts/post_career_summit.jpg",
                    "public_id": "clublibrary/seed/posts/post_career_summit",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797617842/clublibrary/seed/posts/post_career_summit_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_career_summit_2",
                    "position": 1,
                },
            ],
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
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796998868/clublibrary/seed/posts/post_isik_exhibition.jpg",
                    "public_id": "clublibrary/seed/posts/post_isik_exhibition",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_theatre_improv",
            "club": "theatre",
            "author": "emre.yildiz@itu.edu.tr",
            "body": "Taşkışla'da doğaçlama sahne atölyesi başlıyor! Deneyim şart değil, merak ve enerji yeterli.",
            "created_at": now - timedelta(days=2, hours=6),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797008734/clublibrary/seed/posts/post_theatre_improv.jpg",
                    "public_id": "clublibrary/seed/posts/post_theatre_improv",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_social_books",
            "club": "social_impact",
            "author": "ece.polat@itu.edu.tr",
            "body": "Anadolu'daki 3 köy okulu için 1.500 kitap hedefimize %70 yaklaştık. MED girişindeki standımıza destek bekliyoruz!",
            "created_at": now - timedelta(days=2, hours=15),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797008729/clublibrary/seed/posts/post_social_books.jpg",
                    "public_id": "clublibrary/seed/posts/post_social_books",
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
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797008722/clublibrary/seed/posts/post_ent_founders.jpg",
                    "public_id": "clublibrary/seed/posts/post_ent_founders",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_boardgames_night",
            "club": "boardgames",
            "author": "arda.kilic@itu.edu.tr",
            "body": "Cuma akşamı Öğrenci Merkezi'nde Catan, Wingspan ve 5+0 blitz satranç turnuvası var. Masalar hazır!",
            "created_at": now - timedelta(days=3, hours=10),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797026317/clublibrary/seed/posts/post_boardgames_night.jpg",
                    "public_id": "clublibrary/seed/posts/post_boardgames_night",
                    "position": 0,
                }
            ],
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
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1796998876/clublibrary/seed/posts/post_sailing_bosphorus.jpg",
                    "public_id": "clublibrary/seed/posts/post_sailing_bosphorus",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_ai_vision",
            "club": "ai",
            "author": "elif.demir@itu.edu.tr",
            "body": "PyTorch Bilgisayarlı Görü atölyemizde sıfırdan nesne tespiti modeli eğiteceğiz. Kontenjan dolmadan yerini ayırt!",
            "created_at": now - timedelta(days=4, hours=8),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797008720/clublibrary/seed/posts/post_ai_vision.jpg",
                    "public_id": "clublibrary/seed/posts/post_ai_vision",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_isik_walk",
            "club": "isik",
            "author": "zeynep.kaya@itu.edu.tr",
            "body": "Pazar sabahı Karaköy – Galata analog fotoğraf yürüyüşümüzden seçkiler. 35mm kareler karanlık odada!",
            "created_at": now - timedelta(days=5),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797008724/clublibrary/seed/posts/post_isik_walk.jpg",
                    "public_id": "clublibrary/seed/posts/post_isik_walk",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797617848/clublibrary/seed/posts/post_isik_walk_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_isik_walk_2",
                    "position": 1,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797617850/clublibrary/seed/posts/post_isik_walk_3.jpg",
                    "public_id": "clublibrary/seed/posts/post_isik_walk_3",
                    "position": 2,
                },
            ],
        },
        {
            "key": "post_sailing_regatta",
            "club": "sailing",
            "author": "emre.yildiz@itu.edu.tr",
            "body": "Üniversiteler arası bahar kupasında 2. olduk! Tüm ekibimize ve destekleyen İTÜ'lülere teşekkürler.",
            "created_at": now - timedelta(days=5, hours=12),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797008728/clublibrary/seed/posts/post_sailing_regatta.jpg",
                    "public_id": "clublibrary/seed/posts/post_sailing_regatta",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797637796/clublibrary/seed/posts/post_sailing_regatta_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_sailing_regatta_2",
                    "position": 1,
                },
            ],
        },
        {
            "key": "post_solar_recruit",
            "club": "solar_car",
            "author": "baris.tunc@itu.edu.tr",
            "body": "Gömülü sistemler, güç elektroniği ve kompozit alt ekiplerimize yeni dönem başvuruları açıldı!",
            "created_at": now - timedelta(days=6),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797008731/clublibrary/seed/posts/post_solar_recruit.jpg",
                    "public_id": "clublibrary/seed/posts/post_solar_recruit",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_ent_pitch",
            "club": "entrepreneurship",
            "author": "deniz.aksoy@itu.edu.tr",
            "body": "Got a campus startup idea? Pitch in 3 minutes at İTÜ Çekirdek Open Mic and get instant mentor feedback.",
            "created_at": now - timedelta(days=6, hours=14),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797008723/clublibrary/seed/posts/post_ent_pitch.jpg",
                    "public_id": "clublibrary/seed/posts/post_ent_pitch",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_robotics_ros2",
            "club": "robotics",
            "author": "mert.arslan@itu.edu.tr",
            "body": "Bring your laptop to EEB 2104 for our ROS 2 & SLAM Hands-On Workshop! We'll build and test a Nav2 costmap live.",
            "created_at": now - timedelta(hours=5),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797044043/clublibrary/seed/posts/post_robotics_ros2.jpg",
                    "public_id": "clublibrary/seed/posts/post_robotics_ros2",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797637795/clublibrary/seed/posts/post_robotics_ros2_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_robotics_ros2_2",
                    "position": 1,
                },
            ],
        },
        {
            "key": "post_theatre_play",
            "club": "theatre",
            "author": "emre.yildiz@itu.edu.tr",
            "body": "Bahar dönemi oyunumuz Gümüşsuyu Sahnesi'nde prömiyer yapıyor! Giriş tüm İTÜ öğrencilerine ücretsizdir.",
            "created_at": now - timedelta(days=1, hours=18),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797044044/clublibrary/seed/posts/post_theatre_play.jpg",
                    "public_id": "clublibrary/seed/posts/post_theatre_play",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_uav_px4",
            "club": "uav",
            "author": "kaan.dogan@itu.edu.tr",
            "body": "PX4 Autopilot & Ground Station Workshop at Lab 204! Bring your laptop for SITL flight simulation and MAVLink mission planning.",
            "created_at": now - timedelta(hours=6),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797486690/clublibrary/seed/posts/post_uav_px4.jpg",
                    "public_id": "clublibrary/seed/posts/post_uav_px4",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_ent_networking",
            "club": "entrepreneurship",
            "author": "selin.ozturk@itu.edu.tr",
            "body": "Great energy at İTÜ Çekirdek Founders Meetup! Thanks to our alumni mentors and every student founder who shared their early prototypes.",
            "created_at": now - timedelta(hours=10),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797486727/clublibrary/seed/posts/post_ent_networking.jpg",
                    "public_id": "clublibrary/seed/posts/post_ent_networking",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_cevre_campus",
            "club": "cevre",
            "author": "zeynep.kaya@itu.edu.tr",
            "body": "Ayazağa'da bisiklet ve geri dönüşüm günümüzden harika kareler! Bez çantanı ve bisikletini al, bir sonraki kampüs turumuza katıl.",
            "created_at": now - timedelta(hours=4),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797576990/clublibrary/seed/posts/post_cevre_campus.jpg",
                    "public_id": "clublibrary/seed/posts/post_cevre_campus",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_jazz_rehearsal",
            "club": "jazz",
            "author": "defne.karaca@itu.edu.tr",
            "body": "Maçka provalarımız tüm hızıyla devam ediyor! Yeni dönem orkestra seçmeleri için enstrümanını kap gel.",
            "created_at": now - timedelta(hours=7),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797576993/clublibrary/seed/posts/post_jazz_rehearsal.jpg",
                    "public_id": "clublibrary/seed/posts/post_jazz_rehearsal",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797637794/clublibrary/seed/posts/post_jazz_rehearsal_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_jazz_rehearsal_2",
                    "position": 1,
                },
            ],
        },
        {
            "key": "post_career_cv",
            "club": "career",
            "author": "melis.aydin@itu.edu.tr",
            "body": "MED A-202'de mezun mentorlarımızla birebir CV inceleme ve teknik mülakat simülasyonu yaptık. Katılan herkese teşekkürler!",
            "created_at": now - timedelta(hours=9),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797576989/clublibrary/seed/posts/post_career_cv.jpg",
                    "public_id": "clublibrary/seed/posts/post_career_cv",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797637790/clublibrary/seed/posts/post_career_cv_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_career_cv_2",
                    "position": 1,
                },
            ],
        },
        {
            "key": "post_social_blood",
            "club": "social_impact",
            "author": "ece.polat@itu.edu.tr",
            "body": "Ayazağa Meydan'daki kan bağışı ve dayanışma standımız 17.00'ye kadar açık! Sıcak çayımız hazır, bekliyoruz.",
            "created_at": now - timedelta(hours=12),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797576995/clublibrary/seed/posts/post_social_blood.jpg",
                    "public_id": "clublibrary/seed/posts/post_social_blood",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_boardgames_chess",
            "club": "boardgames",
            "author": "arda.kilic@itu.edu.tr",
            "body": "Bahar 5+0 Blitz Satranç Turnuvamızda kıyasıya hamleler vardı! Haftaya yeni masa oyunlarıyla Öğrenci Merkezi'ndeyiz.",
            "created_at": now - timedelta(hours=14),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797576988/clublibrary/seed/posts/post_boardgames_chess.jpg",
                    "public_id": "clublibrary/seed/posts/post_boardgames_chess",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797617841/clublibrary/seed/posts/post_boardgames_chess_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_boardgames_chess_2",
                    "position": 1,
                },
            ],
        },
        {
            "key": "post_ai_hackathon",
            "club": "ai",
            "author": "elif.demir@itu.edu.tr",
            "body": "24 Saat AI Hackathon başvuruları açıldı! Takımını kur, BBF ve Teknokent'te üretken yapay zeka projeni geliştir.",
            "created_at": now - timedelta(hours=18),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797576987/clublibrary/seed/posts/post_ai_hackathon.jpg",
                    "public_id": "clublibrary/seed/posts/post_ai_hackathon",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797617838/clublibrary/seed/posts/post_ai_hackathon_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_ai_hackathon_2",
                    "position": 1,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797617839/clublibrary/seed/posts/post_ai_hackathon_3.jpg",
                    "public_id": "clublibrary/seed/posts/post_ai_hackathon_3",
                    "position": 2,
                },
            ],
        },
        {
            "key": "post_isik_darkroom",
            "club": "isik",
            "author": "can.celik@itu.edu.tr",
            "body": "SDKM karanlık odasında 35mm negatiflerimizi banyo edip ışık masasında inceledik. Yeni başlayanlar için sıradaki atölye haftaya!",
            "created_at": now - timedelta(days=1, hours=4),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797576991/clublibrary/seed/posts/post_isik_darkroom.jpg",
                    "public_id": "clublibrary/seed/posts/post_isik_darkroom",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797637792/clublibrary/seed/posts/post_isik_darkroom_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_isik_darkroom_2",
                    "position": 1,
                },
            ],
        },
        {
            "key": "post_solar_workshop",
            "club": "solar_car",
            "author": "baris.tunc@itu.edu.tr",
            "body": "Atölye günlüğü: güneş paneli bağlantıları ve BMS telemetri testleri başarıyla tamamlandı! Yarış öncesi son kalibrasyonlardayız.",
            "created_at": now - timedelta(days=1, hours=10),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797576996/clublibrary/seed/posts/post_solar_workshop.jpg",
                    "public_id": "clublibrary/seed/posts/post_solar_workshop",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797617853/clublibrary/seed/posts/post_solar_workshop_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_solar_workshop_2",
                    "position": 1,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797654085/clublibrary/seed/posts/post_solar_workshop_3.jpg",
                    "public_id": "clublibrary/seed/posts/post_solar_workshop_3",
                    "position": 2,
                },
            ],
        },
        {
            "key": "post_sailing_crew",
            "club": "sailing",
            "author": "mert.arslan@itu.edu.tr",
            "body": "Boğaz'da rüzgarı yakaladık! Yeni katılan ekip arkadaşlarımızla hafta sonu antrenmanından keyifli bir kare.",
            "created_at": now - timedelta(days=2, hours=3),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797576994/clublibrary/seed/posts/post_sailing_crew.jpg",
                    "public_id": "clublibrary/seed/posts/post_sailing_crew",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797617852/clublibrary/seed/posts/post_sailing_crew_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_sailing_crew_2",
                    "position": 1,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797654083/clublibrary/seed/posts/post_sailing_crew_3.jpg",
                    "public_id": "clublibrary/seed/posts/post_sailing_crew_3",
                    "position": 2,
                },
            ],
        },
        {
            "key": "post_uav_field",
            "club": "uav",
            "author": "kaan.dogan@itu.edu.tr",
            "body": "Field flight day at Ayazağa! Pre-flight telemetry, control surface checks, and autonomous waypoint mission verified on grass.",
            "created_at": now - timedelta(days=2, hours=9),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797576999/clublibrary/seed/posts/post_uav_field.jpg",
                    "public_id": "clublibrary/seed/posts/post_uav_field",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797637802/clublibrary/seed/posts/post_uav_field_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_uav_field_2",
                    "position": 1,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797637804/clublibrary/seed/posts/post_uav_field_3.jpg",
                    "public_id": "clublibrary/seed/posts/post_uav_field_3",
                    "position": 2,
                },
            ],
        },
        {
            "key": "post_theatre_backstage",
            "club": "theatre",
            "author": "sude.koc@itu.edu.tr",
            "body": "Taşkışla sahne provalarından kamera arkası! Replik okumaları ve doğaçlama ısınmalarıyla prömiyere hazırlanıyoruz.",
            "created_at": now - timedelta(days=3, hours=5),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797576997/clublibrary/seed/posts/post_theatre_backstage.jpg",
                    "public_id": "clublibrary/seed/posts/post_theatre_backstage",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797617855/clublibrary/seed/posts/post_theatre_backstage_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_theatre_backstage_2",
                    "position": 1,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797654086/clublibrary/seed/posts/post_theatre_backstage_3.jpg",
                    "public_id": "clublibrary/seed/posts/post_theatre_backstage_3",
                    "position": 2,
                },
            ],
        },
        {
            "key": "post_robotics_pcb",
            "club": "robotics",
            "author": "kerem.yilmaz@itu.edu.tr",
            "body": "Custom motor driver PCB Rev 3.2 passed bench load & CAN-bus telemetry tests in EEB Lab! Ready to mount onto the rover.",
            "created_at": now - timedelta(hours=2),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797582135/clublibrary/seed/posts/post_robotics_pcb.jpg",
                    "public_id": "clublibrary/seed/posts/post_robotics_pcb",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_cevre_compost",
            "club": "cevre",
            "author": "betul.akpinar@itu.edu.tr",
            "body": "Kampüs kafelerinden topladığımız kahve telveleri kompost kutularımızda yeni fidelere can veriyor! Katılmak isteyenleri bekliyoruz.",
            "created_at": now - timedelta(hours=15),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797582134/clublibrary/seed/posts/post_cevre_compost.jpg",
                    "public_id": "clublibrary/seed/posts/post_cevre_compost",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_jazz_vinyl",
            "club": "jazz",
            "author": "defne.karaca@itu.edu.tr",
            "body": "Cuma 19.00'da Maçka Stüdyo'da plak ve caz dinletisi var! Klasik 60'lar baskıları eşliğinde keyifli bir akşam için bekliyoruz.",
            "created_at": now - timedelta(hours=1, minutes=30),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797595308/clublibrary/seed/posts/post_jazz_vinyl.jpg",
                    "public_id": "clublibrary/seed/posts/post_jazz_vinyl",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_career_panel",
            "club": "career",
            "author": "melis.aydin@itu.edu.tr",
            "body": "Mezun Mühendisler Paneli: Yapay Zeka Çağında Kariyer! Farklı sektörlerden İTÜ mezunları deneyimlerini SDKM'de paylaşıyor.",
            "created_at": now - timedelta(hours=5, minutes=30),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797595305/clublibrary/seed/posts/post_career_panel.jpg",
                    "public_id": "clublibrary/seed/posts/post_career_panel",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_social_trees",
            "club": "social_impact",
            "author": "ece.polat@itu.edu.tr",
            "body": "Hafta sonu Belgrad Ormanı'nda 500 fidan dikiyoruz! Servisler Ayazağa kampüs kapısından sabah 09.00'da hareket edecek.",
            "created_at": now - timedelta(hours=13),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797595312/clublibrary/seed/posts/post_social_trees.jpg",
                    "public_id": "clublibrary/seed/posts/post_social_trees",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797637798/clublibrary/seed/posts/post_social_trees_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_social_trees_2",
                    "position": 1,
                },
            ],
        },
        {
            "key": "post_boardgames_rpg",
            "club": "boardgames",
            "author": "arda.kilic@itu.edu.tr",
            "body": "Çarşamba akşamı yeni oyunculara açık FRP One-Shot gecesi başlıyor! Zarlar ve hazır karakter kağıtları bizden.",
            "created_at": now - timedelta(hours=17),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797595304/clublibrary/seed/posts/post_boardgames_rpg.jpg",
                    "public_id": "clublibrary/seed/posts/post_boardgames_rpg",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_ai_reading",
            "club": "ai",
            "author": "elif.demir@itu.edu.tr",
            "body": "Bu haftaki Makale Okuma Grubu'nda multimodal ajan mimarilerini tartışıyoruz. BBF 2101'de herkese açık!",
            "created_at": now - timedelta(hours=20),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797595302/clublibrary/seed/posts/post_ai_reading.jpg",
                    "public_id": "clublibrary/seed/posts/post_ai_reading",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_robotics_ramp",
            "club": "robotics",
            "author": "mert.arslan@itu.edu.tr",
            "body": "Rocker-bogie süspansiyonumuz Ayazağa'daki 30 derece eğim ve engel parkurunu sorunsuz geçti!",
            "created_at": now - timedelta(days=1, hours=5),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797595309/clublibrary/seed/posts/post_robotics_ramp.jpg",
                    "public_id": "clublibrary/seed/posts/post_robotics_ramp",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_solar_aero",
            "club": "solar_car",
            "author": "baris.tunc@itu.edu.tr",
            "body": "ARIBA XI gövdesinin son CFD akış analizinde sürtünme katsayısını %8 daha düşürdük! Detaylar hafta içi atölye sunumunda.",
            "created_at": now - timedelta(days=1, hours=12),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797595313/clublibrary/seed/posts/post_solar_aero.jpg",
                    "public_id": "clublibrary/seed/posts/post_solar_aero",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_uav_avionics",
            "club": "uav",
            "author": "kaan.dogan@itu.edu.tr",
            "body": "New carbon-fiber avionics bay wiring and dual-redundant flight controller integration completed on the bench!",
            "created_at": now - timedelta(days=2, hours=1),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797595317/clublibrary/seed/posts/post_uav_avionics.jpg",
                    "public_id": "clublibrary/seed/posts/post_uav_avionics",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_isik_studio",
            "club": "isik",
            "author": "can.celik@itu.edu.tr",
            "body": "SDKM stüdyosunda tek ışıkla portre ve gölge teknikleri atölyesi! Kamera getirmenize gerek yok, ekipman kulüpten.",
            "created_at": now - timedelta(days=2, hours=11),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797595307/clublibrary/seed/posts/post_isik_studio.jpg",
                    "public_id": "clublibrary/seed/posts/post_isik_studio",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_sailing_knots",
            "club": "sailing",
            "author": "emre.yildiz@itu.edu.tr",
            "body": "İzbarço, camadan ve kazık bağı! Kalamış temel denizcilik eğitim akşamı için kayıtlar açıldı.",
            "created_at": now - timedelta(days=3, hours=8),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797595310/clublibrary/seed/posts/post_sailing_knots.jpg",
                    "public_id": "clublibrary/seed/posts/post_sailing_knots",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_theatre_set",
            "club": "theatre",
            "author": "sude.koc@itu.edu.tr",
            "body": "Taşkışla'da sahne dekoru boyama ve kostüm eskiz atölyemizden kareler! Sahne arkası ekibimize yeni arkadaşlar arıyoruz.",
            "created_at": now - timedelta(days=4, hours=4),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797595315/clublibrary/seed/posts/post_theatre_set.jpg",
                    "public_id": "clublibrary/seed/posts/post_theatre_set",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_ent_demoday",
            "club": "entrepreneurship",
            "author": "selin.ozturk@itu.edu.tr",
            "body": "Spring Demo Day is here! 10 student-led startups will pitch live at İTÜ Çekirdek in front of alumni investors and mentors.",
            "created_at": now - timedelta(days=4, hours=16),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797595306/clublibrary/seed/posts/post_ent_demoday.jpg",
                    "public_id": "clublibrary/seed/posts/post_ent_demoday",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797637791/clublibrary/seed/posts/post_ent_demoday_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_ent_demoday_2",
                    "position": 1,
                },
            ],
        },
        {
            "key": "post_cevre_swap",
            "club": "cevre",
            "author": "zeynep.kaya@itu.edu.tr",
            "body": "Kampüs Takas Şenliği Gölet Amfi'de! Temiz kitap ve kıyafetlerini getir, kuponunu al, yeni parçanı seç — detaylar kaydırarak incele!",
            "created_at": now - timedelta(hours=1),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797617844/clublibrary/seed/posts/post_cevre_swap_1.jpg",
                    "public_id": "clublibrary/seed/posts/post_cevre_swap_1",
                    "position": 0,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797617845/clublibrary/seed/posts/post_cevre_swap_2.jpg",
                    "public_id": "clublibrary/seed/posts/post_cevre_swap_2",
                    "position": 1,
                },
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797617847/clublibrary/seed/posts/post_cevre_swap_3.jpg",
                    "public_id": "clublibrary/seed/posts/post_cevre_swap_3",
                    "position": 2,
                },
            ],
        },
        {
            "key": "post_uav_windtunnel",
            "club": "uav",
            "author": "kaan.dogan@itu.edu.tr",
            "body": "Yeni kompozit kanat profilimizi rüzgar tünelinde duman akışıyla test ettik! Taşıma/sürtünme oranı hedeflerimizin üzerinde.",
            "created_at": now - timedelta(minutes=45),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797654087/clublibrary/seed/posts/post_uav_windtunnel.jpg",
                    "public_id": "clublibrary/seed/posts/post_uav_windtunnel",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_jazz_acoustic",
            "club": "jazz",
            "author": "defne.karaca@itu.edu.tr",
            "body": "Taşkışla Avlu'da öğle arası oda müziği dinletimizden! Çello ve keman ikilimize eşlik eden herkese teşekkürler.",
            "created_at": now - timedelta(hours=3, minutes=30),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797654082/clublibrary/seed/posts/post_jazz_acoustic.jpg",
                    "public_id": "clublibrary/seed/posts/post_jazz_acoustic",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_career_factory",
            "club": "career",
            "author": "melis.aydin@itu.edu.tr",
            "body": "Otomasyon ve Ar-Ge Merkezi teknik gezimizi tamamladık! Endüstriyel robot hatlarını yerinde inceleme fırsatı bulduk.",
            "created_at": now - timedelta(hours=6, minutes=30),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797654078/clublibrary/seed/posts/post_career_factory.jpg",
                    "public_id": "clublibrary/seed/posts/post_career_factory",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_social_cinema",
            "club": "social_impact",
            "author": "ece.polat@itu.edu.tr",
            "body": "Gölet Amfi'de Açık Hava Film Gecesi! Tüm bilet gelirleri köy okulu kütüphaneleri projemize aktarılacak.",
            "created_at": now - timedelta(hours=11, minutes=30),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797654084/clublibrary/seed/posts/post_social_cinema.jpg",
                    "public_id": "clublibrary/seed/posts/post_social_cinema",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_isik_night",
            "club": "isik",
            "author": "can.celik@itu.edu.tr",
            "body": "Ortaköy gece uzun pozlama gezisi bu akşam 20.00'de! Tripodunu al gel, Boğaz ışıklarını yakalayalım.",
            "created_at": now - timedelta(days=1, hours=8),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797654080/clublibrary/seed/posts/post_isik_night.jpg",
                    "public_id": "clublibrary/seed/posts/post_isik_night",
                    "position": 0,
                }
            ],
        },
        {
            "key": "post_ent_coffee",
            "club": "entrepreneurship",
            "author": "selin.ozturk@itu.edu.tr",
            "body": "Founders Coffee is back this Wednesday at 10:00! Bring a notebook, test your startup idea, and grab a cup with fellow builders.",
            "created_at": now - timedelta(days=2, hours=14),
            "media": [
                {
                    "media_type": "image",
                    "url": "https://res.cloudinary.com/txoqdp1n/image/upload/v1797654079/clublibrary/seed/posts/post_ent_coffee.jpg",
                    "public_id": "clublibrary/seed/posts/post_ent_coffee",
                    "position": 0,
                }
            ],
        },
    ]

    # Text posts that announce the events added above (post_ai_hackathon is already defined above with a 3-slide carousel)
    post_specs += [
        {"key": "post_jazz_bigband", "club": "jazz", "author": "defne.karaca@itu.edu.tr",
         "body": "Kış Konseri için son provalardayız 🎷 SDKM Konser Salonu'nda görüşmek üzere. Giriş ücretsiz!",
         "created_at": now - timedelta(hours=5), "media": []},
        {"key": "post_career_photo", "club": "career", "author": "melis.aydin@itu.edu.tr",
         "body": "Yarın Öğrenci Merkezi'nde ücretsiz LinkedIn fotoğrafı çekiyoruz. Ceketini unutma!",
         "created_at": now - timedelta(hours=10), "media": []},
        {"key": "post_boardgames_catan", "club": "boardgames", "author": "arda.kilic@itu.edu.tr",
         "body": "Catan turnuvası ön elemeleri pazartesi! Masalar 4 kişilik, ilk 32 kayıt alınacak.",
         "created_at": now - timedelta(days=1, hours=2), "media": []},
        {"key": "post_cevre_hike", "club": "cevre", "author": "zeynep.kaya@itu.edu.tr",
         "body": "Finallerden sonra kafa dağıtmaya ne dersiniz? Belgrad Ormanı yürüyüşümüzün tarihi belli oldu 🌲",
         "created_at": now - timedelta(days=1, hours=7), "media": []},
    ]

    posts_by_key: dict[str, Post] = {}
    for spec in post_specs:
        club = clubs_by_key[spec["club"]]
        existing = Post.query.filter_by(club_id=club.id, body=spec["body"]).first()
        if existing is not None:
            # Sync media when an existing seeded post still has placeholder demo URLs,
            # missing media, or newly added seed carousel slides.
            has_demo_media = any(
                "res.cloudinary.com/demo/" in (m.url or "") for m in existing.media
            )
            spec_has_real_media = bool(spec["media"]) and all(
                "res.cloudinary.com/demo/" not in m["url"] for m in spec["media"]
            )
            if spec_has_real_media and (not existing.media or has_demo_media):
                existing.media.clear()
                db.session.flush()
                for m in spec["media"]:
                    db.session.add(
                        PostMedia(
                            post_id=existing.id,
                            media_type=m["media_type"],
                            url=m["url"],
                            public_id=m["public_id"],
                            position=m["position"],
                        )
                    )
            elif spec_has_real_media and len(existing.media) < len(spec["media"]):
                existing_ids = {m.public_id for m in existing.media if m.public_id}
                existing_positions = {m.position for m in existing.media}
                for m in spec["media"]:
                    if m["public_id"] in existing_ids or m["position"] in existing_positions:
                        continue
                    db.session.add(
                        PostMedia(
                            post_id=existing.id,
                            media_type=m["media_type"],
                            url=m["url"],
                            public_id=m["public_id"],
                            position=m["position"],
                        )
                    )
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
        # post_robotics_rover: 9 likes (top popular)
        ("post_robotics_rover", "elif.demir@itu.edu.tr"),
        ("post_robotics_rover", "kerem.yilmaz@itu.edu.tr"),
        ("post_robotics_rover", "mert.arslan@itu.edu.tr"),
        ("post_robotics_rover", "zeynep.kaya@itu.edu.tr"),
        ("post_robotics_rover", "selin.ozturk@itu.edu.tr"),
        ("post_robotics_rover", "deniz.aksoy@itu.edu.tr"),
        ("post_robotics_rover", "baris.tunc@itu.edu.tr"),
        ("post_robotics_rover", "kaan.dogan@itu.edu.tr"),
        ("post_robotics_rover", "arda.kilic@itu.edu.tr"),
        # post_solar_telemetry: 7 likes
        ("post_solar_telemetry", "baris.tunc@itu.edu.tr"),
        ("post_solar_telemetry", "mert.arslan@itu.edu.tr"),
        ("post_solar_telemetry", "kaan.dogan@itu.edu.tr"),
        ("post_solar_telemetry", "kerem.yilmaz@itu.edu.tr"),
        ("post_solar_telemetry", "melis.aydin@itu.edu.tr"),
        ("post_solar_telemetry", "elif.demir@itu.edu.tr"),
        ("post_solar_telemetry", "zeynep.kaya@itu.edu.tr"),
        # post_uav_flight: 6 likes
        ("post_uav_flight", "kaan.dogan@itu.edu.tr"),
        ("post_uav_flight", "deniz.aksoy@itu.edu.tr"),
        ("post_uav_flight", "kerem.yilmaz@itu.edu.tr"),
        ("post_uav_flight", "baris.tunc@itu.edu.tr"),
        ("post_uav_flight", "elif.demir@itu.edu.tr"),
        ("post_uav_flight", "mert.arslan@itu.edu.tr"),
        # post_jazz_concert: 5 likes
        ("post_jazz_concert", "defne.karaca@itu.edu.tr"),
        ("post_jazz_concert", "can.celik@itu.edu.tr"),
        ("post_jazz_concert", "sude.koc@itu.edu.tr"),
        ("post_jazz_concert", "ece.polat@itu.edu.tr"),
        ("post_jazz_concert", "ayse.sahin@itu.edu.tr"),
        # post_ai_rag: 4 likes
        ("post_ai_rag", "elif.demir@itu.edu.tr"),
        ("post_ai_rag", "kerem.yilmaz@itu.edu.tr"),
        ("post_ai_rag", "can.celik@itu.edu.tr"),
        ("post_ai_rag", "ayse.sahin@itu.edu.tr"),
        # post_career_summit: 4 likes
        ("post_career_summit", "melis.aydin@itu.edu.tr"),
        ("post_career_summit", "selin.ozturk@itu.edu.tr"),
        ("post_career_summit", "elif.demir@itu.edu.tr"),
        ("post_career_summit", "baris.tunc@itu.edu.tr"),
        # post_social_books: 4 likes
        ("post_social_books", "ece.polat@itu.edu.tr"),
        ("post_social_books", "zeynep.kaya@itu.edu.tr"),
        ("post_social_books", "sude.koc@itu.edu.tr"),
        ("post_social_books", "defne.karaca@itu.edu.tr"),
        # post_sailing_bosphorus: 3 likes
        ("post_sailing_bosphorus", "mert.arslan@itu.edu.tr"),
        ("post_sailing_bosphorus", "ayse.sahin@itu.edu.tr"),
        ("post_sailing_bosphorus", "deniz.aksoy@itu.edu.tr"),
        # post_theatre_improv: 3 likes
        ("post_theatre_improv", "emre.yildiz@itu.edu.tr"),
        ("post_theatre_improv", "sude.koc@itu.edu.tr"),
        ("post_theatre_improv", "defne.karaca@itu.edu.tr"),
        # post_boardgames_night: 3 likes
        ("post_boardgames_night", "arda.kilic@itu.edu.tr"),
        ("post_boardgames_night", "emre.yildiz@itu.edu.tr"),
        ("post_boardgames_night", "kaan.dogan@itu.edu.tr"),
        # post_sailing_regatta: 3 likes
        ("post_sailing_regatta", "mert.arslan@itu.edu.tr"),
        ("post_sailing_regatta", "emre.yildiz@itu.edu.tr"),
        ("post_sailing_regatta", "ayse.sahin@itu.edu.tr"),
        # post_cevre_golet: 2 likes
        ("post_cevre_golet", "zeynep.kaya@itu.edu.tr"),
        ("post_cevre_golet", "elif.demir@itu.edu.tr"),
        # post_ai_vision: 2 likes
        ("post_ai_vision", "elif.demir@itu.edu.tr"),
        ("post_ai_vision", "arda.kilic@itu.edu.tr"),
        # post_isik_walk: 2 likes
        ("post_isik_walk", "can.celik@itu.edu.tr"),
        ("post_isik_walk", "zeynep.kaya@itu.edu.tr"),
        # post_isik_exhibition: 1 like
        ("post_isik_exhibition", "ayse.sahin@itu.edu.tr"),
        # post_solar_recruit: 1 like
        ("post_solar_recruit", "baris.tunc@itu.edu.tr"),
        # post_ent_pitch: 3 likes
        ("post_ent_pitch", "selin.ozturk@itu.edu.tr"),
        ("post_ent_pitch", "esra.karahan@itu.edu.tr"),
        ("post_ent_pitch", "ilayda.sen@itu.edu.tr"),
        # Additional likes from expanded student roster (keeps post_robotics_rover #1 at 9)
        ("post_solar_telemetry", "yusuf.demirci@itu.edu.tr"),
        ("post_uav_flight", "furkan.korkmaz@itu.edu.tr"),
        ("post_jazz_concert", "merve.ozkan@itu.edu.tr"),
        ("post_jazz_concert", "ilayda.sen@itu.edu.tr"),
        ("post_social_books", "betul.akpinar@itu.edu.tr"),
        ("post_social_books", "sumeyye.yildirim@itu.edu.tr"),
        ("post_social_books", "merve.ozkan@itu.edu.tr"),
        ("post_career_summit", "esra.karahan@itu.edu.tr"),
        ("post_cevre_golet", "betul.akpinar@itu.edu.tr"),
        ("post_cevre_golet", "merve.ozkan@itu.edu.tr"),
        ("post_boardgames_night", "yusuf.demirci@itu.edu.tr"),
        ("post_theatre_improv", "ilayda.sen@itu.edu.tr"),
        ("post_isik_walk", "sumeyye.yildirim@itu.edu.tr"),
        ("post_isik_walk", "furkan.korkmaz@itu.edu.tr"),
        ("post_isik_exhibition", "sumeyye.yildirim@itu.edu.tr"),
        ("post_solar_recruit", "yusuf.demirci@itu.edu.tr"),
        # post_robotics_ros2: 5 likes
        ("post_robotics_ros2", "kerem.yilmaz@itu.edu.tr"),
        ("post_robotics_ros2", "mert.arslan@itu.edu.tr"),
        ("post_robotics_ros2", "elif.demir@itu.edu.tr"),
        ("post_robotics_ros2", "baris.tunc@itu.edu.tr"),
        ("post_robotics_ros2", "furkan.korkmaz@itu.edu.tr"),
        # post_theatre_play: 4 likes
        ("post_theatre_play", "emre.yildiz@itu.edu.tr"),
        ("post_theatre_play", "sude.koc@itu.edu.tr"),
        ("post_theatre_play", "ilayda.sen@itu.edu.tr"),
        ("post_theatre_play", "defne.karaca@itu.edu.tr"),
        # post_uav_px4: 5 likes
        ("post_uav_px4", "kaan.dogan@itu.edu.tr"),
        ("post_uav_px4", "deniz.aksoy@itu.edu.tr"),
        ("post_uav_px4", "furkan.korkmaz@itu.edu.tr"),
        ("post_uav_px4", "kerem.yilmaz@itu.edu.tr"),
        ("post_uav_px4", "baris.tunc@itu.edu.tr"),
        # post_ent_networking: 6 likes
        ("post_ent_networking", "selin.ozturk@itu.edu.tr"),
        ("post_ent_networking", "esra.karahan@itu.edu.tr"),
        ("post_ent_networking", "ilayda.sen@itu.edu.tr"),
        ("post_ent_networking", "melis.aydin@itu.edu.tr"),
        ("post_ent_networking", "elif.demir@itu.edu.tr"),
        ("post_ent_networking", "deniz.aksoy@itu.edu.tr"),
        # post_ai_hackathon: 8 likes
        ("post_ai_hackathon", "elif.demir@itu.edu.tr"),
        ("post_ai_hackathon", "kerem.yilmaz@itu.edu.tr"),
        ("post_ai_hackathon", "arda.kilic@itu.edu.tr"),
        ("post_ai_hackathon", "deniz.aksoy@itu.edu.tr"),
        ("post_ai_hackathon", "baris.tunc@itu.edu.tr"),
        ("post_ai_hackathon", "kaan.dogan@itu.edu.tr"),
        ("post_ai_hackathon", "betul.akpinar@itu.edu.tr"),
        ("post_ai_hackathon", "esra.karahan@itu.edu.tr"),
        # post_sailing_crew: 7 likes
        ("post_sailing_crew", "mert.arslan@itu.edu.tr"),
        ("post_sailing_crew", "emre.yildiz@itu.edu.tr"),
        ("post_sailing_crew", "ayse.sahin@itu.edu.tr"),
        ("post_sailing_crew", "furkan.korkmaz@itu.edu.tr"),
        ("post_sailing_crew", "elif.demir@itu.edu.tr"),
        ("post_sailing_crew", "deniz.aksoy@itu.edu.tr"),
        ("post_sailing_crew", "merve.ozkan@itu.edu.tr"),
        # post_cevre_campus: 6 likes
        ("post_cevre_campus", "zeynep.kaya@itu.edu.tr"),
        ("post_cevre_campus", "betul.akpinar@itu.edu.tr"),
        ("post_cevre_campus", "merve.ozkan@itu.edu.tr"),
        ("post_cevre_campus", "defne.karaca@itu.edu.tr"),
        ("post_cevre_campus", "sumeyye.yildirim@itu.edu.tr"),
        ("post_cevre_campus", "ece.polat@itu.edu.tr"),
        # post_solar_workshop: 6 likes
        ("post_solar_workshop", "baris.tunc@itu.edu.tr"),
        ("post_solar_workshop", "yusuf.demirci@itu.edu.tr"),
        ("post_solar_workshop", "mert.arslan@itu.edu.tr"),
        ("post_solar_workshop", "kaan.dogan@itu.edu.tr"),
        ("post_solar_workshop", "melis.aydin@itu.edu.tr"),
        ("post_solar_workshop", "kerem.yilmaz@itu.edu.tr"),
        # post_jazz_rehearsal: 5 likes
        ("post_jazz_rehearsal", "defne.karaca@itu.edu.tr"),
        ("post_jazz_rehearsal", "can.celik@itu.edu.tr"),
        ("post_jazz_rehearsal", "merve.ozkan@itu.edu.tr"),
        ("post_jazz_rehearsal", "ilayda.sen@itu.edu.tr"),
        ("post_jazz_rehearsal", "sude.koc@itu.edu.tr"),
        # post_social_blood: 5 likes
        ("post_social_blood", "ece.polat@itu.edu.tr"),
        ("post_social_blood", "sumeyye.yildirim@itu.edu.tr"),
        ("post_social_blood", "merve.ozkan@itu.edu.tr"),
        ("post_social_blood", "zeynep.kaya@itu.edu.tr"),
        ("post_social_blood", "betul.akpinar@itu.edu.tr"),
        # post_career_cv: 4 likes
        ("post_career_cv", "melis.aydin@itu.edu.tr"),
        ("post_career_cv", "esra.karahan@itu.edu.tr"),
        ("post_career_cv", "betul.akpinar@itu.edu.tr"),
        ("post_career_cv", "selin.ozturk@itu.edu.tr"),
        # post_boardgames_chess: 4 likes
        ("post_boardgames_chess", "arda.kilic@itu.edu.tr"),
        ("post_boardgames_chess", "yusuf.demirci@itu.edu.tr"),
        ("post_boardgames_chess", "emre.yildiz@itu.edu.tr"),
        ("post_boardgames_chess", "ilayda.sen@itu.edu.tr"),
        # post_isik_darkroom: 4 likes
        ("post_isik_darkroom", "can.celik@itu.edu.tr"),
        ("post_isik_darkroom", "sumeyye.yildirim@itu.edu.tr"),
        ("post_isik_darkroom", "furkan.korkmaz@itu.edu.tr"),
        ("post_isik_darkroom", "ayse.sahin@itu.edu.tr"),
        # post_uav_field: 4 likes
        ("post_uav_field", "kaan.dogan@itu.edu.tr"),
        ("post_uav_field", "furkan.korkmaz@itu.edu.tr"),
        ("post_uav_field", "deniz.aksoy@itu.edu.tr"),
        ("post_uav_field", "kerem.yilmaz@itu.edu.tr"),
        # post_theatre_backstage: 3 likes
        ("post_theatre_backstage", "sude.koc@itu.edu.tr"),
        ("post_theatre_backstage", "emre.yildiz@itu.edu.tr"),
        ("post_theatre_backstage", "ilayda.sen@itu.edu.tr"),
        # post_robotics_pcb: 6 likes
        ("post_robotics_pcb", "kerem.yilmaz@itu.edu.tr"),
        ("post_robotics_pcb", "baris.tunc@itu.edu.tr"),
        ("post_robotics_pcb", "mert.arslan@itu.edu.tr"),
        ("post_robotics_pcb", "elif.demir@itu.edu.tr"),
        ("post_robotics_pcb", "kaan.dogan@itu.edu.tr"),
        ("post_robotics_pcb", "yusuf.demirci@itu.edu.tr"),
        # post_cevre_compost: 5 likes
        ("post_cevre_compost", "zeynep.kaya@itu.edu.tr"),
        ("post_cevre_compost", "betul.akpinar@itu.edu.tr"),
        ("post_cevre_compost", "merve.ozkan@itu.edu.tr"),
        ("post_cevre_compost", "defne.karaca@itu.edu.tr"),
        ("post_cevre_compost", "sumeyye.yildirim@itu.edu.tr"),
        # post_robotics_ramp: 8 likes
        ("post_robotics_ramp", "kerem.yilmaz@itu.edu.tr"),
        ("post_robotics_ramp", "mert.arslan@itu.edu.tr"),
        ("post_robotics_ramp", "elif.demir@itu.edu.tr"),
        ("post_robotics_ramp", "baris.tunc@itu.edu.tr"),
        ("post_robotics_ramp", "kaan.dogan@itu.edu.tr"),
        ("post_robotics_ramp", "yusuf.demirci@itu.edu.tr"),
        ("post_robotics_ramp", "furkan.korkmaz@itu.edu.tr"),
        ("post_robotics_ramp", "deniz.aksoy@itu.edu.tr"),
        # post_social_trees: 7 likes
        ("post_social_trees", "ece.polat@itu.edu.tr"),
        ("post_social_trees", "zeynep.kaya@itu.edu.tr"),
        ("post_social_trees", "merve.ozkan@itu.edu.tr"),
        ("post_social_trees", "sumeyye.yildirim@itu.edu.tr"),
        ("post_social_trees", "betul.akpinar@itu.edu.tr"),
        ("post_social_trees", "defne.karaca@itu.edu.tr"),
        ("post_social_trees", "sude.koc@itu.edu.tr"),
        # post_solar_aero: 6 likes
        ("post_solar_aero", "baris.tunc@itu.edu.tr"),
        ("post_solar_aero", "yusuf.demirci@itu.edu.tr"),
        ("post_solar_aero", "mert.arslan@itu.edu.tr"),
        ("post_solar_aero", "kaan.dogan@itu.edu.tr"),
        ("post_solar_aero", "kerem.yilmaz@itu.edu.tr"),
        ("post_solar_aero", "melis.aydin@itu.edu.tr"),
        # post_ent_demoday: 6 likes
        ("post_ent_demoday", "selin.ozturk@itu.edu.tr"),
        ("post_ent_demoday", "esra.karahan@itu.edu.tr"),
        ("post_ent_demoday", "ilayda.sen@itu.edu.tr"),
        ("post_ent_demoday", "deniz.aksoy@itu.edu.tr"),
        ("post_ent_demoday", "melis.aydin@itu.edu.tr"),
        ("post_ent_demoday", "elif.demir@itu.edu.tr"),
        # post_jazz_vinyl: 5 likes
        ("post_jazz_vinyl", "defne.karaca@itu.edu.tr"),
        ("post_jazz_vinyl", "can.celik@itu.edu.tr"),
        ("post_jazz_vinyl", "ilayda.sen@itu.edu.tr"),
        ("post_jazz_vinyl", "merve.ozkan@itu.edu.tr"),
        ("post_jazz_vinyl", "ayse.sahin@itu.edu.tr"),
        # post_boardgames_rpg: 5 likes
        ("post_boardgames_rpg", "arda.kilic@itu.edu.tr"),
        ("post_boardgames_rpg", "yusuf.demirci@itu.edu.tr"),
        ("post_boardgames_rpg", "emre.yildiz@itu.edu.tr"),
        ("post_boardgames_rpg", "ilayda.sen@itu.edu.tr"),
        ("post_boardgames_rpg", "kaan.dogan@itu.edu.tr"),
        # post_ai_reading: 5 likes
        ("post_ai_reading", "elif.demir@itu.edu.tr"),
        ("post_ai_reading", "arda.kilic@itu.edu.tr"),
        ("post_ai_reading", "betul.akpinar@itu.edu.tr"),
        ("post_ai_reading", "can.celik@itu.edu.tr"),
        ("post_ai_reading", "kerem.yilmaz@itu.edu.tr"),
        # post_career_panel: 4 likes
        ("post_career_panel", "melis.aydin@itu.edu.tr"),
        ("post_career_panel", "esra.karahan@itu.edu.tr"),
        ("post_career_panel", "selin.ozturk@itu.edu.tr"),
        ("post_career_panel", "baris.tunc@itu.edu.tr"),
        # post_uav_avionics: 4 likes
        ("post_uav_avionics", "kaan.dogan@itu.edu.tr"),
        ("post_uav_avionics", "furkan.korkmaz@itu.edu.tr"),
        ("post_uav_avionics", "kerem.yilmaz@itu.edu.tr"),
        ("post_uav_avionics", "deniz.aksoy@itu.edu.tr"),
        # post_isik_studio: 4 likes
        ("post_isik_studio", "can.celik@itu.edu.tr"),
        ("post_isik_studio", "sumeyye.yildirim@itu.edu.tr"),
        ("post_isik_studio", "zeynep.kaya@itu.edu.tr"),
        ("post_isik_studio", "sude.koc@itu.edu.tr"),
        # post_sailing_knots: 3 likes
        ("post_sailing_knots", "emre.yildiz@itu.edu.tr"),
        ("post_sailing_knots", "mert.arslan@itu.edu.tr"),
        ("post_sailing_knots", "ayse.sahin@itu.edu.tr"),
        # post_theatre_set: 3 likes
        ("post_theatre_set", "sude.koc@itu.edu.tr"),
        ("post_theatre_set", "emre.yildiz@itu.edu.tr"),
        ("post_theatre_set", "defne.karaca@itu.edu.tr"),
        # post_cevre_swap: 7 likes
        ("post_cevre_swap", "zeynep.kaya@itu.edu.tr"),
        ("post_cevre_swap", "betul.akpinar@itu.edu.tr"),
        ("post_cevre_swap", "merve.ozkan@itu.edu.tr"),
        ("post_cevre_swap", "sumeyye.yildirim@itu.edu.tr"),
        ("post_cevre_swap", "defne.karaca@itu.edu.tr"),
        ("post_cevre_swap", "ilayda.sen@itu.edu.tr"),
        ("post_cevre_swap", "ayse.sahin@itu.edu.tr"),
        # post_isik_night: 8 likes
        ("post_isik_night", "can.celik@itu.edu.tr"),
        ("post_isik_night", "sumeyye.yildirim@itu.edu.tr"),
        ("post_isik_night", "zeynep.kaya@itu.edu.tr"),
        ("post_isik_night", "ayse.sahin@itu.edu.tr"),
        ("post_isik_night", "furkan.korkmaz@itu.edu.tr"),
        ("post_isik_night", "sude.koc@itu.edu.tr"),
        ("post_isik_night", "defne.karaca@itu.edu.tr"),
        ("post_isik_night", "elif.demir@itu.edu.tr"),
        # post_social_cinema: 7 likes
        ("post_social_cinema", "ece.polat@itu.edu.tr"),
        ("post_social_cinema", "merve.ozkan@itu.edu.tr"),
        ("post_social_cinema", "sumeyye.yildirim@itu.edu.tr"),
        ("post_social_cinema", "sude.koc@itu.edu.tr"),
        ("post_social_cinema", "ilayda.sen@itu.edu.tr"),
        ("post_social_cinema", "zeynep.kaya@itu.edu.tr"),
        ("post_social_cinema", "betul.akpinar@itu.edu.tr"),
        # post_uav_windtunnel: 6 likes
        ("post_uav_windtunnel", "kaan.dogan@itu.edu.tr"),
        ("post_uav_windtunnel", "deniz.aksoy@itu.edu.tr"),
        ("post_uav_windtunnel", "baris.tunc@itu.edu.tr"),
        ("post_uav_windtunnel", "kerem.yilmaz@itu.edu.tr"),
        ("post_uav_windtunnel", "furkan.korkmaz@itu.edu.tr"),
        ("post_uav_windtunnel", "yusuf.demirci@itu.edu.tr"),
        # post_career_factory: 5 likes
        ("post_career_factory", "melis.aydin@itu.edu.tr"),
        ("post_career_factory", "esra.karahan@itu.edu.tr"),
        ("post_career_factory", "betul.akpinar@itu.edu.tr"),
        ("post_career_factory", "baris.tunc@itu.edu.tr"),
        ("post_career_factory", "mert.arslan@itu.edu.tr"),
        # post_jazz_acoustic: 5 likes
        ("post_jazz_acoustic", "defne.karaca@itu.edu.tr"),
        ("post_jazz_acoustic", "ilayda.sen@itu.edu.tr"),
        ("post_jazz_acoustic", "merve.ozkan@itu.edu.tr"),
        ("post_jazz_acoustic", "can.celik@itu.edu.tr"),
        ("post_jazz_acoustic", "ayse.sahin@itu.edu.tr"),
        # post_ent_coffee: 4 likes
        ("post_ent_coffee", "selin.ozturk@itu.edu.tr"),
        ("post_ent_coffee", "esra.karahan@itu.edu.tr"),
        ("post_ent_coffee", "ilayda.sen@itu.edu.tr"),
        ("post_ent_coffee", "elif.demir@itu.edu.tr"),
        # post_ent_founders: 0 likes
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
        ("post_solar_telemetry", "kerem.yilmaz@itu.edu.tr", "Kalıp çok temiz çıkmış, Gümüşsuyu'nda görüşürüz!", now - timedelta(hours=9)),
        ("post_solar_telemetry", "baris.tunc@itu.edu.tr", "Teşekkürler, kompozit ekibi 3 hafta aralıksız çalıştı.", now - timedelta(hours=8)),
        ("post_uav_flight", "baris.tunc@itu.edu.tr", "Clean transition! What flight controller firmware version are you running?", now - timedelta(hours=13)),
        ("post_uav_flight", "kaan.dogan@itu.edu.tr", "PX4 v1.15 with a custom airspeed fusion tune.", now - timedelta(hours=12)),
        ("post_cevre_golet", "selin.ozturk@itu.edu.tr", "Termosumu hazırladım, Gölet'te görüşürüz!", now - timedelta(hours=20)),
        ("post_jazz_concert", "ayse.sahin@itu.edu.tr", "Maçka bahçesi akşamları efsane oluyor, mutlaka oradayım.", now - timedelta(days=1, hours=4)),
        ("post_career_summit", "arda.kilic@itu.edu.tr", "Katılım belgesi verilecek mi?", now - timedelta(days=1, hours=10)),
        ("post_career_summit", "melis.aydin@itu.edu.tr", "Evet, en az 3 oturuma katılanlara dijital sertifika gönderiyoruz.", now - timedelta(days=1, hours=9)),
        ("post_theatre_improv", "sude.koc@itu.edu.tr", "Taşkışla 109'da buluşuyoruz, çok heyecanlı!", now - timedelta(days=2, hours=3)),
        ("post_social_books", "zeynep.kaya@itu.edu.tr", "Yarın 15 kitap daha bırakıyorum standa.", now - timedelta(days=2, hours=11)),
        ("post_ent_founders", "deniz.aksoy@itu.edu.tr", "Will there be a networking session after the Q&A?", now - timedelta(days=2, hours=12)),
        ("post_boardgames_night", "emre.yildiz@itu.edu.tr", "Terraforming Mars masasına ilk ben yazıldım!", now - timedelta(days=3, hours=6)),
        ("post_cevre_golet", "betul.akpinar@itu.edu.tr", "Biyoteknoloji ekibinden arkadaşlarla geliyoruz, harika etkinlik!", now - timedelta(hours=18)),
        ("post_isik_walk", "sumeyye.yildirim@itu.edu.tr", "Galata kareleri şahane çıkmış, bir sonraki yürüyüşe ben de katılacağım.", now - timedelta(days=4, hours=18)),
        ("post_career_summit", "esra.karahan@itu.edu.tr", "Ürün yönetimi oturumu için kayıt yaptırdım, sabırsızlıkla bekliyorum.", now - timedelta(days=1, hours=7)),
        ("post_social_books", "merve.ozkan@itu.edu.tr", "Bu hafta sonu kolileme için MED standında gönüllü olabilirim!", now - timedelta(days=2, hours=8)),
        ("post_boardgames_night", "yusuf.demirci@itu.edu.tr", "5+0 blitz turnuvası saat kaçta başlıyor?", now - timedelta(days=3, hours=4)),
        ("post_uav_flight", "furkan.korkmaz@itu.edu.tr", "Harika uçuş! Haritalama görevi için kamera payload testi de olacak mı?", now - timedelta(hours=10)),
        ("post_theatre_improv", "ilayda.sen@itu.edu.tr", "İlk kez katılacağım, çok heyecanlı görünüyor!", now - timedelta(days=2, hours=1)),
        ("post_robotics_ros2", "baris.tunc@itu.edu.tr", "Should we install ROS 2 Jazzy or Humble before coming to EEB 2104?", now - timedelta(hours=4)),
        ("post_robotics_ros2", "kerem.yilmaz@itu.edu.tr", "Humble on Ubuntu 22.04 or our Docker image — we'll share the repo link at the lab!", now - timedelta(hours=3, minutes=30)),
        ("post_theatre_play", "defne.karaca@itu.edu.tr", "Aylardır provalarını izliyorduk, prömiyerde ön sıradayız!", now - timedelta(days=1, hours=12)),
        ("post_uav_px4", "furkan.korkmaz@itu.edu.tr", "QGroundControl kurulumunu önceden yapıp geliyoruz, süper atölye olacak!", now - timedelta(hours=4, minutes=30)),
        ("post_ent_networking", "esra.karahan@itu.edu.tr", "Mentor geri bildirimleri yol haritamızı netleştirdi, harika bir akşamdı!", now - timedelta(hours=7)),
        ("post_ent_networking", "ilayda.sen@itu.edu.tr", "Bir sonraki networking buluşması ne zaman olacak?", now - timedelta(hours=5)),
        ("post_cevre_campus", "merve.ozkan@itu.edu.tr", "Ayazağa yolları sabah bisikletle çok keyifliydi, bir sonraki tura da varım!", now - timedelta(hours=2)),
        ("post_jazz_rehearsal", "ilayda.sen@itu.edu.tr", "Keman seçmeleri için parça hazırlamak gerekiyor mu?", now - timedelta(hours=5, minutes=30)),
        ("post_jazz_rehearsal", "defne.karaca@itu.edu.tr", "Kısa bir doğaçlama veya sevdiğin bir standart yeterli, bekliyoruz!", now - timedelta(hours=4, minutes=45)),
        ("post_career_cv", "betul.akpinar@itu.edu.tr", "Özgeçmişimdeki proje bölümünü baştan düzenledik, çok verimli geçti.", now - timedelta(hours=6)),
        ("post_social_blood", "sumeyye.yildirim@itu.edu.tr", "Öğleden sonra 15.00'te arkadaşlarla geliyoruz!", now - timedelta(hours=8)),
        ("post_boardgames_chess", "yusuf.demirci@itu.edu.tr", "Final turunda 3 saniye kala mat etmek unutulmazdı!", now - timedelta(hours=10)),
        ("post_ai_hackathon", "arda.kilic@itu.edu.tr", "3 kişilik takımımız hazır, mentor desteği olacak mı?", now - timedelta(hours=15)),
        ("post_isik_darkroom", "sumeyye.yildirim@itu.edu.tr", "İlk kez 35mm banyo yaptım, ışık masasında kareleri görmek harikaydı!", now - timedelta(days=1, hours=1)),
        ("post_solar_workshop", "yusuf.demirci@itu.edu.tr", "Hücre sıcaklık verileri beklediğimizden bile stabil çıktı.", now - timedelta(days=1, hours=6)),
        ("post_sailing_crew", "emre.yildiz@itu.edu.tr", "Boğaz rüzgarı bugün tam ayarındaydı, emeğine sağlık ekip!", now - timedelta(days=1, hours=22)),
        ("post_uav_field", "furkan.korkmaz@itu.edu.tr", "Rüzgara rağmen otonom iniş çok temizdi!", now - timedelta(days=2, hours=5)),
        ("post_theatre_backstage", "emre.yildiz@itu.edu.tr", "Taşkışla'daki provaların enerjisi sahneye taşacak!", now - timedelta(days=3, hours=2)),
        ("post_robotics_pcb", "baris.tunc@itu.edu.tr", "Super clean layout! What CAN transceiver IC did you pick for Rev 3.2?", now - timedelta(hours=1, minutes=20)),
        ("post_cevre_compost", "defne.karaca@itu.edu.tr", "Peyzaj ekibiyle bahçe kutuları için destek olmaya hazırız!", now - timedelta(hours=11)),
        ("post_jazz_vinyl", "can.celik@itu.edu.tr", "Miles Davis ve John Coltrane plaklarımı da getiriyorum!", now - timedelta(minutes=45)),
        ("post_career_panel", "esra.karahan@itu.edu.tr", "Soru-cevap kısmı olacak mı? Ürün ve AI rolleri üzerine sormak istediklerim var.", now - timedelta(hours=4)),
        ("post_social_trees", "merve.ozkan@itu.edu.tr", "Eldiven ve su şişelerimiz hazır, sabah 09.00'da kapıdayız!", now - timedelta(hours=10)),
        ("post_boardgames_rpg", "ilayda.sen@itu.edu.tr", "İlk kez FRP deneyeceğim, masa kontejanı hâlâ açık mı?", now - timedelta(hours=14)),
        ("post_boardgames_rpg", "arda.kilic@itu.edu.tr", "Açık! Yeni oyuncular için 2 ayrı başlangıç masası kurduk.", now - timedelta(hours=13)),
        ("post_ai_reading", "betul.akpinar@itu.edu.tr", "Okuma listesinin PDF linkini paylaşabilir misiniz?", now - timedelta(hours=16)),
        ("post_robotics_ramp", "kaan.dogan@itu.edu.tr", "Süspansiyon hareketi çok akıcı, tebrikler ekip!", now - timedelta(days=1, hours=2)),
        ("post_solar_aero", "yusuf.demirci@itu.edu.tr", "Yeni arka difüzör tasarımı gerçekten fark yaratmış.", now - timedelta(days=1, hours=8)),
        ("post_uav_avionics", "kerem.yilmaz@itu.edu.tr", "Clean cable harnessing! Are you running dual compasses on that bay?", now - timedelta(days=1, hours=20)),
        ("post_isik_studio", "sumeyye.yildirim@itu.edu.tr", "Stüdyo ışığını ilk kez denemek için süper fırsat!", now - timedelta(days=2, hours=7)),
        ("post_sailing_knots", "ayse.sahin@itu.edu.tr", "İzbarço bağını sonunda ezberleyeceğim!", now - timedelta(days=3, hours=4)),
        ("post_theatre_set", "defne.karaca@itu.edu.tr", "Dekor renkleri şimdiden harika görünüyor!", now - timedelta(days=4, hours=1)),
        ("post_ent_demoday", "esra.karahan@itu.edu.tr", "Excited to cheer for all 10 student teams on stage!", now - timedelta(days=4, hours=12)),
        ("post_cevre_swap", "merve.ozkan@itu.edu.tr", "Dolabımdan 5 temiz kitap ve 2 ceket ayırdım bile, Gölet Amfi'de görüşürüz!", now - timedelta(minutes=40)),
        ("post_cevre_swap", "sumeyye.yildirim@itu.edu.tr", "Artan ürünlerin bağışlanacak olması harika düşünülmüş.", now - timedelta(minutes=20)),
        ("post_uav_windtunnel", "baris.tunc@itu.edu.tr", "Duman akış çizgileri müthiş net çıkmış, hücum açısı kaç dereceydi?", now - timedelta(minutes=25)),
        ("post_jazz_acoustic", "ayse.sahin@itu.edu.tr", "Taşkışla avlusunun akustiği gerçekten büyüleyici!", now - timedelta(hours=2)),
        ("post_career_factory", "esra.karahan@itu.edu.tr", "Harika bir teknik geziydi, bir sonraki fabrika ziyareti ne zaman?", now - timedelta(hours=4)),
        ("post_social_cinema", "merve.ozkan@itu.edu.tr", "Hangi film gösterilecek? Battaniyelerimizi kapıp geliyoruz!", now - timedelta(hours=9)),
        ("post_isik_night", "furkan.korkmaz@itu.edu.tr", "Ortaköy'de mavi saat tam 20.00'ye denk geliyor, mükemmel kareler çıkacak.", now - timedelta(days=1, hours=4)),
        ("post_ent_coffee", "esra.karahan@itu.edu.tr", "Bringing my Figma wireframe sketches on Wednesday morning!", now - timedelta(days=2, hours=10)),
    ]
    comment_specs += [
        ("post_ai_hackathon", "ayse.sahin@itu.edu.tr", "Takım arkadaşı arayanlar için bir kanal açılacak mı?", now - timedelta(minutes=40)),
        ("post_ai_hackathon", "elif.demir@itu.edu.tr", "Evet, kayıt formundan sonra takım eşleştirme grubu paylaşacağız!", now - timedelta(minutes=20)),
        ("post_jazz_bigband", "melis.aydin@itu.edu.tr", "Geçen dönemki konser çok iyiydi, bu sefer de ön sıradayız!", now - timedelta(hours=4)),
        ("post_career_photo", "can.celik@itu.edu.tr", "Saat kaça kadar çekim var?", now - timedelta(hours=9)),
        ("post_career_photo", "melis.aydin@itu.edu.tr", "15:30'a kadar, sıra numarası fuayede veriliyor.", now - timedelta(hours=8, minutes=30)),
        ("post_cevre_hike", "elif.demir@itu.edu.tr", "Servis kaçta kalkıyor?", now - timedelta(days=1, hours=5)),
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
