@echo off
cd /d "%~dp0"
echo Ouverture de la Galerie Baudelle Photos sur http://localhost:8090 ...
start "" http://localhost:8090
python -m http.server 8090
