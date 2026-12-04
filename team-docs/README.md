# Team documents

CSE311L, Section 6, Group 4: the design and testing documents for the Library Management System, as of 4 December 2026.

| File | What it is |
| --- | --- |
| `LMS-ERD.svg`, `LMS-ERD.pdf`, `LMS-ERD.png` | The ERD in Chen notation: 3 databases, 12 entity sets, 14 relationship sets. The SVG opens in any browser and stays sharp when zoomed; the PDF prints on A4 landscape. |
| `LMS-ERD-Guide.pdf` | Every box and line of the ERD in plain words, with the column that stores each link. |
| `LMS-ERD-Viva-Sheet.pdf` | What to point at and what to say about the ERD, part by part, with likely questions. |
| `Testing-Guide.pdf` | How to run the release ZIP in XAMPP from `htdocs` and test every feature as a student and as a librarian, plus the results of the automated checks. |

The ERD matches `database/01_lib_members.sql` to `05_lib_discovery.sql`:

| Database | Entity sets |
| --- | --- |
| `lib_members` | `account`, `library_card`, `card_request`, `fine` |
| `lib_catalog` | `book`, `book_copy`, `loan`, `hold`, `author`, `genre`, `section` |
| `lib_discovery` | `book_index` (with the multivalued `trigram`) |

Relationship sets: `owns`, `requests`, `handles`, `receives`, `settles`, `borrows`, `places`, `lends`, `has`, `waits_for`, `writes` (the only M : N, stored in `book_author`), `belongs_to`, `shelved_in` and `indexes`. Foreign keys are drawn as diamonds, not ovals; `days_overdue` and `fine_amount` on `loan` are derived (dashed).
