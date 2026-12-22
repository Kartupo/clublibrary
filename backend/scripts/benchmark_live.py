"""Live API performance & health benchmark script for WBS-19.3 and Software Test Report.

Uses Python standard library only (no extra runtime dependencies). Measures response times
against the deployed Vercel API (or a local server) and prints a Markdown summary table.

Usage:
    python backend/scripts/benchmark_live.py
    python backend/scripts/benchmark_live.py --base-url https://clublibrary-api.vercel.app/api --runs 3
"""
import argparse
import json
import statistics
import sys
import time
import urllib.error
import urllib.request

DEFAULT_BASE_URL = "https://clublibrary-api.vercel.app/api"
DEFAULT_EMAIL = "elif.demir@itu.edu.tr"
DEFAULT_PASSWORD = "Clublibrary123!"
SLA_MS = 1000.0


def _call_json(url: str, *, method: str = "GET", body: dict | None = None, token: str | None = None) -> tuple[int, float, dict]:
    headers = {"Accept": "application/json"}
    data = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode("utf-8")
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    start = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw = resp.read().decode("utf-8")
            elapsed_ms = (time.perf_counter() - start) * 1000.0
            return resp.status, elapsed_ms, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        elapsed_ms = (time.perf_counter() - start) * 1000.0
        try:
            payload = json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            payload = {"raw": raw}
        return exc.code, elapsed_ms, payload


def main() -> int:
    parser = argparse.ArgumentParser(description="Benchmark live Clublibrary API endpoints.")
    parser.add_argument("--base-url", default=DEFAULT_BASE_URL, help="API base URL including /api")
    parser.add_argument("--email", default=DEFAULT_EMAIL, help="Seeded student e-mail")
    parser.add_argument("--password", default=DEFAULT_PASSWORD, help="Seeded student password")
    parser.add_argument("--runs", type=int, default=3, help="Number of timed runs per endpoint")
    args = parser.parse_args()

    base = args.base_url.rstrip("/")
    print(f"Benchmarking {base} ({args.runs} runs/endpoint, SLA < {SLA_MS:.0f} ms)\n")

    # 1. Health & DB idle-recovery check
    h_status, h_ms, _ = _call_json(f"{base}/health")
    db_status, db_ms, db_body = _call_json(f"{base}/health/db")
    print(f"Health check    : HTTP {h_status} ({h_ms:.1f} ms)")
    print(f"DB health check : HTTP {db_status} ({db_ms:.1f} ms) -> {db_body}\n")

    # 2. Authenticate with seeded student account
    login_status, login_ms, login_body = _call_json(
        f"{base}/auth/login",
        method="POST",
        body={"email": args.email, "password": args.password},
    )
    if login_status != 200 or "access_token" not in login_body:
        print(f"ERROR: Login failed (HTTP {login_status}): {login_body}", file=sys.stderr)
        return 1
    token = login_body["access_token"]

    # Discover a valid approved club id for club-scoped endpoints
    _, _, clubs_body = _call_json(f"{base}/discover/clubs", token=token)
    clubs = clubs_body.get("clubs") or []
    club_id = clubs[0]["id"] if clubs else 1

    targets = [
        ("GET /api/health/db", f"{base}/health/db", None),
        ("GET /api/users/me", f"{base}/users/me", token),
        ("GET /api/users/me/clubs", f"{base}/users/me/clubs", token),
        ("GET /api/users/me/wrapped", f"{base}/users/me/wrapped", token),
        (f"GET /api/clubs/{club_id}", f"{base}/clubs/{club_id}", token),
        (f"GET /api/clubs/{club_id}/posts", f"{base}/clubs/{club_id}/posts", token),
        ("GET /api/feed", f"{base}/feed", token),
        ("GET /api/calendar", f"{base}/calendar", token),
        ("GET /api/discover/clubs", f"{base}/discover/clubs", token),
        ("GET /api/discover/clubs?q=cevre", f"{base}/discover/clubs?q=cevre", token),
        ("GET /api/discover/events", f"{base}/discover/events", token),
        ("GET /api/discover/posts", f"{base}/discover/posts", token),
    ]

    results = [("POST /api/auth/login", login_status, login_ms, login_ms, login_ms, login_ms)]
    for label, url, tok in targets:
        times: list[float] = []
        last_status = 0
        for _ in range(max(1, args.runs)):
            st, ms, _ = _call_json(url, token=tok)
            last_status = st
            times.append(ms)
        results.append(
            (label, last_status, min(times), statistics.median(times), statistics.mean(times), max(times))
        )

    print("| Endpoint | HTTP | Min (ms) | Median (ms) | Avg (ms) | Max (ms) | Warm < 1000 ms |")
    print("|---|---:|---:|---:|---:|---:|:---:|")
    for label, st, mn, med, avg, mx in results:
        ok = "PASS" if st == 200 and med < SLA_MS else "FAIL"
        print(f"| `{label}` | {st} | {mn:.1f} | {med:.1f} | {avg:.1f} | {mx:.1f} | {ok} |")

    slowest = max(results, key=lambda row: row[3])
    print(f"\nSlowest endpoint (median): {slowest[0]} ({slowest[3]:.1f} ms)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
