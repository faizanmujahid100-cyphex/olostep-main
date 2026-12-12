const net = require("node:net");
const { PrismaClient } = require("@prisma/client");

async function check(key) {
  if (!process.env[key]) {
    console.log(key, "unset");
    if (key === "DATABASE_URL") process.exitCode = 1;
    return;
  }
  const url = new URL(process.env[key]);
  if (!["postgresql:", "postgres:"].includes(url.protocol)) throw Error();
  const client = new PrismaClient({ datasourceUrl: process.env[key] });
  let stage = "SELECT 1";
  try {
    await client.$queryRaw`SELECT 1`;
    console.log(key, "SELECT 1 passed");
    stage = "Job and Lead schema";
    await client.job.findFirst({ select: { id: true, ownerUsername: true } });
    await client.lead.findFirst();
    stage = "Owner and Session schema";
    const owner = await client.owner.findUnique({
      where: { username: "scout" },
      select: { passwordHash: true },
    });
    await client.session.findFirst({ select: { expiresAt: true } });
    console.log(key, "Job, Lead, Owner and Session tables readable");
    if (!owner?.passwordHash && key === "DATABASE_URL") {
      console.log("Create the Scout owner with npm run auth:setup.");
      process.exitCode = 3;
    }
  } catch (error) {
    const code =
      error.code ||
      error.errorCode ||
      (/reach database server/i.test(error.message)
        ? "unreachable"
        : error.name);
    process.exitCode = code === "P2021" && key === "DATABASE_URL" ? 2 : 1;
    console.error(key, stage, "failed", code);
    if (stage !== "SELECT 1") return;
    await new Promise((done) => {
      const socket = net.connect({
        host: url.hostname,
        port: Number(url.port || 5432),
        autoSelectFamily: false,
      });
      socket.setTimeout(8000);
      socket.once("connect", () => {
        console.log(
          key,
          "TCP connected. Check TLS, credentials and database name.",
        );
        socket.destroy();
      });
      socket.once("timeout", () => {
        console.error(key, "TCP timeout");
        socket.destroy();
      });
      socket.once("error", (e) => console.error(key, "TCP", e.code));
      socket.once("close", done);
    });
  } finally {
    await client.$disconnect();
  }
}

const keys = process.argv.includes("--app-only")
  ? ["DATABASE_URL"]
  : ["DATABASE_URL", "DATABASE_URL_POOLED"];
for (const key of keys) {
  check(key).catch(() => {
    console.error(
      key,
      "Could not initialize check. Verify the URL and Prisma client.",
    );
    process.exitCode = 1;
  });
}
