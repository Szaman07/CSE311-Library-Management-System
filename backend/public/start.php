<?php

// First stop when XAMPP's Apache runs the library: http://localhost/<folder>/ lands here.
// On the first visit it does two jobs:
//   1. Make backend/.env from backend/.env.example, with a new secret APP_KEY.
//   2. Create the three databases (lib_members, lib_catalog, lib_discovery) from
//      database/01 to 06, which also loads the sample data.
// Then, on this and every later visit, it opens the library.

$backend = dirname(__DIR__);   // ...\backend
$project = dirname($backend);  // the project folder
$envFile = $backend.'/.env';

// ---- 1. The settings file ------------------------------------------------------------

if (! file_exists($envFile)) {
    $settings = file_get_contents($backend.'/.env.example');
    // Laravel signs and encrypts with this key, so every copy of the project gets its own.
    $key = 'base64:'.base64_encode(random_bytes(32));
    $settings = preg_replace('/^APP_KEY=.*$/m', 'APP_KEY='.$key, $settings);
    if (file_put_contents($envFile, $settings) === false) {
        stop('Could not create backend/.env. Check that the project folder is not read-only.');
    }
}

// The database settings are the DB_ lines of .env, for example DB_PORT=3306.
$db = ['DB_HOST' => '127.0.0.1', 'DB_PORT' => '3306', 'DB_USERNAME' => 'root', 'DB_PASSWORD' => ''];
foreach (file($envFile, FILE_IGNORE_NEW_LINES) as $line) {
    $parts = explode('=', $line, 2);
    if (count($parts) === 2 && array_key_exists($parts[0], $db)) {
        $db[$parts[0]] = trim($parts[1], '"');
    }
}

// ---- 2. The databases ----------------------------------------------------------------

mysqli_report(MYSQLI_REPORT_OFF); // no exceptions: every step below checks its own result
// The @ keeps PHP's own warning off the page; stop() below says what to do instead.
$mysql = @mysqli_connect($db['DB_HOST'], $db['DB_USERNAME'], $db['DB_PASSWORD'], '', (int) $db['DB_PORT']);
if (! $mysql) {
    stop('MySQL is not answering on '.$db['DB_HOST'].':'.$db['DB_PORT'].'. Start MySQL in the XAMPP Control Panel, then reload this page.');
}

// Ready = the newest tables of all three databases exist.
$ready = mysqli_query($mysql, 'SELECT 1 FROM lib_members.personal_access_tokens LIMIT 0')
    && mysqli_query($mysql, 'SELECT 1 FROM lib_members.card_request LIMIT 0')
    && mysqli_query($mysql, 'SELECT 1 FROM lib_members.notification LIMIT 0')
    && mysqli_query($mysql, 'SELECT 1 FROM lib_members.fine LIMIT 0')
    && mysqli_query($mysql, 'SELECT 1 FROM lib_catalog.loan_fine_status LIMIT 0')
    && mysqli_query($mysql, 'SELECT 1 FROM lib_discovery.book_index_trigram LIMIT 0')
    && mysqli_query($mysql, 'SELECT 1 FROM lib_catalog.section LIMIT 0');   // the library's sections

if (! $ready) {
    // Only some of it is there? Stop without changing anything.
    if (mysqli_select_db($mysql, 'lib_members') || mysqli_select_db($mysql, 'lib_catalog') || mysqli_select_db($mysql, 'lib_discovery')) {
        stop('The library databases exist but are old or incomplete. Run RESET-LIBRARY-DATA.cmd (or delete lib_members, lib_catalog and lib_discovery in phpMyAdmin), then reload this page.');
    }

    // First visit on this MySQL: create the three databases and load the sample data.
    mysqli_set_charset($mysql, 'utf8mb4');
    $files = ['01_lib_members.sql', '02_lib_catalog.sql', '03_fine_and_view.sql',
        '04_seed.sql', '05_lib_discovery.sql', '06_discovery_index.sql'];
    foreach ($files as $file) {
        runSqlFile($mysql, $project.'/database/'.$file);
    }
}

// ---- 3. Open the library -------------------------------------------------------------

header('Location: library/index.html');

// Runs the statements of one .sql file, one after another. In our files every
// statement ends with ; at the end of a line.
function runSqlFile(mysqli $mysql, string $path): void
{
    $statement = '';
    foreach (file($path) as $line) {
        $statement .= $line;
        if (str_ends_with(rtrim($line), ';')) {
            if (! mysqli_query($mysql, $statement)) {
                stop('Loading database/'.basename($path).' failed: '.mysqli_error($mysql));
            }
            $statement = '';
        }
    }
}

// Shows a short message instead of the library and ends the page.
function stop(string $message): never
{
    http_response_code(503);
    echo '<!doctype html><meta charset="utf-8"><title>Library setup</title>';
    echo '<p style="font: 16px system-ui; max-width: 40em; margin: 3em auto">'.htmlspecialchars($message).'</p>';
    exit;
}
