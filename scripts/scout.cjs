const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const net = require("node:net");
const { setTimeout: sleep } = require("node:timers/promises");
process.chdir(path.resolve(__dirname, ".."));
const pipe =
  process.platform === "win32"
    ? "\\\\.\\pipe\\cyphex-scout-3102"
    : path.resolve(".scout/control.sock");
const url = "http://127.0.0.1:3102";
const mode = process.argv[2];

function control(command) {
  return new Promise((resolve) => {
    const client = net.connect(pipe, () => client.write(command));
    client.setTimeout(1500, () => client.destroy());
    let response = "";
    client.on("data", (chunk) => (response += chunk));
    client.on("error", () => {});
    client.on("close", () => resolve(response));
  });
}

async function serve() {
  let state = "starting",
    stopping = false;
  const children = new Set();
  const server = net.createServer((socket) => {
    socket.on("error", () => {});
    socket.setTimeout(2000, () => socket.destroy());
    socket.once("data", (data) => {
      socket.end(state);
      if (data.toString() === "stop") shutdown();
    });
  });
  function shutdown() {
    if (stopping) return;
    stopping = true;
    state = "stopping";
    for (const child of children) child.kill();
    server.close();
  }
  function run(args) {
    const child = spawn(process.execPath, args, {
      windowsHide: true,
      stdio: ["ignore", "inherit", "inherit"],
    });
    children.add(child);
    child.on("error", shutdown);
    child.once("exit", (code) => {
      children.delete(child);
      console.log(new Date().toISOString(), args[0], "exited", code);
      shutdown();
    });
  }
  server.listen(pipe, async () => {
    console.log(new Date().toISOString(), "Starting Scout");
    const probe = net.createServer();
    probe.once("error", () => {
      console.error("Port 3102 already in use");
      shutdown();
    });
    probe.listen(3102, "127.0.0.1", () =>
      probe.close(async () => {
        if (stopping) return;
        run([
          "node_modules/next/dist/bin/next",
          "start",
          "-H",
          "127.0.0.1",
          "-p",
          "3102",
        ]);
        for (let i = 0; i < 60 && !stopping; i++) {
          await sleep(500);
          if (stopping) return;
          try {
            // A malformed action exercises the POST route without creating a paid job.
            const res = await fetch(url + "/api/scout", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: "{}",
              signal: AbortSignal.timeout(2500),
            });
            if (
              res.status !== 401 &&
              !(res.status === 400 && (await res.json()).error)
            )
              continue;
            if (stopping) return;
            run(["--env-file=.env", ".worker/worker.js"]);
            state = "ready";
            return;
          } catch {}
        }
        shutdown();
      }),
    );
  });
}
async function main() {
  fs.mkdirSync(".scout", { recursive: true });
  if (mode === "serve") return serve();
  const state = await control(mode);
  if (mode === "stop") {
    console.log(
      state
        ? "Scout shutdown requested."
        : "No background Scout instance found.",
    );
    return;
  }
  if (mode === "status") {
    console.log(state || "offline");
    process.exitCode = state ? 0 : 1;
    return;
  }
  if (!state) {
    const log = fs.openSync(".scout/server.log", "a");
    const child = spawn(process.execPath, [__filename, "serve"], {
      detached: true,
      windowsHide: true,
      stdio: ["ignore", log, log],
    });
    child.unref();
    fs.closeSync(log);
  }
  for (let i = 0; i < 80; i++) {
    await sleep(500);
    const status = await control("status");
    if (status === "ready") {
      console.log("Scout is ready at " + url);
      return;
    }
    if (!status && i > 5) break;
  }
  console.error("Startup failed. See .scout/server.log and check port 3102.");
  process.exitCode = 1;
}
main().catch(() => {
  console.error("Scout launcher failed");
  process.exitCode = 1;
});
