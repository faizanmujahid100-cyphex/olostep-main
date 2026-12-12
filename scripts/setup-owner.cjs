const readline = require("node:readline/promises");
const { Writable } = require("node:stream");
const { setOwnerPassword, initializeOwner } = require("../.worker/lib/auth");
const { db } = require("../.worker/lib/db");
async function setup() {
  const exists = await db.owner.findFirst({
    where: { username: "scout", passwordHash: { not: null } },
    select: { username: true },
  });
  if (process.argv.includes("--initialize")) {
    if (exists) {
      console.log("Owner already exists. Existing credentials unchanged.");
      return;
    }
    if (!process.env.SCOUT_PASSWORD)
      throw Error(
        "Set SCOUT_PASSWORD locally for first-time initialization or use npm run auth:setup.",
      );
    await initializeOwner(process.env.SCOUT_PASSWORD);
    console.log(
      "Owner created. Sign in as scout. Remove SCOUT_PASSWORD from your local environment.",
    );
    return;
  }
  if (!process.stdin.isTTY)
    throw Error("Run setup in an interactive terminal.");
  const rl = readline.createInterface({
    input: process.stdin,
    output: new Writable({
      write(_chunk, _encoding, done) {
        done();
      },
    }),
    terminal: true,
    historySize: 0,
  });
  async function prompt(label) {
    process.stdout.write(label);
    const value = await rl.question("");
    process.stdout.write("\n");
    return value;
  }
  try {
    if (
      exists &&
      (await prompt(
        "Replace the scout password and revoke all sessions? Type RESET to confirm: ",
      )) !== "RESET"
    )
      return;
    const value = await prompt(
      "New password for scout (12-128 characters, hidden): ",
    );
    if (!value.trim() || value.length < 12 || value.length > 128)
      throw Error("Use 12-128 characters.");
    if (value !== (await prompt("Confirm password: ")))
      throw Error("Passwords do not match.");
    await setOwnerPassword(value);
    console.log("Owner saved. Sign in as scout at /login.");
  } finally {
    rl.close();
  }
}
setup()
  .catch((e) => {
    console.error(
      e.constructor === Error
        ? e.message
        : "Setup failed. Check Neon access and the Prisma migration.",
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
