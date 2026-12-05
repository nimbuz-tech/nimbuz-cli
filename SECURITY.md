# Security

## Reporting a vulnerability

Please report security problems privately, not in public issues: use **[Report a vulnerability](https://github.com/nimbuz-tech/nimbuz-cli/security/advisories/new)** on this repository's Security tab. Include what you found, how to reproduce it, and which version you used (`nimbuz --version`). We'll reply as soon as we can and credit you in the fix if you wish.

Only the latest release receives fixes.

## How the CLI handles your key and data

- **API key storage.** `nimbuz login` saves the key in `~/.nimbuz-cli/config.json` (or `NIMBUZ_CONFIG_DIR`). The file is written with mode `0600` and its folder with `0700`, so only your user can read them. `NIMBUZ_API_KEY` can be used instead, without saving anything.
- **Keep the key out of shell history.** Prefer `nimbuz login --api-key-stdin` or `NIMBUZ_API_KEY` over `--api-key nmz_…`.
- **Where it connects.** Only to the Nimbuz API (`https://api.nimbuz.tech`, or the configured API URL), which receives the key in the `X-API-Key` header. Two downloads/uploads go to short-lived pre-signed URLs handed out by the API, without the key: invoice PDFs and source archives for deployments. There is no telemetry.
- **Masked output.** The key is only ever shown masked (`nmz_<id>_…`). Secret values of apps and tools are masked unless you pass `--reveal`.
- **Debug output.** `--debug` (or `NIMBUZ_DEBUG`) logs HTTP calls to stderr without headers, and with passwords, tokens and keys in request bodies masked.
- **Least privilege.** The CLI can do no more than the key's permissions in the portal allow. For CI, create a dedicated key with only the projects, environments and actions the pipeline needs.
- **Verifiable releases.** npm releases are built and published by GitHub Actions with [provenance](https://docs.npmjs.com/generating-provenance-statements), so you can check each version came from this repository.
