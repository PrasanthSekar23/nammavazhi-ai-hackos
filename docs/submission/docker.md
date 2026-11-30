# Running NammaVazhi AI in Docker

The image starts the production Next.js server in **no-key demo mode** (`NAMMAVAZHI_PROVIDER_MODE=mock`). It needs no credentials, makes no provider calls, and every speech result it returns is labelled as simulated (mock) output.

Files: `Dockerfile`, `docker-compose.yml`, `.dockerignore` (repository root).

## Prerequisites

- Docker Engine with Compose v2 (verified with Docker Desktop 29.7.2 and Compose v5.5.0 on Windows 11, Linux engine).
- Port 3000 free on the host, or choose another host port (see below).
- No Node.js is needed on the host. The image uses `node:24.19.0-bookworm-slim`, the same Node version as local development.

## What the image contains

- **Build stage:** `npm ci` from `package-lock.json` (with the repository `.npmrc`: exact versions, engine-strict), then `npm run build` with `NEXT_TELEMETRY_DISABLED=1`, then `npm prune --omit=dev`.
- **Runtime stage:** only `package.json`, `next.config.ts`, the pruned `node_modules` and `.next`. There is no `public/` directory in this project. The server runs as the non-root `node` user (uid 1000) and listens on `0.0.0.0:3000`.
- **Image defaults:** `NODE_ENV=production`, `NAMMAVAZHI_PROVIDER_MODE=mock`, `NEXT_TELEMETRY_DISABLED=1`.
- **Never included:** `.env` or `.env.*` files, `.git`, `node_modules` from the host, `.next`, `.npm-cache`, test output, design screenshots, `.e2e-fixtures`, `.claude`, `coverage`, logs. `.dockerignore` excludes them from the build context. No build arguments carry secrets, and no key is baked into the image.

## Run with Docker Compose (recommended)

```sh
docker compose build
docker compose up -d
docker compose ps          # wait for "(healthy)"
# open http://localhost:3000
docker compose down        # stop and remove the container
```

If host port 3000 is already in use (for example by `npm run dev`), choose another host port:

```sh
# POSIX shells
NAMMAVAZHI_HOST_PORT=3300 docker compose up -d
# PowerShell
$env:NAMMAVAZHI_HOST_PORT = "3300"; docker compose up -d
```

**Host binding.** By default the port is published on all host interfaces (`0.0.0.0`), so the app also opens when Docker runs on another machine, for example a judge's remote Docker host. In the default demo mode that exposes nothing sensitive: there is no key, and no provider is called. To keep the app on this computer only, set `NAMMAVAZHI_HOST_BIND=127.0.0.1`:

```sh
# POSIX shells
NAMMAVAZHI_HOST_BIND=127.0.0.1 docker compose up -d
# PowerShell
$env:NAMMAVAZHI_HOST_BIND = "127.0.0.1"; docker compose up -d
```

Publishing a port does not create a public link: the app is reachable only from networks that can already reach the Docker host (and its firewall decides that).

**Project name.** The compose file sets `name: nammavazhi`, so the container, network and volume are named `nammavazhi…` wherever the repository is cloned, and never share names with other Compose projects on the same Docker host. It defines no external networks or volumes and no restart policy (`restart: "no"`).

The compose file does **not** use `env_file` and never reads `.env.local`. Note that Compose itself reads a file named `.env` (not `.env.local`) in the project directory for variable substitution. Keep real keys out of `.env` as well.

## Run with plain Docker

```sh
docker build -t nammavazhi-ai:local .
docker run --rm -p 3000:3000 nammavazhi-ai:local
```

## No-key demo mode

Mock mode is the default in both the image and the compose file. `/api/health` reports `"mode":"mock"` and `"source":"mock"` for each provider. The development-only `/design` preview returns 404 in the container because `NAMMAVAZHI_DESIGN_PREVIEW` is not set.

## Optional: live mode (host environment only)

Live mode is opt-in and only for an owner-approved phase with an approved budget. It is not exercised by this setup and was **not** verified. **Always bind to localhost in live mode** (`NAMMAVAZHI_HOST_BIND=127.0.0.1`): live requests spend the key owner's credit. Pass the values from the host shell at run time. Never bake them into the image, never pass them as `--build-arg`, and never commit them.

```sh
# POSIX shells (the key is read from your shell, not from a file in the image)
export NAMMAVAZHI_PROVIDER_MODE=live NAMMAVAZHI_HOST_BIND=127.0.0.1
read -rs NAMMAVAZHI_SARVAM_API_KEY && export NAMMAVAZHI_SARVAM_API_KEY   # paste the key when prompted (not echoed, not in history)
docker compose up -d
```

```powershell
# PowerShell
$env:NAMMAVAZHI_PROVIDER_MODE = "live"; $env:NAMMAVAZHI_HOST_BIND = "127.0.0.1"
Set-Item Env:NAMMAVAZHI_SARVAM_API_KEY (Read-Host "Sarvam key" -MaskInput)
docker compose up -d
```

With plain Docker, use `-e NAMMAVAZHI_PROVIDER_MODE=live -e NAMMAVAZHI_SARVAM_API_KEY` (a name with no value copies it from the host environment).

To return to demo mode, unset both variables (`unset ...` or `Remove-Item Env:...`) and run `docker compose up -d` again. Anything already sent to an external provider in live mode is not deleted by stopping or removing the container.

## Healthcheck

The image and the compose file both define a healthcheck that runs `node -e "fetch('http://127.0.0.1:3000/api/health')..."` inside the container (the slim image has no curl). It runs every 15 s with a 5 s timeout, a 20 s start period and 3 retries. `/api/health` never reports credentials or whether they are set.

```sh
docker inspect --format '{{.State.Health.Status}}' $(docker compose ps -q nammavazhi)
```

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `failed to connect to the docker API ... dockerDesktopLinuxEngine` | Docker Desktop is not running. Start it and wait until `docker info` succeeds. |
| `port is already allocated` / bind error on 3000 | Set `NAMMAVAZHI_HOST_PORT=3300` (or any free port), as shown above. |
| `--progress is a global compose flag` | Use `docker compose --progress=plain build`, not `docker compose build --progress=plain`. |
| Container shows `unhealthy` | `docker compose logs nammavazhi`. Check that `NAMMAVAZHI_PROVIDER_MODE` is `mock` or `live`: any other value is rejected at request time. |
| `npm ci` fails with an engine error | The base image must be Node 24 or later (`engines` and `engine-strict`). Do not change the `NODE_IMAGE` build argument to an older Node. |
| Old code after editing `src/` | Rebuild: `docker compose build` (or `docker compose up -d --build`). |

## Verification results (27 Nov 2026)

Run on Windows 11 with Docker Desktop 29.7.2 / Compose v5.5.0. Host port 3000 was already in use by a local dev server, so verification used `NAMMAVAZHI_HOST_PORT=3300`. Neither provider variable was set in the host shell.

| Check | Command | Result |
| --- | --- | --- |
| Build | `docker compose --progress=plain build` | Succeeded in about 78 s wall time (first build; `npm ci` downloads all packages because the host `.npm-cache` is excluded from the context). `next build` 8.4 s; `npm prune --omit=dev` removed 350 packages. |
| Image size | `docker image ls nammavazhi-ai` | `nammavazhi-ai:local`: 915 MB disk usage, 221 MB content (compressed) size. |
| Start | `docker compose up -d` | Container `healthy` within about 5 s. Logs: `Next.js 16.4.6`, `Ready in 228ms`. |
| Health | `GET http://127.0.0.1:3300/api/health` | HTTP 200, `{"status":"ok","phase":"1b-B","mode":"mock","providers":{"speechToText":{"source":"mock","providerId":"mock-stt"},"textToSpeech":{"source":"mock","providerId":"mock-tts"},"reasoning":{"source":"mock","providerId":"mock-reasoning"}}}` |
| Home page | `GET http://127.0.0.1:3300/` | HTTP 200 (16 232 bytes), security headers present (`X-Content-Type-Options: nosniff`, `Permissions-Policy: microphone=(self), camera=(), geolocation=()`). |
| Design preview | `GET http://127.0.0.1:3300/design` | HTTP 404, as intended in production. |
| Runtime user and env | `docker compose exec nammavazhi sh -c 'id; node --version; env ...'` | `uid=1000(node)`, `v24.19.0`, `NODE_ENV=production`, `NAMMAVAZHI_PROVIDER_MODE=mock`, the Sarvam key variable empty. `typescript` not present in runtime `node_modules` (40 packages). |
| No env files | `docker compose run --rm --entrypoint sh nammavazhi -c "ls -la /app; ls -la /app/.env*; find /app -name '.env*'"` | `/app` holds only `.next`, `next.config.ts`, `node_modules`, `package.json`. `ls: cannot access '/app/.env*'`. `find` found 0 `.env*` files, including in `node_modules`. |
| Plain Docker | `docker run -d --rm -p 3301:3000 nammavazhi-ai:local` | Health returned the same mock JSON. |
| Clean-up | `docker compose down`, `docker stop` | No containers left running. |

Not verified: live mode, real microphone capture in a browser against the container, and builds on Linux or macOS hosts.

**Re-check after the Docker hardening (27 Nov 2026, about 11:35 IST).** After the ledger volume, localhost-only port and ledger-directory ownership changes, the image was rebuilt and checked again: container healthy, demo-mode routes correct, running as `node`, no `.env` file in the image, port bound to 127.0.0.1, image about 928 MB. (Recorded in the working-session notes; the table above is the first run.)

**Freshness.** Both runs predate the Round 2 QA-gate fixes (27 Nov 2026) and every later UI fix, and both used the earlier localhost-only port and the folder-derived project name. On 30 Nov 2026 the compose file changed: default binding to all interfaces with the `NAMMAVAZHI_HOST_BIND` option, and `name: nammavazhi`. The current code has passed every local check (`npm run verify`), but neither it nor the new compose file has been run in Docker. A Docker volume from the earlier runs (`namma-vazhi-hackos_nammavazhi-usage`) may still exist; it holds only a credit estimate and is harmless. Leave it unless the owner removes it by name.

## Verification plan (owner approval required; NOT run)

Another local project (with its own database containers) uses the same Docker Desktop. When Docker Desktop was started for an earlier NammaVazhi build, it restarted that project's containers automatically, and one of them was later found in a restart loop. **Every step below is a Docker command and needs the owner's explicit go-ahead.** No step may restart Docker Desktop, change its settings or WSL, touch other containers, networks or volumes, or prune anything.

0. **Owner decision first.** Run this only if Docker Desktop is *already running* by the owner's choice and the owner accepts that Docker is in use. If Docker Desktop is not running, **stop**: starting it restarts other projects' containers. Use only `docker compose` commands run from this repository's folder; the fixed project name `nammavazhi` scopes them to this project.
1. Check that the host port is free (not a Docker command): `Get-NetTCPConnection -LocalPort 3300 -State Listen -ErrorAction SilentlyContinue` returns nothing.
2. Start from a clean shell in demo mode (no provider variables), on port 3300, localhost-only for the owner's check:
   ```powershell
   Remove-Item Env:NAMMAVAZHI_PROVIDER_MODE, Env:NAMMAVAZHI_SARVAM_API_KEY, Env:NAMMAVAZHI_REASONING_PROVIDER, Env:NAMMAVAZHI_REASONING_MODEL -ErrorAction SilentlyContinue
   $env:NAMMAVAZHI_HOST_PORT = "3300"; $env:NAMMAVAZHI_HOST_BIND = "127.0.0.1"
   docker compose build
   docker compose up -d
   docker compose ps        # only the "nammavazhi" service; wait for "(healthy)"
   ```
3. Check, without spending anything:
   - `Invoke-RestMethod http://127.0.0.1:3300/api/health` shows `"phase":"round-2"`, `"mode":"mock"`, and every provider `"source":"mock"`;
   - open `http://127.0.0.1:3300/?lang=ta` and run the demo journey once (the demo badge is on every screen);
   - `docker compose exec nammavazhi id` shows `uid=1000(node)`.
4. Optional, judging layout (all interfaces): `docker compose down`, then `Remove-Item Env:NAMMAVAZHI_HOST_BIND`, then `docker compose up -d`. Check that `http://127.0.0.1:3300/api/health` still answers, then `docker compose down` again.
5. Stop only this project: `docker compose down` (without `-v`, so the ledger volume is kept). Do not prune; a previous untagged image may remain and can be removed later by its id, only if the owner asks.
6. Record the results in the table above (date, image size, health output). This is what the judges' `docker compose up` will run.

## Cloud verification (GitHub Actions)

To check Docker Compose without starting Docker Desktop on the owner's computer (another local project depends on it), `.github/workflows/docker-verification.yml` runs the same steps on a temporary GitHub-hosted Linux runner (`ubuntu-24.04`, free for public repositories). It runs only when triggered manually (Actions → Docker verification → Run workflow), with read-only permissions and no secrets.

It validates the compose file, builds the image from the committed source, starts only NammaVazhi on `127.0.0.1:3300` in demo mode, and waits for the healthcheck. It then checks:

- the health endpoint reports demo mode;
- the Tamil Welcome page loads;
- the container runs as a non-root user, with no `.env` file in the image;
- an API-level demo journey (no browser): a simulated transcript, the demonstration tone, and rule-based teach-back verdicts for a wrong and a right answer.

Finally it removes the test project's container, network and volume on the runner. No provider is called.
