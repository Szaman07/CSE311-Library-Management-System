# Library Management System · fallback, XAMPP edition

> **Branch `feature/discovery` (Member 1 — Smart Discovery on top of `feature/catalogue`).** Holds `shared-base` + `feature/catalogue` plus **Smart Discovery** (5 routes): `DiscoveryController.php`, `Console/Commands/IndexBooks.php`, `Services/` (`Ollama.php`, `Trigrams.php`, `Vectors.php`, `SearchIndex.php`), `Discovery.tsx`, and the discovery search controls in `Catalogue.tsx` and `BookDetails.tsx`. `main` merges every feature branch together. See [`team-docs/Team-Division-Workflow-and-Viva-Guide.md`](team-docs/Team-Division-Workflow-and-Viva-Guide.md) for the full 4-person workflow.

CSE311L (Database Systems, NSU), Section 6, Group 4. The whole system (all 45 API routes, the React pages and Smart Discovery) running inside XAMPP: Apache serves the pages and the API, XAMPP's MySQL holds the three databases.

## Run it (only XAMPP needed)

1. Put this folder in `C:\xampp\htdocs`, for example `C:\xampp\htdocs\library`.
2. In the XAMPP Control Panel, press **Start** next to **Apache** and **MySQL**.
3. Open **http://localhost/library/** (your folder's name in place of `library`). The first visit creates `backend/.env` and the three databases (`lib_members`, `lib_catalog`, `lib_discovery`) with the sample data, then opens the library. Later visits open it straight away.
4. Sign in as the librarian with `librarian@northsouth.edu`, or as the student Rahim with his student ID `2211042` (the first 7 digits; every ID ends in 642). The password is `password` for both.

Before a rehearsal, double-click `RESET-LIBRARY-DATA.cmd` and type `RESET`, then open the address again: the sample data loads afresh.

The browser can only reach `backend/public`; the `.htaccess` file in this folder refuses everything else, such as `backend/.env` with the database password. If your MySQL does not use port 3306, user `root` and no password, correct the `DB_` lines in `backend/.env` (and the four lines at the top of `RESET-LIBRARY-DATA.cmd`) and reload.

**What you can do:** browse the catalogue by section (Textbooks & Reference, General Non-fiction, Biography & Memoir, Novels, Short Stories & Novellas, Poetry, Plays, Bangla Literature, Children's & Young Adult, Manga & Graphic Novels; each book also keeps its genre), open a book to see its cover and details, place a hold online when every copy is out, see your library card and ask for a new one with a form (students); add books (with a cover picture) and copies, arrange sections, move books between sections, reissue or reject card requests, look up members and record fines (librarians).

**Rules the system keeps:** at most 3 books out and one copy of a book per student; a hold only when every copy is out and you don't have the book yourself; returning an overdue book (from either Circulation or Fines) settles its fine (100/200/300 Tk) and restocks the copy in one transaction, and clearing a 31+ day fine reissues the card; holds turn ready when a copy reaches the shelf (returned, added or put back) and wait again when the last one leaves it.

**Book covers** are pictures in `backend/public/covers/<book_id>.jpg`; librarians can upload a new one from a book's window. The release ZIP has them; this repository does not (they are copyrighted), so a git clone shows a drawn cover for every book.

**Smart Discovery** (smart and meaning search, similar books, recommendations, section check; new and changed books are indexed by themselves) works on XAMPP's MariaDB 10.4: each book's 1,024-number meaning is stored as JSON text and PHP measures the distances (`backend/app/Services/Vectors.php`). Search by meaning needs Ollama: install it and run `ollama pull bge-m3` once. Without it everything else works, including smart search (misspellings, Banglish), similar books and recommendations, which use the meanings already stored in `lib_discovery`; the catalogue says meaning search is offline, and books added meanwhile get their meaning the next time Ollama runs.

## Guide

For the current code, open [Follow a feature through the code](team-docs/viva/Feature-walkthrough.html). It traces each screen to its Laravel route, PHP method and database tables. The [print edition](team-docs/viva/Feature-walkthrough.pdf) and [PHP source pack](team-docs/viva/PHP-source.zip) use the same line numbers. On My loans a student can request a renewal. On Circulation a librarian can filter renewal requests, see active holds and approve or decline a request.

**Design and testing documents** are in `team-docs/`: the ERD in Chen notation (12 entity sets, 14 relationship sets), its plain-words guide, the viva sheet and the testing guide.

The earlier API implementation guide is preserved in this source checkout. The viva release includes a refreshed `API-Guide.html` with copyable listings that match its code. The release also supplies Laravel's installed dependencies and the built React pages.

## Change the pages

You need Node.js 22.12 or newer. In two terminals:

```bash
cd backend && C:/xampp/php/php.exe artisan serve      # the API on http://127.0.0.1:8000
cd frontend && npm ci && npm run dev                  # the pages on http://localhost:5173
```

When the pages are right, run `npm run build:ship` in `frontend`. It writes the built pages to `backend/public/library`, which Apache serves.

## A git clone

The branch holds the source only. Before step 1, run `composer install` in `backend`, and `npm ci` then `npm run build:ship` in `frontend`. The release ZIP already contains both.
