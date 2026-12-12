import { PrismaClient } from "@prisma/client";
import { llmConfig } from "./llm-config";
const root = globalThis as typeof globalThis & { scoutClient?: PrismaClient };
function connect() {
  const url = process.env.DATABASE_URL;
  if (!url || !URL.canParse(url)) return new PrismaClient();
  const endpoint = new URL(url);
  if (
    endpoint.hostname.endsWith(".neon.tech") &&
    !endpoint.searchParams.has("connect_timeout")
  )
    endpoint.searchParams.set("connect_timeout", "20");
  return new PrismaClient({ datasourceUrl: endpoint.href });
}
// A dev server can retain the pre-login Prisma instance across hot reloads.
const cached = root.scoutClient;
if (
  cached &&
  (!cached.owner || !cached.session || !cached.job.fields.ownerUsername)
) {
  delete root.scoutClient;
  void cached.$disconnect().catch(() => {});
}
export const db = (root.scoutClient ??= connect());
export function databaseMessage(error: unknown) {
  const details = error instanceof Error ? error.message : "";
  const failure = error as { code?: string; errorCode?: string } | null;
  const code = failure?.code || failure?.errorCode;
  if (code === "P1001" || /reach database server/i.test(details))
    return "Cannot reach PostgreSQL. Check network access to the database host and port from the app server. Run npm run db:check for details.";
  if (code === "P1000" || /authentication failed/i.test(details))
    return "PostgreSQL rejected the login. Check the database role and password in DATABASE_URL.";
  if (code === "P2021" || code === "P2022")
    return "PostgreSQL connected, but a required table or column is missing. Verify the target database and run npx prisma migrate deploy.";
  if (code === "P1010")
    return "The PostgreSQL role does not have permission to access this database.";
  return "Database request failed. Run npm run db:check on the app server.";
}
export function missing() {
  return ["DATABASE_URL", "OLOSTEP_API_KEY", "OPENROUTER_API_KEY"].filter(
    (k) => (k === "OPENROUTER_API_KEY" ? !llmConfig().key : !process.env[k]),
  );
}
