import { areaSchema } from "./locations";
import { z } from "zod";
import type { Contacts } from "./contacts";
export const serviceOptions = [
  "Website development",
  "Website redesign",
  "E-commerce development",
  "SEO",
  "Digital marketing",
  "Social media management",
  "Google Ads",
  "Branding & graphic design",
  "Mobile app development",
  "AI automation",
  "Chatbots",
  "Online booking systems",
] as const;
export const brief = z.object({
  query: z.string().trim().min(4).max(600),
  location: z.string().trim().max(7000),
  areas: z.array(areaSchema).min(1).max(50).optional(),
  category: z.string().trim().max(100),
  service: z.string().trim().max(400),
  count: z.number().int().min(1).max(50),
  map: z.boolean().optional(),
  crawl: z.boolean().optional(),
  focus: z.enum(["new", "audit", "both"]).optional(),
  google: z.boolean().optional(),
  maps: z.boolean().optional(),
});
export type Brief = z.infer<typeof brief>;
export const queryOptions = [
  "Public email",
  "Phone",
  "WhatsApp",
  "Social profiles",
  "Recent reviews",
  "Bookings",
  "Online orders",
] as const;
export const queryDraft = brief.omit({ query: true }).extend({
  category: brief.shape.category.min(1),
  location: brief.shape.location.min(1),
  focus: z.enum(["new", "audit", "both"]),
  preferences: z.array(z.enum(queryOptions)).max(queryOptions.length),
});
export const newWebsite = (b: Brief) =>
  b.focus
    ? b.focus !== "audit"
    : !/(?:redesign|existing website|website audit)/i.test(
        b.service + " " + b.query,
      ) &&
      /web\s*(?:site|development|design)|no site/i.test(
        b.service + " " + b.query,
      );
const phrase = z.string().trim().min(1).max(600);
export const analysis = z.object({
  match: z.boolean(),
  name: phrase,
  location: phrase,
  contact: z.string().max(150),
  service: phrase,
  relevance: z.enum(["direct", "partial"]),
  fit: z.enum(["direct", "partial"]),
  findings: z
    .array(
      z.object({
        status: z.enum(["Confirmed", "Potential", "Unknown"]),
        quote: phrase.min(10),
        source: z.number().int().nonnegative(),
        observation: phrase,
        solution: phrase,
      }),
    )
    .max(4),
});
export type Page = { url: string; text: string };
export const clean = (s: string) => s.replace(/\s+/g, " ").trim();
export function assess(data: z.infer<typeof analysis>, pages: Page[]) {
  const findings = data.findings.flatMap((f) => {
    const page = pages[f.source];
    const absence =
      /\b(no (?:visible |online |digital |mobile |clear |option |booking |appointment |ordering |website )|lacks?|missing|absent|does not (?:offer|have|provide)|without (?:an? )?(?:online|visible)|not (?:available|found|visible))\b/i;
    if (absence.test(f.observation) && !absence.test(f.quote)) return [];
    if (!page || !page.text.includes(clean(f.quote))) return [];
    return [{ ...f, url: page.url }];
  });
  const contact = data.contact.trim();
  const contactPage =
    contact.length >= 5 && /@|\d{3}/.test(contact)
      ? pages.find((p) => p.text.includes(contact))
      : undefined;
  const strong = findings.some((f) => f.status === "Confirmed");
  const possible = findings.some((f) => f.status === "Potential");
  const breakdown = {
    Relevance: data.relevance === "direct" ? 20 : 10,
    Evidence: strong ? 30 : possible ? 17 : 0,
    "Service fit": data.fit === "direct" ? 20 : 10,
    "Website opportunity": strong ? 20 : possible ? 12 : 0,
    Contact: contactPage ? 10 : 0,
  };
  return {
    findings,
    location: data.location,
    contact: contactPage ? contact : "",
    contactUrl: contactPage?.url || "",
    service: data.service,
    sources: pages.map((p) => p.url),
    breakdown,
    confidence: strong ? "High" : possible ? "Medium" : "Low",
    score: Object.values(breakdown).reduce((a, b) => a + b, 0),
  };
}
export type Report = ReturnType<typeof assess> & {
  searchArea?: string;
  contacts?: Contacts;
  listing?: { source: string; check: string; checkedAt: string };
  reviewReason?: string;
  mapped?: string[];
  answer?: { question: string; text: string; sources: string[] };
  monitor?: {
    id: string;
    status: string;
    events: { changed: boolean; summary: string }[];
  };
};
export type Lead = {
  id: string;
  jobId: string;
  name: string;
  url: string;
  domain: string;
  score: number;
  report: Report;
  phase: string;
  proposal: string;
};
export type Job = {
  id: string;
  input: Brief & { discovered?: { url: string; title: string }[] };
  status: string;
  stage: string;
  createdAt: string;
  updatedAt: string;
  credits: number;
  leads: Lead[];
};
export const phases = [
  "New",
  "Contacted",
  "In discussion",
  "Won",
  "Lost",
] as const;
export const demo: Brief = {
  query: "Find private colleges in Lahore that may need their first website.",
  category: "Private colleges",
  location: "Lahore, Pakistan",
  areas: [{ country: "PK", city: "Lahore" }],
  service: "Website development",
  focus: "new",
  google: true,
  maps: true,
  count: 3,
};
