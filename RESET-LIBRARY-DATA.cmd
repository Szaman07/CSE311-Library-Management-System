@echo off
setlocal
rem Deletes the three library databases, so the sample data can load again.
rem Afterwards open the library's address once more, http://localhost/<this folder>/:
rem its first page (backend\public\start.php) creates them again.

rem ---- Database settings: XAMPP's defaults. Use the same values as backend\.env.
set "DB_HOST=127.0.0.1"
set "DB_PORT=3306"
set "DB_USERNAME=root"
set "DB_PASSWORD="

set "LIBRARY_MYSQL=C:\xampp\mysql\bin\mysql.exe"
if not exist "%LIBRARY_MYSQL%" set "LIBRARY_MYSQL=mysql"
rem The client reads the password from MYSQL_PWD.
set "MYSQL_PWD=%DB_PASSWORD%"
set "MYSQL_ARGS=--protocol=TCP --host=%DB_HOST% --port=%DB_PORT% --user=%DB_USERNAME%"

"%LIBRARY_MYSQL%" %MYSQL_ARGS% -e "SELECT 1" >nul 2>&1 || goto mysql_down

echo This deletes lib_members, lib_catalog and lib_discovery on %DB_HOST%:%DB_PORT%.
set "ANSWER="
set /p "ANSWER=Type RESET and press Enter to continue: "
if not "%ANSWER%"=="RESET" (
    echo Nothing was changed.
    goto finish
)

rem The databases point at each other (loan -> account, fine -> loan, book_index -> book),
rem so foreign key checks are off while they are dropped.
"%LIBRARY_MYSQL%" %MYSQL_ARGS% -e "SET FOREIGN_KEY_CHECKS=0; DROP DATABASE IF EXISTS lib_discovery; DROP DATABASE IF EXISTS lib_catalog; DROP DATABASE IF EXISTS lib_members;" || goto failed
echo All three databases deleted. Open the library in the browser again: its first page loads the sample data.
goto finish

:mysql_down
echo MySQL is not answering on %DB_HOST%:%DB_PORT%. Start MySQL in the XAMPP Control Panel and try again.
goto finish

:failed
echo The reset failed. Nothing else was changed.

:finish
pause
