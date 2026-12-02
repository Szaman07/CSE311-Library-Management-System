@echo off
rem Deletes lib_members and lib_catalog, loads the sample data again and starts the library.
rem It asks you to type RESET first. Use it before a rehearsal to get the original sample data back.
call "%~dp0START-LIBRARY.cmd" reset
