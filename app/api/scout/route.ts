import { currentUser } from "../../session";
import { summary, locationError } from "../../../lib/locations";
import { databaseMessage, db, missing } from "../../../lib/db";
import {
  brief,
  phases,
  newWebsite,
  queryDraft,
  type Report,
} from "../../../lib/model";
import {
  ProviderError,
  propose,
  researchAgent,
  generateQuery,
} from "../../../lib/providers";
import { z } from "zod";
import { after } from "next/server";
import { processNext } from "../../../lib/queue";
import { candidateName } from "../../../lib/fallback";
const pool = globalThis as typeof globalThis & { scoutRunners?: number };
function schedule(ownerUsername: string) {
  if ((pool.scoutRunners ?? 0) >= 2) return;
  pool.scoutRunners = (pool.scoutRunners ?? 0) + 1;
  after(async () => {
    try {
      while (await processNext(ownerUsername)) {
        /* Drain jobs using the same atomic claim as the standalone worker. */
      }
    } catch (e) {
      console.error("Queue processing failed", databaseMessage(e));
    } finally {
      pool.scoutRunners = Math.max(0, (pool.scoutRunners ?? 1) - 1);
    }
  });
}
const error = (message: string, status = 400) =>
  Response.json({ error: message }, { status });
async function guard() {
  try {
    return (await currentUser()) || error("Sign in to Scout.", 401);
  } catch {
    return error("Sign-in database unavailable.", 503);
  }
}
export async function GET() {
  const ownerUsername = await guard();
  if (typeof ownerUsername !== "string") return ownerUsername;
  const setup = missing();
  const mapsKey = process.env.GOOGLE_MAPS_BROWSER_KEY || "";
  if (setup.includes("DATABASE_URL"))
    return Response.json({ jobs: [], setup, mapsKey });
  try {
    const jobs = await db.job.findMany({
      where: { ownerUsername },
      orderBy: { createdAt: "desc" },
      include: { leads: { orderBy: { score: "desc" } } },
    });
    for (const job of jobs)
      for (const lead of job.leads) {
        if ((lead.report as Report).reviewReason && lead.name.includes("**"))
          lead.name = candidateName(lead.name) || lead.name;
      }
    return Response.json(
      { jobs, setup, mapsKey, username: ownerUsername },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (cause) {
    return error(databaseMessage(cause), 503);
  }
}
const id = z.string().min(1).max(64);
const action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("generateQuery"), input: queryDraft }),
  z.object({ action: z.literal("resume") }),
  z.object({
    action: z.literal("answer"),
    id,
    question: z.string().trim().min(5).max(350),
  }),
  z.object({
    action: z.literal("monitor"),
    id,
    operation: z.enum(["start", "refresh", "stop"]),
  }),
  z.object({ action: z.literal("start"), input: brief }),
  z.object({ action: z.literal("retry"), id }),
  z.object({ action: z.literal("phase"), id, phase: z.enum(phases) }),
  z.object({
    action: z.literal("save"),
    id,
    proposal: z.string().trim().min(1).max(10000),
  }),
  z.object({
    action: z.literal("draft"),
    id,
    language: z.enum(["English", "Urdu"]),
  }),
]);
export async function POST(req: Request) {
  const ownerUsername = await guard();
  if (typeof ownerUsername !== "string") return ownerUsername;
  if (
    req.headers.get("sec-fetch-site") === "cross-site" ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return error("Invalid request", 403);
  const data = action.safeParse(await req.json().catch(() => null));
  if (!data.success) return error("Check your input and lead count (1–50).");
  const a = data.data;
  if (
    (a.action === "start" || a.action === "generateQuery") &&
    a.input.focus === "both" &&
    a.input.count < 2 * (a.input.areas?.length ?? 1)
  )
    return error("Request at least two leads per location for both groups.");
  if (
    (a.action === "start" || a.action === "generateQuery") &&
    !a.input.service
  )
    return error("Select at least one service.");
  if ((a.action === "start" || a.action === "generateQuery") && a.input.areas) {
    const issue = locationError(a.input.areas, a.input.count);
    if (issue) return error(issue);
    a.input.location = summary(a.input.areas);
  }
  try {
    if (a.action === "generateQuery") {
      if (
        a.input.focus !== "audit" &&
        a.input.maps === false &&
        a.input.google === false
      )
        return error("Select a Google source first.");
      return Response.json(await generateQuery(a.input));
    }
    if (a.action === "start" || a.action === "retry" || a.action === "resume") {
      const required = missing().filter(
        (key) =>
          key !== "OPENROUTER_API_KEY" ||
          (a.action === "start" &&
            (a.input.focus === "both" || !newWebsite(a.input))),
      );
      if (required.length)
        return error(
          "Configure " + required.join(", ") + " in .env and restart Scout.",
        );
      if (a.action === "resume") {
        schedule(ownerUsername);
        return Response.json({ ok: true });
      }
      if (a.action === "start") {
        const input = {
          ...a.input,
          focus: a.input.focus ?? (newWebsite(a.input) ? "new" : "audit"),
        };
        if (
          input.focus !== "audit" &&
          (!input.category ||
            !input.location ||
            (input.maps === false && input.google === false))
        )
          return error(
            "Enter a category and location and select Google Search or Google Maps.",
          );
        const job = await db.job.create({ data: { input, ownerUsername } });
        schedule(ownerUsername);
        return Response.json(job);
      }
      await db.job.update({
        where: {
          id: a.id,
          ownerUsername,
          status: { in: ["Failed", "Partial"] },
        },
        data: { status: "Queued", stage: "Waiting for worker" },
      });
      schedule(ownerUsername);
    } else if (a.action === "monitor" || a.action === "answer") {
      const lead = await db.lead.findUniqueOrThrow({
        where: { id: a.id, job: { ownerUsername } },
      });
      const agent = researchAgent(async (cost) => {
        await db.job.update({
          where: { id: lead.jobId, ownerUsername },
          data: { credits: { increment: cost } },
        });
      });
      const original = lead.report as Report;
      const report = { ...original };
      if (a.action === "answer")
        report.answer = await agent.answer(lead.url, a.question);
      else if (a.operation === "start") {
        if (report.monitor) return error("A monitor already exists.", 409);
        const created = await agent.monitor(lead.url);
        report.monitor = created;
      } else {
        if (!report.monitor) return error("No active monitor.", 409);
        if (a.operation === "refresh")
          report.monitor = await agent.events(report.monitor.id);
        else {
          await agent.stop(report.monitor.id);
          delete report.monitor;
        }
      }
      try {
        const saved = await db.lead.updateMany({
          where: {
            id: lead.id,
            job: { ownerUsername },
            report: { equals: original },
          },
          data: { report },
        });
        if (!saved.count)
          throw new ProviderError("This lead changed. Reload the workspace.");
      } catch (cause) {
        if (
          a.action === "monitor" &&
          a.operation === "start" &&
          report.monitor
        ) {
          const monitorId = report.monitor.id;
          try {
            await agent.stop(monitorId);
          } catch {
            return error(
              "Could not save or cancel monitor " +
                monitorId +
                ". Check Olostep before retrying.",
              503,
            );
          }
        }
        throw cause;
      }
    } else if (a.action === "draft") {
      const lead = await db.lead.findUniqueOrThrow({
        where: { id: a.id, job: { ownerUsername } },
      });
      return Response.json({
        proposal: await propose(lead.name, lead.report as Report, a.language),
      });
    } else
      await db.lead.update({
        where: { id: a.id, job: { ownerUsername } },
        data:
          a.action === "phase" ? { phase: a.phase } : { proposal: a.proposal },
      });
    return Response.json({ ok: true });
  } catch (e) {
    if ((e as { code?: string })?.code === "P2025")
      return error("Record not found.", 404);
    return error(
      e instanceof ProviderError
        ? e.message
        : a.action === "generateQuery"
          ? "OpenRouter could not generate a query. Try again or write your own."
          : "Request failed. Check the database and provider settings.",
      503,
    );
  }
}
