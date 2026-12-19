# Software Engineering — Design Specification

## Cover Page

|Field|Details|
|---|---|
|**Course**|BLG 411E Software Engineering|
|**Report name**|Design Specification|
|**Project title**|Clublibrary – Student Clubs & Project Teams Social Platform|
|**Group name / number**|Al-ı Memnu|
|**Group members**|Melih Kart — 150200701, Beyza Arısan — 150230069, Eslem Azra Yılmaz — 150220110, Yusuf Erdem Cıdık — 040230205|
|**Instructor**|Ayşe Tosun Kühn, Tolga Ovatman|
|**Submission date**|2026-12-20|
|**Document version**|1.0|

---

## Change Log

|Version|Date|Author(s)|Section(s) affected|Change type|Description of change|
|---|---|---|---|---|---|
|0.1|2026-12-16|Beyza Arısan|Cover Page, Sections 1, 2, 3.1 (CMP-03/04/06/08), 3.2 (Matrix, UC-01–03, UC-08, UC-13–15), 3.3|Added|Initial design draft: system architecture, component decomposition (`CMP-01`–`CMP-08`), core backend class/sequence diagrams, updated Level 0–2 DFDs, and teammate templates.|
|0.2|2026-12-17|Yusuf Erdem Cıdık|Sections 3.1 (CMP-05, CMP-07), 3.2 (UC-05–07, UC-12, UC-17, UC-19)|Added|Added class diagrams for `CMP-05` and `CMP-07` and sequence diagrams for club requests, admin review/captain change, follows, likes/comments, and Discover.|
|0.3|2026-12-18|Melih Kart|All|Added, Updated|Added CMP-02 and the sequence diagrams of UC-16, UC-18, and UC-24; aligned all sections with the template and the requirements v1.1.|
|0.4|2026-12-19|Eslem Azra Yılmaz|Sections 3.1 (CMP-01), 3.2 (UC-04, UC-09–UC-11, UC-21–UC-23)|Added|Added the class diagram of the web application (`CMP-01`) and the sequence diagrams of profiles, the club page, joining and leaving, editing the club page, membership requests, and removing members.|
|1.0|2026-12-19|Beyza Arısan|Cover Page, Change Log|Updated|Finalized document version 1.0 for `design-spec-v1.0` release.|

---

## 1. Introduction

This Design Specification defines the architecture, component decomposition (`CMP-01`–`CMP-08`), low-level class and sequence designs, and refined Data Flow Diagrams (DFDs) for **Clublibrary**, a web and mobile social platform for student clubs and project teams at Istanbul Technical University (ITU).

All identifiers remain consistent with the **Project Plan (v1.1)** (`T-01`–`T-21`, `D-01`–`D-10`, `WBS-1.1`–`WBS-21.4`) and **Requirements Specification / Analysis (v1.1)** (`FR-01`–`FR-80`, `NFR-01`–`NFR-24`, `UT-01`–`UT-08`, `UC-01`–`UC-19`, `UC-21`–`UC-24`). Section 2 details the architecture and components; Section 3 covers class diagrams, per-use-case sequence diagrams, and updated Level 0–2 DFDs.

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

**System architecture notes:** The clients call the API over HTTPS with JSON bodies and a JWT. Only the API accesses the database on TiDB Cloud and sends mail through Gmail SMTP; files go from the clients straight to Cloudinary with a signature from the API.

**Architectural decisions and constraints:**
- **Vercel 4.5 MB limit (NFR-24, R-04):** Backend issues short-lived HMAC signatures (`POST /api/uploads/sign`) so <=10 MB photos/proofs and <=50 MB videos upload directly to Cloudinary without exposing `api_secret`.
- **Stateless auth & instant revocation (FR-13, FR-15, FR-19):** 7-day JWTs suit serverless hosting. `users.sessions_valid_after` revokes all prior tokens on logout/password reset in O(1) without a token-blocklist table; reset tokens embed `password_hash[-16:]` so password changes invalidate earlier reset links.
- **Live RBAC checks (FR-39, R-08):** Role decorators query `users` and `memberships` per request so role changes take effect immediately without re-login.
- **TiDB reliability & Turkish search (NFR-16, R-09):** `pool_pre_ping=True`, `pool_recycle=280`, and `SET time_zone = '+00:00'` keep connections healthy and UTC-aligned (`/api/health/db`). Sorting uses `utf8mb4_0900_ai_ci`; search folds `ı → i` for Turkish queries.
- **DB-enforced invariants (NFR-17, D-05):** Generated unique columns enforce one Captain per club (`captain_flag`), one pending join request (`pending_flag`), and unique names among approved clubs only (`approved_name`).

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

|ID|Component|Package / Files|Responsibilities|Inputs → Outputs|Tasks / FRs|
|---|---|---|---|---|---|
|**CMP-01**|Web Application|`frontend/` (`app/`, `components/`, `lib/`)|Responsive web UI, session storage, direct uploads, web-only admin dashboard.|User actions → pages, API calls|T-02–T-18; FR-01–FR-80|
|**CMP-02**|Mobile Application|`mobile/src/` (`app/`, `screens/`, `api/`)|Android/iOS Expo Router UI, token persistence, direct uploads (no admin).|User actions → screens, API calls|T-02–T-18 (excl. T-07)|
|**CMP-03**|API Gateway & Core|`backend/api/` (`__init__`, `config`, `extensions`, `errors`, `authz`, `health`)|App factory, UTC DB hook, CORS, JWT blocklist, JSON errors, RBAC decorators, health checks.|Request, JWT → user and role, or `401`/`403`|T-01, T-08; FR-15, FR-32, FR-35, FR-39|
|**CMP-04**|Account & Profile|`routes/auth`, `users`; `services/auth_service`, `email_service`, `profile_service`|Sign-up, verification, login/logout, password reset, 30 s e-mail limit, profiles & `club_visibility`.|Credentials, profile edits → JWT, e-mails, profiles|T-03–T-05; FR-01–FR-22, FR-33, FR-48, FR-80|
|**CMP-05**|Club, Role & Admin|`routes/clubs`, `roles`, `club_requests`, `admin`, `follows`|Club requests/proofs, admin approval & Captain change, club profiles, memberships, follows, roles.|Requests, decisions → club pages, member lists|T-06–T-11; FR-23–FR-50, FR-80|
|**CMP-06**|Event & Calendar|`routes/events`|Event CRUD, past-date/end-time validation, teasers, RSVP upserts/lists, personal calendar.|Event data, RSVPs → events, teasers, calendar|T-12–T-14; FR-51–FR-62|
|**CMP-07**|Content & Discovery|`routes/posts`, `post_interactions`, `discover`|Post/media CRUD, likes, moderated comments, 20/page feeds, Discover & Turkish search/filters.|Posts, likes, comments, searches → feeds, Discover lists|T-15–T-18; FR-63–FR-79|
|**CMP-08**|Media Upload|`routes/uploads`, `services/media_service`|Per-purpose upload policies, HMAC upload signatures, 5-min proof URLs, asset deletion.|Upload purpose → signatures, proof URLs|T-05, T-06, T-09, T-15; FR-21, FR-23, FR-25, FR-42, FR-64, FR-66|

---

## 3. Low Level Design

### 3.1 Class Diagrams

#### 3.1.1 CMP-01 — Web Application
```mermaid
classDiagram
    class Page {
        +params: PageProps
        +render() JSX
    }
    class AppShell {
        +session: Session
        +logout() Promise
    }
    class SessionStore {
        +saveSession(session) void
        +loadSession() Session
        +endSession() void
    }
    class useRemoteData {
        +data: T
        +reload() void
    }
    class ClubsApi {
        +getClub(token, id) Promise
        +updateClub(token, id, changes) Promise
        +requestToJoin(token, id) Promise
        +leaveClub(token, id) Promise
    }
    class Uploads {
        +uploadFile(token, purpose, file) Promise
    }
    class ApiClient {
        +request(path, options) Promise
    }
    AppShell --> Page : wraps
    AppShell --> SessionStore : reads, clears
    Page --> useRemoteData : loads
    useRemoteData ..> SessionStore : 401 ends session
    Page ..> ClubsApi : calls
    ClubsApi --> Uploads : sends logo
    ClubsApi --> ApiClient
    Uploads --> ApiClient : asks signature
```

**Notes:** `Page` stands for the 28 `page.tsx` files of the Next.js App Router in `frontend/app/`. Those in the `(app)` group open inside `AppShell`, which sends a logged-out user to `/login?next=` (FR-35). The `auth`, `profile`, `events`, `posts`, `discover`, and `club-requests` modules are built like `ClubsApi`. `SessionStore` keeps the token in the browser's `localStorage`; a `401` ends the session (FR-13, FR-15).

#### 3.1.2 CMP-02 — Mobile Application
```mermaid
classDiagram
    class Screen {
        +props: ScreenProps
        +render() View
    }
    class SessionContext {
        +user: User
        +isRestoring: boolean
        +signOut() Promise
        +endSession(message) Promise
    }
    class usePagedList {
        +items: Item[]
        +hasNext: boolean
        +loadNext() void
    }
    class AuthApi {
        +login(input) Promise
        +restoreSession() Promise
        +logout() Promise
    }
    class PostsApi {
        +fetchFeed(page) Promise
        +uploadPostMedia(file) Promise
        +createPost(clubId, input) Promise
        +deletePost(postId) Promise
    }
    class UploadsApi {
        +signUpload(purpose) Promise
        +uploadFile(file, sign) Promise
    }
    class ApiClient {
        -accessToken: string
        +request(path, options) Promise
    }
    class SessionStore {
        +saveSession(token, user) Promise
        +loadSession() Promise
    }
    Screen --> usePagedList : lists
    Screen ..> SessionContext : 401 ends session
    Screen ..> PostsApi : calls
    SessionContext --> AuthApi : restores, logs out
    AuthApi --> SessionStore : keeps token
    AuthApi --> ApiClient
    PostsApi --> UploadsApi : sends files
    PostsApi --> ApiClient
    UploadsApi --> ApiClient : asks signature
```

**Notes:** `Screen` stands for the 21 components in `src/screens/`, which the Expo Router files in `src/app/` open only for a logged-in user (FR-35). The `clubs`, `events`, `users`, and `discover` modules are built like `PostsApi`. `SessionStore` uses the device's secure storage (FR-13); a `401` ends the session (FR-15).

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

**Notes:** `AppFactory` registers blueprints, MySQL UTC hooks, unified error handlers, and `sessions_valid_after` JWT checks. `AuthzMiddleware` enforces live DB role permissions across all protected routes (FR-32, FR-35, FR-39; NFR-03). This login and role check precedes every use case except UC-01, UC-03, and logging in: an invalid or revoked token returns `401`, a missing role `403`.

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

**Notes:** `AuthService` handles lowercase `@itu.edu.tr` validation, 8-char/72-byte bcrypt limits (FR-05), 30 s e-mail cooldowns (FR-11), and token signing. `ProfileService` enforces server-side `club_visibility` (`clubs_and_roles`, `clubs_only`, `hidden`) on profiles (FR-80).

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
        +get_club_profile(club_id) Response
        +update_club_profile(club_id) Response
        +list_club_members(club_id) Response
        +create_membership_request(club_id) Response
        +approve_membership_request(club_id, request_id) Response
        +reject_membership_request(club_id, request_id) Response
        +leave_club(club_id) Response
        +remove_member(club_id, user_id) Response
    }
    class RoleController {
        +update_member_role(club_id, user_id) Response
        +captain_handover(club_id) Response
    }
    class ClubRequestController {
        +create_club_request() Response
        +list_my_club_requests() Response
        +get_club_request_proof(request_id) Response
    }
    class AdminController {
        +list_club_requests() Response
        +approve_club_request(request_id) Response
        +reject_club_request(request_id) Response
        +change_club_captain(club_id) Response
    }
    class FollowController {
        +follow_club(club_id) Response
        +unfollow_club(club_id) Response
    }
    Club "1" *-- "0..*" Membership
    Club "1" *-- "0..*" MembershipRequest
    Club "1" *-- "0..*" Follow
    ClubController --> Club
    ClubController --> Membership
    ClubController --> MembershipRequest
    RoleController --> Membership
    ClubRequestController --> Club
    AdminController --> Club
    AdminController --> Membership
    FollowController --> Follow
```

**Notes:** Generated columns (`approved_name`, `captain_flag`, `pending_flag`) enforce unique approved names, single Captain, and single pending join request in TiDB. The controllers (`clubs`, `roles`, `club_requests`, `admin`, `follows`) enforce atomic Captain swaps, `club_visibility` filtering of member lists (FR-80), and private RSVP pruning (FR-46, FR-47).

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
        +create_post(club_id) Response
        +update_post(post_id) Response
        +delete_post(post_id) Response
        +get_club_feed(club_id) Response
        +get_home_feed() Response
    }
    class PostInteractionController {
        +like_post(post_id) Response
        +unlike_post(post_id) Response
        +list_post_comments(post_id) Response
        +create_post_comment(post_id) Response
        +delete_post_comment(post_id, comment_id) Response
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

|Use case ID|Use case name|Related functional requirement ID(s)|Participating component ID(s)|Diagram reference|
|---|---|---|---|---|
|UC-01|Sign up and verify e-mail address|FR-01–FR-11|CMP-01/02, 03, 04|3.2.2|
|UC-02|Log in and log out|FR-03, FR-12–FR-15, FR-35|CMP-01/02, 03, 04|3.2.3|
|UC-03|Reset a forgotten password|FR-05, FR-11, FR-16–FR-19|CMP-01/02, 03, 04|3.2.4|
|UC-04|View and edit a user profile|FR-20–FR-22, FR-80|CMP-01/02, 03, 04, 08|3.2.5|
|UC-05|Request a new club or project team|FR-23–FR-26|CMP-01/02, 03, 05, 08|3.2.6|
|UC-06|Review a club request|FR-27–FR-29, FR-32–FR-34|CMP-01, 03, 05, 08|3.2.7|
|UC-07|Change a club's Captain|FR-30–FR-32|CMP-01, 03, 05|3.2.8|
|UC-08|Manage member roles|FR-35–FR-40|CMP-01/02, 03, 05|3.2.9|
|UC-09|View a club profile page|FR-41, FR-55, FR-80|CMP-01/02, 03, 05|3.2.10|
|UC-10|Request to join a club|FR-43, FR-44, FR-48|CMP-01/02, 03, 05|3.2.11|
|UC-11|Leave a club|FR-46|CMP-01/02, 03, 05, 06|3.2.12|
|UC-12|Follow or unfollow a club|FR-48–FR-50|CMP-01/02, 03, 05|3.2.13|
|UC-13|Manage club events|FR-51–FR-53, FR-56|CMP-01/02, 03, 06|3.2.14|
|UC-14|View an event and RSVP|FR-54–FR-59|CMP-01/02, 03, 06|3.2.15|
|UC-15|View the personal calendar|FR-60–FR-62|CMP-01/02, 03, 06|3.2.16|
|UC-16|Publish and manage posts|FR-63–FR-67|CMP-01/02, 03, 07, 08|3.2.17|
|UC-17|Like and comment on posts|FR-68, FR-69|CMP-01/02, 03, 07|3.2.18|
|UC-18|Browse feeds|FR-67, FR-71–FR-74|CMP-01/02, 03, 07|3.2.19|
|UC-19|Discover and search|FR-75–FR-79|CMP-01/02, 03, 07|3.2.20|
|UC-21|Edit a club profile page|FR-42|CMP-01/02, 03, 05, 08|3.2.21|
|UC-22|Decide on a membership request|FR-45|CMP-01/02, 03, 05|3.2.22|
|UC-23|Remove a member|FR-47|CMP-01/02, 03, 05, 06|3.2.23|
|UC-24|Moderate comments|FR-70|CMP-01/02, 03, 07|3.2.24|

Every use case of the Requirements Specification v1.1 is covered. The login and role check (UC-20 in v1.0) is now their shared pre-condition, designed in CMP-03 (Section 3.1.3).

**Actors:** UT-01 Visitor, UT-02 Student, UT-03 Member, UT-04 Manager, UT-05 Captain, UT-06 Platform Administrator, UT-07 E-mail service, UT-08 Media storage service.

#### 3.2.2 UC-01 — Sign Up and Verify E-mail

|Field|Description|
|---|---|
|**Use case ID**|UC-01|
|**Use case name**|Sign up and verify e-mail address|
|**Related Project Plan task(s)**|T-03 (WBS-3.1, 3.2)|
|**Related functional requirement(s)**|FR-01–FR-11|
|**Actor(s)**|UT-01, UT-07|
|**Participating components**|CMP-01/02, 03, 04|
|**Pre-condition(s)**|Visitor has an `@itu.edu.tr` address.|
|**Post-condition(s)**|Verified student account (`is_admin=false`).|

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

**Main success flow:** `AuthController` validates the input through `AuthService` (lowercase address, password of 8 characters to 72 bytes, FR-05), stores the unverified `User`, and mails a 24-hour link; `verify_email` checks the token and sets `is_verified`.

**Alternative / exception flows:** Clients reject a wrong password confirmation (FR-06). Invalid input returns `400`, a verified address `409`, a second e-mail within 30 s `429` (FR-11); unverified accounts are overwritten (FR-04). Expired links return `400` and can be resent (FR-09, FR-10).

#### 3.2.3 UC-02 — Log In and Log Out

|Field|Description|
|---|---|
|**Use case ID**|UC-02|
|**Use case name**|Log in and log out|
|**Related Project Plan task(s)**|T-04 (WBS-4.1, 4.2)|
|**Related functional requirement(s)**|FR-03, FR-12–FR-15, FR-35|
|**Actor(s)**|UT-01, UT-02, UT-06|
|**Participating components**|CMP-01/02, 03, 04|
|**Pre-condition(s)**|Verified account.|
|**Post-condition(s)**|7-day JWT issued, or all tokens revoked via `sessions_valid_after`.|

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

**Main success flow:** `login` finds the `User` by lowercase e-mail, verifies the password through `AuthService`, and returns a 7-day JWT. `logout` moves `sessions_valid_after`, so `AppFactory._is_token_revoked()` rejects older tokens on every device (FR-15).

**Alternative / exception flows:** Unknown e-mails and wrong passwords get the same `401` (FR-14); unverified accounts get `403` (FR-12).

#### 3.2.4 UC-03 — Reset a Forgotten Password

|Field|Description|
|---|---|
|**Use case ID**|UC-03|
|**Use case name**|Reset a forgotten password|
|**Related Project Plan task(s)**|T-04 (WBS-4.1, 4.2)|
|**Related functional requirement(s)**|FR-05, FR-11, FR-16–FR-19|
|**Actor(s)**|UT-01, UT-07|
|**Participating components**|CMP-01/02, 03, 04|
|**Pre-condition(s)**|Verified account.|
|**Post-condition(s)**|Password updated; old links and JWTs invalidated.|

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

**Main success flow:** `forgot_password` mails a 30-minute link and code whose token embeds `password_hash[-16:]`. `reset_password` validates token and password, stores the new hash, and moves `sessions_valid_after`, ending earlier sessions.

**Alternative / exception flows:** Unregistered addresses get the same `200` without mail (FR-17). Used or expired tokens return `400`, as the embedded hash no longer matches (FR-19).

#### 3.2.5 UC-04 — View and Edit a User Profile

|Field|Description|
|---|---|
|**Use case ID**|UC-04|
|**Use case name**|View and edit a user profile|
|**Related Project Plan task(s)**|T-05 (WBS-5.1, 5.2)|
|**Related functional requirement(s)**|FR-20–FR-22, FR-80|
|**Actor(s)**|UT-02, UT-08|
|**Participating components**|CMP-01/02, 03, 04, 08|
|**Pre-condition(s)**|Logged-in, verified user (FR-35); editing only the own profile.|
|**Post-condition(s)**|Viewer sees the clubs `club_visibility` allows; saved values shown, old photo deleted.|

```mermaid
sequenceDiagram
    actor S as Student
    participant UI as Client
    participant UP as UserProfileController
    participant PS as ProfileService
    participant UC as UploadController
    participant MS as Cloudinary
    participant DB as TiDB

    S->>UI: Open a user's profile
    UI->>UP: GET /api/users/{id}
    UP->>PS: visible_clubs_for(target, viewer)
    UP-->>UI: 200 {user, clubs | null, clubs_hidden}
    S->>UI: Edit own profile (+ new photo)
    UI->>UC: POST /api/uploads/sign {profile_photo}
    UI->>MS: Upload photo (<=10MB)
    MS-->>UI: photo_url, photo_public_id
    UI->>UP: PATCH /api/users/me
    UP->>DB: UPDATE User, COMMIT
    UP->>MS: Delete old photo
    UP-->>UI: 200 {user}
```

**Main success flow:** `get_user_profile` returns public fields; `ProfileService` filters clubs by the owner's `club_visibility` (FR-80). `update_own_profile` saves changed fields and the signed upload's URL, then deletes the old photo after commit (FR-21).

**Alternative / exception flows:** Unknown or unverified users return `404`. Empty name or invalid year returns `400`. `hidden` returns `clubs: null`; owners and administrators always see roles.

#### 3.2.6 UC-05 — Request a New Club or Project Team

|Field|Description|
|---|---|
|**Use case ID**|UC-05|
|**Use case name**|Request a new club or project team|
|**Related Project Plan task(s)**|T-06|
|**Related functional requirement(s)**|FR-23–FR-26|
|**Actor(s)**|UT-02, UT-08|
|**Participating components**|CMP-01/02, 03, 05, 08|
|**Pre-condition(s)**|Verified student.|
|**Post-condition(s)**|`pending` club stored, private to requester and Admins.|

```mermaid
sequenceDiagram
    actor S as Student
    participant UI as Client
    participant UC as UploadController
    participant MS as Cloudinary
    participant CR as ClubRequestController
    participant DB as TiDB

    S->>UI: Submit form & proof
    UI->>UC: POST /api/uploads/sign {purpose}
    UC-->>UI: 200 {upload_url, signature, ...}
    UI->>MS: Upload proof (club_proof, <=10MB)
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

**Main success flow:** The client gets an upload signature, sends the proof to Cloudinary, and posts the form with the proof's URL and ID. `create_club_request` stores a `pending` `Club`; `list_my_club_requests` shows status and rejection reason.

**Alternative / exception flows:** Only approved names return `409`; pending and rejected ones are allowed (FR-24). Details and 5-minute proof URLs return `403` to all but the requester and administrators (FR-25).

#### 3.2.7 UC-06 — Review a Club Request

|Field|Description|
|---|---|
|**Use case ID**|UC-06|
|**Use case name**|Review a club request|
|**Related Project Plan task(s)**|T-07|
|**Related functional requirement(s)**|FR-27–FR-29, FR-32–FR-34|
|**Actor(s)**|UT-06, UT-08|
|**Participating components**|CMP-01, 03, 05, 08|
|**Pre-condition(s)**|Administrator on the web (team-created account, FR-33); pending request.|
|**Post-condition(s)**|Approved (requester becomes Captain) or rejected with reason.|

```mermaid
sequenceDiagram
    actor A as Admin
    participant UI as WebClient
    participant AC as AdminController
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

**Main success flow:** `list_club_requests` returns pending requests with a duplicate-name flag and a 5-minute proof URL. `approve_club_request` approves the club and makes the requester Captain in one transaction (FR-28); `reject_club_request` stores the reason (FR-29).

**Alternative / exception flows:** Non-administrators get `403`; the screens are web-only (FR-32, FR-34). A clash with an approved name rolls the approval back (`409`); an empty reason returns `400`.

#### 3.2.8 UC-07 — Change a Club's Captain

|Field|Description|
|---|---|
|**Use case ID**|UC-07|
|**Use case name**|Change a club's Captain|
|**Related Project Plan task(s)**|T-07|
|**Related functional requirement(s)**|FR-30–FR-32|
|**Actor(s)**|UT-06|
|**Participating components**|CMP-01, 03, 05|
|**Pre-condition(s)**|Administrator; the chosen user is a member.|
|**Post-condition(s)**|Captain role moved to the chosen member.|

```mermaid
sequenceDiagram
    actor A as Admin
    participant UI as WebClient
    participant AC as AdminController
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

**Main success flow:** `change_club_captain` checks the club and the chosen member, then demotes the old Captain, flushes, and promotes the new one in one transaction, keeping `UNIQUE(captain_flag, club_id)` valid (FR-30); it applies immediately (FR-39).

**Alternative / exception flows:** Non-administrators get `403` (FR-32); a non-member or the current Captain returns `400` without a role change (FR-31).

#### 3.2.9 UC-08 — Manage Member Roles

|Field|Description|
|---|---|
|**Use case ID**|UC-08|
|**Use case name**|Manage member roles|
|**Related Project Plan task(s)**|T-08 (WBS-8.1, 8.2)|
|**Related functional requirement(s)**|FR-35–FR-40|
|**Actor(s)**|UT-05|
|**Participating components**|CMP-01/02, 03, 05|
|**Pre-condition(s)**|Caller is the club's Captain.|
|**Post-condition(s)**|Manager promoted/demoted or Captaincy handed over atomically.|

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

**Main success flow:** `AuthzMiddleware` verifies that the caller is the Captain. `update_member_role` promotes or demotes a Manager (FR-37); `captain_handover` demotes the old Captain, flushes, and promotes the new one in one transaction (FR-38).

**Alternative / exception flows:** Non-captains get `403`. Role changes apply on the next request (FR-39).

#### 3.2.10 UC-09 — View a Club Profile Page

|Field|Description|
|---|---|
|**Use case ID**|UC-09|
|**Use case name**|View a club profile page|
|**Related Project Plan task(s)**|T-09 (WBS-9.1, 9.2)|
|**Related functional requirement(s)**|FR-41, FR-55, FR-80|
|**Actor(s)**|UT-02, UT-06|
|**Participating components**|CMP-01/02, 03, 05|
|**Pre-condition(s)**|Logged-in user (FR-35); the club is approved.|
|**Post-condition(s)**|None (read only); the page shows what the viewer's role allows.|

```mermaid
sequenceDiagram
    actor U as Student / Admin
    participant UI as Client
    participant CC as ClubController
    participant DB as TiDB

    U->>UI: Open a club page
    UI->>CC: GET /api/clubs/{id}
    CC->>DB: Club, viewer's role, members, events
    alt Approved club
        CC->>CC: Filter members (FR-80), teasers (FR-55)
        CC-->>UI: 200 {club, members, hidden_member_count, events}
    else Pending / rejected / unknown
        CC-->>UI: 404 Club not found
    end
```

**Main success flow:** `get_club_profile` returns the profile, `my_role`, and the events. Captain, Managers, and administrators see every member with roles; others get each member's `club_visibility` (FR-80).

**Alternative / exception flows:** `hidden` members are only counted; the Captain is always listed. Non-members see member-only events as teasers: title, type, start (FR-55).

#### 3.2.11 UC-10 — Request to Join a Club

|Field|Description|
|---|---|
|**Use case ID**|UC-10|
|**Use case name**|Request to join a club|
|**Related Project Plan task(s)**|T-10 (WBS-10.1, 10.2)|
|**Related functional requirement(s)**|FR-43, FR-44, FR-48|
|**Actor(s)**|UT-02|
|**Participating components**|CMP-01/02, 03, 05|
|**Pre-condition(s)**|Logged-in Student, not a member, no pending request.|
|**Post-condition(s)**|One `pending` `MembershipRequest` exists.|

```mermaid
sequenceDiagram
    actor S as Student
    participant UI as Client
    participant CC as ClubController
    participant DB as TiDB

    S->>UI: Request to join
    UI->>CC: POST /api/clubs/{id}/membership-requests
    alt Not a member, nothing pending
        CC->>DB: INSERT MembershipRequest(pending)
        CC-->>UI: 201 {membership_request}
    else Member or pending exists
        CC-->>UI: 409 Conflict
    end
```

**Main success flow:** `create_membership_request` (`@student_only`) stores a `pending` request; it appears as Pending to the student (FR-43, FR-48).

**Alternative / exception flows:** Members and duplicate requests get `409`; `pending_flag` blocks parallel duplicates (FR-44). Administrators get `403`.

#### 3.2.12 UC-11 — Leave a Club

|Field|Description|
|---|---|
|**Use case ID**|UC-11|
|**Use case name**|Leave a club|
|**Related Project Plan task(s)**|T-10 (WBS-10.1, 10.2)|
|**Related functional requirement(s)**|FR-46|
|**Actor(s)**|UT-03, UT-04|
|**Participating components**|CMP-01/02, 03, 05, 06|
|**Pre-condition(s)**|Caller is a Member or Manager of the club.|
|**Post-condition(s)**|Membership deleted; RSVPs to upcoming member-only events removed.|

```mermaid
sequenceDiagram
    actor M as Member / Manager
    participant UI as Client
    participant CC as ClubController
    participant DB as TiDB

    M->>UI: Leave club (confirm)
    UI->>CC: POST /api/clubs/{id}/leave
    alt Member or Manager
        CC->>DB: DELETE Membership, upcoming member-only RSVPs
        CC-->>UI: 200 You have left the club
    else Captain
        CC-->>UI: 400 Hand over first
    end
```

**Main success flow:** `leave_club` deletes the membership and the user's RSVPs to the club's upcoming member-only events in one commit (FR-46).

**Alternative / exception flows:** The Captain gets `400` until UC-08's handover. Non-members get `403`. Public and past RSVPs stay.

#### 3.2.13 UC-12 — Follow or Unfollow a Club

|Field|Description|
|---|---|
|**Use case ID**|UC-12|
|**Use case name**|Follow or unfollow a club|
|**Related Project Plan task(s)**|T-11|
|**Related functional requirement(s)**|FR-48–FR-50|
|**Actor(s)**|UT-02|
|**Participating components**|CMP-01/02, 03, 05|
|**Pre-condition(s)**|Student; approved club.|
|**Post-condition(s)**|Single `Follow` stored or removed idempotently.|

```mermaid
sequenceDiagram
    actor S as Student
    participant UI as Client
    participant FC as FollowController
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

**Main success flow:** `follow_club` stores one `Follow` row; `unfollow_club` deletes it. The club's posts and public events then appear in the student's feed and calendar, without member-only access (FR-50).

**Alternative / exception flows:** Repeated requests change nothing, as `(user_id, club_id)` is the primary key. Administrators get `403`, unapproved clubs `404`.

#### 3.2.14 UC-13 — Manage Club Events

|Field|Description|
|---|---|
|**Use case ID**|UC-13|
|**Use case name**|Manage club events|
|**Related Project Plan task(s)**|T-12 (WBS-12.1, 12.2)|
|**Related functional requirement(s)**|FR-51–FR-53, FR-56|
|**Actor(s)**|UT-04, UT-05|
|**Participating components**|CMP-01/02, 03, 06|
|**Pre-condition(s)**|Captain or Manager of the club.|
|**Post-condition(s)**|Event created, edited (pruning RSVPs if narrowed), or cascade-deleted.|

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

**Main success flow:** `AuthzMiddleware` admits only the club's Captain and Managers. `EventController` parses times as UTC, validates them, and stores the `Event`; deleting an event removes its RSVPs.

**Alternative / exception flows:** Missing fields, a past start, or `ends_at < starts_at` return `400` (FR-52). Narrowing `public` to `members` deletes non-member RSVPs in the same transaction (FR-53).

#### 3.2.15 UC-14 — View an Event and RSVP

|Field|Description|
|---|---|
|**Use case ID**|UC-14|
|**Use case name**|View an event and RSVP|
|**Related Project Plan task(s)**|T-12, T-13|
|**Related functional requirement(s)**|FR-54–FR-59|
|**Actor(s)**|UT-02, UT-03|
|**Participating components**|CMP-01/02, 03, 06|
|**Pre-condition(s)**|Logged-in user.|
|**Post-condition(s)**|Authorized event/RSVP lists shown; single RSVP upserted before start.|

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

**Main success flow:** `get_event_detail` returns the event with RSVP counts and the going and not-going lists. `upsert_rsvp` keeps one answer per user and event, changeable until the start.

**Alternative / exception flows:** Non-members get `403` on member-only details and RSVPs (FR-54, FR-58, FR-59) and see only three-field teasers (FR-55). RSVPs after the start return `400` (FR-57); administrators get `403`.

#### 3.2.16 UC-15 — View the Personal Calendar

|Field|Description|
|---|---|
|**Use case ID**|UC-15|
|**Use case name**|View the personal calendar|
|**Related Project Plan task(s)**|T-14|
|**Related functional requirement(s)**|FR-60–FR-62|
|**Actor(s)**|UT-02|
|**Participating components**|CMP-01/02, 03, 06|
|**Pre-condition(s)**|Logged-in user.|
|**Post-condition(s)**|Deduplicated upcoming authorized events sorted by start time with `going` highlights.|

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

**Main success flow:** `get_personal_calendar` returns upcoming events of joined clubs, public events of followed clubs, and public events answered `going`, sorted by start. The client highlights `going` events (FR-61) and links rows to UC-14 (FR-62).

**Alternative / exception flows:** `from` is clamped to now, so past events never appear (FR-60); member-only events of merely followed clubs are omitted (FR-50).

#### 3.2.17 UC-16 — Publish and Manage Posts

|Field|Description|
|---|---|
|**Use case ID**|UC-16|
|**Use case name**|Publish and manage posts|
|**Related Project Plan task(s)**|T-15 (WBS-15.1, 15.2)|
|**Related functional requirement(s)**|FR-63–FR-67|
|**Actor(s)**|UT-04, UT-05, UT-08|
|**Participating components**|CMP-01/02, 03, 07, 08|
|**Pre-condition(s)**|Captain or Manager of the club.|
|**Post-condition(s)**|Post created, edited, or deleted; unused files removed.|

```mermaid
sequenceDiagram
    actor M as Manager/Captain
    participant UI as Client
    participant UC as UploadController
    participant CL as Cloudinary
    participant PC as PostController
    participant DB as TiDB

    M->>UI: Write text, pick files, Publish / Save / Delete
    loop Each new file
        UI->>UC: POST /api/uploads/sign {purpose}
        UI->>CL: Upload file (progress, FR-65)
        CL-->>UI: {secure_url, public_id}
    end
    alt Create
        UI->>PC: POST /api/clubs/{id}/posts {body, media}
        PC->>DB: Check role, INSERT Post & PostMedia
        PC-->>UI: 201 {post}
    else Edit
        UI->>PC: PATCH /api/posts/{pid} {body, media}
        PC->>DB: Check role, UPDATE Post & PostMedia
        PC->>CL: Delete dropped files
        PC-->>UI: 200 {post}
    else Delete
        UI->>PC: DELETE /api/posts/{pid}
        PC->>DB: Check role, DELETE Post, media, likes, comments
        PC->>CL: Delete its files
        PC-->>UI: 200 Deleted
    end
```

**Main success flow:** The client gets a signature per new file from `UploadController` and uploads it to Cloudinary, showing progress (FR-65). `PostController` checks the role and stores, updates, or deletes the `Post` and `PostMedia`; unused files are deleted after the commit (FR-66).

**Alternative / exception flows:** Clients and `PostController` both check type, size, and the 10-file limit; violations and empty posts return `400` (FR-64), other users `403`. A failed upload keeps the draft (NFR-15).

#### 3.2.18 UC-17 — Like and Comment on Posts

|Field|Description|
|---|---|
|**Use case ID**|UC-17|
|**Use case name**|Like and comment on posts|
|**Related Project Plan task(s)**|T-16|
|**Related functional requirement(s)**|FR-68, FR-69|
|**Actor(s)**|UT-02|
|**Participating components**|CMP-01/02, 03, 07|
|**Pre-condition(s)**|Student; post of an approved club.|
|**Post-condition(s)**|Like count or comments updated.|

```mermaid
sequenceDiagram
    actor U as Student
    participant UI as Client
    participant PI as PostInteractionController
    participant DB as TiDB

    U->>UI: Like, comment, or delete own comment
    alt Like / Unlike (FR-68)
        UI->>PI: POST/DELETE /api/posts/{pid}/like
        PI->>DB: Upsert/delete Like & COUNT
        PI-->>UI: 201/200 {liked, like_count}
    else Comment (FR-69)
        UI->>PI: POST /api/posts/{pid}/comments {body}
        PI->>DB: Validate (<=2000) & INSERT Comment
        PI-->>UI: 201 {comment, comment_count}
    else Delete own comment (FR-69)
        UI->>PI: DELETE .../comments/{cid}
        PI->>DB: Author of the comment -> DELETE
        PI-->>UI: 200 Deleted
    end
```

**Main success flow:** `like_post` and `unlike_post` store or delete the user's single `Like` and return the count (FR-68). `create_post_comment` stores a comment; `list_post_comments` returns pages of 20, oldest first, with author, time, and `can_delete` (FR-69).

**Alternative / exception flows:** A second like is not counted; an empty comment returns `400`. Administrators get `403` on writes, as does deleting another user's comment without moderation rights (UC-24).

#### 3.2.19 UC-18 — Browse Feeds

|Field|Description|
|---|---|
|**Use case ID**|UC-18|
|**Use case name**|Browse feeds|
|**Related Project Plan task(s)**|T-17 (WBS-17.1, 17.2)|
|**Related functional requirement(s)**|FR-67, FR-71–FR-74|
|**Actor(s)**|UT-02|
|**Participating components**|CMP-01/02, 03, 07|
|**Pre-condition(s)**|Logged-in student.|
|**Post-condition(s)**|Home or club feed shown page by page, newest first.|

```mermaid
sequenceDiagram
    actor S as Student
    participant UI as Client
    participant PC as PostController
    participant DB as TiDB

    S->>UI: Open Home
    UI->>PC: GET /api/feed?page=1&per_page=20
    PC->>DB: Fetch joined and followed club IDs
    PC->>DB: SELECT their Posts, newest first, LIMIT 20
    PC-->>UI: 200 {posts, page, has_next}
    alt No posts
        UI-->>S: Message with link to Discover
    else Posts
        UI-->>S: Post cards
        opt End of list & has_next
            UI->>PC: GET /api/feed?page=2&per_page=20
        end
    end

    S->>UI: Open a club
    UI->>PC: GET /api/clubs/{id}/posts?page=1&per_page=20
    PC->>DB: Check club is approved, SELECT its Posts
    PC-->>UI: 200 {posts, page, has_next}
```

**Main success flow:** `get_home_feed` merges joined and followed club IDs into one set, so each post appears once (FR-72), and returns 20 posts per page, newest first. `get_club_feed` serves one approved club. Media and counts are fetched per page (NFR-07).

**Alternative / exception flows:** An empty feed links to Discover (FR-74). The client skips posts it already shows when pages shift; unapproved clubs return `404`.

#### 3.2.20 UC-19 — Discover and Search

|Field|Description|
|---|---|
|**Use case ID**|UC-19|
|**Use case name**|Discover and search|
|**Related Project Plan task(s)**|T-18|
|**Related functional requirement(s)**|FR-75–FR-79|
|**Actor(s)**|UT-02|
|**Participating components**|CMP-01/02, 03, 07|
|**Pre-condition(s)**|Logged-in user.|
|**Post-condition(s)**|Approved clubs, public events, or popular posts listed.|

```mermaid
sequenceDiagram
    actor U as User
    participant UI as Client
    participant DC as DiscoverController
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

**Main success flow:** `DiscoverController` serves approved clubs, upcoming public events by start time, and posts by like count, 20 per page. Search folds `ı → i` with `autoescape=True` and combines with filters (FR-76, FR-77, FR-79).

**Alternative / exception flows:** Pending and rejected clubs, member-only events, and past events are excluded (FR-78). Invalid filter values return `400`.

#### 3.2.21 UC-21 — Edit a Club Profile Page

|Field|Description|
|---|---|
|**Use case ID**|UC-21|
|**Use case name**|Edit a club profile page|
|**Related Project Plan task(s)**|T-09 (WBS-9.1, 9.2)|
|**Related functional requirement(s)**|FR-42|
|**Actor(s)**|UT-04, UT-05, UT-08|
|**Participating components**|CMP-01/02, 03, 05, 08|
|**Pre-condition(s)**|Caller is the club's Captain or a Manager.|
|**Post-condition(s)**|New description, contact, or logo shown; old logo deleted.|

```mermaid
sequenceDiagram
    actor M as Manager/Captain
    participant UI as Client
    participant UC as UploadController
    participant MS as Cloudinary
    participant CC as ClubController
    participant DB as TiDB

    M->>UI: Edit club (+ new logo)
    UI->>UC: POST /api/uploads/sign {club_logo}
    UC-->>UI: 200 {upload_url, signature, ...}
    UI->>MS: Upload logo (<=10MB)
    MS-->>UI: logo_url, logo_public_id
    UI->>CC: PATCH /api/clubs/{id}
    CC->>DB: UPDATE Club, COMMIT
    CC->>MS: Delete old logo
    CC-->>UI: 200 {club}
```

**Main success flow:** `update_club_profile` (`@club_role_required("captain", "manager")`) saves the changes and the logo's URL and ID, deletes the old logo after commit, and the page shows them at once (FR-42).

**Alternative / exception flows:** Others get `403`. Over 5,000-character descriptions, 255-character contacts, or bad logo URLs return `400`. `remove_logo` clears it.

#### 3.2.22 UC-22 — Decide on a Membership Request

|Field|Description|
|---|---|
|**Use case ID**|UC-22|
|**Use case name**|Decide on a membership request|
|**Related Project Plan task(s)**|T-10 (WBS-10.1, 10.2)|
|**Related functional requirement(s)**|FR-45|
|**Actor(s)**|UT-04, UT-05|
|**Participating components**|CMP-01/02, 03, 05|
|**Pre-condition(s)**|Caller is the Captain or a Manager; the request is `pending`.|
|**Post-condition(s)**|Request approved with a new Member, or rejected.|

```mermaid
sequenceDiagram
    actor M as Manager/Captain
    participant UI as Client
    participant CC as ClubController
    participant DB as TiDB

    M->>UI: Open join requests
    UI->>CC: GET /api/clubs/{id}/membership-requests
    CC-->>UI: 200 {requests[pending]}
    alt Approve
        UI->>CC: POST .../{req_id}/approve
        CC->>DB: TX: request=approved + INSERT Membership(member)
        CC-->>UI: 200 {membership}
    else Reject
        UI->>CC: POST .../{req_id}/reject
        CC->>DB: request=rejected
        CC-->>UI: 200 {membership_request}
    end
```

**Main success flow:** `approve_membership_request` marks the request and adds the `Membership` in one transaction; the requester becomes a Member (FR-45).

**Alternative / exception flows:** Decided requests return `400`, existing members `409`, unknown requests `404`, others `403`.

#### 3.2.23 UC-23 — Remove a Member

|Field|Description|
|---|---|
|**Use case ID**|UC-23|
|**Use case name**|Remove a member|
|**Related Project Plan task(s)**|T-10 (WBS-10.1, 10.2)|
|**Related functional requirement(s)**|FR-47|
|**Actor(s)**|UT-04, UT-05|
|**Participating components**|CMP-01/02, 03, 05, 06|
|**Pre-condition(s)**|Caller is the Captain or a Manager; the target is a member.|
|**Post-condition(s)**|Membership deleted; RSVPs to upcoming member-only events removed.|

```mermaid
sequenceDiagram
    actor M as Manager/Captain
    participant UI as Client
    participant CC as ClubController
    participant DB as TiDB

    M->>UI: Remove a member (confirm)
    UI->>CC: DELETE /api/clubs/{id}/members/{uid}
    CC->>DB: Target's membership and role
    alt Allowed
        CC->>DB: DELETE Membership, upcoming member-only RSVPs
        CC-->>UI: 200 Member removed
    else Target is Captain / Manager removes Manager
        CC-->>UI: 403 Not allowed
    end
```

**Main success flow:** `remove_member` deletes the membership and the user's RSVPs to the club's upcoming member-only events in one commit (FR-47).

**Alternative / exception flows:** Nobody removes the Captain; only the Captain removes a Manager (`403`). Non-members return `404`, other callers `403`.

#### 3.2.24 UC-24 — Moderate Comments

|Field|Description|
|---|---|
|**Use case ID**|UC-24|
|**Use case name**|Moderate comments|
|**Related Project Plan task(s)**|T-16|
|**Related functional requirement(s)**|FR-70|
|**Actor(s)**|UT-04, UT-05|
|**Participating components**|CMP-01/02, 03, 07|
|**Pre-condition(s)**|Manager or Captain of the post's club.|
|**Post-condition(s)**|The chosen comment is deleted.|

```mermaid
sequenceDiagram
    actor M as Manager/Captain
    participant UI as Client
    participant PI as PostInteractionController
    participant DB as TiDB

    M->>UI: Open comments of a club post
    UI->>PI: GET /api/posts/{pid}/comments
    PI->>DB: Fetch Comments & caller's role
    PI-->>UI: 200 {comments[can_delete=true]}
    M->>UI: Delete a comment
    UI->>PI: DELETE /api/posts/{pid}/comments/{cid}
    PI->>DB: Check caller's role
    alt Captain or Manager of the post's club
        PI->>DB: DELETE Comment
        PI-->>UI: 200 {comment_count}
    else Neither moderator nor author
        PI-->>UI: 403 Not allowed
    end
```

**Main success flow:** `list_post_comments` sets `can_delete` on every comment for the Captain and Managers of the post's club. `delete_post_comment`, shared with UC-17, reads the caller's role from the database and deletes the comment (FR-70, FR-39).

**Alternative / exception flows:** Users who are neither author nor Captain or Manager of that club get `403`, as do administrators.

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

**Diagram notes:** Balanced with Requirements Analysis Level 0: three human actor groups interact over HTTPS, while Gmail SMTP and Cloudinary are the only external systems.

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
    P1 <-->|"Mail"| EM
    P1 <-->|"Signatures, deletes"| MS
    P1 <-->|"Accounts"| D1
    D2 -->|"Approved clubs"| P1

    U <-->|"Requests, edits, roles / club pages"| P2
    P2 <-->|"Signatures, deletes"| MS
    D1 -->|"Users"| P2
    P2 <-->|"Clubs, members, requests"| D2
    P2 -->|"Prune private RSVPs"| D3

    U <-->|"Events, RSVPs, calendar"| P3
    D1 -->|"Users"| P3
    D2 -->|"Roles"| P3
    P3 <-->|"Events, RSVPs"| D3

    U <-->|"Posts, likes, search / feeds"| P4
    P4 <-->|"Signatures, deletes"| MS
    D1 -->|"Authors"| P4
    D2 -->|"Clubs, roles"| P4
    D3 -->|"Public events"| P4
    P4 <-->|"Posts, likes, comments"| D4

    A <-->|"Approve, reject, Captain"| P5
    P5 <-->|"5-min proof URL"| MS
    D1 -->|"Requesters"| P5
    P5 <-->|"Requests, Captains"| D2
```

|Process|Name|Inputs|Outputs|Data Stores|FRs / UCs|
|---|---|---|---|---|---|
|**1.0**|Accounts & Profiles|Sign-up, verify, login, logout, reset, profile edits|JWT, mail, photo signatures, profiles|D1, D2 (read)|FR-01–22, 33, 35, 80; UC-01–04|
|**2.0**|Clubs, Joins & Roles|Club/join requests, club edits, follows, roles|Club pages, member lists, RSVP prune|D1, D2, D3|FR-23–26, 36–50; UC-05, 08–12, 21–23|
|**3.0**|Events, RSVP & Calendar|Event CRUD, RSVPs, calendar queries|Full events, teasers, RSVP lists, calendar|D1, D2, D3|FR-51–62; UC-13–15|
|**4.0**|Posts, Feeds & Discover|Post CRUD, likes, comments, search/filters|Paginated feeds, comments, Discover lists|D1–D4|FR-63–79; UC-16–19, 24|
|**5.0**|Platform Admin|Approval/rejection reasons, Captain changes|Pending queue, proof URLs, role updates|D1, D2|FR-27–34; UC-06, 07|

**Diagram notes:** All external flows balance with Level 0. `D1` stores `sessions_valid_after`, `last_email_sent_at`, and `club_visibility` directly on `users`, eliminating the separate `REVOKED_TOKEN` store.

#### 3.3.3 Level 2 — Process 1.0 (Account, Session & Profile Management)

|Field|Description|
|---|---|
|**Parent process ID and name**|1.0 — Accounts & Profiles|
|**Related Project Plan subtask**|T-03–T-05 (WBS-3.1, 4.1, 5.1)|
|**Related use case(s)**|UC-01–UC-04|
|**Related functional requirement(s)**|FR-01–FR-22, FR-33, FR-35, FR-80|
|**Reason for decomposition**|Security-critical token signing, 30 s rate limiting, stateless session revocation, Cloudinary photo cleanup, and `club_visibility` filtering need more detail.|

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
    P14 <-->|"Profile, visibility"| D1
    D2 -->|"Approved clubs"| P14
    P14 <-->|"Sign/delete photo"| MS
```

|Subprocess|Name|Inputs|Outputs|Purpose|
|---|---|---|---|---|
|**1.1**|Register & Verify|Name, `@itu.edu.tr`, password, verify token|User row, 24 h e-mail, activation status|Enforces domain, bcrypt limits (FR-05), unverified overwrite (FR-04), 30 s cooldown (FR-11).|
|**1.2**|Login & Revoke|Credentials, Bearer JWT, logout|7-day JWT, updated `sessions_valid_after`, `401`/`403`|Authenticates verified accounts and revokes prior tokens across all devices (FR-12–15).|
|**1.3**|Reset Password|E-mail, 30 m token/code, new password|Reset e-mail, new `password_hash` & cutoff|Validates `password_hash[-16:]`, updates password, voids older links/sessions (FR-16–19).|
|**1.4**|Manage Profile|Profile edits, `club_visibility`, photo metadata|Own/public profile, upload signature, delete call|Persists edits, filters visible clubs server-side, deletes old Cloudinary photos (FR-20–22, FR-80).|

**Diagram notes:** All flows crossing Process 1.0's boundary balance with Level 1 (Visitor, User, Gmail SMTP, Cloudinary, `D1`, and read-only `D2`).

#### 3.3.4 DFD Updates from Requirements Analysis

|Diagram / Process|Change from Requirements Analysis (v1.1)|Reason for change|Related FR / CMP|
|---|---|---|---|
|**D1 & Process 1.0**|Replaced `REVOKED_TOKEN` table and `password_changed_at` with `sessions_valid_after` and `last_email_sent_at` on `users`.|O(1) logout without growing a token table; `password_hash[-16:]` in reset tokens voids old links; `last_email_sent_at` enforces the 30 s e-mail limit.|FR-11, FR-15, FR-19; CMP-03, CMP-04|
|**Level 1, Processes 3.0/4.0**|Added read flows `D1 → 3.0` (Users) and `D1 → 4.0` (Authors).|RSVP lists and comments show each user's name and photo, which are stored in `users`.|FR-59, FR-69; CMP-06, CMP-07|
|**D2 & Processes 2.0/5.0**|Added generated unique columns (`approved_name`, `captain_flag`, `pending_flag`) and atomic demote-before-promote handover.|Guarantees DB-level uniqueness on TiDB Cloud for approved club names, single Captain, and single pending join request.|FR-24, FR-28, FR-36, FR-38, FR-44; CMP-05|
|**Level 2 (Process 1.0)**|Added Level 2 decomposition of Process 1.0 (complementing Processes 2.0/3.0 from Requirements Analysis).|Captures implemented security flows (token signing, cooldowns, cutoff revocation, and visibility filtering).|FR-01–22; CMP-03, CMP-04, CMP-08|
