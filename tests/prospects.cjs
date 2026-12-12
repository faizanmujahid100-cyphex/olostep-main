const test = require("node:test");
const assert = require("node:assert/strict");
const { prospects } = require("../.worker/lib/prospects");
const { contacts } = require("../.worker/lib/contacts");
const { newWebsite } = require("../.worker/lib/model");
const { rows, csv, excel } = require("../.worker/lib/export");
const { unzipSync, strFromU8 } = require("fflate");
const input = {
  service: "Website development",
  query: "Find salons in Lahore",
  category: "salons",
  location: "Lahore",
  count: 2,
  google: true,
  maps: true,
};
const hit = {
  title: "Example Salon (@example)",
  link: "https://instagram.com/example/",
  snippet:
    "Lahore · Call: +1 202-555-0111 · Book on WhatsApp: +1 202-555-0112 · hello@example.org",
};
const listing = {
  title: "Example Salon",
  url: "https://www.google.com/maps/place/?q=place_id:test",
  address: "Lahore",
  phone: "+1 202-555-0111",
  reviewsCount: 5,
};
async function run(b, place, check = { organic: [hit] }) {
  const response = {
    google: async (url, map) =>
      map ? place : url.includes("official") ? check : { organic: [hit] },
  };
  const all = [];
  for await (const result of prospects(b, response, async () => {}))
    all.push(result);
  return all;
}
test("website work starts in first-site mode with explicit audit override", () => {
  assert.equal(newWebsite(input), true);
  assert.equal(newWebsite({ ...input, focus: "audit" }), false);
});
test("existing websites, closed listings and unverified search results are excluded", async () => {
  for (const change of [
    { website: "https://example.org" },
    { permanentlyClosed: true },
    { temporarilyClosed: true },
  ]) {
    assert.equal((await run(input, { ...listing, ...change })).length, 0);
  }
  for (const check of [
    { organic: [] },
    { organic: [hit], knowledgeGraph: { website: "https://example.org" } },
    {
      organic: [
        hit,
        { title: "Example Salon home", link: "https://example.org" },
      ],
    },
  ]) {
    assert.equal((await run(input, listing, check)).length, 0);
  }
});
test("Maps and Search respect the selected sources and deduplicate profiles", async () => {
  for (const [google, maps, source] of [
    [true, true, "Google Maps"],
    [false, true, "Google Maps"],
    [true, false, "Google Search"],
  ]) {
    const found = await run({ ...input, google, maps }, listing);
    assert.equal(found.length, 1);
    assert.equal(found[0].report.listing.source, source);
    assert.equal(found[0].report.findings[0].status, "Potential");
  }
});
test("phone is not guessed as WhatsApp, and explicit WhatsApp links are recognized", () => {
  const r = contacts([
    {
      url: hit.link,
      text: "Phone: +1 202-555-0107 · https://wa.me/12025550109",
    },
  ]);
  assert.deepEqual(
    r.phone.map((p) => p.value),
    ["+1 202-555-0107"],
  );
  assert.deepEqual(
    r.whatsapp.map((p) => p.value),
    ["+12025550109"],
  );
});
test("CSV and XLSX keep each contact separate and leave the website blank", async () => {
  const [lead] = await run(input, listing);
  const leads = [
    {
      ...lead,
      phase: "New",
      proposal: "",
      jobId: "job",
      score: lead.report.score,
    },
  ];
  const [header, row] = rows(leads);
  const record = Object.fromEntries(header.map((k, i) => [k, row[i]]));
  assert.equal(record.Website, "");
  assert.equal(record.Email, "hello@example.org");
  assert.equal(record.Phone, "+1 202-555-0111");
  assert.equal(record.WhatsApp, "+1 202-555-0112");
  assert.ok(csv(leads).includes('"Email","Phone","WhatsApp"'));
  const sheet = strFromU8(unzipSync(excel(leads))["xl/worksheets/sheet1.xml"]);
  for (const value of [record.Email, record.Phone, record.WhatsApp])
    assert.ok(sheet.includes(value));
});
