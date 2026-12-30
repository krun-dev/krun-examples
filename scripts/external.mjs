import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const [example, mode] = process.argv.slice(2);
assert.ok(
  ["object-storage", "postgres-todo"].includes(example),
  "Unknown example",
);
assert.ok(["public", "access"].includes(mode), "Expected public or access");
const {
  KRUN_ORIGIN,
  KRUN_ACCESS_CLIENT_ID: id,
  KRUN_ACCESS_CLIENT_SECRET: secret,
} = process.env;
assert.ok(KRUN_ORIGIN, "Set KRUN_ORIGIN to a dedicated test deployment");
const url = new URL(KRUN_ORIGIN);
assert.ok(
  url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    url.href === url.origin + "/",
  "KRUN_ORIGIN must be an HTTPS origin without credentials, path, query or fragment",
);
const access = mode === "access";
if (access)
  assert.ok(id && secret, "Access requires both service token fields");
else
  assert.ok(!id && !secret, "Public regressions must run without credentials");

const objects = example === "object-storage";
const api = objects ? "/api/objects" : "/api/todos";

// Check the actual gate before allowing any writes. Never follow a login redirect.
for (const path of ["/", api]) {
  const response = await fetch(new URL(path, url), {
    headers: { Accept: path === "/" ? "text/html" : "application/json" },
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
  });
  await response.body?.cancel();
  const expected = !access ? 200 : path === "/" ? 302 : 401;
  assert.equal(
    response.status,
    expected,
    `Anonymous GET ${path}: expected ${expected}, received ${response.status}`,
  );
  if (expected === 302) {
    const login = new URL(response.headers.get("location"), url);
    assert.ok(
      login.origin === url.origin && login.pathname === "/cdn-cgi/access/login",
      "Unexpected login redirect",
    );
  }
}

console.log(`${example} / ${mode}: anonymous checks passed`);
const result = spawnSync(
  process.execPath,
  objects
    ? ["scripts/verify.mjs", url.origin]
    : ["--test", "scripts/smoke.test.mjs"],
  {
    cwd: fileURLToPath(new URL(`../examples/${example}/`, import.meta.url)),
    env: { ...process.env, TODO_ORIGIN: url.origin },
    stdio: "inherit",
  },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
