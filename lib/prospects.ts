import { z } from "zod";
import { assess, clean, type Brief, type Page, type Report } from "./model";
import { contacts, channels } from "./contacts";
import { ProviderError, type researchAgent } from "./providers";

type Agent = ReturnType<typeof researchAgent>;
const optional = z.string().nullish();
const organic = z.object({
  title: z.string(),
  link: z.string(),
  snippet: optional,
});
const search = z.object({
  organic: z.array(organic),
  knowledgeGraph: z.object({ website: optional }).nullish(),
});
const place = z.object({
  title: z.string(),
  url: optional,
  address: optional,
  categoryName: optional,
  website: optional,
  phone: optional,
  description: optional,
  permanentlyClosed: z.boolean().nullish(),
  temporarilyClosed: z.boolean().nullish(),
  reviewsCount: z.number().nullish(),
});
type Hit = z.infer<typeof organic>;
type Candidate = {
  name: string;
  url: string;
  text: string;
  source: string;
  location: string;
  signal: string;
  phone: string;
};
const platforms =
  /(^|\.)(?:facebook\.com|instagram\.com|linkedin\.com|tiktok\.com|youtube\.com|wa\.me|whatsapp\.com|yelp\.com|bizsouthasia\.com|businesslist\.pk|pakbiz\.com|foursquare\.com|tripadvisor\.com|justdial\.com|google\.com|goo\.gl|maps\.apple\.com|x\.com|yellowpages\.com)$/i;
function host(link: string) {
  try {
    const u = new URL(link);
    return /^https?:$/.test(u.protocol) && !u.username && !u.password
      ? u.hostname.replace(/^www\./, "")
      : "";
  } catch {
    return "";
  }
}
const folded = (s: string) => s.toLowerCase().replace(/[^\p{L}\d]/gu, "");
const same = (a: string, b: string) => folded(a).includes(folded(b));
const searchUrl = (q: string) =>
  "https://www.google.com/search?hl=en&q=" + encodeURIComponent(q);
const mapsUrl = (q: string) =>
  "https://www.google.com/maps/search/" + encodeURIComponent(q) + "/?hl=en";
const city = (b: Brief) => b.location.split(",")[0].trim();
function category(b: Brief, text: string) {
  const terms = b.category
    .toLowerCase()
    .split(/\s+/)
    .filter(
      (t) =>
        t.length > 2 &&
        !/^(?:public|private|local|best|small|near|independent)$/.test(t),
    )
    .map((t) => t.replace(/ies$/, "y").replace(/s$/, ""));
  return terms.length > 0 && terms.every((t) => same(text, t));
}
function external(text: string) {
  const urls =
    text.match(
      /(?:https?:\/\/|www\.)[^\s)\]]+|(?<![\w@.])[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|edu|pk|co|io|in|ae|biz|online|site|store|uk)\b/gi,
    ) || [];
  return urls.some((s) => {
    const h = host(s.startsWith("http") ? s : "https://" + s);
    return h && !platforms.test(h);
  });
}
function listing(hit: Hit) {
  const h = host(hit.link);
  if (
    !h ||
    !platforms.test(h) ||
    /(^|\.)(google\.com|goo\.gl|wa\.me|whatsapp\.com)$/.test(h)
  )
    return false;
  const path = new URL(hit.link).pathname;
  return (
    !/\/(groups|posts|reels?|p|explore|videos|hashtag|watch|events|photos|status|marketplace|search|categories)(\/|$)/i.test(
      path,
    ) && path.length > 1
  );
}
function nameOf(hit: Hit) {
  return clean(hit.title.split(/\s+[-–—|·]\s+|\s*\(@|\s*\|/)[0])
    .replace(/\s*\(.*?\)$/, "")
    .trim();
}
function usable(name: string) {
  return (
    name.length >= 3 &&
    name.length <= 90 &&
    !/(?:\btop \d+|\blist of|best \d+|directory|near me|[?!]|\.{3}|https?:|^home$|how to|^find |^contact )/i.test(
      name,
    )
  );
}
function fromSearch(hit: Hit, b: Brief): Candidate | null {
  if (!listing(hit)) return null;
  const name = nameOf(hit),
    text = clean(hit.title + " " + (hit.snippet || ""));
  if (
    !usable(name) ||
    !same(text, city(b)) ||
    !category(b, text) ||
    external(text)
  )
    return null;
  return {
    name,
    url: hit.link,
    text,
    source: "Google Search",
    location: city(b),
    signal: "",
    phone: "",
  };
}
function mapCandidates(data: unknown, b: Brief, blocked: Set<string>) {
  const out: Candidate[] = [];
  for (const raw of Array.isArray(data) ? data : [data]) {
    const p = place.safeParse(raw);
    if (!p.success) continue;
    const r = p.data;
    if (
      r.temporarilyClosed ||
      r.permanentlyClosed ||
      (r.website?.trim() &&
        (!host(r.website) || !platforms.test(host(r.website))))
    ) {
      blocked.add(folded(r.title));
      continue;
    }
    if (!r.url || !/(^|\.)google\.com$/.test(host(r.url)) || !usable(r.title))
      continue;
    const text = clean(
      [
        r.title,
        r.categoryName,
        r.address,
        r.phone ? "Phone: " + r.phone : "",
        r.description,
        r.reviewsCount ? r.reviewsCount + " Google reviews" : "",
      ]
        .filter(Boolean)
        .join(" · "),
    );
    if (
      !same(r.address || "", city(b)) ||
      !category(b, [r.title, r.categoryName].join(" ")) ||
      external(text)
    )
      continue;
    out.push({
      name: r.title,
      url: r.url,
      text,
      source: "Google Maps",
      location: r.address || city(b),
      phone: r.phone || "",
      signal:
        r.reviewsCount && r.reviewsCount > 0
          ? r.reviewsCount + " Google reviews"
          : "",
    });
  }
  return out;
}
function matches(hit: Hit, c: Candidate) {
  const text = hit.title + " " + (hit.snippet || "");
  const digits = c.phone.replace(/\D/g, "");
  return (
    same(text, c.name) ||
    (digits.length >= 9 && text.replace(/\D/g, "").includes(digits.slice(-9)))
  );
}
export function checkBusiness(
  c: Candidate,
  b: Brief,
  raw: unknown,
  check: string,
) {
  const parsed = search.safeParse(raw);
  if (
    !parsed.success ||
    !parsed.data.organic.length ||
    parsed.data.knowledgeGraph?.website
  )
    return null;
  const hits = parsed.data.organic;
  const own = hits.some((hit) => {
    const h = host(hit.link);
    if (!h) return true;
    if (h === "sites.google.com" && matches(hit, c)) return true;
    if (platforms.test(h))
      return matches(hit, c) && external(hit.snippet || "");
    const stem = folded(h.split(".")[0]);
    const words = c.name
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(
        (w) =>
          w.length >= 4 &&
          !/^(?:college|school|salon|clinic|medical|centre|center|beauty|private|services|restaurant)$/.test(
            w,
          ),
      );
    return (
      matches(hit, c) ||
      words.some((w) => stem.includes(w)) ||
      same(hit.title, c.name.split(/[,|]/)[0])
    );
  });
  if (own) return null;
  const related = hits.filter(
    (hit) =>
      matches(hit, c) &&
      listing(hit) &&
      same(hit.title + " " + hit.snippet, city(b)),
  );
  if (!related.length) return null;
  const pages: Page[] = [{ url: c.url, text: c.text }];
  for (const hit of related) {
    if (
      !usable(nameOf(hit)) ||
      (!same(nameOf(hit), c.name) && !same(c.name, nameOf(hit)))
    )
      continue;
    const text = clean(hit.title + " " + (hit.snippet || ""));
    if (!pages.some((p) => p.text === text))
      pages.push({ url: hit.link, text });
  }
  const details = contacts(pages);
  const first = channels.flatMap((k) => details[k])[0];
  if (!first) return null;
  const signal =
    /\b(?:book(?:ing|ings)?|order(?:s)?|appointment(?:s)?|reservation(?:s)?|admissions?|enquir(?:y|ies)|apply now|call us|whats\s*app|dm us|contact us|register now|delivery|request a quote)\b/i;
  const index = pages.findIndex((p) => signal.test(p.text));
  if (index < 0 && !c.signal) return null;
  const source = Math.max(0, index),
    page = pages[source],
    pos = Math.max(0, page.text.search(signal));
  const quote = page.text.slice(Math.max(0, pos - 60), pos + 115);
  const indicator =
    index >= 0
      ? "The published listing mentions “" + page.text.match(signal)![0] + "”."
      : "The Maps listing shows public customer reviews. Confirm how this business handles inquiries.";
  const report: Report = {
    ...assess(
      {
        name: c.name,
        location: c.location,
        match: true,
        relevance: "partial",
        fit: "direct",
        contact: first.value,
        service: "First business website",
        findings: [
          {
            source,
            status: "Potential",
            quote,
            observation:
              indicator +
              " No independent website was identified in the checked results. Verify directly before outreach.",
            solution:
              "Offer a mobile-friendly page with services, location and a clear inquiry option if the business confirms it needs a site." +
              (b.service && b.service !== "Website development"
                ? " Ask which of these services would also be relevant before proposing extras: " +
                  b.service +
                  "."
                : ""),
          },
        ],
      },
      pages,
    ),
    contacts: details,
    listing: { source: c.source, check, checkedAt: new Date().toISOString() },
  };
  report.sources = [...new Set([...report.sources, check])];
  return {
    name: c.name,
    url: c.url,
    domain:
      "listing-" +
      folded(c.name) +
      "-" +
      folded(b.areas?.length ? b.location : city(b)),
    report,
  };
}

export async function* prospects(
  b: Brief,
  agent: Pick<Agent, "google">,
  log: (s: string) => Promise<void>,
) {
  const target = b.category + " " + b.location;
  const seen = new Set<string>(),
    lookups = new Set<string>(),
    blocked = new Set<string>();
  let checks = 0,
    failures = 0;
  const budget = Math.min(60, Math.max(10, b.count * 4));
  const candidates: Candidate[] = [];
  const seedNames = new Set<string>();
  // Use the final editable text, so changing a generated priority changes discovery.
  const terms = [
    [/\bwhats\s*app\b/i, "WhatsApp"],
    [/\be-?mails?\b/i, "email"],
    [/\b(?:phone|telephone|mobile)\b/i, "phone"],
    [/\b(?:bookings?|appointments?|reservations?)\b/i, "booking"],
    [/\b(?:orders?|ordering|delivery)\b/i, "order"],
    [/\breviews?\b/i, "reviews"],
    [/\bsocial (?:media|profiles?)\b/i, "Instagram"],
  ] as const;
  const priority = terms
    .filter(([pattern]) => pattern.test(b.query))
    .map(([, term]) => term);
  const hints = priority.length ? " (" + priority.join(" OR ") + ")" : "";
  const queries = [
    target +
      hints +
      " (site:facebook.com OR site:instagram.com) contact -inurl:posts -inurl:groups -inurl:reel",
    target + " phone directory",
    target + " " + b.query.slice(0, 240) + " contact",
  ];
  for (let round = 0; round < queries.length; round++) {
    if (b.maps !== false && round === 0) {
      await log("Looking up Google Maps · " + target);
      try {
        candidates.push(
          ...mapCandidates(
            await agent.google(mapsUrl(target), true),
            b,
            blocked,
          ),
        );
      } catch (e) {
        if (/401|402|429/.test(String(e))) throw e;
        failures++;
      }
    }
    await log(
      b.google !== false
        ? "Finding public Google Search profiles"
        : "Finding names for Google Maps checks",
    );
    try {
      const data = search.parse(await agent.google(searchUrl(queries[round])));
      for (const hit of data.organic) {
        const name = nameOf(hit);
        if (
          usable(name) &&
          category(b, hit.title) &&
          !/\b(?:list|near|best|top|directory|colleges in|schools in)\b/i.test(
            name,
          ) &&
          (listing(hit) || !platforms.test(host(hit.link)))
        )
          seedNames.add(name);
        const c = fromSearch(hit, b);
        if (c && b.google !== false) candidates.push(c);
      }
    } catch (e) {
      if (/401|402|429/.test(String(e))) throw e;
      failures++;
    }
    if (b.maps !== false)
      for (const name of seedNames) {
        if (lookups.has(name) || lookups.size >= budget) continue;
        lookups.add(name);
        await log("Checking Maps listing · " + name);
        try {
          const found = mapCandidates(
            await agent.google(mapsUrl(name + " " + b.location), true),
            b,
            blocked,
          );
          candidates.unshift(
            ...found.filter((c) => same(c.name, name) || same(name, c.name)),
          );
        } catch (e) {
          if (/401|402|429/.test(String(e))) throw e;
          failures++;
        }
      }
    for (const c of candidates.splice(0)) {
      const key = folded(c.name);
      if (
        seen.has(key) ||
        [...blocked].some(
          (s) => s.length >= 4 && (s.includes(key) || key.includes(s)),
        )
      )
        continue;
      seen.add(key);
      if (checks++ >= budget) return;
      const check = searchUrl(
        '"' + c.name + '" ' + b.location + " official website contact",
      );
      await log("Checking for an existing website · " + c.name);
      try {
        const result = checkBusiness(c, b, await agent.google(check), check);
        if (result) yield result;
      } catch (e) {
        if (/401|402|429/.test(String(e))) throw e;
        failures++;
      }
    }
  }
  if (failures && !seen.size)
    throw new ProviderError(
      "Could not verify Google listings. Retry or broaden the location",
    );
}
