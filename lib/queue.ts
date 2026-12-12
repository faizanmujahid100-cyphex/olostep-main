import { researchSections } from "./locations";
import type { Brief } from "./model";
import { db } from "./db";
import { prospects } from "./prospects";
import { contacts, channels, listed } from "./contacts";
import { extractCandidate } from "./fallback";
import { brief, type Report } from "./model";
import {
  researchAgent,
  domain,
  inspect,
  plan,
  propose,
  ProviderError,
} from "./providers";
import type { Job } from "@prisma/client";
function reason(e: unknown) {
  return e instanceof ProviderError
    ? e.message
    : e instanceof Error
      ? e.name
      : "Unexpected error";
}
async function run(job: Job) {
  const original = brief.parse(job.input),
    id = job.id,
    where = { id, attempts: job.attempts };
  const sections = researchSections(original),
    multi = sections.length > 1;
  const results: string[] = [];
  const discovered = new Map<string, { url: string; title: string }>();
  let current = "",
    complete = true;
  async function log(stage: string, status = "Running") {
    if (multi) {
      stage = current + " - " + stage;
      if (status !== "Running") {
        results.push(stage);
        if (status !== "Complete") complete = false;
        return;
      }
    }
    console.log(new Date().toISOString(), id, stage);
    await db.job.update({ where, data: { stage, status } });
  }
  const agent = researchAgent(async (cost) => {
    await db.job.update({ where, data: { credits: { increment: cost } } });
  });
  const timer = setInterval(
    () =>
      void db.job
        .updateMany({ where, data: { updatedAt: new Date() } })
        .catch(() => console.error("Heartbeat failed")),
    20000,
  );
  async function researchArea(input: Brief) {
    const all = await db.lead.findMany({ where: { jobId: id } });
    const existing = multi
      ? all.filter((l) => {
          const r = l.report as Report;
          return (
            r.searchArea === input.location &&
            Boolean(r.listing) === (input.focus === "new")
          );
        })
      : all;
    if (input.focus === "new") {
      let count = existing.length;
      const keys = new Set(all.map((l) => l.domain));
      const phones = new Set<string>();
      function numbers(r: Report) {
        const c = listed(r);
        return [...c.phone, ...c.whatsapp].map((p) =>
          p.value.replace(/\D/g, "").slice(-9),
        );
      }
      for (const lead of all)
        for (const n of numbers(lead.report as Report)) phones.add(n);
      // Also exclude businesses Scout has already researched on an owned site.
      const known = await db.lead.findMany({
        where: {
          job: { ownerUsername: job.ownerUsername },
          NOT: { domain: { startsWith: "listing-" } },
        },
        select: { name: true, report: true },
      });
      const normalize = (s: string) =>
        s.toLowerCase().replace(/[^\p{L}\d]/gu, "");
      const city = normalize(input.location.split(",")[0]);
      const names = new Set<string>();
      for (const lead of known) {
        const r = lead.report as Report;
        if (normalize(r.location).includes(city))
          names.add(normalize(lead.name));
        for (const n of numbers(r)) phones.add(n);
      }
      let draftError = "";
      if (count < input.count)
        for await (const item of prospects(input, agent, log)) {
          const { domain: identity, report, name } = item;
          if (
            keys.has(identity) ||
            names.has(normalize(name)) ||
            numbers(report).some((n) => phones.has(n))
          )
            continue;
          keys.add(identity);
          for (const n of numbers(report)) phones.add(n);
          const lead = await db.lead.upsert({
            where: { jobId_domain: { jobId: id, domain: identity } },
            create: {
              jobId: id,
              ...item,
              report: { ...report, searchArea: input.location },
              score: report.score,
            },
            update: {},
          });
          count++;
          if (
            !draftError &&
            lead.score >= 65 &&
            !lead.proposal &&
            process.env.OPENROUTER_API_KEY?.trim()
          ) {
            await log("Drafting for " + name);
            try {
              const proposal = await propose(name, report, "English");
              await db.lead.update({
                where: { id: lead.id },
                data: { proposal },
              });
            } catch (e) {
              draftError = reason(e);
            }
          }
          if (count >= input.count) break;
        }
      await log(
        count +
          " of " +
          input.count +
          " potential first websites · " +
          (count
            ? "Confirm with the business"
            : "No candidates passed the checks. Try a broader category or location.") +
          (draftError ? " · Drafts unavailable: " + draftError : ""),
        count === input.count ? "Complete" : "Partial",
      );
      return;
    }
    for (const lead of existing)
      if (lead.score >= 65 && !lead.proposal) {
        await log("Drafting for " + lead.name);
        await db.lead.update({
          where: { id: lead.id },
          data: {
            proposal: await propose(
              lead.name,
              lead.report as Report,
              "English",
            ),
          },
        });
      }
    let count = existing.length,
      errors = 0,
      last = "";
    const seen = new Set(all.map((l) => l.domain));

    let gatewayError = "";
    if (count < input.count) {
      await log("Planning searches");
      const { queries } = await plan(input).catch((e) => {
        gatewayError = reason(e);
        const target =
          input.category && input.location
            ? [input.category, input.location].join(" ")
            : input.query;
        const focus = /college/i.test(target) ? " admissions" : "";
        return {
          queries: [
            target + " official websites" + focus,
            target + " contact",
            input.query,
          ],
        };
      });
      for (const query of new Set(queries)) {
        if (count >= input.count) break;
        await log("Searching · " + query);
        const urls = await agent.search(
          query,
          Math.min(25, Math.max(6, (input.count - count) * 2)),
        );
        for (const item of urls) {
          const host = domain(item.url);
          if (!discovered.has(host))
            discovered.set(host, {
              url: item.url,
              title: item.title?.trim().slice(0, 160) || host,
            });
        }
        await db.job.update({
          where,
          data: {
            input: { ...original, discovered: [...discovered.values()] },
          },
        });
        const terms = input.category
          .toLowerCase()
          .split(/\s+/)
          .filter(
            (t) => t.length > 3 && !["private", "public", "local"].includes(t),
          )
          .map((t) => t.replace(/s$/, ""));
        function priority(item: (typeof urls)[number]) {
          return Number(
            terms.some((t) => item.title?.toLowerCase().includes(t)),
          );
        }
        urls.sort((a, b) => priority(b) - priority(a));
        for (const { url, title } of urls) {
          if (count >= input.count) break;
          const host = domain(url);
          if (/private/i.test(input.category) && /(^|\.)gov(\.|$)/.test(host))
            continue;
          if (
            /\.(pdf|xlsx?|docx?)(\?|$)/i.test(url) ||
            /\b(list of|directory|top \d+|best \d+)\b/i.test(title || "")
          )
            continue;
          if (seen.has(host)) continue;
          seen.add(host);
          try {
            await log("Reading " + host);
            const page = await agent.scrape(url),
              pages = [page];
            const firstPass = gatewayError
              ? extractCandidate(input, pages, title || "", gatewayError)
              : null;
            let mapped: string[] = [];
            if (input.map !== false && (!firstPass || input.map === true)) {
              await log("Mapping " + host);
              try {
                mapped = await agent.map(url);
                const target = mapped.find((link) =>
                  /contact|admission|appointment|book|services|about/i.test(
                    new URL(link).pathname,
                  ),
                );
                if (target) pages.push(await agent.scrape(target));
              } catch (e) {
                console.warn(id, host, "Map enrichment skipped", reason(e));
              }
            }
            if (
              input.crawl !== false &&
              pages.reduce((sum, p) => sum + p.text.length, 0) < 1800 &&
              !/sign in to continue|forbidden/i.test(page.text)
            ) {
              await log("Crawling " + host);
              try {
                pages.push(
                  ...(await agent.deepen(page)).filter(
                    (p) => !pages.some((existing) => existing.url === p.url),
                  ),
                );
              } catch (e) {
                console.warn(id, host, "Crawl skipped", reason(e));
              }
            }
            await log("Checking evidence · " + host);
            const result = gatewayError
              ? extractCandidate(input, pages, title || "", gatewayError)
              : await inspect(input, pages).catch((e) => {
                  gatewayError = reason(e);
                  return extractCandidate(
                    input,
                    pages,
                    title || "",
                    gatewayError,
                  );
                });
            if (!result) continue;
            const { name } = result;
            const found = contacts(pages);
            const report = {
              ...result.report,
              searchArea: input.location,
              mapped,
              contacts: channels.some((k) => found[k].length)
                ? found
                : listed(result.report),
            };
            await log("Scoring " + host);
            const lead = await db.lead.upsert({
              where: { jobId_domain: { jobId: id, domain: host } },
              create: {
                jobId: id,
                domain: host,
                name,
                url,
                report,
                score: report.score,
              },
              update: {},
            });
            count++;
            if (report.score >= 65 && !lead.proposal) {
              await log("Drafting for " + host);
              await db.lead.update({
                where: { id: lead.id },
                data: { proposal: await propose(name, report, "English") },
              });
            }
          } catch (e) {
            last = reason(e);
            errors++;
            console.warn(id, host, last);
            if (/HTTP (401|402|429)|LLM HTTP 40/.test(last)) throw e;
          }
        }
      }
    }
    const pending = await db.lead.count({
      where: {
        jobId: id,
        score: { gte: 65 },
        proposal: "",
        ...(multi
          ? { report: { path: ["searchArea"], equals: input.location } }
          : {}),
      },
    });
    await log(
      count +
        " of " +
        input.count +
        (gatewayError
          ? " candidates · Manual review required · " + gatewayError
          : " verified") +
        (pending ? " · " + pending + " pending drafts" : "") +
        (errors ? " · " + errors + " errors (" + last + ")" : ""),
      count === input.count && !pending
        ? "Complete"
        : count
          ? "Partial"
          : "Failed",
    );
  }
  try {
    for (const input of sections) {
      current =
        input.location +
        (original.focus === "both"
          ? input.focus === "new"
            ? " / First website"
            : " / Website audit"
          : "");
      try {
        await researchArea(input);
      } catch (e) {
        if (!multi || /HTTP (401|402|429)/.test(reason(e))) throw e;
        complete = false;
        results.push(current + " - " + reason(e));
      }
    }
    if (multi) {
      const total = await db.lead.count({ where: { jobId: id } });
      await db.job.update({
        where,
        data: {
          status: complete ? "Complete" : total ? "Partial" : "Failed",
          stage: results.join(" | "),
        },
      });
    }
  } catch (e) {
    await db.job.update({
      where,
      data: {
        status: "Failed",
        stage:
          (multi ? current + " - " : "") +
          reason(e) +
          " - Check provider settings or retry",
      },
    });
  } finally {
    clearInterval(timer);
  }
}
export async function processNext(ownerUsername?: string) {
  const candidate = await db.job.findFirst({
    where: {
      ownerUsername,
      OR: [
        { status: "Queued" },
        {
          status: "Running",
          updatedAt: { lt: new Date(Date.now() - 180000) },
        },
      ],
    },
    orderBy: { createdAt: "asc" },
  });
  if (candidate) {
    const rows = await db.job.updateManyAndReturn({
      where: {
        id: candidate.id,
        ownerUsername: candidate.ownerUsername,
        status: candidate.status,
        updatedAt: candidate.updatedAt,
      },
      data: {
        status: "Running",
        stage: "Starting research",
        attempts: { increment: 1 },
      },
    });
    if (rows.length) {
      await run(rows[0]);
      return true;
    }
  }
  return false;
}
