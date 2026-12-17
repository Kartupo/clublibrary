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
| **Document version** | 1.1 |

---

## Change Log

| Version | Date | Author(s) | Section(s) affected | Change type | Description of change |
|---|---|---|---|---|---|
| 1.0 | 2026-11-29 | Melih Kart, Beyza Arısan, Eslem Azra Yılmaz, Yusuf Erdem Cıdık | Cover Page, Sections 1–5 | Added | Initial release: refines requirements and use cases from Requirements Specification v1.0 and Project Plan v1.1; adds personas, UI model, data model, and DFDs (Levels 0–2). |
| 1.1 | 2026-12-17 | Melih Kart | Sections 2.2, 2.3, 3.1, 3.2 | Changed | Development process rules moved from the non-functional requirements (NFR-18, NFR-19, NFR-25–NFR-27) to the new Section 2.3 (DP-01–DP-05); design choices and product names taken out of the non-functional requirements. |
| 1.1 | 2026-12-17 | Melih Kart | Sections 3.3, 3.4 | Changed | Use case diagrams redrawn in UML notation with PlantUML; UC-20 Check login and role removed (the check is now a pre-condition and part of NFR-03); UC-09, UC-10, UC-11, and UC-17 split by actor and goal (new: UC-21–UC-24), as in the Requirements Specification v1.1. |
| 1.1 | 2026-12-17 | Melih Kart | Section 3.4 | Changed | Every use case rewritten as a table with numbered main-flow steps and with alternative and exception flows that name their branch step and where they continue. |
| 1.1 | 2026-12-17 | Melih Kart | Section 4 | Added | Mock-ups of all screens, for the web and the mobile application; new screens UI-09 Profile and UI-10 Club Request; descriptions matched to the mock-ups. |
| 1.1 | 2026-12-17 | Melih Kart | Sections 2.1, 3.1–3.4, 5.1, 5.3 | Added | FR-80 (who can see a user's clubs) from the Requirements Specification v1.1, extended to club member lists (also FR-41, UC-04, UC-09), with its attribute in the data model and its data flow in the Level 1 diagram. |

---

## 1. Introduction

Clublibrary is a web and mobile social platform for student clubs and project teams at Istanbul Technical University (ITU). Students use it to discover, follow, and join clubs and teams and track campus events; Captains and Managers organize members, publish events, and share multimedia posts; Platform Administrators review new club requests and manage Captain transitions. The platform replaces the scattered mix of social media pages, messaging groups, and posters currently used on campus.

This report consolidates the Project Plan (v1.1) and Requirements Specification (v1.1) and keeps their IDs for tasks (`T-##`), deliverables (`D-##`), WBS items (`WBS-#.#`), requirements (`FR-##`, `NFR-##`), process rules (`DP-##`), actors (`UT-##`), personas (`P-##`), scenarios (`SC-##`), user stories (`US-##`), use cases (`UC-##`), and screens (`UI-##`). Section 2 lists the requirements and the development process rules; Section 3 covers users, scenarios, stories, and use cases; Section 4 the UI model; Section 5 the data model, data exchange, and DFDs.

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
| FR-32 | T-07, T-08 | D-01, D-02 | Club approval, rejection, and admin Captain change **shall** be restricted to Platform Administrators. | Must | Non-admin calls return 403. |
| FR-33 | T-07 | D-01, D-05 | Sign-up **shall not** create Platform Administrator accounts; they are team-provisioned. | Must | No sign-up payload yields admin role. |
| FR-34 | T-07 | D-06, D-07 | Platform Administrator screens **shall** exist only in the web application. | Must | Mobile has no admin views; web restricts to admins. |
| FR-35 | T-08 | D-01, D-06, D-07 | All functions except sign-up, verification, login, and reset **shall** require a verified login. | Must | Unauthenticated calls return 401 or redirect. |
| FR-36 | T-08 | D-02, D-05 | Each user **shall** hold ≤1 role per club (Member/Manager/Captain; none = Student), with exactly 1 Captain per approved club. | Must | DB/API reject duplicate roles or multiple Captains. |
| FR-37 | T-08 | D-02, D-05, D-06, D-07 | Captain **shall** promote Members to Manager and demote Managers to Member. | Must | Roster and permissions update accordingly. |
| FR-38 | T-08 | D-02, D-05, D-06, D-07 | Captain **shall** hand over Captaincy to another club member, becoming Member atomically. | Must | New Captain active; prior Captain is Member. |
| FR-39 | T-08 | D-01, D-02, D-03, D-04 | Backend **shall** enforce the user's **current** role per request per permission table, effective immediately without re-login. | Must | Lower roles get 403; demoted Manager blocked immediately. |
| FR-40 | T-08 | D-06, D-07 | Web/mobile UIs **should** show only actions permitted by the user's current club role. | Should | Visible controls match permission table. |
| FR-41 | T-09, T-10, T-12 | D-02, D-03, D-05, D-06, D-07 | Approved club profiles **shall** show name, type, category, description, logo, contact info, member count/list with roles (as far as each member allows, FR-80), and upcoming events (full public; member-only full for members, teaser for others per FR-55). | Must | Page renders correctly for members and non-members. |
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
| FR-66 | T-15 | D-04, D-05, D-06, D-07 | Captain/Managers **shall** edit/delete club posts, deleting likes, comments, and removed/post media from storage. | Must | Deleted posts/files vanish from feeds and media storage. |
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
| FR-80 | T-05, T-09 | D-01, D-02, D-05, D-06, D-07 | A profile **shall** show the user's approved clubs, and each user **shall** choose what others see: clubs with roles (default), clubs without roles, or no clubs. Club member lists **shall** follow the same choice for Students and Members: a member who hides their clubs is left out and only counted, and a member who hides their roles is listed without one. The Captain is always listed with the role; the club's Captain and Managers and Platform Administrators see every member with the role. The owner and Platform Administrators always see every club and role on the profile. The server **shall** apply the choice. | Must | For each setting, API tests on the profile and the member list return only what it allows; the member count stays the same; an invalid setting is refused (400). |

**Permission table (FR-39):** Students access all non-club features; Platform Administrators only view clubs and use web admin screens.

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
| NFR-02 | Security | Passwords **shall** be stored only as salted one-way hashes and never returned in responses. | FR-01, FR-18 | Inspection of stored records; tests confirm no password fields in responses. |
| NFR-03 | Security | The server **shall** check the login session and the user's current role on every request that needs a login: invalid, expired, or ended sessions are refused (401), and roles without the right are refused (403). Sessions expire after **7 days**. | FR-13, FR-15, FR-32, FR-35, FR-39 | Protected-route 401/403 API suite. |
| NFR-04 | Security | All client-server and database traffic **shall** be encrypted (HTTPS/TLS). | Whole system | HTTPS enforced; database refuses unencrypted connections. |
| NFR-05 | Security | Secrets **shall not** be committed to Git or exposed in responses. | Whole system; T-01 | Git history and response audit. |
| NFR-06 | Security | Everything users type **shall** be treated only as data and never executed as database commands or script code. | All inputs | SQL and script input is stored and shown as plain text. |
| NFR-07 | Performance | Typical API calls **shall** respond within **1 s** on seeded data after warm-up. | FR-13, FR-60, FR-72, FR-75–FR-77 | Postman/DevTools timing on deployed stack. |
| NFR-08 | Performance | Web FCP **shall** be ≤**3 s** on Lighthouse Slow 4G mobile. | D-06 | Median of 3 incognito runs ≤3 s. |
| NFR-09 | Usability | Web and mobile **shall** share main flows and Style Guide (WBS-2.1); admin web-only. | D-06, D-07; T-02 | Walkthrough against wireframes (WBS-2.2). |
| NFR-10 | Usability | Web **shall** avoid horizontal scroll from **360 px** to desktop. | D-06 | Device-mode and phone checks. |
| NFR-11 | Usability | New students **shall** sign up, request a club, and RSVP unassisted. | UT-01, UT-02 | Walkthroughs with ≥3 external students (WBS-19.3). |
| NFR-12 | Usability | Invalid inputs **shall** show inline error and fix messages. | All forms | Negative form tests. |
| NFR-13 | Usability | Contrast **shall** meet **WCAG AA** (4.5:1); mobile targets ≥**48 px** tall. | D-06, D-07 | Contrast checker and mobile inspection. |
| NFR-14 | Usability | UI text **should** be in English. | D-06, D-07 | Full UI text review. |
| NFR-15 | Reliability | Invalid, duplicate, or missing-item requests **shall** return an error code and a readable message without crashing. | Whole system | Negative API/UI test suite. |
| NFR-16 | Reliability | The first request after the database has been idle **shall** succeed without a manual restart. | D-01, D-05, D-09 | A health check and a normal request succeed after overnight idle. |
| NFR-17 | Reliability | Data **shall** stay consistent, also when the same action is sent twice at the same time: no duplicate memberships, requests, follows, RSVPs, or likes, and exactly one Captain per approved club. | FR-28, FR-30, FR-36, FR-38, FR-44, FR-49, FR-57, FR-68 | Duplicate and parallel-request tests. |
| NFR-20 | Compatibility | Web **shall** work on current Chrome, Firefox, Safari, Edge. | D-06 | Cross-browser test run (WBS-19.3). |
| NFR-21 | Compatibility | The mobile application **shall** run on Android and iOS. | D-07 | Test run on physical Android and iOS devices (WBS-19.3). |
| NFR-22 | Privacy | Non-members **shall** never see more than teasers or any RSVPs of member-only events. | FR-54, FR-55, FR-58–FR-60, FR-78 | Non-member API audit. |
| NFR-23 | Privacy | Stored personal data **shall** be limited to e-mail, name, department, year, interests, photo. | Whole system; FR-20 | Schema audit in Design Report. |
| NFR-24 | Cost | The system **shall** stay within free service plans: database of 5 GiB and 50 million request units per month, server requests of at most 4.5 MB, 25 media storage credits per month (1 credit = 1 GB), and about 500 e-mails per day. | Whole system; T-20 | Weekly usage check; 20 MB direct upload test. |

**Notes:** Technology choices are design decisions and are described in the Software Design Report. The requirements above stay valid when a service provider is replaced.

### 2.3 Development Process Rules

These rules describe how the team works, not how the running system behaves, so they are kept apart from the non-functional requirements. In version 1.0 they were NFR-18, NFR-19, and NFR-25–NFR-27; those numbers are not used again.

| ID | Area | Rule | Scope | Verification |
|---|---|---|---|---|
| DP-01 | Maintainability | Merges to `main` **shall** require peer-reviewed pull requests. | All tasks | GitHub pull-request audit. |
| DP-02 | Maintainability | Database schema changes **shall** be made only through migrations that also build the full schema on an empty database. | D-05; T-01 | Migration test on an empty database. |
| DP-03 | Verifiability | Automated tests **shall** run with one command; every functional requirement **shall** have at least one test case. | T-19; D-08 | One-command test run; traceability matrix in the Software Test Report. |
| DP-04 | Deployability | The API and the web application **shall** be live on HTTPS; the demo runs from `v1.0.0` on `main`. | T-20; D-09 | Public URLs live; `v1.0.0` tagged by 25.12.2026. |
| DP-05 | Documentation | New developers **shall** be able to run the system locally from `README.md`; all endpoints **shall** be documented. | T-21; D-10 | README test on a clean machine; API documentation check. |

---

## 3. Use Cases

### 3.1 User Types

| ID | Actor | Description & responsibilities | Typical actions | Related FRs |
|---|---|---|---|---|
| UT-01 | Visitor | Unauthenticated user. | Sign up, verify e-mail, log in, reset password. | FR-01–FR-19 |
| UT-02 | Student | Verified non-admin user (non-member in clubs without a role). | Edit profile, request/discover/follow/join clubs, public RSVPs, like/comment, feeds/calendar. | FR-20–FR-26, FR-41, FR-43, FR-44, FR-48–FR-50, FR-54–FR-57, FR-59–FR-62, FR-67–FR-69, FR-71–FR-80 |
| UT-03 | Member | Student with Member role in a club. | Student actions + full member-only events/RSVPs, leave club. | FR-46, FR-54, FR-57–FR-60 |
| UT-04 | Manager | Member promoted by Captain. | Member actions + edit club, manage events/posts, moderate comments, approve joins, remove Members. | FR-42, FR-45, FR-47, FR-51–FR-53, FR-63–FR-66, FR-70 |
| UT-05 | Captain | Sole leader of an approved club. | Manager actions + promote/demote/remove Managers, hand over Captaincy. | FR-37, FR-38, FR-46, FR-47 |
| UT-06 | Platform Administrator | Team-provisioned web-only moderator. | Review club requests/proofs, approve/reject, change Captain; read-only club viewing. | FR-27–FR-34, FR-41, FR-54, FR-55, FR-67, FR-80 |
| UT-07 | E-mail service | External e-mail delivery service. | Send verification and reset e-mails. | FR-07, FR-10, FR-11, FR-16 |
| UT-08 | Media storage | External file storage service. | Store direct uploads, serve URLs, delete removed files. | FR-21, FR-23, FR-42, FR-63–FR-66 |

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

**SC-04: Role Management, Events, Posts & Membership Lifecycle** (`P-05 Mert Aydın`, `P-06 Deniz Şahin` · FR-22, FR-37–FR-40, FR-46, FR-47, FR-51–FR-53, FR-63–FR-66, FR-80)  
Mert promotes Deniz to Manager and later demotes her (FR-37); the UI shows only allowed actions and the backend checks the current role on every request (FR-39, FR-40). Deniz creates an event, where invalid or past dates fail (FR-51, FR-52), and switches it to member-only, which drops non-member RSVPs (FR-53). She publishes a multimedia post with upload progress, edits it, and deletes it together with its files in media storage (FR-63–FR-66). Members view each other's profiles read-only (FR-22), and each member chooses whether others see their clubs there (FR-80). Leaving or being removed deletes upcoming member-only RSVPs (FR-46, FR-47); Mert can leave only after handing Captaincy to Deniz (FR-38).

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
| US-06 | SC-01, SC-04 | WBS-5.1, WBS-5.2 | As a Student, I want to edit my profile and view others' profiles. | FR-20–FR-22, FR-80 |
| US-07 | SC-03 | WBS-6.1, WBS-6.2 | As a Student, I want to request a club with proof and track its status. | FR-23–FR-26 |
| US-08 | SC-03 | WBS-7.1, WBS-7.2 | As a Platform Administrator, I want to review proofs on web and approve/reject clubs. | FR-27–FR-29, FR-33, FR-34 |
| US-09 | SC-03 | WBS-7.1, WBS-7.2 | As a Platform Administrator, I want to reassign Captains to existing members. | FR-30–FR-32 |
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
| — | — | WBS-1.x, 2.x, 19.x–21.x | *Supporting tasks:* Setup, UI design, testing/seeding, deployment, and docs have no direct end-user story (verified via NFR-05, NFR-09, NFR-11, NFR-13, NFR-20, NFR-21, and DP-02–DP-05). | — |

### 3.3 Use Case Diagrams

The diagrams use UML use case notation and are drawn with PlantUML; their sources are the `.puml` files in `docs/diagrams/`. Actors are stick figures outside the system boundary, and use cases are ovals inside it. A solid line connects an actor to a use case it takes part in; external systems (UT-07, UT-08) are secondary actors, marked `«External System»`, and appear on the right. An arrow with a hollow head shows generalization: the actor at its tail can also do what the actor at its head can do (the two exceptions are in the notes of Section 3.3.1). Dashed arrows show `«extend»` relationships (the extending use case adds optional behaviour to the base one). Being logged in and having the right role are not drawn: they are pre-conditions of the use cases (Section 3.4). The use case IDs and names are the same as in Section 3.4.

#### 3.3.1 Whole-System Use Case Diagram

![Use case diagram of the whole system](diagrams/use-cases-1-whole-system.svg)

**Whole-system diagram notes:**

- **Actors.** UT-01 Visitor uses only the account functions. UT-02 Student is any logged-in user who is not a Platform Administrator. The club roles build on each other: a Member *is a* Student, a Manager *is a* Member, and a Captain *is a* Manager (generalization arrows), so each role can also do what the roles below it can do (permission table in Section 2.1). There are two exceptions: only a non-member can send a membership request (UC-10), and the Captain can leave the club only after handing over the Captain role (UC-11). UT-06 Platform Administrator is a separate actor and uses only the web application (FR-34).
- **Use cases.** The 23 use cases cover all functional tasks of the Project Plan, T-03 to T-18 (coverage matrix in Section 3.4.1). The number UC-20 is not used: the login and role check of version 1.0 is now a pre-condition of the use cases (Section 3.4) and a security requirement (NFR-03).
- **External systems.** UT-07 E-mail service delivers verification and password-reset e-mails; UT-08 Media storage service stores photos, logos, proof files, and post media. Neither starts a use case.

#### 3.3.2 Functionality-Specific Use Case Diagram: Accounts (sign-up, login, password reset)

![Use case diagram: accounts](diagrams/use-cases-2-accounts.svg)

**Functionality covered:** T-03, T-04 / FR-01–FR-19, FR-35 / UC-01, UC-02, UC-03  
**Diagram notes:** A Visitor signs up, verifies the address, and logs in; a logged-in Student or Platform Administrator logs out. *Resend verification e-mail* extends UC-01 when the first e-mail did not arrive or its link expired (UC-01 A2, E3), and extends UC-02 when an unverified account tries to log in (UC-02 E2). Logging out needs a valid login session.

#### 3.3.3 Functionality-Specific Use Case Diagram: Profiles, club requests, and administration

![Use case diagram: profiles, club requests, and administration](diagrams/use-cases-3-profiles-administration.svg)

**Functionality covered:** T-05, T-06, T-07 / FR-20–FR-34, FR-80 / UC-04, UC-05, UC-06, UC-07  
**Diagram notes:** Students edit their own profile and request new clubs with a proof file; the Platform Administrator reviews the requests (opening the proof from media storage) and changes Captains, only in the web application (FR-34). Only a Platform Administrator can use UC-06 and UC-07 (FR-32).

#### 3.3.4 Functionality-Specific Use Case Diagram: Club page, membership, roles, and following

![Use case diagram: club page, membership, roles, and following](diagrams/use-cases-4-clubs-membership.svg)

**Functionality covered:** T-08, T-09, T-10, T-11 / FR-35–FR-50, FR-55 / UC-08–UC-12, UC-21–UC-23  
**Diagram notes:** Every logged-in user views club pages (UC-09); Managers and the Captain edit their club's page, whose logo is stored in media storage (UC-21). Students send membership requests (UC-10), and Managers or the Captain decide on them (UC-22). Members leave a club themselves (UC-11); Managers or the Captain remove members (UC-23). Only the Captain manages roles and hands over the Captain role (UC-08). The user's current role in the club decides which of these actions are allowed (FR-39).

#### 3.3.5 Functionality-Specific Use Case Diagram: Events, RSVP, and calendar

![Use case diagram: events, RSVP, and calendar](diagrams/use-cases-5-events-calendar.svg)

**Functionality covered:** T-12, T-13, T-14 / FR-51–FR-62 / UC-13, UC-14, UC-15  
**Diagram notes:** Managers and the Captain create, edit, and delete events. Every Student can open public events and RSVP to them; only Members (and therefore Managers and the Captain) can open and RSVP to member-only events (FR-58). The calendar lists the upcoming events the user may see, and selecting one opens it in UC-14.

#### 3.3.6 Functionality-Specific Use Case Diagram: Posts, likes and comments, and feeds

![Use case diagram: posts, likes and comments, and feeds](diagrams/use-cases-6-posts-feeds.svg)

**Functionality covered:** T-15, T-16, T-17 / FR-63–FR-74 / UC-16, UC-17, UC-18, UC-24  
**Diagram notes:** Managers and the Captain publish posts, whose photos and videos go directly to media storage. Every Student likes, comments, and reads feeds. Managers and the Captain can also delete any comment on their club's posts (UC-24, FR-70).

#### 3.3.7 Functionality-Specific Use Case Diagram: Discover and search

![Use case diagram: Discover and search](diagrams/use-cases-7-discover.svg)

**Functionality covered:** T-18 / FR-75–FR-79 / UC-19  
**Diagram notes:** A Student browses the three Discover lists, searches, and filters. Selecting a club or an event in the results opens its page (UC-09 or UC-14). Pending and rejected clubs, member-only events, and past events never appear (FR-78).

### 3.4 Use Cases

Each use case below describes one user goal with its main success flow, alternative flows, and exception flows. Every alternative and exception flow names the step where it leaves the main flow and says where it continues or that the use case ends. Use case IDs and names are the same as in the diagrams of Section 3.3, and the requirement IDs refer to Section 2.

**Login and role check.** Every use case except UC-01, UC-03, and the log-in part of UC-02 needs a logged-in user, and some also need a certain role in the club; this is stated as a pre-condition. When the pre-condition is not met, the system refuses the request and changes nothing: without a valid login session as *not logged in* (401), after which the application shows the login screen, and without the right role as *not allowed* (403) (FR-35, FR-39, NFR-03).

#### 3.4.1 Use Case Coverage Matrix

Every functional task of the Project Plan (T-03 to T-18) and every functional requirement (FR-01 to FR-80) is covered by at least one use case. T-01 (project setup), T-02 (UI/UX design), T-19 (testing), T-20 (deployment), and T-21 (documentation) are supporting tasks without user goals of their own (see the user story table in Section 3.2), so they have no use case.

| Project Plan task ID | Functional requirement ID(s) | Use case ID(s) | Scenario ID(s) |
|---|---|---|---|
| T-03 | FR-01–FR-12 | UC-01, UC-02, UC-03 | SC-01 |
| T-04 | FR-03, FR-05, FR-11–FR-19 | UC-01, UC-02, UC-03 | SC-01, SC-02 |
| T-05 | FR-20–FR-22, FR-80 | UC-04 | SC-01, SC-04 |
| T-06 | FR-23–FR-26 | UC-05 | SC-03 |
| T-07 | FR-27–FR-34 | UC-06, UC-07 | SC-03 |
| T-08 | FR-32, FR-35–FR-40 | UC-02, UC-06, UC-07, UC-08 | SC-01, SC-03, SC-04 |
| T-09 | FR-41, FR-42, FR-55, FR-80 | UC-09, UC-14, UC-21 | SC-03, SC-04, SC-05 |
| T-10 | FR-41, FR-43–FR-48 | UC-09, UC-10, UC-11, UC-12, UC-22, UC-23 | SC-02, SC-03, SC-04 |
| T-11 | FR-48–FR-50 | UC-10, UC-12 | SC-02 |
| T-12 | FR-41, FR-51–FR-56 | UC-09, UC-13, UC-14 | SC-03, SC-04, SC-05 |
| T-13 | FR-57–FR-59 | UC-14 | SC-05 |
| T-14 | FR-60–FR-62 | UC-15 | SC-05 |
| T-15 | FR-63–FR-67 | UC-16, UC-18 | SC-04, SC-05 |
| T-16 | FR-68–FR-70 | UC-17, UC-24 | SC-05 |
| T-17 | FR-71–FR-74 | UC-18 | SC-01, SC-05 |
| T-18 | FR-75–FR-79 | UC-19 | SC-01, SC-02 |

#### 3.4.2 UC-01: Sign up and verify e-mail address

| Field | Description |
|---|---|
| **Use case ID** | UC-01 |
| **Use case name** | Sign up and verify e-mail address |
| **Goal / Purpose** | A new ITU student creates an account and activates it, so that they can start using the platform. |
| **Actor(s)** | UT-01 — Visitor (primary); UT-07 — E-mail service (secondary) |
| **Related Project Plan task(s)** | T-03 |
| **Related functional requirement(s)** | FR-01, FR-02, FR-03, FR-04, FR-05, FR-06, FR-07, FR-08, FR-09, FR-10, FR-11 |

**Pre-condition(s):**  
The visitor is not logged in and has access to the mailbox of an `@itu.edu.tr` address.

**Main success flow:**

1. **Actor:** Opens the sign-up screen.
2. **System:** Shows fields for full name, university e-mail address, password, and password confirmation.
3. **Actor:** Fills in the fields and submits the form.
4. **System:** Checks that the name is not empty, the address ends with `@itu.edu.tr`, the password is between 8 characters and 72 bytes long, and the confirmation matches the password; compares the address without regard to letter case and checks that it does not belong to a verified account.
5. **System:** Creates an unverified account, sends a verification e-mail with a link through the e-mail service, and shows the "check your e-mail" screen.
6. **Actor:** Opens the link from the e-mail in a web browser, on any device.
7. **System:** Activates the account and confirms the activation; the visitor can now log in (UC-02).

**Alternative flows:**

- **A1 — Address belongs to an unverified account (branches from step 4):**
  1. The address was used for an earlier sign-up that was never verified.
  2. The system replaces that account's name and password with the new ones instead of creating a second account (FR-04).
  3. The flow continues at step 5.
- **A2 — Visitor asks for a new verification e-mail (branches from step 5):**
  1. The e-mail did not arrive, or the visitor needs a new link.
  2. The visitor selects *Resend e-mail*; the system sends a new verification e-mail, unless one was sent to the same address in the last 30 seconds, in which case it asks the visitor to try again later (FR-10, FR-11).
  3. The flow continues at step 6.

**Exception / error flows (if applicable):**

- **E1 — Invalid input (occurs at step 4):** For an empty name, an address that is not `@itu.edu.tr`, a password outside the length limits, or a confirmation that does not match, the system shows a message next to the field saying what is wrong; no account is created. The confirmation check is done by the application before anything is sent (FR-06). The flow returns to step 3.
- **E2 — Address already verified (occurs at step 4):** The system rejects the sign-up with a message and creates no account (FR-03). The flow returns to step 3.
- **E3 — Invalid or expired link (occurs at step 7):** If the link is invalid or older than 24 hours, the system shows an "expired" message, keeps the account unverified, and offers to send a new link (A2) (FR-09). The flow continues at A2.

**Post-condition(s):**  
After step 7, exactly one verified account exists for the address (whatever its letter case) and can log in. If the flow ends at E1 or E2, no new account exists; if it ends at E3, the account stays unverified.

---

#### 3.4.3 UC-02: Log in and log out

| Field | Description |
|---|---|
| **Use case ID** | UC-02 |
| **Use case name** | Log in and log out |
| **Goal / Purpose** | A user with a verified account starts a login session to use the platform and ends it when they are done. |
| **Actor(s)** | UT-01 — Visitor (log in); UT-02 — Student and UT-06 — Platform Administrator (log out) |
| **Related Project Plan task(s)** | T-04 |
| **Related functional requirement(s)** | FR-03, FR-12, FR-13, FR-14, FR-15, FR-35 |

**Pre-condition(s):**  
An account exists for the user's e-mail address.

**Main success flow:**

1. **Actor:** Opens the login screen.
2. **System:** Shows fields for the university e-mail address and the password.
3. **Actor:** Enters the e-mail address and the password and submits.
4. **System:** Finds the account by the address, without regard to letter case, checks the password, and checks that the account is verified.
5. **System:** Starts a login session that lasts 7 days and opens the start screen.
6. **Actor:** Later, selects *Log out*.
7. **System:** Ends the login session on the device and on the server and shows the login screen.

**Alternative flows:**

- **A1 — User opens the application again within 7 days (branches from step 1):**
  1. The device still holds a login session that has not expired or been ended.
  2. The system opens the start screen without asking for the password (FR-13). The flow continues at step 6.
- **A2 — Login session expires (branches from step 6):**
  1. Seven days have passed since login.
  2. The system refuses the next request as *not logged in* (401) and shows the login screen; the flow continues at step 3 (FR-35, NFR-03).

**Exception / error flows (if applicable):**

- **E1 — Wrong e-mail address or password (occurs at step 4):** The system shows one message that does not say which of the two was wrong, and the user can try again (FR-14). The flow returns to step 3.
- **E2 — Account not verified (occurs at step 4):** The system refuses the login (403), tells the user to verify the e-mail address first, and offers to resend the verification e-mail (UC-01 A2) (FR-12). The flow continues at UC-01 A2.
- **E3 — Request with an ended session (after step 7):** Any request sent later with the old session token is refused as *not logged in* (401) (FR-15). The flow returns to step 2.

**Post-condition(s):**  
After step 5, the user has a valid login session for 7 days. After step 7, the session is no longer valid on the device or on the server, and no platform content can be seen without logging in again.

---

#### 3.4.4 UC-03: Reset a forgotten password

| Field | Description |
|---|---|
| **Use case ID** | UC-03 |
| **Use case name** | Reset a forgotten password |
| **Goal / Purpose** | A user who forgot the password sets a new one through a link sent by e-mail and gets access to the account again. |
| **Actor(s)** | UT-01 — Visitor (primary); UT-07 — E-mail service (secondary) |
| **Related Project Plan task(s)** | T-04 |
| **Related functional requirement(s)** | FR-05, FR-11, FR-16, FR-17, FR-18, FR-19 |

**Pre-condition(s):**  
The user is not logged in and knows the e-mail address of their account.

**Main success flow:**

1. **Actor:** Selects *Forgot password?* on the login screen.
2. **System:** Asks for the university e-mail address.
3. **Actor:** Enters the address and submits.
4. **System:** Sends a password-reset e-mail with a reset link that contains a reset code, and shows a confirmation.
5. **Actor:** Opens the link in a web browser, or pastes the reset code into the reset screen of the mobile application.
6. **System:** Checks the link or code and asks for the new password twice.
7. **Actor:** Enters the new password twice and submits.
8. **System:** Checks the length rules of FR-05 and that both entries match, saves the new password, and shows a confirmation with the login screen.

**Alternative flows:**

- **A1 — Address without an account (branches from step 4):**
  1. No account exists for the address.
  2. The system shows the same confirmation as in step 4 but sends no e-mail (FR-17). The use case ends.
- **A2 — Repeated request (branches from step 4):**
  1. The user asks again for the same address within 30 seconds.
  2. The system sends no second e-mail and asks the user to try again later (FR-11); the first e-mail stays valid. The flow continues at step 5.

**Exception / error flows (if applicable):**

- **E1 — Invalid or expired link or code (occurs at step 6):** If the link or code is invalid, older than 30 minutes, or was issued before the password was last changed (for example, a link that was already used), the system rejects it and offers to request a new one (FR-19). The flow returns to step 1.
- **E2 — New password not accepted (occurs at step 8):** If the password breaks a length rule or the two entries differ, the system says which rule was not met. The flow returns to step 7.

**Post-condition(s):**  
After step 8, only the new password works for login (FR-18), and earlier reset links and codes for the account no longer work.

---

#### 3.4.5 UC-04: View and edit a user profile

| Field | Description |
|---|---|
| **Use case ID** | UC-04 |
| **Use case name** | View and edit a user profile |
| **Goal / Purpose** | A user keeps their own profile up to date and looks at other users' profiles, so that club members know who they are dealing with. |
| **Actor(s)** | UT-02 — Student (primary); UT-08 — Media storage service (secondary) |
| **Related Project Plan task(s)** | T-05 |
| **Related functional requirement(s)** | FR-20, FR-21, FR-22, FR-80 |

**Pre-condition(s):**  
The user is logged in.

**Main success flow:**

1. **Actor:** Opens their own profile.
2. **System:** Shows the name, photo (or initials when there is no photo), department, year of study, interests, and the approved clubs the user belongs to with their role in each, followed by who else can see them (FR-80).
3. **Actor:** Selects *Edit*, changes some of the fields, and chooses a new photo.
4. **System:** Checks that the photo is a JPEG, PNG, or WebP file of at most 10 MB, and the application uploads it directly to media storage.
5. **Actor:** Saves the changes.
6. **System:** Checks that the name is not empty, saves the values, deletes the old photo from media storage, and shows the saved profile.

**Alternative flows:**

- **A1 — View another user's profile (branches from step 1):**
  1. The user selects another user's name, for example in a member list or under a comment.
  2. The system shows that user's profile in read-only form, without edit controls (FR-22). Its clubs appear with roles, without roles, or as "This user keeps their clubs private.", as that user chose; a Platform Administrator always sees every club and role (FR-80). The use case ends.
- **A2 — Remove the photo (branches from step 3):**
  1. The user removes the photo instead of choosing a new one.
  2. On saving, the system deletes the photo from media storage and shows the initials instead (FR-21). The use case ends.
- **A3 — Choose who can see my clubs (branches from step 3):**
  1. Under *Who can see my clubs*, the user turns off *Show my clubs on my profile*, or keeps it on and turns off *Show my role in each club* (that switch is unavailable while the clubs are hidden).
  2. On saving, the system stores the choice; from then on, other users see no clubs, or the clubs without roles, on this profile. In club member lists, Students and Members no longer see a user who hides their clubs, or see the user without a role; the member count stays the same. The user's own profile still shows every club and role, the Captain of a club is always listed, and the club's Captain and Managers and Platform Administrators still see every member with the role (FR-80). The use case ends.

**Exception / error flows (if applicable):**

- **E1 — Empty name (occurs at step 6):** The system rejects the change with a message next to the name field; the saved profile does not change. The flow returns to step 3.
- **E2 — Photo not accepted (occurs at step 4):** For another file type or a file larger than 10 MB, the system shows a message and keeps the current photo. The flow returns to step 3.

**Post-condition(s):**  
The saved values appear immediately on the profile, also on the other client (web or mobile) after logging in there; a replaced or removed photo no longer exists in media storage.

---

#### 3.4.6 UC-05: Request a new club or project team

| Field | Description |
|---|---|
| **Use case ID** | UC-05 |
| **Use case name** | Request a new club or project team |
| **Goal / Purpose** | A student asks for a new club or project team to be added to the platform and follows the decision. |
| **Actor(s)** | UT-02 — Student (primary); UT-08 — Media storage service (secondary) |
| **Related Project Plan task(s)** | T-06 |
| **Related functional requirement(s)** | FR-23, FR-24, FR-25, FR-26 |

**Pre-condition(s):**  
The student is logged in and has a proof that the club or project team is real, for example an approval document or a letter from its academic advisor.

**Main success flow:**

1. **Actor:** Selects *Request a club*.
2. **System:** Shows a form for the name, the type (club or project team), the category, the description, and the proof file.
3. **Actor:** Fills in the form, attaches the proof as one PDF, JPEG, or PNG file of at most 10 MB, and submits.
4. **System:** Checks that the name, type, and category are filled in, that the proof file has an accepted format and size, and that no **approved** club uses the same name.
5. **System:** Stores the proof in media storage and the request with the status *Pending*; the pending club and its proof are visible only to the requester and to Platform Administrators.
6. **System:** Shows the request in the requester's *My requests* list with the status *Pending*.
7. **Actor:** Later, opens *My requests*.
8. **System:** Shows each request with its status (Pending, Approved, or Rejected) and, for a rejected request, the rejection reason (FR-26).

**Alternative flows:**

- **A1 — Name of a pending or rejected request (branches from step 4):**
  1. Another pending or rejected request already uses the same name.
  2. The system accepts the request; the Platform Administrator will see the matching names marked (UC-06). The flow continues at step 5.

**Exception / error flows (if applicable):**

- **E1 — Incomplete request or proof not accepted (occurs at step 4):** For a missing name, type, or category, no proof file, or a proof in another format or larger than 10 MB, the system shows a message and stores nothing. The flow returns to step 3.
- **E2 — Name used by an approved club (occurs at step 4):** The system rejects the request with a message and stores nothing. The flow returns to step 3.

**Post-condition(s):**  
A pending request with its proof is stored; the club does not appear in Discover, search, or club pages for other users until it is approved (FR-25).

---

#### 3.4.7 UC-06: Review a club request

| Field | Description |
|---|---|
| **Use case ID** | UC-06 |
| **Use case name** | Review a club request |
| **Goal / Purpose** | A Platform Administrator checks whether a requested club or project team is real and approves or rejects it, so that only legitimate clubs appear on the platform. |
| **Actor(s)** | UT-06 — Platform Administrator (primary); UT-08 — Media storage service (secondary) |
| **Related Project Plan task(s)** | T-07 |
| **Related functional requirement(s)** | FR-27, FR-28, FR-29, FR-32, FR-33, FR-34 |

**Pre-condition(s):**  
The administrator is logged in in the web application with a Platform Administrator account created by the project team (FR-33, FR-34), and at least one request is pending.

**Main success flow:**

1. **Actor:** Opens the list of pending club requests.
2. **System:** Shows each request with its name, type, category, description, requester, request date, and proof, and marks the requests whose name is the same as that of another pending request.
3. **Actor:** Opens the proof of a request and decides that the club is real.
4. **Actor:** Selects *Approve*.
5. **System:** In one indivisible change, sets the status to *Approved*, makes the club visible on the platform, and makes the requester its Captain and first member.
6. **System:** Removes the request from the pending list; the requester sees the status *Approved* (UC-05).

**Alternative flows:**

- **A1 — Reject the request (branches from step 4):**
  1. The proof does not show that the club exists, or the request is a duplicate.
  2. The administrator selects *Reject* and enters a reason, for example "the proof does not show that the club exists".
  3. The system stores the status *Rejected* with the reason; the requester sees the reason in *My requests* (FR-29, FR-26). The use case ends.

**Exception / error flows (if applicable):**

- **E1 — Rejection without a reason (occurs at A1 step 3):** The system refuses the rejection and asks for a reason. The flow returns to A1 step 2.
- **E2 — Name already used by an approved club (occurs at step 5):** The system refuses the approval with a message; the request stays *Pending*, and the administrator can only reject it (FR-28). The flow continues at A1.
- **E3 — Approval fails part-way (occurs at step 5):** Nothing is changed: the request stays *Pending* and no membership is created (FR-28, NFR-17). The flow returns to step 4.
- **E4 — Not a Platform Administrator (occurs at step 4):** An approval or rejection request from any other account is refused as *not allowed* (403) (FR-32). The use case ends.

**Post-condition(s):**  
The request is either *Approved*, with a visible club that has exactly one Captain, or *Rejected*, with a stored reason.

---

#### 3.4.8 UC-07: Change a club's Captain

| Field | Description |
|---|---|
| **Use case ID** | UC-07 |
| **Use case name** | Change a club's Captain |
| **Goal / Purpose** | A Platform Administrator gives the Captain role of a club to another member, for example when the Captain has graduated or left, so that the club can keep working. |
| **Actor(s)** | UT-06 — Platform Administrator |
| **Related Project Plan task(s)** | T-07 |
| **Related functional requirement(s)** | FR-30, FR-31, FR-32 |

**Pre-condition(s):**  
The administrator is logged in in the web application; the club is approved and has at least one member besides the Captain.

**Main success flow:**

1. **Actor:** Opens the club in the administrator screens and selects *Change Captain*.
2. **System:** Shows the current members of the club with their roles.
3. **Actor:** Selects a member as the new Captain and confirms.
4. **System:** In one change, makes the selected member the Captain and the previous Captain a Member.
5. **System:** Shows the updated member list.

**Alternative flows:**

- **A1 — Administrator cancels (branches from step 3):**
  1. The administrator closes the dialog without confirming.
  2. The roles do not change. The use case ends.

**Exception / error flows (if applicable):**

- **E1 — Selected user is not a member (occurs at step 4):** If the selected user is not, or no longer, a member of the club, the system refuses the change and the roles stay the same (FR-31). The flow returns to step 2.
- **E2 — Not a Platform Administrator (occurs at step 4):** The same request from a Captain or Student account is refused as *not allowed* (403) (FR-32). The use case ends.

**Post-condition(s):**  
The club has exactly one Captain, the selected member, and the previous Captain is a Member.

---

#### 3.4.9 UC-08: Manage member roles

| Field | Description |
|---|---|
| **Use case ID** | UC-08 |
| **Use case name** | Manage member roles |
| **Goal / Purpose** | The Captain shares the work of running the club by making Members Managers, returning Managers to Member, and handing over the Captain role. |
| **Actor(s)** | UT-05 — Captain |
| **Related Project Plan task(s)** | T-08 |
| **Related functional requirement(s)** | FR-35, FR-36, FR-37, FR-38, FR-39, FR-40 |

**Pre-condition(s):**  
The user is logged in and is the Captain of the club.

**Main success flow:**

1. **Actor:** Opens the member list of the club.
2. **System:** Shows each member with their role and, next to each member, only the actions that the Captain's role allows (FR-40).
3. **Actor:** Selects *Make Manager* for a Member.
4. **System:** Checks the user's current role (FR-39) and changes the member's role to Manager.
5. **System:** Shows the new role in the member list; the new Manager gets the Manager rights on their next request, without logging in again.

**Alternative flows:**

- **A1 — Return a Manager to Member (branches from step 3):**
  1. The Captain selects *Make Member* for a Manager.
  2. The system changes the role; the user loses the Manager rights on their next request, for example a new event is refused (FR-37, FR-39). The flow continues at step 5.
- **A2 — Hand over the Captain role (branches from step 3):**
  1. The Captain selects *Hand over Captain role* for another member and confirms.
  2. In one change, the system makes that member the Captain and the previous Captain a Member (FR-38); the previous Captain now sees the actions of a Member. The use case ends.

**Exception / error flows (if applicable):**

- **E1 — Not the Captain (occurs at step 4):** The same request from a Manager or Member, also when it does not come from the application screens, is refused as *not allowed* (403) (FR-39). The use case ends.
- **E2 — Rule would be broken (occurs at step 4):** A change that would give a user a second role in the club or leave the club with no Captain or two Captains is refused, and the roles stay the same (FR-36). The flow returns to step 2.

**Post-condition(s):**  
Each user has at most one role in the club, the club has exactly one Captain, and every user's rights match their current role.

---

#### 3.4.10 UC-09: View a club profile page

| Field | Description |
|---|---|
| **Use case ID** | UC-09 |
| **Use case name** | View a club profile page |
| **Goal / Purpose** | A user learns about a club from its page. |
| **Actor(s)** | UT-02 — Student, UT-06 — Platform Administrator |
| **Related Project Plan task(s)** | T-09 |
| **Related functional requirement(s)** | FR-41, FR-55, FR-80 |

**Pre-condition(s):**  
The user is logged in and the club is approved.

**Main success flow:**

1. **Actor:** Opens a club, for example from Discover, *My clubs*, or a post.
2. **System:** Shows the club's name, type, category, description, logo, contact information, member count, member list with each member's role (as far as each member's choice allows, FR-80), and upcoming events.
3. **System:** Shows the upcoming public events to everyone. Member-only events are shown in full to the club's members; to everyone else they appear only as teasers with the title, type, and start date and time, a note that the event is for members, and, for students, a *Join* option (FR-55).

**Alternative flows:**

None.

**Exception / error flows (if applicable):**

- **E1 — Club not approved (occurs at step 1):** A pending or rejected club is not shown to anyone except its requester and Platform Administrators (FR-25). The use case ends.

**Post-condition(s):**  
Each user sees the page with the content their role allows; no non-member receives the location, description, end time, or RSVP lists of a member-only event (NFR-22).

---

#### 3.4.11 UC-10: Request to join a club

| Field | Description |
|---|---|
| **Use case ID** | UC-10 |
| **Use case name** | Request to join a club |
| **Goal / Purpose** | A student asks to become a member of a club. |
| **Actor(s)** | UT-02 — Student |
| **Related Project Plan task(s)** | T-10 |
| **Related functional requirement(s)** | FR-43, FR-44, FR-48 |

**Pre-condition(s):**  
The student is logged in, is not a member of the approved club, and has no pending request for it.

**Main success flow:**

1. **Actor:** Opens the club page and selects *Join*.
2. **System:** Checks that the student is not a member of the club and has no pending request for it.
3. **System:** Stores the membership request as *Pending* and shows it to the student on the club page and in the student's *My clubs* screen (FR-48), and to the Managers and the Captain in the club's request list (UC-22).

**Alternative flows:**

- **A1 — New request after a rejection (branches from step 1):**
  1. An earlier request of the student was rejected (UC-22 A1), so it is no longer pending.
  2. The student selects *Join* again; the flow continues at step 2.

**Exception / error flows (if applicable):**

- **E1 — Duplicate request (occurs at step 2):** A request from a user who is already a member or who already has a pending request for the club is refused, so there is at most one pending request (FR-44). The use case ends.
- **E2 — Platform Administrator (occurs at step 1):** Platform Administrators cannot send membership requests; the request is refused (permission table, Section 2.1). The use case ends.

**Post-condition(s):**  
The club has one pending request from the student; the student gets the rights of a Member only after the request is approved (UC-22).

---

#### 3.4.12 UC-11: Leave a club

| Field | Description |
|---|---|
| **Use case ID** | UC-11 |
| **Use case name** | Leave a club |
| **Goal / Purpose** | A member leaves a club they are no longer active in. |
| **Actor(s)** | UT-03 — Member (including UT-04 — Manager) |
| **Related Project Plan task(s)** | T-10 |
| **Related functional requirement(s)** | FR-46 |

**Pre-condition(s):**  
The user is logged in and is a member of the club.

**Main success flow:**

1. **Actor:** Selects *Leave club* on the club page.
2. **System:** Asks the user to confirm.
3. **Actor:** Confirms.
4. **System:** Removes the membership and deletes the user's answers to the club's upcoming member-only events; answers to public and past events stay.
5. **System:** Shows the club page with the *Join* option again.

**Alternative flows:**

- **A1 — User cancels (branches from step 3):**
  1. The user closes the dialog without confirming.
  2. The membership does not change. The use case ends.

**Exception / error flows (if applicable):**

- **E1 — Captain tries to leave (occurs at step 4):** The system refuses and asks the Captain to hand over the Captain role first (UC-08 A2) (FR-46). The use case ends.

**Post-condition(s):**  
The user is no longer a member and has no answers to the club's upcoming member-only events; the club still has exactly one Captain.

---

#### 3.4.13 UC-12: Follow or unfollow a club

| Field | Description |
|---|---|
| **Use case ID** | UC-12 |
| **Use case name** | Follow or unfollow a club |
| **Goal / Purpose** | A student keeps up with a club's posts and public events without becoming a member. |
| **Actor(s)** | UT-02 — Student |
| **Related Project Plan task(s)** | T-11 |
| **Related functional requirement(s)** | FR-48, FR-49, FR-50 |

**Pre-condition(s):**  
The student is logged in and the club is approved.

**Main success flow:**

1. **Actor:** Opens the club page.
2. **System:** Shows whether the student follows the club.
3. **Actor:** Selects *Follow*.
4. **System:** Stores the follow and shows *Following* on both the web and the mobile application.
5. **System:** From now on, adds the club's posts to the student's home feed and its public events to the student's calendar, and lists the club under the followed clubs in *My clubs* (FR-48, FR-50).

**Alternative flows:**

- **A1 — Unfollow (branches from step 3):**
  1. The student already follows the club and selects *Unfollow*.
  2. The system removes the follow; the club's posts and public events are no longer added because of the follow (they stay if the student is a member). The use case ends.

**Exception / error flows (if applicable):**

- **E1 — Already following (occurs at step 4):** A second follow request does not create a second follow (NFR-17). The flow continues at step 5.
- **E2 — Platform Administrator (occurs at step 3):** Platform Administrators cannot follow clubs; the request is refused (permission table, Section 2.1). The use case ends.

**Post-condition(s):**  
At most one follow exists per user and club; following gives no access to member-only events beyond their teasers (FR-50).

---

#### 3.4.14 UC-13: Manage club events

| Field | Description |
|---|---|
| **Use case ID** | UC-13 |
| **Use case name** | Manage club events |
| **Goal / Purpose** | The Captain and Managers inform members and followers about the club's events by creating, editing, and deleting them. |
| **Actor(s)** | UT-04 — Manager, UT-05 — Captain |
| **Related Project Plan task(s)** | T-12 |
| **Related functional requirement(s)** | FR-51, FR-52, FR-53, FR-56 |

**Pre-condition(s):**  
The user is logged in and is a Manager or the Captain of the club.

**Main success flow:**

1. **Actor:** Selects *New event* on the club page.
2. **System:** Shows a form for the title, type (social event, lecture/talk, meeting, workshop), start date and time, location, visibility (public or member-only), and, optionally, a description and an end time.
3. **Actor:** Fills in the form and submits.
4. **System:** Checks that the required fields are filled in, that the end time is not earlier than the start time, and that the start time has not passed.
5. **System:** Stores the event and shows it on the club page and in the calendars of the users who can see it, in the time zone of each user's device (FR-56).

**Alternative flows:**

- **A1 — Edit an event (branches from step 1):**
  1. The user opens an event of the club and selects *Edit*; the system checks the changes as in step 4.
  2. The system saves the changes. If the visibility is changed from public to member-only, it deletes the answers of users who are not members of the club (FR-53). The use case ends.
- **A2 — Delete an event (branches from step 1):**
  1. The user opens an event of the club, selects *Delete*, and confirms.
  2. The system deletes the event and its RSVPs; the event disappears from all lists and calendars (FR-53). The use case ends.

**Exception / error flows (if applicable):**

- **E1 — Invalid event (occurs at step 4 or A1):** For a missing required field, an end time before the start time, or a start time in the past, the system shows a message and saves nothing (FR-52). The flow returns to step 3, or to A1 step 1 for an edit.
- **E2 — Not allowed (occurs at step 4):** The same request from a Member or Student is refused as *not allowed* (403) (FR-39). The use case ends.

**Post-condition(s):**  
The club's events are stored as created or edited, and only users allowed to see an event can find it (NFR-22).

---

#### 3.4.15 UC-14: View an event and RSVP

| Field | Description |
|---|---|
| **Use case ID** | UC-14 |
| **Use case name** | View an event and RSVP |
| **Goal / Purpose** | A student sees the details of an event, tells the club whether they are going, and sees who else is going. |
| **Actor(s)** | UT-02 — Student (including UT-03 — Member for member-only events) |
| **Related Project Plan task(s)** | T-12, T-13 |
| **Related functional requirement(s)** | FR-54, FR-55, FR-56, FR-57, FR-58, FR-59 |

**Pre-condition(s):**  
The student is logged in and may see the event: it is public, or it is member-only and the student is a member of its club.

**Main success flow:**

1. **Actor:** Opens an event, for example from the club page, the calendar, or Discover.
2. **System:** Shows the event page with its club, title, type, start and end time (in the device's time zone), location, visibility, description, the number of going and not-going answers, and the lists of who is going and who is not going.
3. **Actor:** Selects *Going*.
4. **System:** Stores the answer, keeping at most one answer per user and event, and updates the counts and lists.

**Alternative flows:**

- **A1 — Change the answer (branches from step 3):**
  1. The student selects *Not going* before the event starts.
  2. The system replaces the earlier answer and updates the counts and lists (FR-57). The use case ends.
- **A2 — Member-only event of another club (branches from step 1):**
  1. The student is not a member of the event's club.
  2. The student sees the event only as a teaser on the club page (title, type, start date and time) with a *Join* option (UC-10), and cannot open the event page or its lists (FR-55). The use case ends.

**Exception / error flows (if applicable):**

- **E1 — Event already started (occurs at step 4):** An answer sent after the start time is refused (FR-57). The use case ends.
- **E2 — Non-member answers a member-only event (occurs at step 4):** The answer is refused and not stored, also when the request does not come from the application screens (FR-58). The use case ends.
- **E3 — Platform Administrator (occurs at step 3):** Platform Administrators cannot RSVP; the request is refused (permission table, Section 2.1). The use case ends.

**Post-condition(s):**  
At most one answer exists per user and event, and the counts and lists on the event page match the stored answers.

---

#### 3.4.16 UC-15: View the personal calendar

| Field | Description |
|---|---|
| **Use case ID** | UC-15 |
| **Use case name** | View the personal calendar |
| **Goal / Purpose** | A student sees in one place the upcoming events that matter to them and does not miss the ones they are going to. |
| **Actor(s)** | UT-02 — Student |
| **Related Project Plan task(s)** | T-14 |
| **Related functional requirement(s)** | FR-60, FR-61, FR-62 |

**Pre-condition(s):**  
The student is logged in.

**Main success flow:**

1. **Actor:** Opens the calendar.
2. **System:** Shows the upcoming events of the clubs the student belongs to (public and member-only), of the clubs the student follows (public only), and every other upcoming event the student answered *going* to, ordered by start time.
3. **System:** Highlights the events the student answered *going* to (FR-61).
4. **Actor:** Selects an event.
5. **System:** Opens the event's page (UC-14) (FR-62).

**Alternative flows:**

- **A1 — Answer changed to not going (branches from step 5):**
  1. On the event page, the student changes the answer to *Not going* and returns to the calendar.
  2. The event is no longer highlighted; if it was in the calendar only because of the *going* answer, it no longer appears. The flow returns to step 2.

**Exception / error flows (if applicable):**

- **E1 — Event deleted meanwhile (occurs at step 5):** If the event was deleted after the calendar was loaded, the system shows that the event no longer exists and refreshes the calendar (NFR-15). The flow returns to step 2.

**Post-condition(s):**  
The calendar shows no past events and no member-only events of clubs the student does not belong to.

---

#### 3.4.17 UC-16: Publish and manage posts

| Field | Description |
|---|---|
| **Use case ID** | UC-16 |
| **Use case name** | Publish and manage posts |
| **Goal / Purpose** | The Captain and Managers share club news with text, photos, and videos, and keep the posts correct. |
| **Actor(s)** | UT-04 — Manager, UT-05 — Captain (primary); UT-08 — Media storage service (secondary) |
| **Related Project Plan task(s)** | T-15 |
| **Related functional requirement(s)** | FR-63, FR-64, FR-65, FR-66, FR-67 |

**Pre-condition(s):**  
The user is logged in and is a Manager or the Captain of the club.

**Main success flow:**

1. **Actor:** Selects *New post* for the club.
2. **System:** Shows the post composer.
3. **Actor:** Writes the text and selects photos or videos.
4. **System:** Checks each file (photos: JPEG, PNG, or WebP, at most 10 MB; videos: MP4 or MOV, at most 50 MB; at most 10 files), and the application uploads each file directly to media storage while showing its upload progress (FR-65).
5. **Actor:** Selects *Publish*.
6. **System:** Checks that the post has text, media, or both, and stores it on behalf of the club.
7. **System:** Shows the post in the club feed and the home feeds of the club's members and followers, with the club's name and logo, the publication time, the text and media, and the like and comment counts (FR-67).

**Alternative flows:**

- **A1 — Edit a post (branches from step 1):**
  1. The user opens one of the club's posts, selects *Edit*, and changes the text or the media.
  2. The system saves the changes and deletes removed photos or videos from media storage (FR-66). The flow continues at step 7.
- **A2 — Delete a post (branches from step 1):**
  1. The user selects *Delete* on one of the club's posts and confirms.
  2. The system deletes the post with its likes, comments, photos, and videos; the post disappears from all feeds (FR-66). The use case ends.

**Exception / error flows (if applicable):**

- **E1 — Post or file not accepted (occurs at step 4 or 6):** For a post with neither text nor media, an 11th file, or a file of another format or above its size limit, the system shows a message and does not publish the post (FR-64). The flow returns to step 3.
- **E2 — Upload fails (occurs at step 4):** The system shows a message for that file; the user can try again or remove the file before publishing (NFR-15). The flow returns to step 4 for a new try, or continues at step 5 without the file.
- **E3 — Not allowed (occurs at step 6):** The same request from a Member or Student is refused as *not allowed* (403) (FR-39). The use case ends.

**Post-condition(s):**  
The post is stored and shown in the feeds, and every file of a deleted post, or removed from a post, no longer exists in media storage.

---

#### 3.4.18 UC-17: Like and comment on posts

| Field | Description |
|---|---|
| **Use case ID** | UC-17 |
| **Use case name** | Like and comment on posts |
| **Goal / Purpose** | A student reacts to a club's posts by liking them and commenting on them. |
| **Actor(s)** | UT-02 — Student |
| **Related Project Plan task(s)** | T-16 |
| **Related functional requirement(s)** | FR-68, FR-69 |

**Pre-condition(s):**  
The user is logged in and can see the post.

**Main success flow:**

1. **Actor:** Selects *Like* on a post.
2. **System:** Stores the like (at most one per user and post) and shows the updated like count.
3. **Actor:** Opens the comments and writes a comment.
4. **System:** Checks that the comment is not empty, stores it, and shows it under the post with the author's name, photo, and comment time, after the older comments.

**Alternative flows:**

- **A1 — Unlike (branches from step 1):**
  1. The user has already liked the post and selects *Unlike*.
  2. The system removes the like and lowers the count by one. The flow continues at step 3.
- **A2 — Delete own comment (branches from step 3):**
  1. The user selects *Delete* on one of their own comments.
  2. The system deletes the comment. The use case ends.

**Exception / error flows (if applicable):**

- **E1 — Empty comment (occurs at step 4):** The system rejects it with a message. The flow returns to step 3.
- **E2 — Second like (occurs at step 2):** A second like by the same user is not counted (FR-68). The flow continues at step 3.
- **E3 — Not the author (occurs at A2 step 2):** Deleting another user's comment is refused as *not allowed* (403), unless the user may moderate the club's comments (UC-24) (FR-39). The use case ends.
- **E4 — Platform Administrator (occurs at step 1 or 3):** Platform Administrators cannot like or comment; the request is refused (permission table, Section 2.1). The use case ends.

**Post-condition(s):**  
The like count equals the number of users who like the post, and the comments are shown oldest first.

---

#### 3.4.19 UC-18: Browse feeds

| Field | Description |
|---|---|
| **Use case ID** | UC-18 |
| **Use case name** | Browse feeds |
| **Goal / Purpose** | A student catches up on the posts of their clubs in one home feed, or on one club's posts in its club feed. |
| **Actor(s)** | UT-02 — Student |
| **Related Project Plan task(s)** | T-17 |
| **Related functional requirement(s)** | FR-67, FR-71, FR-72, FR-73, FR-74 |

**Pre-condition(s):**  
The student is logged in.

**Main success flow:**

1. **Actor:** Opens the home feed.
2. **System:** Shows the first 20 posts of the clubs the student belongs to or follows, newest first, each post only once.
3. **Actor:** Scrolls to the end of the list.
4. **System:** Loads the next 20 posts (FR-73).
5. **Actor:** Selects a club's name on a post.
6. **System:** Shows that club's feed with its posts, newest first, also 20 per page (FR-71).

**Alternative flows:**

- **A1 — Empty home feed (branches from step 2):**
  1. The student belongs to and follows no club, or these clubs have no posts.
  2. The system may show a message with a link to Discover (UC-19) (FR-74). The use case ends.

**Exception / error flows (if applicable):**

- **E1 — Next page cannot be loaded (occurs at step 4):** The system shows a readable error message and keeps the posts already loaded; the student can try again (NFR-15). The flow returns to step 3.

**Post-condition(s):**  
The feeds show each post once, in descending publication time, without loading all posts at once.

---

#### 3.4.20 UC-19: Discover and search

| Field | Description |
|---|---|
| **Use case ID** | UC-19 |
| **Use case name** | Discover and search |
| **Goal / Purpose** | A student finds clubs, public events, and popular posts that match their interests. |
| **Actor(s)** | UT-02 — Student |
| **Related Project Plan task(s)** | T-18 |
| **Related functional requirement(s)** | FR-75, FR-76, FR-77, FR-78, FR-79 |

**Pre-condition(s):**  
The student is logged in.

**Main success flow:**

1. **Actor:** Opens Discover.
2. **System:** Shows three lists: approved clubs, upcoming public events (soonest first), and popular posts ranked by number of likes, 20 items per page.
3. **Actor:** Types a search text.
4. **System:** Returns the clubs whose name and the events whose title contain the text, regardless of letter case.
5. **Actor:** Selects a club category or an event type as a filter.
6. **System:** Returns only the items that match both the search text and the filter.
7. **Actor:** Selects a club or an event in the results.
8. **System:** Opens the club page (UC-09) or the event page (UC-14).

**Alternative flows:**

- **A1 — More than 20 results (branches from step 4 or 6):**
  1. The student moves to the next page of results.
  2. The system shows the next 20 items (FR-79). The flow continues at step 7.
- **A2 — Filter without search text (branches from step 3):**
  1. The student only selects a filter.
  2. The system shows all items of that category or type; the flow continues at step 7.

**Exception / error flows (if applicable):**

- **E1 — No results (occurs at step 4 or 6):** The system shows that nothing was found and keeps the search text and filter, so the student can change them. The flow returns to step 3.

**Post-condition(s):**  
Discover lists and search results never contain pending or rejected clubs, member-only events, or past events (FR-78).

---

#### 3.4.21 UC-21: Edit a club profile page

| Field | Description |
|---|---|
| **Use case ID** | UC-21 |
| **Use case name** | Edit a club profile page |
| **Goal / Purpose** | The Captain and Managers keep their club's page up to date. |
| **Actor(s)** | UT-04 — Manager, UT-05 — Captain (primary); UT-08 — Media storage service (secondary) |
| **Related Project Plan task(s)** | T-09 |
| **Related functional requirement(s)** | FR-42 |

**Pre-condition(s):**  
The user is logged in and is a Manager or the Captain of the club.

**Main success flow:**

1. **Actor:** Opens the club page and selects *Edit*.
2. **System:** Shows a form with the current description, contact information, and logo.
3. **Actor:** Changes the description, the contact information, or the logo.
4. **System:** If a new logo was chosen, checks that it is a JPEG, PNG, or WebP file of at most 10 MB, and the application uploads it directly to media storage.
5. **Actor:** Saves the changes.
6. **System:** Saves the changes, deletes a replaced logo from media storage, and shows the updated page to all users (FR-42).

**Alternative flows:**

None.

**Exception / error flows (if applicable):**

- **E1 — Logo not accepted (occurs at step 4):** For another file type or a file larger than 10 MB, the system shows a message and keeps the current logo. The flow returns to step 3.
- **E2 — Not allowed to edit (occurs at step 6):** An edit by a Member or Student is refused as *not allowed* (403) (FR-39). The use case ends.

**Post-condition(s):**  
The club page shows the saved values to every user; a replaced logo no longer exists in media storage.

---

#### 3.4.22 UC-22: Decide on a membership request

| Field | Description |
|---|---|
| **Use case ID** | UC-22 |
| **Use case name** | Decide on a membership request |
| **Goal / Purpose** | The Captain or a Manager decides who becomes a member of the club. |
| **Actor(s)** | UT-04 — Manager, UT-05 — Captain |
| **Related Project Plan task(s)** | T-10 |
| **Related functional requirement(s)** | FR-45 |

**Pre-condition(s):**  
The user is logged in and is a Manager or the Captain of the club, and the club has a pending membership request (UC-10).

**Main success flow:**

1. **Actor:** Opens the club's membership requests.
2. **System:** Shows the pending requests.
3. **Actor:** Approves a request.
4. **System:** Makes the student a Member of the club; the student appears in the member list and can now see the club's member-only events.

**Alternative flows:**

- **A1 — Request rejected (branches from step 3):**
  1. The Manager or Captain rejects the request.
  2. The request is no longer pending; the student does not become a member and can send a new request later (UC-10 A1). The use case ends.

**Exception / error flows (if applicable):**

- **E1 — Request already decided (occurs at step 4 or A1 step 2):** If the request was approved or rejected in the meantime, for example by another Manager, the system refuses the second decision with a message and the first one stays (NFR-15). The flow returns to step 2.
- **E2 — Not allowed to decide (occurs at step 4 or A1 step 2):** An approval or rejection by a Member or Student is refused as *not allowed* (403) (FR-39). The use case ends.

**Post-condition(s):**  
The request is no longer pending; the student is a Member of the club if it was approved.

---

#### 3.4.23 UC-23: Remove a member

| Field | Description |
|---|---|
| **Use case ID** | UC-23 |
| **Use case name** | Remove a member |
| **Goal / Purpose** | The Captain or a Manager removes a person who is no longer part of the club, so that the member list stays correct. |
| **Actor(s)** | UT-04 — Manager, UT-05 — Captain |
| **Related Project Plan task(s)** | T-10 |
| **Related functional requirement(s)** | FR-47 |

**Pre-condition(s):**  
The user is logged in and is a Manager or the Captain of the club.

**Main success flow:**

1. **Actor:** Opens the member list of the club.
2. **System:** Shows each member with their role and offers *Remove* only for the members the user may remove (FR-40).
3. **Actor:** Selects *Remove* for a member and confirms.
4. **System:** Removes the membership and deletes that member's answers to the club's upcoming member-only events (FR-47).
5. **System:** Shows the updated member list.

**Alternative flows:**

- **A1 — Remove a Manager (branches from step 3):**
  1. The Captain selects *Remove* for a Manager and confirms; only the Captain can do this (FR-47).
  2. The flow continues at step 4.

**Exception / error flows (if applicable):**

- **E1 — Removal not allowed (occurs at step 4):** A Manager removing another Manager, anyone removing the Captain, or a Member or Student removing anyone is refused, and the member list stays the same (FR-47, FR-39). The use case ends.

**Post-condition(s):**  
The removed user is no longer a member and has no answers to the club's upcoming member-only events; the club still has exactly one Captain.

---

#### 3.4.24 UC-24: Moderate comments

| Field | Description |
|---|---|
| **Use case ID** | UC-24 |
| **Use case name** | Moderate comments |
| **Goal / Purpose** | The Captain and Managers keep the discussion on their club's posts respectful by deleting inappropriate comments. |
| **Actor(s)** | UT-04 — Manager, UT-05 — Captain |
| **Related Project Plan task(s)** | T-16 |
| **Related functional requirement(s)** | FR-70 |

**Pre-condition(s):**  
The user is logged in and is a Manager or the Captain of the club, and one of the club's posts has a comment.

**Main success flow:**

1. **Actor:** Opens the comments of one of the club's posts.
2. **System:** Shows the comments, oldest first, with a *Delete* option for each one.
3. **Actor:** Selects *Delete* on a comment.
4. **System:** Deletes the comment and shows the remaining comments (FR-70).

**Alternative flows:**

None.

**Exception / error flows (if applicable):**

- **E1 — Not allowed to delete (occurs at step 4):** Deleting another user's comment is refused as *not allowed* (403) when the user is not a Manager or the Captain of the club that published the post (FR-39). The use case ends.

**Post-condition(s):**  
The comment no longer appears under the post.

---

## 4. User Interface Model

Ten representative screens cover the web application, the mobile application, and the web-only administrator screens, in the style of WBS-2.1 (WCAG AA contrast, mobile targets of at least 48 px, web layout from 360 px).

Each subsection shows the mock-up of its screen. The mock-ups were taken from the running web and mobile applications with demo data; their layout is based on the wireframes of WBS-2.2.

| ID | Screen | User stories | Project Plan component(s) | Related FR / UC |
|---|---|---|---|---|
| UI-01 | Sign-Up & Verification | US-01–US-03, US-05 | Auth Screens (WBS-3.2, WBS-4.2) | FR-01–FR-19, UC-01–UC-03 |
| UI-02 | Personal Home Feed | US-22–US-24 | Feed & Engagement (WBS-16.2, WBS-17.2) | FR-67–FR-74, UC-17, UC-18, UC-24 |
| UI-03 | Discover & Search | US-25 | Discover Screens (WBS-18.2) | FR-75–FR-79, UC-19 |
| UI-04 | Club Profile & Roles | US-10–US-17 | Club/Role UI (WBS-8.2–WBS-11.2) | FR-37–FR-50, FR-55, FR-80, UC-08–UC-12, UC-21–UC-23 |
| UI-05 | Event Detail & RSVP | US-18, US-19 | Event/RSVP UI (WBS-12.2, WBS-13.2) | FR-51–FR-59, UC-13, UC-14 |
| UI-06 | Personal Calendar | US-20 | Calendar Screen (WBS-14.2) | FR-60–FR-62, UC-15 |
| UI-07 | Post Composer & Upload | US-21 | Post Composer (WBS-15.2) | FR-63–FR-66, UC-16 |
| UI-08 | Platform Administrator (Web) | US-08, US-09 | Admin Web Screens (WBS-7.2) | FR-27–FR-34, UC-06, UC-07 |
| UI-09 | Profile | US-04, US-06 | Profile Screens (WBS-5.2) | FR-15, FR-20–FR-22, FR-80, UC-02, UC-04 |
| UI-10 | Club Request | US-07 | Club Request Screens (WBS-6.2) | FR-23–FR-26, UC-05 |

### 4.1 UI-01: Sign-Up & Verification

Entry screen for **UT-01 Visitors**: full name, university e-mail, password, password confirmation, *Sign up*, and a link to *Log in*. Messages next to the fields say what is wrong (NFR-12). After a valid sign-up, *Check your e-mail* opens, with a *Resend e-mail* button that becomes active after 30 seconds (FR-11).

![Mock-up of UI-01: sign-up form with error messages on the web, and the Check your e-mail screen on mobile](mockups/ui-01-sign-up.jpg)

### 4.2 UI-02: Personal Home Feed

Landing screen for **UT-02–UT-05** with the main navigation (Home, Discover, Calendar, Clubs, Profile). The feed loads 20 posts at a time, newest first. A post shows its club, time, text, media, and like and comment counts; selecting the club opens UI-04. The web layout also lists the next events and the user's clubs. An empty feed links to UI-03 (FR-74).

![Mock-up of UI-02: home feed on the web and on mobile](mockups/ui-02-home-feed.jpg)

### 4.3 UI-03: Discover & Search

Used by **UT-02 Students**: a search field, three tabs (*Clubs*, *Events*, *Posts*), and filters by type and category, 20 items per page. Cards open UI-04, UI-05, or the post. When nothing is found, the search text and filters stay.

![Mock-up of UI-03: list of clubs in Discover on the web and on mobile](mockups/ui-03-discover.jpg)

### 4.4 UI-04: Club Profile & Role Management

Used by **UT-02–UT-06**. The page shows the logo, type, category, description, contact information, posts, events (in full or as teasers), and members with their roles. Students see *Request to join* and *Follow*. The mock-up shows the Captain's view: Managers and the Captain decide on join requests, and only the Captain can change roles or hand over the Captain role (FR-40).

![Mock-up of UI-04: club page of a Captain with a join request and the member menu on the web, and the members tab on mobile](mockups/ui-04-club-page.jpg)

### 4.5 UI-05: Event Detail & RSVP

Used by **UT-02** (public events) and **UT-03–UT-05** (also member-only events). Shows the club, type, visibility, date and time in the device's time zone, location, description, and *Going* / *Not going*, which can be changed until the event starts. The lists show who is going and who is not. Managers and the Captain can also edit and delete the event.

![Mock-up of UI-05: event page with the list of people who are going, on the web and on mobile](mockups/ui-05-event-rsvp.jpg)

### 4.6 UI-06: Personal Calendar

Used by **UT-02–UT-05** from the main navigation. Lists the upcoming events by start time, marks the events the user is *Going* to (FR-61), and shows the days with events in a month view. Selecting an event opens UI-05; when the event was deleted in the meantime, a message says so.

![Mock-up of UI-06: personal calendar on the web and on mobile](mockups/ui-06-calendar.jpg)

### 4.7 UI-07: Post Composer & Media Upload

Used by **UT-04 Managers** and **UT-05 Captains**, from UI-02 or UI-04. The user chooses the club, writes the text, and adds up to 10 files (photos up to 10 MB, videos up to 50 MB) with a preview of each one. While files are uploading, the screen shows their progress (FR-65); a file that cannot be uploaded can be tried again or removed.

![Mock-up of UI-07: new post with text and two photos on the web and on mobile](mockups/ui-07-post-composer.jpg)

### 4.8 UI-08: Platform Administrator Dashboard (Web-Only)

Web-only screens for **UT-06 Platform Administrators**. *Club requests* lists the pending requests, marks requests with the same name, and shows the details with *Open proof*, *Approve*, and *Reject*, which needs a reason. *Clubs* lists the approved clubs; a club opens read-only with *Change Captain*, which offers only current members.

![Mock-up of UI-08: pending club requests with the details of one request](mockups/ui-08-admin-requests.jpg)

![Mock-up of UI-08: read-only club page with Change Captain](mockups/ui-08-admin-captain.jpg)

### 4.9 UI-09: Profile

Used by **UT-02–UT-05** from the main navigation. Shows the user's photo, name, department, year of study, interests, and clubs with the user's role in each. *Log out* is on this screen on mobile and in the side menu on the web. *Edit profile* changes these fields and the photo (JPEG, PNG, or WebP up to 10 MB). Under *Who can see my clubs*, the user decides whether others see their clubs and roles, on the profile and in club member lists (FR-80). Other users' profiles open read-only (FR-22).

![Mock-up of UI-09: own profile with the user's clubs on the web, and Edit profile with the club visibility switches on mobile](mockups/ui-09-profile.jpg)

### 4.10 UI-10: Club Request

Used by **UT-02–UT-05** from *Clubs*. The form asks for the type, category, name, description, contact information, and one proof file (PDF, JPEG, or PNG up to 10 MB). *My requests* lists the user's requests with their status and, for a rejected request, the reason (FR-26).

![Mock-up of UI-10: form for a new club or team with a proof file on the web, and My requests on mobile](mockups/ui-10-club-request.jpg)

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
        enum club_visibility "clubs_and_roles|clubs_only|hidden"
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

**Key rules:** `USER` stores students and administrators (`is_admin`) and what others see of the user's clubs (`club_visibility`, FR-80); `password_changed_at` voids old reset tokens (FR-19) and `REVOKED_TOKEN.jti` enforces logout (FR-15). `CLUB` tracks `pending|approved|rejected`, keeps approved names unique (FR-24, FR-28), and stores Cloudinary `public_id`s for cleanup. `MEMBERSHIP` is unique per `(user_id, club_id)` with exactly one `captain` per approved club (FR-36, NFR-17); `MEMBERSHIP_REQUEST` allows one pending row per pair (FR-44). `FOLLOW`, `RSVP`, and `POST_LIKE` use composite keys (FR-49, FR-57, FR-68). Deleting an `EVENT` cascades to `RSVP` (FR-53); deleting a `POST` cascades to media, likes, and comments (FR-66).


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
    D2 -->|"Approved clubs & roles for profiles"| P1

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

**Level 1 explanation:** Process 0 splits into five processes over four data stores (`D1`–`D4`). **1.0** handles accounts, sessions, and profiles (`D1`, e-mail, media) and reads a user's clubs and roles from `D2` to show them on the profile as far as the user allows (FR-80). **2.0** handles club requests, club pages, joins, follows, and roles in `D2`, and prunes member-only RSVPs in `D3` when a membership ends. **3.0** handles events, RSVPs, teasers, and calendars using `D3` and membership data from `D2`. **4.0** handles posts, likes, comments, feeds, and Discover using `D4`, `D2`, `D3`, and media storage. **5.0** handles web-only club approval and Captain changes, checking admin status in `D1` and updating `D2` atomically. All external flows balance with Level 0.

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