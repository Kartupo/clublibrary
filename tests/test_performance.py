"""Automated API response-time performance tests on seeded data (WBS-19.2, NFR Performance < 1s)."""
import time

from api.models import Club, User
from api.services.auth_service import issue_access_token
from scripts.seed import DEMO_PASSWORD, seed_database

MAX_RESPONSE_SECONDS = 1.0  # Project Plan Section 1.4 & D-04 SLA


class TestSeededApiPerformance:
    def test_core_endpoints_respond_within_one_second_on_seeded_data(self, app, client):
        with app.app_context():
            seed_database()
            student = User.query.filter_by(email="elif.demir@itu.edu.tr").one()
            admin = User.query.filter_by(email="admin@itu.edu.tr").one()
            club = Club.query.filter_by(status="approved").first()
            stu_h = {"Authorization": f"Bearer {issue_access_token(student)}"}
            adm_h = {"Authorization": f"Bearer {issue_access_token(admin)}"}
            club_id = club.id

        # Time login (includes bcrypt verification)
        t0 = time.perf_counter()
        login_res = client.post(
            "/api/auth/login",
            json={"email": "elif.demir@itu.edu.tr", "password": DEMO_PASSWORD},
        )
        login_elapsed = time.perf_counter() - t0
        assert login_res.status_code == 200
        assert login_elapsed < MAX_RESPONSE_SECONDS, f"POST /api/auth/login took {login_elapsed:.3f}s"

        endpoints = [
            ("GET /api/health", "/api/health", {}),
            ("GET /api/users/me/clubs", "/api/users/me/clubs", stu_h),
            ("GET /api/users/me/wrapped", "/api/users/me/wrapped", stu_h),
            (f"GET /api/clubs/{club_id}", f"/api/clubs/{club_id}", stu_h),
            (f"GET /api/clubs/{club_id}/posts", f"/api/clubs/{club_id}/posts", stu_h),
            ("GET /api/feed", "/api/feed", stu_h),
            ("GET /api/calendar", "/api/calendar", stu_h),
            ("GET /api/discover/clubs", "/api/discover/clubs", stu_h),
            ("GET /api/discover/clubs?q=cevre", "/api/discover/clubs?q=cevre", stu_h),
            ("GET /api/discover/events", "/api/discover/events", stu_h),
            ("GET /api/discover/posts", "/api/discover/posts", stu_h),
            ("GET /api/admin/club-requests", "/api/admin/club-requests", adm_h),
        ]

        for label, path, headers in endpoints:
            start = time.perf_counter()
            res = client.get(path, headers=headers)
            elapsed = time.perf_counter() - start
            assert res.status_code == 200, f"{label} returned {res.status_code}"
            assert elapsed < MAX_RESPONSE_SECONDS, f"{label} exceeded 1s SLA: {elapsed:.3f}s"
