# Software Engineering — Test Specification

## Cover Page

| Field | Details |
|---|---|
| **Course** | BLG 411E Software Engineering |
| **Report name** | Test Specification |
| **Project title** | Clublibrary – Student Clubs & Project Teams Social Platform |
| **Group name / number** | Al-ı Memnu |
| **Group members** | Melih Kart — 150200701, Beyza Arısan — 150230069, Eslem Azra Yılmaz — 150220110, Yusuf Erdem Cıdık — 040230205 |
| **Instructor** | Ayşe Tosun Kühn, Tolga Ovatman |
| **Submission date** | 2026-12-24 |
| **Document version** | 0.3 (Draft — Strategy, Black Box, Backend & Mobile White Box, Security/Performance & Live Results) |

---

## Change Log

| Version | Date | Author(s) | Section(s) affected | Change type | Description of change |
|---|---|---|---|---|---|
| 0.1 | 2026-12-23 | Yusuf Erdem Cıdık | Cover Page, Sections 1–4 (all planning, backend white-box/coverage, 92 pytest runs, live Vercel benchmark) | Added | Initial Test Specification draft with verified backend results (`90.02%` coverage, `13/13` live endpoints `< 1000 ms`) and teammate TODO sections. |
| 0.2 | 2026-12-24 | Melih Kart | Sections 2.4.1–2.4.3, 4.1–4.3 (mobile parts) | Added | Mobile modules, `UNIT-09`/`UNIT-10`, Jest results and coverage (`RUN-16`), and Expo Go results (`UAT-04`, `UAT-05`, `RUN-17`). Corrected the number of mobile test cases from 782 to 1,108. |
| 0.3 | 2026-12-24 | Beyza Arısan | Cover Page, Sections 2.4.2, 4.2–4.3 | Added, Reviewed | Added `CMP-03/04/06/08` white-box isolation commentary for `UNIT-06` and reviewed `DEF-01`–`DEF-04` defect entries against the `92/92` passing backend suite on `main`. |

---

## 1. Introduction

This Test Specification defines the test plan, black-box and white-box test designs, additional non-functional tests, and observed execution results for **Clublibrary**, a web and mobile social platform for student clubs and project teams at Istanbul Technical University (ITU).

All identifiers align with the **Project Plan (v1.1)** (`T-01`–`T-21`, `D-01`–`D-10`, `WBS-1.1`–`WBS-21.4`, `R-01`–`R-11`), **Requirements Specification (v1.1)** (`FR-01`–`FR-80`, `NFR-01`–`NFR-24`, `UT-01`–`UT-08`, `UC-01`–`UC-19`, `UC-21`–`UC-24`), and **Design Specification (v1.0)** (`CMP-01`–`CMP-08`). Section 2 details the strategy, test subjects, equivalence partitions, black-box cases, and white-box tests; Section 3 plans security, performance, load, and user acceptance testing; Section 4 reports observed results, code coverage, defects, and live benchmarks.

---

## 2. Test Plan

### 2.1 Testing Strategy

**Selected strategy:** Hybrid **Bottom-Up + Risk-Based** testing across three stages (Unit → Integration → System), combining automated backend (`pytest`), web (`Vitest`), and mobile (`Jest`) suites with targeted manual browser, device, and usability verification.

**Rationale:** Because `CMP-01` (web) and `CMP-02` (mobile) share one stateless Flask REST API (`CMP-03`–`CMP-08`), verifying database constraints, service helpers, and RBAC decorators first (Bottom-Up) catches core faults before UI integration. Prioritizing top project risks—role-hierarchy flaws (`R-08`), media upload/signature limits (`R-04`), secret exposure (`R-01`), and TiDB idle-connection/latency limits (`R-05`, `R-09`)—focuses QA effort on security and live-demo reliability.

| Stage | Components / behaviors under test | Environment & test data | Entry condition | Completion criterion |
|---|---|---|---|---|
| Unit | DB constraints (`D-05`), backend services, web helpers/UI (`CMP-01`), mobile hooks/screens (`CMP-02`) | `pytest 9.2.0` (temp SQLite, mocked SMTP/Cloudinary), `Vitest` (jsdom), `Jest` (RNTL) | Code compiles on feature branch | 100% pass; backend statement coverage `>= 85%` |
| Integration | All 13 Flask blueprints (`CMP-03`–`CMP-08`), live RBAC, atomic transactions, E2E HTTP flows | Flask `test_client()` + fresh per-test SQLite DB + `seed.py` dataset | Unit tests pass; schema/contracts frozen | All `IT-01`–`IT-12` and `BB-01`–`BB-25` pass; zero `500`s |
| System | Deployed Vercel web & API, TiDB Cloud, Cloudinary, Gmail SMTP, Expo Go build | Production seeded data (`Clublibrary123!`), 4 browsers, Android/iOS Expo Go, `>= 3` students | Integration passes; `main` deployed | Warm API `< 1000 ms`, FCP `<= 3 s`, zero P0/P1 defects, UAT logged |

**Execution order, data reset, and regression:** Automated backend tests execute via `pytest --cov=api tests` on a fresh `tmp_path` SQLite file per test (`conftest.py`, torn down via `db.drop_all()`), guaranteeing zero cross-test leakage. Web and mobile suites reset mocks per test. Production TiDB uses idempotent `backend/scripts/seed.py` with pre-verified accounts (`R-03`). Every bug fix re-runs the full affected suite before merging.

### 2.2 Test Subjects

The table below maps each design component (`CMP-01`–`CMP-08`) to its paths, requirements, test methods, and owners.

| Component | Name & paths | Requirements / Tasks | Test types | Owner |
|---|---|---|---|---|
| **CMP-01** | Web App (`frontend/app/`, `components/`, `lib/`) | T-02–T-18; FR-01–80; NFR-08–14, 20 | Vitest, Lighthouse, cross-browser, UAT | Eslem |
| **CMP-02** | Mobile App (`mobile/src/`) | T-02–T-18 (excl. T-07); NFR-09, 13, 21 | Jest, Expo Go Android/iOS manual | Melih |
| **CMP-03** | API Core (`__init__`, `authz`, `errors`, `config`, `health`) | T-01, T-08; FR-15, 32, 35, 39; NFR-01–05, 15–16 | Security sweep, token lifecycle, health | Beyza, Yusuf |
| **CMP-04** | Account & Profile (`auth`, `users`, `auth/email/profile/wrapped` services) | T-03–T-05; FR-01–22, 33, 48, 80; Wrapped | Unit/API, DB checks, leak audit | Beyza, Yusuf |
| **CMP-05** | Club, Role & Admin (`clubs`, `roles`, `club_requests`, `admin`, `follows`) | T-06–T-11; FR-23–50; NFR-17 | API, DB constraints, atomic swaps | Yusuf, Beyza |
| **CMP-06** | Event & Calendar (`events`, `models/event.py`) | T-12–T-14; FR-51–62; NFR-22 | API, teaser privacy, time check | Beyza |
| **CMP-07** | Content & Discovery (`posts`, `post_interactions`, `discover`) | T-15–T-18; FR-63–79; NFR-06, 07 | API, Turkish search, perf, pagination | Yusuf, Beyza |
| **CMP-08** | Media Upload (`uploads`, `media_service`) | T-05, 06, 09, 15; FR-21, 23, 25, 42, 64, 66; NFR-24 | Signature, 5-min proof URL, cleanup | Beyza, Yusuf |

All eight components are covered across functional and quality requirements; external services (`UT-07` SMTP, `UT-08` Cloudinary) are mocked in automated tests and verified live via `check_services.py` and Vercel smoke checks.

### 2.3 Black Box Testing

#### 2.3.1 Equivalence Partitioning

Inputs from **Requirements Specification Section 2.1** are partitioned into disjoint valid and invalid classes with explicit boundary values.

| Input / Rule | FRs | Valid classes (with boundaries) | Invalid classes (distinct failure rules) |
|---|---|---|---|
| **University e-mail** | FR-01, 02, 04 | `EC-EM-V1`: Unverified `@itu.edu.tr` (any case; overwrites unverified row). | `EC-EM-I1`: Empty. `EC-EM-I2`: Non-ITU domain (`@gmail.com`). `EC-EM-I3`: Already verified (`409`). |
| **Password** | FR-05, 18 | `EC-PW-V1`: `8` chars to `72` UTF-8 bytes (boundaries: `8` chars, `72` bytes). | `EC-PW-I1`: `< 8` chars (`7`). `EC-PW-I2`: `> 72` UTF-8 bytes (`73` ASCII or `37×'ğ'` = `74` B). `EC-PW-I3`: Empty. |
| **Auth / reset token** | FR-08–11, 19 | `EC-TK-V1`: Valid signed token within TTL (`<= 24 h` verify; `<= 30 m` reset, matching `password_hash[-16:]`). | `EC-TK-I1`: Expired (`400`). `EC-TK-I2`: Tampered. `EC-TK-I3`: Replayed after password change (`400`). `EC-TK-I4`: `< 30 s` resend (`429`). |
| **Profile & visibility** | FR-20–21, 80 | `EC-PR-V1`: Non-empty `name` (`1–100`), `study_year` in `0..8`/`null`, `club_visibility` in `{clubs_and_roles, clubs_only, hidden}`, photo `<= 10 MB`. | `EC-PR-I1`: Blank `name`. `EC-PR-I2`: `study_year` `< 0`/`> 8`/non-int. `EC-PR-I3`: Bad `club_visibility`. `EC-PR-I4`: Non-HTTP(S) URL. |
| **Club request & proof** | FR-23–25, 29 | `EC-CR-V1`: Valid `name` (`1–150`), `kind`, `category` (11 values), PDF/JPEG/PNG `<= 10 MB`, unused by approved clubs (pending/rejected duplicates allowed). | `EC-CR-I1`: Missing/invalid `name`/`kind`/`category`. `EC-CR-I2`: No proof, `.docx`, or `12 MB`. `EC-CR-I3`: Approved name clash (`409`). `EC-CR-I4`: Blank reject reason (`400`). |
| **Event & RSVP** | FR-51–53, 57–58 | `EC-EV-V1`: Valid `event_type` (4), `visibility` (2), `starts_at > now`, `ends_at >= starts_at`/`null`. `EC-EV-V2`: Authorized RSVP before `starts_at`. | `EC-EV-I1`: `starts_at <= now`. `EC-EV-I2`: `ends_at < starts_at`. `EC-EV-I3`: Non-member private RSVP (`403`). `EC-EV-I4`: Post-start RSVP (`400`). `EC-EV-I5`: Admin RSVP (`403`). |
| **Post, media & comment** | FR-63–64, 68–70 | `EC-PS-V1`: Text, media (`1–10` files: JPEG/PNG/WebP `<= 10 MB`, MP4/MOV `<= 50 MB`), or both. `EC-PS-V2`: Comment `1–2000` chars. | `EC-PS-I1`: Empty post. `EC-PS-I2`: `11` files, `.gif`, `12 MB` photo, `60 MB` video. `EC-PS-I3`: Blank or `2001`-char comment. |
| **Discover & Wrapped** | FR-75–79, Wrapped | `EC-DS-V1`: Optional `q` (Turkish `cevre`/`isik`, literal `%`/`_`), valid filters, `page >= 1`, `per_page` `1..100` (default `20`). `EC-DS-V2`: `month` `YYYY-MM` `<=` current Istanbul month. | `EC-DS-I1`: Invalid `category`/`kind`/`event_type`. `EC-DS-I2`: `page < 1` or `per_page > 100`. `EC-DS-I3`: Malformed/future `month` (`2026-13`, `2027-01`). |

**Boundary notes:** Every requirement boundary (`8` chars / `72` UTF-8 bytes, `30 s` cooldown, `10 MB` / `50 MB` limits, `10` files, `20` items/page, `starts_at > now`, `ends_at == starts_at`) is exercised at and immediately beyond the threshold, separating validation (`400`), authorization (`403`), and conflict/rate-limit (`409`/`429`) outcomes.

#### 2.3.2 Black Box Test Cases

Each case maps to a Use Case and flow in **Requirements Specification Section 3.4** (`UC-01`–`UC-19`, `UC-21`–`UC-24`), testing valid and isolated invalid classes.

| Test ID | UC & Flow | FRs / ECs | Representative input(s) | Expected outcome |
|---|---|---|---|---|
| **BB-01** | UC-01 Main, A1, E1–E4 | FR-01–11, 33; `EC-EM/PW/TK` | `Elif@ITU.edu.tr` + `is_admin=true`; `@gmail.com`, `7`-char/`37×'ğ'` pw; dup verified; unverified overwrite; `<30s` resend; expired token | Valid `201` (`is_admin=false`) + verify `200`; bad input `400`, dup `409`, cooldown `429`, expired `400`. |
| **BB-02** | UC-02 Main, A1, E1–E3 | FR-12–15, 35 | Unverified login; wrong pw vs unknown e-mail; valid login -> `/me` -> `/logout` -> reuse JWT | Unverified `403`; wrong/unknown identical `401`; login `200`; post-logout reuse `401`. |
| **BB-03** | UC-03 Main, A1, E1–E3 | FR-05, 11, 16–19 | Unknown vs known forgot-password; valid reset; replayed/expired reset link; old JWT | Identical `200` (no mail for unknown); reset `200`; replay/expired `400`; old JWT `401`. |
| **BB-04** | UC-04 Main, A1–A2, E1–E2 | FR-20–22, 80; `EC-PR` | Edit profile & replace/remove photo; set `club_visibility` (`clubs_only`/`hidden`); view other profile; blank name / `study_year=-1` | Edits `200`, old photo deleted; other profile hides `email`/`club_visibility` & filters clubs; invalid `400`. |
| **BB-05** | UC-05 Main, A1, E1–E2 | FR-23–26; `EC-CR` | Valid `project_team` + PDF proof; `.docx` / `12 MB`; approved vs pending name dup; non-requester proof read | Stored `pending` (`201`), hidden on `/clubs/<id>` (`404`); bad proof `400`; approved clash `409`; proof `403`. |
| **BB-06** | UC-06 Main, A1, E1–E4 | FR-27–29, 32, 34 | Admin lists queue (2 same-name pending); approves 1st then 2nd; rejects blank vs valid reason; student calls admin route | Duplicate pending flagged + 5-min proof URL; 1st approve `200` (Captain); 2nd `409`; blank reject `400`, valid `200`; student `403`. |
| **BB-07** | UC-07 Main, E1–E2 | FR-30–32, 34 | Admin reassigns Captain to member vs non-member vs self; non-admin attempts call | Atomic swap `200` (immediate RBAC effect); non-member/self `400`; non-admin `403`. |
| **BB-08** | UC-08 Main, A1, E1–E2 | FR-36–40 | Captain promotes/demotes Manager & hands over to Member vs outsider; Manager attempts promotion | Valid changes `200` immediately; outsider `400`; non-Captain `403`. |
| **BB-09** | UC-09 Main, A1 | FR-41, 55, 80 | Non-member, Admin, Member open approved club with public + private + past events & hidden member | Non-member/Admin see 3-field teaser & omit hidden member; Member sees full event; pending club `404`. |
| **BB-10** | UC-21 Main, E1 | FR-42 | Manager/Captain edit description, contact, logo; Member/Student/Admin call `PATCH /clubs/<id>` | Manager/Captain `200` + old logo deleted; lower roles/Admin `403`. |
| **BB-11** | UC-10 Main, E1–E2 | FR-43–44, 48 | Non-member requests join twice; member requests join; Admin requests join; `GET /me/clubs` | 1st `201` (shown in `pending_requests`); dup/member `409`; Admin `403`. |
| **BB-12** | UC-22 Main, A1, E1–E2 | FR-45 | Manager approves Student 1; Captain rejects Student 2 -> Student 2 re-applies; Member attempts approval | Approve `200` (Member added); reject `200` (re-apply `201`); re-decide `400`; Member `403`. |
| **BB-13** | UC-11 Main, E1 | FR-46 | Captain tries to leave; Member leaves while holding upcoming private, public, and past RSVPs | Captain `400`; Member `200`, upcoming private RSVP pruned, public/past kept. |
| **BB-14** | UC-23 Main, E1–E2 | FR-47 | Manager removes Member vs Manager/Captain; Captain removes Manager vs self | Manager removes Member `200` (prunes private RSVPs), `403` on Manager/Captain; Captain removes Manager `200`, `403` on self. |
| **BB-15** | UC-12 Main, A1, E1–E2 | FR-48–50 | Student follows twice, unfollows twice; Admin follows; follower opens member-only event | 1st `201`, 2nd `200` (1 row); unfollow `200`; Admin `403`; follower sees teaser only. |
| **BB-16** | UC-13 Main, A1–A2, E1–E3 | FR-51–53, 56; `EC-EV` | Create valid vs past/`ends_at < starts_at`; edit `public -> members` with non-member RSVPs; delete; Member creates | Valid `201`; bad time `400`; narrowing prunes non-member RSVPs (`200`); delete cascades (`200`); Member `403`. |
| **BB-17** | UC-14 Main, A1, E1–E3 | FR-54–59; `EC-EV` | Open public vs private event; RSVP before vs after `starts_at`; non-member/Admin RSVP | Public `200`; private `403` for non-member; valid RSVP `200`; started `400`; Admin `403`. |
| **BB-18** | UC-15 Main | FR-60–62 | Student with joined (all), followed (public/private), and external public `going` events calls `/api/calendar` | Deduplicated upcoming authorized events `starts_at ASC`, `highlighted=true` on `going`; excludes past & followed private. |
| **BB-19** | UC-16 Main, A1–A2, E1–E3 | FR-63–67; `EC-PS` | Publish text/media/mixed; empty/`11` files/`.gif`/`12 MB` photo/`60 MB` video; edit & delete; Member publishes | Valid `201` (no `author_id`); invalid `400`; removed media cleaned up & likes/comments cascaded; Member `403`. |
| **BB-20** | UC-17 Main, A1–A2, E1–E4 | FR-68–69 | Like twice, unlike; add valid vs blank/`2001`-char comment; list comments; delete own; Admin writes | Likes idempotent (`201`/`200`); bad comment `400`; oldest-first (`20/page`); own delete `200`; Admin `403`. |
| **BB-21** | UC-24 Main, E1 | FR-70 | Club Manager/Captain delete student's comment; Member & other-club Captain attempt delete | Post's club Manager/Captain `200`; Member & other-club Captain `403`. |
| **BB-22** | UC-18 Main, A1 | FR-71–74 | Member+follower of Club A (30 posts) + follower of Club B (15 posts) pages `/feed` & `/clubs/{A}/posts` | 45 deduplicated posts newest-first (`20, 20, 5`); Club A (`20, 10`); new user empty. |
| **BB-23** | UC-19 Main, A1–A2, E1 | FR-75–79; `EC-DS` | Browse clubs/events/posts; Turkish `q=cevre`/`isik`; combined filters; 25-club paging; query pending/private/past | Accurate Turkish search, like-ranked posts, `20/page` paging, strict `FR-78` exclusions. |
| **BB-24** | Monthly Wrapped | Extended; `EC-DS-V2/I3` | Default month, `2026-11`, `2026-13`, `2027-01`, Istanbul midnight boundary (`2026-11-30T22:00Z`) | Accurate Istanbul-month counts (`200`); invalid/future month `400`. |
| **BB-25** | Full E2E Campus Flow | T-03–T-18, FR-80 | Pure HTTP lifecycle across 3 new students + 1 Admin from `/register` to handover & leave | Every step succeeds consistently across all 13 blueprints. |

All 23 Use Cases in **Requirements Specification v1.1** (`UC-01`–`UC-19`, `UC-21`–`UC-24`), `FR-80`, and Monthly Wrapped are traced to black-box test cases above.

### 2.4 White Box Testing

#### 2.4.1 Source Code Structure

##### Backend (`CMP-03`–`CMP-08`)

| CMP | Modules (`backend/api/`) | Key classes / functions | Verified logic |
|---|---|---|---|
| **CMP-03** | `__init__`, `authz`, `errors`, `config`, `routes/health` | `create_app`, `_is_token_revoked`, `login_required`, `student_only`, `admin_required`, `club_role_required`, `APIError` | App factory, MySQL UTC hook, `sessions_valid_after` cutoff, live DB RBAC, unified JSON errors. |
| **CMP-04** | `routes/{auth,users}`, `services/{auth,email,profile,wrapped}_service`, `models/user` | `User`, `validate_itu_email`, `validate_password`, `enforce_email_rate_limit`, `visible_clubs_for`, `month_bounds`, `build_wrapped` | Lowercase `@itu.edu.tr`, 72-byte bcrypt check, 30 s cooldown, reset token `hash[-16:]`, `club_visibility`, Istanbul Wrapped. |
| **CMP-05** | `routes/{clubs,roles,club_requests,admin,follows}`, `models/club` | `Club`, `Membership`, `MembershipRequest`, `Follow`, `create_club_request`, `approve_club_request`, `change_club_captain`, `captain_handover`, `leave_club`, `remove_member`, `follow_club` | Generated unique flags (`approved_name`, `captain_flag`, `pending_flag`), duplicate pending flag (`FR-27`), atomic Captain swaps, hidden-member filter, RSVP pruning. |
| **CMP-06** | `routes/events`, `models/event` | `Event`, `RSVP`, `_parse_iso_utc`, `create_event`, `update_event`, `upsert_rsvp`, `get_personal_calendar` | UTC parsing, past-time & end-time checks, 3-field teasers, RSVP pruning, highlighted calendar. |
| **CMP-07** | `routes/{posts,post_interactions,discover}`, `models/post` | `Post`, `PostMedia`, `Like`, `Comment`, `serialize_posts`, `get_home_feed`, `like_post`, `delete_post_comment`, `_turkish_fold`, `discover_*` | Media limits (`<=10`), `author_id` omission, 20/page feeds, idempotent likes, oldest-first moderated comments, Turkish search & like ranking. |
| **CMP-08** | `routes/uploads`, `services/media_service` | `UPLOAD_POLICIES`, `generate_upload_signature`, `signed_proof_url`, `delete_cloudinary_asset` | Upload policies, HMAC signing, 5-min `private_download_url` proofs, post-commit cleanup. |

##### Web Frontend (`CMP-01`)
<!-- TODO [Eslem] (budget: ~120 words): Add a concise table of key frontend/lib/ and frontend/components/ modules covered by the 13 Vitest files (185 tests) + 1-sentence note. -->
*[Assigned to Eslem Azra Yılmaz.]*

##### Mobile Application (`CMP-02`)

| Layer | Modules (`mobile/src/`) | Key functions / components | Verified logic |
|---|---|---|---|
| **API** | `api/{client,session,auth,users,clubs,events,posts,discover,uploads}` | `request`, `loadSession`, `passwordProblem`, `mediaProblem`, `uploadFile`, `foldTurkish` | Requests and server errors, 72-byte password, file limits, Turkish search. |
| **Hooks & context** | `hooks/`, `context/{SessionContext,LeaveGuard}` | `useRemoteData`, `usePagedList`, `useAction`, `useLike`, `useSession` | Retry, 20-item pages without duplicates, double taps, undoing a failed like, session end on `401`. |
| **Components** | `components/` | `MonthCalendar`, `GlassTabBar`, `PostGallery`, `DiscoverFilters` | Weekday alignment, `48 px` targets, screen-reader labels. |
| **Screens & routes** | `screens/`, `app/` | `ClubScreen`, `EventFormScreen`, `PostComposerScreen`, `ManageMemberScreen` | Form validation, actions per role, login guard, no admin screens (`FR-34`). |

The 62 Jest files (1,108 cases) follow this structure: most cover one API module, hook, component, or screen.

#### 2.4.2 Unit Tests and Required Mocks

| Test ID | CMP | Test file(s) (`tests/`) | Target source artifact(s) | Cases | Mocks / Test doubles |
|---|---|---|---|---:|---|
| **UNIT-01** | CMP-05–07 | `test_db_constraints.py` | `models/{user,club,event,post}.py` | 7 | Per-test `tmp_path` SQLite DB (`conftest.py`); direct `IntegrityError` & `CASCADE` checks. |
| **UNIT-02** | CMP-05 | `test_club_requests_and_admin.py`, `test_follows.py` | `routes/{club_requests,admin,follows}.py`, `media_service.py` | 7 | `MEDIA_SUPPRESS_DELETE`, synthetic `CLOUDINARY_URL`, `tmp_path` SQLite. |
| **UNIT-03** | CMP-07 | `test_likes_and_comments.py`, `test_discover.py` | `routes/{post_interactions,discover}.py` | 9 | `tmp_path` SQLite (`_turkish_fold`), `seed_database()`. |
| **UNIT-04** | CMP-04 | `test_wrapped.py` | `services/wrapped_service.py`, `routes/users.py` | 13 | Fixed `NOW` (`2026-12-17T12:00Z`) for Istanbul month boundaries; `tmp_path` SQLite. |
| **UNIT-05** | D-05 | `test_seed.py` | `backend/scripts/seed.py` | 3 | `tmp_path` SQLite; double-run idempotency & invariant checks. |
| **UNIT-06** | CMP-03, 04, 06, 08 | `test_auth.py`, `test_rbac_and_profiles.py`, `test_clubs_and_memberships.py`, `test_events_rsvp_calendar.py`, `test_posts_and_feeds.py` | `authz`, `auth/profile/media` services, core routes | 45 | `MAIL_SUPPRESS_SEND` (`mail_outbox`), `MEDIA_SUPPRESS_DELETE` (`deleted_media`), synthetic `CLOUDINARY_URL`, `tmp_path` SQLite. |
| **UNIT-09** | CMP-02 | 20 files in `mobile/__tests__/`: API modules, `use*` hooks, `SessionContext`, `LeaveGuard`, `display`, `pickers`, `preferences` | `mobile/src/{api,hooks,context}/`, `display.ts`, `pickers.ts`, `preferences.ts` | 406 | Jest; `fetch` with written answers, `expo-secure-store` in memory, Expo file pickers, `expo-router`, `api/auth` (session tests), fixed clock. |
| **UNIT-10** | CMP-02 | 42 files in `mobile/__tests__/`: `*Screen`, components, `navigation` | `mobile/src/{screens,components,app}/` | 702 | Jest + RNTL; `fetch`, `expo-secure-store`, file pickers, `expo-video`, and the clock; navigation runs the real `expo-router`. The API address can never resolve, so no test reaches a real server. |

**`CMP-03/04/06/08` white-box isolation (`UNIT-06`):** Each test runs against a fresh `tmp_path` SQLite database (`conftest.py`) with dialect compiler hooks in `extensions.py` translating TiDB's `_utf8mb4` computed-column and `ON UPDATE` clauses without altering MySQL DDL. In `CMP-03` and `CMP-04`, `MAIL_SUPPRESS_SEND=True` diverts outgoing verification and reset messages into an in-memory `mail_outbox` so tests extract real `itsdangerous` tokens (24 h verification and 30 min password-reset payloads embedding `password_hash[-16:]`), verify 30 s cooldowns (`FR-11`), exercise bcrypt's 72-byte UTF-8 boundary (`FR-05`), and assert microsecond-safe `sessions_valid_after` revocation (`FR-15`) and live DB role checks (`FR-39`). In `CMP-08`, a synthetic `CLOUDINARY_URL` executes genuine `api_sign_request` HMAC signing across all five policies (confirming `api_secret` never leaks), while `MEDIA_SUPPRESS_DELETE=True` captures `delete_cloudinary_asset()` calls in `deleted_media` to confirm old profile photos, club logos, and edited/deleted post assets are purged only after commits (`FR-21`, `FR-42`, `FR-66`). In `CMP-06` and `CMP-07`, `UNIT-06` validates ISO-8601 UTC parsing, past-start rejection, 3-field member-only teasers (`FR-55`), transactional RSVP pruning (`FR-46`, `FR-47`, `FR-53`), and deduplicated 20-item club/home feeds (`FR-71`–`FR-73`). All four backend/mobile defects in Section 4.2 (`DEF-01`–`DEF-04`) were verified as resolved and covered by regression tests (`92/92` passing on `main`).

<!-- TODO [Eslem] (budget: ~80 words): Add rows UNIT-07 (Web lib/hooks tests) and UNIT-08 (Web UI component tests across 13 files / 185 tests) noting jsdom and fetch mocks. -->
*[UNIT-07 & UNIT-08 rows assigned to Eslem Azra Yılmaz.]*

**Mocking rationale:** Backend tests replace TiDB Cloud with a per-test SQLite file to run offline without consuming free-tier Request Units (`R-09`). Gmail SMTP is captured in memory (`mail_outbox`) to protect the ~500 e-mails/day quota (`R-03`) and enable deterministic token extraction. Cloudinary deletes are intercepted (`deleted_media`) to verify cleanup without touching cloud assets, while upload signatures and `private_download_url` still execute real SDK signing.

#### 2.4.3 Testing Tools

| Tool | Version | Scope | Purpose |
|---|---|---|---|
| **pytest** | `9.2.0` | Backend (`tests/`) | Automated unit, API integration, DB constraint, security, E2E, and local perf tests. |
| **pytest-cov / coverage** | `7.1.0` / `7.18.0` | Backend (`backend/api/`) | Statement coverage measurement (`pytest --cov=api --cov-report=term-missing tests`). |
| **Vitest + Testing Library** | `frontend/package.json` | Web (`frontend/__tests__/`) | Automated unit and React component tests (13 files, 185 tests). |
| **Jest + RNTL** | `30.5.2` / `14.1.1` | Mobile (`mobile/__tests__/`) | Automated unit, hook, and screen tests (62 files, 1,108 cases). |
| **`benchmark_live.py`** | Python 3.13 stdlib | Deployed Vercel API | Multi-run warm latency benchmark (`< 1000 ms`) & `/api/health/db` idle recovery. |
| **Lighthouse & Expo Go** | Current stable | Deployed Web & Mobile | Mobile FCP (`<= 3 s`), 360 px responsive, cross-browser, and Android/iOS device tests. |

Backend test tools live in `backend/requirements-dev.txt`, keeping Vercel runtime deployments minimal while preserving one-command reproducibility.

---

## 3. Additional Tests (Plan)

### 3.1 Security Testing

Automated security tests (`tests/test_security_and_rbac.py`) verify `NFR-01`–`NFR-06`, `R-01`, and `R-08`:

| Test ID | NFRs / Risks | Procedure & Inputs | Pass Criterion |
|---|---|---|---|
| **SEC-01** | NFR-01, 03; FR-35 | Auto-discover all `/api/*` rules via `app.url_map`; send unauthenticated requests to all 52+ protected route-methods. | Every protected route returns HTTP `401` with JSON `{"error": "..."}`. |
| **SEC-02** | NFR-01, 03; FR-13, 15 | Call `/users/me`, `/users/me/wrapped`, `/discover/clubs`, `/feed`, `/calendar` with malformed, expired (`-5 s`), unverified, and logged-out JWTs. | Every request returns HTTP `401`; logout revokes prior tokens globally. |
| **SEC-03** | NFR-03; FR-32, 39; R-08 | Test Admin against 12 student-only endpoints, non-admins against `/api/admin/*`, and lower roles against management/Captain routes. | Every unauthorized action returns HTTP `403` without mutating DB state. |
| **SEC-04** | NFR-02, 05; FR-25; R-01 | Scan raw responses of 19 read/login/upload-sign endpoints on seeded data and check non-requester proof access. | Zero occurrences of `password_hash`, `$2b$`, `SECRET_KEY`, `api_secret`, `proof_url`, `proof_public_id`; proof `403` for outsiders. |
| **SEC-05** | NFR-06 | Submit `' OR '1'='1` in Discover search/profile and `<script>alert('xss')</script>` in profile/comments. | Search returns `200` `[]`; payloads stored and returned verbatim as JSON data; tables intact. |

Every security case runs automatically under `pytest` with zero manual setup.

### 3.2 Performance Testing

Performance testing verifies `NFR-07`, `NFR-08`, and `NFR-16`:

| Test ID | NFRs / Risks | Tool & Setup | Pass Criterion |
|---|---|---|---|
| **PERF-01** | NFR-07; D-04; R-05 | `tests/test_performance.py`: seed SQLite, time login + 12 GET endpoints via `perf_counter()`. | Every endpoint returns `200` in `< 1.0 s`. |
| **PERF-02** | NFR-07, 16; R-09 | `python backend/scripts/benchmark_live.py --runs 5` on `https://clublibrary-api.vercel.app/api`: warm-up `/health` & `/health/db`, then 5 runs across 13 endpoints. | `/health/db` returns `{"database": "ok"}` after idle; all warm medians `< 1000 ms`; slowest noted. |
| **PERF-03** | NFR-08 | Chrome DevTools Lighthouse (mobile preset, incognito, 3 runs) on `https://clublibrary-web.vercel.app`. | Median First Contentful Paint (FCP) `<= 3.0 s`. |

Running both local (`PERF-01`) and deployed (`PERF-02`) benchmarks distinguishes ORM query bottlenecks from serverless network latency.

### 3.3 Load/Stress Testing

**Status: Not applicable (high-concurrency load/stress testing).**  
**Rationale:** Clublibrary runs strictly on free-tier services (`NFR-24`: Vercel Hobby, TiDB Cloud Starter 50M RU/month with `$0` throttle cap, Cloudinary 25 credits/month, ~500 Gmail/day). Sustained stress floods would risk throttling the shared TiDB cluster (`R-09`) before the 26 December demo without reflecting single-campus pilot traffic. Concurrency safety (`NFR-17`) is instead verified via DB unique constraints (`UNIT-01`), atomic transactions (`IT-03`, `IT-05`), idempotent mutations (`IT-06`, `IT-07`, `IT-09`), and 20-item pagination (`FR-73`, `FR-79`).

### 3.4 User Acceptance Testing

UAT verifies `NFR-09`–`NFR-14`, `NFR-20`, and `NFR-21` on the deployed web and Expo Go mobile apps:

| Test ID | NFRs | Environment & Owner | Tasks / Procedure | Pass Criterion |
|---|---|---|---|---|
| **UAT-01** | NFR-20 | Chrome, Firefox, Safari, Edge on `clublibrary-web.vercel.app` (Eslem) | Walk through login, Discover, club, join/follow, RSVP, calendar, post/comment, Admin dashboard. | All flows work cleanly without crashes on all 4 browsers. |
| **UAT-02** | NFR-10, 12–14 | `360 px`, tablet, desktop device modes + contrast checker (Eslem) | Inspect overflow, inline validation errors, English labels, WCAG AA `4.5:1` contrast. | Zero horizontal scroll `>= 360 px`; contrast `>= 4.5:1`. |
| **UAT-03** | NFR-11 | `>= 3` external ITU students on `clublibrary-web.vercel.app` (Eslem, Yusuf) | Unassisted: sign up/log in, discover & request to join a club, RSVP `going` to an event, view calendar. | All 3 students complete all tasks unassisted; issues logged. |
| **UAT-04** | NFR-21 | Physical Android & iOS devices via Expo Go (Melih) | Execute all student/member/manager/captain flows (no admin screens, `FR-34`). | All flows succeed on both Android and iOS. |
| **UAT-05** | NFR-09, 13–14 | Mobile app vs Style Guide & Wireframes (Melih) | Check shared palette/flows, English text, and `>= 48 px` button/tab touch targets. | Visual parity confirmed and targets `>= 48 px`. |

Each UAT case directly maps to the acceptance criteria in **Project Plan Section 1.4**.

---

## 4. Test Results

### 4.1 Implementation Summary and Test Coverage

**Build:** `main` @ `6c1f041` (2026-12-19) + QA suite `6d64ce0` (`feature/qa-nfr06-and-wrapped`, 2026-12-23)  
**Test environment:** Windows 11, Python `3.13.2`, `pytest 9.2.0`, `pytest-cov 7.1.0` (`coverage 7.18.0`), Flask `3.1.3`, SQLAlchemy `2.1.5` (temp SQLite); deployed benchmark on Vercel (`clublibrary-api.vercel.app`) + TiDB Cloud Starter.  
**Execution period and tester(s):** 2026-12-17 – 2026-12-24 · Backend & Live API: Yusuf Erdem Cıdık · Mobile: Melih Kart and friends (phones), Melih Kart with the AI assistant Claude Code (Jest, palette) *(Web/UAT: Eslem Azra Yılmaz — pending)*.

Each distinct test ID is counted once using its latest status. Unexecuted Web, Lighthouse, and web UAT IDs are marked **Not run** until Eslem logs observed outcomes.

| Test group | Planned | Implemented | Passed | Failed | Blocked | Not run |
|---|---:|---:|---:|---:|---:|---:|
| Integration (`IT-01`–`IT-12`) | 12 | 12 | 12 | 0 | 0 | 0 |
| Black box (`BB-01`–`BB-25`) | 25 | 25 | 25 | 0 | 0 | 0 |
| Unit (`UNIT-01`–`UNIT-10`) | 10 | 10 | 8 | 0 | 0 | 2 |
| Additional (`SEC`, `PERF`, `UAT`) | 13 | 13 | 9 | 0 | 0 | 4 |
| **Total** | **60** | **60** | **54** | **0** | **0** | **6** |

<!-- TODO [Eslem]: After executing UNIT-07..08, PERF-03, and UAT-01..03, update Passed/Not run totals and tester dates above. -->

All `54` executed test IDs (covering `92/92` backend `pytest` cases, `1,108/1,108` mobile `Jest` cases, and `13/13` live benchmark endpoints) passed with **0 failures**; the `6` **Not run** IDs await Eslem's observed web runs.

**Coverage method:** **Option 1 — Code Coverage Using a Test Tool**.

#### Option 1 — Code Coverage Using a Test Tool

**Tool, version, and command:** `pytest 9.2.0` + `pytest-cov 7.1.0` (`coverage 7.18.0`):
```bash
python -m pytest --cov=api --cov-report=term-missing tests
```
**Metric and scope:** **Statement (line) coverage** across runtime package `backend/api/` (`29` modules, `CMP-03`–`CMP-08`). Excluded: CLI scripts (`backend/scripts/`, tested separately by `test_seed.py`) and Alembic migrations (`backend/migrations/`).

**Code coverage (%) = 2,039 ÷ 2,265 × 100 = 90.02%**

| Modules (`backend/api/`) | CMP | Stmts | Miss | Covered | Coverage |
|---|---|---:|---:|---:|---:|
| `__init__`, `authz`, `config`, `errors`, `extensions`, `routes/health` | CMP-03 | 237 | 22 | 215 | 90.72% |
| `models/user`, `routes/{auth,users}`, `services/{auth,email,profile,wrapped}_service` | CMP-04 | 482 | 45 | 437 | 90.66% |
| `models/club`, `routes/{clubs,roles,club_requests,admin,follows}` | CMP-05 | 635 | 64 | 571 | 89.92% |
| `models/event`, `routes/events` | CMP-06 | 278 | 32 | 246 | 88.49% |
| `models/post`, `routes/{posts,post_interactions,discover}` | CMP-07 | 561 | 50 | 511 | 91.09% |
| `routes/uploads`, `services/media_service` | CMP-08 | 67 | 13 | 54 | 80.60% |
| `{models,routes,services}/__init__` | Shared | 5 | 0 | 5 | 100.00% |
| **Total (`backend/api/`)** | **CMP-03–08** | **2,265** | **226** | **2,039** | **90.02%** |

Backend statement coverage reached **90.02%**, with `100%` on `extensions`, `models/event`, `models/post`, `routes/uploads`, and `wrapped_service`. Uncovered lines are predominantly suppressed production I/O (`email_service.py` 56%, `media_service.py` 77%) and MySQL-only collation branches when running on SQLite.

<!-- TODO [Eslem] (budget: ~100 words): Add Web Vitest run summary (command, passed/total tests, coverage if collected). -->

**Mobile (`CMP-02`):** On 2026-12-24, `npx jest --coverage --collectCoverageFrom="src/**/*.{ts,tsx}"` (Jest `30.5.2`, Node.js `24.21.0`, run in two shards) passed `1,108/1,108` cases in `62/62` files. **Statement coverage is 3,297 ÷ 3,675 = 89.71%** of all source files: hooks 98.90%, components 94.29%, screens 93.38%, API modules 76.68%, and route files 54.55%. The API modules miss mainly the demo mode without a server, which the tests switch off; the route files only connect addresses to the tested screens.

### 4.2 Test Execution Results

| Run ID | Test ID(s) | Expected result | Actual result | Status | Evidence / defect ID |
|---|---|---|---|---|---|
| **RUN-01** | `IT-01`, `BB-01`–`03` | Auth sign-up, verify, login, logout, reset pass | `14/14` passed (`test_auth.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-02** | `IT-02`, `IT-03`, `BB-04`, `BB-08`, `UNIT-06` | RBAC, handover, uploads, profiles & `FR-80` pass | `15/15` passed (`test_rbac_and_profiles.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-03** | `IT-04`, `BB-09`–`14` | Club profile, memberships, RSVP prune & hidden list pass | `10/10` passed (`test_clubs_and_memberships.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-04** | `IT-05`, `BB-05`–`07`, `UNIT-02` | Requests, 5-min proof, dup mark, atomic approve/swap pass | `5/5` passed (`test_club_requests_and_admin.py`) | Passed | Retested after `DEF-01` |
| **RUN-05** | `IT-06`, `BB-15`, `UNIT-02` | Idempotent follow/unfollow & teaser limit pass | `2/2` passed (`test_follows.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-06** | `IT-07`, `BB-16`–`18` | Events, RSVP cutoff & highlighted calendar pass | `3/3` passed (`test_events_rsvp_calendar.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-07** | `IT-08`, `BB-19`, `BB-22` | Posts, cleanup, feeds & `author_id` omission pass | `3/3` passed (`test_posts_and_feeds.py`) | Passed | Retested after `DEF-02` |
| **RUN-08** | `IT-09`, `BB-20`–`21`, `UNIT-03` | Likes, oldest-first comments & moderation pass | `3/3` passed (`test_likes_and_comments.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-09** | `IT-10`, `BB-23`, `UNIT-03` | Turkish search, filters, like rank & 20/page pass | `6/6` passed (`test_discover.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-10** | `IT-11`, `BB-24`, `UNIT-04`–`05` | Istanbul Wrapped & idempotent seed invariants pass | `13/13` + `3/3` passed (`test_wrapped/seed.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-11** | `IT-12`, `BB-25` | Full HTTP-only E2E campus workflow passes | `1/1` passed (`test_e2e_workflows.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-12** | `UNIT-01` | All DB `UNIQUE`, `CHECK`, generated & `CASCADE` rules hold | `7/7` passed (`test_db_constraints.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-13** | `SEC-01`–`05`, `PERF-01` | Security matrix, `NFR-06` & `<1s` local perf pass | `6/6` + `1/1` passed | Passed | `pytest` (2026-12-23) |
| **RUN-14** | `PERF-02` | Live Vercel `/health/db` & 13 warm endpoints `< 1000 ms` | `13/13` passed (`215.4–626.5 ms` median) | Passed | `benchmark_live.py --runs 5` |
| **RUN-15** | `UNIT-07`–`08` | Web Vitest suite (13 files, 185 tests) passes | Not executed in this draft | Not run | <!-- TODO [Eslem] --> |
| **RUN-16** | `UNIT-09`–`10` | Mobile Jest suite (62 files, 1,108 cases) passes | `406/406` + `702/702` passed | Passed | `Jest` (2026-12-24) |
| **RUN-17** | `UAT-04`–`05` | Mobile flows, `48 px` targets & Style Guide parity pass | No step failed on Android or iOS; palette identical | Passed | Section 4.3 |

**Failures, blockers, and retests:**

| Defect ID | Affected tests | Observed problem & impact | Corrective action | Retest build / run | Status |
|---|---|---|---|---|---|
| **DEF-01** *(PR #23)* | `IT-05`, `BB-05`–`06`, `SEC-04` | Cloudinary signed delivery URLs ignored `expires_at` on free tier (`FR-25`). | Switched `signed_proof_url()` to `private_download_url()` (5-min expiry). | `40f36d3` / `RUN-04` | Resolved |
| **DEF-02** *(PR #28/#30)* | `IT-08`, `BB-09`, `BB-19` | Post JSON exposed `author_id` and club lists showed hidden members (`FR-80`). | Removed `author_id` from post JSON and filtered hidden members in `clubs.py`. | `d079b83` / `RUN-03`, `07` | Resolved |
| **DEF-03** *(`d079b83`)* | `UNIT-10`, `UAT-04` | Mobile calendar weekday headers misaligned with Monday-first grid. | Aligned headers in mobile calendar and added Jest regression test. | `39b0240` / `RUN-16` | Resolved |
| **DEF-04** *(PR #34)* | `PERF-02` | Initial 3-run live benchmark (Dec 17) hit one `3580.6 ms` cold-start spike on `/clubs/{id}/posts`. | Re-benchmarked after warm-up (`--runs 5`, `NFR-07`): `281.3–334.4 ms` (median `310.8 ms`). | `6c1f041` / `RUN-14` | Resolved |

Zero backend tests failed (`92/92` passed), and all four defects found during testing (`DEF-01`–`DEF-04`) were resolved and retested. One non-blocking hardening note: `events.py` still returns `created_by_id` on full event objects, which may be omitted in a future cleanup for parity with `DEF-02`. Web conclusions remain limited until `RUN-15`, `PERF-03`, and `UAT-01`–`03` are completed.

### 4.3 Additional Test Results

#### Security Results (`SEC-01`–`SEC-05`, `RUN-13`)
All five automated suites passed on 2026-12-23: `52` auto-discovered protected routes returned `401` without tokens (`SEC-01`); malformed, expired (`-5 s`), unverified, and logged-out tokens returned `401` across all sampled endpoints (`SEC-02`); Platform Admin was blocked (`403`) on all 12 student-only actions and lower roles were blocked on admin/management routes (`SEC-03`); 19 read/login/sign endpoints leaked zero secrets, hashes, or proof fields (`SEC-04`); `' OR '1'='1` and `<script>alert('xss')</script>` were handled strictly as plain data (`SEC-05`).

#### Performance & Idle Recovery Results (`PERF-01`, `PERF-02`, `RUN-13`–`RUN-14`)
Local seeded endpoints all passed `< 1.0 s` (`PERF-01`). On deployed Vercel + TiDB Cloud (`PERF-02`, 2026-12-23, `5` runs/endpoint after idle warm-up `/health` `2190.9 ms` & `/health/db` `1842.7 ms` -> `{"database": "ok"}`, satisfying `NFR-16`), all **13/13** endpoints passed `< 1000 ms` (`NFR-07`):

| Endpoint (`clublibrary-api.vercel.app/api`) | HTTP | Min (ms) | Median (ms) | Avg (ms) | Max (ms) | Warm `< 1000 ms` |
|---|---:|---:|---:|---:|---:|:---:|
| `POST /api/auth/login` | 200 | 626.5 | 626.5 | 626.5 | 626.5 | **PASS** |
| `GET /api/health/db` | 200 | 203.5 | 285.5 | 262.5 | 307.5 | **PASS** |
| `GET /api/users/me` | 200 | 206.2 | 215.4 | 219.1 | 242.9 | **PASS** |
| `GET /api/users/me/clubs` | 200 | 270.7 | 274.7 | 279.2 | 295.9 | **PASS** |
| `GET /api/users/me/wrapped` | 200 | 270.7 | 317.0 | 404.2 | 834.1 | **PASS** |
| `GET /api/clubs/30002` | 200 | 276.9 | 303.7 | 301.2 | 320.0 | **PASS** |
| `GET /api/clubs/30002/posts` | 200 | 281.3 | 310.8 | 306.0 | 334.4 | **PASS** |
| `GET /api/feed` | 200 | 301.1 | 303.7 | 363.1 | 586.1 | **PASS** |
| `GET /api/calendar` | 200 | 258.4 | 270.1 | 269.4 | 282.7 | **PASS** |
| `GET /api/discover/clubs` | 200 | 269.4 | 280.5 | 279.6 | 285.3 | **PASS** |
| `GET /api/discover/clubs?q=cevre` | 200 | 258.5 | 292.2 | 336.3 | 552.4 | **PASS** |
| `GET /api/discover/events` | 200 | 253.9 | 261.6 | 269.9 | 295.9 | **PASS** |
| `GET /api/discover/posts` | 200 | 260.5 | 278.2 | 274.8 | 289.2 | **PASS** |

The slowest endpoint by median is `POST /api/auth/login` (`626.5 ms`, due to `bcrypt`); all 12 warm GET endpoints averaged `219.1–404.2 ms` (medians `215.4–317.0 ms`), confirming generous margin below the `1000 ms` target.

#### Web Lighthouse, Cross-Browser & Usability Results (`PERF-03`, `UAT-01`–`UAT-03`)
<!-- TODO [Eslem] (budget: ~400 words): Record observed results for PERF-03 (Lighthouse mobile FCP median of 3 runs), UAT-01 (Chrome, Firefox, Safari, Edge), UAT-02 (360 px responsive & contrast), and UAT-03 (>= 3 external students usability walkthroughs: tasks, friction points, fixes). Update Section 4.1 & 4.2 statuses. -->
*Status: **Not run** — assigned to Eslem Azra Yılmaz.*

#### Mobile Device & Accessibility Results (`UAT-04`, `UAT-05`)
**UAT-04 — Passed.** Melih Kart and friends followed these flows by hand in Expo Go, with the deployed API and seeded data. The main flows (**bold**) were repeated on both an Android phone and an iPhone. No step failed.

| Role | Flows followed on the phones |
|---|---|
| Student | **Sign-up, e-mail verification, and login**; password reset with the e-mailed code; profile with photo; Discover; **follow and join request**; refusal of incomplete club requests; RSVP; **home feed and calendar**; likes and comments |
| Manager | Create and edit events; **publish, edit, and delete a post with photos and a video**; remove a member |
| Captain | Approve a member; edit the club page; change roles; hand over the Captain role |

The app has no administrator screens (`FR-34`), which a Jest test also checks.

**UAT-05 — Passed.**

- **Palette:** All 11 Style Guide colors have the same value in the mobile theme and in the website's stylesheet (compared by script).
- **Screens:** All 20 mobile screens of the Wireframes (`M-01`–`M-20`) are built.
- **Language:** The interface is in English; only content such as club names is Turkish.
- **Touch targets:** No button or tab under `48 px` was found on the phones. Jest tests assert this size for links, tabs, filter chips, Follow, and Like.

No new defect was found on the phones.

**Interpretation and next steps:** Backend functional, security, database-constraint, and live-performance verification is complete (`92/92` tests passed, `90.02%` statement coverage, `13/13` live endpoints `< 1000 ms`, `CMP-03/04/06/08` commentary and `DEF-01`–`DEF-04` review completed by Beyza), and so is mobile verification (`1,108/1,108` cases, `89.71%`, `UAT-04`–`05`). Before publishing `test-spec-v1.0` on 24 December and freezing `v1.0.0` on 25 December: (1) Eslem records Vitest (`RUN-15`), Lighthouse (`PERF-03`), cross-browser (`UAT-01`–`02`), and 3-student usability results (`UAT-03`), and (2) Yusuf finalizes totals, gets PR approval, and tags `test-spec-v1.0` targeting `docs/test-spec`.
