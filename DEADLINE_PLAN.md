# Library Management System · submission fallback

**Sadman owns the release.** Use the bundled interface for the lab demonstration. It supports registration and approval, account updates, catalogue search, checkout, return, student loan history, and fine payment with card reissue. Everyone can rehearse with a browser. Keep a copy of the tested ZIP before integrating any more work.

Open **Fallback-Implementation-Guide.html** in the extracted fallback ZIP for the system design, browser rehearsal and complete copyable application files. Its PDF is the print edition. The full ZIP has its own **API-Guide.html** with the full-edition files. Extract the editions into separate folders. Use `START-LIBRARY.cmd` for the fallback on port 8000 or `START-FULL-GUIDE.cmd` for the larger backend on port 8011. The full launcher creates and reuses its own MariaDB instance on port 3311. Both editions include the working fallback React screens.

## Start the local demo

1. Extract **Library-fallback.zip** into a fresh folder on the demo machine. Use XAMPP with PHP 8.2 or newer and MariaDB. Start **MySQL** in the XAMPP control panel. Use a dedicated lab installation or a separate demo database server if the machine also holds real library data.
2. Double-click `START-LIBRARY.cmd` and open **http://127.0.0.1:8000/library/index.html**. On first launch it creates a local configuration, creates `lib_members` and `lib_catalog` and loads the four SQL files in `database/` in order. Nothing is imported by hand. On later launches it finds the databases and starts straight away. Keep its window open. The ZIP includes the compiled frontend and PHP dependencies.
3. **Before each rehearsal**, double-click `RESET-LIBRARY-DATA.cmd`, type `RESET` and press Enter. It deletes both databases, loads the sample data again and starts the app. The two databases point at each other, so phpMyAdmin cannot drop them one at a time; the reset handles that. If the launcher reports an older or incomplete copy of the databases, run the same reset.
4. **For a custom database port or login**, change the four `DB_` lines at the top of `START-LIBRARY.cmd` and put the same values in `backend/.env` (created on first launch), then run the launcher again.

   From a source checkout instead of the ZIP, first install the locked backend dependencies with `composer install` in `backend/`. Run `npm ci` and `npm run build:ship` in `frontend/` to generate the files served at the same address. Rebuild after changing the frontend.

## Four people, one job each

Use the speaking assignments in the **CSE311L Section 6, Group 4** ERD. The repository’s older course README says Group 5. Use the lab diagram’s label for this walkthrough and have Sadman confirm the required cover-page label before printing.

| Owner | Do this in the browser | Hand Sadman |
| --- | --- | --- |
| **Ayat — accounts, cards and fines** | Sign in as Rahim and open **My account**. Locate card `LIB-0002`. Register a fictional student, then approve that person as librarian under **My account → Pending registrations**. Sign in as the new student. Then, as librarian, open **Fines** and record Sadia’s 300 Tk payment. In Sadia’s window refresh **My account**. | A screenshot of the approval result and of the payment receipt. One sentence each on the account status change and on the card swap: `LIB-0005` becomes replaced and `LIB-0005-2` is issued in the same transaction as the payment. |
| **Faiyaz — authors and genres** | In **Catalogue**, search `Korth`. Open the result list and identify the three authors of *Database System Concepts*. Clear the search and select **Bangla Literature**. | One screenshot and the join path `book → book_author → author`. Explain why a book can have several authors. |
| **Munia — copies and loans** | As librarian, issue `C0026` to student `2211000042`. Show the due date. As Rahim in a second browser profile, open **My loans**. Return **that copy** in the librarian window and refresh Rahim’s page. | The issue and return receipts. Explain why the loan keeps its history while the physical copy becomes available again. |
| **Sadman — integration and discovery** | Own the package, run the three demonstrations once, then rehearse the ERD explanation below. Take over any missed task by following the same row on the demo machine. | One working ZIP, one tested machine, and the final list of implemented functions. |

Seeded accounts for this **local demo** are `rahim@northsouth.edu` and `librarian@northsouth.edu`, both with password `password`. Use a separate browser profile or a private window for the second role. Ordinary tabs share the saved login.

## What the ERD demonstrates

| ERD area | What runs in the fallback | Where to show it |
| --- | --- | --- |
| `lib_members` | Accounts own cards. A librarian can approve a pending student. Recorded fine payments belong to loans and identify the receiving librarian. Paying a 31+ day fine replaces the student’s card in the same transaction. | **Fines** records a payment and names the new card. **My account** shows the active card, open-loan count and borrowing block. Old cards stay in `library_card` as `replaced`. |
| `lib_catalog` | Books have physical copies, share authors through `book_author`, and belong to a genre. A loan links a student to one copy. A hold links a student to a title. | **Catalogue** shows authors, genres and live copy counts. **Circulation** updates the loan and copy together. Returning a title marks its waiting holds ready. |
| `lib_discovery` | The ERD specifies a per-book search index with meaning vectors and trigrams. The release has two installed databases. | Describe **indexes** on the diagram as planned. The shipped search filters catalogue text, including stored Banglish titles. |

The borrowing rules in the fallback are a 14-day loan, up to three open loans, and a borrowing block for an unpaid loan 31 or more days overdue. A hold is a notification. A returned copy is available to the next eligible borrower.

## Release decision and remaining implementation

**Ship the saved fallback if the rehearsal passes.** A failed feature on another branch can wait. If sign-in fails, check that MySQL is running and read the launcher window: it loads the SQL files itself and names any problem. If a page returns 404, open the exact URL above and check that `backend/public/library/index.html` exists. A catalogue with zero matching rows has a **Clear filters** button.

If time opens up, integrate one feature at a time. The local API guide has the controller, route and SQL examples in §§8.2–8.5. Use the current token-authenticated routes as the starting point. Sadman can implement from the guide while the assigned teammate checks the real page and matching database row. Add a feature to the demo only after its browser check passes.

| Order | Owner and smallest next implementation | Browser acceptance check |
| --- | --- | --- |
| Done | **Ayat + Sadman** — fine payment page and endpoint with card reissue, in both editions (2 Dec). | On fresh data, record Sadia’s blocking fine: receipt names `LIB-0005-2`, her block clears, a second payment is refused. |
| 2 | **Munia** — add a student hold on an unavailable title. Follow with a renewal request and librarian verdict (§§8.4–8.5). | A returned copy produces a ready notice. An approved renewal extends the due date once. |
| 3 | **Faiyaz** — add the librarian’s book and physical-copy entry forms (§8.3). **Ayat** can add card issue/reissue (§8.2). | Add a title, link authors and a genre, add a barcode, then find the title. For a reissued card, verify the old one is replaced. |
| 4 | **Sadman** — implement §8.6 after the catalogue is stable. Put the three databases on the same MariaDB 11.8 server, build the discovery index with Ollama and test one query before wiring its UI. | Search for “boy adrift with a tiger” and check the rank of *Life of Pi*. Then verify similar books and on-shelf recommendations. |

Card issuance and lost-card reports, new hold requests, renewals, catalogue editing and Smart Discovery are outside this fallback’s browser flow. Those features are part of the wider project plan. Keep their status explicit at submission.
