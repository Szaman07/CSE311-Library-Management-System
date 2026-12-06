# Team Documents

CSE311L, Section 6, Group 4 (Sadman Zaman, Ayat Ibne Shakhawot, Faiyaz Intesar, Munia Islam Srabon): design, viva, and testing documentation for the University Library Management System (`v1.0.0`).

| File | Description |
| --- | --- |
| [Beginner Starter Guide](Beginner-Starter-Guide.md) · [HTML](viva/Beginner-Starter-Guide.html) · [PDF](viva/Beginner-Starter-Guide.pdf) | Setup guide for running `Library-XAMPP-viva.zip` in XAMPP, with folder checks, live MariaDB monitoring, and troubleshooting. |
| [Team Division, Branch Workflow and Viva Guide](Team-Division-Workflow-and-Viva-Guide.md) | Four-person work division mapped to GitHub branches, Git workflow, per-member file summaries, demo script, and viva Q&A. |
| [Feature Walkthrough](viva/Feature-walkthrough.html) · [PDF](viva/Feature-walkthrough.pdf) · [PHP source](viva/PHP-source.zip) | Traces user actions from React through Laravel to MariaDB, with flow diagrams, line readings, and entry points for all 48 routes. |
| [Rebuild from Source](viva/Rebuild-from-source.md) | Instructions for cloning any branch, installing Composer and npm packages, building React for XAMPP, and verifying all three layers. |
| [Quick API Guide](viva/Quick-API-Guide.html) · [PDF](viva/Quick-API-Guide.pdf) | Compact reference for all 48 routes, caller roles, JSON examples, Postman setup, and HTTP status codes. |
| [Complete API Guide and Source Archive](viva/API-Guide.html) · [PDF](viva/API-Guide.pdf) | 199-page archival edition embedding the full source kit for offline rebuilding. |
| `LMS-ERD.svg`, `LMS-ERD.pdf`, `LMS-ERD.png` | Chen-notation ERD: 3 databases, 13 entity sets, 15 relationship sets, and notation legend. Prints cleanly on one A4 landscape page. |
| `LMS-ERD-Guide.pdf` | Plain-English explanation of every entity set, attribute, relationship diamond, and foreign key column on the ERD. |
| `LMS-ERD-Viva-Sheet.pdf` | Concise viva speaking guide organized by team member and GitHub branch. |
| `Testing-Guide.pdf` | Manual browser walkthrough for both roles, live phpMyAdmin/PowerShell queries, and automated test results. |

The ERD matches `database/01_lib_members.sql` through `05_lib_discovery.sql`:

| Database | Entity Sets |
| --- | --- |
| `lib_members` | `account`, `library_card`, `card_request`, `notification`, `fine` |
| `lib_catalog` | `book`, `book_copy`, `loan`, `hold`, `author`, `genre`, `section` |
| `lib_discovery` | `book_index` (with multivalued attribute `trigram`) |

Relationship sets: `owns`, `requests`, `handles`, `notifies`, `receives`, `settles`, `borrows`, `places`, `lends`, `has`, `waits_for`, `writes` (the only M:N relationship, stored in `book_author`), `belongs_to`, `shelved_in`, and `indexes`. Foreign keys are shown as relationship diamonds rather than ovals; `days_overdue` and `fine_amount` on `loan` are derived attributes computed by the `loan_fine_status` view.
