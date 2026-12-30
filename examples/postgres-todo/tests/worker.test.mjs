import assert from "node:assert/strict";
import test from "node:test";
import { Client } from "pg";
import worker from "../src/index.js";

const env = {
  DB: { connectionString: "postgres://example:private@example.test/demo" },
};

for (const [stage, error, code] of [
  ["connect", new Error("timeout expired"), "CONNECT_TIMEOUT"],
  [
    "query",
    Object.assign(new Error("private SQL"), { code: "57014" }),
    "57014",
  ],
  [
    "query",
    Object.assign(new Error("private SQL"), { code: "private" }),
    "unknown",
  ],
]) {
  test(`reports ${stage} failure as ${code} without leaking details or replaying writes`, async (t) => {
    let now = 100;
    t.mock.method(Date, "now", () => now);
    t.mock.method(Client.prototype, "connect", async () => {
      now += 15;
      if (stage === "connect") throw error;
    });
    const query = t.mock.method(Client.prototype, "query", async () => {
      now += 5000;
      throw error;
    });
    const end = t.mock.method(Client.prototype, "end", async () => {});
    const log = t.mock.method(console, "error", () => {});
    const request = new Request("https://example.test/api/todos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "private" }),
    });

    const response = await worker.fetch(request, env);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      error: "数据库暂不可用，请稍后重试。",
    });
    assert.equal(query.mock.callCount(), stage === "connect" ? 0 : 1);
    assert.equal(end.mock.callCount(), 1);
    assert.equal(log.mock.callCount(), 1);
    const [message, details] = log.mock.calls[0].arguments;
    assert.equal(message, "Todo database request failed");
    assert.deepEqual(JSON.parse(details), {
      method: "POST",
      stage,
      connectMs: 15,
      queryMs: stage === "connect" ? null : 5000,
      code,
    });
  });
}
