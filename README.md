# Medical Tracker

A calm, private health tracker for a family. Phase 0 is the shell: accounts, profiles and the
five-tab app frame. Phase 1 adds doctors and visits, with role-based access and offline writes.
Phase 2 adds medications: the prescription as written, and a history of changes. Phase 3 adds
concerns: symptoms, questions and worries that are followed over time.

One repo, one process. The SvelteKit server serves the app, Better Auth (`/api/auth/*`) and Jazz
sync (`/jazz/*`). Jazz keeps everything in one SQLite directory. Better Auth stores its own users,
accounts and sessions in the same Jazz database through the Jazz adapter.

## Stack

- SvelteKit (Svelte 5 runes), TypeScript, Vite
- Konsta UI v5 (iOS 26 theme on iPhone, Material 2025 on Android) with Tailwind v4
- `jazz-tools` **2.0.0-beta.8** (pinned), self-hosted inside the SvelteKit process, SQLite store
- Better Auth 1.7.30, email + password, tables in Jazz
- Installable PWA (manifest, icons, service worker)

## Run it

### With Docker

```sh
cp .env.example .env          # then set BETTER_AUTH_SECRET
docker compose up --build
```

Open <http://localhost:3000>. The SQLite folder lives in the `jazz-data` volume at `/data/jazz`,
so it survives restarts and rebuilds.

### Locally

```sh
npm install
npm run dev
```

Open <http://localhost:5173>. Data goes to `./data/jazz` unless `JAZZ_DATA_DIR` says otherwise.

### Production build

```sh
npm run build
PORT=3000 node build
```

## Environment variables

| Name | Default | What it does |
| --- | --- | --- |
| `BETTER_AUTH_URL` | `http://localhost:3000` | Public origin of the app. Must match the URL the browser uses. |
| `BETTER_AUTH_SECRET` | insecure dev value | Private signing secret for Better Auth. Set a long random value in production: `openssl rand -base64 32`. |
| `BETTER_AUTH_TRUSTED_ORIGINS` | empty | Extra browser origins, comma separated. Only needed behind a proxy on another origin. |
| `JAZZ_DATA_DIR` | `./data/jazz` | Folder for `jazz.sqlite` and the `blobs/` folder. Use a durable disk. |
| `PORT` | `3000` | Port for the SvelteKit server. |
| `ORIGIN` | — | adapter-node origin when behind a proxy. `docker-compose.yml` sets it from `BETTER_AUTH_URL`. |
| `PROTOCOL_HEADER` / `HOST_HEADER` | — | Set to `x-forwarded-proto` / `x-forwarded-host` behind a TLS proxy, so SvelteKit and Jazz see `https://`. |

For local `npm run dev`, leave `BETTER_AUTH_URL` unset: the app follows the request origin
(`http://localhost:5173`).

## What it does

- **Sign up, sign in, sign out** with email and password. The session survives a reload.
- **First profile**: a new account gets its own profile automatically, named after the account.
- **Profile switcher** in the top bar: lists the account's profiles, switches the active one, and
  remembers it in `localStorage` across reloads. "New" creates another profile (name + colour).
- **Off-profile bar**: when the active profile is not the account's own chart, a coloured bar with
  the profile name shows under the header, so a record cannot land in the wrong chart by accident.
- **Motion**: a screen slides in 16 px from the side it was opened from, in 220 ms with ease-out,
  and a step back slides the other way. There is no out phase and no bounce. A phone set to reduce
  motion gets no slide at all.
- **Back**: the system back gesture and the Android back button follow the app, not the browser
  history. A back on a detail or a form goes to the screen the person came from, and a form that
  saved leaves no step behind, so one back ends the whole flow. A sheet or a dialog closes on   the back first. Every screen takes a back press as a close request through a `CloseWatcher` and
  cancels it, so the app always picks the next screen and no history entry is spent. On Home the
  press does nothing and shows no message, however many times it comes; on any other screen the
  app opens the screen the person came from, and a bar tab opens Home. A sheet, the search field
  or a form with changes owns the press while it is open. A browser without close requests falls
  back to one held entry per screen, so a back still stops on the screen and never leaves the app.
- **No word lookup**: a tap or a long press on the shell does not select text or open a lookup, so
  the app behaves like an app when it is installed. The share code and every field stay
  selectable.
- **Roles**: owner and editor add and change records; a viewer reads only, with no add button and
  no edit or delete controls. The database enforces the same rules, so a viewer cannot write even
  with a hand-made request. Removing a member ends their read access at once, on their device too,
  and their app falls back to its own chart without a reload.
- **Profile settings** (`/profile`, also from the switcher): the owner sees the 8-character share
  code, a **Copy** button and a **New code** button, plus the member list. A new code replaces the
  old one at once, and the sheet says anyone with the old code loses it. Members are listed with
  the name and email they signed up with and their role; the owner's row says **Owns**. The owner
  moves another member between editor and viewer, or removes them in a two-tap sheet that names
  them. No one can change their own role or remove themselves, and an editor never sees this
  section. A member sees only "The owner decides who can see this profile."
- **Joining a profile**: **Join a profile** sits in the profile switcher, and on Home while the
  account has only its own chart. One field takes the code; case, spaces and dashes do not matter.
  The join runs as a short wait, then the profile appears in the switcher and opens as a viewer.
  A wrong code says so in one sentence, and the account's own code says that instead. The server
  checks the code, so a code is never shown or resolved for anyone outside the profile.
- **The bar**: Home on the left, the add button in the centre, and three tabs the account picks
  in settings. Each tab draws solid: the current screen in the accent colour inside a faint
  rounded background, the rest a calm grey. Home cannot move. A tab that is not in the bar keeps
  its page and stays reachable from Home and from Add. The add button offers a new visit, a new
  doctor, a new medication or a new concern.
- **Doctors** keep their own page (`/doctors`), which opens from the doctors section on Home, the
  add sheet, a visit, a medicine and search. The tab bar is solid, so a page never shows through
  it.
- **Settings** (`/settings`, from the controls icon in the top bar): theme (light, dark or follow
  the phone), accent colour from five presets, component style (match the device, iOS, Material) and
  the three bar tabs. All of it is saved on the device and put on the page before the first paint,
  so a dark choice never flashes light. A change of component style reloads the page once.
- **Save errors** show in two places: a short toast above the bar and the line under the form. The
  screen scrolls to the bad field and marks it in red. The same toast reports a failed join, and a
  delete or status change that fails.
- **Home** shows the next visit with the doctor, the date, the days to go and how many items are
  marked to bring up, then the three most recent active medications, the three most recent open
  concerns and the doctors.
- **Concerns** (`/concerns`): a symptom, question or worry with a title, a category, a severity of
  1 to 5 (1 mild, 3 moderate, 5 severe), a status (active, watching, resolved), an optional start
  date, notes and optional doctor tags. Active concerns are grouped by category, newest activity
  first; watching and resolved ones sit in a closed section. Each row shows the category colour,
  the current severity and the days since the last entry. A chip per category filters the list.
- **Concern detail**: the severity now, the story as a list of entries (newest first), the tagged
  doctors with links, and a big **Add entry** button that opens one short screen: pick a severity,
  type a line, save. The status changes with one tap.
- **Concern entries** are appended, one row per event: date and time of day, severity, a short
  note and optional tags such as "after walking" or "morning". The time starts at now and can be
  changed. No edits, no deletes, so the story stays true.
- **Categories** (`/concerns/categories`): seeded per profile with pain, sleep, mood, stomach, skin
  and other. The owner adds, renames, recolours and reorders them. A category that still has
  concerns cannot be deleted, and the page says why.
- **Doctors**: add, edit and archive, with specialty, clinic, phone, email, address, portal link and
  practice notes. The list is alphabetical. The detail page has call, email and portal buttons, the
  next visit, past visits and notes. Archived doctors keep their history and are not offered for
  new visits.
- **Visits**: add, edit, change status (upcoming, done, cancelled, no-show) and delete with a
  confirmation. The list shows upcoming first (soonest at the top), then past visits newest first,
  with a filter chip for each doctor. The detail page shows the doctor, time, reason, notes, status,
  follow-up date, the medication changes made at that visit with an **Add change** button, and an
  empty slot for concerns.
- **Medications** (`/meds`): name, strength, form, dosage and frequency as free text exactly as
  written on the prescription, optional start and end dates, an optional prescriber (a doctor), a
  pharmacy, optional refills left, status (active, paused, stopped) and an optional stop reason.
  Active medicines come first; paused ones sit with them and say **Paused**. **Stopped** is
  collapsed by default and holds stopped medicines and those whose end date has passed. They show
  as **Stopped** or **Ended**, and stay in the data.
- **Medication detail**: the prescription as written, dates, status, pharmacy, refills and a link to
  the prescriber, then the full change history newest first. Each change shows its kind, date, text
  and a link to the visit it came from. Buttons to edit and to stop with a reason. **Add change** is
  also on the medication detail.
- **Medication changes** are appended, one row per event: started, stopped, dose changed, refilled,
  discussed or side effect, with new dosage or frequency text, a note and a date. From a visit the
  visit is filled in already, and the change shows on both pages. The database allows no update or
  delete on these rows.
- **Search**: a search button in the top bar of the tab screens. A tap turns the bar into a field
  with a close button, and the keyboard opens at once. Results fill the screen under the header on
  their own solid layer, so the page behind never shows, and the layer scrolls by itself with one
  hit or none. It searches this profile only: doctors by name, specialty or organisation; visits by
  reason, notes or doctor name; medications by name, strength or the prescription text; concerns by
  title or notes; entries by note. Results are grouped by kind and quote the matching text. Case and
  accents are ignored, and partial words match. The close button or the back gesture opens the
  normal bar again and clears the query, and a tap on a result opens the record. The search runs
  over the rows the browser already holds, so it needs no request and works offline.
- **Before a visit**: an upcoming visit shows **Bring this up** at the top. Pick that doctor's open
  concerns and the current medicines; each item is one tap to add and one tap to remove. The list
  stays on the visit so it is the first thing at the appointment. Past visits show the list they
  had.
- **Concerns discussed**: a visit lists every concern in the chart as a chip. Tap to mark it
  discussed, tap again to take it out. The concern page lists the visits where it came up, newest
  first, each one a link.
- **Home** follows the order of a visit: the next visit (doctor, date, days to go and how many items
  are marked), then medications, open concerns and doctors. Each list holds at most three rows and
  has a **See all** link to its tab.
- **Cross-links**: the doctor page lists the medicines they prescribe, the medication page links to
  its prescriber, and the visit page lists its medication changes.
- **Permissions**: every doctor, visit, medication, change, category, concern and entry carries its
  profile id. Reads inherit the profile with
  `allowedTo.read(row.profile)`. Writes check the member row: the owner and editors write, viewers
  only read. Viewers see no create, edit or delete controls, and the server rejects their writes.
- **Offline**: create a doctor, a visit, a medication change or a concern entry with no network.
  It shows at once and syncs when the network returns. Two devices can add to the same profile
  without losing either one.
- **One small saved indicator** (`Saved.svelte`). No sync buttons and no conflict dialogs.
- **Full-screen forms** with Save in the top bar and native date and time pickers.
- **PWA**: manifest, maskable icons, service worker, full-screen standalone display. Light and dark
  follow the device.
- **Updates**: the app checks for a new build when it opens, when it comes back to the foreground
  and every 30 minutes. Every check is passive: a new build only shows a **New version ready** bar
  with Update and dismiss, once per version. The app never reloads by itself. Only a press of
  Update hands the worker over, deletes the old cache and reloads once, on the screen the person
  was on. It waits while a form, a sheet, search or a field is open, then applies. The applied
  version is kept, so the same build never reloads or toasts a second time. Settings has **Check
  for updates** (this device, latest found, the result). No network means no update and no error
  loop.

## Data model

`src/lib/schema.ts`, generated bindings in `src/lib/jazz.generated.ts`.

- `profiles`: `name`, `colour`, `share_code`, `is_self`, `owner_account_id`, member list.
- `profileMembers`: `profile_id` → profile, `member_account_id`, `role` (`owner` | `editor` |
  `viewer`).

- `doctors`: `profile_id` → profile, name, specialty, organisation, phone, email, address,
  `portal_url`, `notes`, `link_id` (the same doctor in more than one profile; empty means not
  shared), `archived`.
- `appointments`: `profile_id` → profile, `doctor_id` → doctor, `starts_at`, `duration_minutes`,
  `kind` (`in_person` | `video` | `phone`), `reason`, `status` (`upcoming` | `done` | `cancelled` |
  `no_show`), `notes`, `follow_up_on`.
- `medications`: `profile_id` → profile, `name`, `strength`, `form` (`tablet` | `capsule` |
  `liquid` | `inhaler` | `patch` | `injection` | `other`), `dosage`, `frequency` (free text),
  `start_date`, `end_date`, `prescriber_id` → doctor (optional), `pharmacy`, `refills_left`,
  `status` (`active` | `paused` | `stopped`), `stop_reason`, `look_shape` and `look_color`
  (optional presets from `src/lib/med-look.ts`, for the small drawing by the name).
- `medicationChanges`: `profile_id` → profile, `medication_id` → medication, `appointment_id` →
  visit (optional), `kind` (`started` | `stopped` | `dose_changed` | `refilled` | `discussed` |
  `side_effect`), `change_text`, `note`, `occurred_on` (date only, at local midnight) and
  `created_at` (the moment the row was written). Rows are appended and never edited.
- `concernCategories`: `profile_id` → profile, `name`, `colour`, `sort_order`.
- `concerns`: `profile_id` → profile, `title`, `category_id` → category, `severity` (1-5),
  `status` (`active` | `watching` | `resolved`), `started_on`, `notes`.
- `concernDoctors`: `profile_id` → profile, `concern_id` → concern, `doctor_id` → doctor. One row
  per pair, so a concern can name several doctors.
- `concernEntries`: `profile_id` → profile, `concern_id` → concern, `occurred_on` (date only, at
  local midnight), `occurred_time` (minutes after local midnight, set by the person; none on
  older rows), `created_at` (the moment the row was written), `severity`, `note`. Rows are
  appended and never edited.

A history list sorts newest first by `occurred_on`, then the entry's own time of day, then
`created_at`, then the row id (`src/lib/history.ts`). A concern entry with no own time shows the
time it was written. Rows written before `created_at` existed have none, so they fall back to
their id, which is made in order.
- `visitItems`: `profile_id` → profile, `appointment_id` → visit, `kind` (`concern` |
  `medication`), `concern_id`, `medication_id`. One row per item, so two people adding at the same
  time keep both.
- `visitConcerns`: `profile_id` → profile, `concern_id` → concern, `appointment_id` → visit. One
  row per pair.

The severity shown is the newest entry, or the value saved on the concern when the story is empty.

The shown status is worked out in `src/lib/medications.ts`: a past end date shows as **Ended**
without an edit, and the medicine is listed under Stopped.

Every chart record carries its profile the same way:

```ts
profile_id: s.uuid(),
profile: s.rel('profiles', 'profile_id'),
```

Reads inherit the profile with `allowedTo.read(row.profile)`. Writes check the member row and its
role with `exists.profileMembers({ profile_id, member_account_id: session.user, role: ['owner', 'editor'] })`.
`allowedTo.update` would not work here: profile settings are owner-only.

Rebuild the bindings after a schema edit. A schema change that adds or alters a table also needs a
migration:

```sh
npx jazz-tools migrations create --name <name>
npx jazz-tools generate
```

Better Auth's table module (`src/lib/schema-better-auth/schema.ts`) is generated by the Better Auth
CLI and is not edited by hand. Regenerate it with `npm run auth:generate`.

## Backend and offline behaviour

- `createJazz` runs inside the SvelteKit server. `authenticate` reads the Better Auth session cookie
  and names the user. The browser never holds a Jazz key.
- The browser starts with Jazz's thin client. After the first paint it loads the local-first client
  in the background, so later opens read from IndexedDB and work with no network.
- SvelteKit route handlers cannot upgrade WebSockets, so `/jazz` uses Jazz's HTTP stream fallback.
  Sync still works; it just does not use a WebSocket. Put a normal reverse proxy in front for TLS.
- The service worker is built by `scripts/build-sw.mjs` after `vite build`. It carries the build id
  and the full list of that build's files. A new worker waits; only the person's press of Update
  tells it to take over. It then deletes every cache from another build, claims the page and the
  app reloads once. A worker therefore never serves a file from an older build.
- After one successful online load, a reload with no network still opens the shell and the last
  synced data. `/version.json` is never cached by the worker, so a check is either fresh or fails.
- The layout preloads the code of every screen once the app is open, so creating a record offline
  can open its detail page too.
- Writes are separate rows. Two devices that add a visit, a change or a concern entry to the same
  profile keep both.

## Version and release

`package.json` holds the only version number. Change it there and run `npm run build`.

- `APP_VERSION` comes from `package.json`; `scripts/build-sw.mjs` writes it into `/version.json`,
  the service worker cache name and the settings About row.
- The short git commit and the build time are stamped at build time. A build outside a git
  checkout shows `dev` as the commit.
- Bump the version for every deploy, for example `npm version patch --no-git-tag-version`. A phone
  sees `version.json` change, offers the update, and the new worker replaces the old cache.
- Two builds open at the same time: the old one stays until the user taps Update.

## Deploy notes

- Run **one** process per data directory. Jazz locks it.
- Keep the data directory on a durable disk and back it up while the server is stopped (copy the
  whole folder, including `blobs/`).
- Set `BETTER_AUTH_URL` to the exact public `https://` origin. Service workers and PWA install need
  HTTPS (localhost is the exception).
- To keep an open tab working over a deploy, keep the previous build's hashed files available for a
  while: the local-first client loads them after the page opens. A request for a file the new build
  removed logs `Missing asset` and returns 404; the process keeps running.
- On iPhone: open the site in Safari → Share → **Add to Home Screen**. It opens full screen, with
  safe areas handled.
- On Android: Chrome → menu → **Install app** (or **Add to Home screen**).

## Out of scope (later phases)

Joining by code, passkeys, calendar sync, dose schedules and reminders. Creating a doctor or a
medication from inside the picker that selects one is not built yet; the pickers only choose from
what the chart holds. The share code and the regenerate action are real and persist; the join flow
is a later phase.
