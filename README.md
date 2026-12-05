<div align="center">

# ☁️ Nimbuz CLI

**Projects, environments, apps and managed tools on [Nimbuz Cloud](https://nimbuz.tech) — straight from your terminal.**

[![npm version](https://img.shields.io/npm/v/@nimbuz-tech/cli?color=6d28d9&label=npm&logo=npm)](https://www.npmjs.com/package/@nimbuz-tech/cli)
[![npm downloads](https://img.shields.io/npm/dm/@nimbuz-tech/cli?color=6d28d9)](https://www.npmjs.com/package/@nimbuz-tech/cli)
[![CI](https://github.com/nimbuz-tech/nimbuz-cli/actions/workflows/ci.yml/badge.svg)](https://github.com/nimbuz-tech/nimbuz-cli/actions/workflows/ci.yml)
[![node](https://img.shields.io/node/v/@nimbuz-tech/cli?color=339933&logo=node.js&logoColor=white)](https://nodejs.org)
[![dependencies](https://img.shields.io/badge/dependencies-0-success)](package.json)
[![license](https://img.shields.io/npm/l/@nimbuz-tech/cli?color=blue)](LICENSE)

[Install](#-install) · [Quick start](#-quick-start) · [API keys](#-api-keys) · [Apps](#-apps) · [Tools](#-managed-tools) · [Logs & metrics](#-logs--metrics) · [Billing](#-billing) · [CI/CD](#-scripting--cicd) · [AI agents](#-for-ai-agents--llms) · [Full reference](docs/COMMANDS.md)

</div>

```bash
npm i -g @nimbuz-tech/cli

nimbuz login
nimbuz projects create shop-api                    # project + "production" environment
nimbuz tools install postgresql orders-db          # managed database
nimbuz apps create api --repo acme/shop-api --port 3000 --wait
```

---

## 🧭 How Nimbuz is organised

```text
Project  (shop-api)
 └─ Environment  (production, staging, …)   ← resource limits & quotas
     ├─ Apps   (api, web, worker …)          ← built from Git or an archive
     └─ Tools  (PostgreSQL, MongoDB, n8n …)  ← managed, one-command installs
```

Every app and tool lives in an **environment**, and every environment belongs to a **project**. The CLI mirrors this: pick a project and environment once with `nimbuz use`, then work with apps and tools.

## ✨ Why Nimbuz CLI

| | |
| --- | --- |
| 🚀 **One-command deploys** | `nimbuz deploy` creates the app if it is missing, rolls out changes if it exists, and waits until it is live. |
| 🗄️ **Managed tools in seconds** | Install PostgreSQL, MongoDB, n8n and more from the catalog, then resize, stop or start them. |
| 🌱 **Environments with guardrails** | Separate production and staging, each with its own CPU, memory and storage limits. |
| 🤖 **Built for scripts, CI and AI agents** | `--json` on stdout, progress on stderr, `--quiet` IDs, `--yes` for non-interactive runs, stable exit codes. |
| 🪶 **Zero dependencies** | Pure Node.js 18+. Installs in seconds. |
| 🔐 **Safe by default** | Scoped API keys, stored with mode `0600` and never printed in full, secrets redacted in `--debug` logs, confirmations on destructive actions. |

## 📦 Install

```bash
npm install -g @nimbuz-tech/cli      # installs the `nimbuz` command
```

Or run it without installing: `npx @nimbuz-tech/cli --help`. Requires **Node.js 18 or newer**.

## ⚡ Quick start

```bash
nimbuz login                         # paste an API key from the portal (Account Information → API Keys)
nimbuz projects create shop-api      # creates the project and a "production" environment
nimbuz init                          # writes nimbuz.json from your git remote / package.json
nimbuz deploy                        # create-or-update the app, then wait until it is live
nimbuz status                        # overview of the current environment
```

Run `nimbuz <command> --help` for every flag and example.

## 🔑 API keys

The CLI signs in with an account **API key** (`nmz_…`).

1. In the portal, open **Account Information → API Keys** and create a key.
2. Give it only what it needs: permissions per project, environment and action, an optional endpoint allow-list and an optional expiry. Keys can never manage users, policies, 2FA or other keys.
3. Save it with `nimbuz login`, which checks the key, finds your account ID and stores both in `~/.nimbuz-cli/config.json` (mode `0600`).

```bash
nimbuz login                                        # prompts for the key
echo "$NIMBUZ_API_KEY" | nimbuz login --api-key-stdin   # scripts: keeps the key out of shell history
nimbuz whoami                                       # masked key, account, profile and current context
nimbuz logout                                       # forget the saved key
```

`NIMBUZ_API_KEY` always wins over the saved key, so CI needs no login at all.

**Several accounts?** Use profiles: each keeps its own key, account and context.

```bash
nimbuz --profile client-a login
nimbuz --profile client-a apps list
nimbuz config profiles use client-a                 # make it the default
nimbuz config profiles list
```

---

## 📁 Projects

A project groups everything that belongs to one product or service.

| Command | What it does |
| --- | --- |
| `nimbuz projects list` | List projects (`ls`) |
| `nimbuz projects get [project]` | Show a project and its environments |
| `nimbuz projects create [name]` | Create a project and its first environment |
| `nimbuz projects update [project]` | Rename a project or change its description |
| `nimbuz projects delete [project]` | Delete an empty project (`rm`) |

```bash
nimbuz projects create shop-api -d "Backend for the web shop"
nimbuz projects create shop-api --env-name staging --region ap-south-1
nimbuz use shop-api production       # set the current project + environment
```

## 🌱 Environments

Environments (`production`, `staging`, `dev`…) isolate workloads and carry their own resource limits.

| Command | What it does |
| --- | --- |
| `nimbuz envs list` | List environments in the project |
| `nimbuz envs get [env]` | Show an environment with limits and quotas |
| `nimbuz envs create <name>` | Create an environment (`--use` to switch to it) |
| `nimbuz envs update [env]` | Rename, or set `--cpu`, `--memory`, `--storage`, `--ephemeral` limits |
| `nimbuz envs usage [env]` | Show remaining resource quota |
| `nimbuz envs delete [env]` | Delete an empty environment |

```bash
nimbuz envs create staging --use
nimbuz envs update production --cpu 4 --memory 8 --storage 20
nimbuz envs usage
```

### Choosing project and environment

The CLI resolves scope in this order:

1. `--project / -p` and `--env / -E` flags (name or ID)
2. `NIMBUZ_PROJECT` and `NIMBUZ_ENV` environment variables
3. the saved context from `nimbuz use <project> [environment]`
4. automatically when only one exists — or by asking you in an interactive terminal

Names match exactly, case-insensitively, or by a unique prefix (`nimbuz use sho` → `shop-api`).

## 🚀 Apps

Apps are built from Git (GitHub, GitLab, Bitbucket) or a local archive and run as containers.

| Command | What it does |
| --- | --- |
| `nimbuz apps list` | List apps in the environment |
| `nimbuz apps get <app>` | Show an app's configuration |
| `nimbuz apps create [name]` | Create an app from Git or an archive |
| `nimbuz apps update <app>` | Change settings — instance, replicas, autoscale, port… (`scale`) |
| `nimbuz apps redeploy <app>` | Rebuild and redeploy from source |
| `nimbuz apps start \| stop \| restart <app>` | Lifecycle control |
| `nimbuz apps status [app] --watch` | Live rollout and pod status |
| `nimbuz apps releases <app>` | Build / release history |
| `nimbuz apps cancel <app>` | Cancel a running build |
| `nimbuz apps open <app>` | Open the app in a browser |
| `nimbuz apps env list \| set \| unset` | Environment variables |
| `nimbuz apps secrets list \| set \| unset` | Secret variables |
| `nimbuz apps delete <app>` | Delete an app |

```bash
# From Git (owner/repo is GitHub shorthand)
nimbuz apps create shop-api --repo acme/shop-api -b main --port 3000 \
  -i small.m --health /health -e NODE_ENV=production --secret-file .env.secrets --wait

# From a local archive
nimbuz apps create site --archive ./dist.zip --port 80

# Scale and configure (only what you pass is sent)
nimbuz apps update shop-api --instance medium.m --replicas 2
nimbuz apps scale shop-api --autoscale 2:6
nimbuz apps env set shop-api LOG_LEVEL=info --wait
nimbuz apps secrets set shop-api --from-file .env.production
nimbuz apps redeploy shop-api --branch release/2.0 --wait
nimbuz logs shop-api -f
```

### `nimbuz.json` manifest

`nimbuz init` writes this file; `nimbuz deploy` reads it, creates the app if missing, and otherwise rolls out the changes.

```json
{
  "name": "shop-api",
  "project": "shop-api",
  "environment": "production",
  "source": { "repo": "https://github.com/acme/shop-api.git", "branch": "main", "dockerfile": "Dockerfile", "dir": "", "autoDeploy": false },
  "build": { "install": "npm ci", "build": "npm run build", "start": "npm start" },
  "instance": "small.m",
  "replicas": 1,
  "autoscale": { "min": 1, "max": 4 },
  "port": 3000,
  "health": "/health",
  "storage": "1Gi",
  "vars": { "NODE_ENV": "production" },
  "secrets": { "DATABASE_URL": "${DATABASE_URL}" },
  "configFile": { "from": "./config/app.yaml", "path": "/app/config/app.yaml" }
}
```

Values written as `${VAR}` (or `${VAR:-default}`) are read from your shell, so secrets never need to be committed. Flags override the manifest. Use `-f` for another file: `nimbuz deploy -f deploy/prod.json --env production`.

## 🗄️ Managed tools

Databases and services from the Nimbuz catalog — PostgreSQL, MongoDB, n8n and more — installed and operated for you.

| Command | What it does |
| --- | --- |
| `nimbuz tools catalog [tool]` | Browse installable tools and their settings |
| `nimbuz tools list` | List installed tools |
| `nimbuz tools get <tool>` | Show connection details and values |
| `nimbuz tools install <chart> [name]` | Install a tool (`--set key=value`, `--instance`, `--public`) |
| `nimbuz tools update <tool>` | Change values or visibility |
| `nimbuz tools resize <tool> <instance>` | Change the instance size |
| `nimbuz tools start \| stop <tool>` | Lifecycle control |
| `nimbuz tools delete <tool>` | Uninstall a tool **and delete its data** |

```bash
nimbuz tools catalog postgresql
nimbuz tools install postgresql orders-db --set auth.postgresPassword=change-me
nimbuz tools install mongodb catalog --set mongodb.persistence.size=2Gi --public
nimbuz tools get orders-db           # host, port, credentials
nimbuz tools resize orders-db small.r
```

## 🌐 Domains

Every app can get a public `*.nimbuz` host, plus up to five custom domains with automatic certificates.

| Command | What it does |
| --- | --- |
| `nimbuz domains list [app]` | List public endpoints, or an app's domains with DNS and certificate status |
| `nimbuz domains expose <app>` | Give an app a public host |
| `nimbuz domains add <app> <host>` | Attach a custom domain and print the DNS records to create |
| `nimbuz domains verify <app> [host]` | Re-check DNS now |
| `nimbuz domains remove <app> <host>` | Detach a custom domain |
| `nimbuz domains unexpose <app>` | Remove the public host (`--all` also removes custom domains) |

```bash
nimbuz domains expose shop-api
nimbuz domains add shop-api shop.acme.com    # then create the DNS records it prints
nimbuz domains verify shop-api
```

## 📜 Logs & metrics

```bash
nimbuz logs shop-api                         # last 15 minutes
nimbuz logs shop-api -f --grep error         # follow, only matching lines
nimbuz logs shop-api --since 24h --all > shop-api.log
nimbuz logs shop-api --build                 # build logs of the latest release
nimbuz logs orders-db --since 1h             # managed tools work too

nimbuz metrics app shop-api --since 6h       # CPU, memory and storage against limits
nimbuz metrics app shop-api --live
nimbuz metrics env                           # the whole environment
```

`nimbuz apps status shop-api --watch` shows a rollout live, and `nimbuz status` gives an overview of the environment.

## 💳 Billing

| Command | What it does |
| --- | --- |
| `nimbuz billing usage` | Month-to-date cost (`--group-by project\|environment\|deployment`) |
| `nimbuz billing forecast` | Projected cost at the end of the cycle |
| `nimbuz billing explorer` | Cost by service over a date range |
| `nimbuz billing invoices` / `invoice <id>` / `download <id>` | Invoices, line items and PDFs |
| `nimbuz billing credits` / `limits` | Available credit and account limits |
| `nimbuz billing budget set --monthly 200 --daily 10` | Spending budget, with `billing alerts add` for e-mail alerts |
| `nimbuz billing pricing [filter]` | Instance types and hourly prices (no login needed) |

## 🪄 AI model endpoints

Create OpenAI-compatible endpoints for hosted models, with their own keys and rate limits.

```bash
nimbuz ai models                                    # available models and prices
nimbuz ai create chatbot --model nimbuz-gpt-oss-20b # prints the endpoint key once
nimbuz ai usage chatbot
nimbuz ai rate-limit chatbot 60                     # requests per minute
nimbuz ai rotate-key chatbot
```

---

## 🤖 Scripting & CI/CD

| Flag | Effect |
| --- | --- |
| `--json` | Machine-readable JSON on **stdout**; progress and spinners go to **stderr**. |
| `-q, --quiet` | Print only names/IDs — `nimbuz apps ls -q \| xargs -n1 nimbuz apps restart` |
| `-y, --yes` | Skip confirmations. Without a TTY, destructive commands require it. |

The CLI authenticates with an account **API key** (`nmz_…`), created in the portal under Account Information → API keys. A key can only reach the projects, environments and actions its permissions grant. Set `NIMBUZ_API_KEY` for non-interactive use, or save it once with `echo "$NIMBUZ_API_KEY" | nimbuz login --api-key-stdin`.

### GitHub Actions

```yaml
- uses: actions/setup-node@v7
  with: { node-version: 24 }
- run: npx @nimbuz-tech/cli deploy --env production --yes
  env:
    NIMBUZ_API_KEY: ${{ secrets.NIMBUZ_API_KEY }}
    DATABASE_URL: ${{ secrets.DATABASE_URL }}
```

### Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Success |
| `1` | Error |
| `2` | Usage error (bad flag or argument) |
| `4` | No API key, or the key is invalid, expired or revoked |
| `5` | Not found |
| `130` | Cancelled |

### Environment variables

| Variable | Purpose |
| --- | --- |
| `NIMBUZ_API_KEY` | API key (overrides the one saved by `nimbuz login`) |
| `NIMBUZ_ACCOUNT_ID` | Account ID for billing commands (normally saved by `nimbuz login`) |
| `NIMBUZ_PROJECT` / `NIMBUZ_ENV` | Default project / environment (`NIMBUZ_ENVIRONMENT` also works) |
| `NIMBUZ_PROFILE` | Config profile (separate accounts side by side) |
| `NIMBUZ_CONFIG_DIR` | Config directory (default `~/.nimbuz-cli`) |
| `NIMBUZ_API_URL` | API base URL (default `https://api.nimbuz.tech`) |
| `NIMBUZ_TIMEOUT_MS` | HTTP timeout per request in milliseconds (default `60000`) |
| `NIMBUZ_DEBUG` | Same as `--debug`: logs HTTP calls (secrets redacted) |
| `NO_COLOR` / `FORCE_COLOR` | Color control |

## 🧠 For AI agents & LLMs

**Using Claude, Cursor or VS Code?** The [Nimbuz MCP server](https://github.com/nimbuz-tech/nimbuz-mcp) gives AI agents the same powers as typed tools, and reuses the key saved by `nimbuz login`:

```bash
claude mcp add nimbuz -- npx -y @nimbuz-tech/mcp
```

To drive the CLI itself from an agent or script:

- **[`llms.txt`](llms.txt)** — compact, structured summary following the [llms.txt](https://llmstxt.org) convention.
- **[`AGENTS.md`](AGENTS.md)** — how to drive the CLI non-interactively and how to work on this codebase.
- **[`docs/COMMANDS.md`](docs/COMMANDS.md)** — full command reference, generated from source.

Rules of thumb: always pass `--json` and `--yes`, set `NIMBUZ_API_KEY`, select scope with `-p/-E`, and branch on exit codes.

## 🩺 Troubleshooting

Start with `nimbuz whoami`: it shows the key in use (masked), the account, the profile and the current project and environment. Add `--debug` to any command to see its HTTP calls (secrets redacted).

| Problem | What to do |
| --- | --- |
| `No API key` (exit code 4) | Run `nimbuz login`, or set `NIMBUZ_API_KEY`. |
| `INVALID_API_KEY` | The key is wrong, expired or revoked, or belongs to another Nimbuz environment. Create a new key and log in again. |
| HTTP 403 / no permission | The key has no permission for that project, environment or action. An account admin can grant it under *API Keys → Permissions*. |
| `API_KEY_ENDPOINT_NOT_ALLOWED` | The key's endpoint allow-list doesn't include this command. Widen it in the portal. |
| `API_KEY_RATE_LIMITED` | Too many requests with one key. Wait a minute and retry. |
| Asked to choose a project or environment | Pass `-p` / `-E`, set `NIMBUZ_PROJECT` / `NIMBUZ_ENV`, or run `nimbuz use`. In CI there is no prompt, so always pass them. |
| A destructive command fails in CI | Without a terminal, `delete` and similar commands need `--yes`. |
| Billing commands can't find the account | Run `nimbuz login --account <id>` or set `NIMBUZ_ACCOUNT_ID`. |

## 🛠️ Development

```text
bin/nimbuz.js          entry point
src/cli.js             command tree, dispatch, error reporting
src/core/              args parser, registry/help, HTTP client, config/profiles, context resolution, output
src/lib/               deployment spec builder (flags + manifest → API body), rollout watcher
src/commands/          one module per command group
scripts/gen-docs.js    generates docs/COMMANDS.md from the registry
test/                  unit tests + end-to-end tests against a mock API
```

```bash
git clone https://github.com/nimbuz-tech/nimbuz-cli.git && cd nimbuz-cli
npm link          # puts `nimbuz` on your PATH from this checkout
npm test          # unit + e2e tests (node:test, no dependencies)
npm run docs      # regenerate docs/COMMANDS.md after changing commands
```

Contributions are welcome — please open an issue or pull request, and see [`AGENTS.md`](AGENTS.md) for conventions and how releases work. To report a security problem privately, see [SECURITY.md](SECURITY.md).

## 📄 License

[MIT](LICENSE) © Nimbuz

<div align="center">
<sub>Made with ☁️ by the <a href="https://nimbuz.tech">Nimbuz</a> team · <a href="https://docs.nimbuz.tech">Docs</a></sub>
</div>
