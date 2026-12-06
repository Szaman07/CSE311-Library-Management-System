# API contract

Every URL the frontend calls, who may call it, what it sends and what it returns.
Backend and frontend are built against this list, so a change here is agreed first and then made on both sides.

## Conventions

- URLs name things, in the plural: `/api/books`, `/api/loans`.
- The ID of one thing goes in the path: `/api/loans/12`.
- Filters go in the query string: `/api/loans?status=overdue`.
- **Who is asking comes from the sign-in, never from the URL.** The same `GET /api/loans` returns every loan to a librarian and only their own loans to a student.
- History is changed, never deleted: returning a book or cancelling a hold is a `PATCH`, not a `DELETE`.
- Requests and responses are JSON. Yes/no values come back as `1` and `0`, because that is how MariaDB returns them.
- Every request sends the header `Accept: application/json`, so errors also come back as JSON.

### Who may call it

| Mark | Meaning |
|---|---|
| anyone | No sign-in needed |
| student | A signed-in student |
| librarian | A signed-in librarian |
| both | Any signed-in user |

### Errors

Every error has the same shape:

```json
{ "message": "Borrowing is blocked: loan 4 is 40 days overdue and unpaid." }
```

| Status | When |
|---|---|
| 401 | Not signed in |
| 403 | Signed in, but the wrong role |
| 404 | The thing does not exist |
| 409 | Refused by a library rule (limit reached, borrowing blocked, copy already out) |
| 422 | Missing or invalid input; the response also lists the bad fields |

A 422 looks like this:

```json
{ "message": "The loan id field is required.",
  "errors": { "loan_id": ["The loan id field is required."] } }
```

While developing (`APP_DEBUG=true` in `.env`), errors also carry `exception`, `file` and `trace` fields. Only `message` is part of the contract.

## 1. Sign-in

Sign-in uses a **token** (Laravel Sanctum). Login answers a token; every later request sends it in the header `Authorization: Bearer <token>`. Logout deletes it. The frontend keeps the token in `localStorage` (see `frontend/src/api.ts`); Postman keeps it in the `{{token}}` variable.

| Endpoint | Who | Does |
|---|---|---|
| `POST /api/auth/register` | anyone | Creates a student account with status `pending` |
| `POST /api/auth/login` | anyone | Signs in; refused unless the account is `active` |
| `POST /api/auth/logout` | both | Signs out |
| `GET /api/me` | both | Own account, active card, unread notification count, and whether borrowing is blocked |
| `PATCH /api/me` | both | Change phone or password |
| `GET /api/notifications` | both | Signed-in user's notifications, newest first (`?unread=1` for unread only) |
| `PATCH /api/notifications/{id}/read` | both | Mark one of your own notifications as read (`404` if not yours) |
| `PATCH /api/notifications/read-all` | both | Mark all of your unread notifications as read |

`POST /api/auth/register`
```json
{ "name": "Rahim Ahmed", "email": "rahim@northsouth.edu", "password": "…",
  "student_no": "2211042", "phone": "01710000002" }
```
`student_no` is the NSU student ID: 2, then 1–6, then 1–3, four digits, and 642. The first 7 digits are enough (`642` is added), so it is stored as `2211042642`. Returns `201` with the new account (`"status": "pending"`), or `422` if the ID has another shape or is already registered.

`POST /api/auth/login`
```json
{ "login": "2211042", "password": "…" }
```
`login` is a student ID (the first 7 digits, or all 10) or a librarian's email, e.g. `librarian@northsouth.edu`. Returns `200` with `{ "token": "1|abc…", "account": { … } }`, or `401` for a wrong password, or `403` if the account is pending or suspended. Changing the password with `PATCH /api/me` signs out every other device (their tokens are deleted).

`GET /api/me`
```json
{ "account_id": 2, "name": "Rahim Ahmed", "role": "student", "status": "active",
  "card": { "card_no": "LIB-0002", "expires_on": "2027-04-11" },
  "open_loans": 2, "unread_notifications": 1, "borrowing_blocked": 0 }
```

## 2. Members and cards

| Endpoint | Who | Does |
|---|---|---|
| `GET /api/accounts?status=pending` | librarian | List members; filter by `status` or `role` |
| `GET /api/accounts/7` | librarian | One member, with cards, open loans and unpaid fines |
| `PATCH /api/accounts/7` | librarian | `{ "status": "active" }`: approve, suspend or deactivate |
| `POST /api/accounts/7/cards` | librarian | Issues a new card; an existing active card becomes `replaced` |
| `POST /api/card-requests` | student | The new-card form: `{ "reason": "lost", "details": "…" }` (reason: lost, damaged, stolen, expired, other). The current card keeps working. `409` if a request is already waiting |
| `GET /api/card-requests?status=pending` | both | Students see their own requests, librarians everyone's (newest first) |
| `PATCH /api/card-requests/4` | librarian | `{ "decision": "reissue" }` issues a new card at once (the old one becomes `replaced`); `{ "decision": "reject", "note": "…" }` turns it down. Either way the student comes to the desk. `409` if already decided |

Deactivating a member with books still out or unpaid fines returns `409`. Librarian accounts cannot be changed through the API (`409`); they are managed in the database. Card numbers look like `LIB-0010-1`: the member's number, then which card it is. Only `active` students get a card.

## 3. Catalogue

| Endpoint | Who | Does |
|---|---|---|
| `GET /api/books?q=&genre=` | both | Search and browse (keyword search for now) |
| `GET /api/books/5` | both | One book: details, authors, copies, expected return date if every copy is out, number of holds; a student also gets `your_loan` (the copy they have out, or `null`) |
| `GET /api/isbn/9780547928227` | librarian | Looks the ISBN up on Open Library to fill the form; saves nothing. `404` if Open Library does not know it |
| `POST /api/books` | librarian | Adds a book |
| `PATCH /api/books/5` | librarian | Edits a book |
| `DELETE /api/books/5` | librarian | Answers `204` with no body. Only if no copy was ever lent; otherwise `409` |
| `POST /api/books/5/cover` | librarian | Uploads the cover picture: a form with a `cover` file (JPEG, at most 4 MB), saved as `backend/public/covers/5.jpg` |
| `POST /api/books/5/copies` | librarian | Adds a copy: `{ "barcode": "C0050", "shelf_mark": "FA-01" }` |
| `PATCH /api/copies/30` | librarian | Changes the shelf mark, or `{ "status": "withdrawn" }`; a copy on loan cannot be withdrawn (`409`) |
| `GET /api/authors`, `GET /api/genres` | both | Lists for filters and forms |
| `POST /api/authors`, `PATCH /api/authors/3` | librarian | Adds or renames an author |
| `POST /api/genres`, `PATCH /api/genres/2` | librarian | Adds or renames a genre |
| `GET /api/sections` | both | The library's sections (Novels, Poetry, Manga & Graphic Novels …) in catalogue order: `[{section_id, name, position}]` |
| `POST /api/sections`, `PATCH /api/sections/2` | librarian | Adds a section (it goes last), renames it (`{"name": …}`) or moves it (`{"move": "up"}` or `"down"`) |

`GET /api/books` (already built)
```json
[ { "book_id": 8, "title": "The Hobbit", "title_banglish": null, "published_year": 1937,
    "genre": "Fantasy", "authors": "J. R. R. Tolkien", "total_copies": 2, "available_copies": 0, "shelf_barcodes": null } ]
```

`shelf_barcodes` lists the barcodes of the copies on the shelf, such as `"C0031, C0032"`, or `null` when none is available. The librarian’s catalogue shows it so the desk knows which copy to issue.

`GET /api/isbn/9780547928227` (Open Library has no description; the librarian types one)
```json
{ "isbn": "9780547928227", "title": "The Hobbit", "authors": ["J.R.R. Tolkien"],
  "publisher": "Mariner Books", "published_year": 2012, "subjects": ["..."], "cover": "https://..." }
```

`POST /api/books`
```json
{ "isbn": "9780547928227", "title": "The Hobbit", "title_banglish": null,
  "publisher": "Houghton Mifflin", "published_year": 1937, "genre_id": 8,
  "description": "…", "author_ids": [7] }
```

## 4. Loans

| Endpoint | Who | Does |
|---|---|---|
| `POST /api/loans` | librarian | Issues a book. `409` if the copy is not on the shelf, the student has 3 books out, a 31+ day fine is unpaid, or the student already has a copy of this book |
| `PATCH /api/loans/12/return` | librarian | Returns a book (and settles any overdue fine + 31+ day card reissue in the same transaction) |
| `PATCH /api/loans/12/renewal` | student | Asks to renew (own loan only) |
| `PATCH /api/loans/12/renewal/verdict` | librarian | `{ "decision": "approved" }` or `"declined"` |
| `GET /api/loans` | both | Students get their own loans; librarians get all |

Filters for `GET /api/loans`: `status=open|overdue|returned|due_soon`, `renewal=requested`, and for librarians `account_id=7`. Each loan includes `waiting`: how many students have a hold on that book, so the librarian can see it before answering a renewal.

`POST /api/loans`
```json
{ "copy_barcode": "C0014", "student_no": "2211045" }
```
Runs as **one transaction**: locks the student's account row, then checks that the account is active, no loan is 31+ days overdue and unpaid, fewer than 3 books are out, and the copy is available. Returns `201` with the loan (`due_date` = today + 14 days), or `409` naming the rule that failed. If the student had a hold on this book, it becomes `fulfilled`. If that was the last copy on the shelf, other students' `ready` holds go back to `waiting`, so no one sees an out-of-date "a copy is back" notice.

`PATCH /api/loans/12/return`: sets `returned_at` and puts the copy back on the shelf (`available`). Every `waiting` hold on that book becomes `ready`, which notifies those students. The copy is **not** kept for them: whoever comes to the desk first borrows it. If the loan is overdue, it also records the fine in `lib_members.fine` (and reissues the library card if it cleared the student's last 31+ day blocking fine) inside the same transaction. Returns the loan plus `fine_amount`, `replaced_card` and `new_card`.

`PATCH /api/loans/12/renewal` sets `renewal_status` to `requested`. The loan must belong to the caller, be open, be due today or later, have zero renewals and have status `none`. The list returns `can_request_renewal` (0 or 1) from the same SQL conditions. Students use **Request renewal** in My loans. Librarians use the **Renewal requests** filter in Circulation to review active holds and select **Approve renewal** or **Decline renewal**.

`PATCH /api/loans/12/renewal/verdict`: `approved` adds 14 days to `due_date` and sets `renewal_count` to 1. Returns the loan, or `409` if no request is waiting.

## 5. Holds

| Endpoint | Who | Does |
|---|---|---|
| `POST /api/holds` | student | `{ "book_id": 9 }`: asks to be told when a copy comes back (only when no copy is available and the student does not have the book out) |
| `PATCH /api/holds/4` | student | `{ "status": "cancelled" }`: no longer wants to be told (own hold only) |
| `GET /api/holds?book_id=9` | both | Students get their own holds; librarians get all. Filter `status=waiting|ready` |

A hold is a **notification only**. It does not reserve a copy.

| Hold status | Meaning |
|---|---|
| `waiting` | Every copy is out; the student wants to know when one comes back |
| `ready` | A copy was returned; the student's home page shows "A copy is back on the shelf" (`GET /api/holds?status=ready`) |
| `fulfilled` | The student borrowed the book |
| `cancelled` | The student cancelled the hold |

Placing a hold returns `409` if a copy is on the shelf (borrow it instead) or if the student already has a `waiting` or `ready` hold on that book.

## 6. Fines

| Endpoint | Who | Does |
|---|---|---|
| `GET /api/fines?status=unpaid` | both | Reads the `loan_fine_status` view. Students see their own; librarians see all. `status=unpaid|paid|blocking` |
| `POST /api/fines` | librarian | Returns an overdue book and records its fine payment in one transaction: `{ "loan_id": 4 }` |

The page never sends an amount. Both `PATCH /api/loans/{id}/return` and `POST /api/fines` run through the same atomic transaction (`App\Services\LoanReturns::settle`): if the copy is still out, it sets `returned_at = NOW()`, puts the copy back on the shelf (`available`) and marks waiting holds `ready`; then it reads the amount from `loan_fine_status` (100, 200 or 300 Tk) and inserts the payment into `lib_members.fine` with the librarian as `received_by`. An overdue book can never be returned with an unpaid fine left behind. Paying a loan that is already paid returns `409`; a loan with no fine returns `404`.

Paying a fine for a loan 31 or more days overdue also **reissues the card**, in the same transaction as the payment: the student's active card becomes `replaced` and a new active card is issued (`LIB-0005` → `LIB-0005-2`, valid for one year), once the student has no other blocking fine. A 100 or 200 Tk payment only records the payment.

`GET /api/fines` returns a list of rows like this:

```json
{ "loan_id": 4, "account_id": 5, "name": "Sadia Islam", "student_no": "2211045642",
  "title": "The Hobbit", "barcode": "C0014", "due_date": "2026-10-23", "returned_at": null,
  "days_overdue": 40, "fine_amount": 300, "is_paid": 0, "blocks_borrowing": 1 }
```

`POST /api/fines` returns `201` with the loan's row from the view, now with `"is_paid": 1` and `"blocks_borrowing": 0`, plus `copy_returned` and the card change:

```json
{ "loan_id": 4, "fine_amount": 300, "is_paid": 1, "blocks_borrowing": 0,
  "copy_returned": true, "replaced_card": "LIB-0005",
  "new_card": { "card_no": "LIB-0005-2", "issued_on": "2026-12-06", "expires_on": "2027-12-06" } }
```

For a payment that does not clear a block, `replaced_card` and `new_card` are `null`.

## 7. Smart Discovery

Uses the third database, `lib_discovery`, on XAMPP's MariaDB 10.4: each book's meaning is stored as JSON text and PHP measures the distances. Search by meaning needs Ollama with `bge-m3`; the rest works without it.

| Endpoint | Who | Does |
|---|---|---|
| `GET /api/discovery/status` | both | `{indexed_books, meaning_online}`. The catalogue hides Smart Discovery if this fails |
| `GET /api/search?q=dostovsky` | both | Smart search: keyword, spelling (trigrams) and meaning lists merged. `{mode, meaning_online, results: [{book_id, score}]}`, best first |
| `GET /api/search?q=…&mode=meaning` | both | The 10 books nearest in meaning: `results: [{book_id, title, distance}]`. 503 if Ollama is off |
| `GET /api/books/7/similar` | both | The 8 books nearest in meaning to book 7. 404 if it is not indexed |
| `GET /api/recommendations` | student | 10 books on the shelf, near what the student borrowed and not borrowed before. `based_on` is `your loans` or `popular` (no loans yet) |
| `GET /api/books/7/genre-suggestions` | librarian | The 3 genres nearest in meaning to book 7: `[{genre_id, name, distance}]` |

A smaller `distance` means closer in meaning (0 = the same).

## Branches

Each area is separated onto its own GitHub branch on top of `shared-base` and merged into `main` through a reviewed pull request:

| Branch | Owner (Group 4) | Sections |
|---|---|---|
| `shared-base` | Sadman Zaman *(Lead)* | 1 (Sign-in, XAMPP core, SQL schema & shared UI shell) |
| `feature/members-cards` | Ayat Ibne Shakhawot | 2 (Members, library cards & card requests) |
| `feature/catalogue` | Faiyaz Intesar | 3 (Catalogue, sections, books, copies & covers) |
| `feature/loans` | Munia Islam Srabon | 4 (Loans, circulation, atomic return & renewals) |
| `feature/holds-fines` | Munia Islam Srabon | 5, 6 (Online holds, overdue fines & 1-click Clear fine & return) |
| `feature/discovery` | Sadman Zaman *(Lead)* | 7 (Smart Discovery — built on top of `feature/catalogue`) |
| `main` | All 4 Members | Final integrated release (`v1.0.0`) merging all 5 feature branches |

## Trying the endpoints

Test endpoints with **Postman**. `postman/Library-API.postman_collection.json` has every endpoint above, ready to send, with example IDs that match the sample data. Import it with the **Import** button in Postman. The API guide (section 5) explains the steps, including signing in.
