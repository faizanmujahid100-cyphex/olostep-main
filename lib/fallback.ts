import { assess, clean, type Brief, type Page, type Report } from "./model";
export function candidateName(raw: string) {
  const parts = clean(raw)
    .split(/\*\*|\s+\?\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const name =
    parts.find((s) =>
      parts.some((other) => other !== s && other.endsWith(s)),
    ) ||
    parts[0] ||
    "";
  return name
    .replace(
      /^(?:home|welcome to|about us|admissions?\s+(?:at\s+)?)\s*[-–—:|]?\s*/i,
      "",
    )
    .trim();
}
export function extractCandidate(
  input: Brief,
  pages: Page[],
  title: string,
  reason: string,
) {
  const city = input.location.split(",")[0].trim();
  const terms = input.category
    .toLowerCase()
    .split(/\s+/)
    .filter(
      (t) =>
        t.length > 2 &&
        ![
          "private",
          "public",
          "local",
          "business",
          "services",
          "best",
        ].includes(t),
    )
    .map((t) => t.replace(/ies$/, "y").replace(/s$/, ""));
  if (
    !city ||
    !terms.length ||
    /\b(top \d+|list of|directory|best \d+|rankings)\b/i.test(title)
  )
    return null;
  const content = pages.map((p) => p.text).join(" ");
  const lower = content.toLowerCase();
  if (!lower.includes(city.toLowerCase())) return null;
  const relevant = (s: string) =>
    terms.some((t) => s.toLowerCase().includes(t));
  const candidates = [
    ...title.split(/\s+[-|–—:]\s*|\||:/),
    ...Array.from(
      content.matchAll(/(?:^|\s)#{1,3}\s+([^#[\]()|]{5,95})(?=\s*[#[\]()|])/g),
      (m) => m[1],
    ),
  ];
  const name = candidates
    .map(candidateName)
    .find(
      (s) =>
        s.length >= 5 &&
        s.length < 105 &&
        !/^(?:why|what|how|explore)\b|[?*]/i.test(s) &&
        relevant(s) &&
        lower.includes(s.toLowerCase()) &&
        !/\b(list|best|top|admissions?|apply|contact us|welcome|news|colleges in|login)\b/i.test(
          s,
        ),
    );
  if (!name) return null;
  const contact =
    content.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0] ||
    content.match(/\+?\d[\d ()-]{7,16}\d/)?.[0] ||
    "";
  const signal =
    /\b(admissions?|apply online|enquir(?:y|ies)|appointments?|book now|request a quote|order online|contact us)\b/i;
  const source = pages.findIndex((p) => signal.test(p.text));
  const text = pages[source]?.text || "";
  const index = text.search(signal);
  const label = text.match(signal)?.[0] || "";
  const quote = text.slice(Math.max(0, index - 35), index + 95);
  const solution =
    "Review the steps from the published information to a completed inquiry and test a focused landing page.";
  const report: Report = {
    ...assess(
      {
        name,
        location: city,
        contact,
        match: true,
        relevance: "partial",
        fit: "partial",
        service: input.service || "Website inquiry review",
        findings:
          source >= 0 && quote.length >= 10
            ? [
                {
                  status: "Potential",
                  quote,
                  source,
                  observation:
                    "The site mentions “" +
                    label +
                    "”. Verify whether visitors can easily take the next step.",
                  solution,
                },
              ]
            : [],
      },
      pages,
    ),
    reviewReason: reason,
  };
  return { name, report };
}
