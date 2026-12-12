const test = require("node:test");
const { allowed } = require("../.worker/lib/access");
test("robots policy applies the longest matching public rule", () => {
  const policy =
    "User-agent: *\nDisallow: /private/*\nAllow: /private/public$\nUser-agent: another\nDisallow: /";
  assert.equal(allowed("https://example.org/private/data", policy), false);
  assert.equal(allowed("https://example.org/private/public", policy), true);
  assert.equal(
    allowed("https://example.org/private/public/other", policy),
    false,
  );
  assert.equal(allowed("https://example.org/about", policy), true);
});
const assert = require("node:assert/strict");
const { assess, brief, demo } = require("../.worker/lib/model");
const { domain } = require("../.worker/lib/providers");
const { extractCandidate } = require("../.worker/lib/fallback");
test("repeated headings keep the business name only", () => {
  assert.equal(
    require("../.worker/lib/fallback").candidateName(
      "Why Example College ? **Example College",
    ),
    "Example College",
  );
});
test("gateway outage keeps only source-matched candidates below qualification", () => {
  const page = {
    url: "https://example.org/",
    text: "Example College in Lahore. Contact us at office@example.org for admissions.",
  };
  const match = extractCandidate(
    demo,
    [page],
    "Example College",
    "LLM HTTP 403",
  );
  assert.equal(match.name, "Example College");
  assert.equal(match.report.reviewReason, "LLM HTTP 403");
  assert.ok(match.report.score < 65);
  assert.equal(match.report.findings[0].url, page.url);
  assert.equal(
    extractCandidate(demo, [page], "Other College", "offline"),
    null,
  );
  assert.equal(
    extractCandidate(
      { ...demo, location: "Karachi" },
      [page],
      "Example College",
      "offline",
    ),
    null,
  );
});
const pages = [
  {
    url: "https://example.org",
    text: "Call to arrange an appointment. hello@example.org",
  },
];
function evaluate(
  status,
  quote = "Call to arrange an appointment.",
  source = 0,
  contact = "hello@example.org",
) {
  return assess(
    {
      findings: [
        {
          quote,
          status,
          source,
          observation: "Phone scheduling",
          solution: "Explore online scheduling",
        },
      ],
      contact,
      relevance: "direct",
      fit: "direct",
    },
    pages,
  );
}
test("only exact quotes at the referenced page earn points", () => {
  assert.equal(evaluate("Confirmed").score, 100);
  assert.equal(
    evaluate("Confirmed", "unverified statement").findings.length,
    0,
  );
  assert.equal(evaluate("Confirmed", undefined, 1).confidence, "Low");
  assert.equal(evaluate("Potential").score, 79);
  assert.ok(evaluate("Unknown").score < 65);
  assert.equal(
    evaluate("Confirmed", undefined, 0, "wrong@example.org").score,
    90,
  );
});
test("reject unsupported absence claims even with a real quote", () => {
  assert.equal(
    assess(
      {
        contact: "",
        findings: [
          {
            status: "Confirmed",
            source: 0,
            quote: pages[0].text,
            observation: "No online booking available",
            solution: "Review scheduling",
          },
        ],
      },
      pages,
    ).findings.length,
    0,
  );
});
test("validate search limits and normalize business domains", () => {
  assert.ok(brief.safeParse(demo).success);
  assert.ok(!brief.safeParse({ ...demo, count: 51 }).success);
  assert.equal(domain("https://www.example.org/path"), "example.org");
  for (const url of [
    "javascript:alert(1)",
    "https://localhost",
    "http://127.0.0.1",
    "https://a:b@example.org",
  ])
    assert.equal(domain(url), "");
});

const {
  summary,
  locationError,
  splitLocations,
} = require("../.worker/lib/locations");
test("location quotas, nationwide labels and legacy jobs", () => {
  const areas = [
    { country: "PK", city: "Lahore" },
    { country: "GB", city: "" },
  ];
  assert.equal(summary(areas), "Lahore, Pakistan; United Kingdom");
  const input = {
    query: "Find 5 dentists in Lahore, Pakistan and United Kingdom",
    count: 5,
  };
  assert.deepEqual(splitLocations(input), [input]);
  const parts = splitLocations({ ...input, areas });
  assert.deepEqual(
    parts.map((p) => [p.location, p.count]),
    [
      ["Lahore, Pakistan", 3],
      ["United Kingdom", 2],
    ],
  );
  assert.ok(!parts[1].query.includes("Lahore"));
  assert.equal(locationError(areas, 5), "");
  assert.ok(locationError(areas, 1));
  assert.ok(locationError([...areas, { country: "PK", city: " lahore " }], 5));
  assert.ok(locationError([...areas, { country: "GB", city: "London" }], 5));
});

test("combined research respects totals and separates business types per city", () => {
  const { researchSections } = require("../.worker/lib/locations");
  const input = {
    query: "Find 6 dentists",
    focus: "both",
    count: 6,
    areas: [
      { city: "Lahore", country: "PK" },
      { city: "Karachi", country: "PK" },
    ],
  };
  const parts = researchSections(input);
  assert.deepEqual(
    parts.map((x) => [x.location, x.focus, x.count]),
    [
      ["Lahore, Pakistan", "audit", 1],
      ["Lahore, Pakistan", "new", 2],
      ["Karachi, Pakistan", "audit", 2],
      ["Karachi, Pakistan", "new", 1],
    ],
  );
  assert.equal(researchSections({ ...input, focus: "new" }).length, 2);
});
