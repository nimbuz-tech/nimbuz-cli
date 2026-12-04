import { c } from "../core/colors.js";
import { configPath, resolveApiUrl } from "../core/config.js";
import { CliError, UsageError } from "../core/errors.js";
import { ApiClient, isApiKey, maskApiKey, unwrap } from "../core/http.js";
import { asArray, readStdin } from "../core/util.js";

const loginFlags = [
  { name: "api-key", type: "string", placeholder: "nmz_…", desc: "API key to save (prefer --api-key-stdin or NIMBUZ_API_KEY: flags end up in shell history)" },
  { name: "api-key-stdin", type: "boolean", desc: "Read the API key from stdin" },
  { name: "account", type: "string", placeholder: "id", desc: "Account ID, if it cannot be read from your projects" }
];

/**
 * Finds the key's account ID: the costs API scopes a call without `account_id` to the caller's
 * own account and echoes it back. Best effort — a key without billing access returns undefined.
 */
async function discoverAccountId(api) {
  try {
    const body = await api.get("pricing/v1/costs/mtd", { query: { group_by: "project" } });
    return body?.data?.scope?.account_id ?? body?.scope?.account_id;
  } catch {
    return undefined;
  }
}

async function readKey(ctx) {
  const { flags } = ctx;
  if (flags.apiKeyStdin) return (await readStdin()).trim();
  if (flags.apiKey) return flags.apiKey === "-" ? (await readStdin()).trim() : flags.apiKey.trim();
  if (process.env.NIMBUZ_API_KEY) return process.env.NIMBUZ_API_KEY.trim();
  if (!ctx.prompt.isInteractive()) {
    throw new UsageError("No API key given.", { hint: "Pass --api-key-stdin, set NIMBUZ_API_KEY, or run `nimbuz login` in a terminal." });
  }
  ctx.out.info(`Create an API key in the portal: ${ctx.portalUrl} → Account Information → API keys.`);
  return (await ctx.prompt.password("API key:")).trim();
}

async function login(ctx) {
  const { flags } = ctx;
  const apiUrl = resolveApiUrl(flags.apiUrl) || ctx.apiUrl;
  const key = await readKey(ctx);
  if (!isApiKey(key)) {
    throw new UsageError("That does not look like a Nimbuz API key.", { hint: "API keys start with `nmz_`. Copy the full key shown when it was created." });
  }

  const api = new ApiClient({ baseUrl: apiUrl, apiKey: key, debug: flags.debug });
  await ctx.out.spin("Verifying API key", api.get("project/v1/projects"));
  const accountId = flags.account || (await discoverAccountId(api));

  const previous = ctx.config.profile;
  const changedTarget = (previous.apiUrl && previous.apiUrl !== apiUrl) || (previous.accountId && accountId && previous.accountId !== accountId);
  ctx.config.set("token", undefined);
  ctx.config.set("username", undefined);
  ctx.config.update({ apiKey: key, accountId, apiUrl, updatedAt: new Date().toISOString() });
  if (changedTarget) {
    ctx.config.set("project", undefined);
    ctx.config.set("environment", undefined);
  }
  await ctx.config.save();

  ctx.out.success(`API key ${c.bold(maskApiKey(key))} saved${accountId ? c.dim(` (account ${accountId})`) : ""}.`);
  if (!accountId) ctx.out.hint("Could not read your account ID (this key may have no billing access). Billing commands need it: re-run with --account <id>.");
  if (!ctx.config.get("project")) ctx.out.hint("Next: `nimbuz projects list`, then `nimbuz use <project> [environment]`.");
}

async function logout(ctx) {
  const had = Boolean(ctx.config.get("apiKey") || ctx.config.get("token"));
  for (const key of ["apiKey", "token", "accountId", "updatedAt"]) ctx.config.set(key, undefined);
  await ctx.config.save();
  const where = ctx.config.profileName !== "default" ? ` from profile ${ctx.config.profileName}` : "";
  if (had) ctx.out.success(`API key removed${where}.`);
  else ctx.out.info("No API key was saved.");
  if (process.env.NIMBUZ_API_KEY) ctx.out.warn("NIMBUZ_API_KEY is still set in your environment.");
}

async function status(ctx) {
  const key = ctx.config.apiKey();
  const data = {
    loggedIn: Boolean(key),
    profile: ctx.config.profileName,
    apiUrl: ctx.apiUrl,
    apiKey: key ? maskApiKey(key) : null,
    keySource: process.env.NIMBUZ_API_KEY ? "NIMBUZ_API_KEY" : key ? configPath() : null,
    accountId: ctx.accountId ?? null,
    project: ctx.config.get("project")?.name,
    environment: ctx.config.get("environment")?.name
  };
  ctx.out.result(data, () => {
    if (!key) {
      ctx.out.write(`${c.yellow("○")} No API key. Run ${c.cmd("nimbuz login")} or set NIMBUZ_API_KEY.`);
      if (ctx.config.get("token")) ctx.out.hint("Password sessions are no longer supported — log in again with an API key.");
      return;
    }
    ctx.out.kv([
      ["Status", c.green("● API key set")],
      ["API key", data.apiKey],
      ["Account ID", data.accountId ?? c.dim("unknown — run `nimbuz login --account <id>`")],
      ["API", data.apiUrl],
      ["Profile", data.profile],
      ["Context", data.project ? `${data.project}${data.environment ? ` / ${data.environment}` : ""}` : c.dim("none — run `nimbuz use`")],
      ["Key from", data.keySource]
    ]);
  });
}

async function verify(ctx) {
  if (!ctx.config.apiKey()) throw new CliError("No API key.", { exitCode: 4, hint: "Run `nimbuz login`." });
  const projects = asArray(unwrap(await ctx.out.spin("Checking API key", ctx.api.get("project/v1/projects"))), "projects");
  ctx.out.result({ valid: true, projects: projects.length }, () =>
    ctx.out.success(`API key works — it can see ${projects.length} project${projects.length === 1 ? "" : "s"}.`)
  );
}

export const loginCommand = {
  name: "login",
  summary: "Save an API key",
  category: "Getting started",
  description:
    "Verify an account API key and save it locally. Create keys in the portal under Account Information → API keys; " +
    "a key can only do what its permissions allow. In CI, set NIMBUZ_API_KEY instead of logging in.",
  flags: loginFlags,
  examples: [
    "nimbuz login",
    "echo \"$NIMBUZ_API_KEY\" | nimbuz login --api-key-stdin",
    "# CI: no login needed",
    "NIMBUZ_API_KEY=nmz_… nimbuz apps list -p shop -E production --json"
  ],
  run: login
};

export const logoutCommand = {
  name: "logout",
  summary: "Remove the saved API key",
  category: "Getting started",
  run: logout
};

export const whoamiCommand = {
  name: "whoami",
  summary: "Show the API key in use and the current context",
  category: "Getting started",
  run: status
};

export const authCommand = {
  name: "auth",
  summary: "Manage the saved API key",
  category: "Account",
  commands: [
    { ...loginCommand, category: undefined },
    { ...logoutCommand, category: undefined },
    { name: "status", summary: "Show which API key is in use", run: status },
    { name: "verify", summary: "Check that the API key works", run: verify }
  ]
};
