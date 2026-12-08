# PTC Akola — Training & Administration ERP

A single, role-based ERP for **Police Training Centre, Akola**. Every record, approval,
register and report is reached through one console, and every action is authorised on the
server and written to an append-only audit trail.

This is a **standalone application** — it does not share code, database or sessions with any
earlier recruit-tracker project.

## Modules

| Module | Route | Capability |
| --- | --- | --- |
| Command dashboard | `/` (after sign-in) | Scoped to the signed-in role |
| Reports (period returns) | `/reports` | Sections gated per register |
| Search across registers | `/search` | Sections gated per register |
| Bulk import from CSV | `/import` | `trainee.create`, `stores.manage`, `finance.manage` |
| Your account security | `/security` | Any signed-in account — 2FA, sessions, security log |
| Trainees | `/trainees` | `trainee.*` |
| Trainee self-service portal | `/my`, `/my/attendance`, `/my/leave`, `/my/results` | `self.*` — own record only |
| Application status (before admission) | `/status` | trainee account, own application only |
| Enrolment review | `/enrollments` | `trainee.create` |
| Public enrolment form | `/enroll` | none — signed out, public — the only cadet enrolment form |
| Batches & squads | `/batches` | `batch.*` |
| Staff & instructors | `/staff` | `staff.*` — team sheet ordered by designation (Principal → Deputy Principals → Inspectors → Sub-Inspectors → staff officers → instructors → ministerial/support), hierarchy defined in `src/lib/staff-hierarchy.ts` |
| Attendance register | `/attendance` | `attendance.*` |
| Leave | `/leave` | `leave.*` |
| Examinations & results | `/exams`, `/exams/[id]` | `exam.*` |
| Fitness assessments | `/fitness` | `fitness.*` |
| Medical records (restricted) | `/medical` | `medical.*` |
| Disciplinary cases (restricted) | `/discipline` | `discipline.*` |
| Hostel | `/hostel` | `hostel.*` |
| Mess & menus | `/mess` | `mess.*` |
| Stores | `/stores` | `stores.*` |
| Vehicles & fuel | `/vehicles` | `vehicle.*` |
| Finance & budgets | `/finance` | `finance.*` |
| Inward / outward registers | `/documents` | `document.*` |
| Announcements | `/notices` | `notice.*` |
| SMS alerts | `/alerts` | `sms.send` |
| Public notice board | `/notice-board` | none — signed out, public items only |
| Access control | `/access` | `access.*` |
| Audit trail | `/audit` | `audit.read` |

## Approval and finance flow

1. A voucher is entered against a budget head (`PENDING`, with head utilisation shown).
2. The Principal approves or rejects it; only approved vouchers can be marked `PAID`.
3. Approval is audited with actor, capability, amount and previous status. Vouchers are never
   deleted, so the register always reconciles.

## Sign-in security

- **Account lockout.** Five consecutive wrong passwords lock the account for 15 minutes. The lock is checked
before the password, so guessing cannot continue while it is active. An expired lock clears itself on the
next attempt.
- **Network throttle.** Every attempt is recorded in `LoginAttempt` with IP and user agent. Thirty failed
attempts from one network within 15 minutes refuse all sign-ins from that network until the window passes.
- **Human check.** After three failures on an account (or ten from a network) the form asks a signed
arithmetic question; the answer token expires after ten minutes and cannot be reused. The wrong-password
message states how many attempts remain before the lock.
- **Audit trail.** `LOGIN`, `LOGIN_FAILED`, `LOGIN_CHALLENGE`, `LOGIN_ACCOUNT_LOCKED`, `LOGIN_LOCKED`,
`LOGIN_THROTTLED` and `LOGIN_BLOCKED` entries carry the IP and user agent. Unknown usernames get the same
generic message and are audited under the attempted name.
- **Unlock.** An officer with `access.user.update` sees **Unlock** beside any account with failures or a
lock on `/access`; unlocking clears the counter and lock and is audited. Failed passwords do not reveal
whether an account exists.
- **Remember me.** The sign-in screen offers a 30-day session ("Remember me"); otherwise the session
expires after 8 hours. Either way the cookie is `httpOnly` and `Secure` on HTTPS.
- **Forced password change.** Accounts created or reset with a temporary password must replace it on
the next sign-in through `/change-password` before reaching the portal; the Administrative Officer can
toggle this on account creation and password reset. Every user can also change their own password at
`/change-password`.
- **Last sign-in.** The dashboard and the access register show the time and network of the last
successful sign-in for the signed-in account.

## Exports, reports and search

- **Every register downloads as CSV.** `/api/export/<register>` serves trainees, enrolments, staff,
  attendance, leave, gate passes, examinations, finance, stores, vehicles, hostel, notices, the SMS
  outbox, the audit trail and accounts. Each export is guarded by the same capability as its screen
  (so an instructor downloads only their own batches), honours the filters currently applied, writes
  an `EXPORT` entry to the audit trail, and is written as UTF-8 with a BOM so Excel opens it correctly.
  The **Export CSV** button sits on the register's filter bar, and `/reports` lists every download the
  signed-in account may take.
- **`/reports`** is the period return: cadet strength by batch, attendance rate and breakdown, pass
  rates per assessment, leave and gate-pass totals, hostel occupancy, admissions awaiting a decision
  and budget-head utilisation for a chosen date range (default: the last 30 days). Each section appears
  only if the account holds that register's read capability.
- **`/search`** looks across cadets, staff, batches, gate passes, enrolment references and
  announcements, capability by capability, and links to the record itself.
- **`/import`** brings an existing spreadsheet in: cadet roster, store items or budget heads. Every row
  is validated before a single row is written, duplicate keys are refused rather than merged, and
  admission numbers continue the centre's own series.

## Account security and recovery

- **Two-factor authentication.** Any account can add an authenticator app from `/security` (TOTP,
  RFC 6238, no third-party dependency, no QR library — the key is shown for manual entry and the
  `otpauth://` link is displayed). Enrolment only completes when a live code is verified; turning it
  off requires the password again. Strongly recommended for Administrative Officer, Principal and
  Developer seats.
- **Self-service password reset.** `/forgot-password` sends a six-digit code by SMS to the mobile
  number already on the holder's staff or cadet record, valid for ten minutes with a five-attempt cap.
  The first answer is identical whether or not the username exists, so the form cannot be used to
  discover accounts. Accounts with no mobile on record (such as the developer seat) are reset by the
  Administrative Officer as before.
- **Public form protection.** `/enroll` and `/staff/register` are the only forms a stranger can submit,
  and both create a row and an account. Each now carries a honeypot field (invisible to people, filled
  by scripts) and a per-network limit of six submissions an hour, counted in the same `LoginAttempt`
  table the sign-in throttle uses. Neither defence reveals which one tripped.

## Documents and photographs

- **Photographs** are stored once in `PhotoAsset` and referenced as `/api/photo/<id>`. The old
  approach either wrote into `public/uploads` (publicly reachable) or inlined base64 into the record
  (so a register list shipped megabytes of image data). A register row now carries a short path, and
  the photo route is cached for a year.
- **Record documents** (medical certificates, transfer orders, enquiry papers, scanned dak) are
  attached from the cadet record, capped at 5 MB, PDF/JPEG/PNG/WebP, stored in `Attachment` and served
  only through the authenticated `/api/attachment/<id>` route, which re-checks the capability for that
  register on every open. Every upload and removal is audited.

## Operations

- **Health check.** `GET /api/health` reports database reachability, schema presence, licence state and
  response latency, and answers `503` when degraded, so an uptime monitor can watch the installation.
- **Data backup.** The developer console downloads a JSON snapshot of every operational table
  (`/api/developer/backup`). Password hashes, two-factor secrets, reset codes and binary file contents
  are deliberately excluded: a record backup must never double as a credential dump.
- **Retention.** The developer console prunes `LoginAttempt` telemetry and failed SMS rows older than a
  chosen number of days. `AuditLog` is append-only and is never pruned.
- **Pending work badge.** The portal header shows how many leave applications, enrolments and vouchers
  are waiting on the signed-in account.

## Licence and renewal

The ERP is sold with a term licence. A key is valid for one year by default and is
verified **offline** on the server, so the centre needs no internet connection and
the vendor needs no licence server.

How it works:

- A licence key looks like `PTC-LIC1.<payload>.<signature>`. The payload names the
  customer, the plan, the installation it is bound to and the expiry date, and it
  is signed with the vendor's **Ed25519 private key**. The app ships only the
  matching public key (`src/lib/license-key.ts`), so a customer cannot create or
  edit a key.
- A new installation runs a **30-day evaluation** without a key. After that the
  administration portal and the cadet portal are closed until a key is entered;
  the sign-in screen and `/license` stay reachable so the office can renew.
- A licence is **bound to the installation ID**, shown on `/license`. The ID is
  minted once and stored in the installation's database, so rebuilding the app,
  changing a network card or moving to another network does not invalidate a paid
  licence. Copying the software to another server needs a key for that installation.
- Renewal: issue a new key for the next term and paste it on `/license`. The new
  term replaces the old one immediately; no restart and no data change.
- 30 days before expiry the portal shows a renewal strip. After expiry there is a
  **7-day grace period** with a warning strip, then the portal is closed.
- Activation and rejected attempts are written to the audit trail.

### Vendor workflow (keep the private key on your machine)

```bash
cd erp
npm run license -- keygen          # once: creates keys/license-private.pem + public key
npm run license -- installation    # this installation's stored ID (open /license once first)

# Issue a one-year licence for the centre's installation ID:
npm run license -- issue --to "<customer name>" --iid <installation-id> --days 365
```

`keys/license-private.pem` is git-ignored and is the only thing that can mint a
licence — back it up and never ship it with the app. `--no-bind` issues a portable
key that runs on any machine (useful for demos); the default is bound.

The Administrative Officer (capability `access.user.update`) pastes the key on
`/license`. The screen shows the current term, days remaining and the installation
ID to send to the vendor.

### Developer console (separate section)

`/developer` is a separate section with its own layout, available only to the
vendor's developer account (role `DEVELOPER`, seeded from `prisma/seed.js`). It is
reachable even when the licence has expired, so a renewal can always be issued and
activated.

- `/developer` — installation ID, licence state, register counts and quick links.
- `/developer/license` — issue a signed key for a customer and installation ID, a
  fixed term in days, a plan label and an internal note. Every key issued here is
  kept in the `IssuedLicense` register with its customer, installation, term,
  expiry and activation status. The same page can activate a key on this server.
- `/developer/settings` — application settings: institution name and address in
  English and Marathi (used by the portal header), institution email and phone,
  vendor/support contacts (shown on `/license`) and the default plan label and term
  used by the issuing form.

The developer seat is deliberately separate from the police chain of command. It
holds only the three `developer.*` capabilities — no trainee, staff, medical,
disciplinary, financial or gate-pass access — so the Principal/SP login and the
vendor login never share powers. Signing in with it lands on `/developer`, and the
administration routes redirect there. The Developer role and account are hidden
from Access control and cannot be granted, edited, disabled or revoked by an
institution administrator. The vendor CLI (`npm run license`) still works offline;
the console is the same operation with a record of what was sold.

**Keep the private key off customer servers.** Issuing works only where a private
key is present on the issuing machine. Do not copy the private key into a customer
installation: it is the only thing that can mint a licence, and the developer
console will report a missing signing key there instead of issuing one.

Demo credentials on the sign-in screen appear **only in development**; a production
build (`npm run build && npm start`) never shows them.

## Web, Windows and macOS — one live database

There is exactly **one server and one database**. The browser, the Windows app and the macOS app are
all clients of that server, so a change saved on any device is the same record everywhere — there is
no local copy to drift or reconcile.

- **Web app** — open the server address in any browser (Windows, Mac, tablet, phone).
- **Windows / macOS app** — a desktop window onto the same address, with its own icon, menu and
  full-screen mode. First run asks for the server address (for example `https://erp.example.in` or
  `http://192.168.1.10:3001`); change it later from the app menu. The address is the only thing the
  desktop app stores locally.
- **Live updates** — every signed-in screen holds a Server-Sent Events connection (`/api/events`).
  When any account saves a change, the server signals every open screen, which re-fetches the page
  it is on (about one second). A refresh is deferred while a field is focused so typing is never
  interrupted. The stream carries no records; the normal role guards decide what each screen shows.
- Run **one application instance per database**. The change bus is in-process; that is the intended
  centre deployment and it keeps sync dependency-free.

### Build the desktop apps

```bash
cd erp/desktop
npm install

npm run dist:mac     # → desktop/release/PTC Akola ERP-1.0.0-<arch>.dmg
npm run dist:win     # → desktop/release/PTC-Akola-ERP-Setup-1.0.0.exe
```

Build on the platform you are shipping where possible: macOS `.dmg` on a Mac, Windows `.exe` on
Windows (electron-builder can also cross-build the Windows installer from macOS). The apps are
unsigned by default; for distribution outside the centre, sign/notarize the macOS build with an
Apple Developer ID and sign the Windows installer to avoid Gatekeeper/SmartScreen warnings.

### Publish the web app on the internet

Any always-on machine can host it — the centre's server PC, a Windows Server, or a small cloud VPS.

The database lives on the server you deploy to, so choose a Postgres provider and point
`DATABASE_URL` at it. Put HTTPS in front of the host (a reverse proxy, a platform SSL, or a
tunnel) and use that HTTPS address in the desktop apps. Back up the database on a schedule.

Requirements and boundaries:

- The server needs to be reachable from the devices using it. On the centre LAN, `http://<server-ip>:3001`
  is enough; from outside, publish it over HTTPS.
- Clients are online clients. If a device loses its connection to the server it cannot work on local
  data — by design, so two versions of a record can never exist. A local offline mode would need a
  full conflict-resolution layer and is deliberately not offered.
- The licence is installed once on the server; the desktop apps and browsers inherit it.
- The developer console and its signing key stay on the vendor side, not in the desktop installers.

## Cadet record sheet (A4)

`/trainees/[id]/print` prints the cadet's complete record on A4: photograph and identity, batch/squad and
service status, attendance summary and the full attendance register, leave history, gate passes,
examination results, fitness assessments, hostel allocation, stores issued and the administrative record
history. Clinical entries appear only for `medical.read` holders and disciplinary entries only for
`discipline.read` holders. The sheet reuses the print letterhead, repeats table headers across pages and
avoids breaking small sections across pages. A **Print full record** button on the cadet profile opens it.

## Staff self-registration

- The **Administrative Officer** issues a one-time link from `/staff/registrations` (optionally pinning the
designation and department, and setting a validity period). The page shows the full URL and a copy button.
- `/staff/register?token=…` is public (excluded from the session proxy) and is the only way a staff account
is created by the staff member. They upload a passport photograph, enter the particulars, choose their own
password, and the **mobile number becomes the username**.
- Submission creates a disabled `User` (inactive, password hashed with bcrypt) plus a `StaffRegistration`.
The invite is marked used. Nothing can sign in yet.
- The Administrative Officer approves from the same page: the system creates the `Staff` record (next free
`PTC-AKL-###` employee code, or one entered), assigns the role that fits the designation (editable), links
the user to the staff file, and activates the sign-in. Rejection keeps the account disabled and the record
on file. Every step is audited.
- The staff list shows the uploaded photograph. A demonstration link `PTC-STAFF-DEMO` is seeded — replace it
before going live.

## Leave and gate passes

Leave and the gate pass are separate records with separate authorities:

- **Leave** (`LeaveApplication`) is applied for by the cadet in `/my/leave`. Cadet leave is sanctioned by
the **Principal or Vice Principal** only: `decideLeave` refuses a trainee application from any other
account, even one that holds `leave.approve` for staff leave. Approving it writes the attendance
register for every day of the period.
- **Gate pass** (`GatePass`) is issued independently in `/outpasses`, by the **Principal or Vice
Principal** only (`outpass.issue`, and `isCommandAuthority` in `src/lib/auth.ts`). A pass names one
cadet, a purpose, a destination and a from/to date-time in IST, and carries the cadet's enrolment
photograph.
- **Expiry is derived, not scheduled.** A pass whose `toAt` has passed reads as *Expired* everywhere
(register, cadet page, print sheet) and stays in the register. A pass withdrawn before its return
time becomes *Revoked* with the reason and the officer's name; nothing is deleted.
- Pass numbers are sequential per year (`GP/2026/0001`) and allocated with a retry on collision.
  Overlapping open passes for the same cadet are refused, a pass cannot run longer than 7 days.
- The printed sheet shows the photograph, pass number, identity, period, purpose and the generation
timestamp (`Generated <date, time> by <officer>`) with no signature blocks. A4 print styling is in
`globals.css`.
- The cadet sees every pass — active, expired, revoked — in `/my` and `/my/outpasses`, and can print
  their own sheet. No cadet can open another cadet's pass: the sheet checks the trainee link.

## Enrolment flow

The public `/enroll` form — linked from the sign-in screen and the only cadet enrolment form — is filled
without signing in: batch (compulsory), police particulars, personal details, contact and address,
physical and educational data, and a photograph (JPEG/PNG/WebP, ≤2 MB, stored under
`public/uploads/enrollments`). Each submission gets a reference number such as `PTC/ENR/2026/0001` and
is written to the audit trail as a public submission.

Submitting the form **generates the cadet's sign-in immediately**: the username is the batch number and
the chest number (batch 70, chest 1 is `70-1`) and the password is the mobile number entered in the form.
The success screen shows both. The account holds the `TRAINEE` role at `SELF` scope but has no trainee
record yet, so signing in lands on `/status` with the application reference and progress.

The application is **not** a trainee record. It lands in `/enrollments` (capability `trainee.create`)
where an officer verifies it and either admits the applicant — which creates the `Trainee` with a
generated admission number, batch, squad, joining date, submitted photograph and the existing sign-in
(the account is linked, never duplicated) — or rejects it with a recorded reason. Duplicate mobile
numbers, duplicate chest numbers in the batch and an already-used sign-in name are refused server-side.
The Principal and Vice Principal can open any admitted cadet's profile straight from the decision row.

Marks are entered per assessment and per trainee; a saved mark is upserted, and absentees are
stored explicitly (`absent`, no mark) rather than as a zero. Medical and disciplinary records are
gated by their own restricted capabilities and audited on every write — clinical notes and case
descriptions are deliberately not copied into the audit summary.

## Run

```bash
cd erp
npm install
npm run setup      # Prisma client, schema, catalogue and the Administrative Officer
npm run dev        # http://127.0.0.1:3000
```

`npm run setup` is idempotent: it creates the permission catalogue, the system roles, the departments
and the vendor's developer seat, and never touches existing records.

### The only account in a fresh installation

The centre starts with a single sign-in. Every other seat — Principal, instructors, wardens, store,
medical, clerical staff and cadets — is created from inside the application once that officer is in.

| Username | Password | Role |
| --- | --- | --- |
| `admin` | `Admin@PTC` | Administrative Officer — admissions, establishment, access control |

Change that password on the first sign-in (`Access control → Accounts`, or the account's own record).
If a database already holds data, `npm run db:fresh` clears every operational table (cadets, staff,
batches, registers, stores, hostel, vehicles, notices, audit trail, accounts), keeps the licence and
institution settings, and provisions the `admin` seat again.

`npm run db:seed` still loads the full demonstration dataset (nine staff logins, batches, 70-odd
cadets) for development and training; never run it against a live installation.

### Trainee sign-ins

A trainee account is created when the office admits an enrolment, and can also be created from
`Access control → Accounts`: the username is `<batch number>-<chest number>` and the password is the
mobile number on the enrolment form, with `Chest@<chest number>` as the fallback. The account holds
only the `TRAINEE` role at `SELF` scope.

## SMS alerts

Outbound SMS goes through an SMS provider (`POST /v3/messages`, free-form text on the SMS
channel). `SENTDM_API_KEY` lives in `.env` and is read only on the server. `/alerts` sends
one message to a single recruit (by chest number), to every trainee in training in a batch,
or to a number handed over by the office; numbers are normalised to E.164 (`+91`) first.
Every attempt — queued or refused — is written to the `SmsMessage` outbox with the provider's
message id or its refusal reason, and a failed row can be retried from the same page.

Deciding a trainee leave or outpass application also texts the decision to the number on
record. That send is logged but never blocks the decision: a messaging outage leaves the
approval standing and the failure visible in the outbox.

The SMS account needs an SMS channel and a sending number before anything is delivered;
`/alerts` shows the account's real channel status and refuses nothing silently.

## Who does what

Each module has one working owner and, where money or discipline is involved, a separate approver.
No single account has to type every record.

| Work | Owner (write) | Approver / oversight |
| --- | --- | --- |
| Public enrolments and admissions | Administrative Officer | Principal and Vice Principal (see queue, open any cadet profile) |
| Trainee records, batches, squads | Administrative Officer | Principal |
| Morning parade and session attendance | Instructor (own batches) | Principal may correct |
| Assessment marks | Instructor (own batches) | Principal may revise |
| Fitness tests | Instructor | Medical Officer (reads) |
| Medical examinations | Medical Officer | Principal reads; no one else |
| Disciplinary cases | Principal | Auditor reads |
| Hostel blocks, beds, allocation | Hostel Warden | Principal reads |
| Mess menus and covers | Hostel Warden | Principal reads |
| Stores, stock issues | Quartermaster | Principal reads |
| Vehicle documents and fuel | Quartermaster | Administrative Officer |
| Inward / outward dak | Office Clerk | Administrative Officer |
| Budget heads and vouchers | Administrative Officer | **Principal sanctions** (preparer ≠ approver) |
| Leave | Instructor, staff and the trainee themselves apply | Warden (hostel), Medical Officer (medical), Principal |
| Trainee self-service | Trainee (own record only) | Principal and Auditor read the registers |
| Announcements | Administrative Officer, Principal | — |
| SMS alerts | Administrative Officer, Principal, Hostel Warden | Auditor reads the outbox in the audit trail |
| Accounts, roles, audit | Principal | Auditor reads the trail |

Notes on the split:

- The Principal holds **no** `finance.manage`, `document.manage`, `vehicle.manage` or `medical.write`.
  Sanctioning is deliberately separate from preparing, and clinical notes stay in the medical section.
- The Auditor cannot read `medical.read`: audit access covers the administrative record, not clinical notes.
- Dashboards and navigation are derived from capabilities, not role names, so each account sees only its
own work and its own figures.

## Language and devices

- **Bilingual interface (English / मराठी).** The switch in the sidebar footer, the mobile header and
  the public pages stores the choice in the `ptc_locale` cookie, so server-rendered registers change
  language on the next request without a client-side flash. `<html lang>` follows the choice.
- Navigation shows the selected language first and the other language underneath, so a Marathi label
  can always be matched to the English term used on registers.
- Translations live in `src/lib/i18n.ts`, keyed by the exact English string. `PageHeader` and `Stat`
  translate by lookup, so a new page picks up the interface language by using those components; a
  missing phrase stays in English rather than breaking the page.
- **Mobile and tablet.** Below 1024px the sidebar becomes an off-canvas drawer opened from the header
  button: all options (Command, Enrolments, every register) stay in one grouped list, the drawer closes
  on navigation or Escape, and body scrolling is locked while it is open. Tap targets are at least
  42-46px, form fields render at 16px so iOS does not zoom on focus, and wide tables scroll inside
  their own container.

## Architecture

- **Next.js 16** App Router, React Server Components, Server Actions (no separate REST layer).
- **Prisma** ORM. Postgres (Neon) in every environment: the database URL comes from
  `DATABASE_URL` and is written into `.env` by `neon deploy`.
- **Auth**: bcrypt password hashes, signed JWT session cookie (`jose`), 8-hour expiry,
  disabled-account rejection, login audit.
- **Authorisation**: 53 named capabilities, 11 seeded roles, per-grant scope
  (`GLOBAL → INSTITUTION → DEPARTMENT → BATCH → SELF`). Enforced in three places: navigation,
  server action/route guard, and query filter.
- **Audit**: `AuditLog` records actor, capability, action, entity, before/after JSON, reason and
  timestamp. No update or delete path exists for it in the codebase.

## Security notes before production

1. Rotate `SESSION_SECRET` and every demo password.
2. Move to PostgreSQL and enable encrypted connections.
3. Serve over HTTPS so the `secure` session cookie flag applies.
4. Photographs and documents are stored in the database and served through `/api/photo/<id>` and the
   authenticated `/api/attachment/<id>`. On a large installation move them to object storage (S3/R2)
   and keep only the key in the record.
5. Schedule and test database backups. The developer console can download a JSON snapshot for off-site
   storage; verify a restore into a scratch database from the provider's own backup as well.
6. Enable two-factor authentication on the Administrative Officer, Principal and Developer accounts.
