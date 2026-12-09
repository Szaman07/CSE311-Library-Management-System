# University Library Management System

**CSE311L (Database Systems Lab) | North South University | Section 6, Group 4**

> **Branch `shared-base` — Shared Base, Authentication, and Notifications (Sadman Zaman, Lead · 8 routes).** Provides sign-in, 7/10-digit NSU ID registration, Sanctum authentication (`AuthController.php`, `Controller.php`, `Account.php`), student profile notifications (`NotificationController.php`, `Services/Notifications.php`, `Notifications.tsx`), XAMPP bootstrap (`index.php`, `.htaccess`, `start.php`, `RESET-LIBRARY-DATA.cmd`), SQL files `01`–`06`, shared React shell (`AccountViews.tsx`, `usePageRefresh.ts`), and `team-docs/`. All five feature branches build on this base; [`main`](https://github.com/Szaman07/CSE311-Library-Management-System/tree/main) merges all branches for `v1.0.0`.

A web-based university library management system built with raw SQL schemas on MariaDB 10.4 (three databases: `lib_members`, `lib_catalog`, and `lib_discovery`), a Laravel 12 REST API (48 endpoints with Sanctum Bearer authentication), and a React 19 + TypeScript frontend. It includes a 370-title catalogue across 10 ordered sections, barcode-level physical copy tracking, a smart title/author and student-name checkout picker, atomic overdue return and fine settlement, notification-only holds, a student profile notifications feed, and optional Ollama (`bge-m3`) semantic search.

---

## 1. Repository Branches and Team Ownership

The repository uses 7 branches with clear module boundaries: one shared base branch, five feature branches assigned across Group 4, and the integrated `main` branch. A GitHub ruleset protects `main`: changes arrive through a pull request approved by the code owner named in [`.github/CODEOWNERS`](.github/CODEOWNERS), and the branch cannot be force-pushed or deleted.

| Branch | Role | Owner (Group 4) | Scope and Routes | Owned Files |
| --- | --- | --- | --- | --- |
| [`main`](https://github.com/Szaman07/CSE311-Library-Management-System/tree/main) | Integrated release | All 4 Members *(reviewed by Sadman Zaman)* | Merged system (**48 routes**), cross-module UI links, documentation, and `v1.0.0` release | Merges `shared-base` + all 5 `feature/*` branches |
| [`shared-base`](https://github.com/Szaman07/CSE311-Library-Management-System/tree/shared-base) | Shared base, auth, and notifications | Sadman Zaman *(Lead)* | Sign-in, 7/10-digit NSU ID registration, Sanctum tokens, student notifications API and profile feed, XAMPP setup (`start.php`), `.htaccess`, SQL `01`–`06`, shared React shell, and `team-docs/` (**8 routes**) | `index.php`, `.htaccess`, `RESET-LIBRARY-DATA.cmd`, `backend/public/start.php`, `backend/bootstrap/app.php`, `AuthController.php`, `NotificationController.php`, `Services/Notifications.php`, `Controller.php`, `Account.php`, `database/01`–`06`, `AccountViews.tsx`, `Notifications.tsx`, `usePageRefresh.ts`, `team-docs/` |
| [`feature/members-cards`](https://github.com/Szaman07/CSE311-Library-Management-System/tree/feature/members-cards) | Members and library cards | Ayat Ibne Shakhawot | All-members list with status filter, pending registration approval, suspend/reactivate and close accounts (graduated or left), NSU library card view, replacement requests, and direct card reissue (**7 routes**) | `MemberController.php`, `CardRequestController.php`, `Services/LibraryCards.php`, `Members.tsx`, `Cards.tsx`, `PendingRegistrations.tsx` |
| [`feature/catalogue`](https://github.com/Szaman07/CSE311-Library-Management-System/tree/feature/catalogue) | Catalogue and physical inventory | Faiyaz Intesar | 370-book shelf view, 10 ordered sections vs. 22 subject genres, M:N `book_author` links, Open Library ISBN lookup, physical copy barcodes, and JPEG cover upload (**18 routes**) | `BookController.php`, `CopyController.php`, `AuthorController.php`, `GenreController.php`, `SectionController.php`, `Catalogue.tsx`, `BookDetails.tsx`, `AddBook.tsx`, `Sections.tsx` |
| [`feature/loans`](https://github.com/Szaman07/CSE311-Library-Management-System/tree/feature/loans) | Circulation and renewals | Munia Islam Srabon *(Part 1 of 2)* | Title/author copy picker and student name-to-ID autocomplete on checkout, row-locked borrowing rules, atomic return-and-clear copy restocking, renewal requests, and librarian verdicts (**5 routes**) | `LoanController.php`, `Services/LoanReturns.php`, `Loans.tsx` |
| [`feature/holds-fines`](https://github.com/Szaman07/CSE311-Library-Management-System/tree/feature/holds-fines) | Holds and overdue fines | Munia Islam Srabon *(Part 2 of 2)* | Notification-only online holds, `ReadyHoldsNotice` banner, derived `loan_fine_status` SQL view (`100` / `200` / `300 Tk`), and single-transaction **Clear fine & return** with automatic card reissue on 31+ day fines (**5 routes**) | `HoldController.php`, `FineController.php`, `Services/LoanReturns.php`, `Holds.tsx`, `Fines.tsx` |
| [`feature/discovery`](https://github.com/Szaman07/CSE311-Library-Management-System/tree/feature/discovery) | Smart Discovery | Sadman Zaman *(Lead)* | Built on `feature/catalogue`: hybrid typo/Banglish trigram search + `bge-m3` semantic search (RRF ranking), similar books, personalized recommendations, librarian genre suggestions, and automatic `source_hash` indexing (**5 routes**) | `DiscoveryController.php`, `Console/Commands/IndexBooks.php`, `Services/{Ollama,Trigrams,Vectors,SearchIndex}.php`, `Discovery.tsx`, discovery UI in `Catalogue.tsx` & `BookDetails.tsx` |

### Branch Flow

```mermaid
flowchart LR
    SB["shared-base<br/>Sadman · Auth, Notifications, SQL 01-06 (8 routes)"]
    MC["feature/members-cards<br/>Ayat · Members & Cards (7 routes)"]
    CAT["feature/catalogue<br/>Faiyaz · Catalogue & Copies (18 routes)"]
    LN["feature/loans<br/>Munia · Circulation & Renewals (5 routes)"]
    HF["feature/holds-fines<br/>Munia · Holds & Overdue Fines (5 routes)"]
    DIS["feature/discovery<br/>Sadman · Smart Discovery (5 routes)"]
    MAIN["main · v1.0.0<br/>Integrated Release (48 routes)"]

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

### Viewing Individual Contributions

| Member | GitHub Compare Link | Local Git Command |
| --- | --- | --- |
| Ayat Ibne Shakhawot | [Compare `shared-base...feature/members-cards`](https://github.com/Szaman07/CSE311-Library-Management-System/compare/shared-base...feature/members-cards) | `git diff --stat shared-base..feature/members-cards` |
| Faiyaz Intesar | [Compare `shared-base...feature/catalogue`](https://github.com/Szaman07/CSE311-Library-Management-System/compare/shared-base...feature/catalogue) | `git diff --stat shared-base..feature/catalogue` |
| Munia Islam Srabon (Loans) | [Compare `shared-base...feature/loans`](https://github.com/Szaman07/CSE311-Library-Management-System/compare/shared-base...feature/loans) | `git diff --stat shared-base..feature/loans` |
| Munia Islam Srabon (Holds & Fines) | [Compare `shared-base...feature/holds-fines`](https://github.com/Szaman07/CSE311-Library-Management-System/compare/shared-base...feature/holds-fines) | `git diff --stat shared-base..feature/holds-fines` |
| Sadman Zaman (Smart Discovery) | [Compare `feature/catalogue...feature/discovery`](https://github.com/Szaman07/CSE311-Library-Management-System/compare/feature/catalogue...feature/discovery) | `git diff --stat feature/catalogue..feature/discovery` |

---

## 2. Interface Preview and Entity-Relationship Diagram

<table>
  <tr>
    <td><img src="team-docs/screenshots/02-catalogue-shelves.png" alt="Catalogue shelves and recommendations" width="100%"><br/><sub><b>Catalogue and recommendations:</b> 370 titles grouped across 10 ordered sections.</sub></td>
    <td><img src="team-docs/screenshots/03-smart-search.png" alt="Typo-tolerant search" width="100%"><br/><sub><b>Smart search:</b> <code>"dostovsky"</code> ranks <i>Crime and Punishment</i> first using spelling trigrams.</sub></td>
  </tr>
  <tr>
    <td><img src="team-docs/screenshots/13-circulation-picker.png" alt="Circulation issue book picker" width="100%"><br/><sub><b>Circulation checkout:</b> search by title or author to pick an available copy, and autocomplete student IDs by name.</sub></td>
    <td><img src="team-docs/screenshots/14-student-notifications.png" alt="Student profile notifications" width="100%"><br/><sub><b>Student notifications:</b> unread counter in the navigation bar and profile feed for desk actions and hold changes.</sub></td>
  </tr>
  <tr>
    <td><img src="team-docs/screenshots/11-fines-reissue.png" alt="Clear fine and return" width="100%"><br/><sub><b>Clear fine &amp; return:</b> restocks the copy, records the 300 Tk fine, and reissues the library card in one transaction.</sub></td>
    <td><img src="team-docs/screenshots/12-members-cards.png" alt="Members and library cards desk" width="100%"><br/><sub><b>Members desk:</b> full student directory, status filters, Close account workflow, and card history.</sub></td>
  </tr>
</table>

<details>
<summary><b>Entity-Relationship Diagram (Chen Notation: 3 Databases, 13 Entity Sets, 15 Relationships)</b></summary>
<br/>
<a href="team-docs/LMS-ERD.svg"><img src="team-docs/LMS-ERD.png" alt="Library Management System Chen ERD" width="100%"></a>
<p>Files: <a href="team-docs/LMS-ERD.svg"><code>LMS-ERD.svg</code></a> (vector), <a href="team-docs/LMS-ERD.pdf"><code>LMS-ERD.pdf</code></a> (A4 landscape), and <a href="team-docs/LMS-ERD-Guide.pdf"><code>LMS-ERD-Guide.pdf</code></a>.</p>
</details>

---

## 3. Running the Project Locally

### Option A: Prebuilt XAMPP Package (Only XAMPP Required)

The prebuilt archive bundles Laravel's `vendor/` packages, the compiled React frontend, SQL files `01`–`06`, and all 370 cover images.

1. Download **`Library-XAMPP-viva.zip`** from the [`v1.0.0` GitHub Release](https://github.com/Szaman07/CSE311-Library-Management-System/releases/tag/v1.0.0).
2. Extract it directly into `C:\xampp\htdocs\library` so that `index.php` sits directly inside `C:\xampp\htdocs\library\`.
3. Open the XAMPP Control Panel and start **Apache** and **MySQL**.
4. Open [http://localhost/library/](http://localhost/library/). On the first visit (5–15 seconds), `backend/public/start.php` writes `backend/.env` with a generated `APP_KEY` and imports `database/01` through `06`.

### Option B: Build from Source

Requires XAMPP (PHP 8.2), Composer, and Node.js 22.12+:

```powershell
git clone https://github.com/Szaman07/CSE311-Library-Management-System.git C:\xampp\htdocs\library
cd C:\xampp\htdocs\library\backend; composer install --no-dev
cd ..\frontend; npm ci; npm run build:ship
```

Start Apache and MySQL in XAMPP and visit `http://localhost/library/`. Source clones render colored fallback covers automatically; librarians can upload JPEG covers from any book's detail modal.

### Sample Accounts *(Password: `password`)*

| Role | Sign-In Input | Sample Data State |
| --- | --- | --- |
| Librarian | `librarian@northsouth.edu` | Full access to Catalogue tools, Circulation, Holds, Fines, and Members |
| Student (Rahim) | `2211042` *(or `2211042642`)* | Open loans (`C0003` renewable, `C0016` *Harry Potter*), active card `LIB-0002`, unread notification |
| Student (Sadia) | `2211045` | 40-day overdue loan (`C0014`, 300 Tk, borrowing blocked) for testing **Clear fine & return** and card reissue |
| Student (Imran) | `2211048` | Pending `damaged` card replacement request and pending renewal request |
| Student (Arif) | `2211046` | No open loans or unpaid fines (past 300 Tk fine paid); suitable for testing **Close account** |

- **Reset sample data:** Run `RESET-LIBRARY-DATA.cmd`, type `RESET`, and reload `http://localhost/library/`.
- **Optional semantic search:** Install [Ollama](https://ollama.com/), run `ollama pull bge-m3`, and keep Ollama running. Without Ollama, spelling-tolerant smart search, similar books, recommendations, and genre suggestions still work from the stored vectors in `lib_discovery`.

---

## 4. Database Design and Core Rules

| Database | Tables and Views | Responsibility |
| --- | --- | --- |
| `lib_members` | `account`, `library_card`, `card_request`, `notification`, `fine`, `personal_access_tokens` | User accounts, 1-active-card history (`active_account_id` stored generated unique column), replacement requests, student notifications, paid fine receipts, Sanctum tokens |
| `lib_catalog` | `section`, `genre`, `author`, `book`, `book_author` *(M:N)*, `book_copy`, `loan`, `hold`, and view **`loan_fine_status`** | 370 books, 10 ordered sections, 573 physical barcodes (`open_copy_id` stored generated unique column), lending, holds, and live fine calculation |
| `lib_discovery` | `book_index`, `book_index_trigram` | 1,024-number JSON semantic vectors (MariaDB 10.4 compatible), 12,566 spelling trigrams, `md5` `source_hash` tracking for automatic re-indexing |

Key rules enforced on the server:
- **Row-locked checkout (`LoanController::store`):** Locks the student row first (`FOR UPDATE`), then the copy and book rows, and verifies that the student is `active`, the copy is `available`, the student has no unpaid 31+ day blocking fine, fewer than 3 open loans, and no other open copy of the same book. The database `UNIQUE (open_copy_id)` constraint also prevents issuing the same copy twice.
- **Atomic overdue settlement (`Services/LoanReturns::settle`):** Shared by `PATCH /api/loans/{id}/return` and `POST /api/fines`. Inside one cross-database InnoDB transaction, it timestamps `returned_at`, sets `book_copy.status = 'available'`, moves waiting holds to `ready`, inserts the `100` / `200` / `300 Tk` fine row computed by `loan_fine_status`, writes student notifications, and automatically reissues the library card when the student's final 31+ day block is cleared.
- **Account closure (`MemberController::update`):** Setting `status = 'deactivated'` requires zero open loans and zero unpaid fines (`409` otherwise), revokes active Sanctum tokens, cancels open holds, and rejects pending card requests.
- **XAMPP configuration:** Root `.htaccess` blocks direct browser access to `backend/.env`, `database/*.sql`, and configuration files (`403`). `Env::disablePutenv()` in `backend/bootstrap/app.php` prevents `.env` variable races under threaded Windows Apache.

---

## 5. Documentation Index

| Document | Formats | Contents |
| --- | --- | --- |
| Beginner Starter Guide | [Markdown](team-docs/Beginner-Starter-Guide.md) · [HTML](team-docs/viva/Beginner-Starter-Guide.html) · [PDF](team-docs/viva/Beginner-Starter-Guide.pdf) | Step-by-step XAMPP setup, live MariaDB monitoring, and troubleshooting |
| Quick API Guide | [HTML](team-docs/viva/Quick-API-Guide.html) · [PDF](team-docs/viva/Quick-API-Guide.pdf) · [API.md](API.md) | Reference for all 48 endpoints, roles, payloads, Postman collection ([`Library-API.postman_collection.json`](postman/Library-API.postman_collection.json)), and status codes |
| Team Division and Viva Guide | [Markdown](team-docs/Team-Division-Workflow-and-Viva-Guide.md) | Branch ownership, Git workflow, file breakdown per member, 10-minute demo script, and Q&A bank |
| Feature Walkthrough | [HTML](team-docs/viva/Feature-walkthrough.html) · [PDF](team-docs/viva/Feature-walkthrough.pdf) · [PHP ZIP](team-docs/viva/PHP-source.zip) | 14 code traces from browser clicks through React, Laravel, and MariaDB |
| Complete API and Source Archive | [HTML](team-docs/viva/API-Guide.html) · [PDF](team-docs/viva/API-Guide.pdf) | 199-page archival document with embedded downloadable source kit |
| ERD and Testing Docs | [ERD SVG](team-docs/LMS-ERD.svg) · [ERD PDF](team-docs/LMS-ERD.pdf) · [ERD Guide](team-docs/LMS-ERD-Guide.pdf) · [Viva Sheet](team-docs/LMS-ERD-Viva-Sheet.pdf) · [Testing Guide](team-docs/Testing-Guide.pdf) | Chen notation ERD, table-by-table guide, viva cue card, and verification steps |

---

## 6. Verification Results

Verified against a clean extraction on Apache + MariaDB 10.4:

| Test Suite | Result |
| --- | --- |
| First-visit `start.php` bootstrap and `.htaccess` `403` checks | Pass |
| Core API flow checks (`flow-checks-student-id.py`) | 83 / 83 pass |
| Feature API checks (`new-feature-checks.py`, incl. close account & notifications) | 76 / 76 pass |
| Randomized consistency tests (`consistency-checks.py`, 17 invariants) | 300 / 300 steps, 0 broken |
| Concurrent Apache load test (`parallel-checks.py`, 16 threads) | 320 / 320 HTTP 200 |
| Smart Discovery 20-query evaluation (`discovery-eval.py`) | Recall@10 = 1.00 (Ollama on) / 0.65 (offline fallback) |
| Playwright headless Edge E2E browser suite (both roles, all tabs) | 45 / 45 pass (0 console or HTTP errors) |

---

## Local Development

```powershell
cd backend; C:\xampp\php\php.exe artisan serve   # API on http://127.0.0.1:8000
cd frontend; npm ci; npm run dev                 # Vite dev server on http://localhost:5173
cd frontend; npm run build:ship                  # Build into backend/public/library
```
