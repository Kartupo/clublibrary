# Software Engineering: Requirements Analysis

## Cover Page

| Field | Details |
|---|---|
| **Course** | BLG 411E Software Engineering |
| **Report name** | Requirements Analysis |
| **Project title** | Clublibrary – Student Clubs & Project Teams Social Platform |
| **Group name / number** | Al-ı Memnu |
| **Group members** | Melih Kart — 150200701, Beyza Arısan — 150230069, Eslem Azra Yılmaz — 150220110, Yusuf Erdem Cıdık — 040230205 |
| **Instructor** | Ayşe Tosun Kühn, Tolga Ovatman |
| **Submission date** | 2026-11-29 |
| **Document version** | 1.0 |

---

## Change Log

| Version | Date | Author(s) | Section(s) affected | Change type | Description of change |
|---|---|---|---|---|---|
| 1.0 | 2026-11-29 | Melih Kart, Beyza Arısan, Eslem Azra Yılmaz, Yusuf Erdem Cıdık | Cover Page, Sections 1–5 | Added | Initial release: refines requirements and use cases from Requirements Specification v1.0 and Project Plan v1.1; adds personas, UI model, data model, and DFDs (Levels 0–2). |

---

## 1. Introduction

Clublibrary is a web and mobile social platform for student clubs and project teams at Istanbul Technical University (ITU). Students use it to discover, follow, and join clubs and teams and track campus events; Captains and Managers organize members, publish events, and share multimedia posts; Platform Administrators review new club requests and manage Captain transitions. The platform replaces the scattered mix of social media pages, messaging groups, and posters currently used on campus.

This report consolidates the Project Plan (v1.1) and Requirements Specification (v1.0) and keeps their IDs for tasks (`T-##`), deliverables (`D-##`), WBS items (`WBS-#.#`), requirements (`FR-##`, `NFR-##`), actors (`UT-##`), personas (`P-##`), scenarios (`SC-##`), user stories (`US-##`), use cases (`UC-##`), and screens (`UI-##`). Section 2 lists requirements; Section 3 covers users, scenarios, stories, and use cases; Section 4 the UI model; Section 5 the data model, data exchange, and DFDs.

---

## 2. System Requirements

### 2.1 Functional Requirements

Requirements map to Project Plan tasks (`T-03`–`T-18`) and deliverables (`D-01`–`D-04`: API, `D-05`: DB, `D-06`: web, `D-07`: mobile) and apply to both clients unless noted.

| ID | Task(s) | Deliverable(s) | Functional requirement | Priority | Verification |
|---|---|---|---|---|---|
| FR-01 | T-03 | D-01, D-05, D-06, D-07 | System **shall** allow visitor sign-up with non-empty full name, university e-mail, and confirmed password. | Must | Valid sign-up creates unverified account; empty name fails. |
| FR-02 | T-03 | D-01, D-06, D-07 | System **shall** reject sign-up e-mails not ending with `@itu.edu.tr`. | Must | `name@gmail.com` rejected; no account created. |
| FR-03 | T-03, T-04 | D-01, D-05, D-06, D-07 | System **shall** match e-mails case-insensitively and reject duplicate verified sign-ups. | Must | `Elif@ITU.edu.tr` fails sign-up if verified, succeeds login. |
| FR-04 | T-03 | D-01, D-05 | Re-registering an unverified e-mail **shall** overwrite name/password and resend verification. | Must | No duplicate row; only new password works. |
| FR-05 | T-03, T-04 | D-01, D-06, D-07 | System **shall** reject passwords <**8 chars** or >**72 bytes** (multi-byte Turkish chars) and state why. | Must | 7-char, 73-char, and 37-"ğ" fail; 8-char passes. |
| FR-06 | T-03 | D-06, D-07 | Clients **shall** reject mismatched password confirmations before submission. | Must | Inline error shown; no request sent. |
| FR-07 | T-03 | D-01, D-06, D-07 | After sign-up, system **shall** send a verification e-mail with an activation link. | Must | Activation link arrives in test mailbox. |
| FR-08 | T-03 | D-01, D-05, D-06 | Opening a valid verification link in any browser **shall** activate the account and confirm it. | Must | Link works on phone/desktop; login succeeds. |
| FR-09 | T-03 | D-01, D-06, D-07 | System **shall** reject invalid or >**24 h** verification links and offer resend. | Must | >24 h link shows expired; account stays unverified. |
| FR-10 | T-03 | D-01, D-06, D-07 | System **shall** let unverified users request a new verification e-mail. | Must | Resend sends a working activation link. |
| FR-11 | T-03, T-04 | D-01 | System **should** rate-limit verification/reset e-mails to 1 per **30 s** per address (API-wide). | Should | Second call within 30 s rejected. |
| FR-12 | T-03, T-04 | D-01, D-06, D-07 | System **shall** block unverified login (403) and offer verification resend. | Must | Unverified login returns 403 with resend option. |
| FR-13 | T-04 | D-01, D-06, D-07 | System **shall** log in verified users and persist sessions until logout or **7-day** expiry. | Must | Reopening app within 7 days skips login. |
| FR-14 | T-04 | D-01, D-06, D-07 | Failed login (wrong e-mail/password) **should** show one generic error. | Should | Unknown e-mail and wrong password show same error. |
| FR-15 | T-04 | D-01, D-06, D-07 | Logout **shall** end client and server sessions so old tokens return 401. | Must | Post-logout API call with old token returns 401. |
| FR-16 | T-04 | D-01, D-06, D-07 | Password-reset request for registered e-mail **shall** send a link with a mobile-usable code. | Must | Code pasted in mobile opens new-password step. |
| FR-17 | T-04 | D-01, D-06, D-07 | Reset request for unregistered e-mail **should** show the same confirmation without sending mail. | Should | Confirmation shown; no e-mail sent. |
| FR-18 | T-04 | D-01, D-05, D-06, D-07 | Valid reset link/code **shall** set a new password (per FR-05, confirmed), invalidating the old one. | Must | Old password fails; new password logs in. |
| FR-19 | T-04 | D-01, D-06, D-07 | System **shall** reject invalid, >**30 min**, or pre-password-change reset links/codes. | Must | Reused or >30 min link rejected. |
| FR-20 | T-05 | D-01, D-05, D-06, D-07 | System **shall** display user profiles with name, photo/initials, department, year, and interests. | Must | All five fields render with initials fallback. |
| FR-21 | T-05 | D-01, D-05, D-06, D-07 | Users **shall** edit own non-empty name, photo (JPEG/PNG/WebP ≤10 MB), department, year, interests; replaced/removed photos **shall** be deleted from storage. | Must | Edits sync across clients; old file deleted. |
| FR-22 | T-05 | D-01, D-06, D-07 | Any logged-in user **shall** view other users' profiles in read-only mode. | Must | Member click opens profile without edit buttons. |
| FR-23 | T-06 | D-02, D-05, D-06, D-07 | Students **shall** request a club/team with name, type, category (11 options), description, and **proof** (PDF/JPEG/PNG ≤10 MB). | Must | Valid request appears in "My requests". |
| FR-24 | T-06 | D-02, D-05, D-06, D-07 | System **shall** reject requests with missing fields, invalid/>10 MB proof, or an **approved** club's name; pending/rejected names allowed. | Must | Invalid/approved-duplicate fails; pending duplicate passes. |
| FR-25 | T-06 | D-02, D-05 | New club requests **shall** be **Pending**; pending/rejected clubs and proofs **shall** be visible only to requester and Admins. | Must | Other users cannot view pending clubs or proofs. |
| FR-26 | T-06 | D-02, D-06, D-07 | System **shall** show requesters their club requests with status and rejection reason. | Must | Status changes and reasons appear in list. |
| FR-27 | T-07 | D-02, D-06 | System **shall** list pending club requests for Admins with all fields, openable proof, and duplicate pending name flags. | Must | Pending items show proofs and duplicate badges. |
| FR-28 | T-07 | D-02, D-05, D-06 | Approval **shall** atomically set **Approved**, publish club, and make requester sole **Captain**; refuse if name is already approved. | Must | Atomic rollback on failure; duplicate approved refused. |
| FR-29 | T-07 | D-02, D-05, D-06 | Rejection **shall** require a reason and save it with status **Rejected**. | Must | Empty reason refused; valid reason saved. |
| FR-30 | T-07 | D-02, D-05, D-06 | Admins **shall** reassign an approved club's Captain to another current member, making the old Captain a Member atomically. | Must | One Captain retained; old Captain becomes Member. |
| FR-31 | T-07 | D-02, D-06 | System **shall** reject Captain reassignment to a non-member. | Must | Non-member target fails; roles unchanged. |
| FR-32 | T-07, T-08 | D-01, D-02 | Club approval, rejection, and admin Captain change **shall** be restricted to Platform Admins. | Must | Non-admin calls return 403. |
| FR-33 | T-07 | D-01, D-05 | Sign-up **shall not** create Platform Admin accounts; they are team-provisioned. | Must | No sign-up payload yields admin role. |
| FR-34 | T-07 | D-06, D-07 | Platform Admin screens **shall** exist only in the web application. | Must | Mobile has no admin views; web restricts to admins. |
| FR-35 | T-08 | D-01, D-06, D-07 | All functions except sign-up, verification, login, and reset **shall** require a verified login. | Must | Unauthenticated calls return 401 or redirect. |
| FR-36 | T-08 | D-02, D-05 | Each user **shall** hold ≤1 role per club (Member/Manager/Captain; none = Student), with exactly 1 Captain per approved club. | Must | DB/API reject duplicate roles or multiple Captains. |
| FR-37 | T-08 | D-02, D-05, D-06, D-07 | Captain **shall** promote Members to Manager and demote Managers to Member. | Must | Roster and permissions update accordingly. |
| FR-38 | T-08 | D-02, D-05, D-06, D-07 | Captain **shall** hand over Captaincy to another club member, becoming Member atomically. | Must | New Captain active; prior Captain is Member. |
| FR-39 | T-08 | D-01, D-02, D-03, D-04 | Backend **shall** enforce the user's **current** role per request per permission table, effective immediately without re-login. | Must | Lower roles get 403; demoted Manager blocked immediately. |
| FR-40 | T-08 | D-06, D-07 | Web/mobile UIs **should** show only actions permitted by the user's current club role. | Should | Visible controls match permission table. |
| FR-41 | T-09, T-10, T-12 | D-02, D-03, D-05, D-06, D-07 | Approved club profiles **shall** show name, type, category, description, logo, contact info, member count/list with roles, and upcoming events (full public; member-only full for members, teaser for others per FR-55). | Must | Page renders correctly for members and non-members. |
| FR-42 | T-09 | D-02, D-05, D-06, D-07 | Captain/Managers **shall** edit club description, logo (JPEG/PNG/WebP ≤10 MB), and contact info, deleting replaced logos from storage. | Must | Edits appear immediately; old logo deleted; Members 403. |
| FR-43 | T-10 | D-02, D-05, D-06, D-07 | Non-member Students **shall** send membership requests to approved clubs. | Must | "Join" creates Pending request. |
| FR-44 | T-10 | D-02, D-05 | System **shall** reject join requests from existing members or users with a pending request. | Must | Duplicate/member requests fail. |
| FR-45 | T-10 | D-02, D-05, D-06, D-07 | Captain/Managers **shall** view and approve/reject pending join requests; approval grants Member role. | Must | Approved user appears as Member. |
| FR-46 | T-10 | D-02, D-05, D-06, D-07 | Members/Managers **shall** leave a club (deleting upcoming member-only RSVPs); Captain leave **shall** fail until handover. | Must | Leave deletes member-only RSVPs; Captain leave refused. |
| FR-47 | T-10 | D-02, D-05, D-06, D-07 | Captain/Managers **shall** remove Members, only Captain remove Managers, nobody remove Captain; removal deletes upcoming member-only RSVPs. | Must | Authorized removals prune RSVPs; unauthorized return 403. |
| FR-48 | T-10, T-11 | D-02, D-06, D-07 | System **should** display each user's joined clubs (with role), followed clubs, and pending join requests. | Should | "My clubs" lists all three accurately. |
| FR-49 | T-11 | D-02, D-05, D-06, D-07 | Students **shall** follow/unfollow approved clubs and see follow state on club pages. | Must | Follow toggle syncs across web and mobile. |
| FR-50 | T-11 | D-02, D-03, D-04 | Following **shall** add club posts to home feed and public events to calendar without full member-only access. | Must | Posts and public events appear; member-only stays hidden. |
| FR-51 | T-12 | D-03, D-05, D-06, D-07 | Captain/Managers **shall** create events with title, type (4 options), start time, location, visibility (public/member-only), and optional description/end time. | Must | Event appears on club page and calendars. |
| FR-52 | T-12 | D-03, D-05, D-06, D-07 | System **shall** reject event creation/edits with missing required fields, end < start, or past start time. | Must | Each invalid case rejected without saving. |
| FR-53 | T-12 | D-03, D-05, D-06, D-07 | Captain/Managers **shall** edit/delete events; deletion removes RSVPs; switching to member-only deletes non-member RSVPs. | Must | Deleted events/RSVPs vanish; visibility switch prunes RSVPs. |
| FR-54 | T-12 | D-03, D-06, D-07 | Public events **shall** be visible to all logged-in users; full member-only event pages only to club members. | Must | Non-members blocked from member-only event pages (NFR-22). |
| FR-55 | T-09, T-12 | D-03, D-06, D-07 | Non-members **shall** see upcoming member-only events only as club-page **teasers** (title, type, start time, member note, *Join*), omitting location/description/end time/RSVPs and excluding from Discover/search/calendar. | Must | Non-member API/UI expose only teaser fields. |
| FR-56 | T-12 | D-06, D-07 | System **should** display event times in the viewer's device time zone. | Should | Istanbul 18:00 event renders as 18:00 locally. |
| FR-57 | T-13 | D-03, D-05, D-06, D-07 | Authorized students **shall** RSVP **going**/**not going** and update **until start time** (≤1 RSVP per user/event). | Must | Updates overwrite; post-start RSVPs rejected. |
| FR-58 | T-13 | D-03, D-05 | Member-only event RSVPs **shall** be accepted strictly from club members. | Must | Non-member RSVP returns 403. |
| FR-59 | T-13 | D-03, D-06, D-07 | Event pages **shall** show going/not-going counts and attendee lists to users authorized to view the event. | Must | Non-members see public lists; members see member-only lists. |
| FR-60 | T-14 | D-03, D-06, D-07 | Personal calendar **shall** list upcoming events from joined clubs (all), followed clubs (public), and other **going** events, ordered by start time. | Must | Exact chronological upcoming events; no past events. |
| FR-61 | T-14 | D-03, D-06, D-07 | Calendar **shall** highlight events answered **going**. | Must | Highlight toggles with RSVP status. |
| FR-62 | T-14 | D-06, D-07 | Selecting a calendar event **shall** open its detail page. | Must | Click/tap navigates to event page. |
| FR-63 | T-15 | D-04, D-05, D-06, D-07 | Captain/Managers **shall** publish club posts with text, media, or both. | Must | Text, media, and mixed posts publish. |
| FR-64 | T-15 | D-04, D-06, D-07 | System **shall** reject empty posts and allow ≤**10 files**: JPEG/PNG/WebP photos (≤10 MB) and MP4/MOV videos (≤50 MB). | Must | Empty, 11th file, oversized, or GIF rejected. |
| FR-65 | T-15 | D-06, D-07 | Clients **should** display per-file upload progress during uploads. | Should | Progress bar reaches 100% on test upload. |
| FR-66 | T-15 | D-04, D-05, D-06, D-07 | Captain/Managers **shall** edit/delete club posts, deleting likes, comments, and removed/post media from storage. | Must | Deleted posts/files vanish from feeds and Cloudinary. |
| FR-67 | T-15 | D-04, D-06, D-07 | Posts **shall** display club name, logo, timestamp, text/media, and like/comment counts. | Must | All fields render for any logged-in user. |
| FR-68 | T-16 | D-04, D-05, D-06, D-07 | Students **shall** like/unlike posts (≤1 like per user/post) with updated counts. | Must | Duplicate likes ignored; unlike decrements. |
| FR-69 | T-16 | D-04, D-05, D-06, D-07 | Students **shall** add non-empty comments, delete own comments, and view comments oldest-first with author name, photo, and time. | Must | Empty comments fail; valid comments sort chronologically. |
| FR-70 | T-16 | D-04, D-05, D-06, D-07 | Captain/Managers **shall** delete any comment on their club's posts. | Must | Manager deletes another's comment; Member gets 403. |
| FR-71 | T-17 | D-04, D-06, D-07 | Each club feed **shall** list its posts newest first. | Must | Sorted by descending publication time. |
| FR-72 | T-17 | D-04, D-06, D-07 | Home feed **shall** list deduplicated posts from joined and followed clubs, newest first. | Must | Joined+followed club posts appear once, newest first. |
| FR-73 | T-17 | D-04, D-06, D-07 | Feeds **shall** paginate at **20 posts** per page, loading more at list end. | Must | 45 posts load as 20, 20, 5. |
| FR-74 | T-17 | D-06, D-07 | Empty home feeds **may** show an onboarding prompt linking to Discover. | Could | New user sees prompt and link. |
| FR-75 | T-18 | D-04, D-06, D-07 | Discover **shall** provide separate lists of approved clubs, upcoming public events (soonest first), and popular posts (by likes). | Must | All three tabs render in stated order. |
| FR-76 | T-18 | D-04, D-06, D-07 | Users **shall** search clubs by name and events by title (case-insensitive substring). | Must | "robot" matches "ITU Robotics Club". |
| FR-77 | T-18 | D-04, D-06, D-07 | Users **shall** filter clubs by category and events by type, alone or with search. | Must | Combined search+filter matches both. |
| FR-78 | T-18 | D-04 | Discover/search **shall** exclude pending/rejected clubs, member-only events, and past events. | Must | Restricted/past records never appear. |
| FR-79 | T-18 | D-04, D-06, D-07 | Discover lists and search results **shall** paginate at **20 items** per page. | Must | >20 matches return 20-item pages. |

**Permission table (FR-39):** Students access all non-club features; Platform Admins only view clubs and use web admin screens.

| Action in a club | Student | Member | Manager | Captain | Admin |
|---|---|---|---|---|---|
| View club page, members, posts, public events, member-only teasers | Yes | Yes | Yes | Yes | Yes |
| Public RSVP; follow/unfollow; like/comment | Yes | Yes | Yes | Yes | No |
| Send membership request | Yes | — | — | — | No |
| View full member-only events, RSVP, see RSVP lists | No | Yes | Yes | Yes | No |
| Leave club | — | Yes | Yes | After handover | — |
| Manage events/posts, moderate comments, edit profile, approve joins, remove Member | No | No | Yes | Yes | No |
| Promote/demote/remove Manager; hand over Captain | No | No | No | Yes | No |
| Approve/reject club requests; change Captain | No | No | No | No | Yes |

### 2.2 Non-functional Requirements

| ID | Attribute | Requirement | Scope | Verification |
|---|---|---|---|---|
| NFR-01 | Security | Only verified `@itu.edu.tr` users and team-provisioned Admins **shall** access functions. | Whole system | API tests reject unverified/unauthenticated calls. |
| NFR-02 | Security | Passwords **shall** be bcrypt-hashed and never returned in responses. | FR-01, FR-18 | DB check; tests confirm no password fields in JSON. |
| NFR-03 | Security | Invalid/expired/revoked tokens **shall** return 401; unauthorized roles 403; sessions expire in **7 days**. | FR-13, FR-15, FR-32, FR-35, FR-39 | Protected-route 401/403 API suite. |
| NFR-04 | Security | All client-server and DB traffic **shall** use HTTPS/TLS. | Whole system | HTTPS enforced; TiDB requires TLS. |
| NFR-05 | Security | Secrets **shall not** be committed to Git or exposed in responses. | Whole system; T-01 | Git history and response audit. |
| NFR-06 | Security | User inputs **shall** be parameterized/escaped to prevent SQLi and XSS. | All inputs | SQLi/XSS payloads store/render as plain text. |
| NFR-07 | Performance | Typical API calls **shall** respond within **1 s** on seeded data after warm-up. | FR-13, FR-60, FR-72, FR-75–FR-77 | Postman/DevTools timing on deployed stack. |
| NFR-08 | Performance | Web FCP **shall** be ≤**3 s** on Lighthouse Slow 4G mobile. | D-06 | Median of 3 incognito runs ≤3 s. |
| NFR-09 | Usability | Web and mobile **shall** share main flows and Style Guide (WBS-2.1); admin web-only. | D-06, D-07; T-02 | Walkthrough against wireframes (WBS-2.2). |
| NFR-10 | Usability | Web **shall** avoid horizontal scroll from **360 px** to desktop. | D-06 | Device-mode and phone checks. |
| NFR-11 | Usability | New students **shall** sign up, request a club, and RSVP unassisted. | UT-01, UT-02 | Walkthroughs with ≥3 external students (WBS-19.3). |
| NFR-12 | Usability | Invalid inputs **shall** show inline error and fix messages. | All forms | Negative form tests. |
| NFR-13 | Usability | Contrast **shall** meet **WCAG AA** (4.5:1); mobile targets ≥**48 px** tall. | D-06, D-07 | Contrast checker and mobile inspection. |
| NFR-14 | Usability | UI text **should** be in English. | D-06, D-07 | Full UI text review. |
| NFR-15 | Reliability | Invalid/duplicate/missing requests **shall** return structured JSON errors without crashing. | Whole system | Negative API/UI test suite. |
| NFR-16 | Reliability | First request after DB idle **shall** succeed automatically (`pool_pre_ping`). | D-01, D-05, D-09 | `/api/health/db` passes after overnight idle. |
| NFR-17 | Reliability | DB constraints/transactions **shall** block duplicates or ≠1 Captain, even concurrently. | FR-28, FR-30, FR-36, FR-38, FR-44, FR-49, FR-57, FR-68 | Constraint and parallel duplicate tests. |
| NFR-18 | Maintainability | Merges to `main` **shall** require peer-reviewed PRs. | All tasks | GitHub PR audit. |
| NFR-19 | Maintainability | Schema changes **shall** use Flask-Migrate reproducible on an empty DB. | D-05; T-01 | Clean-DB migration test. |
| NFR-20 | Compatibility | Web **shall** work on current Chrome, Firefox, Safari, Edge. | D-06 | Cross-browser test run (WBS-19.3). |
| NFR-21 | Compatibility | Mobile **shall** run on Android and iOS via Expo. | D-07 | Physical Android/iOS run (WBS-19.3). |
| NFR-22 | Privacy | Non-members **shall** never see more than teasers or any RSVPs of member-only events. | FR-54, FR-55, FR-58–FR-60, FR-78 | Non-member API audit. |
| NFR-23 | Privacy | Stored personal data **shall** be limited to e-mail, name, department, year, interests, photo. | Whole system; FR-20 | Schema audit in Design Report. |
| NFR-24 | Cost | System **shall** stay within free tiers: TiDB (5 GiB, 50M RU/mo), Vercel (≤4.5 MB), Cloudinary (25 credits/mo), Gmail (~500/day). | Whole system; T-20 | Weekly console check; 20 MB direct upload test. |
| NFR-25 | Verifiability | Automated tests **shall** run in one command; every FR **shall** have ≥1 test case. | T-19; D-08 | Single-command pytest; Test Report matrix. |
| NFR-26 | Deployability | API/web **shall** be live on HTTPS; demo runs from `v1.0.0` on `main`. | T-20; D-09 | Public URLs live; `v1.0.0` tagged by 25.12.2026. |
| NFR-27 | Documentation | New devs **shall** run locally from `README.md`; all endpoints **shall** be documented. | T-21; D-10 | Clean-machine README test; API doc check. |

**Notes:** Tech stack choices (Flask, Next.js, Expo, TiDB Cloud, Cloudinary, Gmail SMTP, Vercel) are design decisions detailed in the Design Report; requirements stay provider-independent.
---

## 3. Use Cases

### 3.1 User Types

| ID | Actor | Description & responsibilities | Typical actions | Related FRs |
|---|---|---|---|---|
| UT-01 | Visitor | Unauthenticated user. | Sign up, verify e-mail, log in, reset password. | FR-01–FR-19 |
| UT-02 | Student | Verified non-admin user (non-member in clubs without a role). | Edit profile, request/discover/follow/join clubs, public RSVPs, like/comment, feeds/calendar. | FR-20–FR-26, FR-41, FR-43, FR-44, FR-48–FR-50, FR-54–FR-57, FR-59–FR-62, FR-67–FR-69, FR-71–FR-79 |
| UT-03 | Member | Student with Member role in a club. | Student actions + full member-only events/RSVPs, leave club. | FR-46, FR-54, FR-57–FR-60 |
| UT-04 | Manager | Member promoted by Captain. | Member actions + edit club, manage events/posts, moderate comments, approve joins, remove Members. | FR-42, FR-45, FR-47, FR-51–FR-53, FR-63–FR-66, FR-70 |
| UT-05 | Captain | Sole leader of an approved club. | Manager actions + promote/demote/remove Managers, hand over Captaincy. | FR-37, FR-38, FR-46, FR-47 |
| UT-06 | Platform Admin | Team-provisioned web-only moderator. | Review club requests/proofs, approve/reject, change Captain; read-only club viewing. | FR-27–FR-34, FR-41, FR-54, FR-55, FR-67 |
| UT-07 | E-mail service | External Gmail SMTP delivery. | Send verification and reset e-mails. | FR-07, FR-10, FR-11, FR-16 |
| UT-08 | Media storage | External Cloudinary storage. | Store direct uploads, serve URLs, delete removed files. | FR-21, FR-23, FR-42, FR-63–FR-66 |

**Access distinctions:** Rights are per-club and checked server-side per request (FR-39). Admins use web-only screens (FR-34), cannot sign up (FR-33), and cannot follow, RSVP, like, comment, or join. External systems are secondary actors.

### 3.2 User Scenarios

#### Personas

| ID | Name | User type | Goals & context | Key needs |
|---|---|---|---|---|
| P-01 | Elif Demir | UT-01 → UT-02 | 1st-year ITU student registering and exploring clubs on mobile. | Clear inline validation and smooth onboarding. |
| P-02 | Can Öztürk | UT-02 | 2nd-year engineering student using lab PCs and mobile. | Secure logout, password reset, search/filter. |
| P-03 | Zeynep Kaya | UT-02 → UT-05 | 3rd-year student founding a project team with advisor proof. | PDF upload, status tracking, club customization. |
| P-04 | Selin Arslan | UT-06 | Student affairs coordinator reviewing clubs on desktop. | Web-only admin queue, proof preview, duplicate flags. |
| P-05 | Mert Aydın | UT-05 | Graduating UAV Captain delegating and transferring leadership. | Granular Manager rights, safe Captain handover. |
| P-06 | Deniz Şahin | UT-04 | Club Manager publishing events and multimedia posts. | Direct media upload progress, member-only privacy. |
| P-07 | Ahmet Koç | UT-02 | Student following clubs without joining, engaging on posts. | Deduplicated feed, local times, event teasers. |
| P-08 | Ece Çelik | UT-03 | Club Member tracking public and member-only meetings. | Full member-only RSVPs, highlighted calendar. |

#### Scenario Narratives

**SC-01: Account Creation, Verification, First Login & Onboarding** (`P-01 Elif Demir` · FR-01–FR-14, FR-20, FR-21, FR-35, FR-74, FR-75)  
Elif signs up with her `@itu.edu.tr` address; wrong domains, empty names, passwords outside 8 chars–72 bytes, and mismatched confirmations fail inline (FR-01, FR-02, FR-05, FR-06). A verified duplicate e-mail is rejected case-insensitively, while re-registering an unverified one overwrites it and resends the link (FR-03, FR-04, FR-07). Logging in before verifying returns 403 with a rate-limited resend (FR-11, FR-12); after her first link expires she resends and activates in the browser (FR-08–FR-10). A wrong password shows one generic error (FR-14); a valid login opens a 7-day session (FR-13, FR-35). She edits her profile and photo (FR-20, FR-21), then follows the empty-feed prompt to Discover (FR-74, FR-75).

**SC-02: Password Reset, Discovery, Following & Membership Request** (`P-02 Can Öztürk` · FR-15–FR-19, FR-43, FR-44, FR-48–FR-50, FR-76–FR-79)  
Can logs out on a lab PC, which revokes his token on the server (FR-15). When he forgets his password, the reset form never reveals whether an e-mail is registered (FR-17); registered users get a 30-minute link or mobile code that replaces the old password (FR-16, FR-18, FR-19). In Discover he searches "robot" with the Engineering filter and pages through 20 results at a time, none of them pending clubs, member-only events, or past events (FR-76–FR-79). He follows a club to get its posts and public events (FR-49, FR-50), sends a join request that cannot be duplicated (FR-43, FR-44), and checks "My clubs" (FR-48).

**SC-03: Club Request, Administration & Profile Setup** (`P-03 Zeynep Kaya`, `P-04 Selin Arslan` · FR-23–FR-34, FR-36, FR-41, FR-42, FR-45)  
Zeynep requests a project team with a PDF proof under 10 MB (FR-23). Missing fields, bad proofs, or an approved club's name are rejected, but pending/rejected names are allowed (FR-24). The request stays private to her and Admins and is tracked in "My requests" (FR-25, FR-26). Selin, on her team-provisioned web admin account (FR-32–FR-34), reviews proofs and duplicate flags (FR-27), rejects a duplicate with a reason (FR-29), and approves Zeynep's team so she becomes sole Captain in one transaction (FR-28, FR-36). Zeynep updates the live club page and logo (FR-41, FR-42) and approves a join request (FR-45). Selin later moves another club's Captaincy to an existing member (FR-30, FR-31).

**SC-04: Role Management, Events, Posts & Membership Lifecycle** (`P-05 Mert Aydın`, `P-06 Deniz Şahin` · FR-22, FR-37–FR-40, FR-46, FR-47, FR-51–FR-53, FR-63–FR-66)  
Mert promotes Deniz to Manager and later demotes her (FR-37); the UI shows only allowed actions and the backend checks the current role on every request (FR-39, FR-40). Deniz creates an event, where invalid or past dates fail (FR-51, FR-52), and switches it to member-only, which drops non-member RSVPs (FR-53). She publishes a multimedia post with upload progress, edits it, and deletes it with Cloudinary cleanup (FR-63–FR-66). Members view each other's profiles read-only (FR-22). Leaving or being removed deletes upcoming member-only RSVPs (FR-46, FR-47); Mert can leave only after handing Captaincy to Deniz (FR-38).

**SC-05: Feeds, Engagement, RSVPs & Personal Calendar** (`P-07 Ahmet Koç`, `P-08 Ece Çelik` · FR-54–FR-62, FR-67–FR-73)  
Ahmet scrolls his home feed, 20 posts per page, newest first; Ece, who both joined and followed a club, sees its posts once (FR-71–FR-73). Post cards show club info, media, and counts (FR-67). Ahmet likes a post once and adds a comment, while club leaders can remove any comment (FR-68–FR-70). He opens a public event in his local time, RSVPs before it starts, and sees the attendee lists (FR-54, FR-56, FR-57, FR-59). For a member-only event he sees only a teaser and cannot RSVP, while Member Ece sees everything and RSVPs (FR-55, FR-58). Both use calendars that highlight "going" events and link to event pages (FR-60–FR-62).

#### User Stories Linked to the Project Plan

| ID | Scenario | WBS ID(s) | User story | Related FRs |
|---|---|---|---|---|
| US-01 | SC-01 | WBS-3.1, WBS-3.2 | As a Visitor, I want to sign up with `@itu.edu.tr` and a validated password to create an account. | FR-01–FR-06 |
| US-02 | SC-01 | WBS-3.1, WBS-3.2 | As a new student, I want e-mail link activation and resend so only I control my account. | FR-07–FR-11 |
| US-03 | SC-01 | WBS-4.1, WBS-4.2 | As a Student, I want 7-day login persistence so I skip re-entering passwords. | FR-12–FR-14 |
| US-04 | SC-02 | WBS-4.1, WBS-4.2 | As a Student, I want server-revoked logout so shared PCs stay secure. | FR-15 |
| US-05 | SC-02 | WBS-4.1, WBS-4.2 | As a Student, I want e-mail link/code password reset to recover access. | FR-16–FR-19 |
| US-06 | SC-01, SC-04 | WBS-5.1, WBS-5.2 | As a Student, I want to edit my profile and view others' profiles. | FR-20–FR-22 |
| US-07 | SC-03 | WBS-6.1, WBS-6.2 | As a Student, I want to request a club with proof and track its status. | FR-23–FR-26 |
| US-08 | SC-03 | WBS-7.1, WBS-7.2 | As a Platform Admin, I want to review proofs on web and approve/reject clubs. | FR-27–FR-29, FR-33, FR-34 |
| US-09 | SC-03 | WBS-7.1, WBS-7.2 | As a Platform Admin, I want to reassign Captains to existing members. | FR-30–FR-32 |
| US-10 | SC-03, SC-04 | WBS-8.1, WBS-8.2 | As a Captain, I want to promote/demote Managers and hand over Captaincy. | FR-36–FR-38 |
| US-11 | SC-01, SC-04 | WBS-8.1, WBS-8.2 | As a Captain, I want strict backend/UI role enforcement for club content. | FR-35, FR-39, FR-40 |
| US-12 | SC-03, SC-05 | WBS-9.1, WBS-9.2 | As a Student, I want to view club profiles, rosters, events, and teasers. | FR-41, FR-55 |
| US-13 | SC-03 | WBS-9.1, WBS-9.2 | As a Manager, I want to edit club description, logo, and contact info. | FR-42 |
| US-14 | SC-02, SC-03 | WBS-10.1, WBS-10.2 | As a Student, I want to request club membership and receive approval. | FR-43–FR-45, FR-48 |
| US-15 | SC-04 | WBS-10.1, WBS-10.2 | As a Member, I want to leave inactive clubs and clear member-only RSVPs. | FR-46 |
| US-16 | SC-04 | WBS-10.1, WBS-10.2 | As a Manager, I want to remove inactive members to keep rosters accurate. | FR-47 |
| US-17 | SC-02 | WBS-11.1, WBS-11.2 | As a Student, I want to follow clubs without joining to see posts and public events. | FR-48–FR-50 |
| US-18 | SC-04, SC-05 | WBS-12.1, WBS-12.2 | As a Manager, I want to create, edit, and delete public/member-only events. | FR-51–FR-53, FR-56 |
| US-19 | SC-05 | WBS-12.1–WBS-13.2 | As a Student, I want to view events, RSVP going/not going, and see attendee lists. | FR-54, FR-57–FR-59 |
| US-20 | SC-05 | WBS-14.1, WBS-14.2 | As a Student, I want a personal calendar with "going" events highlighted. | FR-60–FR-62 |
| US-21 | SC-04, SC-05 | WBS-15.1, WBS-15.2 | As a Captain, I want to publish, edit, and delete posts with photos/videos. | FR-63–FR-67 |
| US-22 | SC-05 | WBS-16.1, WBS-16.2 | As a Student, I want to like and comment on posts to engage with clubs. | FR-68, FR-69 |
| US-23 | SC-05 | WBS-16.1, WBS-16.2 | As a Manager, I want to delete inappropriate comments on our club's posts. | FR-70 |
| US-24 | SC-01, SC-05 | WBS-17.1, WBS-17.2 | As a Student, I want a paginated home feed of joined and followed clubs. | FR-71–FR-74 |
| US-25 | SC-01, SC-02 | WBS-18.1, WBS-18.2 | As a Student, I want Discover browsing, search, and filtering to find clubs/events. | FR-75–FR-79 |
| — | — | WBS-1.x, 2.x, 19.x–21.x | *Supporting tasks:* Setup, UI design, testing/seeding, deployment, and docs have no direct end-user story (verified via NFR-05, NFR-09, NFR-11, NFR-13, NFR-19–NFR-21, NFR-25–NFR-27). | — |

### 3.3 Use Case Diagrams

Mermaid flowcharts below represent UML use case diagrams: actors appear as rectangles, use cases as rounded shapes inside the system boundary, external secondary actors on the right, role generalizations as thick arrows (`==>`), and `«include»`/`«extend»` as dotted arrows.

#### 3.3.1 Whole-System Use Case Diagram

```mermaid
flowchart LR
    V["UT-01 Visitor"]
    S["UT-02 Student"]
    M["UT-03 Member"]
    MG["UT-04 Manager"]
    C["UT-05 Captain"]
    A["UT-06 Platform Admin"]

    subgraph SYS["Clublibrary"]
        UC01(["UC-01 Sign up & verify"])
        UC02(["UC-02 Log in & log out"])
        UC03(["UC-03 Reset password"])
        UC04(["UC-04 User profile"])
        UC05(["UC-05 Request club"])
        UC06(["UC-06 Review request"])
        UC07(["UC-07 Change Captain"])
        UC08(["UC-08 Manage roles"])
        UC09(["UC-09 Club profile"])
        UC10(["UC-10 Join club"])
        UC11(["UC-11 Leave / remove"])
        UC12(["UC-12 Follow / unfollow"])
        UC13(["UC-13 Manage events"])
        UC14(["UC-14 View event & RSVP"])
        UC15(["UC-15 Personal calendar"])
        UC16(["UC-16 Manage posts"])
        UC17(["UC-17 Like & comment"])
        UC18(["UC-18 Browse feeds"])
        UC19(["UC-19 Discover & search"])
    end

    EM["UT-07 E-mail"]
    MS["UT-08 Media storage"]

    V --> UC01 & UC02 & UC03
    S --> UC02 & UC04 & UC05 & UC09 & UC10 & UC12 & UC14 & UC15 & UC17 & UC18 & UC19
    M --> UC11
    MG --> UC09 & UC10 & UC11 & UC13 & UC16 & UC17
    C --> UC08
    A --> UC02 & UC06 & UC07 & UC09

    M ==>|"is a"| S
    MG ==>|"is a"| M
    C ==>|"is a"| MG

    UC01 & UC03 --> EM
    UC04 & UC05 & UC09 & UC16 --> MS
```

**Notes:** The 19 primary use cases cover T-03–T-18, and the generalization arrows mirror the permission table. Supporting use case UC-20 (Check login and role) appears only in the diagrams below.

#### 3.3.2 Functionality-Specific Use Case Diagram: Accounts

```mermaid
flowchart LR
    V["UT-01 Visitor"]
    S["UT-02 Student"]
    subgraph SYS["Accounts"]
        UC01(["UC-01 Sign up & verify"])
        RS(["Resend verification"])
        UC02(["UC-02 Log in & log out"])
        UC03(["UC-03 Reset password"])
        UC20(["UC-20 Check login & role"])
    end
    EM["UT-07 E-mail"]
    V --> UC01 & UC02 & UC03
    S --> UC02
    RS -.->|"«extend»"| UC01
    RS -.->|"«extend»"| UC02
    UC02 -.->|"«include» (logout)"| UC20
    UC01 & RS & UC03 --> EM
```

**Covers:** T-03, T-04; FR-01–FR-19, FR-35; UC-01–UC-03, UC-20. *Resend verification* extends UC-01 (expired link) and UC-02 (unverified login).

#### 3.3.3 Functionality-Specific Use Case Diagram: Profiles & Administration

```mermaid
flowchart LR
    S["UT-02 Student"]
    A["UT-06 Platform Admin"]
    subgraph SYS["Profiles & Club Admin"]
        UC04(["UC-04 User profile"])
        UC05(["UC-05 Request club"])
        UC06(["UC-06 Review request"])
        UC07(["UC-07 Change Captain"])
        UC20(["UC-20 Check login & role"])
    end
    MS["UT-08 Media storage"]
    S --> UC04 & UC05
    A --> UC06 & UC07
    UC04 & UC05 & UC06 & UC07 -.->|"«include»"| UC20
    UC04 & UC05 & UC06 --> MS
```

**Functionality covered:** T-05–T-07; FR-20–FR-34; UC-04–UC-07. UC-20 enforces Platform Administrator access on UC-06 and UC-07 (web-only, FR-34).

#### 3.3.4 Functionality-Specific Use Case Diagram: Clubs, Membership & Roles

```mermaid
flowchart LR
    S["UT-02 Student"]
    M["UT-03 Member"]
    MG["UT-04 Manager"]
    C["UT-05 Captain"]
    A["UT-06 Platform Admin"]
    subgraph SYS["Clubs & Membership"]
        UC09(["UC-09 Club profile"])
        UC10(["UC-10 Join club"])
        UC11(["UC-11 Leave / remove"])
        UC12(["UC-12 Follow / unfollow"])
        UC08(["UC-08 Manage roles"])
        UC20(["UC-20 Check login & role"])
    end
    MS["UT-08 Media storage"]
    S --> UC09 & UC10 & UC12
    M --> UC11
    MG --> UC09 & UC10 & UC11
    C --> UC08
    A --> UC09
    M ==>|"is a"| S
    MG ==>|"is a"| M
    C ==>|"is a"| MG
    UC08 & UC09 & UC10 & UC11 & UC12 -.->|"«include»"| UC20
    UC09 --> MS
```

**Functionality covered:** T-08–T-11; FR-35–FR-50, FR-55; UC-08–UC-12, UC-20. UC-20 validates the actor's current per-club role on every request.

#### 3.3.5 Functionality-Specific Use Case Diagram: Events, RSVP & Calendar

```mermaid
flowchart LR
    S["UT-02 Student"]
    M["UT-03 Member"]
    MG["UT-04 Manager"]
    subgraph SYS["Events & Calendar"]
        UC13(["UC-13 Manage events"])
        UC14(["UC-14 View event & RSVP"])
        UC15(["UC-15 Personal calendar"])
        UC20(["UC-20 Check login & role"])
    end
    S --> UC14 & UC15
    MG --> UC13
    M ==>|"is a"| S
    MG ==>|"is a"| M
    UC13 & UC14 & UC15 -.->|"«include»"| UC20
```

**Functionality covered:** T-12–T-14; FR-51–FR-62; UC-13–UC-15. UC-20 restricts member-only event details and RSVPs to Members, Managers, and Captains.

#### 3.3.6 Functionality-Specific Use Case Diagram: Posts, Engagement & Feeds

```mermaid
flowchart LR
    S["UT-02 Student"]
    MG["UT-04 Manager"]
    subgraph SYS["Posts & Feeds"]
        UC16(["UC-16 Manage posts"])
        UC17(["UC-17 Like & comment"])
        DC(["Delete any club comment"])
        UC18(["UC-18 Browse feeds"])
        UC20(["UC-20 Check login & role"])
    end
    MS["UT-08 Media storage"]
    S --> UC17 & UC18
    MG --> UC16 & DC
    MG ==>|"is a"| S
    DC -.->|"«extend»"| UC17
    UC16 & UC17 & UC18 -.->|"«include»"| UC20
    UC16 --> MS
```

**Functionality covered:** T-15–T-17; FR-63–FR-74; UC-16–UC-18. *Delete any club comment* extends UC-17 for Managers and Captains (FR-70).

#### 3.3.7 Functionality-Specific Use Case Diagram: Discover & Search

```mermaid
flowchart LR
    S["UT-02 Student"]
    subgraph SYS["Discover"]
        UC19(["UC-19 Discover & search"])
        UC20(["UC-20 Check login & role"])
    end
    S --> UC19
    UC19 -.->|"«include»"| UC20
```

**Functionality covered:** T-18; FR-75–FR-79; UC-19. Strictly excludes pending/rejected clubs, member-only events, and past events (FR-78).

### 3.4 Use Cases

#### 3.4.1 Use Case Coverage Matrix

Supporting tasks (T-01, T-02, T-19–T-21) have no end-user use cases; all functional tasks (T-03–T-18) and FR-01–FR-79 are mapped below.

| Task | Functional requirements | Use case(s) | Scenario(s) |
|---|---|---|---|
| T-03 | FR-01–FR-12 | UC-01, UC-02, UC-03 | SC-01 |
| T-04 | FR-03, FR-05, FR-11–FR-19 | UC-01, UC-02, UC-03 | SC-01, SC-02 |
| T-05 | FR-20–FR-22 | UC-04 | SC-01, SC-04 |
| T-06 | FR-23–FR-26 | UC-05 | SC-03 |
| T-07 | FR-27–FR-34 | UC-06, UC-07 | SC-03 |
| T-08 | FR-32, FR-35–FR-40 | UC-02, UC-06–UC-08, UC-20 | SC-01, SC-03, SC-04 |
| T-09 | FR-41, FR-42, FR-55 | UC-09, UC-14 | SC-03, SC-05 |
| T-10 | FR-41, FR-43–FR-48 | UC-09–UC-12 | SC-02, SC-03, SC-04 |
| T-11 | FR-48–FR-50 | UC-10, UC-12 | SC-02 |
| T-12 | FR-41, FR-51–FR-56 | UC-09, UC-13, UC-14 | SC-03, SC-04, SC-05 |
| T-13 | FR-57–FR-59 | UC-14 | SC-05 |
| T-14 | FR-60–FR-62 | UC-15 | SC-05 |
| T-15 | FR-63–FR-67 | UC-16, UC-18 | SC-04, SC-05 |
| T-16 | FR-68–FR-70 | UC-17 | SC-05 |
| T-17 | FR-71–FR-74 | UC-18 | SC-01, SC-05 |
| T-18 | FR-75–FR-79 | UC-19 | SC-01, SC-02 |

#### 3.4.2 UC-01: Sign up and verify e-mail
**Actors:** UT-01, UT-07 | **Scope:** T-03; FR-01–FR-11 | **Pre:** Logged out, `@itu.edu.tr` mailbox.
- **Main:** Submit name, `@itu.edu.tr` e-mail, confirmed password; validate domain, 8-char–72-byte length, match, verified uniqueness; save unverified, send 24 h link via UT-07; open link in browser to activate.
- **Alt/Exc:** Unverified duplicate overwrites and resends (FR-04); *Resend* rate-limited to 30 s (FR-11). Invalid input, client mismatch (FR-06), verified duplicate (FR-03), or >24 h link (FR-09) rejected. **Post:** One verified account active.

#### 3.4.3 UC-02: Log in and log out
**Actors:** UT-01, UT-02, UT-06 | **Scope:** T-04; FR-03, FR-12–FR-15, FR-35 | **Pre:** Account exists.
- **Main:** Submit e-mail/password; case-insensitive lookup, verify bcrypt hash and verified flag; issue 7-day JWT; later *Log out* revokes token server-side and clears device storage.
- **Alt/Exc:** Valid session auto-opens within 7 days (FR-13); expired/revoked token returns 401 (FR-15). Wrong credentials show one generic error (FR-14); unverified returns 403 + resend (FR-12). **Post:** 7-day session active or revoked.

#### 3.4.4 UC-03: Reset a forgotten password
**Actors:** UT-01, UT-07 | **Scope:** T-04; FR-05, FR-11, FR-16–FR-19 | **Pre:** Logged out.
- **Main:** Submit e-mail on *Forgot password?*; send 30-min link with mobile code via UT-07; open link or paste code; submit matching valid new password (FR-05); update hash.
- **Alt/Exc:** Unregistered e-mail shows same confirmation without mail (FR-17); <30 s repeats rate-limited (FR-11). Invalid, >30 min, or pre-password-change tokens rejected (FR-19). **Post:** Only new password works.

#### 3.4.5 UC-04: View and edit a user profile
**Actors:** UT-02, UT-08 | **Scope:** T-05; FR-20–FR-22 | **Pre:** Logged in (UC-20).
- **Main:** View own profile (name, photo/initials, department, year, interests); edit fields, upload photo (JPEG/PNG/WebP ≤10 MB) directly to UT-08; validate non-empty name, save, delete replaced photo from UT-08.
- **Alt/Exc:** Other users' profiles open read-only (FR-22); removing the photo deletes it and shows initials (FR-21). Empty name or invalid photo rejected. **Post:** Profile synced; old file deleted.

#### 3.4.6 UC-05: Request a new club or project team
**Actors:** UT-02, UT-08 | **Scope:** T-06; FR-23–FR-26 | **Pre:** Logged in (UC-20) with PDF/JPEG/PNG proof ≤10 MB.
- **Main:** Submit name, type, category, description, proof; validate fields, proof, and uniqueness vs. approved clubs; upload proof to UT-08, save *Pending* (private to requester/admins); track status and rejection reason in *My requests*.
- **Alt/Exc:** Pending/rejected duplicate names allowed (flagged for admins). Missing fields, bad/>10 MB proof, or approved-club name rejected (FR-24). **Post:** Pending request stored privately.

#### 3.4.7 UC-06: Review a club request
**Actors:** UT-06, UT-08 | **Scope:** T-07; FR-27–FR-29, FR-32–FR-34 | **Pre:** Admin on web app; pending queue non-empty.
- **Main:** View pending queue with proofs and duplicate-name flags; inspect proof from UT-08; *Approve* atomically publishes club and sets requester as sole Captain and first member.
- **Alt/Exc:** *Reject* requires reason and stores *Rejected* (FR-29). Empty reason, already-approved name, or partial DB failure rolls back (NFR-17); non-admin returns 403. **Post:** Approved (1 Captain) or Rejected (with reason).

#### 3.4.8 UC-07: Change a club's Captain
**Actors:** UT-06 | **Scope:** T-07; FR-30–FR-32 | **Pre:** Admin on web app; approved club has ≥2 members.
- **Main:** Open club in admin panel; *Change Captain*; pick existing member and confirm; atomically promote target to Captain and demote prior Captain to Member.
- **Alt/Exc:** Cancel leaves roles unchanged. Non-member target rejected (FR-31); non-admin returns 403. **Post:** Exactly 1 Captain (new); prior Captain is Member.

#### 3.4.9 UC-08: Manage member roles
**Actors:** UT-05 | **Scope:** T-08; FR-35–FR-40 | **Pre:** Logged in as club Captain (UC-20).
- **Main:** Open member list showing role-permitted actions (FR-40); select *Make Manager*; verify Captain role (FR-39) and promote immediately.
- **Alt/Exc:** *Make Member* demotes Manager immediately (FR-37); *Hand over Captain* atomically transfers Captaincy and turns prior Captain into Member (FR-38). Non-Captain returns 403; invariant violations rejected (FR-36). **Post:** Roles updated; 1 Captain remains.

#### 3.4.10 UC-09: View and edit a club profile page
**Actors:** UT-02, UT-04, UT-05, UT-06, UT-08 | **Scope:** T-09; FR-41, FR-42, FR-55 | **Pre:** Logged in (UC-20); club approved.
- **Main:** Open club page; view metadata, member count/roster with roles, public events, and member-only events (full for members; teaser + *Join* for others, FR-55).
- **Alt/Exc:** Leaders edit description, contact info, or logo, deleting the old logo (FR-42). Non-leaders get 403; invalid logos rejected; unapproved clubs hidden (FR-25). **Post:** No private data leaks (NFR-22).

#### 3.4.11 UC-10: Join a club
**Actors:** UT-02, UT-04, UT-05 | **Scope:** T-10; FR-43–FR-45, FR-48 | **Pre:** Logged in, non-member, no pending request.
- **Main:** Student clicks *Join*; Pending request stored in *My clubs* and club queue; Manager/Captain approves; Student becomes Member.
- **Alt/Exc:** *Reject* clears pending status so Student can reapply. Duplicate/member request rejected (FR-44); non-leader returns 403. **Post:** Member added or no pending request.

#### 3.4.12 UC-11: Leave a club or remove a member
**Actors:** UT-03, UT-04, UT-05 | **Scope:** T-10; FR-46, FR-47 | **Pre:** Target is a club member (UC-20).
- **Main:** Member/Manager confirms *Leave club*; delete membership and upcoming member-only RSVPs (keep public/past RSVPs).
- **Alt/Exc:** Manager/Captain removes Member, or Captain removes Manager with same RSVP cleanup (FR-47). Captain leave blocked until handover (FR-46); unauthorized removal returns 403. **Post:** Membership and upcoming member-only RSVPs removed.

#### 3.4.13 UC-12: Follow or unfollow a club
**Actors:** UT-02 | **Scope:** T-11; FR-48–FR-50 | **Pre:** Logged in (UC-20); club approved.
- **Main:** Open club page; click *Follow*; store follow, sync button, include posts in home feed, public events in calendar, and club in *My clubs*.
- **Alt/Exc:** *Unfollow* removes follow. Duplicate prevented (NFR-17); Admin returns 403. **Post:** Follow synced; no full member-only access granted.

#### 3.4.14 UC-13: Manage club events
**Actors:** UT-04, UT-05 | **Scope:** T-12; FR-51–FR-53, FR-56 | **Pre:** Manager or Captain (UC-20).
- **Main:** Submit title, type, start time, location, visibility, optional description/end time; validate required fields, `end >= start`, future start; save and display in local time zones (FR-56).
- **Alt/Exc:** *Edit* saves changes (public → member-only prunes non-member RSVPs, FR-53); *Delete* removes event and RSVPs. Invalid/past dates rejected (FR-52); non-leader returns 403. **Post:** Event and RSVPs consistent.

#### 3.4.15 UC-14: View an event and RSVP
**Actors:** UT-02, UT-03 | **Scope:** T-12, T-13; FR-54–FR-59 | **Pre:** Logged in (UC-20) and authorized for event.
- **Main:** Open event page showing details, local times, and going/not-going counts and lists; click *Going*; upsert single RSVP and update lists.
- **Alt/Exc:** Switch to *Not going* before start (FR-57); non-members see member-only events only as teasers (FR-55). Late RSVPs refused; non-member or Admin RSVPs to member-only events return 403 (FR-58). **Post:** ≤1 RSVP per user/event.

#### 3.4.16 UC-15: View the personal calendar
**Actors:** UT-02 | **Scope:** T-14; FR-60–FR-62 | **Pre:** Logged in (UC-20).
- **Main:** Open Calendar; display upcoming joined-club, followed-club public, and other *going* events by start time, highlighting *going* entries (FR-60, FR-61); select item to open UC-14 (FR-62).
- **Alt/Exc:** Switching to *Not going* removes highlight/entry. Concurrently deleted event shows error and refreshes (NFR-15). **Post:** Only authorized upcoming events shown.

#### 3.4.17 UC-16: Publish and manage posts
**Actors:** UT-04, UT-05, UT-08 | **Scope:** T-15; FR-63–FR-67 | **Pre:** Manager or Captain (UC-20).
- **Main:** Enter text and pick ≤10 files (photos ≤10 MB; videos ≤50 MB); direct upload to UT-08 with progress (FR-65); validate non-empty text/media, save, publish to feeds (FR-67).
- **Alt/Exc:** *Edit* deletes removed files from UT-08; *Delete* removes post, likes, comments, and media (FR-66). Empty post, >10 files, bad/oversized media rejected (FR-64); upload error offers retry; non-leader returns 403. **Post:** Post updated; orphaned media deleted.

#### 3.4.18 UC-17: Like and comment on posts
**Actors:** UT-02, UT-04, UT-05 | **Scope:** T-16; FR-68–FR-70 | **Pre:** Logged in (UC-20), viewing post.
- **Main:** Click *Like* (≤1 per user/post) to update count; submit non-empty comment appended oldest-first with author name, photo, timestamp.
- **Alt/Exc:** *Unlike* decrements count; authors delete own comments (FR-69); leaders delete any comment on club posts (FR-70). Empty comments rejected; duplicate likes ignored; unauthorized deletes or Admin actions return 403. **Post:** Counts and thread synced.

#### 3.4.19 UC-18: Browse feeds
**Actors:** UT-02 | **Scope:** T-17; FR-67, FR-71–FR-74 | **Pre:** Logged in (UC-20).
- **Main:** Open Home Feed; load 20 deduplicated posts from joined/followed clubs newest first; scroll loads next 20 (FR-73); select club for its 20/page newest-first feed (FR-71).
- **Alt/Exc:** Empty feed links to Discover (FR-74); pagination error shows retry keeping loaded posts (NFR-15). **Post:** Paginated deduplicated feeds rendered.

#### 3.4.20 UC-19: Discover and search
**Actors:** UT-02 | **Scope:** T-18; FR-75–FR-79 | **Pre:** Logged in (UC-20).
- **Main:** Open Discover tabs (approved clubs, upcoming public events soonest first, popular posts by likes; 20/page); search case-insensitively and/or filter by category/type; select item to open UC-09 or UC-14.
- **Alt/Exc:** Paginate >20 results (FR-79); filter without search (FR-77); zero matches show empty state keeping inputs. **Post:** Pending/rejected clubs, member-only events, and past events excluded (FR-78).

#### 3.4.21 UC-20: Check login and role
**Actors:** Included by UC-02 (logout), UC-04–UC-19 | **Scope:** T-08; FR-35, FR-39 | **Pre:** Protected API request received.
- **Main:** Verify JWT signature, 7-day expiry, and non-revoked status; check live club role (or admin flag) against permission table; allow including use case.
- **Alt/Exc:** Non-club routes skip club-role check. Invalid/expired/revoked token returns 401; insufficient role returns 403. **Post:** Authorized action runs with live permissions.

---

## 4. User Interface Model

Eight representative screens cover web (Next.js), mobile (Expo), and web-only admin flows using WBS-2.1 styling (WCAG AA, ≥48 px mobile targets, ≥360 px responsive web).

**Note on screenshots:** Screen images are not included in this version of the report. Each screen is described in text below, and its layout follows the team's Wireframes document (WBS-2.2).

| ID | Screen | User stories | Project Plan component(s) | Related FR / UC |
|---|---|---|---|---|
| UI-01 | Sign-Up & Verification | US-01–US-03, US-05 | Auth Screens (WBS-3.2, WBS-4.2) | FR-01–FR-19, UC-01–UC-03 |
| UI-02 | Personal Home Feed | US-22–US-24 | Feed & Engagement (WBS-16.2, WBS-17.2) | FR-67–FR-74, UC-17, UC-18 |
| UI-03 | Discover & Search | US-25 | Discover Screens (WBS-18.2) | FR-75–FR-79, UC-19 |
| UI-04 | Club Profile & Roles | US-10–US-17 | Club/Role UI (WBS-8.2–WBS-11.2) | FR-37–FR-50, FR-55, UC-08–UC-12 |
| UI-05 | Event Detail & RSVP | US-18, US-19 | Event/RSVP UI (WBS-12.2, WBS-13.2) | FR-51–FR-59, UC-13, UC-14 |
| UI-06 | Personal Calendar | US-20 | Calendar Screen (WBS-14.2) | FR-60–FR-62, UC-15 |
| UI-07 | Post Composer & Upload | US-21 | Post Composer (WBS-15.2) | FR-63–FR-66, UC-16 |
| UI-08 | Platform Admin (Web) | US-08, US-09 | Admin Web Screens (WBS-7.2) | FR-27–FR-34, UC-06, UC-07 |

### 4.1 UI-01: Sign-Up & Verification
Entry screen for **UT-01 Visitors**: Full Name, `@itu.edu.tr` E-mail, Password, Confirm Password, *Create Account*, and *Log In*/*Forgot Password?* links. Inline errors flag invalid input (NFR-12); submitting opens *Check Your E-mail* with a rate-limited *Resend*.

### 4.2 UI-02: Personal Home Feed
Landing screen for **UT-02–UT-05** with the main nav (Home, Discover, Calendar, My Clubs, Profile) and 20-post infinite scroll. Cards link to UI-04 and offer Like and a Comment drawer; empty feeds link to UI-03 (FR-74).

### 4.3 UI-03: Discover & Search
Used by **UT-02 Students**: search, three tabs (*Clubs & Teams*, *Upcoming Public Events*, *Popular Posts*), and category/type filters, 20 per page. Cards open UI-04 or UI-05; empty results keep the inputs.

### 4.4 UI-04: Club Profile & Role Management
Used by **UT-02–UT-06**. Header shows logo, info, member count, and *Follow/Join/Leave*; tabs show *Posts*, *Events* (full or teaser), and *Members*. Role guards (FR-40) show leader and Captain controls only to those roles.

### 4.5 UI-05: Event Detail & RSVP
Used by **UT-02** (public) and **UT-03–UT-05** (member-only). Shows club link, local times, location, description, *Going*/*Not Going* (disabled after start), and attendee lists. Leaders get *Edit*/*Delete*, with a warning before RSVP pruning.

### 4.6 UI-06: Personal Calendar
Used by **UT-02–UT-05** from the main nav. Lists upcoming events chronologically and highlights *Going* entries (FR-61). Tapping opens UI-05; a deleted event shows a toast and refreshes.

### 4.7 UI-07: Post Composer & Media Upload
Used by **UT-04 Managers** and **UT-05 Captains** from UI-04: text editor, picker for up to 10 files (photos ≤10 MB, videos ≤50 MB), previews, per-file progress bars, inline errors, retry, and *Publish*.

### 4.8 UI-08: Platform Admin Dashboard (Web-Only)
Web-only screen for **UT-06 Admins**: *Pending Requests* (details, duplicate-name badge, *View Proof*, *Approve*, *Reject* with reason) and *Approved Clubs* (*Change Captain* to a member). Errors show alert banners.
---

## 5. Flow Diagrams

### 5.1 General Data Model

```mermaid
erDiagram
    USER ||--o{ CLUB : "requests"
    USER ||--o{ MEMBERSHIP : "holds"
    CLUB ||--o{ MEMBERSHIP : "has"
    USER ||--o{ MEMBERSHIP_REQUEST : "submits"
    CLUB ||--o{ MEMBERSHIP_REQUEST : "receives"
    USER ||--o{ FOLLOW : "follows"
    CLUB ||--o{ FOLLOW : "followed_by"
    CLUB ||--o{ EVENT : "hosts"
    USER ||--o{ RSVP : "submits"
    EVENT ||--o{ RSVP : "receives"
    CLUB ||--o{ POST : "publishes"
    USER ||--o{ POST : "authors"
    POST ||--o{ POST_MEDIA : "contains"
    USER ||--o{ POST_LIKE : "likes"
    POST ||--o{ POST_LIKE : "liked_by"
    USER ||--o{ COMMENT : "writes"
    POST ||--o{ COMMENT : "has"
    USER ||--o{ REVOKED_TOKEN : "revokes"

    USER {
        int id PK
        string email UK "lowercase @itu.edu.tr"
        string password_hash
        string full_name
        string photo_url
        string photo_public_id
        string department
        int year_of_study
        text interests
        boolean is_verified
        boolean is_admin
        datetime password_changed_at
        datetime created_at
    }
    REVOKED_TOKEN {
        int id PK
        string jti UK
        int user_id FK
        datetime expires_at
    }
    CLUB {
        int id PK
        string name
        enum type "club|project_team"
        enum category
        text description
        string logo_url
        string logo_public_id
        string contact_info
        string proof_url
        string proof_public_id
        enum status "pending|approved|rejected"
        text rejection_reason
        int requester_id FK
        datetime created_at
    }
    MEMBERSHIP {
        int id PK
        int user_id FK
        int club_id FK
        enum role "member|manager|captain"
        datetime joined_at
    }
    MEMBERSHIP_REQUEST {
        int id PK
        int user_id FK
        int club_id FK
        enum status "pending|approved|rejected"
        datetime created_at
    }
    FOLLOW {
        int user_id PK,FK
        int club_id PK,FK
        datetime created_at
    }
    EVENT {
        int id PK
        int club_id FK
        string title
        enum type "social|lecture|meeting|workshop"
        datetime start_time
        datetime end_time
        string location
        enum visibility "public|member_only"
        text description
        datetime created_at
    }
    RSVP {
        int user_id PK,FK
        int event_id PK,FK
        enum status "going|not_going"
        datetime updated_at
    }
    POST {
        int id PK
        int club_id FK
        int author_id FK
        text content
        datetime created_at
        datetime updated_at
    }
    POST_MEDIA {
        int id PK
        int post_id FK
        enum media_type "image|video"
        string url
        string public_id
        int sort_order
    }
    POST_LIKE {
        int user_id PK,FK
        int post_id PK,FK
        datetime created_at
    }
    COMMENT {
        int id PK
        int post_id FK
        int author_id FK
        text content
        datetime created_at
    }
```

**Key rules:** `USER` stores students and admins (`is_admin`); `password_changed_at` voids old reset tokens (FR-19) and `REVOKED_TOKEN.jti` enforces logout (FR-15). `CLUB` tracks `pending|approved|rejected`, keeps approved names unique (FR-24, FR-28), and stores Cloudinary `public_id`s for cleanup. `MEMBERSHIP` is unique per `(user_id, club_id)` with exactly one `captain` per approved club (FR-36, NFR-17); `MEMBERSHIP_REQUEST` allows one pending row per pair (FR-44). `FOLLOW`, `RSVP`, and `POST_LIKE` use composite keys (FR-49, FR-57, FR-68). Deleting an `EVENT` cascades to `RSVP` (FR-53); deleting a `POST` cascades to media, likes, and comments (FR-66).


### 5.2 Important Data Considerations

| Exchange | Format / mechanism | Reason | Constraints |
|---|---|---|---|
| Clients ↔ Flask API (`/api/*`) | UTF-8 JSON over HTTPS (`fetch`/Axios) | Universal for Next.js and Expo; clean error envelopes. | Schema validation; `{error, code, field}`; 20/page pagination; ≤4.5 MB Vercel limit. |
| Auth & Sessions | JWT Bearer (`Authorization` header) | Stateless across Vercel serverless + `REVOKED_TOKEN` logout. | HS256; 7-day `exp`; `jti` revocation check; live DB role check per request (FR-39). |
| Clients ↔ Cloudinary | Signed direct multipart HTTPS upload | Bypasses Vercel's 4.5 MB limit for ≤10 MB photos and ≤50 MB videos (NFR-24). | Short-lived backend signatures enforce folder/type/size; backend deletes `public_id` via Admin API. |
| Backend ↔ Gmail SMTP | TLS SMTP (HTML + text) | Free transactional delivery (~500/day). | 24 h verification / 30 min reset tokens; 30 s per-address rate limit (FR-11). |
| Dates & Times | ISO-8601 UTC (`YYYY-MM-DDTHH:MM:SSZ`) | Avoids server/DB timezone drift. | Stored in UTC; clients render in device time zone (FR-56). |

These choices support NFR-07 and NFR-24 and keep web and mobile behavior identical.

### 5.3 Data Flow Diagrams

#### 5.3.1 Level 0 (Context Diagram)

```mermaid
flowchart LR
    V["Visitor"]
    U["Student / Member / Manager / Captain"]
    A["Platform Administrator"]
    P0(("0<br/>Clublibrary<br/>System"))
    EM["E-mail Service"]
    MS["Media Storage Service"]

    V -->|"Sign-up, verification, login, reset data"| P0
    P0 -->|"Auth status, JWT session, errors"| V

    U -->|"Profile, club/join requests, role/event/post/RSVP/like/comment actions, search queries"| P0
    P0 -->|"Profiles, club pages, events/teasers, calendar, feeds, Discover results, upload signatures"| U

    A -->|"Approval/rejection decisions, Captain changes"| P0
    P0 -->|"Pending club requests, proofs, approved club rosters"| A

    P0 -->|"Verification & reset e-mail payloads"| EM
    EM -->|"Delivery status"| P0

    P0 -->|"Signed upload params, delete requests"| MS
    MS -->|"Media URLs, public IDs, delete confirmation"| P0
```

**Level 0 explanation:** Clublibrary (`0`) exchanges data with three human entities (Visitor; Student/Member/Manager/Captain; Platform Administrator) and two external systems: the e-mail service for verification/reset mail and media storage for uploads and deletions.

#### 5.3.2 Level 1

```mermaid
flowchart TB
    V["Visitor"]
    U["Student / Member / Manager / Captain"]
    A["Platform Administrator"]
    EM["E-mail Service"]
    MS["Media Storage Service"]

    P1(("1.0<br/>Account, Auth<br/>& Profile"))
    P2(("2.0<br/>Club, Membership<br/>& Role Mgmt"))
    P3(("3.0<br/>Event, RSVP<br/>& Calendar"))
    P4(("4.0<br/>Posts, Engagement<br/>& Discovery"))
    P5(("5.0<br/>Platform<br/>Administration"))

    D1[("D1 Users & Sessions")]
    D2[("D2 Clubs & Memberships")]
    D3[("D3 Events & RSVPs")]
    D4[("D4 Posts & Interactions")]

    V <-->|"Sign-up, login, reset / JWT, status"| P1
    U <-->|"Profile edits, logout / profiles"| P1
    P1 <-->|"Verify/reset mail / status"| EM
    P1 <-->|"Photo sign/delete / URL"| MS
    P1 <-->|"User & token records"| D1

    U <-->|"Club/join requests, follows, role & profile edits / club pages"| P2
    P2 <-->|"Proof/logo sign/delete / URL"| MS
    D1 -->|"Session & user verification"| P2
    P2 <-->|"Club, role, request, follow records"| D2
    P2 -->|"Prune member-only RSVPs on leave/remove"| D3

    U <-->|"Event CRUD, RSVPs, calendar query / events, teasers, calendar"| P3
    D2 -->|"Membership, role & follow records"| P3
    P3 <-->|"Event & RSVP records"| D3

    U <-->|"Post CRUD, likes, comments, search / feeds, Discover"| P4
    P4 <-->|"Post media sign/delete / URL"| MS
    D2 -->|"Approved clubs, memberships & follows"| P4
    D3 -->|"Upcoming public events"| P4
    P4 <-->|"Post, media, like, comment records"| D4

    A <-->|"Approve/reject, change Captain / pending queue, rosters"| P5
    P5 <-->|"Proof request / proof URL"| MS
    D1 -->|"Admin session & role status"| P5
    P5 <-->|"Club status & Captain role records"| D2
```

**Level 1 explanation:** Process 0 splits into five processes over four data stores (`D1`–`D4`). **1.0** handles accounts, sessions, and profiles (`D1`, e-mail, media). **2.0** handles club requests, club pages, joins, follows, and roles in `D2`, and prunes member-only RSVPs in `D3` when a membership ends. **3.0** handles events, RSVPs, teasers, and calendars using `D3` and membership data from `D2`. **4.0** handles posts, likes, comments, feeds, and Discover using `D4`, `D2`, `D3`, and media storage. **5.0** handles web-only club approval and Captain changes, checking admin status in `D1` and updating `D2` atomically. All external flows balance with Level 0.

#### 5.3.3 Level 2

##### Level 2: Process 2.0 (Club, Membership & Role Management)

```mermaid
flowchart LR
    U["Student / Member / Manager / Captain"]
    MS["Media Storage Service"]
    D1[("D1 Users & Sessions")]
    D2[("D2 Clubs & Memberships")]
    D3[("D3 Events & RSVPs")]

    P21(("2.1<br/>Submit Club<br/>Request"))
    P22(("2.2<br/>View & Edit<br/>Club Profile"))
    P23(("2.3<br/>Manage Joins,<br/>Leaves & Follows"))
    P24(("2.4<br/>Manage Club<br/>Roles"))

    U -->|"Club form + proof"| P21
    P21 <-->|"Sign/store proof"| MS
    P21 <-->|"Approved names / Pending club record"| D2
    P21 -->|"Request status"| U

    U <-->|"Profile query / edits & club page"| P22
    P22 <-->|"Sign/delete logo"| MS
    P22 <-->|"Role & club profile records"| D2

    U <-->|"Join, approve/reject, leave, remove, follow"| P23
    P23 <-->|"Requests, memberships & follows"| D2
    P23 -->|"Delete upcoming member-only RSVPs"| D3

    U <-->|"Promote, demote, handover"| P24
    D1 -->|"Session & user verification"| P24
    P24 <-->|"Captain check & atomic role updates"| D2
```

**Process 2.0 decomposition:** **2.1** validates club requests, uploads proofs, and stores Pending records; **2.2** serves club pages and leader edits with old-logo deletion; **2.3** handles join requests, leaves, removals, and follows, and deletes member-only RSVPs in `D3`; **2.4** runs Captain-only promotions, demotions, and atomic handover. Boundary flows match Level 1.

##### Level 2: Process 3.0 (Event, RSVP & Calendar Management)

```mermaid
flowchart LR
    U["Student / Member / Manager / Captain"]
    D2[("D2 Clubs & Memberships")]
    D3[("D3 Events & RSVPs")]

    P31(("3.1<br/>Create, Edit &<br/>Delete Events"))
    P32(("3.2<br/>Filter Event<br/>Visibility & Teasers"))
    P33(("3.3<br/>Process<br/>RSVPs"))
    P34(("3.4<br/>Build Personal<br/>Calendar"))

    U -->|"Event payload / edit / delete"| P31
    D2 -->|"Manager/Captain role status"| P31
    P31 <-->|"Event writes & non-member RSVP pruning"| D3
    P31 -->|"Confirmation / validation errors"| U

    U -->|"View club/event request"| P32
    D2 -->|"User membership status"| P32
    D3 -->|"Event & RSVP records"| P32
    P32 -->|"Full event + RSVP lists OR teaser"| U

    U -->|"Going / Not going"| P33
    D2 -->|"User membership status"| P33
    P33 <-->|"Start time check & RSVP upsert"| D3
    P33 -->|"Updated RSVP counts"| U

    U -->|"Calendar request"| P34
    D2 -->|"Joined & followed clubs"| P34
    D3 -->|"Upcoming events & user RSVPs"| P34
    P34 -->|"Chronological highlighted calendar"| U
```

**Process 3.0 decomposition:** **3.1** creates, edits, and deletes events with validation and RSVP pruning; **3.2** returns full details to authorized users and teasers to non-members (NFR-22); **3.3** checks membership and start time before upserting one RSVP per user/event; **3.4** builds the chronological calendar from `D2` and `D3`. Boundary flows match Level 1.