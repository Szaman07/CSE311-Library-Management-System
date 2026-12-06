# Beginner Starter Guide: Run From a Fresh ZIP (Zero Experience Needed)

**CSE311L — Database Systems (North South University), Section 6, Group 4**  
**Goal:** Go from downloading `Library-XAMPP-viva.zip` to running the Library Management System in under 5 minutes using only XAMPP (no Composer, Node.js, or manual SQL import required).

> Looking for the printable / offline visual edition with SVG diagrams? Open [`viva/Beginner-Starter-Guide.html`](viva/Beginner-Starter-Guide.html) in Chrome or Edge, or print [`viva/Beginner-Starter-Guide.pdf`](viva/Beginner-Starter-Guide.pdf).

---

## What You Need (and What You Do NOT Need)

| Tool | Needed to Run the ZIP? | Why |
| --- | --- | --- |
| **XAMPP (Windows, PHP 8.2)** | **YES — required** | Gives you **Apache** (web server) and **MySQL / MariaDB** (database) in one Control Panel. |
| **Chrome or Edge browser** | **YES — required** | To open and use the Library app. |
| **Ollama (`bge-m3`)** | *Optional* | Only needed if you want AI "Search by Meaning" (e.g. `"boy adrift with a tiger"`). **Every other feature works without it.** |
| **Git, Composer, Node.js, VS Code** | **NO — not needed!** | The release ZIP already includes Laravel's `vendor/` packages, the prebuilt React app, all 370 book covers, and all 6 SQL files. |

---

## The 5-Minute Roadmap

```mermaid
flowchart LR
    S1["1. Install XAMPP<br/>(once only)"]
    S2["2. Extract ZIP into<br/>C:/xampp/htdocs/library"]
    S3["3. Start Apache<br/>& MySQL in XAMPP"]
    S4["4. Open in browser:<br/>http://localhost/library/"]
    S5["5. Sign in & test<br/>(Student + Librarian)"]

    S1 --> S2 --> S3 --> S4 --> S5
```

---

## Step 1 — Install XAMPP (Skip if You Already Have It)

1. Download **XAMPP for Windows (PHP 8.2)** from https://www.apachefriends.org/.
2. Run the installer with default settings so it installs to **`C:\xampp`**.
3. Open **XAMPP Control Panel** from the Start menu.

---

## Step 2 — Extract the Fresh ZIP Into `htdocs` (Watch Out for the #1 Mistake!)

1. Download **`Library-XAMPP-viva.zip`** from the **[GitHub `v1.0.0` Release](https://github.com/Szaman07/CSE311-Library-Management-System/releases/tag/v1.0.0)** (or copy it from your team lead).
2. Create a new folder: **`C:\xampp\htdocs\library`**
3. Extract the ZIP contents **directly inside** `C:\xampp\htdocs\library`.

### Check Your Folder Structure (CRITICAL!)

The #1 beginner mistake is **double-nesting** the folder when unzipping (`htdocs\library\Library-XAMPP-viva\index.php`). Check File Explorer right now:

```mermaid
flowchart TB
    subgraph RIGHT["CORRECT — Works Immediately"]
        direction TB
        R1["C:\xampp\htdocs\library\"]
        R2["index.php  (right here!)"]
        R3[".htaccess"]
        R4["RESET-LIBRARY-DATA.cmd"]
        R5["backend\  |  database\  |  frontend\  |  team-docs\"]
        R1 --> R2
        R1 --> R3
        R1 --> R4
        R1 --> R5
    end

    subgraph WRONG["WRONG — Gives 404 or Folder Listing"]
        direction TB
        W1["C:\xampp\htdocs\library\"]
        W2["Library-XAMPP-viva\  (extra folder!)"]
        W3["index.php  (buried one level too deep)"]
        W1 --> W2 --> W3
    end
```

**Rule of thumb:** When you open `C:\xampp\htdocs\library`, you must immediately see **`index.php`** and **`RESET-LIBRARY-DATA.cmd`**. If you see another folder inside instead, move everything up one level.

---

## Step 3 — Start Apache and MySQL

1. Open **XAMPP Control Panel**.
2. Click **Start** next to **Apache** → wait until the label turns **green**.
3. Click **Start** next to **MySQL** → wait until the label turns **green**.

*(You do NOT need FileZilla, Mercury, or Tomcat.)*

---

## Step 4 — Open the Library (Auto-Setup Happens Automatically!)

1. Open Chrome or Edge and go to:
   **`http://localhost/library/`**
   *(If you named your folder something else, like `htdocs\my-lms`, open `http://localhost/my-lms/`.)*
2. **Wait ~5–15 seconds on the very first visit.** Do NOT refresh while it loads!

### What Happens Automatically on That First Visit?

```mermaid
flowchart LR
    B["Browser opens<br/>http://localhost/library/"]
    I["Apache runs<br/>index.php"]
    ST["backend/public/start.php<br/>creates backend/.env + APP_KEY"]
    DB["Checks MariaDB:<br/>empty -> imports SQL 01-06<br/>(3 DBs, 370 books, covers, vectors)"]
    APP["Redirects to React App<br/>Sign-in screen ready!"]

    B --> I --> ST --> DB --> APP
```

- On your **first visit**, `start.php` automatically creates `backend/.env`, generates a fresh secret `APP_KEY`, creates all 3 databases (`lib_members`, `lib_catalog`, `lib_discovery`), loads all 370 books + sample loans/holds/fines + search index, and opens the Sign-in screen.
- On every **later visit**, it skips setup and opens immediately!

---

## Step 5 — Sign In & Take the 2-Minute Test Tour

Open **two browser windows** so you can test both roles side-by-side without signing out:
- **Normal window** → Student
- **Incognito / Private window** (`Ctrl + Shift + N`) → Librarian

### Built-In Test Accounts (Password is `password` for ALL accounts)

| Role | Name | Sign-In ID / Email | Password | Good For Testing |
| --- | --- | --- | --- | --- |
| **Librarian** | Nusrat Jahan | `librarian@northsouth.edu` | `password` | Add books/covers, issue/return, approve renewals, record fines, reissue cards |
| **Student** | Rahim Ahmed | `2211042` *(or `2211042642`)* | `password` | Catalogue, Smart search, My loans (`C0016`), request renewal, card request |
| **Student** | Sadia Islam | `2211045` *(or `2211045642`)* | `password` | Blocked by 31+ day overdue fine (`300 Tk` on *The Hobbit*, copy `C0014`) |
| **Student** | Imran Hossain | `2211048` *(or `2211048642`)* | `password` | Has a seeded pending `damaged` card request & renewal request |

### 5 Quick Clicks to Confirm Everything Works

1. **Browse & Covers (Student window):** Sign in as `2211042` / `password`. Confirm **370 titles in 10 sections** (`Textbooks & Reference` at top, `Manga & Graphic Novels` at bottom) with book cover photos and an unread badge next to **My account**.
2. **Smart Typo Search (Student window):** Type **`dostovsky`** in the search box; *Crime and Punishment* ranks first despite the spelling error.
3. **Click a Book & Check Loans (Student window):** Click **My loans**, click *Harry Potter and the Philosopher's Stone* to confirm your copy **`C0016`**, and click **Request renewal** on *Nineteen Eighty-Four* (`C0003`).
4. **Librarian Desk Action (Incognito window):** Sign in as `librarian@northsouth.edu` / `password`. Open **Circulation**: try typing an author or book title in **Issue a book** to pick an available copy and typing a student name to auto-fill their ID. Then switch the filter to **Renewal requests** and click **Approve renewal** on Rahim's loan (the due date extends by 14 days).
5. **Live Auto-Refresh & Notifications:** Switch back to the Student window. Without pressing F5, the screen updates to `Renewal approved`, and opening **My account** shows the new notification in the **Notifications** list.

---

## How the Pieces Fit Together (In Plain English)

```mermaid
flowchart TB
    U["You in Chrome / Edge<br/>(React UI pages)"]
    A["XAMPP Apache<br/>Serves React + runs Laravel PHP API<br/>(.htaccess blocks direct access to .env)"]
    M["XAMPP MySQL / MariaDB<br/>3 Databases:<br/>lib_members · lib_catalog · lib_discovery"]
    O["Ollama (Optional, port 11434)<br/>bge-m3 model for Search by Meaning"]

    U <-->|"JSON + Bearer Token"| A
    A <-->|"SQL Queries & Transactions"| M
    A -.->|"Only for Meaning search<br/>& indexing new books"| O
```

---

## Watch the Database Update in Real Time (As You Click!)

Want to **see MariaDB changing live** while you click buttons in the Library app? You have two easy options — pick whichever you prefer:

### Option A — Visual Way (No Terminal): phpMyAdmin Side-by-Side

1. Put the **Library app** (`http://localhost/library/`) on the **left half** of your screen.
2. Open **phpMyAdmin** (`http://localhost/phpmyadmin/`) on the **right half** of your screen.
3. Click any button in the Library app, then click the table in phpMyAdmin (or press **Refresh** inside Browse/SQL) to watch the exact row appear or update!

#### Action → Exact Database Table Cheat Map

| What You Click in the Browser | Exact Table to Watch in phpMyAdmin | What Changes Instantly |
| --- | --- | --- |
| **Sign in / Sign out** | `lib_members` → `personal_access_tokens` | A new token row appears on Sign in and disappears on Sign out. |
| **Register as a student** | `lib_members` → `account` | New row with `status = 'pending'` and 7-digit ID expanded to `...642`. |
| **Approve / Suspend a member** | `lib_members` → `account` (+ `personal_access_tokens`) | `status` changes; suspending deletes that student's tokens immediately. |
| **Ask for a new card / Reissue** | `lib_members` → `card_request` & `library_card` | Request goes `pending` → `reissued`; old card becomes `replaced`, new card `active`. |
| **Add a book & copy** | `lib_catalog` → `book`, `book_author`, `book_copy` | New title, M:N author links, and barcode row appear; `lib_discovery.book_index` auto-updates on next search. |
| **Issue / Renew / Return a book** | `lib_catalog` → `loan` & `book_copy` + `lib_members` → `notification` | `loan` inserts or updates `renewal_status` / `due_date` / `returned_at`; `book_copy.status` flips `available` ↔ `on_loan`; a notification row is added for the student. |
| **Place / Cancel a hold** | `lib_catalog` → `hold` + `lib_members` → `notification` | Row inserts as `waiting`, turns `ready` on book return, `fulfilled` on checkout, or `cancelled`; waiting/ready transitions notify the student. |
| **Clear fine & return (100/200/300 Tk)** | `lib_catalog` → `loan`, `book_copy`, `hold` + `lib_members` → `fine`, `library_card`, `notification` | One click restocks the copy (`available`), marks holds `ready`, records payment in `fine`, flips `loan_fine_status` (`is_paid = 1`), notifies the student, and reissues the card on 31+ day fines. |

### Option B — Live Auto-Refreshing Terminal Dashboard (Updates Every 2 Seconds!)

Open **PowerShell** next to your browser and paste this command. It refreshes a live scoreboard across all 3 databases every **2 seconds** automatically while you play around in the app (press **`Ctrl + C`** to stop):

```powershell
while ($true) {
  Clear-Host
  Write-Host "LIVE MARIADB WATCHER ($(Get-Date -Format 'HH:mm:ss')) — Ctrl+C to stop" -ForegroundColor Green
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
    WHERE l.returned_at IS NULL
    ORDER BY l.loan_id DESC LIMIT 6;"
  Start-Sleep -Seconds 2
}
```

*(Tip: If you are using a separate throwaway MySQL port such as `3399`, simply change `-P 3306` to `-P 3399`.)*

---

## Optional: Turn On AI "Search by Meaning" (Ollama)

Everything works **without** Ollama (including typo-tolerant Smart search, Similar books, and Recommendations). If you also want **Search by Meaning** (like searching `"boy adrift with a tiger"` to find *Life of Pi*):

1. Install **Ollama** from https://ollama.com/.
2. Open PowerShell once and download the embedding model (~1.2 GB):
   ```powershell
   ollama pull bge-m3
   ```
3. Make sure the Ollama icon is running in your Windows taskbar, then refresh the Library catalogue — the **Search by → Meaning** option unlocks automatically!

---

## Resetting Sample Data Before Practice or Demo

After testing or messing around, you can wipe your test edits and reload fresh sample data in 10 seconds:

1. Open `C:\xampp\htdocs\library` in File Explorer.
2. Double-click **`RESET-LIBRARY-DATA.cmd`**.
3. Type **`RESET`** (all caps) and press Enter — this safely drops the 3 databases.
4. Reload **`http://localhost/library/`** in your browser — `start.php` re-imports clean sample data automatically!

---

## Beginner Troubleshooting Cheat Sheet

| Problem You See | Why It Happens | Quick Fix |
| --- | --- | --- |
| **Browser shows a file list or `404 Not Found`** | The ZIP was extracted inside an extra subfolder (`htdocs\library\Library-XAMPP-viva\index.php`). | Move all files up one folder so `C:\xampp\htdocs\library\index.php` exists directly. |
| **Apache won't turn green in XAMPP** | Another app (Skype, IIS, VMware, or another server) is using port `80` or `443`. | In XAMPP Control Panel → Apache **Config** → `httpd.conf` → change `Listen 80` to `Listen 8080`, restart Apache, and open `http://localhost:8080/library/`. |
| **MySQL error / "Could not connect to database"** | MySQL isn't started, or your XAMPP MySQL uses a non-default port/password. | Start MySQL in XAMPP. If your port isn't `3306` or `root` has a password, edit `DB_PORT` / `DB_PASSWORD` in `backend\.env` (and top 4 lines of `RESET-LIBRARY-DATA.cmd`) and reload. |
| **Page says "incomplete installation — run RESET-LIBRARY-DATA.cmd"** | An older or half-imported database already existed in MySQL. | Double-click `RESET-LIBRARY-DATA.cmd`, type `RESET`, then reload `http://localhost/library/`. |
| **"Search by meaning is offline"** | Ollama isn't installed or isn't running. | Totally normal! Every other feature works. Start Ollama and run `ollama pull bge-m3` if you want Meaning search. |
| **Books show colored drawn covers instead of photos** | You cloned from GitHub instead of using the release ZIP (copyrighted cover JPEGs are shipped only in `Library-XAMPP-viva.zip`). | Extract `Library-XAMPP-viva.zip` instead, or upload custom covers as a librarian inside any book window. |
| **Can't open `backend/.env` in browser (`403 Forbidden`)** | `.htaccess` is doing its job! | That's **good** — it protects your database password from outside browsers. Edit it locally in Notepad/VS Code if needed. |

---

## Where to Go Next

- **Preparing your 4-person presentation & viva?** Read [`Team-Division-Workflow-and-Viva-Guide.md`](Team-Division-Workflow-and-Viva-Guide.md).
- **Want to trace every button through React → Laravel → SQL?** Open [`viva/Feature-walkthrough.html`](viva/Feature-walkthrough.html) ([PDF](viva/Feature-walkthrough.pdf)).
- **Need every API endpoint, Postman guide, or source code?** Open [`viva/API-Guide.html`](viva/API-Guide.html) ([PDF](viva/API-Guide.pdf)).
- **Want to rebuild from a GitHub clone instead of the ZIP?** Read [`viva/Rebuild-from-source.md`](viva/Rebuild-from-source.md).
