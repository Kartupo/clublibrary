# Clublibrary Style Guide (WBS-2.1)

Shared visual style for the web (Next.js, Tailwind, shadcn/ui) and mobile (Expo) applications. The mobile tokens live in `mobile/src/theme.ts`; the web should expose the same values as Tailwind theme colors / CSS variables so both apps look the same.

The palette comes from the team's tattoo artwork: the teal cloak, the terracotta skirt, the sea, the sand, and the watercolor paper.

## 1. Colors

| Token | Hex | Used for |
|---|---|---|
| `primary` | `#1F5F5B` (cloak teal) | Primary buttons, links, active tab, focus ring, avatars |
| `accent` | `#AD512B` (terracotta) | Highlighted actions such as "Going" and "Join", the round buttons on the app's teal banners, badges, unread markers (always as a fill with `onPrimary` text) |
| `sea` | `#3A93A8` | Decoration only: banners, illustrations, secondary icons, charts |
| `sand` | `#E3C9A0` | Borders, dividers, input outlines, soft highlights, empty-state backgrounds |
| `background` | `#F5F3EF` (paper) | Screen background |
| `surface` | `#FFFFFF` | Cards, inputs, sheets |
| `text` | `#3B2F26` (coat brown) | Body text and headings |
| `muted` | `#7A6B5E` | Secondary text, timestamps, placeholders |
| `error` | `#B3261E` | Validation and failure messages |
| `success` | `#1F5F5B` | Confirmation messages (same as primary) |
| `onPrimary` | `#FFFFFF` | Text and icons on `primary` or `accent` |

Rules:
- One `primary` button per screen. Secondary actions are text links in `primary`.
- Use `accent` sparingly, for the single most important event or club action on a card.
- Use `accent` only as a fill with `onPrimary` text, never as a text color on `background` or `surface`.
- On a `sand` background, text uses `text`, never `muted` (`muted` on `sand` is only about 3.2:1).
- `sea` has a low contrast against white (about 3.5:1), so never use it for body text or text on buttons; use it only for decoration or large elements.
- Contrast checked against WCAG AA for text (at least 4.5:1, Requirements Specification NFR-13): `text` on `background` (about 11.7:1), `primary` on `background` (about 6.7:1), white on `primary` (about 7.4:1), white on `accent` (about 5.3:1), `accent` on `background` (about 4.8:1), `muted` on `background` (about 4.6:1), `error` on `background` (about 5.9:1), `text` on `sand` (about 8.1:1).
- The website has an optional dark theme (Light, Dark or System, chosen in the sidebar, the admin bar or the profile page on a phone). Light is the default, and the screens before log in look the same in both. Its colors are in `frontend/app/globals.css` (`.dark`) and also meet 4.5:1. The mobile app has only the light theme in version 1.0.0.

## 2. Typography

The app uses the system font (San Francisco on iOS, Roboto on Android), so it needs no font files. The website uses DM Sans for text and Archivo Black for the logo and headlines; both come with the website (`@fontsource`), nothing is loaded from Google.

| Style | Size | Weight | Use |
|---|---|---|---|
| Title | 26 | Bold | Screen titles on auth screens |
| Heading | 20 | Bold | Names at the top of a form or page, numbers in counts |
| Section title | 18 | Heavy | App: the title above each part of a screen or form, the same size on every screen |
| Subtitle | 15 | Regular | Descriptions under titles (`muted`) |
| Body | 16 | Regular | Default text, input values |
| Label | 14 | Medium | Field labels, button text on links |
| Caption | 12 | Regular | Timestamps, counters (`muted`) |

The app names every size it uses in `fontSize` (`mobile/src/theme.ts`): `caption` 12, `small` 13, `label` 14, `subtitle` 15, `body` 16, `lead` 18 (section and card titles), `heading` 20, `headline` 24 (screen titles), `title` 26, `display` 30 (tab header title). Weights come from `fontWeight` (`medium` 500 to `heavy` 800). Nothing a person must read is smaller than 12 px.

Copy style: all interface text in English, sentence case, verb-first button labels ("Send reset link"), no exclamation marks in system messages.

**Dates and times** (the same on web and mobile, always in the device's time zone):

| Where | Format | Example |
|---|---|---|
| Events (cards, event page) | Weekday, day, month, 24-hour time | Thu 12 Nov, 18:00 (with end time: 18:00–20:00) |
| Events under the title of their day (calendar in the app) | Only the 24-hour time, in the box on the left; an end on another day in the line beside it | 18:00 and –20:00; until Wed 16 Dec, 01:00 |
| Posts and comments, under one week old | Relative | 5 min ago, 2h ago, 3d ago |
| Posts and comments, older | Day and month (and year if not the current year) | 12 Nov, 12 Nov 2025 |

## 3. Shape, spacing and elevation

- **Corner radius:** one scale for the web and the app (`radii` in `mobile/src/theme.ts`):

  | Token | Radius | Used for |
  |---|---|---|
  | `chip` | 8 px | Badges, chips, small labels |
  | `md` | 10 px | Text fields, primary buttons, message boxes |
  | `control` | 12 px | Outline buttons, photos inside a card, date boxes, small tiles |
  | `row` | 14 px | List rows and grouped lists |
  | `card` | 18 px | Cards and dialogs |
  | `large` | 24 px | Big tiles, logos and the upper corners of a sheet |
  | `pill` | fully round | Avatars, dots, round icon buttons, capsule buttons |
- **Spacing scale:** 4, 8, 16, 24, 32 px. In the app, on every screen: 16 px at the edges of the screen and inside cards, 24 px between two sections (12 to 14 px inside a list row). Spacing between a field and the next is 14 px. The screens before log-in keep 24 px inside their glass card.
- **Elevation:** soft, the same on the web and in the app. Cards (posts, the club, event and post pages, the profile) lift off the `background` with a faint warm shadow: `0 1px 2px rgba(59,47,38,.06), 0 6px 18px rgba(59,47,38,.06)`. A logo or avatar that overlaps a card's band uses a stronger one: `0 6px 18px rgba(59,47,38,.12)`. List rows, form fields and chips stay flat with a 1 px `sand` border. In the app, interest tags are the exception: a 1.5 px border and a dot in one of the category colours, by position (`tagColors`). In the app these are `effects.cardShadow` and `effects.raisedShadow` (`mobile/src/theme.ts`).
- **Touch targets:** at least 48 px tall for buttons and tab bar items.

## 4. Components

| Component | Spec |
|---|---|
| Button (primary) | `primary` fill, `onPrimary` text, 48 px high, 10 px radius, full width in forms |
| Button (link) | Transparent, `primary` text, 15 px |
| Button (accent) | `accent` fill, `onPrimary` text, used for "Going" and "Join" on cards for "Find a club to join" on your own profile, and for "Add proof" on a club request |
| Button (soft) | App only. Pale teal with `primary` text (Change photo), or pale red with `error` text for an action that removes something (Remove photo); 1 px edge in a slightly darker shade |
| Post photo | In the app (the website: §6). Edge to edge in its card, in its own shape. In feeds between 3:4 and 1.91:1 (beyond that it is trimmed), with "+2" for further files; on an open post never trimmed, and several are swiped sideways with dots and a "1 / 2" counter while the gallery's height follows the photo in view |
| Slider choice | App only, for two or three short answers (Club / Project Team). `wash` capsule, 52 px high, with a `primary` thumb that slides under the chosen answer; chosen text `onPrimary`, the other `text` |
| Pill tabs | In the app (the website: §6), for the lists of Discover and of a club (`components/PillTabs.tsx`). One 48 px pill per tab with its icon; the chosen one fills with a gradient in its own colour (`sectionColors`) and white text. On a club, Events and Members show their count in `muted` beside the label; while join requests wait, their number in an `accent` circle takes the place of the member count. Where there is no room (a small phone, large text) the icons go first |
| Three dots | In the app (the website: §6), for what one can do with an event, a post or a club (Edit, Delete, Leave). A `sand` button like Save, 48 px square, at the right end of the header (`components/HeaderMenu.tsx`). It opens a sheet with one row per action, the destructive one in `error`, and Cancel. Deleting or leaving asks first; if it fails, the question stays and says why |
| Sheet | In the app (`components/BottomSheet.tsx`; the website: §6). White, from the bottom over the dimmed screen, 24 px upper corners and a short `sand` bar on top. Tapping outside closes it. Used by the three dots and by Discover's filters, where a choice works at once, what does not fit scrolls, and the `primary` button says how many results are left ("Show 3 events") |
| Text field | Label above (14, medium), white fill, 1 px `sand` border, error text below in `error`; border turns `error` on invalid input. In the app a rule to know before typing ("At least 8 characters") stands below in `muted` until an error takes its place, and the club description, the interests and the text of a post count their characters below at the right ("224/5000", in `error` when too long) |
| Password field | App only. A text field with an eye at its right end, 48 px to touch, that shows what is typed; the eye is crossed out while it is shown |
| Time | App only. A dropdown with every 15 minutes of the day, in the same window as the other dropdowns; about six are in view, and it opens at the chosen time, else at 18:00 (an end time: about an hour after the start) |
| Card | `surface` fill, the soft card shadow (see Elevation), 18 px radius (`card`), 16 px padding |
| Form card | In the app (the website: §6). Every form after log-in is a column of cards, one per topic: a section title (18 px), then the topic's fields in a white card (`components/FormSection.tsx`). A count can stand beside the title ("3 tags", "2/10"). A card that explains itself, such as a photo with its buttons, has no title |
| Avatar | Circle, `primary` fill with white initials when there is no photo; 30 px in lists, 72 px on profiles |
| Badge | 12 px text, `sand` fill with `text` color for neutral (for example "Members only"); `accent` fill with `onPrimary` text for pending, new, or warnings (for example "Same name" on administrator screens) |
| Role chip | Member, Manager, Captain shown as small badges on member lists |
| Club row | In the app (`components/ClubRow.tsx`; the website: §6), on the Clubs tab and for the clubs on a profile. Logo (44 px), the name over the full width and at most two lines, kind and category, then the role chip under them. A request still waiting has a "Pending" badge and "Waiting for the club to answer" |
| Count tile | App only, on your own profile: the number with its icon in a category colour on 8 % of that colour, its label below, at least 56 px high. It goes to its list further down; without such a list it is grey and no button |
| Banner / error | `error` text under the form, no colored box |
| Empty state | Dashed `sand` outline with a `primary` icon in a 52 px `wash` circle, a title (18 px), and, where they help, one or two short lines in `muted` and one action. In the app every empty screen and list uses the same one (`EmptyState` in `components/Feedback.tsx`). A short note inside a filled screen ("No events on this day.") stays plain text |
| Loading | First load of a feed, list or page (app): a skeleton, i.e. `wash` shapes drawn like the cards that will appear (a post: with a square photo from edge to edge), then the content fades in. Later pages and forms: `ActivityIndicator` in `primary`; buttons show the spinner in place of their label |
| Motion (app) | Buttons and tappable cards shrink to 97 % while held; content fades in over 200 ms. All of it is off when the system's Reduce Motion is on |
| Button (disabled) | In the app: `sand` fill, `text` text (8.1:1), no press effect, whatever the button's normal colour. The web uses `muted` text. Used for "Request sent" and the comment box's Send while it is empty. Some fade instead: a button that is only an icon (the arrow to the previous month), a `sand` button on the teal screens, which would look the same ("Resend e-mail" during its 30-second wait; the label shows the remaining seconds), and a button that only waits a moment for another action to finish |
| Progress bar | 6 px high, `sand` track, `primary` fill, percentage in Caption on the right; one bar per photo or video while it uploads |
| File field | Label above (in the app the title of its form card), `[ Choose file ]` link button, the chosen file name in Body, and the allowed formats and maximum size below in Caption (`muted`). Used for the club request proof and post media |
| Teaser card | Card with `background` fill instead of `surface`, event title, type, and start date and time, a "Members only" badge (neutral), and the line "Join the club to see details" in `muted`. No location, description, or RSVP buttons |
| Table (web, administrator) | shadcn/ui table: header row in Label style, 1 px `sand` row dividers, 48 px rows; a row opens what it names, and on phones the rows are cards (`components/admin/link-table.tsx`) |

## 5. Navigation

Five bottom tabs, always visible after login:

| Tab | Icon | Content |
|---|---|---|
| Home | home | Personal feed from joined and followed clubs (T-17) |
| Discover | search | Clubs, public events, popular posts, with search and filters (T-18) |
| Calendar | calendar | Personal calendar of upcoming events from joined and followed clubs and of events the user is going to (T-14) |
| Clubs | users | Clubs and project teams the user joined or follows, club request (T-06, T-10, T-11) |
| Profile | user | Own profile, requests, settings, log out (T-05) |

The active tab uses `primary`; inactive tabs use `muted`. Auth screens (sign up, verify, log in, password reset) have no tab bar.

**Platform Administrator (web only).** Administrator accounts do not get the five tabs. They get a top navigation with **Club requests** (W-01) and **Clubs** (W-02: club pages in read-only form, without Join, Follow, RSVP, like, or comment buttons), and a *Log out* link.

## 6. The website

The website (`frontend/`) uses the same colours, words and rules as the app. The tokens are CSS variables in `frontend/app/globals.css`, with the same names; shared looks (cards, rows, buttons, fields) are in `frontend/lib/styles.ts`. Above 1024 px it uses the width; below that it follows the app.

| Part | Computer (1024 px and wider) | Phone and small tablet |
|---|---|---|
| Navigation | Menu on the left with the five places and Log out | Logo bar, five tabs at the bottom. A page opened from another one has a bar with Back, its name and its three dots |
| Administrator | One bar at the top: Club requests (with the number that wait), Clubs, Log out | The same two places in a second row |
| Home | Posts, with the next events and the user's clubs beside them | Posts only |
| Post | A window over the page it was opened from: photos left, text and comments right. Opened by its address it is a page | The window fills the screen, with the comment box at the bottom |
| Post photo | In feeds edge to edge, as in the app. On an open post whole, with arrow buttons, the arrow keys and "1 / 2" | The same, also by swiping |
| New post, Edit post | A window; files can be dropped into it | Fills the screen |
| Other forms | A card per topic; Cancel and Save stay in view at the bottom | The same cards; Save is in the bar at the top |
| Event | Details left, "Are you going?" and who is coming on the right | "Are you going?" stays at the bottom |
| Calendar | List by day, the month beside it | A week above the list; its title opens the month |
| Pill tabs | 40 px with an icon, the chosen one in `primary` | 44 px; three of them without icons |
| Three dots | A small menu at the button | A sheet from the bottom |
| Filters (Discover) | Search and lists in one row | Search, and a button that opens them in a sheet |
| Messages | A pale band at the top of the page, `success` or `error`, also read out by screen readers | The same |

- Headlines on the website are 28 px on a computer. On phones the title is in the bar.
- A disabled button has `muted` text or is paler; a button that must keep the keyboard focus is only marked as disabled (`aria-disabled`).
- What has the keyboard focus shows a 3 px ring in `primary`.
- The glass card before log-in is dark (`rgb(15 42 40 / 0.74)`) on every width, so its white text keeps 4.5:1 over the sand part of the circle.
