# University Library Management System

**CSE311L — Database Systems Lab · North South University · Section 6, Group 4**

![Laravel 12](https://img.shields.io/badge/Backend-Laravel%2012%20(PHP%208.2)-FF2D20?style=flat-square)
![React 19](https://img.shields.io/badge/Frontend-React%2019%20%2B%20TypeScript-149ECA?style=flat-square)
![MariaDB 10.4](https://img.shields.io/badge/Database-MariaDB%2010.4%20(3%20DBs)-003545?style=flat-square)
![Routes](https://img.shields.io/badge/REST%20API-48%20Endpoints-173F35?style=flat-square)
![Books](https://img.shields.io/badge/Catalogue-370%20Books%20%C2%B7%20573%20Copies-276553?style=flat-square)
![Release](https://img.shields.io/badge/Release-v1.0.0%20Final-B98541?style=flat-square)

> **Branch `shared-base` — Shared Foundation, Auth & Notifications (Sadman Zaman — Lead · 8 routes).** Provides sign-in, 7/10-digit NSU ID registration, Sanctum authentication (`AuthController.php`, `Controller.php`, `Account.php`), student profile notifications (`NotificationController.php`, `Services/Notifications.php`, `Notifications.tsx`), XAMPP zero-config launcher (`index.php`, `.htaccess`, `start.php`, `RESET-LIBRARY-DATA.cmd`), all 6 SQL schema/seed files (`database/01`–`06`), shared React shell (`AccountViews.tsx`, `usePageRefresh.ts`), and `team-docs/`. All 5 `feature/*` branches build on this foundation; [`main`](https://github.com/Szaman07/CSE311-Library-Management-System/tree/main) merges everything into the final `v1.0.0` release.

A complete, multi-database University Library Management System built with raw SQL schemas, Laravel 12 REST API (48 routes, Sanctum Bearer auth), React 19 + TypeScript UI, and local AI-assisted Smart Discovery (typo-tolerant trigram search + `bge-m3` semantic vectors on XAMPP MariaDB 10.4).

---

## 1. GitHub Branches & Team Roles

This repository is organized into **7 clean branches** with zero feature overlap — 1 shared foundation, 5 feature branches mapped to Group 4 members, and 1 final integrated `main` branch protected by [`.github/CODEOWNERS`](.github/CODEOWNERS):

| Branch | Role in Repository | Owner (Group 4) | Scope & Routes | Owned Files |
| --- | --- | --- | --- | --- |
| [`main`](https://github.com/Szaman07/CSE311-Library-Management-System/tree/main) | **Final Integrated Release** | **All 4 Members** *(reviewed by Sadman Zaman)* | Complete merged system (**all 48 routes**), cross-feature UI glue, viva guides & `v1.0.0` release | Merges `shared-base` + all 5 `feature/*` branches |
| [`shared-base`](https://github.com/Szaman07/CSE311-Library-Management-System/tree/shared-base) | **Shared Foundation, Auth & Notifications** | **Sadman Zaman** *(Lead)* | Sign-in, 7/10-digit NSU ID registration, Sanctum tokens, student profile notifications & unread badge, XAMPP auto-installer (`start.php`), `.htaccess` security, all 6 SQL files, shared React shell & docs (**8 routes**) | `index.php`, `.htaccess`, `RESET-LIBRARY-DATA.cmd`, `backend/public/start.php`, `backend/bootstrap/app.php`, `AuthController.php`, `NotificationController.php`, `Services/Notifications.php`, `Controller.php`, `Account.php`, `database/01`–`06`, `AccountViews.tsx`, `Notifications.tsx`, `usePageRefresh.ts`, `team-docs/` |
| [`feature/members-cards`](https://github.com/Szaman07/CSE311-Library-Management-System/tree/feature/members-cards) | **Feature Module — Members & Cards** | **Ayat Ibne Shakhawot** | All-members directory with status filters, pending registration approval, suspend/reactivate & close accounts (graduated/left), visual NSU library card, replacement requests & direct card reissue (**7 routes**) | `MemberController.php`, `CardRequestController.php`, `Services/LibraryCards.php`, `Members.tsx`, `Cards.tsx`, `PendingRegistrations.tsx` |
| [`feature/catalogue`](https://github.com/Szaman07/CSE311-Library-Management-System/tree/feature/catalogue) | **Feature Module — Catalogue & Inventory** | **Faiyaz Intesar** | 370-book shelf catalogue, 10 ordered sections vs. 22 subject genres, M:N `book_author` links, Open Library ISBN autofill, physical copy barcodes & JPEG cover uploads (**18 routes**) | `BookController.php`, `CopyController.php`, `AuthorController.php`, `GenreController.php`, `SectionController.php`, `Catalogue.tsx`, `BookDetails.tsx`, `AddBook.tsx`, `Sections.tsx` |
| [`feature/loans`](https://github.com/Szaman07/CSE311-Library-Management-System/tree/feature/loans) | **Feature Module — Circulation & Renewals** | **Munia Islam Srabon** *(Part 1 of 2)* | Smart title/author copy picker & student name-to-ID autocomplete checkout, row-locked 6-rule checkout, atomic return-and-clear copy restocking, student renewal requests & librarian approve/decline workflow (**5 routes**) | `LoanController.php`, `Services/LoanReturns.php`, `Loans.tsx` |
| [`feature/holds-fines`](https://github.com/Szaman07/CSE311-Library-Management-System/tree/feature/holds-fines) | **Feature Module — Holds & Overdue Fines** | **Munia Islam Srabon** *(Part 2 of 2)* | Notification-only online holds, live `ReadyHoldsNotice` banner, `loan_fine_status` SQL view (`100`/`200`/`300 Tk`), one-click **Clear fine & return** with automatic 31+ day card reissue (**5 routes**) | `HoldController.php`, `FineController.php`, `Services/LoanReturns.php`, `Holds.tsx`, `Fines.tsx` |
| [`feature/discovery`](https://github.com/Szaman07/CSE311-Library-Management-System/tree/feature/discovery) | **Feature Module — Smart Discovery** | **Sadman Zaman** *(Lead)* | Built on top of `feature/catalogue`: hybrid typo/Banglish trigram search + `bge-m3` semantic search (RRF ranking), similar books, personalized recommendations, genre check & automatic `source_hash` indexing (**5 routes**) | `DiscoveryController.php`, `Console/Commands/IndexBooks.php`, `Services/{Ollama,Trigrams,Vectors,SearchIndex}.php`, `Discovery.tsx`, discovery UI in `Catalogue.tsx` & `BookDetails.tsx` |

### Branch Architecture & Merge Flow

```mermaid
flowchart LR
    SB["shared-base<br/>Sadman · Auth, Notifications, SQL 01-06, XAMPP (8 routes)"]
    MC["feature/members-cards<br/>Ayat · Members & Cards (7 routes)"]
    CAT["feature/catalogue<br/>Faiyaz · Catalogue & Copies (18 routes)"]
    LN["feature/loans<br/>Munia · Circulation & Renewals (5 routes)"]
    HF["feature/holds-fines<br/>Munia · Holds & Overdue Fines (5 routes)"]
    DIS["feature/discovery<br/>Sadman · Smart Discovery (5 routes)"]
    MAIN["main · v1.0.0 Final<br/>Complete Integrated Release (48 routes)"]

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

### Inspect Any Member's Exact Contribution

| Member | Direct GitHub Compare | Local Git Command |
| --- | --- | --- |
| **Ayat Ibne Shakhawot** | [Compare `shared-base...feature/members-cards`](https://github.com/Szaman07/CSE311-Library-Management-System/compare/shared-base...feature/members-cards) | `git diff --stat shared-base..feature/members-cards` |
| **Faiyaz Intesar** | [Compare `shared-base...feature/catalogue`](https://github.com/Szaman07/CSE311-Library-Management-System/compare/shared-base...feature/catalogue) | `git diff --stat shared-base..feature/catalogue` |
| **Munia Islam Srabon (Loans)** | [Compare `shared-base...feature/loans`](https://github.com/Szaman07/CSE311-Library-Management-System/compare/shared-base...feature/loans) | `git diff --stat shared-base..feature/loans` |
| **Munia Islam Srabon (Holds & Fines)** | [Compare `shared-base...feature/holds-fines`](https://github.com/Szaman07/CSE311-Library-Management-System/compare/shared-base...feature/holds-fines) | `git diff --stat shared-base..feature/holds-fines` |
| **Sadman Zaman (Smart Discovery)** | [Compare `feature/catalogue...feature/discovery`](https://github.com/Szaman07/CSE311-Library-Management-System/compare/feature/catalogue...feature/discovery) | `git diff --stat feature/catalogue..feature/discovery` |

---

## 2. Visual Preview & Entity-Relationship Diagram

<table>
  <tr>
    <td><img src="team-docs/screenshots/02-catalogue-shelves.png" alt="Catalogue Shelves and Recommendations" width="100%"><br/><sub><b>Catalogue &amp; Recommendations</b> — 370 titles across 10 ordered sections</sub></td>
    <td><img src="team-docs/screenshots/03-smart-search.png" alt="Typo-Tolerant Smart Discovery Search" width="100%"><br/><sub><b>Smart Discovery</b> — <code>"dostovsky"</code> ranks <i>Crime and Punishment</i> #1</sub></td>
  </tr>
  <tr>
    <td><img src="team-docs/screenshots/11-fines-reissue.png" alt="Atomic Clear Fine and Return with Card Reissue" width="100%"><br/><sub><b>One-Click Clear Fine &amp; Return</b> — Restocks copy, clears 300 Tk fine &amp; reissues card</sub></td>
    <td><img src="team-docs/screenshots/12-members-cards.png" alt="Librarian Members Desk and Card History" width="100%"><br/><sub><b>Members &amp; Cards Desk</b> — All members list, status filter, Close account &amp; card history</sub></td>
  </tr>
  <tr>
    <td><img src="team-docs/screenshots/13-circulation-picker.png" alt="Smart Circulation Book Copy and Student Picker" width="100%"><br/><sub><b>Smart Circulation Desk</b> — Search by title/author to pick an available copy &amp; autocomplete student ID</sub></td>
    <td><img src="team-docs/screenshots/14-student-notifications.png" alt="Student Profile Notifications and Unread Badge" width="100%"><br/><sub><b>Student Notifications</b> — Live unread badge &amp; profile feed for desk actions and hold changes</sub></td>
  </tr>
</table>

<details>
<summary><b>View Entity-Relationship Diagram (Chen Notation — 3 Databases, 13 Entity Sets, 15 Relationships)</b></summary>
<br/>
<a href="team-docs/LMS-ERD.svg"><img src="team-docs/LMS-ERD.png" alt="Library Management System Chen ERD" width="100%"></a>
<p>Open crisp vector <a href="team-docs/LMS-ERD.svg"><code>LMS-ERD.svg</code></a>, printable <a href="team-docs/LMS-ERD.pdf"><code>LMS-ERD.pdf</code></a>, or plain-English <a href="team-docs/LMS-ERD-Guide.pdf"><code>LMS-ERD-Guide.pdf</code></a>.</p>
</details>

---

## 3. Quick Start — Run in 5 Minutes

### Option A: Prebuilt XAMPP Release (Recommended — Only XAMPP Needed)

> Zero Composer, zero Node.js, zero manual SQL import — includes vendor dependencies, compiled React app, and all 370 book covers.

1. Download **`Library-XAMPP-viva.zip`** from the **[`v1.0.0` GitHub Release](https://github.com/Szaman07/CSE311-Library-Management-System/releases/tag/v1.0.0)**.
2. Extract it directly into `C:\xampp\htdocs\library` (so `C:\xampp\htdocs\library\index.php` sits directly inside that folder).
3. Open **XAMPP Control Panel** and click **Start** on **Apache** and **MySQL**.
4. Open **[http://localhost/library/](http://localhost/library/)** — on the first visit (~5–15 seconds), `start.php` automatically creates `backend/.env` with a fresh `APP_KEY` and imports all three databases (`database/01`–`06`).

### Option B: Build from a GitHub Source Clone

Requires **XAMPP (PHP 8.2)**, **Composer**, and **Node.js 22.12+**:

```powershell
git clone https://github.com/Szaman07/CSE311-Library-Management-System.git C:\xampp\htdocs\library
cd C:\xampp\htdocs\library\backend; composer install --no-dev
cd ..\frontend; npm ci; npm run build:ship
```

Then start Apache & MySQL in XAMPP and open **`http://localhost/library/`**. *(Git clones render color-coded drawn covers automatically; librarians can upload custom JPEG covers on any book window, or use `Library-XAMPP-viva.zip` for the full 370-cover pack.)*

### Demo Accounts *(All passwords: `password`)*

| Role | Login Input | What It Demonstrates |
| --- | --- | --- |
| **Librarian** | `librarian@northsouth.edu` | Full desk controls: Add book/cover, Arrange sections, Issue/Clear fine & return, Renewals, Members & Card requests |
| **Student (Rahim)** | `2211042` *(or `2211042642`)* | Active loans (`C0016` Harry Potter), eligible renewal, active card `LIB-0002`, personalized recommendations |
| **Student (Sadia)** | `2211045` | 40-day overdue loan (`C0014`, 300 Tk, borrowing blocked) — test 1-click **Clear fine & return** + auto card reissue |
| **Student (Imran)** | `2211048` | Pending card replacement request (`damaged`) and pending renewal request |

- **Reset sample data anytime:** Double-click `RESET-LIBRARY-DATA.cmd`, type `RESET`, and reload `http://localhost/library/`.
- **Optional AI Meaning Search:** Install [Ollama](https://ollama.com/), run `ollama pull bge-m3`, and keep Ollama running. Without Ollama, every other feature (including Smart typo/Banglish search, Similar books, and Recommendations) still works offline using the stored vectors in `lib_discovery`.

---

## 4. Database Architecture & Key Rules

| Database | Tables / Views | Responsibility |
| --- | --- | --- |
| `lib_members` | `account`, `library_card`, `card_request`, `notification`, `fine`, `personal_access_tokens` | Member accounts, 1-active-card history (`active_account_id` generated unique column), replacement workflow, student profile notifications, paid fine receipts, Sanctum tokens |
| `lib_catalog` | `section`, `genre`, `author`, `book`, `book_author` *(M:N)*, `book_copy`, `loan`, `hold` + **`loan_fine_status` VIEW** | 370 books, 10 ordered sections, 573 physical barcodes (`open_copy_id` generated unique column), lending, notification-only holds, live fine calculation |
| `lib_discovery` | `book_index`, `book_index_trigram` | 1,024-d JSON semantic vectors (MariaDB 10.4 compatible), 12,566 spelling trigrams, automatic `md5` `source_hash` catch-up |

**Enforced Library Business Rules:**
- **Row-locked checkout (`FOR UPDATE`):** Active student account, active library card, max **3** open loans, max **1** copy of a given title per student, no unpaid 31+ day blocking fine, and copy must be `available`.
- **One-click atomic Clear Fine & Return (`Services/LoanReturns::settle`):** Triggered from either **Circulation** or **Fines** — in one cross-DB InnoDB transaction, stamps `returned_at`, restocks `book_copy.status = 'available'`, promotes waiting holds to `ready`, records the `100` / `200` / `300 Tk` fine from `loan_fine_status`, and reissues the library card when clearing the student's last 31+ day block. Overdue books can never be returned with unpaid fines left behind.
- **Security & XAMPP Stability:** Root `.htaccess` blocks browser access to `backend/.env`, `database/*.sql`, and config files (`HTTP 403`). `Env::disablePutenv()` in `backend/bootstrap/app.php` prevents thread-unsafe `.env` leaks under concurrent Windows Apache requests.

---

## 5. Documentation & Viva Pack

| Document | Format | Purpose |
| --- | --- | --- |
| **Beginner Starter Guide** | [Markdown](team-docs/Beginner-Starter-Guide.md) · [PDF](team-docs/viva/Beginner-Starter-Guide.pdf) · [HTML](team-docs/viva/Beginner-Starter-Guide.html) | Step-by-step zero-experience XAMPP setup guide with diagrams, real-time MariaDB testing (phpMyAdmin + 2-second PowerShell watcher), and troubleshooting |
| **Quick API Guide (7 Pages)** | [PDF](team-docs/viva/Quick-API-Guide.pdf) · [HTML](team-docs/viva/Quick-API-Guide.html) · [API.md](API.md) | Compact reference for all 48 routes, roles, JSON payloads, Postman collection ([`Library-API.postman_collection.json`](postman/Library-API.postman_collection.json)), and error codes |
| **4-Person Team & Viva Guide** | [Markdown](team-docs/Team-Division-Workflow-and-Viva-Guide.md) | Branch ownership, Git PR workflow, plain-English file breakdown per teammate, timed 10-minute demo script, and Viva Q&A bank |
| **Viva Feature Walkthrough** | [HTML](team-docs/viva/Feature-walkthrough.html) · [PDF](team-docs/viva/Feature-walkthrough.pdf) · [PHP ZIP](team-docs/viva/PHP-source.zip) | 14 visual traces following each browser click through React, Laravel, and MariaDB with line-by-line code explorer |
| **Full Archival API Guide** | [HTML](team-docs/viva/API-Guide.html) · [PDF](team-docs/viva/API-Guide.pdf) | Complete 178-page archival reference with embedded copyable source archive |
| **ERD & Testing Docs** | [ERD SVG](team-docs/LMS-ERD.svg) · [ERD PDF](team-docs/LMS-ERD.pdf) · [ERD Guide](team-docs/LMS-ERD-Guide.pdf) · [Viva Sheet](team-docs/LMS-ERD-Viva-Sheet.pdf) · [Testing Guide](team-docs/Testing-Guide.pdf) | Complete Chen ERD documentation and verification guide |

---

## 6. Verification Summary

Tested end-to-end from a fresh extraction of `Library-XAMPP-viva.zip` on Apache + MariaDB 10.4:

| Verification Suite | Result |
| --- | --- |
| First-Visit Auto-Setup & `.htaccess` `403` Security Checks | **PASS** |
| Core API Flow Checks (cards, catalogue, holds, renewals, atomic return-and-pay fines) | **83 / 83 PASS** |
| Feature API Checks (NSU ID auth, 10 sections, all-members & close account, notifications, covers, auto-index, hold/copy sync) | **76 / 76 PASS** |
| Randomized DB Consistency Fuzzing (17 relational invariants, incl. zero unpaid returned overdue loans) | **600 / 600 steps · 0 broken** |
| Concurrent Windows Apache Load Test (16 worker threads) | **320 / 320 HTTP 200** |
| Smart Discovery 20-Query Evaluation (Ollama ON / OFF fallback) | **Recall@10 = 1.00** *(Smart)* / **0.65** *(offline)* |
| Playwright Headless Edge E2E Browser Suite (both roles, smart issue picker, student notifications, all tabs, 20/20 covers) | **45 / 45 PASS · 0 console/HTTP errors** |

---

## Local Development (Frontend Hot Reload)

```powershell
cd backend; C:\xampp\php\php.exe artisan serve   # API on http://127.0.0.1:8000
cd frontend; npm ci; npm run dev                 # Vite dev server on http://localhost:5173
cd frontend; npm run build:ship                  # Compile production bundle into backend/public/library
```
