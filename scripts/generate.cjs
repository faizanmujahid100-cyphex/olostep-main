const fs = require("node:fs");
const path = require("node:path");
if (process.platform === "win32") {
  for (const [key, file] of Object.entries({
    PRISMA_QUERY_ENGINE_LIBRARY: "query_engine-windows.dll.node",
    PRISMA_SCHEMA_ENGINE_BINARY: "schema-engine-windows.exe",
  })) {
    const engine = path.resolve("node_modules/@prisma/engines", file);
    if (fs.existsSync(engine)) process.env[key] ??= engine;
  }
}
const result = require("node:child_process").spawnSync(
  process.execPath,
  [path.resolve("node_modules/prisma/build/index.js"), "generate"],
  { stdio: "inherit" },
);
process.exit(result.status ?? 1);
