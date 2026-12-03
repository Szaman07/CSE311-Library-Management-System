@echo off
setlocal
rem Starts the library at http://127.0.0.1:8000/library/index.html
rem The first time, it also creates the two databases and loads the sample data.

rem ---- Database settings: XAMPP's defaults. Change them only if your MySQL is different,
rem ---- and put the same values in backend\.env.
set "DB_HOST=127.0.0.1"
set "DB_PORT=3306"
set "DB_USERNAME=root"
set "DB_PASSWORD="

cd /d "%~dp0backend" || goto failed
set "LIBRARY_PHP=C:\xampp\php\php.exe"
if not exist "%LIBRARY_PHP%" set "LIBRARY_PHP=php"
set "LIBRARY_MYSQL=C:\xampp\mysql\bin\mysql.exe"
if not exist "%LIBRARY_MYSQL%" set "LIBRARY_MYSQL=mysql"
"%LIBRARY_PHP%" -v >nul 2>&1 || goto missing_php
"%LIBRARY_MYSQL%" --version >nul 2>&1 || goto missing_mysql
if not exist vendor\autoload.php goto missing_files
if not exist public\library\index.html goto missing_files
if not exist .env (
    copy /y .env.example .env >nul || goto failed
    "%LIBRARY_PHP%" artisan key:generate || goto failed
)

rem How every mysql command below connects. The client reads the password from MYSQL_PWD.
set "MYSQL_PWD=%DB_PASSWORD%"
set "MYSQL_ARGS=--protocol=TCP --host=%DB_HOST% --port=%DB_PORT% --user=%DB_USERNAME%"

rem Is MySQL running?
"%LIBRARY_MYSQL%" %MYSQL_ARGS% -e "SELECT 1" >nul 2>&1 || goto mysql_down

rem RESET-LIBRARY-DATA.cmd starts this file with the word "reset".
if /i "%~1"=="reset" goto reset_data

rem Are the databases already there? Check for the newest tables and the fine view.
"%LIBRARY_MYSQL%" %MYSQL_ARGS% -e "SELECT 1 FROM lib_members.personal_access_tokens LIMIT 0; SELECT 1 FROM lib_members.fine LIMIT 0; SELECT 1 FROM lib_catalog.loan_fine_status LIMIT 0" >nul 2>&1 && goto database_ready
rem Only some of them? Stop without changing anything.
"%LIBRARY_MYSQL%" %MYSQL_ARGS% -e "USE lib_members" >nul 2>&1 && goto database_incomplete
"%LIBRARY_MYSQL%" %MYSQL_ARGS% -e "USE lib_catalog" >nul 2>&1 && goto database_incomplete

:first_run
rem First run on this server: create both databases and load the sample data.
echo First run: creating lib_members and lib_catalog with the sample data.
for %%f in (01_lib_members 02_lib_catalog 03_fine_and_view 04_seed) do (
    echo   Loading database\%%f.sql
    "%LIBRARY_MYSQL%" %MYSQL_ARGS% --default-character-set=utf8mb4 < "..\database\%%f.sql" || goto import_failed
)
echo Sample data loaded. Its due dates are counted from today.

:database_ready
set "MYSQL_PWD="
echo Open http://127.0.0.1:8000/library/index.html after the server starts.
"%LIBRARY_PHP%" artisan serve --host=127.0.0.1 --port=8000 --tries=1
if errorlevel 1 goto failed
exit /b 0

:reset_data
rem Started by RESET-LIBRARY-DATA.cmd. The two databases point at each other
rem (loan -> account, fine -> loan), so foreign key checks are off while dropping them.
echo This deletes lib_members and lib_catalog on %DB_HOST%:%DB_PORT%, then loads the sample data again.
set "ANSWER="
set /p "ANSWER=Type RESET and press Enter to continue: "
if not "%ANSWER%"=="RESET" (
    echo Nothing was changed.
    goto failed
)
"%LIBRARY_MYSQL%" %MYSQL_ARGS% -e "SET FOREIGN_KEY_CHECKS=0; DROP DATABASE IF EXISTS lib_catalog; DROP DATABASE IF EXISTS lib_members;" || goto failed
echo Both databases deleted.
goto first_run

:missing_php
echo Install XAMPP with PHP 8.2 or later, or add php.exe to PATH.
goto failed

:missing_mysql
echo Install XAMPP with MariaDB, or add mysql.exe to PATH.
goto failed

:mysql_down
echo MySQL is not answering on %DB_HOST%:%DB_PORT%.
echo Open the XAMPP Control Panel, press Start next to MySQL, then double-click START-LIBRARY.cmd again.
goto failed

:database_incomplete
echo An older or incomplete copy of lib_members / lib_catalog is on this server. Nothing was changed.
echo To start fresh, double-click RESET-LIBRARY-DATA.cmd. It deletes both databases and loads the sample data.
goto failed

:import_failed
echo The import stopped with an error. Double-click RESET-LIBRARY-DATA.cmd to start again from empty databases.
goto failed

:missing_files
echo Extract the complete release ZIP, or build from source as described in DEADLINE_PLAN.md.

:failed
set "MYSQL_PWD="
echo Consult DEADLINE_PLAN.md for setup and troubleshooting.
pause
exit /b 1
