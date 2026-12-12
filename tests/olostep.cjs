const test = require("node:test");
const assert = require("node:assert/strict");
const { researchAgent } = require("../.worker/lib/providers");
test("query generator uses only the brief and selected preferences on OpenRouter Free", async (t) => {
  const { generateQuery } = require("../.worker/lib/providers");
  const saved = process.env;
  process.env = { ...saved, OPENROUTER_API_KEY: "test-only" };
  t.after(() => {
    process.env = saved;
  });
  const draft = "Find 3 salons in Lahore with WhatsApp booking.";
  t.mock.method(global, "fetch", async (url, options) => {
    assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
    const body = JSON.parse(options.body);
    assert.equal(body.model, "openrouter/free");
    const brief = JSON.parse(body.messages[1].content);
    assert.equal(brief.category, "Salons");
    assert.equal(brief.location, "Lahore");
    assert.deepEqual(brief.sources, ["Google Maps"]);
    assert.deepEqual(brief.preferences, ["WhatsApp", "Bookings"]);
    assert.equal(brief.query, undefined);
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ query: draft }) } }],
    });
  });
  const result = await generateQuery({
    category: "Salons",
    location: "Lahore",
    service: "Website development",
    focus: "new",
    google: false,
    count: 3,
    preferences: ["WhatsApp", "Bookings"],
    query: "manual draft",
  });
  assert.equal(result.query, draft);
});
test("OpenRouter uses free models only and never falls back to legacy keys", async (t) => {
  const { plan } = require("../.worker/lib/providers");
  const saved = process.env;
  process.env = {
    ...saved,
    OPENROUTER_API_KEY: "",
    LLM_API_KEY: "unused",
    LLM_MODEL: "paid",
    NEON_AI_GATEWAY_TOKEN: "unused",
  };
  t.after(() => {
    process.env = saved;
  });
  const calls = [];
  t.mock.method(global, "fetch", async (url, options) => {
    calls.push([
      url,
      JSON.parse(options.body).model,
      options.headers.Authorization,
    ]);
    return new Response(null, { status: 402 });
  });
  await assert.rejects(plan({}), /OPENROUTER_API_KEY/);
  assert.equal(calls.length, 0);
  process.env.OPENROUTER_API_KEY = "test-only";
  await assert.rejects(plan({}), /402/);
  assert.deepEqual(calls, [
    [
      "https://openrouter.ai/api/v1/chat/completions",
      "openrouter/free",
      "Bearer test-only",
    ],
  ]);
});
test("Map filters off-site links, Answers requires a source, and monitor operations use the saved ID", async (t) => {
  const key = process.env.OLOSTEP_API_KEY;
  process.env.OLOSTEP_API_KEY = "test";
  t.after(() => {
    if (key) process.env.OLOSTEP_API_KEY = key;
    else delete process.env.OLOSTEP_API_KEY;
  });
  const root = "https://example.org";
  let cost = 0;
  const agent = researchAgent(async (n) => {
    cost += n;
  });
  const calls = [];
  const replies = [
    {
      urls: [
        root,
        root + "/contact",
        root + "/contact",
        "https://elsewhere.org",
      ],
      credits_consumed: 1,
    },
    {
      result: { json_content: JSON.stringify({ answer: "test" }), sources: [] },
    },
    { id: "monitor1", status: "provisioning" },
    { status: "active" },
    { data: [] },
    {},
  ];
  t.mock.method(global, "fetch", async (url, options) => {
    calls.push([
      new URL(url).pathname,
      options.method,
      JSON.parse(options.body || "{}"),
    ]);
    return Response.json(replies.shift());
  });
  assert.deepEqual(await agent.map(root), [root + "/contact"]);
  assert.equal(cost, 1);
  await assert.rejects(
    agent.answer(root, "Where is it?"),
    /matching official source/,
  );
  const created = await agent.monitor(root);
  const updated = await agent.events(created.id);
  assert.equal(updated.status, "active");
  await agent.stop(created.id);
  assert.equal(calls[2][2].frequency, "every day at 9am");
  assert.deepEqual(calls[2][2].source_policy.include_urls, [root]);
  assert.equal(calls[4][0], "/v1/monitors/monitor1/events");
  assert.deepEqual(calls[5].slice(0, 2), ["/v1/monitors/monitor1", "DELETE"]);
});

test("query outages produce a labeled draft without leaking provider details", async (t) => {
  const { generateQuery } = require("../.worker/lib/providers");
  const saved = process.env;
  process.env = { ...saved, OPENROUTER_API_KEY: "test-only" };
  t.after(() => {
    process.env = saved;
  });
  let calls = 0;
  t.mock.method(global, "fetch", async () => {
    calls++;
    if (calls <= 2) throw new TypeError("private network details");
    if (calls === 3)
      return new Response("busy", {
        status: 429,
        headers: { "retry-after": "60" },
      });
    return new Response("bad json");
  });
  for (const expected of [/connect/, /rate limit/, /unreadable/]) {
    const result = await generateQuery({
      category: "Dentists",
      location: "Lahore",
      count: 5,
      service: "Website development, SEO",
      focus: "new",
      google: false,
      preferences: ["Phone"],
    });
    assert.match(result.notice, expected);
    assert.match(result.notice, /local draft/);
    assert.doesNotMatch(result.notice, /private/);
    assert.match(result.query, /5 Dentists in Lahore using Google Maps/);
    assert.match(result.query, /Website development, SEO.*Phone/);
  }
});
