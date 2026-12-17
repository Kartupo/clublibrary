# Software Engineering — Design Specification

## Cover Page

| Field | Details |
|---|---|
| **Course** | BLG 411E Software Engineering |
| **Report name** | Design Specification |
| **Project title** | Clublibrary – Student Clubs & Project Teams Social Platform |
| **Group name / number** | Al-ı Memnu |
| **Group members** | Melih Kart — 150200701, Beyza Arısan — 150230069, Eslem Azra Yılmaz — 150220110, Yusuf Erdem Cıdık — 040230205 |
| **Instructor** | Ayşe Tosun Kühn, Tolga Ovatman |
| **Submission date** | 2026-12-16 |
| **Document version** | 1.0 (Draft — Architecture, Core Backend & DFDs) |

---

## Change Log

| Version | Date | Author(s) | Section(s) affected | Change type | Description of change |
|---|---|---|---|---|---|
| 0.1 | 2026-12-16 | Beyza Arısan | Cover Page, Sections 1, 2, 3.1 (CMP-03/04/06/08), 3.2 (Matrix, UC-01–03, UC-08, UC-13–15), 3.3 | Added | Initial design draft: system architecture, component decomposition (`CMP-01`–`CMP-08`), core backend class/sequence diagrams, updated Level 0–2 DFDs, and teammate templates. |
| 0.2 | 2026-12-17 | Yusuf Erdem Cıdık | Sections 3.1 (CMP-05, CMP-07), 3.2 (UC-05–07, UC-12, UC-17, UC-19) | Added | Added class diagrams for `CMP-05` and `CMP-07` and sequence diagrams for club requests, admin review/captain change, follows, likes/comments, and Discover. |

---

## 1. Introduction

This Design Specification defines the architecture, component decomposition (`CMP-01`–`CMP-08`), low-level class and sequence designs, and refined Data Flow Diagrams (DFDs) for **Clublibrary**, a web and mobile social platform for student clubs and project teams at Istanbul Technical University (ITU).

All identifiers remain consistent with the **Project Plan (v1.1)** (`T-01`–`T-21`, `D-01`–`D-10`, `WBS-1.1`–`WBS-21.4`) and **Requirements Specification / Analysis (v1.0)** (`FR-01`–`FR-79`, `NFR-01`–`NFR-26`, `UT-01`–`UT-08`, `UC-01`–`UC-20`). Section 2 details the architecture and components; Section 3 covers class diagrams, per-use-case sequence diagrams, and updated Level 0–2 DFDs.

---

## 2. System Architecture

### 2.1 System Architecture Diagram

Clublibrary uses a **client–server layered REST architecture**: two thin clients (Next.js web and Expo mobile) share one stateless Flask REST API backed by TiDB Cloud (MySQL-compatible), Cloudinary, and Gmail SMTP.

```mermaid
flowchart LR
    V["UT-01 Visitor"]
    S["UT-02..05 Student / Club Roles"]
    A["UT-06 Platform Admin"]

    subgraph System["Clublibrary System"]
        WEB["CMP-01: Next.js Web (Vercel)"]
        MOB["CMP-02: Expo Mobile (iOS/Android)"]
        API["CMP-03..08: Flask REST API (Vercel)"]
        DB[("TiDB Cloud (MySQL)")]
    end

    MAIL["UT-07: Gmail SMTP"]
    MEDIA["UT-08: Cloudinary"]

    V --> WEB
    V --> MOB
    S --> WEB
    S --> MOB
    A -->|Web-only admin| WEB

    WEB <-->|HTTPS JSON + JWT| API
    MOB <-->|HTTPS JSON + JWT| API
    WEB -->|Signed direct upload| MEDIA
    MOB -->|Signed direct upload| MEDIA
    API <-->|SQLAlchemy TLS| DB
    API -->|STARTTLS mail| MAIL
    API <-->|Sign, proof URL, delete| MEDIA
```

#### Internal Components
- **Web App (`CMP-01`):** Responsive Next.js (TypeScript, Tailwind CSS, shadcn/ui) frontend on Vercel (`clublibrary-web.vercel.app`) covering all student/club flows plus web-only Platform Administrator screens (FR-34).
- **Mobile App (`CMP-02`):** React Native Expo (TypeScript, Expo Router) Android/iOS app calling the same `/api/*` contract, without admin screens (FR-34).
- **Flask REST API (`CMP-03`–`CMP-08`):** Modular serverless Python/Flask backend on Vercel (`clublibrary-api.vercel.app/api`) enforcing auth, live RBAC, UTC timestamps, validation, and unified `{"error": "..."}` JSON errors.
- **TiDB Cloud Database (`D-05`):** MySQL-compatible relational store with 11 tables (`users`, `clubs`, `memberships`, `membership_requests`, `follows`, `events`, `rsvps`, `posts`, `post_media`, `likes`, `comments`), evolved solely via Alembic migrations.

#### External Components
- **Gmail SMTP (`UT-07`):** Sends 24-hour verification links and 30-minute password-reset links/codes over STARTTLS (~500 e-mails/day free quota).
- **Cloudinary (`UT-08`):** Stores public media (`upload`) and non-public club request proofs (`authenticated`, FR-25). Clients upload directly; backend signs uploads and deletes replaced/removed `public_id`s.

**Architectural decisions and constraints:**
- **Vercel 4.5 MB limit (NFR-24, R-04):** Backend issues short-lived HMAC signatures (`POST /api/uploads/sign`) so <=10 MB photos/proofs and <=50 MB videos upload directly to Cloudinary without exposing `api_secret`.
- **Stateless auth & instant revocation (FR-13, FR-15, FR-19):** 7-day JWTs suit serverless hosting. `users.sessions_valid_after` revokes all prior tokens on logout/password reset in O(1) without a token-blocklist table; reset tokens embed `password_hash[-16:]` so password changes invalidate earlier reset links.
- **Live RBAC checks (FR-39, R-08):** Role decorators query `users` and `memberships` per request so role changes take effect immediately without re-login.
- **TiDB reliability & Turkish search (R-05, R-09):** `pool_pre_ping=True`, `pool_recycle=280`, and `SET time_zone = '+00:00'` keep connections healthy and UTC-aligned (`/api/health/db`). Sorting uses `utf8mb4_0900_ai_ci`; search folds `ı → i` for Turkish queries.
- **DB-enforced invariants (D-05):** Generated unique columns enforce one Captain per club (`captain_flag`), one pending join request (`pending_flag`), and unique names among approved clubs only (`approved_name`).

---

### 2.2 Component (Package) Diagram

```mermaid
flowchart TB
    WEB["CMP-01: Web App"]
    MOB["CMP-02: Mobile App"]

    subgraph Backend["Flask REST API (backend/api/)"]
        CORE["CMP-03: API Gateway & Security Core"]
        ACCT["CMP-04: Account & Profile Service"]
        CLUB["CMP-05: Club, Role & Admin Service"]
        EVT["CMP-06: Event, RSVP & Calendar Service"]
        CONT["CMP-07: Content & Discovery Service"]
        MED["CMP-08: Media Upload Service"]
    end

    DB[("TiDB Cloud")]
    MAIL["Gmail SMTP"]
    MEDIA["Cloudinary"]

    WEB --> CORE
    MOB --> CORE
    WEB -.-> MEDIA
    MOB -.-> MEDIA
    CORE --> ACCT & CLUB & EVT & CONT & MED
    ACCT -.-> MED
    CLUB -.-> MED
    CONT -.-> MED
    ACCT -.-> MAIL
    MED -.-> MEDIA
    CORE & ACCT & CLUB & EVT & CONT --> DB
```

**Component diagram notes:** `CMP-03` initializes Flask, CORS, JWT revocation, error handlers, and RBAC decorators shared by `CMP-04`–`CMP-08`. `CMP-08` isolates all Cloudinary signing, proof-URL generation, and asset cleanup.

#### Component and Service Responsibilities

| ID | Component | Package / Files | Responsibilities | Tasks / FRs |
|---|---|---|---|---|
| **CMP-01** | Web Application | `frontend/` (`app/`, `components/`, `lib/`) | Responsive web UI, session storage, direct uploads, web-only admin dashboard. | T-02–T-18; FR-01–FR-79 |
| **CMP-02** | Mobile Application | `mobile/src/` (`app/`, `screens/`, `api/`) | Android/iOS Expo Router UI, token persistence, direct uploads (no admin). | T-02–T-18 (excl. T-07) |
| **CMP-03** | API Gateway & Core | `backend/api/` (`__init__`, `config`, `extensions`, `errors`, `authz`, `health`) | App factory, UTC DB hook, CORS, JWT blocklist, JSON errors, RBAC decorators, health checks. | T-01, T-08; FR-15, FR-32, FR-35, FR-39 |
| **CMP-04** | Account & Profile | `routes/auth`, `users`; `services/auth_service`, `email_service`, `profile_service` | Sign-up, verification, login/logout, password reset, 30 s e-mail limit, profiles & `club_visibility`. | T-03–T-05; FR-01–FR-22, FR-33, FR-48 |
| **CMP-05** | Club, Role & Admin | `routes/clubs`, `roles`, `club_requests`, `admin`, `follows` | Club requests/proofs, admin approval & Captain change, club profiles, memberships, follows, roles. | T-06–T-11; FR-23–FR-50 |
| **CMP-06** | Event & Calendar | `routes/events` | Event CRUD, past-date/end-time validation, teasers, RSVP upserts/lists, personal calendar. | T-12–T-14; FR-51–FR-62 |
| **CMP-07** | Content & Discovery | `routes/posts`, `post_interactions`, `discover` | Post/media CRUD, likes, moderated comments, 20/page feeds, Discover & Turkish search/filters. | T-15–T-18; FR-63–FR-79 |
| **CMP-08** | Media Upload | `routes/uploads`, `services/media_service` | Per-purpose upload policies, HMAC upload signatures, 5-min proof URLs, asset deletion. | T-05, T-06, T-09, T-15; FR-21, FR-23, FR-25, FR-42, FR-64, FR-66 |

---

## 3. Low Level Design

### 3.1 Class Diagrams

#### 3.1.1 CMP-01 — Web Application
<!-- TODO [Eslem] (budget: ~160 words incl. diagram): Add Mermaid classDiagram + 2-sentence note for frontend/lib clients and core UI controllers. -->
*[Assigned to Eslem Azra Yılmaz.]*

#### 3.1.2 CMP-02 — Mobile Application
<!-- TODO [Melih] (budget: ~160 words incl. diagram): Add Mermaid classDiagram + 2-sentence note for mobile/src/api clients, SessionContext, and hooks. -->
*[Assigned to Melih Kart.]*

#### 3.1.3 CMP-03 — API Gateway & Security Core

```mermaid
classDiagram
    class AppFactory {
        +create_app(test_config: dict) Flask
        -_is_token_revoked(hdr: dict, payload: dict) bool
    }
    class Config {
        +SECRET_KEY: str
        +JWT_ACCESS_TOKEN_EXPIRES: timedelta
        +SQLALCHEMY_DATABASE_URI: str
        +EMAIL_RATE_LIMIT_SECONDS: int
    }
    class APIError {
        +message: str
        +status_code: int
    }
    class AuthzMiddleware {
        +get_current_user() User
        +get_user_club_role(user: User, club_id: int) str
        +login_required(fn) Callable
        +student_only(fn) Callable
        +admin_required(fn) Callable
        +club_role_required(*roles: str) Callable
    }
    AppFactory --> Config : loads
    AppFactory ..> APIError : formats JSON
    AuthzMiddleware ..> APIError : raises 401/403/404
```

**Notes:** `AppFactory` registers blueprints, MySQL UTC hooks, unified error handlers, and `sessions_valid_after` JWT checks. `AuthzMiddleware` enforces live DB role permissions across all protected routes (FR-32, FR-35, FR-39).

#### 3.1.4 CMP-04 — Account & Profile Service

```mermaid
classDiagram
    class User {
        +int id
        +str email
        +str password_hash
        +str name
        +str department
        +int study_year
        +str club_visibility
        +str photo_url
        +str photo_public_id
        +bool is_verified
        +bool is_admin
        +datetime sessions_valid_after
        +datetime last_email_sent_at
        +to_dict() dict
        +to_public_dict() dict
    }
    class AuthController {
        +register() Response
        +verify_email() Response
        +resend_verification() Response
        +login() Response
        +logout() Response
        +forgot_password() Response
        +reset_password() Response
    }
    class UserProfileController {
        +get_own_profile() Response
        +update_own_profile() Response
        +get_my_clubs() Response
        +get_user_profile(user_id: int) Response
    }
    class AuthService {
        +validate_itu_email(raw: str) str
        +validate_password(pw: str) str
        +hash_password(pw: str) str
        +verify_password(pw: str, hash: str) bool
        +generate_verification_token(u: User) str
        +generate_reset_token(u: User) str
        +enforce_email_rate_limit(u: User) void
        +issue_access_token(u: User) str
    }
    class ProfileService {
        +validate_club_visibility(val: str) str
        +visible_clubs_for(u: User, viewer: User) tuple
    }
    AuthController --> AuthService : validates/signs
    AuthController --> User : persists
    UserProfileController --> ProfileService : filters clubs
    UserProfileController --> User : reads/updates
```

**Notes:** `AuthService` handles lowercase `@itu.edu.tr` validation, 8-char/72-byte bcrypt limits (FR-05), 30 s e-mail cooldowns (FR-11), and token signing. `ProfileService` enforces server-side `club_visibility` (`clubs_and_roles`, `clubs_only`, `hidden`) on profiles.

#### 3.1.5 CMP-05 — Club, Membership, Role & Admin Service

```mermaid
classDiagram
    class Club {
        +int id
        +str name
        +enum kind
        +enum category
        +enum status
        +str approved_name
    }
    class Membership {
        +int user_id
        +int club_id
        +enum role
        +int captain_flag
    }
    class MembershipRequest {
        +int user_id
        +int club_id
        +enum status
        +int pending_flag
    }
    class Follow {
        +int user_id
        +int club_id
    }
    class ClubController {
        +get_club_profile(id) Response
        +update_club_profile(id) Response
        +create_membership_request(id) Response
        +approve_or_reject(id, req_id) Response
        +leave_or_remove(id) Response
    }
    class RoleAdminFollowControllers {
        +update_member_role(id, uid) Response
        +captain_handover(id) Response
        +create_club_request() Response
        +approve_or_reject_club(req_id) Response
        +change_club_captain(id) Response
        +follow_or_unfollow(id) Response
    }
    Club "1" *-- "0..*" Membership
    Club "1" *-- "0..*" MembershipRequest
    Club "1" *-- "0..*" Follow
    ClubController --> Club
    ClubController --> MembershipRequest
    RoleAdminFollowControllers --> Club
    RoleAdminFollowControllers --> Membership
    RoleAdminFollowControllers --> Follow
```

**Notes:** Generated columns (`approved_name`, `captain_flag`, `pending_flag`) enforce unique approved names, single Captain, and single pending join request in TiDB. Controllers (`clubs`, `roles`, `club_requests`, `admin`, `follows`) enforce atomic Captain swaps, `club_visibility` filtering, and private RSVP pruning (FR-23–FR-50).

#### 3.1.6 CMP-06 — Event, RSVP & Calendar Service

```mermaid
classDiagram
    class Event {
        +int id
        +int club_id
        +str title
        +enum event_type
        +datetime starts_at
        +datetime ends_at
        +str location
        +enum visibility
    }
    class RSVP {
        +int user_id
        +int event_id
        +enum response
        +datetime responded_at
    }
    class EventController {
        +create_event(club_id: int) Response
        +list_club_events(club_id: int) Response
        +get_event_detail(event_id: int) Response
        +update_event(event_id: int) Response
        +delete_event(event_id: int) Response
        +upsert_rsvp(event_id: int) Response
        +list_event_rsvps(event_id: int) Response
        +get_personal_calendar() Response
    }
    Event "1" *-- "0..*" RSVP : tracks
    EventController --> Event : manages
    EventController --> RSVP : upserts/prunes
```

**Notes:** `EventController` parses UTC ISO-8601 dates, rejects past start times (FR-52), emits 3-field teasers for non-members (FR-55), prunes non-member RSVPs on `public → members` edits (FR-53), and builds the chronological highlighted calendar (FR-60–FR-62).

#### 3.1.7 CMP-07 — Content, Engagement & Discovery Service

```mermaid
classDiagram
    class Post {
        +int id
        +int club_id
        +str body
        +datetime created_at
    }
    class PostMedia {
        +int post_id
        +enum media_type
        +str url
        +str public_id
        +int position
    }
    class Like {
        +int user_id
        +int post_id
    }
    class Comment {
        +int id
        +int post_id
        +int user_id
        +str body
    }
    class PostController {
        +create_post(cid) Response
        +update_post(pid) Response
        +delete_post(pid) Response
        +get_club_feed(cid) Response
        +get_home_feed() Response
    }
    class PostInteractionController {
        +like_or_unlike(pid) Response
        +list_or_add_comments(pid) Response
        +delete_post_comment(pid, cid) Response
    }
    class DiscoverController {
        +discover_clubs() Response
        +discover_events() Response
        +discover_popular_posts() Response
    }
    Post "1" *-- "0..*" PostMedia
    Post "1" *-- "0..*" Like
    Post "1" *-- "0..*" Comment
    PostController --> Post
    PostInteractionController --> Like
    PostInteractionController --> Comment
    DiscoverController ..> Post : ranks
```

**Notes:** `PostController` validates posts (<=10 files), omits `author_id` in JSON, cleans up Cloudinary assets, and serves 20/page feeds (FR-63–67, FR-71–74). `PostInteractionController` handles idempotent likes and moderated oldest-first comments (FR-68–70), while `DiscoverController` runs Turkish search, filters, and like ranking (FR-75–79).

#### 3.1.8 CMP-08 — Media Upload Service

```mermaid
classDiagram
    class UploadController {
        +sign_upload() Response
    }
    class MediaService {
        +UPLOAD_POLICIES: dict
        +generate_upload_signature(purpose: str) dict
        +delete_cloudinary_asset(public_id: str, resource_type: str) void
        +signed_proof_url(public_id: str, expires_in: int) str
    }
    UploadController --> MediaService : delegates
```

**Notes:** `MediaService` enforces upload formats, folders, and size limits (`10 MB` photos/proofs, `50 MB` videos), signs Cloudinary requests (`POST /api/uploads/sign`), generates 5-minute authenticated proof URLs (FR-25), and deletes obsolete assets after DB commits.

---

### 3.2 Sequence Diagrams

#### 3.2.1 Use Case Design Coverage Matrix

| UC ID | Use case name | Related FRs | Participating CMPs | Section | Owner |
|---|---|---|---|---|---|
| UC-01 | Sign up and verify e-mail | FR-01–FR-11, FR-33 | CMP-01/02, 03, 04 | 3.2.2 | Beyza |
| UC-02 | Log in and log out | FR-03, FR-12–FR-15, FR-35 | CMP-01/02, 03, 04 | 3.2.3 | Beyza |
| UC-03 | Reset a forgotten password | FR-05, FR-11, FR-16–FR-19 | CMP-01/02, 03, 04 | 3.2.4 | Beyza |
| UC-04 | View and edit a user profile | FR-20–FR-22 | CMP-01/02, 03, 04, 08 | 3.2.5 | Eslem |
| UC-05 | Request a new club or team | FR-23–FR-26 | CMP-01/02, 03, 05, 08 | 3.2.6 | Yusuf |
| UC-06 | Review a club request | FR-27–FR-29, FR-32, FR-34 | CMP-01, 03, 05, 08 | 3.2.7 | Yusuf |
| UC-07 | Change a club's Captain | FR-30–FR-32, FR-34 | CMP-01, 03, 05 | 3.2.8 | Yusuf |
| UC-08 | Manage member roles | FR-36–FR-40 | CMP-01/02, 03, 05 | 3.2.9 | Beyza |
| UC-09 | View and edit a club profile | FR-41, FR-42, FR-55 | CMP-01/02, 03, 05, 08 | 3.2.10 | Eslem |
| UC-10 | Join a club | FR-43–FR-45, FR-48 | CMP-01/02, 03, 05 | 3.2.11 | Eslem |
| UC-11 | Leave a club or remove member | FR-46, FR-47 | CMP-01/02, 03, 05, 06 | 3.2.12 | Eslem |
| UC-12 | Follow or unfollow a club | FR-48–FR-50 | CMP-01/02, 03, 05 | 3.2.13 | Yusuf |
| UC-13 | Manage club events | FR-51–FR-53, FR-56 | CMP-01/02, 03, 06 | 3.2.14 | Beyza |
| UC-14 | View an event and RSVP | FR-54–FR-59 | CMP-01/02, 03, 06 | 3.2.15 | Beyza |
| UC-15 | View the personal calendar | FR-60–FR-62 | CMP-01/02, 03, 06 | 3.2.16 | Beyza |
| UC-16 | Publish and manage posts | FR-63–FR-67 | CMP-01/02, 03, 07, 08 | 3.2.17 | Melih |
| UC-17 | Like and comment on posts | FR-68–FR-70 | CMP-01/02, 03, 07 | 3.2.18 | Yusuf |
| UC-18 | Browse feeds | FR-71–FR-74 | CMP-01/02, 03, 07 | 3.2.19 | Melih |
| UC-19 | Discover and search | FR-75–FR-79 | CMP-01/02, 03, 07 | 3.2.20 | Yusuf |
| UC-20 | Check login and role | FR-15, FR-32, FR-35, FR-39 | CMP-03 | 3.2.21 | Melih |

#### 3.2.2 UC-01 — Sign Up and Verify E-mail
**Task/FR:** T-03 (WBS-3.1, 3.2); FR-01–FR-11, FR-33 | **Actors:** UT-01, UT-07 | **Components:** CMP-01/02, 03, 04 | **Pre/Post:** `@itu.edu.tr` address → verified student account (`is_admin=false`).

```mermaid
sequenceDiagram
    actor V as Visitor
    participant UI as Client
    participant AC as AuthController
    participant AS as AuthService
    participant DB as TiDB
    participant EM as SMTP

    V->>UI: Submit name, email, password
    UI->>AC: POST /api/auth/register
    AC->>AS: validate_name, validate_itu_email, validate_password
    alt Valid & not verified
        AC->>DB: Insert/overwrite unverified User (30s cooldown)
        AC->>EM: send_verification_email(24h token)
        AC-->>UI: 201 Verification sent
        V->>AC: GET /api/auth/verify-email?token=...
        AC->>AS: load_verification_token(24h)
        AC->>DB: SET is_verified=true
        AC-->>V: 200 Account verified
    else Invalid / duplicate / cooldown
        AC-->>UI: 400 / 409 / 429 JSON error
    end
```

**Flow notes:** Clients verify password confirmation locally (FR-06). `AuthService` normalizes e-mails to lowercase, enforces 8-char/72-byte limits (FR-05), overwrites unverified accounts (FR-04), and limits e-mails to 1 per 30 s (FR-11). Expired tokens return `400` with `POST /api/auth/resend-verification` recovery (FR-09, FR-10).

#### 3.2.3 UC-02 — Log In and Log Out
**Task/FR:** T-04 (WBS-4.1, 4.2); FR-03, FR-12–FR-15 | **Actors:** UT-01..06 | **Components:** CMP-01/02, 03, 04 | **Pre/Post:** Verified account → 7-day JWT issued or revoked via `sessions_valid_after`.

```mermaid
sequenceDiagram
    actor U as User
    participant UI as Client
    participant AC as AuthController
    participant AS as AuthService
    participant DB as TiDB

    U->>UI: Submit email & password
    UI->>AC: POST /api/auth/login
    AC->>DB: SELECT User by lowercase email
    AC->>AS: verify_password(pw, hash)
    alt Matched & verified
        AC->>AS: issue_access_token(7d)
        AC-->>UI: 200 {access_token, user}
    else Unverified
        AC-->>UI: 403 Verify e-mail first
    else Wrong email or password
        AC-->>UI: 401 Invalid e-mail or password
    end

    U->>UI: Log out
    UI->>AC: POST /api/auth/logout (Bearer JWT)
    AC->>DB: UPDATE sessions_valid_after=next_cutoff
    AC-->>UI: 200 Logged out
```

**Flow notes:** Unknown e-mails and wrong passwords return the identical `401` message (FR-14); unverified accounts return `403` (FR-12). Logout updates `sessions_valid_after`, causing `AppFactory._is_token_revoked()` to reject older tokens with `401` on all devices (FR-15).

#### 3.2.4 UC-03 — Reset a Forgotten Password
**Task/FR:** T-04 (WBS-4.1, 4.2); FR-05, FR-11, FR-16–FR-19 | **Actors:** UT-01, UT-07 | **Components:** CMP-01/02, 03, 04 | **Pre/Post:** Reset requested → password updated; old links and JWTs invalidated.

```mermaid
sequenceDiagram
    actor V as Visitor
    participant UI as Client
    participant AC as AuthController
    participant AS as AuthService
    participant DB as TiDB
    participant EM as SMTP

    V->>UI: Forgot password(email)
    UI->>AC: POST /api/auth/forgot-password
    AC->>DB: Lookup User (30s cooldown)
    opt Account exists
        AC->>AS: generate_reset_token(uid, hash[-16:])
        AC->>EM: send_password_reset_email(link & code)
    end
    AC-->>UI: 200 Generic confirmation

    V->>UI: Submit token & new password
    UI->>AC: POST /api/auth/reset-password
    AC->>AS: validate_password & load_reset_token(30m)
    alt Valid token & matching hash[-16:]
        AC->>DB: UPDATE password_hash & sessions_valid_after
        AC-->>UI: 200 Password updated
    else Expired / replayed / invalid
        AC-->>UI: 400 Invalid or expired link
    end
```

**Flow notes:** Unregistered addresses receive the identical `200` message without sending mail (FR-17). Embedding `password_hash[-16:]` makes reset links single-use once the password changes (FR-19), and updating `sessions_valid_after` terminates prior sessions.

#### 3.2.5 UC-04 — View and Edit a User Profile
**Task/FR:** T-05; FR-20–FR-22 | **Actors:** UT-02, UT-08 | **Components:** CMP-01/02, 03, 04, 08
<!-- TODO [Eslem] (budget: ~120 words incl. diagram): Add compact sequenceDiagram + 2-sentence note for GET/PATCH /api/users/me, Cloudinary photo sign/delete, club_visibility, and GET /api/users/<id>. -->
*[Assigned to Eslem Azra Yılmaz.]*

#### 3.2.6 UC-05 — Request a New Club or Project Team
**Task/FR:** T-06; FR-23–FR-26 | **Actors:** UT-02, UT-08 | **Components:** CMP-01/02, 03, 05, 08 | **Pre/Post:** Verified student → `pending` club stored, private to requester and Admins.

```mermaid
sequenceDiagram
    actor S as Student
    participant UI as Client
    participant MS as Cloudinary
    participant CR as ClubRequestCtrl
    participant DB as TiDB

    S->>UI: Submit form & proof
    UI->>MS: Signed upload (club_proof, <=10MB)
    MS-->>UI: proof_url, proof_public_id
    UI->>CR: POST /api/club-requests (@student_only)
    alt Valid & no approved name clash
        CR->>DB: INSERT Club(status=pending)
        CR-->>UI: 201 {club_request}
    else Invalid / approved duplicate
        CR-->>UI: 400 / 409 error
    end
    UI->>CR: GET /api/club-requests/mine
    CR-->>UI: 200 {requests[status, rejection_reason]}
```

**Flow notes:** Only **approved** club names return `409`; pending/rejected names are allowed (FR-24). Request detail and 5-min proof URLs return `403` to anyone except the requester and Admins (FR-25).

#### 3.2.7 UC-06 — Review a Club Request
**Task/FR:** T-07; FR-27–FR-29, FR-32, FR-34 | **Actors:** UT-06, UT-08 | **Components:** CMP-01, 03, 05, 08 | **Pre/Post:** Admin on web → approved (requester becomes Captain) or rejected with reason.

```mermaid
sequenceDiagram
    actor A as Admin
    participant UI as WebClient
    participant AC as AdminCtrl
    participant MS as MediaService
    participant DB as TiDB

    A->>UI: Open pending queue
    UI->>AC: GET /api/admin/club-requests (@admin_required)
    AC->>DB: SELECT pending Clubs & duplicate flags
    AC->>MS: signed_proof_url(5m)
    AC-->>UI: 200 {requests[has_duplicate_pending_name, proof_signed_url]}
    alt Approve (FR-28)
        UI->>AC: POST .../approve
        AC->>DB: TX: status=approved + INSERT Membership(captain)
        AC-->>UI: 200 Approved (or 409 clash)
    else Reject (FR-29)
        UI->>AC: POST .../reject {reason}
        AC->>DB: SET status=rejected, rejection_reason
        AC-->>UI: 200 Rejected (or 400 empty)
    end
```

**Flow notes:** Non-admins get `403` and admin UI is web-only (FR-32, FR-34). Approval rolls back atomically on approved-name clash (`409`), keeping the request pending (FR-28).

#### 3.2.8 UC-07 — Change a Club's Captain
**Task/FR:** T-07; FR-30–FR-32, FR-34 | **Actors:** UT-06 | **Components:** CMP-01, 03, 05 | **Pre/Post:** Admin picks existing member → atomic Captain swap.

```mermaid
sequenceDiagram
    actor A as Admin
    participant UI as WebClient
    participant AC as AdminCtrl
    participant DB as TiDB

    A->>UI: Select approved club & member
    UI->>AC: POST /api/admin/clubs/{id}/captain (@admin_required)
    AC->>DB: Check approved Club & target Membership
    alt Existing non-captain member
        AC->>DB: TX: old Captain -> member + flush() -> new -> captain
        AC-->>UI: 200 {captain_id, members}
    else Non-member or already Captain
        AC-->>UI: 400 Refused
    end
```

**Flow notes:** Non-admins receive `403`; non-members receive `400` without changing roles (FR-31, FR-32). Flushing the demotion before promotion preserves `UNIQUE(captain_flag, club_id)` and takes effect immediately (FR-30, FR-39).

#### 3.2.9 UC-08 — Manage Member Roles
**Task/FR:** T-08 (WBS-8.1, 8.2); FR-36–FR-40 | **Actors:** UT-05 Captain | **Components:** CMP-01/02, 03, 05 | **Pre/Post:** Caller is Captain → Manager promoted/demoted or Captaincy handed over atomically.

```mermaid
sequenceDiagram
    actor C as Captain
    participant UI as Client
    participant AZ as AuthzMiddleware
    participant RC as RoleController
    participant DB as TiDB

    alt Promote / demote Manager (FR-37)
        C->>UI: Update member role
        UI->>AZ: PATCH /api/clubs/{id}/members/{uid}/role
        AZ->>RC: Verified Captain
        RC->>DB: UPDATE Membership SET role=member|manager
        RC-->>UI: 200 {membership}
    else Captain handover (FR-38)
        C->>UI: Select new Captain
        UI->>AZ: POST /api/clubs/{id}/captain-handover
        AZ->>RC: Verified Captain
        RC->>DB: TX: old Captain -> member + flush() -> new -> captain
        RC-->>UI: 200 Handover complete
    end
```

**Flow notes:** Non-captains receive `403`. Demoting the old Captain and calling `flush()` before promoting the new Captain inside one transaction preserves `UNIQUE(captain_flag, club_id)`. Role changes take effect on the very next request (FR-39).

#### 3.2.10 UC-09 — View and Edit a Club Profile Page
**Task/FR:** T-09; FR-41, FR-42, FR-55 | **Actors:** UT-02..06, UT-08 | **Components:** CMP-01/02, 03, 05, 08
<!-- TODO [Eslem] (budget: ~120 words incl. diagram): Add compact sequenceDiagram + 2-sentence note for GET /api/clubs/<id> (with event teasers) and PATCH /api/clubs/<id> logo cleanup. -->
*[Assigned to Eslem Azra Yılmaz.]*

#### 3.2.11 UC-10 — Join a Club
**Task/FR:** T-10; FR-43–FR-45, FR-48 | **Actors:** UT-02, UT-04/05 | **Components:** CMP-01/02, 03, 05
<!-- TODO [Eslem] (budget: ~120 words incl. diagram): Add compact sequenceDiagram + 2-sentence note for POST /membership-requests (409 duplicate guard) and approve/reject. -->
*[Assigned to Eslem Azra Yılmaz.]*

#### 3.2.12 UC-11 — Leave a Club or Remove a Member
**Task/FR:** T-10; FR-46, FR-47 | **Actors:** UT-03..05 | **Components:** CMP-01/02, 03, 05, 06
<!-- TODO [Eslem] (budget: ~120 words incl. diagram): Add compact sequenceDiagram + 2-sentence note for POST /leave (Captain guard), DELETE /members/<uid>, and member-only RSVP pruning. -->
*[Assigned to Eslem Azra Yılmaz.]*

#### 3.2.13 UC-12 — Follow or Unfollow a Club
**Task/FR:** T-11; FR-48–FR-50 | **Actors:** UT-02 | **Components:** CMP-01/02, 03, 05 | **Pre/Post:** Student on approved club → single `Follow` stored or removed idempotently.

```mermaid
sequenceDiagram
    actor S as Student
    participant UI as Client
    participant FC as FollowCtrl
    participant DB as TiDB

    alt Follow
        S->>UI: Tap Follow
        UI->>FC: POST /api/clubs/{id}/follow (@student_only)
        FC->>DB: Upsert Follow(uid, cid)
        FC-->>UI: 201 / 200 {is_following: true}
    else Unfollow
        S->>UI: Tap Unfollow
        UI->>FC: DELETE /api/clubs/{id}/follow
        FC->>DB: DELETE Follow(uid, cid)
        FC-->>UI: 200 {is_following: false}
    end
```

**Flow notes:** Admins receive `403`, unapproved clubs return `404`, and composite PK `(user_id, club_id)` guarantees idempotency. Following adds posts and public events to feeds/calendar without member-only access (FR-50).

#### 3.2.14 UC-13 — Manage Club Events
**Task/FR:** T-12 (WBS-12.1, 12.2); FR-51–FR-53, FR-56 | **Actors:** UT-04/05 | **Components:** CMP-01/02, 03, 06 | **Pre/Post:** Captain/Manager → event created, edited (pruning RSVPs if narrowed), or cascade-deleted.

```mermaid
sequenceDiagram
    actor M as Manager/Captain
    participant UI as Client
    participant AZ as AuthzMiddleware
    participant EC as EventController
    participant DB as TiDB

    M->>UI: Create / edit / delete event
    UI->>AZ: POST /clubs/{id}/events or PATCH/DELETE /events/{eid}
    AZ->>EC: Verified Captain/Manager
    alt Create or Edit
        EC->>EC: Parse UTC & validate starts_at > now, ends_at >= starts_at
        opt public -> members (FR-53)
            EC->>DB: DELETE non-member RSVPs
        end
        EC->>DB: INSERT/UPDATE Event
        EC-->>UI: 201/200 {event}
    else Delete
        EC->>DB: DELETE Event (cascades RSVPs)
        EC-->>UI: 200 Deleted
    end
```

**Flow notes:** Missing required fields, past start times, or `ends_at < starts_at` return `400` (FR-52). Narrowing visibility from `public` to `members` deletes non-member RSVPs in the same transaction (FR-53).

#### 3.2.15 UC-14 — View an Event and RSVP
**Task/FR:** T-12, T-13; FR-54–FR-59 | **Actors:** UT-02, UT-03 | **Components:** CMP-01/02, 03, 06 | **Pre/Post:** Authenticated user → authorized event/RSVP lists shown; single RSVP upserted before start.

```mermaid
sequenceDiagram
    actor U as Student/Member
    participant UI as Client
    participant EC as EventController
    participant DB as TiDB

    U->>UI: Open event
    UI->>EC: GET /api/events/{eid}
    EC->>DB: Fetch Event & check Membership if members-only
    alt Unauthorized on member-only
        EC-->>UI: 403 Members only
    else Authorized
        EC->>DB: Fetch going & not_going lists
        EC-->>UI: 200 {event, rsvp_counts, going, not_going}
    end

    U->>UI: Answer going / not_going
    UI->>EC: PUT /api/events/{eid}/rsvp (@student_only)
    alt starts_at > now & authorized
        EC->>DB: Upsert RSVP(user_id, event_id)
        EC-->>UI: 200 {rsvp, rsvp_counts}
    else Started or unauthorized
        EC-->>UI: 400 / 403 Refused
    end
```

**Flow notes:** Non-members receive `403` on member-only details/RSVPs (FR-54, FR-58, FR-59) and see only 3-field teasers on club pages (FR-55). Post-start RSVPs return `400` (FR-57); Platform Administrators receive `403`.

#### 3.2.16 UC-15 — View the Personal Calendar
**Task/FR:** T-14; FR-60–FR-62 | **Actors:** UT-02 | **Components:** CMP-01/02, 03, 06 | **Pre/Post:** Logged-in user → deduplicated upcoming authorized events sorted by start time with `going` highlights.

```mermaid
sequenceDiagram
    actor S as Student
    participant UI as Client
    participant EC as EventController
    participant DB as TiDB

    S->>UI: Open Calendar
    UI->>EC: GET /api/calendar?from=...&to=...
    EC->>DB: Fetch Memberships, Follows, RSVPs
    EC->>DB: SELECT upcoming Events (joined all OR followed public OR going public) ORDER BY starts_at
    EC-->>UI: 200 {events[{..., my_rsvp, highlighted}]}
    UI-->>S: Render in local time zone (highlight going)
```

**Flow notes:** Clamps `from` to `now` to exclude past events (FR-60), omits member-only events of merely followed clubs (FR-50), marks `highlighted` for `going` responses (FR-61), and links each row to UC-14 (FR-62).

#### 3.2.17 UC-16 — Publish and Manage Posts
**Task/FR:** T-15; FR-63–FR-67 | **Actors:** UT-04/05, UT-08 | **Components:** CMP-01/02, 03, 07, 08
<!-- TODO [Melih] (budget: ~120 words incl. diagram): Add compact sequenceDiagram + 2-sentence note for direct Cloudinary upload + POST/PATCH/DELETE /posts with cleanup. -->
*[Assigned to Melih Kart.]*

#### 3.2.18 UC-17 — Like and Comment on Posts
**Task/FR:** T-16; FR-68–FR-70 | **Actors:** UT-02, UT-04/05 | **Components:** CMP-01/02, 03, 07 | **Pre/Post:** Student/moderator acts on approved post → like count or comments updated.

```mermaid
sequenceDiagram
    actor U as Student/Mod
    participant UI as Client
    participant PI as InteractionCtrl
    participant DB as TiDB

    U->>UI: Like, comment, or moderate
    alt Like / Unlike (FR-68)
        UI->>PI: POST/DELETE /api/posts/{pid}/like
        PI->>DB: Upsert/delete Like & COUNT
        PI-->>UI: 201/200 {liked, like_count}
    else Comment (FR-69)
        UI->>PI: POST /api/posts/{pid}/comments {body}
        PI->>DB: Validate (<=2000) & INSERT Comment
        PI-->>UI: 201 {comment, comment_count}
    else Delete (FR-69, FR-70)
        UI->>PI: DELETE .../comments/{cid}
        PI->>DB: Owner or Captain/Manager -> DELETE
        PI-->>UI: 200 Deleted (or 403)
    end
```

**Flow notes:** `GET /comments` returns oldest-first pages (20/page) with author name, photo, time, and `can_delete` (FR-69). Admins receive `403` on writes, and members cannot delete others' comments (FR-70).

#### 3.2.19 UC-18 — Browse Feeds
**Task/FR:** T-17; FR-71–FR-74 | **Actors:** UT-02 | **Components:** CMP-01/02, 03, 07
<!-- TODO [Melih] (budget: ~110 words incl. diagram): Add compact sequenceDiagram + 2-sentence note for paginated (20/page) GET /api/feed (deduplicated) and GET /api/clubs/<id>/posts. -->
*[Assigned to Melih Kart.]*

#### 3.2.20 UC-19 — Discover and Search
**Task/FR:** T-18; FR-75–FR-79 | **Actors:** UT-02 | **Components:** CMP-01/02, 03, 07 | **Pre/Post:** Logged-in user queries → 20/page approved clubs, upcoming public events, or popular posts.

```mermaid
sequenceDiagram
    actor U as User
    participant UI as Client
    participant DC as DiscoverCtrl
    participant DB as TiDB

    U->>UI: Search or filter Discover
    alt Clubs tab
        UI->>DC: GET /api/discover/clubs?q&category&kind&page
        DC->>DB: Approved Clubs (ı->i, utf8mb4_0900_ai_ci)
        DC-->>UI: 200 {clubs, total, has_next}
    else Events tab
        UI->>DC: GET /api/discover/events?q&event_type&page
        DC->>DB: Upcoming public Events ORDER BY starts_at
        DC-->>UI: 200 {events, total, has_next}
    else Posts tab
        UI->>DC: GET /api/discover/posts?category&page
        DC->>DB: Approved Posts ORDER BY like_count DESC
        DC-->>UI: 200 {posts, total, has_next}
    end
```

**Flow notes:** Search folds `ı → i` with `autoescape=True`, combining search and filters at 20 items/page (FR-76, FR-77, FR-79). Pending/rejected clubs, member-only events, and past events are strictly excluded (FR-78).

#### 3.2.21 UC-20 — Check Login and Role *(Supporting)*
**Task/FR:** T-08; FR-15, FR-32, FR-35, FR-39 | **Actors:** All Authenticated | **Components:** CMP-03
<!-- TODO [Melih] (budget: ~110 words incl. diagram): Add compact sequenceDiagram + 2-sentence note for JWT signature/cutoff check + live DB role check in AuthzMiddleware. -->
*[Assigned to Melih Kart.]*

---

### 3.3 Data Flow Diagrams

#### 3.3.1 Level 0 — Context Diagram

```mermaid
flowchart LR
    V["UT-01 Visitor"]
    U["UT-02..05 Student / Club Roles"]
    A["UT-06 Platform Admin"]
    P0(("0<br/>Clublibrary"))
    EM["UT-07 Gmail SMTP"]
    MS["UT-08 Cloudinary"]

    V <-->|"Auth requests / JWT, status"| P0
    U <-->|"Profiles, clubs, events, posts / pages, feeds"| P0
    A <-->|"Decisions, Captain changes / queue, proofs"| P0
    P0 <-->|"Verify & reset mail / status"| EM
    P0 <-->|"Upload signatures, proof URLs, deletes / metadata"| MS
```

**Diagram notes:** Balanced with Requirements Analysis Level 0: three human actor groups interact over HTTPS, while Gmail SMTP and Cloudinary are the only external systems. Media traffic now exchanges signed upload parameters and short-lived proof URLs rather than proxying binaries through Flask.

#### 3.3.2 Level 1 — Main System Processes

```mermaid
flowchart LR
    V["Visitor"]
    U["Student / Club Roles"]
    A["Admin"]
    EM["Gmail SMTP"]
    MS["Cloudinary"]

    P1(("1.0 Accounts<br/>& Profiles"))
    P2(("2.0 Clubs,<br/>Joins & Roles"))
    P3(("3.0 Events,<br/>RSVP & Calendar"))
    P4(("4.0 Posts,<br/>Feeds & Discover"))
    P5(("5.0 Platform<br/>Admin"))

    D1[("D1 Users")]
    D2[("D2 Clubs & Roles")]
    D3[("D3 Events & RSVPs")]
    D4[("D4 Posts & Actions")]

    V <-->|"Auth / JWT"| P1
    U <-->|"Profile, logout / profile"| P1
    P1 <--> EM
    P1 <--> MS
    P1 <--> D1

    U <-->|"Requests, edits, roles / club pages"| P2
    P2 <--> MS
    D1 --> P2
    P2 <--> D2
    P2 -->|"Prune private RSVPs"| D3

    U <-->|"Events, RSVPs, calendar"| P3
    D1 --> P3
    D2 --> P3
    P3 <--> D3

    U <-->|"Posts, likes, search / feeds"| P4
    P4 <--> MS
    D1 --> P4
    D2 --> P4
    D3 --> P4
    P4 <--> D4

    A <-->|"Approve, reject, Captain"| P5
    P5 <-->|"5-min proof URL"| MS
    D1 --> P5
    P5 <--> D2
```

| Process | Name | Inputs | Outputs | Data Stores | FRs / UCs |
|---|---|---|---|---|---|
| **1.0** | Accounts & Profiles | Sign-up, verify, login, logout, reset, profile edits | JWT, mail, photo signatures, profiles | D1, D2 (read) | FR-01–22, 33, 35; UC-01–04, 20 |
| **2.0** | Clubs, Joins & Roles | Club/join requests, club edits, follows, roles | Club pages, member lists, RSVP prune | D1, D2, D3 | FR-23–26, 36–50; UC-05, 08–12 |
| **3.0** | Events, RSVP & Calendar | Event CRUD, RSVPs, calendar queries | Full events, teasers, RSVP lists, calendar | D1, D2, D3 | FR-51–62; UC-13–15 |
| **4.0** | Posts, Feeds & Discover | Post CRUD, likes, comments, search/filters | Paginated feeds, comments, Discover lists | D1–D4 | FR-63–79; UC-16–19 |
| **5.0** | Platform Admin | Approval/rejection reasons, Captain changes | Pending queue, proof URLs, role updates | D1, D2 | FR-27–34; UC-06, 07 |

**Diagram notes:** All external flows balance with Level 0. `D1` stores `sessions_valid_after`, `last_email_sent_at`, and `club_visibility` directly on `users`, eliminating the separate `REVOKED_TOKEN` store.

#### 3.3.3 Level 2 — Process 1.0 (Account, Session & Profile Management)

**Parent:** 1.0 — Accounts & Profiles | **Tasks:** T-03–T-05 (WBS-3.1, 4.1, 5.1) | **UCs/FRs:** UC-01–04, UC-20; FR-01–22, FR-33, FR-35 | **Reason:** Decomposes security-critical token signing, 30 s rate limiting, stateless session revocation, Cloudinary photo cleanup, and `club_visibility` filtering.

```mermaid
flowchart LR
    V["Visitor"]
    U["User"]
    EM["Gmail SMTP"]
    MS["Cloudinary"]
    D1[("D1 Users")]
    D2[("D2 Clubs & Roles")]

    P11(("1.1 Register<br/>& Verify"))
    P12(("1.2 Login &<br/>Revoke"))
    P13(("1.3 Reset<br/>Password"))
    P14(("1.4 Manage<br/>Profile"))

    V <-->|"Sign-up, verify / status"| P11
    P11 <-->|"30s check, save/verify"| D1
    P11 -->|"24h verify mail"| EM

    V <-->|"Credentials / 7d JWT"| P12
    U <-->|"JWT, logout / status"| P12
    P12 <-->|"Hash & cutoff check"| D1

    V <-->|"Email, token, new pw"| P13
    P13 <-->|"30s check, hash[-16:], update"| D1
    P13 -->|"30m reset mail"| EM

    U <-->|"Edits, visibility / profile"| P14
    P14 <--> D1
    D2 -->|"Approved clubs"| P14
    P14 <-->|"Sign/delete photo"| MS
```

| Subprocess | Name | Inputs | Outputs | Purpose |
|---|---|---|---|---|
| **1.1** | Register & Verify | Name, `@itu.edu.tr`, password, verify token | User row, 24 h e-mail, activation status | Enforces domain, bcrypt limits (FR-05), unverified overwrite (FR-04), 30 s cooldown (FR-11). |
| **1.2** | Login & Revoke | Credentials, Bearer JWT, logout | 7-day JWT, updated `sessions_valid_after`, `401`/`403` | Authenticates verified accounts and revokes prior tokens across all devices (FR-12–15). |
| **1.3** | Reset Password | E-mail, 30 m token/code, new password | Reset e-mail, new `password_hash` & cutoff | Validates `password_hash[-16:]`, updates password, voids older links/sessions (FR-16–19). |
| **1.4** | Manage Profile | Profile edits, `club_visibility`, photo metadata | Own/public profile, upload signature, delete call | Persists edits, filters visible clubs server-side, deletes old Cloudinary photos (FR-20–22). |

**Diagram notes:** All flows crossing Process 1.0's boundary balance with Level 1 (Visitor, User, Gmail SMTP, Cloudinary, `D1`, and read-only `D2`).

#### 3.3.4 DFD Updates from Requirements Analysis

| Diagram / Process | Change from Requirements Analysis (v1.0) | Reason for change | Related FR / CMP |
|---|---|---|---|
| **D1 & Process 1.0** | Replaced `REVOKED_TOKEN` table and `password_changed_at` with `sessions_valid_after`, `last_email_sent_at`, and `club_visibility` on `users`. | O(1) logout without growing a token table; `password_hash[-16:]` in reset tokens voids old links; `club_visibility` enforces profile privacy server-side. | FR-11, FR-15, FR-19, FR-20; CMP-03, CMP-04 |
| **Level 0/1 & Processes 1.0/2.0/4.0** | Replaced proxied media uploads with signed direct-to-Cloudinary params (`POST /api/uploads/sign`) and 5-min signed proof URLs. | Satisfies Vercel's 4.5 MB payload limit while enforcing file types, sizes, and authenticated proof access. | FR-21, FR-23, FR-25, FR-64; NFR-24; CMP-08 |
| **D2 & Processes 2.0/5.0** | Added generated unique columns (`approved_name`, `captain_flag`, `pending_flag`) and atomic demote-before-promote handover. | Guarantees DB-level uniqueness on TiDB Cloud for approved club names, single Captain, and single pending join request. | FR-24, FR-28, FR-36, FR-38, FR-44; CMP-05 |
| **Level 2 (Process 1.0)** | Added Level 2 decomposition of Process 1.0 (complementing Processes 2.0/3.0 from Requirements Analysis). | Captures implemented security flows (token signing, cooldowns, cutoff revocation, and visibility filtering). | FR-01–22; CMP-03, CMP-04, CMP-08 |
