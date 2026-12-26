@echo off
setlocal
cd /d "%~dp0"
if /I "%~1"=="stop" goto stop
if /I "%~1"=="test" goto test
if /I "%~1"=="logs" goto logs
if /I "%~1"=="build" goto build
if /I "%~1"=="demo" goto demo
if /I "%~1"=="qa" goto qa
if /I "%~1"=="qa-stop" goto qa-stop
if not "%~1"=="" if /I not "%~1"=="start" goto usage
docker info >nul 2>&1 || docker desktop start || exit /b 1
if not exist .env (
  docker run --rm -v "%cd%:/work" -w /work node:24-bookworm-slim node infra/initialize.mjs || exit /b 1
)
docker compose up -d --build --wait --wait-timeout 480 || exit /b 1
for /f "tokens=2 delims==" %%p in ('findstr /b "SPACEFLOW_PORT=" .env') do echo SpaceFlow is ready at http://127.0.0.1:%%p
exit /b 0
:stop
docker compose -f compose.demo.yaml stop || exit /b 1
docker compose stop
exit /b %ERRORLEVEL%
:test
docker compose exec -T api vendor/bin/phpunit || exit /b 1
docker compose exec -T web npm test
exit /b %ERRORLEVEL%
:build
docker compose exec -T web npm run build
exit /b %ERRORLEVEL%
:demo
docker compose exec -T web npm run build:demo || exit /b 1
docker compose -f compose.demo.yaml up -d --wait || exit /b 1
echo Demo is ready at http://127.0.0.1:8089
exit /b 0
:qa
docker compose -p spaceflow-qa -f compose.yaml -f compose.browser.yaml up -d --build --wait --wait-timeout 480
exit /b %ERRORLEVEL%
:qa-stop
docker compose -p spaceflow-qa -f compose.yaml -f compose.browser.yaml down
exit /b %ERRORLEVEL%
:logs
docker compose logs --tail=60
exit /b %ERRORLEVEL%
:usage
echo Usage: spaceflow.cmd [start^|stop^|test^|build^|demo^|qa^|qa-stop^|logs]
exit /b 2
