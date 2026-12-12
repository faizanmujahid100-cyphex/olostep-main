const test = require("node:test");
const assert = require("node:assert/strict");
const { csv, excel } = require("../.worker/lib/export");
const { unzipSync, strFromU8 } = require("fflate");
const sample = [
  {
    name: "=2+3",
    url: "https://example.org/",
    phase: "New",
    proposal: 'اردو, "English"\nLine 2',
    score: 75,
    jobId: "test",
    report: {
      location: "Lahore",
      contact: "+12345",
      contactUrl: "",
      confidence: "Medium",
      service: "Web & SEO",
      findings: [
        {
          quote: "<text>",
          url: "https://example.org/",
          status: "Potential",
          observation: "Review",
          solution: "Check",
        },
      ],
      sources: ["https://example.org/"],
    },
  },
];
test("CSV protects formula cells and preserves multiline Urdu", () => {
  const data = csv(sample);
  assert.ok(data.startsWith("\ufeff"));
  assert.ok(data.includes("'=2+3"));
  assert.ok(data.includes("'+" + "12345"));
  assert.ok(data.includes('اردو, ""English""\nLine 2'));
});
test("Excel contains numeric scores, text-only cells, escaped evidence and a filter", () => {
  const file = unzipSync(excel(sample));
  const sheet = strFromU8(file["xl/worksheets/sheet1.xml"]);
  assert.match(sheet, /<v>75<\/v>/);
  assert.ok(sheet.includes("&lt;text&gt;"));
  assert.ok(sheet.includes("اردو"));
  assert.ok(sheet.includes("A1:V2"));
  assert.ok(!sheet.includes("<f>"));
});
