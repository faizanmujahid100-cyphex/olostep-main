import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { db } from "./db";
export const lifetime = 12 * 60 * 60;
const windowMs = 15 * 60 * 1000;
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
      (e, key) => (e ? reject(e) : resolve(key)),
    ),
  );
}
async function passwordDigest(password: string) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + (await derive(password, salt)).toString("hex");
}
export async function initializeOwner(password: string) {
  if (!password.trim() || password.length > 128)
    throw Error("Missing or invalid initial password.");
  const passwordHash = await passwordDigest(password);
  await db.owner.upsert({
    where: { username: "scout" },
    create: { username: "scout", passwordHash },
    update: {},
  });
  await db.owner.updateMany({
    where: { username: "scout", passwordHash: null },
    data: { passwordHash },
  });
}
export async function setOwnerPassword(password: string) {
  if (password.length < 12 || password.length > 128 || !password.trim())
    throw new Error("Use 12 to 128 characters.");
  const passwordHash = await passwordDigest(password);
  await db.owner.upsert({
    where: { username: "scout" },
    create: { username: "scout", passwordHash },
    update: {
      passwordHash,
      attempts: 0,
      windowStart: new Date(),
      sessions: { deleteMany: {} },
    },
  });
}
export async function login(username: string, password: string) {
  const now = new Date();
  const where = { username: username.toLowerCase() };
  const owner = await db.owner.findUnique({ where });
  if (!owner?.passwordHash) return { error: "Incorrect username or password." };
  await db.owner.updateMany({
    where: {
      ...where,
      windowStart: { lte: new Date(now.getTime() - windowMs) },
    },
    data: { attempts: 0, windowStart: now },
  });
  const attempt = await db.owner.updateMany({
    where: { ...where, attempts: { lt: 8 } },
    data: { attempts: { increment: 1 } },
  });
  if (!attempt.count)
    return { error: "Too many attempts. Try again in 15 minutes." };
  const [salt, hash] = owner.passwordHash.split(":");
  if (!timingSafeEqual(await derive(password, salt), Buffer.from(hash, "hex")))
    return { error: "Incorrect username or password." };
  const token = randomBytes(32).toString("hex");
  await db.owner.update({
    where: { ...where, passwordHash: owner.passwordHash },
    data: {
      attempts: 0,
      windowStart: now,
      sessions: {
        deleteMany: { expiresAt: { lte: now } },
        create: {
          digest: digest(token),
          expiresAt: new Date(Date.now() + lifetime * 1000),
        },
      },
    },
  });
  return { token };
}
export async function sessionUsername(token?: string) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return false;
  const session = await db.session.findUnique({
    where: { digest: digest(token) },
    select: { username: true, expiresAt: true },
  });
  return session && session.expiresAt.getTime() > Date.now()
    ? session.username
    : false;
}
export async function authenticated(token?: string) {
  return Boolean(await sessionUsername(token));
}
export async function revoke(token: string) {
  await db.session.deleteMany({ where: { digest: digest(token) } });
}

export async function register(username: string, password: string) {
  if (!/^[a-z0-9_-]{3,32}$/.test(username) || username === "scout")
    return "Choose a different username with 3 to 32 letters, numbers, underscores or hyphens.";
  if (password.length < 12 || password.length > 128 || !password.trim())
    return "Use a password with 12 to 128 characters.";
  await db.owner.create({
    data: { username, passwordHash: await passwordDigest(password) },
  });
  return "";
}
