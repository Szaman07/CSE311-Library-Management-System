-- lib_discovery: the search index for Smart Discovery.
-- Runs on XAMPP's MariaDB 10.4, next to the two other databases on the same server.
-- Nothing here is typed by hand: the library keeps it up to date from lib_catalog
-- (app/Services/SearchIndex.php), and `php artisan library:index` rebuilds all of it.

CREATE DATABASE IF NOT EXISTS lib_discovery
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE lib_discovery;

-- One row per book (the ERD's "indexes" relationship, 1 : 1 with lib_catalog.book).
CREATE TABLE book_index (
  index_id    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  book_id     INT UNSIGNED NOT NULL UNIQUE,
  -- What the book is about, as 1,024 numbers from the bge-m3 model, written as
  -- JSON text: "[0.0123, -0.0456, ...]". Books about similar things get similar numbers.
  -- MariaDB 10.4 has no VECTOR type, so PHP (app/Services/Vectors.php) compares them.
  -- NULL while Ollama was off: the book is found by its words, and gets its meaning later.
  meaning     JSON NULL,
  -- md5 of the text the meaning was made from (title, authors, section, description).
  -- When the book changes, this no longer matches and the book is indexed again.
  source_hash CHAR(32) NULL,
  indexed_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  -- Deleting a book deletes its index row too.
  FOREIGN KEY (book_id) REFERENCES lib_catalog.book (book_id) ON DELETE CASCADE
);

-- The multivalued attribute "trigram": the 3-letter pieces of a book's title,
-- Banglish title and author names. "crime" is padded to "__crime_" and gives
-- __c, _cr, cri, rim, ime, me_ (padding with _ because MariaDB ignores trailing spaces).
-- A misspelled search ("dostovsky") still shares 8 of its 10 pieces with the real
-- author name, Dostoevsky.
CREATE TABLE book_index_trigram (
  index_id  INT UNSIGNED NOT NULL,
  trigram   CHAR(3) NOT NULL,

  PRIMARY KEY (index_id, trigram),
  INDEX (trigram),
  FOREIGN KEY (index_id) REFERENCES book_index (index_id) ON DELETE CASCADE
);
