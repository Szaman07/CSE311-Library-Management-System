# Team documents

CSE311L, Section 6, Group 4 (Sadman Zaman · Ayat Ibne Shakhawot · Faiyaz Intesar · Munia Islam Srabon): design, report, viva, and testing documents for the University Library Management System (`v1.0.0`).

| File | What it is |
| --- | --- |
| [Project report](report/CSE311L-Project-Report.html) · [printable PDF](report/CSE311L-Project-Report.pdf) | Print-ready CSE311L final project report (21 A4 pages) with cover page, Group 4 member contributions on page 2, objectives, architecture, tools, embedded Chen ERD, live MariaDB SQL outputs, and 13 annotated screenshots. |
| [Beginner starter guide](Beginner-Starter-Guide.md) · [visual HTML](viva/Beginner-Starter-Guide.html) · [printable PDF](viva/Beginner-Starter-Guide.pdf) | Zero-experience guide to running the fresh release ZIP in XAMPP in under 5 minutes, with diagrams, folder-structure check, 2-minute test tour, and troubleshooting fixes. |
| [Team division, branch workflow & viva guide](Team-Division-Workflow-and-Viva-Guide.md) | 4-person work division mapped to GitHub branches, Git workflow, plain-English file-by-file code explanation for teammates, timed 4-speaker demo script, and project viva Q&A bank. |
| [Feature walkthrough](viva/Feature-walkthrough.html) · [print edition](viva/Feature-walkthrough.pdf) · [PHP source](viva/PHP-source.zip) | Follow a user action through React, Laravel and MariaDB. Includes diagrams, worked line readings and the entry points for all 45 routes in the viva edition. |
| [Rebuild from GitHub](viva/Rebuild-from-source.md) | Start in a new folder, install the locked dependencies, build React for XAMPP, then check one borrowed copy in both the student and librarian screens. |
| [Quick API guide (compact)](viva/Quick-API-Guide.html) · [printable PDF](viva/Quick-API-Guide.pdf) | **Start here for the API:** short, beginner-friendly reference for all 45 routes, roles, JSON examples, Postman/curl quick start, and error fixes — zero giant code dumps. |
| [Full API guide and source archive](viva/API-Guide.html) · [print edition](viva/API-Guide.pdf) | Complete 174-page archival edition embedding every source file for offline copy-paste or rebuilding from scratch. |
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
