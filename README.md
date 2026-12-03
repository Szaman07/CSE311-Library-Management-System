# 311 Library Management System

CSE311L (Database Systems, NSU), Section 6, Group 4. A university library management system.

## Run the demo from the ZIP (no setup)

You need only XAMPP (PHP 8.2 and MariaDB). The ZIP already contains the PHP dependencies and the compiled pages.

1. In the XAMPP Control Panel, press **Start** next to **MySQL**.
2. Double-click `START-LIBRARY.cmd`. The first time, it creates the two databases and loads the sample data by itself.
3. Open **http://127.0.0.1:8000/library/index.html**. Sign in as `librarian@northsouth.edu` or `rahim@northsouth.edu`, password `password`.
4. Before each rehearsal, double-click `RESET-LIBRARY-DATA.cmd` and type `RESET` to get the original sample data back.

## Or run it in XAMPP's Apache from htdocs (no launcher)

The same folder also works as an ordinary XAMPP website, without `START-LIBRARY.cmd`:

1. Put the extracted folder (or your clone) in `C:\xampp\htdocs`, for example `C:\xampp\htdocs\library`.
2. In the XAMPP Control Panel, press **Start** next to **Apache** and **MySQL**.
3. Open **http://localhost/library/** (your folder's name in place of `library`). The first visit creates `backend/.env` and the two databases with the sample data, then opens the library. Later visits open it straight away.

The browser can only reach `backend/public`; the `.htaccess` file in the project folder refuses everything else, such as `backend/.env` with the database password. If your MySQL does not use port 3306, user `root` and no password, correct the `DB_` lines in `backend/.env` and reload the page. A source checkout needs `composer install` and the built pages first (steps 4 and 5 below, then `npm run build:ship` in `frontend`).

The rest of this file is for developing from source.

## Folders

The local [project versions index](docs/README.md) links the original Drive guides, the two runnable releases and the frontend coverage table. The release folders and original course materials are kept in the local workspace.

For the deadline demo, extract the fallback ZIP, open `Fallback-Implementation-Guide.html` and follow chapter 2. It includes PHP dependencies and the compiled React app. Chapter 12 has whole files you can copy into that extraction. For a source checkout see the [launch instructions, four-person split and browser rehearsal](DEADLINE_PLAN.md). For the larger implementation, extract the full ZIP separately and open its own `API-Guide.html`.

| Folder | What it is |
|---|---|
| `database/` | The SQL schema and sample data (two databases: `lib_members`, `lib_catalog`) |
| `backend/` | Laravel API, serves JSON on http://localhost:8000/api/... |
| `frontend/` | React + TypeScript + Tailwind, the pages on http://localhost:5173 |
| `postman/` (source checkout) | Collection for the project contract. The full ZIP includes a copy targeting its port. The fallback guide uses the browser. |
| `API.md` | The project API contract. The fallback ships 13 routes and the full ZIP ships 35. |

## What you need to develop from source

- XAMPP (PHP 8.2 and MariaDB)
- Composer
- Node.js 22.12 or newer for rebuilding the frontend
- Git for Windows (it includes **Git Bash**)

**Run every command below in Git Bash.** In VS Code: Terminal → New Terminal, then pick "Git Bash" from the dropdown next to the `+`. Or right-click the project folder in File Explorer and choose "Open Git Bash here" (on Windows 11, under "Show more options").

## First time setup

1. **Get the code** into XAMPP's `htdocs` folder (the instructor asked for the project to be there):

   ```bash
   cd /c/xampp/htdocs
   git clone https://github.com/Szaman07/CSE311-Library-Management-System.git
   cd CSE311-Library-Management-System
   ```

2. **Start MariaDB:** open the XAMPP Control Panel and press Start next to MySQL.

3. **Create the databases.** After steps 4 and 5, `START-LIBRARY.cmd` loads the four SQL files on its first launch, when `lib_members` and `lib_catalog` are missing. To load them now instead, on an empty demo database server:

   ```bash
   for file in database/{01_lib_members,02_lib_catalog,03_fine_and_view,04_seed}.sql; do
     /c/xampp/mysql/bin/mysql --protocol=TCP -h 127.0.0.1 -P 3306 -u root --default-character-set=utf8mb4 < "$file" || break
   done
   ```

4. **Install the backend:**

   ```bash
   cd backend
   composer install
   cp .env.example .env
   php artisan key:generate
   cd ..
   ```

   If Git Bash says `composer: command not found`, type `composer.bat install` instead.

5. **Install the frontend:**

   ```bash
   cd frontend
   npm ci
   cd ..
   ```

## Every time you work

Start MySQL in XAMPP, then open **two** Git Bash windows in the project folder.

Window 1, the backend:

```bash
cd backend
php artisan serve
```

Window 2, the frontend:

```bash
cd frontend
npm run dev
```

Open http://localhost:5173 to see the catalogue. Stop either server with Ctrl+C.

## Resetting the data

Testing changes the data. Double-click `RESET-LIBRARY-DATA.cmd` and type `RESET`: it drops both project schemas, seeds them again and starts the app. From Git Bash on a disposable fallback database, this command does the same without starting the app:

```bash
bash database/reset.sh
```

Every sample account uses the password `password`, e.g. `librarian@northsouth.edu` (librarian) and `rahim@northsouth.edu` (student).

## Trying the API

For the fallback release, follow the browser exercises in its implementation guide. For the full release, open its API guide and import the included `postman/Library-API.postman_collection.json` or use the guide’s Git Bash examples.
