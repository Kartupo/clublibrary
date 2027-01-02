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
| **Submission date** | 2026-12-27 |
| **Document version** | 1.0 |

---

## Change Log

| Version | Date | Author(s) | Section(s) affected | Change type | Description of change |
|---|---|---|---|---|---|
| 0.1 | 2026-12-23 | Yusuf Erdem Cıdık | Cover Page, Sections 1–4 (all planning, backend white-box/coverage, 92 pytest runs, live Vercel benchmark) | Added | Initial Test Specification draft with verified backend results (`90.02%` coverage, `13/13` live endpoints `< 1000 ms`) and teammate TODO sections. |
| 0.2 | 2026-12-24 | Melih Kart | Sections 2.4.1–2.4.3, 4.1–4.3 (mobile parts) | Added | Mobile modules, `UNIT-09`/`UNIT-10`, Jest results and coverage (`RUN-16`), and Expo Go results (`UAT-04`, `UAT-05`, `RUN-17`). Corrected the number of mobile test cases from 782 to 1,108. |
| 0.3 | 2026-12-24 | Beyza Arısan | Cover Page, Sections 2.4.2, 4.2–4.3 | Added, Reviewed | Added `CMP-03/04/06/08` white-box isolation commentary for `UNIT-06` and reviewed `DEF-01`–`DEF-04` defect entries against the `92/92` passing backend suite on `main`. |
| 1.0 | 2026-12-27 | Melih Kart | Cover Page, Sections 1–4 | Added, Updated | Use case flows of `BB-01`–`BB-19` matched to the Requirements Specification; boundary notes, names of all mobile test files, and load test rationale (3.3) corrected. Added web modules, `UNIT-07`/`UNIT-08`, Vitest results and coverage (`RUN-15`), Lighthouse, browser, width, and contrast results (`RUN-18`–`RUN-21`), and `DEF-05`/`DEF-06`. Totals and next steps updated. |

---

## 1. Introduction

This Test Specification defines the test plan, black-box and white-box test designs, additional non-functional tests, and observed execution results for **Clublibrary**, a web and mobile social platform for student clubs and project teams at Istanbul Technical University (ITU).

All identifiers align with the **Project Plan (v1.1)** (`T-01`–`T-21`, `D-01`–`D-10`, `WBS-1.1`–`WBS-21.4`, `R-01`–`R-11`), **Requirements Specification (v1.1)** (`FR-01`–`FR-80`, `NFR-01`–`NFR-17`, `NFR-20`–`NFR-24`, `UT-01`–`UT-08`, `UC-01`–`UC-19`, `UC-21`–`UC-24`), and **Design Specification (v1.0)** (`CMP-01`–`CMP-08`). Section 2 details the strategy, test subjects, equivalence partitions, black-box cases, and white-box tests; Section 3 plans security, performance, load, and user acceptance testing; Section 4 reports observed results, code coverage, defects, and live benchmarks.

---

## 2. Test Plan

### 2.1 Testing Strategy

**Selected strategy:** Hybrid **Bottom-Up + Risk-Based** testing across three stages (Unit → Integration → System), combining automated backend (`pytest`), web (`Vitest`), and mobile (`Jest`) suites with targeted manual browser, device, and usability verification.

**Rationale:** Because `CMP-01` (web) and `CMP-02` (mobile) share one stateless Flask REST API (`CMP-03`–`CMP-08`), verifying database constraints, service helpers, and RBAC decorators first (Bottom-Up) catches core faults before UI integration. Prioritizing top project risks—role-hierarchy flaws (`R-08`), media upload/signature limits (`R-04`), secret exposure (`R-01`), and TiDB idle-connection/latency limits (`R-05`, `R-09`)—focuses QA effort on security and live-demo reliability.

| Stage | Components / behaviors under test | Environment & test data | Entry condition | Completion criterion |
|---|---|---|---|---|
| Unit | DB constraints (`D-05`), backend services, web helpers/UI (`CMP-01`), mobile hooks/screens (`CMP-02`) | `pytest 9.2.0` (temp SQLite, mocked SMTP/Cloudinary), `Vitest` (jsdom), `Jest` (RNTL) | Code compiles on feature branch | 100% pass; backend statement coverage `>= 85%` |
| Integration | All 13 Flask blueprints (`CMP-03`–`CMP-08`), live RBAC, atomic transactions, E2E HTTP flows | Flask `test_client()` + fresh per-test SQLite DB + `seed.py` dataset | Unit tests pass; schema/contracts frozen | All `IT-01`–`IT-12` and `BB-01`–`BB-25` pass; zero `500`s |
| System | Deployed Vercel web & API, TiDB Cloud, Cloudinary, Gmail SMTP, Expo Go build | Production seeded data (accounts in `README.md`), 4 browsers, Android/iOS Expo Go, `>= 3` students | Integration passes; `main` deployed | Warm API `< 1000 ms`, FCP `<= 3 s`, zero P0/P1 defects, UAT logged |

**Integration tests:** `IT-01`–`IT-12` send requests through the real routes to a temporary SQLite database. `RUN-01`–`RUN-11` in Section 4.2 name the test file and the checked behavior of each. One `pytest` case can be evidence for an `IT`, a `BB`, and a `UNIT` ID, because it checks the answer and the stored rows.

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

All eight components are covered across functional and quality requirements; external services (`UT-07` SMTP, `UT-08` Cloudinary) are mocked in automated tests and used for real in the manual tests (Section 4.3).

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

**Boundary notes:** The classes of one input do not overlap, because each has its own condition. Values directly at or beyond the limit are tested for passwords (`7` and `8` characters, `73` and `74` bytes), files per post (`11`), comments (`2001` characters), lists (`20` items, page `0`, `101` per page), and an event end equal to its start. File sizes and times use clear values (`2`, `12`, and `60 MB`; `0` and `31 s`; `1` and `5` minutes ago) instead of the exact limit. Exactly `72` bytes is tested in the mobile app only (`UNIT-09`). Not tested on the API: an empty e-mail (`EC-EM-I1`) or password (`EC-PW-I3`), a `study_year` above `8`, and `%` or `_` in a search. The tests separate validation (`400`), authorization (`403`), and conflict or rate-limit (`409`/`429`) answers.

#### 2.3.2 Black Box Test Cases

Each case maps to a Use Case and flow in **Requirements Specification Section 3.4** (`UC-01`–`UC-19`, `UC-21`–`UC-24`), testing valid and isolated invalid classes.

| Test ID | UC & Flow | FRs / ECs | Representative input(s) | Expected outcome |
|---|---|---|---|---|
| **BB-01** | UC-01 Main, A1–A2, E1–E3 | FR-01–11, 33; `EC-EM/PW/TK` | `Elif@ITU.edu.tr` + `is_admin=true`; `@gmail.com`, `7`-char/`37×'ğ'` pw; dup verified; unverified overwrite; `<30s` resend; expired token | Valid `201` (`is_admin=false`) + verify `200`; bad input `400`, dup `409`, cooldown `429`, expired `400`. |
| **BB-02** | UC-02 Main, E1–E3 | FR-12–15, 35 | Unverified login; wrong pw vs unknown e-mail; valid login -> `/me` -> `/logout` -> reuse JWT | Unverified `403`; wrong/unknown identical `401`; login `200`; post-logout reuse `401`. |
| **BB-03** | UC-03 Main, A1–A2, E1–E2 | FR-05, 11, 16–19 | Unknown vs known forgot-password; valid reset; replayed/expired reset link; old JWT | Identical `200` (no mail for unknown); reset `200`; replay/expired `400`; old JWT `401`. |
| **BB-04** | UC-04 Main, A1–A3, E1 | FR-20–22, 80; `EC-PR` | Edit profile & replace/remove photo; set `club_visibility` (`clubs_only`/`hidden`); view other profile; blank name / `study_year=-1` | Edits `200`, old photo deleted; other profile hides `email`/`club_visibility` & filters clubs; invalid `400`. |
| **BB-05** | UC-05 Main, A1, E1–E2 | FR-23–26; `EC-CR` | Valid `project_team` + PDF proof; `.docx` / `12 MB`; approved vs pending name dup; non-requester proof read | Stored `pending` (`201`), hidden on `/clubs/<id>` (`404`); bad proof `400`; approved clash `409`; proof `403`. |
| **BB-06** | UC-06 Main, A1, E1–E2, E4 | FR-27–29, 32, 34 | Admin lists queue (2 same-name pending); approves 1st then 2nd; rejects blank vs valid reason; student calls admin route | Duplicate pending flagged + 5-min proof URL; 1st approve `200` (Captain); 2nd `409`; blank reject `400`, valid `200`; student `403`. |
| **BB-07** | UC-07 Main, E1–E2 | FR-30–32, 34 | Admin reassigns Captain to member vs non-member vs self; non-admin attempts call | Atomic swap `200` (immediate RBAC effect); non-member/self `400`; non-admin `403`. |
| **BB-08** | UC-08 Main, A1–A2, E1–E2 | FR-36–40 | Captain promotes/demotes Manager & hands over to Member vs outsider; Manager attempts promotion | Valid changes `200` immediately; outsider `400`; non-Captain `403`. |
| **BB-09** | UC-09 Main, E1 | FR-41, 55, 80 | Non-member, Admin, Member open approved club with public + private + past events & hidden member | Non-member/Admin see 3-field teaser & omit hidden member; Member sees full event; pending club `404`. |
| **BB-10** | UC-21 Main, E2 | FR-42 | Manager/Captain edit description, contact, logo; Member/Student/Admin call `PATCH /clubs/<id>` | Manager/Captain `200` + old logo deleted; lower roles/Admin `403`. |
| **BB-11** | UC-10 Main, E1–E2 | FR-43–44, 48 | Non-member requests join twice; member requests join; Admin requests join; `GET /me/clubs` | 1st `201` (shown in `pending_requests`); dup/member `409`; Admin `403`. |
| **BB-12** | UC-22 Main, A1, E1–E2; UC-10 A1 | FR-45 | Manager approves Student 1; Captain rejects Student 2 -> Student 2 re-applies; Member attempts approval | Approve `200` (Member added); reject `200` (re-apply `201`); re-decide `400`; Member `403`. |
| **BB-13** | UC-11 Main, E1 | FR-46 | Captain tries to leave; Member leaves while holding upcoming private, public, and past RSVPs | Captain `400`; Member `200`, upcoming private RSVP pruned, public/past kept. |
| **BB-14** | UC-23 Main, A1, E1 | FR-47 | Manager removes Member vs Manager/Captain; Captain removes Manager vs self | Manager removes Member `200` (prunes private RSVPs), `403` on Manager/Captain; Captain removes Manager `200`, `403` on self. |
| **BB-15** | UC-12 Main, A1, E1–E2 | FR-48–50 | Student follows twice, unfollows twice; Admin follows; follower opens member-only event | 1st `201`, 2nd `200` (1 row); unfollow `200`; Admin `403`; follower sees teaser only. |
| **BB-16** | UC-13 Main, A1–A2, E1–E2 | FR-51–53, 56; `EC-EV` | Create valid vs past/`ends_at < starts_at`; edit `public -> members` with non-member RSVPs; delete; Member creates | Valid `201`; bad time `400`; narrowing prunes non-member RSVPs (`200`); delete cascades (`200`); Member `403`. |
| **BB-17** | UC-14 Main, A1–A2, E1–E3 | FR-54–59; `EC-EV` | Open public vs private event; RSVP before vs after `starts_at`; answer changed to `not_going`; non-member/Admin RSVP | Public `200`; private `403` for non-member; valid RSVP `200`; started `400`; Admin `403`. |
| **BB-18** | UC-15 Main | FR-60–62 | Student with joined (all), followed (public/private), and external public `going` events calls `/api/calendar` | Deduplicated upcoming authorized events `starts_at ASC`, `highlighted=true` on `going`; excludes past & followed private. |
| **BB-19** | UC-16 Main, A1–A2, E1, E3 | FR-63–67; `EC-PS` | Publish text/media/mixed; empty/`11` files/`.gif`/`12 MB` photo/`60 MB` video; edit & delete; Member publishes | Valid `201` (no `author_id`); invalid `400`; removed media cleaned up & likes/comments cascaded; Member `403`. |
| **BB-20** | UC-17 Main, A1–A2, E1–E4 | FR-68–69 | Like twice, unlike; add valid vs blank/`2001`-char comment; list comments; delete own; Admin writes | Likes idempotent (`201`/`200`); bad comment `400`; oldest-first (`20/page`); own delete `200`; Admin `403`. |
| **BB-21** | UC-24 Main, E1 | FR-70 | Club Manager/Captain delete student's comment; Member & other-club Captain attempt delete | Post's club Manager/Captain `200`; Member & other-club Captain `403`. |
| **BB-22** | UC-18 Main, A1 | FR-71–74 | Member+follower of Club A (30 posts) + follower of Club B (15 posts) pages `/feed` & `/clubs/{A}/posts` | 45 deduplicated posts newest-first (`20, 20, 5`); Club A (`20, 10`); new user empty. |
| **BB-23** | UC-19 Main, A1–A2, E1 | FR-75–79; `EC-DS` | Browse clubs/events/posts; Turkish `q=cevre`/`isik`; combined filters; 25-club paging; query pending/private/past | Accurate Turkish search, like-ranked posts, `20/page` paging, strict `FR-78` exclusions. |
| **BB-24** | Monthly Wrapped | Extended; `EC-DS-V2/I3` | Default month, `2026-11`, `2026-13`, `2027-01`, Istanbul midnight boundary (`2026-11-30T22:00Z`) | Accurate Istanbul-month counts (`200`); invalid/future month `400`. |
| **BB-25** | Full E2E Campus Flow | T-03–T-18, FR-80 | Pure HTTP lifecycle across 3 new students + 1 Admin from `/register` to handover & leave | Every step succeeds across 12 of the 13 blueprints (all except `health`). |

All 23 Use Cases in **Requirements Specification v1.1** (`UC-01`–`UC-19`, `UC-21`–`UC-24`), `FR-80`, and Monthly Wrapped are traced to black-box test cases above. Flows that depend on the applications or on time are checked elsewhere: a saved login (UC-02 A1: `UNIT-09`), an expired session (UC-02 A2: `SEC-02`), a refused photo or logo (UC-04 E2, UC-21 E1: `UNIT-07`, `UNIT-09`), cancelling (UC-11 A1: `UNIT-10`), a failed upload (UC-16 E2: `UNIT-10`), a deleted event (UC-15 E1: `UNIT-10`), and a page that cannot be loaded (UC-18 E1: `UNIT-07`, `UNIT-09`). No test covers an approval that fails part-way (UC-06 E3), cancelling a Captain change (UC-07 A1), or the calendar after an answer changes to not going (UC-15 A1).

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

| Layer | Modules (`frontend/`) | Key functions / components | Verified logic |
|---|---|---|---|
| **Library & hooks** | `lib/{api,session,navigation,dates,posts,uploads,discover}`, `lib/use-*` | `request`, `endSession`, `safeNextPath`, `parseUtc`, `fileProblem`, `usePagedList`, `useAction` | Session end on `401`, no redirect to other sites, local time, file limits, retry, double clicks. |
| **Components** | `components/{club,event,calendar,post,discover,admin,club-request,wrapped}` | `MonthCalendar`, `EventMap`, `PostWindow`, `AdminRequests`, `WrappedStory` | Actions per role, form mistakes, filters in the address, month view, reduced motion. |
| **Pages** | `app/` | Login, sign-up, and password pages | Messages and links; most page files only pass data to components. |

##### Mobile Application (`CMP-02`)

| Layer | Modules (`mobile/src/`) | Key functions / components | Verified logic |
|---|---|---|---|
| **API** | `api/{client,session,auth,users,clubs,events,posts,discover,uploads}` | `request`, `loadSession`, `passwordProblem`, `mediaProblem`, `uploadFile`, `foldTurkish` | Requests and server errors, 72-byte password, file limits, Turkish search. |
| **Hooks & context** | `hooks/`, `context/{SessionContext,LeaveGuard}` | `useRemoteData`, `usePagedList`, `useAction`, `useLike`, `useSession` | Retry, 20-item pages without duplicates, double taps, undoing a failed like, session end on `401`. |
| **Components** | `components/` | `MonthCalendar`, `GlassTabBar`, `PostGallery`, `DiscoverFilters` | Weekday alignment, `48 px` targets, screen-reader labels. |
| **Screens & routes** | `screens/`, `app/` | `ClubScreen`, `EventFormScreen`, `PostComposerScreen`, `ManageMemberScreen` | Form validation, actions per role, login guard, no admin screens (`FR-34`). |

#### 2.4.2 Unit Tests and Required Mocks

| Test ID | CMP | Test file(s) (`tests/`) | Target source artifact(s) | Cases | Mocks / Test doubles |
|---|---|---|---|---:|---|
| **UNIT-01** | CMP-05–07 | `test_db_constraints.py` | `models/{user,club,event,post}.py` | 7 | Per-test `tmp_path` SQLite DB (`conftest.py`); direct `IntegrityError` & `CASCADE` checks. |
| **UNIT-02** | CMP-05 | `test_club_requests_and_admin.py`, `test_follows.py` | `routes/{club_requests,admin,follows}.py`, `media_service.py` | 7 | `MEDIA_SUPPRESS_DELETE`, synthetic `CLOUDINARY_URL`, `tmp_path` SQLite. |
| **UNIT-03** | CMP-07 | `test_likes_and_comments.py`, `test_discover.py` | `routes/{post_interactions,discover}.py` | 9 | `tmp_path` SQLite (`_turkish_fold`), `seed_database()`. |
| **UNIT-04** | CMP-04 | `test_wrapped.py` | `services/wrapped_service.py`, `routes/users.py` | 13 | Fixed `NOW` (`2026-12-17T12:00Z`) for Istanbul month boundaries; `tmp_path` SQLite. |
| **UNIT-05** | D-05 | `test_seed.py` | `backend/scripts/seed.py` | 3 | `tmp_path` SQLite; double-run idempotency & invariant checks. |
| **UNIT-06** | CMP-03, 04, 06, 08 | `test_auth.py`, `test_rbac_and_profiles.py`, `test_clubs_and_memberships.py`, `test_events_rsvp_calendar.py`, `test_posts_and_feeds.py` | `authz`, `auth/profile/media` services, core routes | 45 | `MAIL_SUPPRESS_SEND` (`mail_outbox`), `MEDIA_SUPPRESS_DELETE` (`deleted_media`), synthetic `CLOUDINARY_URL`, `tmp_path` SQLite. |
| **UNIT-07** | CMP-01 | `lib`, `hooks` in `frontend/__tests__/` | `frontend/lib/` | 42 | Vitest + jsdom; written server answers, `XMLHttpRequest`, browser history. |
| **UNIT-08** | CMP-01 | 11 files in `frontend/__tests__/`: `components`, `composer`, `discover`, `events`, `event-map`, `calendar-month`, `post`, `requests`, `welcome`, `wrapped`, `wrapped-reduced-motion` | `frontend/{components,app}/` | 143 | Vitest + jsdom; `fetch`, `next/navigation`, `lib/uploads`, fixed clock, `matchMedia`. |
| **UNIT-09** | CMP-02 | 20 files in `mobile/__tests__/`: `auth`, `clubs`, `discover`, `display`, `events`, `LeaveGuard`, `pickers`, `posts`, `preferences`, `SessionContext`, `uploads`, `useAction`, `useAnnouncement`, `useKeyboardVisible`, `useLike`, `usePagedList`, `useReducedMotion`, `useRemoteData`, `useRouteHelpers`, `users` | `mobile/src/{api,hooks,context}/`, `display.ts`, `pickers.ts`, `preferences.ts` | 406 | Jest; `fetch` with written answers, `expo-secure-store` in memory, Expo file pickers, `expo-router`, `api/auth` (session tests), fixed clock. |
| **UNIT-10** | CMP-02 | 42 files in `mobile/__tests__/`: `Button`, `CalendarScreen`, `ClubRequestScreen`, `ClubScreen`, `ClubsScreen`, `DiscoverScreen`, `EditClubScreen`, `EditProfileScreen`, `EventFormScreen`, `EventRow`, `EventScreen`, `Feedback`, `ForgotPasswordScreen`, `FormSection`, `GlassTabBar`, `HeaderMenu`, `HomeFeedScreen`, `InterestChips`, `InterestsField`, `LoginScreen`, `ManageMemberScreen`, `MonthCalendar`, `Motion`, `MyRequestsScreen`, `navigation`, `PillTabs`, `PostCard`, `PostComposerScreen`, `PostGallery`, `PostScreen`, `PostVideo`, `ProfileHeaderCard`, `ProfileScreen`, `ResetPasswordScreen`, `ScreenHeader`, `SelectField`, `SignUpScreen`, `Skeleton`, `SlideChoice`, `TabHeader`, `UserProfileScreen`, `VerifyEmailScreen` | `mobile/src/{screens,components,app}/` | 702 | Jest + RNTL; `fetch`, `expo-secure-store`, file pickers, `expo-video`, and the clock; navigation runs the real `expo-router`. The API address can never resolve, so no test reaches a real server. |

Each web and mobile test file is named after the module, screen, or group of components it tests.

**`CMP-03/04/06/08` white-box isolation (`UNIT-06`):** Each test runs against a fresh `tmp_path` SQLite database (`conftest.py`) with dialect compiler hooks in `extensions.py` translating TiDB's `_utf8mb4` computed-column and `ON UPDATE` clauses without altering MySQL DDL. In `CMP-03` and `CMP-04`, `MAIL_SUPPRESS_SEND=True` diverts outgoing verification and reset messages into an in-memory `mail_outbox` so tests extract real `itsdangerous` tokens (24 h verification and 30 min password-reset payloads embedding `password_hash[-16:]`), verify 30 s cooldowns (`FR-11`), exercise bcrypt's 72-byte UTF-8 boundary (`FR-05`), and assert microsecond-safe `sessions_valid_after` revocation (`FR-15`) and live DB role checks (`FR-39`). In `CMP-08`, a synthetic `CLOUDINARY_URL` executes genuine `api_sign_request` HMAC signing across all five policies (confirming `api_secret` never leaks), while `MEDIA_SUPPRESS_DELETE=True` captures `delete_cloudinary_asset()` calls in `deleted_media` to confirm old profile photos, club logos, and edited/deleted post assets are purged only after commits (`FR-21`, `FR-42`, `FR-66`). In `CMP-06` and `CMP-07`, `UNIT-06` validates ISO-8601 UTC parsing, past-start rejection, 3-field member-only teasers (`FR-55`), transactional RSVP pruning (`FR-46`, `FR-47`, `FR-53`), and deduplicated 20-item club/home feeds (`FR-71`–`FR-73`). All four backend/mobile defects in Section 4.2 (`DEF-01`–`DEF-04`) were verified as resolved and covered by regression tests (`92/92` passing on `main`).

**Mocking rationale:** Backend tests replace TiDB Cloud with a per-test SQLite file to run offline without consuming free-tier Request Units (`R-09`). Gmail SMTP is captured in memory (`mail_outbox`) to protect the ~500 e-mails/day quota (`R-03`) and enable deterministic token extraction. Cloudinary deletes are intercepted (`deleted_media`) to verify cleanup without touching cloud assets, while upload signatures and `private_download_url` still execute real SDK signing. Web and mobile tests write the server's answers themselves, so errors and slow answers can be produced at will. Navigation, storage, file pickers, and video are replaced because the test runner has no browser or phone, and a fixed clock keeps dates stable.

#### 2.4.3 Testing Tools

| Tool | Version | Scope | Purpose |
|---|---|---|---|
| **pytest** | `9.2.0` | Backend (`tests/`) | Automated unit, API integration, DB constraint, security, E2E, and local perf tests. |
| **pytest-cov / coverage** | `7.1.0` / `7.18.0` | Backend (`backend/api/`) | Statement coverage measurement (`pytest --cov=api --cov-report=term-missing tests`). |
| **Vitest + Testing Library** | `4.1.12` / `16.3.3` | Web (`frontend/__tests__/`) | Automated unit and React component tests (13 files, 185 tests). |
| **Jest + RNTL** | `30.5.2` / `14.1.1` | Mobile (`mobile/__tests__/`) | Automated unit, hook, and screen tests (62 files, 1,108 cases). |
| **`benchmark_live.py`** | Python 3.13 stdlib | Deployed Vercel API | Multi-run warm latency benchmark (`< 1000 ms`) & `/api/health/db` idle recovery. |
| **Lighthouse** | `12.8.2` | Deployed Web | Mobile FCP (`<= 3 s`). |
| **axe-core, Puppeteer, Playwright** | `4.14.1`, `26.3`, `1.66` | Deployed Web | Contrast, page widths, and flows in the browsers. |
| **Expo Go** | Current stable | Mobile | Android/iOS device tests. |

Backend test tools live in `backend/requirements-dev.txt`, keeping Vercel runtime deployments minimal while preserving one-command reproducibility.

---

## 3. Additional Tests (Plan)

### 3.1 Security Testing

Automated security tests (`tests/test_security_and_rbac.py`) verify `NFR-01`–`NFR-03`, `NFR-05`, `NFR-06`, `R-01`, and `R-08`:

| Test ID | NFRs / Risks | Procedure & Inputs | Pass Criterion |
|---|---|---|---|
| **SEC-01** | NFR-01, 03; FR-35 | Auto-discover all `/api/*` rules via `app.url_map`; send unauthenticated requests to all 56 protected route-methods. | Every protected route returns HTTP `401` with JSON `{"error": "..."}`. |
| **SEC-02** | NFR-01, 03; FR-13, 15 | Call `/users/me`, `/users/me/wrapped`, `/discover/clubs`, `/feed`, `/calendar` with malformed, expired (`-5 s`), unverified, and logged-out JWTs. | Every request returns HTTP `401`; logout revokes prior tokens globally. |
| **SEC-03** | NFR-03; FR-32, 39; R-08 | Test Admin against 12 student-only endpoints, non-admins against `/api/admin/*`, and lower roles against management/Captain routes. | Every unauthorized action returns HTTP `403` without mutating DB state. |
| **SEC-04** | NFR-02, 05; FR-25; R-01 | Scan raw responses of 20 read/login/upload-sign endpoints on seeded data and check non-requester proof access. | Zero occurrences of `password_hash`, `$2b$`, `SECRET_KEY`, `api_secret`, `proof_url`, `proof_public_id`; proof `403` for outsiders. |
| **SEC-05** | NFR-06 | Submit `' OR '1'='1` in Discover search/profile and `<script>alert('xss')</script>` in profile/comments. | Search returns `200` `[]`; payloads stored and returned verbatim as JSON data; tables intact. |

Every security case runs automatically under `pytest` with zero manual setup. Two checks are made by hand: `curl` must be redirected from plain HTTP to HTTPS (`NFR-04`), and a search of the Git history of `main` must find no real secret (`NFR-05`).

### 3.2 Performance Testing

Performance testing verifies `NFR-07`, `NFR-08`, and `NFR-16`:

| Test ID | NFRs / Risks | Tool & Setup | Pass Criterion |
|---|---|---|---|
| **PERF-01** | NFR-07; D-04; R-05 | `tests/test_performance.py`: seed SQLite, time login + 12 GET endpoints via `perf_counter()`. | Every endpoint returns `200` in `< 1.0 s`. |
| **PERF-02** | NFR-07, 16; R-09 | `python backend/scripts/benchmark_live.py --runs 5` on `https://clublibrary-api.vercel.app/api`: warm-up `/health` & `/health/db`, then 5 runs across 13 endpoints. | `/health/db` returns `{"database": "ok"}` after idle; all warm medians `< 1000 ms`; slowest noted. |
| **PERF-03** | NFR-08 | Lighthouse (mobile preset, new browser profile, 3 runs) on `https://clublibrary-web.vercel.app`. | Median First Contentful Paint (FCP) `<= 3.0 s`. |

Running both local (`PERF-01`) and deployed (`PERF-02`) benchmarks distinguishes ORM query bottlenecks from serverless network latency.

### 3.3 Load/Stress Testing

**Status: Not applicable (high-concurrency load/stress testing).**  
**Rationale:** No requirement states a number of simultaneous users; `NFR-07` limits the time of single requests, which `PERF-01` and `PERF-02` measure. Clublibrary also runs strictly on free-tier services (`NFR-24`: Vercel Hobby, TiDB Cloud Starter 50M RU/month with `$0` throttle cap, Cloudinary 25 credits/month, ~500 Gmail/day). A sustained load test could use up the shared TiDB quota (`R-09`) needed for the demo and presentation, and a local one would measure another server and database. The related risk of `NFR-17`, the same action sent twice, is covered by DB unique constraints (`UNIT-01`), Captain changes and approvals (`IT-03`, `IT-05`), and repeated follows, RSVPs, and likes (`IT-06`, `IT-07`, `IT-09`). These tests send the requests one after the other; two requests at exactly the same moment were not tested.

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

**Build:** release `v1.0.0`.  
**Test environment:** Windows 11, Python `3.13.2`, `pytest 9.2.0`, `pytest-cov 7.1.0` (`coverage 7.18.0`), Flask `3.1.3`, SQLAlchemy `2.1.5` (temp SQLite), Node.js `24.21.0` (web and mobile suites); deployed tests on Vercel + TiDB Cloud Starter with the seeded demo data.  
**Execution period and tester(s):** 2026-12-17 – 2026-12-27. Backend and live API: Yusuf Erdem Cıdık. Phones and web: Melih Kart with Onur Taban and Mehmet Kart; Beyza Arısan with Hasan Pul and Ecren Çepni. Jest, palette, and most web tests: Melih Kart with the AI assistant Claude Code.

Each distinct test ID is counted once using its latest status.

| Test group | Planned | Implemented | Passed | Failed | Blocked | Not run |
|---|---:|---:|---:|---:|---:|---:|
| Integration (`IT-01`–`IT-12`) | 12 | 12 | 12 | 0 | 0 | 0 |
| Black box (`BB-01`–`BB-25`) | 25 | 25 | 25 | 0 | 0 | 0 |
| Unit (`UNIT-01`–`UNIT-10`) | 10 | 10 | 10 | 0 | 0 | 0 |
| Additional (`SEC`, `PERF`, `UAT`) | 13 | 13 | 12 | 1 | 0 | 0 |
| **Total** | **60** | **60** | **59** | **1** | **0** | **0** |

`59` of `60` test IDs passed, covering `92/92` backend `pytest`, `185/185` web `Vitest`, and `1,108/1,108` mobile `Jest` cases and `13/13` live benchmark endpoints. `UAT-02` failed only in its contrast part, because of two known issues on the website (`DEF-05`, `DEF-06`).

**Coverage method:** **Option 1 — Code Coverage Using a Test Tool**.

#### Option 1 — Code Coverage Using a Test Tool

**Tool, version, and command:** `pytest 9.2.0` + `pytest-cov 7.1.0` (`coverage 7.18.0`):

```bash
python -m pytest --cov=api --cov-report=term-missing tests
```

**Metric and scope:** **Statement (line) coverage** across runtime package `backend/api/` (`30` files, `CMP-03`–`CMP-08`). Excluded: CLI scripts (`backend/scripts/`, tested separately by `test_seed.py`) and Alembic migrations (`backend/migrations/`).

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

Backend statement coverage reached **90.02%**, with `100%` on `extensions`, `models/event`, `models/post`, `routes/uploads`, and `wrapped_service`. Of the `226` uncovered statements, `103` return an error that no test triggers, and `30` send real e-mails or delete real files, which the tests suppress (`email_service.py` 56%, `media_service.py` 77%). The rest are mainly early returns, database error handling, and MySQL-only code.

**Web (`CMP-01`):** On 2026-12-22, `npx vitest run --coverage --coverage.include="{app,components,lib}/**/*.{ts,tsx}"` (Vitest `4.1.12`, with `@vitest/coverage-v8` installed for this run) passed `185/185` cases in `13/13` files. A first run could not start 3 files because the package `motion` was not installed; after a clean install all passed. **Statement coverage is 2,657 ÷ 3,436 = 77.33%** of all source files: `lib` 85.52%, `components` 78.68%, and `app` 39.22%. The password reset form, the verification page, and the profile pages have no unit test.

**Mobile (`CMP-02`):** On 2026-12-24, `npx jest --coverage --collectCoverageFrom="src/**/*.{ts,tsx}"` (Jest `30.5.2`, Node.js `24.21.0`, run in two shards) passed `1,108/1,108` cases in `62/62` files. **Statement coverage is 3,297 ÷ 3,675 = 89.71%** of all source files: hooks 98.90%, components 94.29%, screens 93.38%, API modules 76.68%, and route files 54.55%. The API modules miss mainly the demo mode without a server, which the tests switch off; the route files only connect addresses to the tested screens.

**All three parts together: 7,993 ÷ 9,376 = 85.25%.**

### 4.2 Test Execution Results

| Run ID | Test ID(s) | Expected result | Actual result | Status | Evidence / defect ID |
|---|---|---|---|---|---|
| **RUN-01** | `IT-01`, `BB-01`–`03`, `UNIT-06` | Auth sign-up, verify, login, logout, reset pass | `14/14` passed (`test_auth.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-02** | `IT-02`, `IT-03`, `BB-04`, `BB-08`, `UNIT-06` | RBAC, handover, uploads, profiles & `FR-80` pass | `15/15` passed (`test_rbac_and_profiles.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-03** | `IT-04`, `BB-09`–`14`, `UNIT-06` | Club profile, memberships, RSVP prune & hidden list pass | `10/10` passed (`test_clubs_and_memberships.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-04** | `IT-05`, `BB-05`–`07`, `UNIT-02` | Requests, 5-min proof, dup mark, atomic approve/swap pass | `5/5` passed (`test_club_requests_and_admin.py`) | Passed | Retested after `DEF-01` |
| **RUN-05** | `IT-06`, `BB-15`, `UNIT-02` | Idempotent follow/unfollow & teaser limit pass | `2/2` passed (`test_follows.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-06** | `IT-07`, `BB-16`–`18`, `UNIT-06` | Events, RSVP cutoff & highlighted calendar pass | `3/3` passed (`test_events_rsvp_calendar.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-07** | `IT-08`, `BB-19`, `BB-22`, `UNIT-06` | Posts, cleanup, feeds & `author_id` omission pass | `3/3` passed (`test_posts_and_feeds.py`) | Passed | Retested after `DEF-02` |
| **RUN-08** | `IT-09`, `BB-20`–`21`, `UNIT-03` | Likes, oldest-first comments & moderation pass | `3/3` passed (`test_likes_and_comments.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-09** | `IT-10`, `BB-23`, `UNIT-03` | Turkish search, filters, like rank & 20/page pass | `6/6` passed (`test_discover.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-10** | `IT-11`, `BB-24`, `UNIT-04`–`05` | Istanbul Wrapped & idempotent seed invariants pass | `13/13` + `3/3` passed (`test_wrapped/seed.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-11** | `IT-12`, `BB-25` | Full HTTP-only E2E campus workflow passes | `1/1` passed (`test_e2e_workflows.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-12** | `UNIT-01` | All DB `UNIQUE`, `CHECK`, generated & `CASCADE` rules hold | `7/7` passed (`test_db_constraints.py`) | Passed | `pytest` (2026-12-23) |
| **RUN-13** | `SEC-01`–`05`, `PERF-01` | Security matrix, `NFR-06` & `<1s` local perf pass | `6/6` + `1/1` passed | Passed | `pytest` (2026-12-23) |
| **RUN-14** | `PERF-02` | Live Vercel `/health/db` & 13 warm endpoints `< 1000 ms` | `13/13` passed (`215.4–626.5 ms` median) | Passed | `benchmark_live.py --runs 5` |
| **RUN-15** | `UNIT-07`–`08` | Web Vitest suite (13 files, 185 tests) passes | `42/42` + `143/143` passed | Passed | `Vitest` (2026-12-22) |
| **RUN-16** | `UNIT-09`–`10` | Mobile Jest suite (62 files, 1,108 cases) passes | `406/406` + `702/702` passed | Passed | `Jest` (2026-12-24) |
| **RUN-17** | `UAT-04`–`05` | Mobile flows, `48 px` targets & Style Guide parity pass | No step failed on Android or iOS; palette identical | Passed | Section 4.3 |
| **RUN-18** | `PERF-03` | Median FCP `<= 3.0 s` | `1.37 s` (`1.41`, `0.97`, `1.37`) | Passed | Lighthouse (2026-12-22) |
| **RUN-19** | `UAT-01` | Flows work in 4 browsers | No failure in Chrome, Edge, Firefox, and Safari | Passed | Section 4.3 |
| **RUN-20** | `UAT-02` | No sideways scrolling; contrast `>= 4.5:1` | No sideways scrolling; contrast too low in two places | Failed | `DEF-05`, `DEF-06` |
| **RUN-21** | `UAT-03` | 3 outside students finish all tasks unassisted | All finished without help | Passed | Section 4.3 |

**Failures, blockers, and retests:**

| Defect ID | Affected tests | Observed problem & impact | Corrective action | Retest build / run | Status |
|---|---|---|---|---|---|
| **DEF-01** *(PR #23)* | `IT-05`, `BB-05`–`06`, `SEC-04` | Cloudinary signed delivery URLs ignored `expires_at` on free tier (`FR-25`). | Switched `signed_proof_url()` to `private_download_url()` (5-min expiry). | `40f36d3` / `RUN-04` | Resolved |
| **DEF-02** *(PR #28/#30)* | `IT-08`, `BB-09`, `BB-19` | Post JSON exposed `author_id` and club lists showed hidden members (`FR-80`). | Removed `author_id` from post JSON and filtered hidden members in `clubs.py`. | `d079b83` / `RUN-03`, `07` | Resolved |
| **DEF-03** *(`d079b83`)* | `UNIT-10`, `UAT-04` | Mobile calendar: on some screens Sunday moved to the next line, so dates stood under the wrong weekday. | Each week is now its own row; Jest regression test added. | `39b0240` / `RUN-16` | Resolved |
| **DEF-04** *(PR #34)* | `PERF-02` | Initial 3-run live benchmark (Dec 17) hit one `3580.6 ms` cold-start spike on `/clubs/{id}/posts`. | Re-benchmarked after warm-up (`--runs 5`, `NFR-07`): `281.3–334.4 ms` (median `310.8 ms`). | `6c1f041` / `RUN-14` | Resolved |
| **DEF-05** | `UAT-02` | Web calendar: in the List/Month switch, the view that is not selected has `muted` text on the sand-colored switch, `4.21:1` instead of `4.5:1`. | None in `v1.0.0`, which is already released; darker text recommended. | — | Open, known issue |
| **DEF-06** | `UAT-02` | Start page: white text lies directly on the moving color circle. Where the circle turns sand, "Log in" falls to `1.98:1` and the intro text to `2.34:1`. The title falls below its limit of `3:1` for a moment. | None in `v1.0.0`, which is already released; darker layer behind the text recommended. | — | Open, known issue |

No backend, web, or mobile suite has a failing test, and `DEF-01`–`DEF-04` were resolved and retested. `DEF-05` and `DEF-06` are known issues of `v1.0.0`. They block no function: the start page has a second "Log in" button at the top with about `10:1`, and the calendar switch is just below the limit. People with weak sight may still have difficulty reading these texts. One open point: `events.py` still returns `created_by_id` in full events; it could be removed like `author_id` in `DEF-02`. **Limits:** nothing is claimed about how easily new students sign up (part of `NFR-11`) or about equal requests sent at the same moment (`NFR-17`).

### 4.3 Additional Test Results

#### Security Results (`SEC-01`–`SEC-05`, `RUN-13`)

All five automated tests passed on 2026-12-23: `56` auto-discovered protected routes returned `401` without tokens (`SEC-01`); malformed, expired (`-5 s`), unverified, and logged-out tokens returned `401` across all sampled endpoints (`SEC-02`); Platform Admin was blocked (`403`) on all 12 student-only actions and lower roles were blocked on admin/management routes (`SEC-03`); 20 read/login/sign endpoints leaked zero secrets, hashes, or proof fields (`SEC-04`); `' OR '1'='1` and `<script>alert('xss')</script>` were handled strictly as plain data (`SEC-05`). By hand, the website and the API answered plain HTTP with a `308` redirect to HTTPS (2026-12-27), and a search of the 111 commits of `main` found only placeholders and test values (2026-12-22).

#### Performance & Idle Recovery Results (`PERF-01`, `PERF-02`, `RUN-13`–`RUN-14`)

Local seeded endpoints all passed `< 1.0 s` (`PERF-01`). On deployed Vercel + TiDB Cloud (`PERF-02`, 2026-12-23, `5` runs/endpoint (login once) after idle warm-up `/health` `2190.9 ms` & `/health/db` `1842.7 ms` -> `{"database": "ok"}`, satisfying `NFR-16`), all **13/13** endpoints passed `< 1000 ms` (`NFR-07`):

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

The slowest endpoint by median is `POST /api/auth/login` (`626.5 ms`, due to `bcrypt`); all 12 warm GET endpoints averaged `219.1–404.2 ms` (medians `215.4–317.0 ms`), well below the `1000 ms` target.

#### Web Lighthouse, Cross-Browser & Usability Results (`PERF-03`, `UAT-01`–`UAT-03`)

**PERF-03 — Passed.** Three Lighthouse runs (`12.8.2`, mobile, new browser profile each time) on the start page gave a First Contentful Paint of `1.41`, `0.97`, and `1.37 s`; the median of `1.37 s` is well below `3.0 s`.

**UAT-01 — Passed.**

| Browser | Tested | Result |
|---|---|---|
| Chrome 159, Edge 159, Firefox 162 (2026-12-22, by script) | Login; follow and join request; publish, edit, and delete a post with photos and a video; home feed; calendar; 27 pages opened, including the administrator's | No failure |
| Chromium 152 (2026-12-22, step by step by Claude Code) | All flows of `UAT-01`, also RSVP, comments, and the approval of club requests | No failure |
| Safari on an iPhone (Mehmet Kart, by hand) | All flows of `UAT-01`, including the administrator's page | No failure |
| Own browsers of Onur Taban, Hasan Pul, and Ecren Çepni (by hand) | The same flows | No failure |

**UAT-02 — Failed in contrast; width and text passed.**

- **Width:** None of the 27 pages scrolls sideways at `360`, `768`, or `1280 px` in Chrome, Edge, Firefox, and WebKit, the engine of Safari (81 checks each).
- **Text:** Sign-up, club request, and event forms say what is wrong when data is missing or invalid. The interface is in English; only names of clubs and places are Turkish.
- **Contrast:** axe-core checked the 27 pages at `360` and `1280 px`. For text over pictures and gradients, a script compared the text color with the pixels behind it. Two places are below `4.5:1`: the start page (`DEF-06`) and the calendar switch (`DEF-05`). On the Wrapped page only the first card was measured; its small heading lies at the limit (`4.2`–`4.7:1`). No problem was found on the other 24 pages.

**UAT-03 — Passed.** Onur Taban, Hasan Pul, and Ecren Çepni, who are from ITU but not in the team, each finished the tasks on the website without help, and so did Mehmet Kart. They reported no problems. They logged in on their own with the demo account credentials, so the sign-up, which `NFR-11` also names, was not part of this test.

#### Mobile Device & Accessibility Results (`UAT-04`, `UAT-05`)

**UAT-04 — Passed.** Onur Taban, Melih Kart, and Mehmet Kart followed these flows by hand in Expo Go, with the deployed API and the demo accounts. The main flows (**bold**) were repeated on both an Android phone and an iPhone (Mehmet Kart). No step failed, and no new defect was found.

| Role | Flows followed on the phones |
|---|---|
| Student | **Login**; profile with photo; Discover; **follow and join request**; refusal of incomplete club requests; RSVP; **home feed and calendar**; likes and comments |
| Manager | Create and edit events; **publish, edit, and delete a post with photos and a video**; remove a member |
| Captain | Approve a member; edit the club page; change roles; hand over the Captain role |

Demo accounts receive no e-mails, so sign-up, e-mail verification, and password reset were not tested on the phones. Melih Kart checked them on the website, and Jest tests cover the mobile screens. A Jest test confirms that the app has no administrator screens (`FR-34`).

**UAT-05 — Passed.**

- **Palette:** All 11 Style Guide colors are identical in the mobile app and on the website (compared by script).
- **Screens:** All 20 mobile screens of the Wireframes (`M-01`–`M-20`) are built.
- **Language:** The interface is in English; only content such as club names is Turkish.
- **Touch targets:** No button or tab under `48 px` was found on the phones. Jest tests assert this size for links, tabs, filter chips, Follow, and Like.

**Interpretation and next steps:** The automated suites of all three parts pass (`92/92`, `185/185`, `1,108/1,108`), the live API answers in `< 1000 ms`, and the mobile app passed its phone tests. This supports the functional and security requirements for release `v1.0.0`. On the checked pages, the website meets the contrast rule of `NFR-13` except for the two known issues. After `v1.0.0`, the team should:

1. Darken the text of the calendar switch (`DEF-05`), put a darker layer behind the text of the start page (`DEF-06`), and repeat `UAT-02`.
2. Let new students also sign up without help (`NFR-11`).
