import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";

import { fakeApiKey, mockApi, run, tempConfigDir } from "./helpers.js";

const PROJECT = { id: "3f9b2c1e-8a4d-4f6e-9b0a-1c2d3e4f5a6b", name: "shop", description: "Web shop" };
const ENV = { id: "env-k3x9q2m7", name: "production", region: "ap-south-1" };
const APP = {
  id: "7c1d0000-0000-4000-8000-000000000001",
  name: "shop-api",
  status: "SUCCESS",
  application: { instanceType: "small.m", replicas: 1 },
  network: { port: 3000, appIngressDomain: "shop-api.dev.lb.nimbuz.tech" },
  sourceCode: { type: "vcs", gitUrl: "https://github.com/acme/shop-api.git -b main" },
  environment: { NODE_ENV: "production" },
  secret: { DB: "postgres://x" }
};

let api;
let configDir;
const apiKey = fakeApiKey();

before(async () => {
  api = await mockApi({
    // Like api-gateway: only a known X-API-Key gets through.
    "GET /project/v1/projects": ({ headers }) =>
      headers["x-api-key"] === apiKey
        ? { status: "Success", data: [PROJECT, { id: "11111111-1111-4111-8111-111111111111", name: "blog" }] }
        : [401, { status: "error", data: { errorCode: "INVALID_API_KEY", errorMessage: "Invalid, expired or revoked API key" } }],
    "GET /project/v1/environments": ({ query }) => ({ status: "Success", data: query.id ? { ...ENV, cpuMaxUserLimit: 2, cpuMaxPlatformLimit: 4 } : [ENV] }),
    "GET /deployment/v1/deployments/list": { status: "success", data: [APP] },
    "GET /deployment/v1/deployments": { status: "success", data: APP },
    "POST /deployment/v1/deployments": ({ body }) => [201, { status: "success", data: { ...APP, id: "new-id", name: body.name, status: "Pending" } }],
    [`PUT /deployment/v1/deployments/${APP.id}`]: { status: "success", data: APP },
    "POST /logs/v1/logs": ({ body }) => ({
      status: "success",
      // Like the real service: newest first.
      data: { page: body.page, totalPages: 2, logs: body.page === 1 ? ["2026-11-05T10:02:00Z ok", "2026-11-05T10:01:00Z ERROR db down"] : ["2026-11-05T10:00:00Z boot"] }
    }),
    // Like the real service: deploymentId comes from the query string (not the path),
    // results are newest first and paginated.
    [`GET /deployment/v1/deployments/${APP.id}/releases`]: ({ query }) => {
      const all = query.deploymentId === APP.id
        ? [
            { id: "rel-2", status: "FAILED", jobName: "bj-shop-api-2", createdAt: "2026-11-02T10:00:00Z" },
            { id: "rel-1", status: "SUCCESS", jobName: "bj-shop-api-1", createdAt: "2026-11-01T10:00:00Z" }
          ]
        : [];
      const limit = Number(query.limit) || 10;
      return { status: "success", data: { releases: all.slice(0, limit), pagination: { page: 1, limit, total: all.length, totalPages: Math.ceil(all.length / limit) } } };
    },
    // Like pricing-be: without account_id the call is scoped to the caller's account.
    "GET /pricing/v1/costs/mtd": ({ query }) => ({ success: true, data: { scope: { account_id: query.account_id || "acct-1" }, group_by: query.group_by, rows: [] } }),
    "GET /user/v1/accountLimits/acct-1": { status: "success", data: { max_projects: 3, max_environments: 9, max_env_per_project: 3 } },
    "GET /pricing/v1/public/pricing-catalog": { success: true, data: [{ instanceType: "small.m", cpuVcpu: 1, memoryGb: 2, instanceHourRate: 0.02, currency: "USD" }] },
    "GET /pricing/v1/invoices": { success: true, data: { data: [{ id: "inv-1", period: "2026-10", total: 12.5, currency: "USD", status: "paid" }], total: 1 } }
  });
  configDir = await tempConfigDir();
});

after(() => api.close());

const env = () => ({ NIMBUZ_CONFIG_DIR: configDir, NIMBUZ_API_URL: api.url });

test("login verifies and saves the API key and account id", async () => {
  const malformed = await run(["login", "--api-key-stdin"], { env: env(), input: "not-a-key\n" });
  assert.equal(malformed.code, 2);
  assert.match(malformed.stderr, /nmz_/);

  const bad = await run(["login", "--api-key-stdin"], { env: env(), input: `${fakeApiKey("ffffffffffff")}\n` });
  assert.equal(bad.code, 4);
  assert.match(bad.stderr, /Invalid, expired or revoked API key/);

  const ok = await run(["login", "--api-key-stdin"], { env: env(), input: `${apiKey}\n` });
  assert.equal(ok.code, 0, ok.stderr);
  assert.match(ok.stderr, /API key nmz_0123456789ab_… saved \(account acct-1\)/);
  assert.doesNotMatch(ok.stderr + ok.stdout, /AAAAAAAA/);
  const saved = JSON.parse(await readFile(path.join(configDir, "config.json"), "utf8"));
  assert.equal(saved.profiles.default.apiKey, apiKey);
  assert.equal(saved.profiles.default.accountId, "acct-1");
});

test("whoami --json shows the masked key and account", async () => {
  const result = await run(["whoami", "--json"], { env: env() });
  const data = JSON.parse(result.stdout);
  assert.equal(data.loggedIn, true);
  assert.equal(data.accountId, "acct-1");
  assert.equal(data.apiKey, "nmz_0123456789ab_…");
});

test("NIMBUZ_API_KEY works without logging in", async () => {
  const dir = await tempConfigDir();
  const result = await run(["projects", "list", "--json"], { env: { NIMBUZ_CONFIG_DIR: dir, NIMBUZ_API_URL: api.url, NIMBUZ_API_KEY: apiKey } });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).length, 2);
  const none = await run(["projects", "list"], { env: { NIMBUZ_CONFIG_DIR: dir, NIMBUZ_API_URL: api.url } });
  assert.equal(none.code, 4);
  assert.match(none.stderr, /nimbuz login/);
});

test("use resolves names and remembers the context", async () => {
  const result = await run(["use", "sho"], { env: env() });
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stderr, /Now using shop \/ production/);
  const ambiguous = await run(["use", "nope"], { env: env() });
  assert.equal(ambiguous.code, 5);
  assert.match(ambiguous.stderr, /Available: shop, blog/);
});

test("apps list uses the saved context and sends the API key", async () => {
  const result = await run(["apps", "ls", "--json"], { env: env() });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout)[0].name, "shop-api");
  const request = api.find("GET", "/deployment/v1/deployments/list").at(-1);
  assert.deepEqual(request.query, { projectId: PROJECT.id, environmentId: ENV.id });
  assert.equal(request.headers["x-api-key"], apiKey);
  assert.equal(request.headers.authorization, undefined);
});

test("apps create builds the documented request body", async () => {
  const result = await run(["apps", "create", "web-shop", "--repo", "acme/web", "-b", "dev", "--port", "8080", "-e", "A=1", "-s", "S=2", "--autoscale", "1:3", "--json"], { env: env() });
  assert.equal(result.code, 0, result.stderr);
  const { body } = api.find("POST", "/deployment/v1/deployments").at(-1);
  assert.deepEqual(body, {
    name: "web-shop",
    projectId: PROJECT.id,
    environmentId: ENV.id,
    sourceCode: { type: "vcs", gitUrl: "https://github.com/acme/web.git -b dev", vcsAutoDeploy: false, folderPath: "", dockerFileName: "" },
    application: { instanceType: "small.m" },
    network: { port: 8080 },
    config: { name: "", path: "", data: "" },
    hpa: { hpaEnabled: true, hpaMinReplicas: 1, hpaMaxReplicas: 3 },
    environment: { A: "1" },
    secret: { S: "2" }
  });
});

test("apps env set merges with existing variables", async () => {
  const result = await run(["apps", "env", "set", "shop-api", "LOG=debug"], { env: env() });
  assert.equal(result.code, 0, result.stderr);
  const { body } = api.find("PUT", `/deployment/v1/deployments/${APP.id}`).at(-1);
  assert.deepEqual(body, { projectId: PROJECT.id, environmentId: ENV.id, environment: { NODE_ENV: "production", LOG: "debug" } });
});

test("apps stop sends the pause action; delete requires --yes without a TTY", async () => {
  const stop = await run(["apps", "stop", "shop-api"], { env: env() });
  assert.equal(stop.code, 0, stop.stderr);
  assert.equal(api.find("PUT", `/deployment/v1/deployments/${APP.id}`).at(-1).body.action, "pause");
  const del = await run(["apps", "delete", "shop-api"], { env: env() });
  assert.equal(del.code, 2);
  assert.match(del.stderr, /--yes/);
});

test("deploy updates an existing app from nimbuz.json", async () => {
  const dir = await tempConfigDir();
  await writeFile(path.join(dir, "nimbuz.json"), JSON.stringify({ name: "shop-api", instance: "medium.m", vars: { FEATURE: "on" } }));
  const result = await run(["deploy", "--no-wait"], { env: env(), cwd: dir });
  assert.equal(result.code, 0, result.stderr);
  const { body } = api.find("PUT", `/deployment/v1/deployments/${APP.id}`).at(-1);
  assert.equal(body.application.instanceType, "medium.m");
  assert.deepEqual(body.environment, { NODE_ENV: "production", FEATURE: "on" });
  assert.equal(body.sourceCode.gitUrl, APP.sourceCode.gitUrl);
});

test("logs --all prints every page oldest to newest", async () => {
  const result = await run(["logs", "shop-api", "--all"], { env: env() });
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split("\n"), ["2026-11-05T10:00:00Z boot", "2026-11-05T10:01:00Z ERROR db down", "2026-11-05T10:02:00Z ok"]);
});

test("logs fetches the tail across pages", async () => {
  const result = await run(["logs", "shop-api", "-n", "2", "--since", "1h"], { env: env() });
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split("\n"), ["2026-11-05T10:01:00Z ERROR db down", "2026-11-05T10:02:00Z ok"]);
  const request = api.find("POST", "/logs/v1/logs").at(-1);
  assert.equal(request.body.timeRange, "1h");
  assert.equal(request.body.logType, "application");
});

test("apps releases and logs --build send deploymentId in the query string", async () => {
  const list = await run(["apps", "releases", "shop-api", "--json"], { env: env() });
  assert.equal(list.code, 0, list.stderr);
  assert.deepEqual(JSON.parse(list.stdout).map((r) => r.id), ["rel-2", "rel-1"]);
  const request = api.find("GET", `/deployment/v1/deployments/${APP.id}/releases`).at(-1);
  assert.equal(request.query.deploymentId, APP.id);
  assert.equal(request.query.limit, "20");

  const build = await run(["logs", "shop-api", "--build"], { env: env() });
  assert.equal(build.code, 0, build.stderr);
  assert.equal(api.find("GET", `/deployment/v1/deployments/${APP.id}/releases`).at(-1).query.limit, "1");
  const logs = api.find("POST", "/logs/v1/logs").at(-1);
  assert.equal(logs.body.logType, "job");
  assert.equal(logs.body.name, "bj-shop-api-2");

  const older = await run(["logs", "shop-api", "--release", "rel-1"], { env: env() });
  assert.equal(older.code, 0, older.stderr);
  assert.equal(api.find("POST", "/logs/v1/logs").at(-1).body.name, "bj-shop-api-1");
});

test("billing limits uses /user/v1/accountLimits/<accountId>", async () => {
  const result = await run(["billing", "limits", "--json"], { env: env() });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).max_projects, 3);
  assert.equal(api.find("GET", "/user/v1/accountLimits/acct-1").length, 1);
});

test("billing: public pricing without auth, invoices with the account id", async () => {
  const pricing = await run(["billing", "pricing", "--json"], { env: { ...env(), NIMBUZ_CONFIG_DIR: await tempConfigDir() } });
  assert.equal(pricing.code, 0, pricing.stderr);
  assert.equal(api.find("GET", "/pricing/v1/public/pricing-catalog").at(-1).headers.authorization, undefined);
  const invoices = await run(["billing", "invoices", "--json"], { env: env() });
  assert.equal(JSON.parse(invoices.stdout)[0].id, "inv-1");
  assert.equal(api.find("GET", "/pricing/v1/invoices").at(-1).query.account_id, "acct-1");
});

test("api command fills context placeholders", async () => {
  const result = await run(["api", "/deployment/v1/deployments/list", "-Q", "projectId={projectId}", "-Q", "environmentId={environmentId}"], { env: env() });
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(api.find("GET", "/deployment/v1/deployments/list").at(-1).query, { projectId: PROJECT.id, environmentId: ENV.id });
});

test("API key errors map to exit codes with hints", async () => {
  const gateway = await mockApi({
    "GET /project/v1/projects": [401, { status: "error", data: { errorCode: "INVALID_API_KEY", errorMessage: "Invalid, expired or revoked API key" } }],
    "GET /project/v1/environments": [403, { status: "error", data: { errorCode: "API_KEY_ENDPOINT_NOT_ALLOWED", errorMessage: "This API key is not allowed to call this endpoint" } }]
  });
  const expired = await run(["projects", "list"], { env: { ...env(), NIMBUZ_API_URL: gateway.url } });
  assert.equal(expired.code, 4);
  assert.match(expired.stderr, /revoked API key/);
  assert.match(expired.stderr, /nimbuz login/);
  const denied = await run(["envs", "list", "-p", PROJECT.id], { env: { ...env(), NIMBUZ_API_URL: gateway.url } });
  await gateway.close();
  assert.equal(denied.code, 1);
  assert.match(denied.stderr, /allow-list/);
});

test("old password sessions are not used", async () => {
  const dir = await tempConfigDir();
  await writeFile(path.join(dir, "config.json"), JSON.stringify({ accessToken: "old.jwt.token" }));
  const result = await run(["auth", "status", "--json"], { env: { NIMBUZ_CONFIG_DIR: dir } });
  const data = JSON.parse(result.stdout);
  assert.equal(data.loggedIn, false);
  assert.equal(data.apiUrl, "https://api.dev.nimbuz.tech");
});

test("logout removes the saved key", async () => {
  const dir = await tempConfigDir();
  await writeFile(path.join(dir, "config.json"), JSON.stringify({ version: 2, currentProfile: "default", profiles: { default: { apiKey, accountId: "acct-1" } } }));
  const result = await run(["logout"], { env: { NIMBUZ_CONFIG_DIR: dir } });
  assert.equal(result.code, 0, result.stderr);
  const saved = JSON.parse(await readFile(path.join(dir, "config.json"), "utf8"));
  assert.equal(saved.profiles.default.apiKey, undefined);
});

test("production is the default and dev options stay out of help", async () => {
  const dir = await tempConfigDir();
  const status = JSON.parse((await run(["whoami", "--json"], { env: { NIMBUZ_CONFIG_DIR: dir } })).stdout);
  assert.equal(status.apiUrl, "https://api.nimbuz.tech");
  for (const args of [["--help"], ["login", "--help"], ["config", "set", "--help"], ["apps", "list", "--help"]]) {
    const { stdout } = await run(args, { env: { NIMBUZ_CONFIG_DIR: dir } });
    assert.doesNotMatch(stdout, /api-url|\bdev\b|api\.dev/, `nimbuz ${args.join(" ")}`);
  }
});
