// PRs exercise the same external client against local Workers, with no deployment secrets.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import test from "node:test";
import { promisify } from "node:util";

const run = promisify(execFile);
const tls = {
  key: readFileSync(process.env.TEST_KEY),
  cert: readFileSync(process.env.TEST_CERT),
};
const token = {
  KRUN_ACCESS_CLIENT_ID: "fixture-id",
  KRUN_ACCESS_CLIENT_SECRET: "fixture-secret",
};

function ingress(port, access) {
  return https.createServer(tls, (req, res) => {
    const id = req.headers["cf-access-client-id"];
    const secret = req.headers["cf-access-client-secret"];
    if (access) {
      if (/%2f|%25/i.test(req.url.split("?")[0])) {
        return res.writeHead(400).end("invalid request");
      }
      if (
        id !== token.KRUN_ACCESS_CLIENT_ID ||
        secret !== token.KRUN_ACCESS_CLIENT_SECRET
      ) {
        if (!id && !secret && req.headers.accept === "text/html") {
          return res
            .writeHead(302, {
              Location: "/cdn-cgi/access/login?redirect_url=%2F",
            })
            .end();
        }
        return res.writeHead(401).end();
      }
    } else if (id || secret) {
      return res.writeHead(403).end();
    }

    const headers = { ...req.headers, host: `127.0.0.1:${port}` };
    delete headers["cf-access-client-id"];
    delete headers["cf-access-client-secret"];
    const upstream = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: req.url,
        method: req.method,
        headers,
      },
      (response) => {
        if (access) response.headers["cache-control"] = "private, no-store";
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      },
    );
    upstream.on("error", () => res.writeHead(502).end());
    req.pipe(upstream);
  });
}

for (const [example, port] of [
  ["object-storage", 18988],
  ["postgres-todo", 18990],
]) {
  for (const mode of ["public", "access"]) {
    test(`${example} / ${mode}`, async (t) => {
      const server = ingress(port, mode === "access");
      await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
      t.after(() => server.close());
      const env = {
        NODE_EXTRA_CA_CERTS: process.env.TEST_CERT,
        KRUN_ORIGIN: `https://127.0.0.1:${server.address().port}`,
      };
      const check = (expected) =>
        run(process.execPath, ["scripts/external.mjs", example, expected], {
          env: { ...env, ...(expected === "access" ? token : {}) },
        });
      // A valid service token alone cannot prove a deployment is protected.
      await assert.rejects(
        check(mode === "public" ? "access" : "public"),
        /Anonymous GET/,
      );
      const { stdout } = await check(mode);
      t.diagnostic(stdout);
    });
  }
}
