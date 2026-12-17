# Clublibrary Wireframes (WBS-2.2)

Low-fidelity wireframes for the React Native (Expo) application (M-01 to M-20) and the web-only Platform Administrator screens (W-01, W-02). Visual style is defined in [StyleGuide.md](StyleGuide.md). The web application offers the same flows as the mobile screens. Requirement IDs (FR-##) refer to the Requirements Specification (RS).

Legend: `[ Button ]` button, `[____]` text field, `( )` radio or toggle, `[x]` checked, `<...>` link, `o` avatar, `[img]` photo or video.

## 1. Navigation map

```mermaid
flowchart LR
    A[Sign up] --> B[Verify e-mail] --> C[Log in]
    C --> D[Forgot password] --> E[Reset password] --> C
    C --> TABS
    subgraph TABS [Bottom tabs]
        H[Home] --- DI[Discover] --- CA[Calendar] --- CL[Clubs] --- P[Profile]
    end
    H --> POST[Post detail and comments]
    DI --> CP[Club page]
    CL --> CP
    CP --> ED[Event detail and RSVP]
    CP --> MEM[Members]
    CA --> ED
    CL --> MYREQ[My requests] --> REQ[Request a club]
```

## 2. Screen list and coverage

| ID | Screen | Tab | Task | Status |
|---|---|---|---|---|
| M-01 | Sign up | none | T-03 | Built |
| M-02 | Verify e-mail | none | T-03 | Built |
| M-03 | Log in | none | T-04 | Built |
| M-04 | Forgot password | none | T-04 | Built |
| M-05 | Reset password | none | T-04 | Built |
| M-06 | Home feed | Home | T-17 | Planned |
| M-07 | Post detail and comments | Home | T-16 | Planned |
| M-08 | Post composer | Home, Club page | T-15 | Planned |
| M-09 | Discover | Discover | T-18 | Planned |
| M-10 | Calendar | Calendar | T-14 | Planned |
| M-11 | Event detail and RSVP | Calendar, Club page | T-13 | Planned |
| M-12 | Event form | Club page | T-12 | Planned |
| M-13 | My clubs | Clubs | T-10, T-11 | Planned |
| M-14 | Club page | Clubs, Discover | T-09, T-10, T-11, T-12 | Planned |
| M-15 | Members and join requests | Club page | T-10 | Planned |
| M-16 | Manage roles (Captain) | Members | T-08 | Planned |
| M-17 | Request a club or team | Clubs (from My requests) | T-06 | Planned |
| M-18 | My requests | Clubs | T-06 | Planned |
| M-19 | Profile (own and others) | Profile | T-05 | Planned |
| M-20 | Edit profile | Profile | T-05 | Planned |
| W-01 | Club requests (administrator) | web only | T-07 | Planned |
| W-02 | Change Captain and read-only club view (administrator) | web only | T-07 | Planned |

## 3. Authentication (built)

```
M-01 Sign up               M-02 Verify e-mail         M-03 Log in
+----------------------+   +----------------------+   +----------------------+
| Create account       |   | Check your e-mail    |   | Log in               |
| Sign up with your    |   | We sent a link to    |   | Welcome back to      |
| university e-mail.   |   | name@itu.edu.tr.     |   | Clublibrary.         |
|                      |   | It is valid for      |   |                      |
| Full name            |   | 24 hours.            |   | University e-mail    |
| [__________________] |   |                      |   | [__________________] |
| University e-mail    |   | [ Resend e-mail 30s ]|   | Password             |
| [__________________] |   | <I have verified,    |   | [__________________] |
| Password             |   |  log in>             |   |  error message here  |
| [__________________] |   | <Use a different     |   | [      Log in      ] |
| At least 8 characters|   |  e-mail>             |   | <Forgot password?>   |
| Confirm password     |   +----------------------+   | <No account? Sign up>|
| [__________________] |                              +----------------------+
| [     Sign up      ] |
| <Already have an     |
|  account? Log in>    |
+----------------------+

M-04 Forgot password       M-05 Reset password
+----------------------+   +----------------------+
| Reset password       |   | Choose a new password|
| [__________________] |   | Reset code           |
| [ Send reset link ]  |   | [__________________] |
| The link and code are|   | New password         |
| valid for 30 minutes.|   | [__________________] |
| <I have a reset code>|   | Confirm new password |
| <Back to log in>     |   | [__________________] |
+----------------------+   | [ Update password ]  |
                           +----------------------+
```

- M-01, M-03, M-05: an eye in each password field shows and hides what is typed.
- M-01: the password must have at least 8 characters, which stands under the field before typing; a password that is too long (more than 72 bytes) is rejected with a message (RS FR-05).
- M-02 and M-04: the times shown come from RS FR-09 (24 hours) and FR-19 (30 minutes). The resend link waits 30 seconds (FR-11).

## 4. Home and posts

```
M-06 Home feed                       M-07 Post detail and comments
+--------------------------------+   +--------------------------------+
| Home                  [ Post ] |   | <  Post                  [...] |
|--------------------------------|   |--------------------------------|
| +----------------------------+ |   | o AI Club              2h ago  |
| | o AI Club           2h ago | |   | Workshop on Thursday: intro to |
| | Workshop on Thursday...    | |   | neural nets.                   |
| | [img]                      | |   | [img]                          |
| | heart 24   comment 6       | |   | heart 24 (liked)  comment 6    |
| +----------------------------+ |   |--------------------------------|
| +----------------------------+ |   | o Ece K.  3h ago      <Delete> |
| | o Robotics         5h ago  | |   |   Count me in.                 |
| | ...                        | |   | o Can D.  1h ago               |
| +----------------------------+ |   |   What time does it start?     |
| (load more on scroll)          |   |--------------------------------|
|--------------------------------|   | [ Add a comment...     ] [Send]|
| Home Disc. Cal. Clubs Profile  |   +--------------------------------+
+--------------------------------+

M-08 Post composer                   M-06 Home feed (empty)
+--------------------------------+   +--------------------------------+
| X  New post          [ Post ]  |   | Home                           |
|--------------------------------|   |--------------------------------|
| Posting as: [ AI Club v ]      |   |                                |
| [____________________________] |   |           (icon)               |
| [ What do you want to share? ] |   |         No posts yet           |
| [____________________________] |   |   Follow or join clubs to see  |
| [img] [img]  (+ photo / video) |   |   their posts here.            |
| Upload progress: ####----  60% |   |                                |
| Photos: JPEG, PNG, WebP, max   |   |      [ Discover clubs ]        |
| 10 MB. Videos: MP4, MOV, max   |   |                                |
| 50 MB. At most 10 files.       |   |--------------------------------|
+--------------------------------+   | Home Disc. Cal. Clubs Profile  |
                                     +--------------------------------+
```

- M-06: posts of joined and followed clubs, newest first, 20 per page; each post appears once. The "Post" button in the header shows only if the user is a Captain or Manager somewhere.
- M-06: a post shows at most three lines of its text, so the likes of a post with a tall poster are still on the first screen.
- M-06, M-07: photos run edge to edge in the card, in their own shape. The feed shows the first one, trimmed only beyond 3:4 or 1.91:1. On M-07 several photos or videos are side by side: swipe between them, with dots and a "1 / 2" counter; nothing is trimmed, and a video stops when it is swiped away.
- M-07: the three dots in the header hold Edit post and Delete post, for the club's Captain and Managers.
- M-07: comments show the author's photo, name, and time, oldest first. <Delete> shows for the comment's author and for the club's Captain and Managers.
- M-08: only for Captains and Managers. The limits shown are those of RS FR-64. Two cards: "The post" (the club and the text) and "Photos and videos", with the number of files beside its title.

## 5. Discover and calendar

```
M-09 Discover                        M-10 Calendar
+--------------------------------+   +--------------------------------+
| Discover             (filters) |   | Calendar              (Today)  |
| ( Clubs ) Events  Posts        |   | November 2026 v         <   >  |
| [ Search clubs and events    ] |   | M  T  W  T  F  S  S            |
|--------------------------------|   | 9 10 11 12 13 14 15            |
| +----------------------------+ |   |   (.)   (o)   (.)              |
| | o AI Club      Technology  | |   |--------------------------------|
| | 120 members     [ Follow ] | |   | Thu 12 Nov                     |
| +----------------------------+ |   | 18:00 Robotics meetup  GOING   |
| +----------------------------+ |   | 20:00 AI workshop              |
| | o Photo Club   Arts        | |   | Coming up                      |
| +----------------------------+ |   +--------------------------------+
| Events tab: type filter        |   (o) = you are going (any club),
| (social, talk, meeting, ws)    |   (.) = other events from joined
| Posts tab: ranked by likes     |   or followed clubs.
|--------------------------------|
| Home Disc. Cal. Clubs Profile  |
+--------------------------------+
```

- M-09: Discover shows only approved clubs and upcoming public events; member-only events, teasers, and past events never appear here (RS FR-78).
- M-09: the round button in the header opens the filters in a sheet from the bottom. Its button says how many results are left ("Show 3 events"). The number of results and "Reset filters" stand above the list only while something is searched or filtered.
- M-10: the calendar opens with one week and the arrows go a week at a time; a tap on the month's name opens the whole month, and a day chosen there closes it again. Each event shows its time in the box, since its day is the title above it. An event is answered on its own page.
- M-10: Coming up lists the next six days with events; "Show more days" adds six more.
- M-10: the calendar shows upcoming events of joined clubs (also member-only), of followed clubs (public only), and every event the user answered *going* to (RS FR-60).

## 6. Events

```
M-11 Event detail and RSVP           M-12 Event form
+--------------------------------+   +--------------------------------+
| <  Event                 [...] |   | X  New event       [ Save ]    |
|--------------------------------|   |--------------------------------|
| Robotics meetup                |   | Title   [__________________]   |
| o Robotics Club       Meeting  |   | Type    [ Meeting v ]          |
| Fri 13 Nov, 18:00-20:00        |   | Date    [__ / __ / ____]       |
| EEB building, room 3           |   | Start   [__ : __]              |
| Visibility: Members only       |   | End     [__ : __]  (optional)  |
| Details text goes here.        |   | Place   [__________________]   |
| Going (18) v   Not going (4) v |   | Visible to: (o) Members only   |
|==== pinned to the bottom ======|   |             ( ) Everyone       |
| Are you going?                 |   | Details [__________________]   |
| [ Going ]       ( Not going )  |   | A start time in the past is    |
| Answers close when it starts.  |   | rejected.                      |
|--------------------------------|   +--------------------------------+
| After the start, no bar but:   |
|   Your answer  (Going)         |
|--------------------------------|
| [...] Captain / Manager only:  |
|   Edit event, Delete event     |
+--------------------------------+
```

- M-11: "Are you going?" is a bar pinned to the bottom of the screen. The line under its buttons says until when one can answer, and then how the answer went. Once the event has started there is no bar: "Your answer" shows what was answered. Each count is said once, on its list.
- M-11: the Captain and Managers edit and delete from the three dots in the header; a started event can only be deleted. M-07 (post) and M-14 (club) have the same three dots.
- M-11: everyone who can see the event sees both counts and both lists (RS FR-59). Answers close when the event starts (FR-57).
- M-12: three cards: "The event" (title, type), "Time and place" (with the note about past times under the times), and "Visibility and details".
- M-12: Start and End are lists with every 15 minutes.
- M-12: only for Captains and Managers. The end time is optional but cannot be before the start (FR-51, FR-52). Changing an event to *Members only* removes the answers of non-members (FR-53).

## 7. Clubs and membership

```
M-13 My clubs                        M-14 Club page
+--------------------------------+   +--------------------------------+
| Clubs                  [ + New]|   | <  AI Club               [...] |
|--------------------------------|   |--------------------------------|
| Joined                         |   | (logo) Club . Technology       |
| o AI Club                    > |   |        120 members             |
|   Club . Technology  (Captain) |   |        Captain                 |
| o Robotics            (Member) |   | Description, at most three     |
| Following                      |   | lines, the rest and the        |
| o Photo Club                   |   | contact behind <More>          |
|                                |   | [ Request to join ] [ Follow ] |
| Pending requests               |   | [...] Member:  Leave club      |
| o Chess Club     Pending       |   |       Manager: Edit, Leave     |
|--------------------------------|   |       Captain: Edit (no Leave  |
| Home Disc. Cal. Clubs Profile  |   |                until handover) |
+--------------------------------+   |--------------------------------|
                                     | Posts  ( Events )  Members (3) |
                                     | Wed 11 Nov, 19:00     Talk     |
                                     | Intro to LLMs          Public  |
                                     |--------------------------------|
                                     | Thu 12 Nov, 18:00     Meeting  |
                                     | Board meeting   [Members only] |
                                     | Join the club to see details.  |
                                     +--------------------------------+

M-15 Members and join requests       M-16 Manage roles (Captain)
+--------------------------------+   +--------------------------------+
| <  Members                     |   | <  Manage Ece Yilmaz           |
| Join requests (3)              |   |--------------------------------|
|--------------------------------|   | Current role: Member           |
| o Ali K.    [Approve] [Reject] |   | [ Make Manager ]               |
| o Zeynep T. [Approve] [Reject] |   | [ Remove from club ]           |
|--------------------------------|   | ------------------------------ |
| Captain and Managers (2)       |   | For Managers:                  |
| o Melih K.       Captain       |   | [ Return to Member ]           |
| o Can D.         Manager       |   | ------------------------------ |
| Members (118)                  |   | [ Hand over Captain role ]     |
| o Ece Y.         Member        |   | You will become a Member.      |
| A row opens M-16 or a profile  |   +--------------------------------+
+--------------------------------+

M-17 Request a club or team          M-18 My requests
+--------------------------------+   +--------------------------------+
| X  New club or team            |   | <  My requests                 |
|--------------------------------|   |--------------------------------|
| Type  ( [Club]  Project Team ) |   | Chess Club        PENDING      |
| Name        [______________]   |   | Drone Team        APPROVED     |
| Category    [ Technology v ]   |   | Salsa Club        REJECTED     |
| Description [______________]   |   |   Reason: the proof does not   |
| Proof  [ (clip)  Add proof   ] |   |   show that the club exists    |
| PDF, JPEG or PNG, max 10 MB,   |   |                                |
| e.g. an approval document or   |   |================================|
| a letter from your advisor.    |   | [ + Request a new club ]       |
| [ Send request ]               |   | An administrator reviews each  |
| An administrator reviews it.   |   | request (pinned to the bottom) |
| You become Captain once it is  |   +--------------------------------+
| approved.                      |
+--------------------------------+
```

- M-14, M-15: the member list follows each member's club visibility (T-05). Students and ordinary members do not see hidden members; a line under the list says "2 members keep their clubs private.", and "Members (5)" still counts them. Someone who hides only the role is listed without a role chip, among the ordinary members. The Captain is always listed. The Captain, the Managers and Platform Administrators see everyone, with "Hidden from others" under a hidden member's name.
- M-14: the header shows the club's whole name, on more lines and a little smaller if it is long. The tabs are coloured pills, as on Discover. While join requests wait, the Captain and Managers see their number on Members.
- M-15: a requester's name opens their profile, to decide about the request.
- M-15: the members are in two groups, "Captain and Managers" and "Members".
- M-14: the Events tab lists the club's upcoming events. Members see member-only events in full; everyone else sees only a teaser with the title, type, and start date and time (RS FR-41, FR-55).
- M-18: an approved request has an "Open club" button.
- M-17: two cards: "The club or team" and "Proof". The type is a slider with a teal thumb (tap or drag), the category a dropdown, and "Add proof" a terracotta button. Once a file is chosen, a card with its name, size and an X takes the place of the button; X removes the file and brings the button back.
- M-17: a request without a proof, or with a file in another format or larger than 10 MB, is rejected (FR-23, FR-24). The name must not belong to an approved club.

## 8. Profile

```
M-19 Profile (own)                   M-20 Edit profile
+--------------------------------+   +--------------------------------+
| Profile               (pencil) |   | X  Edit profile     [ Save ]   |
|--------------------------------|   |--------------------------------|
|        (photo)                 |   | (photo)  [Change photo]        |
|        Melih Kart              |   |          [Remove photo]        |
|        Computer Eng. . Year 3  |   | JPG, PNG or WebP, up to 10 MB. |
|        [AI] [robotics]         |   | About you                      |
| (users) 2  (heart) 1  (clock) 0|   | Full name   [______________]   |
|   clubs     following   waiting|   | Department  [______________]   |
|--------------------------------|   | Year of st. [ 3rd year   v ]   |
| My clubs  (o Clubs and roles >)|   | Interests  2 tags              |
| [ITU ACM          [Captain]]   |   | [ (AI x) (robotics x)          |
| [Solar car team   [Member] ]   |   |   Add an interest     <+ Add> ]|
| [   +  Find a club to join   ] |   | Suggestions (+ Music) (+ Chess)|
|--------------------------------|   | Who can see my clubs           |
| oo  Following 2 clubs [See all]|   | Show my clubs on my profile (o)|
|     Photo Club, Chess Club     |   |   Show my role in each club (o)|
|--------------------------------|   | Other students see your name,  |
| oo  2 requests waiting[See all]|   | photo, ... clubs and roles.    |
|     Sailing Club, Salsa Club   |   | Club member lists follow this  |
|--------------------------------|   | too, but a Captain is always   |
| <Log out>                      |   | listed. ...                    |
|--------------------------------|   +--------------------------------+
| Home Disc. Cal. Clubs Profile  |
+--------------------------------+

M-19 Profile (another user)
+--------------------------------+
| <  Profile                     |
|--------------------------------|
|        (photo)                 |
|        Ayse Yilmaz             |
|        Industrial Eng. . Yr 2  |
|--------------------------------|
| Clubs                          |
| [ITU ACM          [Manager]]   |   clubs and roles
| [ITU ACM                   ]   |   clubs only: no role chip
| - - - - - - - - - - - - - - -  |
| This user keeps their clubs    |   hidden
|   private.                     |
| - - - - - - - - - - - - - - -  |
+--------------------------------+
```

- M-19: the club list shows only approved clubs. On another user's profile the server sends what that user's club visibility allows (T-05): the clubs with a role chip, the clubs without roles, or nothing, which shows "This user keeps their clubs private". A visible but empty list shows "Not a member of any club yet". The owner and Platform Administrators always see every club and role. The owner's own profile shows the current setting as a pill beside the My clubs title: an eye with "Clubs and roles" or "Clubs only" in teal, or a crossed-out eye with "Hidden" in terracotta. Pressing it opens M-20 scrolled to "Who can see my clubs".
- M-19 (own): Edit profile is a round terracotta button with a white pencil on the header band. Interests are tag chips outlined in the tag colours, and each count is a pale tile in its own colour (clubs teal, following blue, waiting terracotta) that goes to its list below. My clubs are the same rows as on the Clubs tab (M-13), with the role under the name. Join requests still waiting get a card like Following, with faded club rings, "2 requests waiting" and the club names on one line. It is closed by default: See all lists each request ("Membership request sent. The Captain or a Manager will decide."), which opens the club, and Hide closes the list again. The card is not shown when no request is waiting. Under My clubs, a full-width terracotta button, "Find a club to join", opens Discover.
- M-20: "Who can see my clubs" has two switches. "Show my role in each club" is greyed out and off while "Show my clubs on my profile" is off. Clubs off saves `hidden`, clubs on with roles off saves `clubs_only`, and both on saves `clubs_and_roles` (the default). Under the switches, a sentence says what other students see and follows the switches before saving: "Other students see your name, photo, department, year, interests, clubs and roles." (or "… and clubs, but not your roles." / "… and interests, but not your clubs."). The helper text says that club member lists follow the setting too, that a club's Captain is always listed, and that Captains and Managers still see all their members.
- M-20: one card per topic. Change photo is pale teal and Remove photo pale red. Year of study is a dropdown. Interests are tags in one field: type one and tap Add (or Done, or a comma), tap x to remove it, or tap a suggestion; they are still saved as one comma-separated text. Save and Cancel (X) are in the header, and a failed save says why right under it.
- M-20: a replaced photo is also deleted from media storage (RS FR-21).

## 9. Role visibility summary (matches the permission table in the Requirements Specification, Section 2.1)

| Action | Student | Member | Manager | Captain | Platform Administrator (web) |
|---|---|---|---|---|---|
| See public posts, public events, club pages, and member lists | Yes | Yes | Yes | Yes | Yes |
| See members who hide their clubs, in member lists (T-05) | No | Only themselves | Yes | Yes | Yes |
| See the teasers of member-only events on the club page | Yes | Yes | Yes | Yes | Yes |
| See member-only events in full and their RSVP lists | No | Yes | Yes | Yes | No |
| RSVP to public events; follow; like; comment | Yes | Yes | Yes | Yes | No |
| RSVP to member-only events | No | Yes | Yes | Yes | No |
| Send a membership request | Yes | — | — | — | No |
| Leave the club | — | Yes | Yes | Only after handing over the Captain role | — |
| Create and edit events and posts | No | No | Yes | Yes | No |
| Delete any comment on club posts | No | No | Yes | Yes | No |
| Approve join requests, remove Members | No | No | Yes | Yes | No |
| Edit club profile | No | No | Yes | Yes | No |
| Make Managers or return them to Member | No | No | No | Yes | No |
| Remove a Manager, hand over Captain role | No | No | No | Yes | No |
| Approve or reject club requests, change a Captain | No | No | No | No | Yes |

## 10. Platform Administrator (web only)

```
W-01 Club requests
+--------------------------------------------------------------------+
| Clublibrary admin       ( Club requests )   Clubs     <Log out>    |
|--------------------------------------------------------------------|
| Pending club requests (3)                                          |
|                                                                    |
| Name           Type   Category     Requester   Date    Proof       |
| Kanat Drones   Team   Engineering  Bora E.     9 Nov   <Open>      |
| Go Club        Club   Culture      Ada S.      8 Nov   <Open>      |
|   [Same name]  another pending request uses this name              |
| Go Club        Club   Culture      Emre T.     7 Nov   <Open>      |
|   [Same name]                                                      |
|--------------------------------------------------------------------|
| Selected: Kanat Drones                                             |
| Description text of the request.                                   |
| [ Approve ]    <Reject>   Reason [__________________________]      |
| A reason is required to reject. Approval fails if an approved      |
| club already has this name.                                        |
+--------------------------------------------------------------------+

W-02 Change Captain and read-only club view
+--------------------------------------------------------------------+
| Clublibrary admin         Club requests   ( Clubs )   <Log out>    |
|--------------------------------------------------------------------|
| <  Chess Club                          Culture . 42 members        |
| Current Captain: Deniz A.                                          |
|                                                                    |
| New Captain   [ Choose a member v ]                                |
|               only current members can be chosen                   |
| [ Change Captain ]                                                 |
| The current Captain becomes a Member.                              |
|--------------------------------------------------------------------|
| Posts  Events  Members        (read-only: no Join, Follow,         |
|                                RSVP, like, or comment)             |
+--------------------------------------------------------------------+
```

- W-01: the proof opens only for the requester and Platform Administrators (RS FR-25, FR-27). Requests whose name another pending request also uses are marked *Same name*.
- W-02: the administrator sees club pages like a non-member (posts, public events, teasers, members) and has no Join, Follow, RSVP, like, or comment actions (RS permission table).
