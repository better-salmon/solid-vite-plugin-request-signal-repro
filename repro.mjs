import assert from "node:assert/strict";
import http from "node:http";
import { setImmediate } from "node:timers/promises";
import { createServer } from "vite";
import solid from "@solidjs/vite-plugin";

const forwardSignal = process.argv.includes("--forward-signal");
// Control: add just the missing option before Solid compiles the generated JSX.
const forwardRequestSignal = {
  name: "repro-forward-request-signal",
  enforce: "pre",
  transform(code, id) {
    if (!id.includes("virtual:solid-ssr-entry-server.tsx")) return;
    const option = "nonce: getRequestEvent()?.nonce";
    assert.ok(code.includes(option), "expected the generated SSR options");
    return code.replace(option, `${option}, signal: getRequestEvent()?.request.signal`);
  },
};

const probe = globalThis.__ssrProbe = {
  started: Promise.withResolvers(),
  aborted: Promise.withResolvers(),
  pending: Promise.withResolvers(),
  cleaned: Promise.withResolvers(),
  cleanups: 0,
};
const deadline = setTimeout(() => {
  console.error("FAIL: reproduction timed out");
  process.exit(2);
}, 15_000);
const server = await createServer({
  configFile: false,
  plugins: [forwardSignal && forwardRequestSignal, solid({ start: true, ssr: true })],
  server: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
let client;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  let receivedResponse = false;
  client = http.get(`http://127.0.0.1:${port}/`, {
    headers: { accept: "text/html" },
  }, response => {
    receivedResponse = true;
    response.resume();
  });
  client.on("error", error => {
    if (error.code !== "ECONNRESET") throw error;
  });
  await probe.started.promise;
  assert.equal(receivedResponse, false, "the shell must still be pending");
  client.destroy();
  await probe.aborted.promise;
  await setImmediate();
  console.log(`Forward request.signal: ${forwardSignal}`);
  console.log(`Response received before disconnect: ${receivedResponse}`);
  console.log("request.signal aborted: true");
  console.log(`onCleanup calls after disconnect: ${probe.cleanups}`);
  assert.equal(probe.cleanups, 1, "disconnect should dispose the pending render");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  // Let an un-disposed render finish so the reproduction can exit cleanly.
  probe.pending.resolve("released after measurement");
  await probe.cleaned.promise;
  console.log(`onCleanup calls after releasing the read: ${probe.cleanups}`);
  client?.destroy();
  await server.close();
  clearTimeout(deadline);
  delete globalThis.__ssrProbe;
}
