# Team Division, GitHub Branch Workflow, Presentation & Viva Guide

**CSE311L — Database Systems (North South University), Section 6, Group 4**  
**Project:** University Library Management System (Laravel 12 API + React 19/TypeScript + MariaDB 10.4 on XAMPP + Smart Discovery via Ollama `bge-m3`)  
**Repository:** https://github.com/Szaman07/CSE311-Library-Management-System  
**Audience:** 4-person team (Team Lead + 3 teammates) preparing for GitHub submission, live group demo, and project viva.

> **Quick links to companion handbooks:**  
> - **Brand new to running the ZIP in XAMPP?** Start with [`Beginner-Starter-Guide.md`](Beginner-Starter-Guide.md) · [Interactive HTML](viva/Beginner-Starter-Guide.html) · [Printable PDF](viva/Beginner-Starter-Guide.pdf)  
> - **Code trace & viva diagrams:** [`viva/Feature-walkthrough.html`](viva/Feature-walkthrough.html) · [Printable PDF](viva/Feature-walkthrough.pdf)  
> - **Full API & source browser:** [`viva/API-Guide.html`](viva/API-Guide.html) · [Printable PDF](viva/API-Guide.pdf)

---

## 1. System Snapshot & Fresh-ZIP Verification Results

Every layer of the prebuilt XAMPP release (`Library-XAMPP-viva.zip`) was tested from a fresh extraction into a clean throwaway Apache + MariaDB 10.4 server (separate from real XAMPP data):

| Layer | Verified Result |
| --- | --- |
| **First-visit setup (`start.php`)** | Automatically generates `backend/.env` with a fresh `APP_KEY`, imports `database/01`–`06`, and opens the built React app (`HTTP 200`). |
| **Apache `.htaccess` security** | Blocks direct browser access (`HTTP 403`) to `backend/.env`, `backend/composer.json`, `database/*.sql`, and `RESET-LIBRARY-DATA.cmd`. |
| **Database (`MariaDB 10.4`)** | 3 databases (`lib_members`, `lib_catalog`, `lib_discovery`), 16 base tables + 1 SQL view (`loan_fine_status`), 370 books (with 370 real covers in the ZIP), 573 physical copies, 10 sections, 22 genres, 354 authors, 10 seeded accounts, 370 indexed discovery vectors, 12,566 trigrams. |
| **Backend API flow checks** | `83 / 83` HTTP assertions passed (`flow-checks-student-id.py` — cards, catalogue, holds, renewals, atomic return-and-clear fines, duplicate author, renewal after return). |
| **New-feature API checks** | `76 / 76` checks passed (`new-feature-checks.py` — 7-digit student ID, sections, all-members & close account, student notifications, card requests, fines by student, holds, cover upload, auto-indexing, consistency rules). |
| **Database consistency fuzzing** | `600 / 600` random API actions verified against all `17` database invariants (`0` broken). |
| **Threaded Apache concurrency** | `320 / 320` parallel requests returned `HTTP 200` (proving `Env::disablePutenv()` prevents `.env` loss on Windows Apache). |
| **Smart Discovery search eval** | Ollama ON: **Smart Recall@10 = 1.00 (MRR 0.97)**, **Meaning Recall@10 = 1.00 (MRR 0.94)** vs plain keyword 0.20. Ollama OFF: **Smart Recall@10 = 0.65 (MRR 0.62)** graceful fallback with zero errors. |
| **Frontend browser E2E QA** | `45 / 45` real-browser flows passed across student & librarian accounts (registration, login, 10 sections, covers, Smart/Meaning search, recommendations, similar books, book window, renewal request/approve/decline, place/cancel hold, smart Circulation book/copy & student picker, atomic clear-fine-and-return + automatic card reissue, student profile notifications & unread badge, card request reissue, all-members & close account, pending approval, add book + JPEG cover upload + add copy + move section + arrange sections), with `0` console errors, `0` page errors, and `0` unexpected HTTP ≥ 400 responses. |

---

## 2. How Work Is Divided Among the 4 Group Members

The repository has **1 shared foundation branch (`shared-base`)** and **5 feature branches (`feature/*`)** that merge cleanly into **`main`** (total: **48 API routes**). For a **4-person group** (1 lead + 3 teammates), work divides cleanly with zero overlap:

| Team Member | Role & Feature Area | GitHub Branch(es) | Database Tables Owned | Routes | Key Backend Files | Key Frontend Files |
| --- | --- | --- | --- | --- | --- | --- |
| **Member 1 (Sadman Zaman — Lead)** | **Auth, Notifications, XAMPP Core & Smart Discovery** | `shared-base` + `feature/discovery` + `main` integration | `lib_members.notification`, `lib_members.personal_access_tokens`, `lib_discovery.book_index`, `lib_discovery.book_index_trigram` | **13** (5 auth + 3 notifications + 5 discovery) | `AuthController.php`, `NotificationController.php`, `Services/Notifications.php`, `Controller.php`, `Account.php`, `start.php`, `bootstrap/app.php`, `DiscoveryController.php`, `IndexBooks.php`, `Services/{Ollama,Trigrams,Vectors,SearchIndex}.php` | `App.tsx`, `AccountViews.tsx`, `Notifications.tsx`, `api.ts`, `usePageRefresh.ts`, `Discovery.tsx`, discovery search in `Catalogue.tsx` |
| **Member 2 (Ayat Ibne Shakhawot)** | **Members, Library Cards & Card Requests** | `feature/members-cards` | `lib_members.account`, `lib_members.library_card`, `lib_members.card_request` | **7** | `MemberController.php`, `CardRequestController.php`, `Services/LibraryCards.php` | `Members.tsx`, `Cards.tsx`, `PendingRegistrations.tsx` |
| **Member 3 (Faiyaz Intesar)** | **Catalogue, Sections, Books, Copies & Covers** | `feature/catalogue` | `lib_catalog.section`, `lib_catalog.genre`, `lib_catalog.author`, `lib_catalog.book`, `lib_catalog.book_author` *(M:N)*, `lib_catalog.book_copy` | **18** | `BookController.php`, `CopyController.php`, `AuthorController.php`, `GenreController.php`, `SectionController.php` | `Catalogue.tsx`, `BookDetails.tsx`, `AddBook.tsx`, `Sections.tsx` |
| **Member 4 (Munia Islam Srabon)** | **Circulation: Loans, Renewals, Holds & Fines** | `feature/loans` + `feature/holds-fines` | `lib_catalog.loan`, `lib_catalog.hold`, `lib_members.fine` *(cross-DB FK)*, view `lib_catalog.loan_fine_status` | **10** (5 loans + 5 holds/fines) | `LoanController.php`, `HoldController.php`, `FineController.php`, `Services/LoanReturns.php` | `Loans.tsx`, `Holds.tsx`, `Fines.tsx` |

> **Why this 4-person split works so well:**
> - **Member 1 (Lead)** owns the hardest infrastructure & AI parts (Sanctum tokens, XAMPP Apache setup, PR merges, and Ollama/trigram/vector Smart Discovery) so the other three teammates can master clean, readable SQL + CRUD + transactions.
> - **Member 2** owns the entire identity & card lifecycle (registration approval, member search, account status, visual card, card requests, direct reissue).
> - **Member 3** owns the entire catalogue & relational core (370 books, sections vs genres, the project's only M:N junction table `book_author`, physical copies, ISBN autofill, cover uploads).
> - **Member 4** owns the entire borrowing lifecycle end-to-end (issue → renew → return → holds turn ready → overdue fines view → pay 300 Tk fine & auto-reissue card), cleanly separated across `feature/loans` and `feature/holds-fines`.

---

## 3. GitHub Branch Architecture & Team Workflow

### 3.1 How the Branches Are Separated

```mermaid
flowchart LR
    SB["shared-base<br/>Auth, My account, SQL 01-06, XAMPP shell"]
    MC["feature/members-cards<br/>Member 2: 7 routes"]
    CAT["feature/catalogue<br/>Member 3: 18 routes"]
    LN["feature/loans<br/>Member 4: 5 routes"]
    HF["feature/holds-fines<br/>Member 4: 5 routes"]
    DIS["feature/discovery<br/>Member 1: +5 routes on catalogue"]
    MAIN["main · v1.0.0 Final<br/>All 48 routes + cross-feature UI glue"]

    SB --> MC
    SB --> CAT
    SB --> LN
    SB --> HF
    CAT --> DIS
    MC --> MAIN
    CAT --> MAIN
    LN --> MAIN
    HF --> MAIN
    DIS --> MAIN
```

### 3.2 Exact Code Separation Rule

- **`shared-base`** holds the shared foundation so **every branch builds and runs standalone**:
  - Sign-in, registration, logout, profile (`AuthController.php`, `Account.php`, `Controller::requireLibrarian`, `AccountViews.tsx`, `App.tsx` shell, `api.ts` core, `usePageRefresh.ts`).
  - All 6 agreed SQL files (`database/01_lib_members.sql` through `06_discovery_index.sql`), XAMPP entry files (`index.php`, `.htaccess`, `backend/public/start.php`, `RESET-LIBRARY-DATA.cmd`), and `team-docs/`.
- **Each `feature/*` branch** adds **only its own controllers, services, routes, and React screens** on top of `shared-base` (except `feature/discovery`, which sits on `feature/catalogue` because Smart Discovery renders directly inside the Catalogue page and Book window).
- **`main`** merges all 5 feature branches together and adds only two tiny cross-feature UI connections:
  1. `<PlaceHold>` inside `BookDetails.tsx` (connects `feature/catalogue` + `feature/holds-fines`).
  2. Clickable book titles in `Loans.tsx`, `Holds.tsx`, and `Fines.tsx` opening `<BookDetails>` (connects `feature/loans` & `feature/holds-fines` + `feature/catalogue`).

### 3.3 How an Examiner Can Inspect Any Member's Exact Code on GitHub

Anyone (instructor, viva examiner, or teammate) can see the exact files a member owns with one Git command (or GitHub's **Compare** page):

| Branch to Inspect | Command / GitHub Compare | Shows Only |
| --- | --- | --- |
| Shared base | `git log shared-base` | Auth, XAMPP bootstrap, SQL schema, page shell |
| Member 2 (`members-cards`) | `git diff --stat shared-base..feature/members-cards` | `MemberController`, `CardRequestController`, `LibraryCards`, `Members.tsx`, `Cards.tsx`, `PendingRegistrations.tsx` |
| Member 3 (`catalogue`) | `git diff --stat shared-base..feature/catalogue` | `Book/Copy/Author/Genre/SectionController`, `Catalogue.tsx`, `BookDetails.tsx`, `AddBook.tsx`, `Sections.tsx` |
| Member 4 (`loans`) | `git diff --stat shared-base..feature/loans` | `LoanController`, `Loans.tsx` (including renewal request + approve/decline) |
| Member 4 (`holds-fines`) | `git diff --stat shared-base..feature/holds-fines` | `HoldController`, `FineController`, `Holds.tsx`, `Fines.tsx` |
| Member 1 (`discovery`) | `git diff --stat feature/catalogue..feature/discovery` | `DiscoveryController`, `IndexBooks`, `Ollama`, `Trigrams`, `Vectors`, `SearchIndex`, `Discovery.tsx`, discovery UI in `Catalogue.tsx` & `BookDetails.tsx` |

### 3.4 Day-to-Day Git & GitHub Workflow for Teammates

1. **Clone your own feature branch into XAMPP `htdocs`:**
   ```powershell
   cd C:\xampp\htdocs
   git clone --branch feature/loans https://github.com/Szaman07/CSE311-Library-Management-System.git library-loans
   cd library-loans
   ```
2. **Install dependencies and build once** (see `team-docs/viva/Rebuild-from-source.md`):
   ```powershell
   cd backend; composer install --no-dev; cd ..
   cd frontend; npm ci; npm run build:ship; cd ..
   ```
3. **Run and test locally:** Start Apache & MySQL in XAMPP, open `http://localhost/library-loans/`.
4. **Edit ONLY files in your feature** (your controller(s), your `.tsx` page(s), and your block in `backend/routes/api.php`).
5. **Verify before pushing:**
   ```powershell
   C:\xampp\php\php.exe -l backend\app\Http\Controllers\LoanController.php
   cd frontend; npx tsc --noEmit; npm run build:ship; cd ..
   ```
6. **Commit & push to your branch (never push directly to `main` — `main` is branch-protected via CODEOWNERS):**
   ```powershell
   git add <your-files>
   git commit -m "Describe your change in plain English"
   git push origin feature/loans
   ```
7. **Open a Pull Request on GitHub** (`feature/<your-branch>` → `main`). Member 1 (Sadman) reviews the diff, verifies no rules are broken, and merges into `main`.
8. **Expected merge conflict hotspots (normal and easy to fix in 30 seconds):**
   - `backend/routes/api.php`: if two branches add routes near the bottom of the `auth:sanctum` group, keep both route blocks.
   - `frontend/src/Catalogue.tsx` & `BookDetails.tsx`: if both `feature/catalogue` and `feature/discovery` edit nearby lines, keep both the catalogue change and the discovery props/imports.
   - `frontend/src/App.tsx` & `api.ts`: each branch adds its own tab/import/helper; keep all of them on `main`.

---

## 4. Plain-English Code Explanation Guide (Teach Your Teammates in 15 Minutes)

### The One-Picture Mental Model Everyone Must Know

Every single button in the app follows the exact same 4-step path:

```
1. User clicks a button in React (frontend/src/*.tsx)
       ↓
2. api() in frontend/src/api.ts sends HTTP JSON + "Authorization: Bearer <token>" to Apache
       ↓
3. Apache forwards /api/... to Laravel (backend/routes/api.php → Controller)
       ↓
4. Controller checks role (requireLibrarian), validates input, runs SQL on MariaDB (lib_members / lib_catalog / lib_discovery), and returns JSON
```

*Tell every teammate:* **"You do NOT need to memorize all 50+ files. Know the 4-step path above, and know your own 2–5 files cold."**

---

### Member 1 (Sadman — Lead): Shared Base + Smart Discovery

- **XAMPP Zero-Config Startup (`index.php`, `.htaccess`, `backend/public/start.php`):**
  - `.htaccess` blocks the browser from touching anything outside `index.php` and `backend/public/` (so `backend/.env` returns `403 Forbidden`).
  - `start.php` runs on first visit: creates `backend/.env` with a fresh random `APP_KEY`, checks if the newest tables in all 3 databases exist (`personal_access_tokens`, `card_request`, `fine`, `loan_fine_status`, `book_index_trigram`, `section`), imports `database/01`–`06` if empty, and redirects to `backend/public/library/index.html`.
- **Windows Threaded Apache Fix (`backend/bootstrap/app.php`):**
  - Calls `Env::disablePutenv()`. On Windows, XAMPP Apache runs PHP in multiple threads inside one process; `putenv()` is process-global, so concurrent requests used to wipe each other's `.env` settings. Disabling `putenv()` makes all 320 parallel requests return `200 OK`.
- **Authentication & NSU Student IDs (`AuthController.php`, `Account.php`, `Controller.php`):**
  - Laravel Sanctum stores hashed API tokens in `lib_members.personal_access_tokens`. Every protected call sends `Authorization: Bearer <token>`. Logout deletes the current token; changing password deletes other devices' tokens.
  - `Account::fullStudentId()` accepts either 7 digits (`2211042`) or all 10 digits (`2211042642`) matching `^2[1-6][1-3]\d{4}(642)?$` and normalizes to the 10-digit ID stored in `account.student_no`.
  - `Controller::requireLibrarian()` centralizes the `403 Forbidden` role guard across every librarian-only endpoint.
  - `usePageRefresh.ts` reloads the current screen automatically when you switch tabs/windows back to it (so changes made by the librarian window appear in the student window without pressing F5).
- **Smart Discovery (`DiscoveryController.php`, `Services/{SearchIndex,Trigrams,Vectors,Ollama}.php`, `Discovery.tsx`):**
  - **Automatic indexing (`SearchIndex::catchUp()`):** Stores an `md5` `source_hash` of each book's title + authors + genre + description in `lib_discovery.book_index`. Whenever a book is added or edited, `GET /api/discovery/status` or `GET /api/search` automatically re-indexes up to 10 changed books — no manual rebuild button needed.
  - **Smart search (`mode=smart`):** Combines 3 signals: exact title/author match + **3-character trigram overlap** (`lib_discovery.book_index_trigram`, fixing typos like `"dostovsky"` → *Crime and Punishment* and Banglish like `"golpogucho"`) + **semantic cosine similarity** (when Ollama `bge-m3` is running).
  - **Meaning search (`mode=meaning`):** Calls local Ollama (`http://127.0.0.1:11434/api/embed`, model `bge-m3`) to turn the user's description (e.g. `"boy adrift with a tiger"`) into a 1,024-number vector, then `Vectors::distance()` computes cosine distance in PHP against the JSON vectors stored in `lib_discovery.book_index.meaning` (so it works on XAMPP's MariaDB 10.4 without needing MariaDB 11.8's native `VECTOR` type!).
  - **Similar books, Recommendations & Genre check:** Compare stored vectors — so **they keep working even when Ollama is offline!**

---

### Member 2: Members, Library Cards & Card Requests (`feature/members-cards`)

- **Database tables (`database/01_lib_members.sql`):**
  - `account`: stores students and librarians (`role`, `status`: `pending` / `active` / `suspended` / `deactivated`, unique `email` and `student_no`).
  - `library_card`: tracks every card issued to a student (`card_no` like `LIB-0002-1`, `issued_on`, `expires_on` = +1 year, `status`: `active` / `lost` / `expired` / `replaced`).
  - `card_request`: student's replacement form (`reason`: `lost`/`damaged`/`stolen`/`expired`/`other`, `details`, `status`: `pending`/`reissued`/`rejected`, `handled_by`, `librarian_note`, `new_card_no`).
- **Backend controllers & service:**
  - `MemberController.php`:
    - `GET /api/accounts` — librarian searches students by 7-digit ID, full ID, name, or email (`?q=`, `?status=pending`).
    - `GET /api/accounts/{id}` — loads one member's full profile, full card history, open loans (cross-DB join to `lib_catalog.loan` + `book_copy` + `book`), and unpaid fines (from `lib_catalog.loan_fine_status`).
    - `PATCH /api/accounts/{id}` — approves `pending` students, suspends/reactivates accounts, and deletes their active Sanctum tokens immediately if suspended/deactivated. **Safety rules:** refuses editing librarian accounts (`403`) and refuses deactivating a student with open loans or unpaid fines (`409`).
    - `POST /api/accounts/{id}/cards` — librarian directly issues/reissues a card (only for active students).
  - `CardRequestController.php`:
    - `POST /api/card-requests` — student submits a replacement request; refuses a second pending request (`409`); student's current card keeps working while pending.
    - `GET /api/card-requests` — students see only their own requests; every librarian sees all pending requests.
    - `PATCH /api/card-requests/{id}` — librarian chooses `reissue` (atomically issues new card via `LibraryCards::issue()` and records `new_card_no`) or `reject` (keeps old card unchanged); locks the row (`FOR UPDATE`) so two librarians cannot decide the same request twice (`409`).
  - `Services/LibraryCards.php`: shared DB transaction helper — marks any current `active` card `'replaced'`, counts prior cards (`COUNT(*) + 1`), builds `LIB-0002-2`, and inserts the new `active` card valid for 1 year.
- **Frontend pages:**
  - `Cards.tsx`: draws the green NSU plastic library card (`LibraryCard`) and the student's **Ask for a new card** form + live decision banner (`MyCard`).
  - `Members.tsx`: librarian's **Card requests** queue at the top (Reissue / Reject with optional note), **Member status** filter (`All members`, `Active`, `Pending approval`, `Suspended`, `Closed`) + search bar, automatic full list of all students, `MemberPanel` (details, open loans, unpaid fines, Approve/Suspend/Reactivate/**Close account**/Reissue buttons, Card history table), plus `PendingRegistrations.tsx` below. Closing an account requires zero open loans and zero unpaid fines (`409` otherwise), revokes Sanctum tokens, cancels open holds, and rejects pending card requests.

---

### Member 3: Catalogue, Sections, Books, Copies & Covers (`feature/catalogue`)

- **Database tables (`database/02_lib_catalog.sql`):**
  - `section`: 10 ordered shelf sections (`Textbooks & Reference` #1 … `Manga & Graphic Novels` #10), controlled by integer `position`.
  - `genre`: 22 subject labels (kept separate from `section` — *section* is which shelf a book stands on, *genre* is what subject it belongs to; e.g. *The Odyssey* sits in section `Poetry` with genre `Classics`).
  - `author` + `book` + `book_author`: **the project's only Many-to-Many (M:N) relationship** (a book can have multiple authors; an author can write multiple books; `book_author` has composite primary key `(book_id, author_id)`).
  - `book_copy`: individual physical books with unique `barcode` (`C0001`..`C0573`), `shelf_mark`, and `status` (`available`, `issued`, `lost`, `withdrawn`).
- **Backend controllers:**
  - `BookController.php`:
    - `GET /api/books` — returns all 370 books with concatenated author names (`GROUP_CONCAT`), genre, section, `total_copies`, `available_copies`, and librarian-only `shelf_barcodes`. Supports `?q=`, `?genre=`, `?section=`.
    - `GET /api/books/{id}` — returns full book details, authors array, copies list, `expected_back` (earliest due date if all copies are out), waiting hold count, and `your_loan` (if the signed-in student currently holds a copy).
    - `POST /api/books` & `PATCH /api/books/{id}` & `DELETE /api/books/{id}` — validates unique ISBN and distinct `author_ids`, writes `book` + `book_author` inside a transaction; refuses deleting a book that still has loans (`409`).
    - `GET /api/isbn/{isbn}` — calls Open Library API (`openlibrary.org/isbn/{isbn}.json`) to autofill title, authors, publisher, and year.
    - `POST /api/books/{id}/cover` — librarian uploads a JPEG (`<= 4 MB`), verified with `image/jpeg` + actual JPEG magic check (`getimagesize()`), saved to `backend/public/covers/{book_id}.jpg`.
  - `CopyController.php`: adds physical copies (`POST /api/books/{id}/copies`) and edits/withdraws copies (`PATCH /api/copies/{id}`, refusing to withdraw a currently issued copy `409`). **Smart side-effect:** adding an available copy automatically turns waiting holds on that book `ready`; withdrawing the last available copy puts `ready` holds back to `waiting`.
  - `SectionController.php`, `GenreController.php`, `AuthorController.php`: list, create, rename, and swap section `position` (`move: 'up' | 'down'`).
- **Frontend pages:**
  - `Catalogue.tsx`: renders horizontal scrollable shelves (10 books per shelf + "See all"), section/genre/"On shelf only" filters, and librarian buttons (**Add a book**, **Arrange sections**).
  - `BookDetails.tsx`: modal dialog with `<Cover>` (loads `/covers/{id}.jpg` and falls back to a color-coded CSS drawn cover if missing), book metadata, librarian `CopiesTable`, `AddCopy`, `ChangeCover`, and `MoveToSection`.
  - `AddBook.tsx`: form with **Fill in from ISBN**, comma-separated authors (auto-creates missing authors), section/genre pickers, and optional JPEG cover upload.
  - `Sections.tsx`: librarian **Arrange sections** panel with `↑` / `↓` reorder, inline Rename, and Add section.

---

### Member 4: Circulation — Loans, Renewals, Holds & Fines (`feature/loans` + `feature/holds-fines`)

- **Database tables & view (`02_lib_catalog.sql` + `03_fine_and_view.sql`):**
  - `lib_catalog.loan`: records each checkout (`copy_id`, `account_id`, `issued_at`, `due_date` = +14 days, `returned_at`, `renewal_status`: `none`/`requested`/`approved`/`declined`, `renewal_count`).
  - `lib_catalog.hold`: notification-only queue (`book_id`, `account_id`, `status`: `waiting`/`ready`/`fulfilled`/`cancelled`).
  - `lib_members.fine`: records **paid** fines (`loan_id` UNIQUE cross-DB FK to `lib_catalog.loan`, `account_id`, `amount`, `paid_at`, `recorded_by`).
  - **SQL VIEW `lib_catalog.loan_fine_status`** (the heart of the fines engine!): automatically joins `loan` + `lib_members.fine` for every overdue loan and computes:
    - `days_overdue = DATEDIFF(COALESCE(DATE(returned_at), CURDATE()), due_date)`
    - `fine_amount`: `100` Tk (1–10 days), `200` Tk (11–30 days), `300` Tk (31+ days)
    - `is_paid`: `1` if a row exists in `lib_members.fine`, else `0`
    - `blocks_borrowing`: `1` when `days_overdue >= 31` AND unpaid!
- **Backend controllers:**
  - `LoanController.php` (`feature/loans`):
    - `POST /api/loans` (Issue): inside a transaction with **`SELECT ... FOR UPDATE`** row locks, enforces **all 6 borrowing rules**: (1) copy exists & is `available`, (2) student is `active`, (3) student has an `active`, non-expired library card, (4) student has `< 3` open loans, (5) student has no blocking (31+ day unpaid) fine, (6) student does not already have another copy of the same book. Marks copy `issued`, inserts 14-day loan, marks student's own hold `fulfilled`, and reverts other students' `ready` holds to `waiting` if no shelf copies remain.
    - `PATCH /api/loans/{id}/return` (Return): calls `Services/LoanReturns::settle()` — in one atomic cross-DB transaction, sets `returned_at = NOW()`, marks copy `available`, turns all `waiting` holds on that book to `ready`, and (if the loan is overdue) records the fine in `lib_members.fine` and auto-reissues the card when clearing the last 31+ day block.
    - `PATCH /api/loans/{id}/renewal` (Student request): uses one atomic `UPDATE` with `CAN_REQUEST_RENEWAL` checking all 4 rules (still out, not overdue `due_date >= CURDATE()`, `renewal_count = 0`, `renewal_status = 'none'`).
    - `PATCH /api/loans/{id}/renewal/verdict` (Librarian approve/decline): `approved` adds `+14 days` to `due_date` and sets `renewal_count = 1`; `declined` leaves `due_date` unchanged. Rejects closed loans (`409`).
  - `HoldController.php` (`feature/holds-fines`):
    - `POST /api/holds`: students only (`403` for librarians); refuses if a copy is already on the shelf (`409`), if the student already has a copy of that book out (`409`), or if the student already has an active hold (`409`).
    - `PATCH /api/holds/{id}`: student cancels their own `waiting`/`ready` hold (`status = 'cancelled'`).
  - `FineController.php` & `Services/LoanReturns.php` (`feature/holds-fines`):
    - `GET /api/fines`: reads directly from the `loan_fine_status` view (`?status=unpaid|blocking|paid|all`, `?student=` for librarians).
    - `POST /api/fines` (Clear fine & return): calls the exact same `LoanReturns::settle()` transaction as Circulation! If the copy is still out, it returns the copy (`returned_at = NOW()`, `book_copy.status = 'available'`, waiting holds → `ready`), inserts the payment into `lib_members.fine` (using the view's 100/200/300 Tk amount — never trusting the client), and if this cleared the student's last 31+ day blocking fine, atomically replaces their old card (`status = 'replaced'`) and issues a brand-new `active` card (`LIB-xxxx-n`). Overdue books can never be returned with unpaid fines left behind!
- **Frontend pages:**
  - `Loans.tsx`: student **My loans** (status filters, overdue fine notices, and **Request renewal** button when `can_request_renewal === 1`); librarian **Circulation** (Issue form by barcode + 7-digit student ID, **Return copy** for on-time books or **Return & clear (100/200/300 Tk)** for overdue books, `Renewal requests` filter showing active holds count + **Approve renewal** / **Decline renewal**).
  - `Holds.tsx`: `PlaceHold` button (in book window when all copies are out), `ReadyHoldsNotice` banner at top of every student page when a requested book returns, and `Holds` list with **Cancel hold**.
  - `Fines.tsx`: lists overdue fines with 100/200/300 Tk tiers, librarian student filter, and one-click **Clear fine & return** button that restocks the copy, records the fine, and shows the automatic card reissue receipt!

---

## 5. 4-Person Live Presentation & Demo Script (10–12 Minutes)

### 5.1 Pre-Demo Checklist (Do 5 Minutes Before Presenting)

1. Double-click `RESET-LIBRARY-DATA.cmd` and type `RESET` (so all 370 books, overdue loans, holds, and card requests are 100% fresh).
2. Confirm **Apache** and **MySQL** are green in XAMPP Control Panel, and **Ollama** is running (`ollama list` shows `bge-m3`).
3. Open **3 browser tabs/windows** side by side:
   - **Window A (Normal Chrome/Edge):** `http://localhost/<folder>/` — for **Student** login (`2211042` / `password` — Rahim Ahmed).
   - **Window B (Incognito/Private):** `http://localhost/<folder>/` — for **Librarian** login (`librarian@northsouth.edu` / `password` — Nusrat Jahan).
   - **Window C (phpMyAdmin):** `http://localhost/phpmyadmin/` — open the SQL tab ready to run the verification query.

### 5.2 Timed Speaking Order & Exact Clicks

| Time | Speaker | What to Say & Click Live |
| --- | --- | --- |
| **0:00 – 2:30** | **Member 1 (Sadman)**<br/>*Intro, Architecture, Auth & Smart Discovery* | 1. Introduce the 3-database architecture (`lib_members`, `lib_catalog`, `lib_discovery`), 48 routes, and how XAMPP runs React + Laravel + MariaDB together with `.htaccess` protecting `.env`.<br/>2. **Window A:** Sign in as Rahim using the 7-digit ID **`2211042`** + password **`password`** (explain `642` normalization, Sanctum Bearer token, and the unread notification badge on **My account**).<br/>3. Show **Recommended for you** on the Catalogue.<br/>4. Type **`dostovsky`** (Smart search) → *Crime and Punishment* ranks #1 despite the typo.<br/>5. Switch Search by to **Meaning**, type **`boy adrift with a tiger`** → *Life of Pi* ranks #1 (explain `bge-m3` 1,024-dim JSON vectors + PHP cosine distance).<br/>6. Click *Crime and Punishment* → show **Similar books**, then close.<br/>*Handoff:* *"Now Faiyaz will show how the catalogue, sections, copies, and covers work."* |
| **2:30 – 5:00** | **Member 3**<br/>*Catalogue, Sections, Books, Copies & Covers* | 1. **Window A:** Click **Back to all sections** → scroll the 10 ordered shelves (`Textbooks & Reference` down to `Manga & Graphic Novels`), explain **Section** (physical shelf) vs **Genre** (subject label), and filter by Genre `Computer Science` + **On shelf only**.<br/>2. **Window B (Librarian):** Sign in as **`librarian@northsouth.edu`** / **`password`**.<br/>3. Click **Arrange sections** → move a section up and back down.<br/>4. Click **Add a book** → enter an ISBN or type a new book (e.g. ISBN `9780009998887`, Title `Demo Book`, Author `George Orwell`, Section `Novels`), attach a cover JPEG if desired, click **Save the book** → book window opens automatically.<br/>5. Inside the book window: add copy **`C0999`** (shelf `DM-1`), show the **Copies** table, and move the book to another section.<br/>*Handoff:* *"Now [Member 2] will show how student accounts, library cards, and card requests are managed."* |
| **5:00 – 7:30** | **Member 2**<br/>*Members, Library Cards & Card Requests* | 1. **Window A (Student):** Click **My account** → show Rahim's details (`2211042642`) and the NSU plastic **Library card** (`LIB-0002-1`).<br/>2. Click **Ask for a new card** → choose `Lost`, type `"Lost on the bus"`, click **Send request** → notice shows pending while current card keeps working.<br/>3. **Window B (Librarian):** Click **Members** → point to the **Card requests** queue showing both Imran's seeded `Damaged` request and Rahim's new `Lost` request.<br/>4. Type note `"Collect at desk"` and click **Reissue card** on Rahim's request.<br/>5. Search **`2211042`** → click **Open** → show Rahim's **Card history** table (old card `replaced`, new card `active`) and open loans with barcodes (`C0016`).<br/>6. Switch briefly to **Window A** → show that `usePageRefresh` automatically updated Rahim's card number and displayed the ready-at-desk notice without pressing F5!<br/>*Handoff:* *"Finally, [Member 4] will walk through borrowing, renewals, holds, overdue fines, and prove everything in MariaDB."* |
| **7:30 – 10:30** | **Member 4**<br/>*Loans, Renewals, Holds, Fines & DB Proof* | 1. **Window A (Student):** Click **My loans** → click *Harry Potter* title to show copy **`C0016`** in the book window; click **Request renewal** on *Nineteen Eighty-Four* (`C0003`) → status becomes `Renewal requested`.<br/>2. Search **`Lalsalu`** in Catalogue (0 copies on shelf) → open it → click **Place a hold** → show it under **My holds**.<br/>3. **Window B (Librarian):** Open **Circulation** → demonstrate the smart **Issue a book** picker (type an author/title to pick an available copy and a student name to auto-fill their ID), then filter **Renewal requests** → click **Approve renewal** on Rahim's loan (+14 days).<br/>4. Open **Fines** (or filter **Overdue** in Circulation) → filter student **`2211045`** (Sadia, *The Hobbit*, `C0014`) → show `300 Tk · Unpaid · blocks borrowing` → click **Clear fine & return** → in one atomic transaction, copy `C0014` is restocked `available`, the 300 Tk fine is recorded, borrowing is unblocked, a new library card (`LIB-0005-2`) is reissued, and Sadia receives notifications in her profile.<br/>5. **Window C (phpMyAdmin):** Run the live SQL verification query below to prove all 3 databases hold the live records. |

### 5.3 Live phpMyAdmin Proof Query (Show During Q&A)

```sql
SELECT
  (SELECT COUNT(*) FROM lib_members.account)        AS accounts,
  (SELECT COUNT(*) FROM lib_members.library_card)   AS cards,
  (SELECT COUNT(*) FROM lib_members.fine)           AS paid_fines,
  (SELECT COUNT(*) FROM lib_catalog.book)           AS books,
  (SELECT COUNT(*) FROM lib_catalog.book_copy)      AS copies,
  (SELECT COUNT(*) FROM lib_catalog.loan)           AS loans,
  (SELECT COUNT(*) FROM lib_discovery.book_index)   AS indexed_books;
```

### 5.4 Watch the Database Live While Practicing (Real-Time Testing)

While rehearsing or playing around with the app, keep **either** phpMyAdmin (`http://localhost/phpmyadmin/`) on the right half of your screen **or** run this 2-second auto-refreshing PowerShell dashboard so you can watch every click immediately change MariaDB (press `Ctrl + C` to stop; change `-P 3306` to `-P 3399` if using the throwaway test DB):

```powershell
while ($true) {
  Clear-Host
  Write-Host "LIVE MARIADB ($(Get-Date -Format 'HH:mm:ss')) — Ctrl+C to stop" -ForegroundColor Green
  & C:\xampp\mysql\bin\mysql.exe -h 127.0.0.1 -P 3306 -u root -t -e "
    SELECT
      (SELECT COUNT(*) FROM lib_members.account) AS accounts,
      (SELECT COUNT(*) FROM lib_members.personal_access_tokens) AS tokens,
      (SELECT COUNT(*) FROM lib_members.card_request WHERE status='pending') AS card_reqs,
      (SELECT COUNT(*) FROM lib_members.fine) AS paid_fines,
      (SELECT COUNT(*) FROM lib_catalog.book) AS books,
      (SELECT COUNT(*) FROM lib_catalog.loan WHERE returned_at IS NULL) AS open_loans,
      (SELECT COUNT(*) FROM lib_catalog.hold WHERE status IN ('waiting','ready')) AS holds,
      (SELECT COUNT(*) FROM lib_discovery.book_index) AS indexed;
    SELECT l.loan_id, a.name, c.barcode, l.due_date, l.renewal_status
    FROM lib_catalog.loan l
    JOIN lib_members.account a ON a.account_id = l.account_id
    JOIN lib_catalog.book_copy c ON c.copy_id = l.copy_id
    WHERE l.returned_at IS NULL ORDER BY l.loan_id DESC LIMIT 6;"
  Start-Sleep -Seconds 2
}
```

**Quick per-member table watch list in phpMyAdmin:**
- **Sadman (Member 1):** `lib_members.personal_access_tokens` (login/logout), `lib_discovery.book_index` & `book_index_trigram` (auto-indexing on add/edit book).
- **Ayat (Member 2):** `lib_members.account` (register/approve/suspend), `card_request` & `library_card` (request → reissue `replaced`/`active`).
- **Faiyaz (Member 3):** `lib_catalog.section`, `book`, `book_author`, `book_copy` (add book/copy, move section, reorder shelves).
- **Munia (Member 4):** `lib_catalog.loan`, `book_copy`, `hold`, `loan_fine_status` (view), and `lib_members.fine` + `library_card` (300 Tk fine → auto-reissue).

---

## 6. Project Viva Q&A Bank

### Part A: Shared Architecture & Database Questions (Every Member Should Know)

1. **Why do you have 3 separate databases instead of 1?**  
   *Answer:* Separation of domain responsibilities and cleaner access boundaries — `lib_members` owns identity/cards/fines, `lib_catalog` owns books/copies/circulation, and `lib_discovery` owns derived search indexes (vectors + trigrams) that can be dropped and rebuilt without risking operational data. MariaDB supports cross-database JOINs and foreign keys on the same server.
2. **Where do you use cross-database foreign keys?**  
   *Answer:* `lib_catalog.loan.account_id` and `lib_catalog.hold.account_id` reference `lib_members.account(account_id)`, `lib_members.fine.loan_id` references `lib_catalog.loan(loan_id)`, and `lib_discovery.book_index.book_id` references `lib_catalog.book(book_id)` with `ON DELETE CASCADE`. That's also why dropping the databases requires `SET FOREIGN_KEY_CHECKS = 0`.
3. **Why did you use raw SQL files (`01`–`06`) instead of Laravel migrations/Eloquent?**  
   *Answer:* CSE311L is a Database Systems course, so writing explicit `CREATE TABLE`, `FOREIGN KEY`, `VIEW`, `JOIN`, `GROUP BY`, and `FOR UPDATE` transactions makes every relational design choice directly visible and easy to inspect in phpMyAdmin.
4. **How are passwords and sessions secured?**  
   *Answer:* Passwords are salted and hashed with bcrypt (`Hash::make` / `Hash::check`). Sessions use Laravel Sanctum personal access tokens stored hashed in `lib_members.personal_access_tokens` and sent via `Authorization: Bearer <token>`. Suspending an account or changing a password immediately revokes tokens.
5. **How do you prevent browser access to `backend/.env` in XAMPP `htdocs`?**  
   *Answer:* The root `.htaccess` denies (`Require all denied` / `403 Forbidden`) every path except `index.php` and `backend/public/`. We verified `backend/.env`, `composer.json`, and `database/*.sql` all return HTTP `403`.
6. **What is the only Many-to-Many (M:N) relationship in your ERD?**  
   *Answer:* `book` ↔ `author` (`writes`), resolved by the junction table `lib_catalog.book_author` with composite primary key `(book_id, author_id)` and `ON DELETE CASCADE` on `book_id`.

---

### Part B: Per-Member Deep-Dive Viva Questions

#### For Member 1 (Sadman — Auth, XAMPP Core & Smart Discovery)
- **Q: How does Smart Discovery work on XAMPP's MariaDB 10.4 if MariaDB 10.4 has no `VECTOR` data type?**  
  *A:* Each book's 1,024-float `bge-m3` embedding is stored as a JSON array in `lib_discovery.book_index.meaning`, and `Services/Vectors.php` computes cosine distance (`1 - dot / (||a|| * ||b||)`) in plain PHP. With 370 books, that runs in a few milliseconds.
- **Q: How does typo-tolerant search find *Crime and Punishment* when someone types `"dostovsky"`?**  
  *A:* `Services/Trigrams.php` strips accents (`Str::ascii`), lowercases text, pads words, and splits them into 3-letter pieces (`dos`, `ost`, `sto`, `tov`, `ovs`, `vsk`, `sky`) indexed in `lib_discovery.book_index_trigram`. Matching shared trigrams scores overlapping books even when letters are missing or swapped.
- **Q: What happens if Ollama is turned off during the demo?**  
  *A:* Nothing crashes. `GET /api/discovery/status` reports `meaning_online: false`, disables the Meaning dropdown with a clear note, and **Smart search (trigrams + titles/authors), Similar books, Recommendations, and Genre check** all continue working using the pre-stored vectors in `06_discovery_index.sql`.
- **Q: How do newly added books get indexed without a "Rebuild index" button?**  
  *A:* `SearchIndex::catchUp()` compares `md5(title + authors + genre + description)` against `book_index.source_hash` on status/search requests and automatically indexes up to 10 new or modified books per request.
- **Q: Why does `bootstrap/app.php` call `Env::disablePutenv()`?**  
  *A:* Windows XAMPP Apache runs PHP in worker threads inside one process. `putenv()` is shared globally across threads and cleared at request end, causing parallel requests to lose `DB_*` variables. Disabling `putenv()` isolates `.env` per request.

#### For Member 2 (Members, Library Cards & Card Requests)
- **Q: When a student submits a card request, does their old card stop working immediately?**  
  *A:* No. The student's existing `active` card keeps working while the `card_request` row is `pending`. Only when a librarian approves with `decision = 'reissue'` does `LibraryCards::issue()` mark the old card `'replaced'` and insert a new `'active'` card in one transaction.
- **Q: What if two librarians click Reissue/Reject on the same card request at the same moment?**  
  *A:* `CardRequestController::update()` runs inside `DB::transaction()` and locks the request row with `SELECT ... FOR UPDATE`. The first librarian succeeds (`200`); the second sees `status !== 'pending'` and gets `409 Conflict`.
- **Q: Can a librarian suspend or deactivate a student who still has unpaid fines or unreturned books?**  
  *A:* `MemberController::update()` blocks `deactivated` if the student has open loans or unpaid fines (`409`). Suspending an active student revokes all their Sanctum tokens immediately so they are signed out on their next click.
- **Q: Can anyone use the API to suspend or edit a librarian account?**  
  *A:* No — `MemberController::update()` explicitly rejects modifications to accounts where `role !== 'student'` (`409`) and `LibraryCards::issue()` refuses issuing library cards to non-students (`409`).
- **Q: How are library card numbers generated?**  
  *A:* `LibraryCards::issue()` counts existing cards for that `account_id` (`COUNT(*) + 1`), pads the ID to 4 digits with `str_pad`, and formats `'LIB-'.$paddedId.'-'.($cardsSoFar + 1)` (e.g., `LIB-0002-1`, `LIB-0002-2`), valid for 1 year (`CURDATE() + INTERVAL 1 YEAR`).

#### For Member 3 (Catalogue, Sections, Books, Copies & Covers)
- **Q: What is the difference between `section` and `genre`?**  
  *A:* `section` is the physical shelf category shown in order on the catalogue (`Textbooks & Reference`, `Novels`, `Poetry`, `Manga & Graphic Novels`, etc. — ordered by `section.position`). `genre` is the subject label (`Computer Science`, `Classics`, `History`, etc.). Moving a book between sections never overwrites its genre.
- **Q: How does deleting a book protect loan history?**  
  *A:* `BookController::destroy()` checks if any copy of the book has rows in `loan` and refuses with `409 Conflict`. If it has never been borrowed, `ON DELETE CASCADE` cleanly cleans up `book_author`, `book_copy`, `hold`, and `lib_discovery.book_index`.
- **Q: What happens to waiting holds if a librarian adds a new copy of an all-out book — or withdraws the last copy on the shelf?**  
  *A:* `CopyController` syncs holds inside the same transaction: adding an `available` copy updates `waiting` holds to `ready`; withdrawing the last `available` copy reverts `ready` holds back to `waiting`.
- **Q: How are book covers stored and secured?**  
  *A:* Uploaded JPEGs (`POST /api/books/{id}/cover`, librarian-only, `<= 4 MB`) are validated with Laravel's `'mimes:jpg,jpeg'` file rule and saved to `backend/public/covers/{book_id}.jpg` using the integer book ID as filename (never trusting the uploaded filename). If a file doesn't exist, `<Cover>` renders a fallback drawn cover colored by `section_id`.
- **Q: How does "Fill in from ISBN" work if there is no internet during viva?**  
  *A:* `GET /api/isbn/{isbn}` catches `ConnectionException` cleanly and returns a readable message (`503`), and the librarian can still type all book fields manually.

#### For Member 4 (Circulation — Loans, Renewals, Holds & Fines)
- **Q: Why is `loan_fine_status` a SQL VIEW instead of a column stored in `loan`?**  
  *A:* Overdue days and fine tiers (`100 / 200 / 300 Tk`) change every day as `CURDATE()` advances. A SQL VIEW always computes the exact current fine on the fly without stale data or nightly cron jobs. Once paid, the payment receipt is permanently stored in `lib_members.fine`.
- **Q: Why are returning an overdue book and paying its fine combined into one atomic action?**  
  *A:* Keeping them separate would let a student return a late book without paying and leave unpaid fines hanging indefinitely, or force the librarian to click across two screens. Our shared `Services/LoanReturns::settle()` transaction (used by both Circulation and Fines) stamps `returned_at`, sets `book_copy.status = 'available'`, promotes waiting holds to `ready`, inserts the `lib_members.fine` row, and reissues a 31+ day blocked card — all together or not at all.
- **Q: What happens when a student settles a 31+ day overdue book?**  
  *A:* Inside one cross-DB transaction on `lib_catalog` + `lib_members`, `LoanReturns::settle()` returns and restocks the copy, inserts the 300 Tk `fine` payment row, checks whether any other unpaid 31+ day fines remain for that student, and if none remain, replaces the old card (`status = 'replaced'`) and issues a new active `LIB-xxxx-n` card atomically. If anything fails, the entire transaction rolls back.
- **Q: What prevents two librarians from issuing the same physical copy to two students at the exact same second?**  
  *A:* `LoanController::store()` wraps checkout in `DB::transaction()` and locks the copy row with `SELECT ... FROM book_copy WHERE barcode = ? FOR UPDATE` and the student's loans/card checks inside the transaction.
- **Q: What are all 4 rules required before a student can request a renewal?**  
  *A:* Defined in `LoanController::CAN_REQUEST_RENEWAL` (used identically by both `GET /api/loans` and `PATCH /api/loans/{id}/renewal`): (1) `returned_at IS NULL`, (2) `due_date >= CURDATE()` (not already overdue), (3) `renewal_count = 0` (maximum 1 renewal), and (4) `renewal_status = 'none'`.
- **Q: How do holds work in your system?**  
  *A:* Holds are **notification-only**: a student can place a hold only when all copies are out and they don't already have a copy out. When any copy is returned, all `waiting` holds on that book turn `ready` (triggering the top `ReadyHoldsNotice` banner). First eligible student to come to the desk borrows it, marking their hold `fulfilled`.

---

### Part C: 30-Minute Pre-Viva Coaching Plan for Sadman (How to Prep Your 3 Teammates)

1. **Minutes 0–5 (Everyone together):** Draw the 4-step flow (`React → api.ts → Laravel Controller → MariaDB`) and the 3 databases (`lib_members`, `lib_catalog`, `lib_discovery`) on paper.
2. **Minutes 5–15 (Individual ownership):** Open GitHub and show each teammate their own branch (`feature/members-cards`, `feature/catalogue`, `feature/loans` + `feature/holds-fines`) and walk through ONLY the 2–4 files in their row of Section 2.
3. **Minutes 15–25 (Live dry run):** Reset data with `RESET-LIBRARY-DATA.cmd` and run the 10-minute demo script (Section 5.2) once from start to finish with each person actually typing their own inputs.
4. **Minutes 25–30 (Lightning viva drill):** Ask each teammate 3 questions from their Section 6 Part B list until they can answer each in 2 plain sentences without reading notes.

---

## 7. One-Page Viva Cheat Card (Keep Open During Q&A)

| Quick Fact | Exact Value |
| --- | --- |
| **Stack** | XAMPP Apache + Laravel 12 API + React 19 / TypeScript + MariaDB 10.4 + Optional Ollama (`bge-m3`) |
| **Scale** | **3** databases · **16** base tables + **1** SQL view (`loan_fine_status`) · **48** API routes · **370** books & covers · **573** copies · **10** sections · **22** genres |
| **Demo Accounts** *(all password = `password`)* | Librarian: `librarian@northsouth.edu` · Rahim: `2211042` (`C0016` open) · Sadia: `2211045` (`300 Tk` blocking fine, `C0014`) · Imran: `2211048` (pending card + renewal request) |
| **Borrowing Rules** | 14-day loan · Max **3** open loans · **1** renewal (+14 days, librarian approves) · **1** copy per title per student · Active student account required · Unpaid 31+ day fine blocks borrowing |
| **Fine Tiers (`loan_fine_status`)** | `1–10` days = **100 Tk** · `11–30` days = **200 Tk** · `31+` days = **300 Tk** (blocks borrowing; settled atomically on return from Circulation or Fines; clearing last 31+ day block auto-reissues card) |
| **HTTP Status Codes** | `200`/`201` OK/Created · `204` Deleted/Logged out · `401` Missing/invalid token · `403` Wrong role (`requireLibrarian`) · `404` Missing or not owner · `409` Business rule conflict · `422` Invalid input |
| **Speaking Order** | **1.** Sadman (`shared-base` + `feature/discovery`) → **2.** Member 3 (`feature/catalogue`) → **3.** Member 2 (`feature/members-cards`) → **4.** Member 4 (`feature/loans` + `feature/holds-fines`) |

