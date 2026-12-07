@echo off
rem Trae los precios de la caja de Merkfresco (los mismos de la tienda en linea) a la pagina web.
cd /d "%~dp0"
node herramientas\importar-precios.mjs
echo.
pause
