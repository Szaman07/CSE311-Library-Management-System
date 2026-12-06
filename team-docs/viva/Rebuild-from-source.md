# Rebuild the XAMPP edition from GitHub

This is the path from a fresh checkout to the sign-in screen. Composer installs Laravel’s PHP packages, npm builds React, and the first visit imports the sample data into MariaDB. After that first build you only start Apache and MySQL when you want to run the library.

To copy a particular file or assemble this edition without Git, open the API guide in a desktop browser and choose **Download all source files**. The printable guide carries the same source ZIP as an attachment. [Interactive API guide](API-Guide.html) · [Printable API guide](API-Guide.pdf)

## 1. Get the branch you want to demonstrate

Use Windows with XAMPP for PHP 8.2, Git, Composer 2, and Node.js 22.12 or later in the 22.x line, or Node.js 24.x. The first install downloads packages unless they are already cached. The commands below use PowerShell and the standard XAMPP folder.

On GitHub, open the branch that shows this guide. Read its name in the branch selector above the file list. Paste that name when the command prompts you. Use a new local folder. If you already have that checkout, open PowerShell at its root and continue with step 2.

```powershell
Set-Location C:\xampp\htdocs
$libraryBranch = Read-Host "GitHub branch to build"
git clone --branch "$libraryBranch" --single-branch https://github.com/Szaman07/CSE311-Library-Management-System.git library-viva
Set-Location .\library-viva
git branch --show-current
Get-Item .\index.php, .\backend\composer.lock, .\frontend\package-lock.json, .\database\06_discovery_index.sql
```

The last command should print all four paths. If you used GitHub’s **Code → Download ZIP**, extract the inner project folder so that `C:\xampp\htdocs\library-viva\index.php` exists, then open PowerShell in that folder.

## 2. Install and build

Start at the project root. Run each block in the same PowerShell window and wait for it to finish.

```powershell
$env:Path = "C:\xampp\php;" + $env:Path
php -v
composer --version
node -v
npm.cmd -v
```

```powershell
Set-Location .\backend
composer install --no-dev --prefer-dist --optimize-autoloader
Test-Path .\vendor\autoload.php
Set-Location ..
```

Composer uses `backend/composer.lock`. The path check should print `True`.

```powershell
Set-Location .\frontend
npm.cmd ci --no-audit --no-fund
npm.cmd run build:ship
Test-Path ..\backend\public\library\index.html
Set-Location ..
```

npm uses `frontend/package-lock.json`. The build writes the compiled pages into Laravel’s public directory. The second path check should also print `True`. Repeat `npm.cmd run build:ship` from `frontend` after editing React.

## 3. Open the library

1. Start **Apache** and **MySQL** in the XAMPP Control Panel.
2. On a standard installation, open [the project folder on localhost](http://localhost/library-viva/). If you chose a different folder name or Apache port, use it in the URL.
3. The root `index.php` redirects to `backend/public/start.php`. It creates `backend/.env` with an application key. On an empty MariaDB instance it imports SQL files 01–06, then opens the built React page. Apache serves both the frontend and the Laravel API.

The default database connection uses `127.0.0.1:3306`, user `root`, and an empty password. For different settings, change the `DB_` connection values in `backend/.env.example` before the first visit, or in the generated `backend/.env` after it. Every checkout on the same MariaDB instance uses the same three database names. A complete existing installation reuses its records. An incomplete installation displays a setup message. To keep an existing demo and start with fresh records alongside it, point the new checkout at a separate empty MariaDB instance.

## 4. Prove all three layers are connected

1. On fresh sample data, sign in as student `2211042` with password `password`. Open **My loans**, then the Harry Potter title. The details show physical copy `C0016`. In the browser’s **Network** panel, open the book detail request and find that barcode in the response.
2. In a private browser window, sign in as `librarian@northsouth.edu` with password `password`. Open **Members**, search for `2211042`, and find the same copy on the student’s open loans.
3. In phpMyAdmin on the same MariaDB instance, run this read-only query. On a fresh installation both counts are **370**.

```sql
SELECT (SELECT COUNT(*) FROM lib_catalog.book) AS books,
       (SELECT COUNT(*) FROM lib_discovery.book_index) AS indexed_books;
```

For API practice, import the Postman collection and set its collection variable `baseUrl` to `http://localhost/library-viva/backend/public`. For the source trace, open the HTML walkthrough from File Explorer after cloning. [Postman collection](../../postman/Library-API.postman_collection.json) · [Interactive walkthrough](Feature-walkthrough.html) · [Project README](../../README.md)

## Covers, search and external services

The GitHub checkout draws a fallback cover for sample titles. Librarians can upload a cover in a book’s detail window. The separately distributed XAMPP release includes the sample cover JPEGs.

Catalogue, circulation, smart spelling search and comparisons between already indexed books work locally after setup. To use search by meaning or create fresh book embeddings, start Ollama locally and install the model with `ollama pull bge-m3`. ISBN autofill calls Open Library over the internet. You can always enter the book details manually.
