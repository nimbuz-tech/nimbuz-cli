# Changelog

All notable changes to `@nimbuz-tech/cli` are documented here. This project follows [Semantic Versioning](https://semver.org).

## 2.0.2 — 2026-12-05

Documentation release; no changes to the CLI itself.

- README: new sections for API keys and profiles, domains, logs & metrics, billing, AI model endpoints and troubleshooting; links the Nimbuz MCP server; documents `NIMBUZ_API_URL` and `NIMBUZ_TIMEOUT_MS`.
- New `SECURITY.md`: private vulnerability reporting and how the CLI handles your key and data.

## 2.0.1 — 2026-12-05

- Releases are now published from GitHub Actions with npm trusted publishing, so each version carries a provenance attestation. No changes to the CLI itself.

## 2.0.0 — 2026-12-05

- **Breaking:** the CLI now authenticates with account API keys instead of username/password. `nimbuz login` asks for (or reads `--api-key-stdin`) an `nmz_…` key, checks it, and saves it with the account ID; `NIMBUZ_API_KEY` replaces `NIMBUZ_TOKEN`. Keys are sent as `X-API-Key` and only ever shown masked.
- Removed: password/2FA login, `auth token`, `auth 2fa`, `auth change-password`, `auth forgot-password`, `team` and `support` (API keys cannot call user, policy, MFA or support-ticket endpoints — manage those in the portal). Added `auth verify`.
- Clearer errors for invalid/revoked keys, missing key permissions, endpoint allow-lists and rate limits.
- Fix: `nimbuz apps releases`, `nimbuz apps cancel`, and `nimbuz logs --build` / `--release` found no releases, because the API reads `deploymentId` from the query string. Releases are now fetched with `?deploymentId=` and a page size.
- Fix: `nimbuz billing limits` returned 404; it now calls `/user/v1/accountLimits/<accountId>`.

## 1.0.1 — 2026-11-19

- Published as `@nimbuz-tech/cli`.
- README, `llms.txt` and the command reference now focus on projects, environments, apps and managed tools.

## 1.0.0 — 2026-11-19

First public release on npm as `@nimbuz-tech/cli`.

- Full coverage of the Nimbuz Cloud portal: projects, environments, apps, managed tools, domains, AI endpoints, logs, metrics, billing, team and support.
- `nimbuz init` / `nimbuz deploy` with the `nimbuz.json` manifest and `${VAR}` interpolation.
- Scripting-friendly output: `--json`, `--quiet`, `--yes`, stable exit codes.
- Profiles and `NIMBUZ_TOKEN` for CI.
- Zero runtime dependencies; Node.js 18+.
