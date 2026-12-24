# Clublibrary — REST API Reference (`WBS-21.4`)

Complete endpoint documentation for the Clublibrary Flask REST API (`backend/api/`), shared by both the Next.js web application and the React Native (Expo) mobile application.

---

## Base URLs

| Environment | Base URL |
|---|---|
| **Production (Vercel)** | `https://clublibrary-api.vercel.app/api` |
| **Local development** | `http://localhost:5000/api` |

The root URL (`/`) has no web page and returns `404 {"error": "..."}`.

---

## Global Conventions

### Authentication & Sessions
- Protected endpoints require a **Bearer JWT** in the header:
  ```http
  Authorization: Bearer <access_token>
  ```
- Login tokens expire after **7 days** (FR-13).
- Logging out (`POST /api/auth/logout`) or resetting the password updates `users.sessions_valid_after`, immediately revoking all earlier tokens server-side (`401`) across every device (FR-15).
- Club roles and `is_admin` are checked **live from the database on every request**, so role changes take effect immediately without re-login (FR-39).

### Access Levels Used Below
| Tag | Meaning |
|---|---|
| `Public` | No token required (`health`, `register`, `verify-email`, `login`, password reset). |
| `Auth` (`@login_required`) | Verified logged-in user (Student or Platform Administrator). |
| `Student` (`@student_only`) | Verified non-admin student account (Platform Admins receive `403`). |
| `Admin` (`@admin_required`) | Platform Administrator account only (web-only screens; non-admins receive `403`). |
| `Member+` / `Manager+` / `Captain` (`@club_role_required`) | Approved club member holding at least the stated role in `<club_id>` (lower roles and admins receive `403`). |

### Error Envelope & Status Codes
Every error (validation, auth, permission, not found, server) returns JSON:
```json
{ "error": "Human-readable error message." }
```

| Code | Meaning |
|---|---|
| `200` / `201` | Success / Resource created |
| `400` | Validation error, missing field, expired/invalid link, or rule violation |
| `401` | Missing, invalid, expired, or revoked JWT; invalid login credentials |
| `403` | Authenticated user lacks required role, unverified account on login, or non-member accessing member-only event |
| `404` | Resource not found (also returned for pending/rejected clubs on public endpoints) |
| `409` | Conflict (already verified email, duplicate membership or pending join request, duplicate approved club name) |
| `429` | Rate limit exceeded (e-mail cooldown: 1 request per 30 seconds per address, FR-11) |
| `503` | External media upload service not configured |

### Dates, Pagination & Direct Media Uploads
- **Timestamps:** All datetimes are stored and returned in **ISO-8601 UTC** (`YYYY-MM-DDTHH:MM:SSZ`); clients convert to device local time (FR-56).
- **Pagination:** List endpoints accept `?page=1&per_page=20` (default `20`, max `100`) and return flat metadata: `total`, `page`, `per_page`, `total_pages`, `has_next`.
- **Direct Cloudinary Uploads:** To bypass Vercel's 4.5 MB payload limit, clients first call `POST /api/uploads/sign`, upload directly to Cloudinary `upload_url`, then send the returned `url` and `public_id` to the relevant resource endpoint. Replaced or removed assets are deleted from Cloudinary by the backend via `public_id`.

---

## 1. Health (`backend/api/routes/health.py`)

| Method | Path | Access | Description / Response |
|---|---|---|---|
| `GET` | `/api/health` | Public | Liveness check → `200 {"status": "ok"}` |
| `GET` | `/api/health/db` | Public | Database connectivity & idle-recovery check (`SELECT 1`) → `200 {"database": "ok"}` |

---

## 2. Authentication (`backend/api/routes/auth.py` — `WBS-3.1`, `WBS-4.1`)

| Method | Path | Access | Request Body / Query | Response & Rules |
|---|---|---|---|---|
| `POST` | `/api/auth/register` | Public | `{name, email, password}` | `201 {"message"}`. Requires `@itu.edu.tr`, non-empty name (<=100 chars), password 8 chars – 72 UTF-8 bytes (FR-05). Overwrites unverified account in place (FR-04); rejects verified duplicate (`409`); never sets `is_admin=true`; 30 s e-mail cooldown (`429`). |
| `GET` / `POST` | `/api/auth/verify-email` | Public | `?token=...` (GET) or `{token}` (POST) | `200 {"message"}` (or HTML confirmation page if GET with `Accept: text/html`). Token expires in **24 hours**; invalid/expired → `400`. |
| `POST` | `/api/auth/resend-verification` | Public | `{email}` | `200 {"message"}`. Resends 24 h verification link for unverified accounts; 30 s cooldown (`429`); already verified → `400`. |
| `POST` | `/api/auth/login` | Public | `{email, password}` | `200 {"access_token", "user"}` (7-day JWT, never contains `password_hash`). Case-insensitive e-mail; wrong e-mail or password returns identical `401` (FR-14); unverified account → `403` (FR-12). |
| `POST` | `/api/auth/logout` | Auth | — | `200 {"message"}`. Advances `sessions_valid_after`, revoking all prior JWTs across devices (FR-15). |
| `GET` | `/api/auth/me` | Auth | — | `200 {"user"}`. Validates current session and returns authenticated user profile. |
| `POST` | `/api/auth/forgot-password` | Public | `{email}` | `200 {"message"}`. Sends 30-minute reset link + mobile code if account exists (30 s cooldown `429`). Returns identical `200` without sending mail for unknown addresses (FR-17). |
| `POST` | `/api/auth/reset-password` | Public | `{token, password}` | `200 {"message"}`. Enforces FR-05 password limits; rejects invalid, >30 min old, or previously used tokens (`400`, FR-19); revokes existing JWT sessions. |

---

## 3. User Profiles & Wrapped (`backend/api/routes/users.py` — `WBS-5.1`)

| Method | Path | Access | Request Body / Query | Response & Rules |
|---|---|---|---|---|
| `GET` | `/api/users/me` | Auth | — | `200 {"user"}`. Full own profile (`id`, `email`, `name`, `verified`, `is_admin`, `department`, `study_year`, `interests`, `club_visibility`, `photo_url`, `created_at`). |
| `PATCH` | `/api/users/me` | Auth | Partial: `{name?, department?, study_year?, interests?, club_visibility?, photo_url?, photo_public_id?, remove_photo?}` | `200 {"user"}`. Rejects empty `name`, `study_year` outside `0..8`, or invalid `club_visibility` (`clubs_and_roles`, `clubs_only`, `hidden`). Deletes replaced/removed old photo from Cloudinary (FR-21). |
| `GET` | `/api/users/me/clubs` | Auth | — | `200 {"memberships", "following", "pending_requests"}`. Lists user's approved club memberships (with role), followed clubs, and pending join requests (FR-48). |
| `GET` | `/api/users/me/wrapped` | Auth | `?month=YYYY-MM` (optional, defaults to current UTC month) | `200 {"wrapped"}`. Monthly Clublibrary activity summary (events, clubs, likes, etc.). |
| `GET` | `/api/users/<user_id>` | Auth | — | `200 {"user"}`. Read-only public profile (`404` if missing/unverified). Omits private `email` and `club_visibility`; filters `clubs` / `clubs_hidden` server-side per `club_visibility` (FR-22). |

---

## 4. Media Upload Signing (`backend/api/routes/uploads.py` — `WBS-5.1`, `WBS-9.1`, `WBS-15.1`)

| Method | Path | Access | Request Body | Response & Rules |
|---|---|---|---|---|
| `POST` | `/api/uploads/sign` | Auth | `{purpose}` | `200 {purpose, cloud_name, api_key, timestamp, signature, folder, resource_type, upload_type, allowed_formats, max_bytes, upload_url}`. Never returns `api_secret`. |

**Supported `purpose` policies:**
- `profile_photo` — `clublibrary/profiles`, `image`, `upload`, `jpg/jpeg/png/webp`, max `10 MB`
- `club_logo` — `clublibrary/logos`, `image`, `upload`, `jpg/jpeg/png/webp`, max `10 MB`
- `club_proof` — `clublibrary/proofs`, `auto`, `authenticated` (private), `pdf/jpg/jpeg/png`, max `10 MB`
- `post_image` — `clublibrary/posts`, `image`, `upload`, `jpg/jpeg/png/webp`, max `10 MB`
- `post_video` — `clublibrary/posts`, `video`, `upload`, `mp4/mov`, max `50 MB`

---

## 5. Club & Project Team Requests (`backend/api/routes/club_requests.py` — `WBS-6.1`)

| Method | Path | Access | Request Body / Query | Response & Rules |
|---|---|---|---|---|
| `POST` | `/api/club-requests` | Student | `{name, kind, category, description?, contact_info?, proof_url, proof_public_id, proof_format?, proof_bytes?}` | `201 {"club_request"}`. `kind`: `club` \| `project_team`. Requires proof file (PDF/JPEG/PNG <=10 MB). Rejects if an **approved** club already uses `name` (`409`); pending/rejected names do not block (FR-23, FR-24). |
| `GET` | `/api/club-requests/mine` | Student | `?status=all\|pending\|approved\|rejected` | `200 {"requests": [...]}`. Requester's submitted requests with status and `rejection_reason` (FR-26). |
| `GET` | `/api/club-requests/<request_id>` | Auth (Requester or Admin) | — | `200 {"club_request"}` (includes signed proof link). Other users receive `403` (FR-25). |
| `GET` | `/api/club-requests/<request_id>/proof` | Auth (Requester or Admin) | — | `200 {"club_request_id", "proof_signed_url", "expires_in"}`. Generates a 5-minute signed Cloudinary URL for authenticated proof access (FR-25). |

---

## 6. Platform Administration (`backend/api/routes/admin.py` — `WBS-7.1`, Web-Only)

| Method | Path | Access | Request Body / Query | Response & Rules |
|---|---|---|---|---|
| `GET` | `/api/admin/club-requests` | Admin | `?status=pending\|approved\|rejected\|all` | `200 {"requests": [...]}`. Lists requests with requester info, `has_duplicate_pending_name` flag, and proof metadata (FR-27). |
| `POST` | `/api/admin/club-requests/<request_id>/approve` | Admin | — | `200 {"message", "club_request", "membership"}`. Atomically sets status to `approved` and makes requester `captain` + first member; rejects duplicate approved name (`409`, FR-28). |
| `POST` | `/api/admin/club-requests/<request_id>/reject` | Admin | `{reason}` (or `{rejection_reason}`) | `200 {"message", "club_request"}`. Requires non-empty rejection reason (`400`, FR-29). |
| `GET` | `/api/admin/clubs` | Admin | — | `200 {"clubs": [...]}`. Lists approved clubs with current Captain and member count (UC-07). |
| `POST` | `/api/admin/clubs/<club_id>/captain` | Admin | `{new_captain_id}` | `200 {"message", "club_id", ...}`. Atomically demotes current Captain to `member` and promotes existing member `new_captain_id` to `captain`; non-members rejected (`400`, FR-30, FR-31). |

---

## 7. Club Profiles & Membership Management (`backend/api/routes/clubs.py` — `WBS-9.1`, `WBS-10.1`)

| Method | Path | Access | Request Body / Query | Response & Rules |
|---|---|---|---|---|
| `GET` | `/api/clubs/<club_id>` | Auth | — | `200 {"club"}`. Approved club profile (`404` if pending/rejected), `member_count`, `my_role`, `is_following`, `has_pending_membership_request`, `members`, and `upcoming_events`. Non-members receive **only 3-field teasers** (`title`, `event_type`, `starts_at`, `is_teaser: true`) for member-only events (FR-41, FR-55). Never exposes `proof_url`. |
| `PATCH` | `/api/clubs/<club_id>` | Manager+ | `{description?, contact_info?, logo_url?, logo_public_id?, remove_logo?}` | `200 {"club"}`. Updates club profile and deletes replaced/removed logo from Cloudinary (FR-42). |
| `GET` | `/api/clubs/<club_id>/members` | Auth | — | `200 {"club_id", "member_count", "members"}`. Ordered Captain → Manager → Member (respects profile visibility rules). |
| `POST` | `/api/clubs/<club_id>/membership-requests` | Student | — | `201 {"membership_request"}`. Sends join request; existing member or duplicate pending request → `409` (FR-43, FR-44). |
| `GET` | `/api/clubs/<club_id>/membership-requests` | Manager+ | `?status=pending\|approved\|rejected\|all` | `200 {"club_id", "requests"}`. Lists join requests with requester public profile (FR-45). |
| `POST` | `/api/clubs/<club_id>/membership-requests/<request_id>/approve` | Manager+ | — | `200 {"message", "membership_request", "membership"}`. Atomically approves request and adds user as `member` (FR-45). |
| `POST` | `/api/clubs/<club_id>/membership-requests/<request_id>/reject` | Manager+ | — | `200 {"message", "membership_request"}`. Rejects pending request; student may re-apply later (FR-45). |
| `POST` | `/api/clubs/<club_id>/leave` | Member+ | — | `200 {"message"}`. Blocks Captain until handover (`400`, FR-46). Deletes user's RSVPs to this club's **upcoming member-only events** (keeps public and past RSVPs). |
| `DELETE` | `/api/clubs/<club_id>/members/<user_id>` | Manager+ | — | `200 {"message"}`. Managers can remove Members only; only Captain can remove a Manager; Captain cannot be removed (`403`). Prunes removed user's upcoming member-only RSVPs (FR-47). |

---

## 8. Club Roles & Captain Handover (`backend/api/routes/roles.py` — `WBS-8.1`)

| Method | Path | Access | Request Body | Response & Rules |
|---|---|---|---|---|
| `GET` | `/api/clubs/<club_id>/my-role` | Auth | — | `200 {"club_id", "role"}`. Returns effective role: `admin`, `captain`, `manager`, `member`, or `student`. |
| `PATCH` | `/api/clubs/<club_id>/members/<user_id>/role` | Captain | `{role: "member" \| "manager"}` | `200 {"membership"}`. Promotes Member to Manager or demotes Manager to Member; takes effect on next request (FR-37, FR-39). |
| `POST` | `/api/clubs/<club_id>/captain-handover` | Captain | `{new_captain_id}` | `200 {"message", "club_id", "captain_id", "previous_captain_id"}`. Atomically demotes current Captain to `member` before promoting existing member to `captain` (FR-38). |

---

## 9. Follow / Unfollow (`backend/api/routes/follows.py` — `WBS-11.1`)

| Method | Path | Access | Description / Response |
|---|---|---|---|
| `GET` | `/api/clubs/<club_id>/follow` | Auth | `200 {"club_id", "following", "follower_count"}` (FR-49). |
| `POST` | `/api/clubs/<club_id>/follow` | Student | `201` (or `200` if already following, idempotent). Adds club posts to home feed and public events to calendar without granting member-only access (FR-49, FR-50). |
| `DELETE` | `/api/clubs/<club_id>/follow` | Student | `200 {"message", "club_id", "following": false, "follower_count"}` (idempotent). |

---

## 10. Events, RSVP & Personal Calendar (`backend/api/routes/events.py` — `WBS-12.1`, `WBS-13.1`, `WBS-14.1`)

| Method | Path | Access | Request Body / Query | Response & Rules |
|---|---|---|---|---|
| `POST` | `/api/clubs/<club_id>/events` | Manager+ | `{title, event_type, starts_at, ends_at?, location, visibility, description?}` | `201 {"event"}`. `event_type`: `social\|lecture\|meeting\|workshop`; `visibility`: `public\|members`. Rejects missing fields, past `starts_at`, or `ends_at < starts_at` (`400`, FR-51, FR-52). |
| `GET` | `/api/clubs/<club_id>/events` | Auth | `?include_past=false\|true` | `200 {"club_id", "events"}`. Non-members receive 3-field teasers for `members` events (FR-55). |
| `GET` | `/api/events/<event_id>` | Auth | — | `200 {"event"}` (includes `my_rsvp`, `rsvp_counts`, `going`, `not_going`). Member-only events return `403` to non-members and admins (FR-54, FR-59). |
| `PATCH` | `/api/events/<event_id>` | Manager+ | Partial event fields | `200 {"event"}`. Enforces future `starts_at` and `ends_at >= starts_at`. Switching `public → members` deletes non-member RSVPs in the same transaction (FR-52, FR-53). |
| `DELETE` | `/api/events/<event_id>` | Manager+ | — | `200 {"message"}`. Deletes event and cascades all RSVPs (FR-53). |
| `PUT` / `POST` | `/api/events/<event_id>/rsvp` | Student | `{response: "going" \| "not_going"}` | `200 {"rsvp", "rsvp_counts"}`. Upserts single RSVP per user/event before `starts_at`; rejects post-start (`400`) and non-members on private events (`403`, FR-57, FR-58). |
| `GET` | `/api/events/<event_id>/rsvps` | Auth | — | `200 {"event_id", "counts", "going", "not_going"}`. `403` for non-members on private events (FR-59). |
| `GET` | `/api/calendar` | Auth | `?from=<ISO>&to=<ISO>` (optional) | `200 {"events": [...]}`. Deduplicated upcoming events from joined clubs (all), followed clubs (public only), and other `going` public events, ordered by `starts_at ASC` with `highlighted: true` for `going` (FR-60–FR-62). |

---

## 11. Posts & Feeds (`backend/api/routes/posts.py` — `WBS-15.1`, `WBS-17.1`)

| Method | Path | Access | Request Body / Query | Response & Rules |
|---|---|---|---|---|
| `POST` | `/api/clubs/<club_id>/posts` | Manager+ | `{body?, media?: [{media_type, url, public_id?, format?, file_size?, position?}]}` | `201 {"post"}`. Requires text, media, or both; max 10 media items; photos JPEG/PNG/WebP <=10 MB, videos MP4/MOV <=50 MB (FR-63, FR-64). |
| `GET` | `/api/posts/<post_id>` | Auth | — | `200 {"post"}` (includes `club`, ordered `media`, `like_count`, `comment_count`, `liked`, FR-67). |
| `PATCH` | `/api/posts/<post_id>` | Manager+ | `{body?, media?}` | `200 {"post"}`. Re-validates non-empty content and deletes removed media from Cloudinary after commit (FR-66). |
| `DELETE` | `/api/posts/<post_id>` | Manager+ | — | `200 {"message"}`. Deletes post, likes, comments, and all attached Cloudinary media (FR-66). |
| `GET` | `/api/clubs/<club_id>/posts` | Auth | `?page=1&per_page=20` | `200 {"club_id", "posts", "total", "page", "per_page", "total_pages", "has_next"}`. Newest first (FR-71, FR-73). |
| `GET` | `/api/feed` | Auth | `?page=1&per_page=20` | `200 {"posts", "total", "page", "per_page", "total_pages", "has_next"}`. Deduplicated union of joined & followed approved clubs, newest first (FR-72, FR-73). |

---

## 12. Likes & Comments (`backend/api/routes/post_interactions.py` — `WBS-16.1`)

| Method | Path | Access | Request Body / Query | Response & Rules |
|---|---|---|---|---|
| `GET` | `/api/posts/<post_id>/like` | Auth | — | `200 {"post_id", "liked", "like_count"}` (FR-68). |
| `POST` | `/api/posts/<post_id>/like` | Student | — | `201` (or `200` if already liked, idempotent). At most one like per user/post (FR-68). |
| `DELETE` | `/api/posts/<post_id>/like` | Student | — | `200 {"message", "post_id", "liked": false, "like_count"}` (idempotent). |
| `GET` | `/api/posts/<post_id>/comments` | Auth | `?page=1&per_page=20` | `200 {"post_id", "comment_count", "page", "per_page", "total_pages", "has_next", "comments"}`. Oldest first with author info and `can_delete` flag (FR-69). |
| `POST` | `/api/posts/<post_id>/comments` | Student | `{body}` | `201 {"comment", "comment_count"}`. Non-empty text (<=2000 chars, FR-69). |
| `DELETE` | `/api/posts/<post_id>/comments/<comment_id>` | Student (Owner or Club Manager+) | — | `200 {"message", "comment_id", "post_id", "comment_count"}`. Users delete own comments; club Captain/Managers can moderate any comment on their club's posts (FR-69, FR-70). |

---

## 13. Discover & Search (`backend/api/routes/discover.py` — `WBS-18.1`)

All Discover endpoints strictly exclude pending/rejected clubs, member-only events, and past events (FR-78), and use Turkish-aware case/accent-insensitive search (`ı → i`, `utf8mb4_0900_ai_ci`) (FR-76).

| Method | Path | Access | Query Parameters | Response & Rules |
|---|---|---|---|---|
| `GET` | `/api/discover/clubs` | Auth | `?q=&category=&kind=&page=1&per_page=20` | `200 {"clubs", "total", "page", "per_page", "total_pages", "has_next"}`. Approved clubs sorted alphabetically; categories: `technology`, `engineering`, `science`, `arts`, `music`, `sports`, `culture`, `social`, `career`, `entrepreneurship`, `other` (FR-75–FR-79). |
| `GET` | `/api/discover/events` | Auth | `?q=&event_type=&category=&page=1&per_page=20` | `200 {"events", "total", "page", "per_page", "total_pages", "has_next"}`. Upcoming public events of approved clubs, soonest first (FR-75–FR-79). |
| `GET` | `/api/discover/posts` | Auth | `?category=&page=1&per_page=20` | `200 {"posts", "total", "page", "per_page", "total_pages", "has_next"}`. Approved club posts ranked by `like_count DESC`, then `created_at DESC` (FR-75, FR-78, FR-79). |
