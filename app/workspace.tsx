"use client";

import { signOut } from "./actions";
import { useState, useEffect, useCallback, useRef } from "react";
import {
  LogOut,
  LayoutDashboard,
  Radar as Scope,
  Building2,
  FileText,
  History,
  Plus,
  ArrowRight,
  ArrowUpRight,
  Sun,
  Moon,
  UsersRound,
  BadgeCheck,
  ChartNoAxesColumn,
  Layers,
  Menu,
  X,
  Search,
  Copy,
  Download,
  Save,
  Sparkles,
  ChevronRight,
  PanelLeft,
  BookOpen,
  Compass,
  MapPin,
  Clock3,
  Activity,
} from "lucide-react";
import { Button as B } from "./ui/button";
import { Radar } from "./radar";
import { LocationPicker } from "./location-picker";
import { locationError, summary } from "../lib/locations";
import { CategoryPicker } from "./category-picker";
import { Exports, Intelligence, Preview } from "./explorer";
import {
  demo,
  queryOptions,
  serviceOptions,
  phases,
  newWebsite,
  type Job,
  type Lead,
  type Brief,
} from "../lib/model";
import { channels, display } from "../lib/contacts";
import { Channel, LeadTable } from "./lead-table";
const nav = [
  "Dashboard",
  "AI Research",
  "Leads Explorer",
  "Proposal Studio",
  "Research History",
  "Lead Details",
  "Workspace setup",
];
const icons = [LayoutDashboard, Scope, Building2, FileText, History];
const stamp = (date: string) =>
  new Date(date).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const active = (j: Job) => ["Running", "Queued"].includes(j.status);
const empty = {
  query: "",
  location: "",
  areas: [{ country: "", city: "" }],
  service: "Website development",
  category: "",
  count: 10,
};
async function request(body?: object) {
  const res = await fetch(
    "/api/scout",
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  ).catch(() => {
    throw Error(
      "Cannot reach Scout at " +
        window.location.origin +
        ". Run Start Scout.cmd, then reconnect. Check Research History before resubmitting.",
    );
  });
  if (res.status === 401) {
    window.location.replace("/login");
    throw Error("Session expired.");
  }
  const result = await res.json().catch(() => {
    throw Error(
      "Scout returned an unexpected response (HTTP " + res.status + ").",
    );
  });
  if (!res.ok) throw Error(result.error);
  return result;
}
export default function Home({ username }: { username: string }) {
  const [view, setView] = useState(0),
    [dark, theme] = useState(false),
    [mobile, toggle] = useState(false),
    [jobs, update] = useState<Job[]>([]),
    [mapsKey, setMapsKey] = useState(""),
    [setup, settings] = useState<string[]>([]),
    [loading, load] = useState(true),
    [busy, working] = useState(false),
    [error, fail] = useState(""),
    [notice, notify] = useState(""),
    [input, edit] = useState<Brief>(empty),
    [noGoal, setNoGoal] = useState(false),
    [preferences, setPreferences] = useState<(typeof queryOptions)[number][]>(
      [],
    ),
    [generating, setGenerating] = useState(false),
    [queryError, setQueryError] = useState(""),
    [previous, setPrevious] = useState<string | null>(null),
    [jobId, filterJob] = useState(""),
    [leadId, select] = useState(""),
    [query, search] = useState(""),
    [filter, refine] = useState("All leads"),
    [draft, write] = useState(""),
    [language, lang] = useState("English");
  const requestId = useRef(0);
  const refresh = useCallback(async () => {
    const serial = ++requestId.current;
    try {
      const data = await request();
      if (serial !== requestId.current) return;
      if (data.username !== username) {
        window.location.reload();
        return;
      }
      update(data.jobs);
      setMapsKey(data.mapsKey || "");
      settings(data.setup);
      fail("");
      // Recover pending work after a server restart, including dev mode.
      if (
        !data.setup.some((key: string) => key !== "OPENROUTER_API_KEY") &&
        data.jobs.some(
          (j: Job) =>
            (j.status === "Queued" &&
              Date.now() - Date.parse(j.updatedAt) > 12000) ||
            (j.status === "Running" &&
              Date.now() - Date.parse(j.updatedAt) > 180000),
        )
      )
        await request({ action: "resume" });
    } catch (e) {
      if (serial === requestId.current)
        fail(e instanceof Error ? e.message : "Could not load workspace");
    } finally {
      load(false);
    }
  }, [username]);
  useEffect(() => {
    const timer = setTimeout(() => {
      theme(localStorage.theme === "dark");
      void refresh();
    }, 0);
    const checkAccount = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", checkAccount);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkAccount);
    };
  }, [refresh]);
  useEffect(() => {
    if (jobs.some(active) || error) {
      let stopped = false;
      let timer: ReturnType<typeof setTimeout>;
      async function poll() {
        await refresh();
        if (!stopped) timer = setTimeout(poll, 6000);
      }
      timer = setTimeout(poll, error ? 6000 : 3500);
      return () => {
        stopped = true;
        clearTimeout(timer);
      };
    }
  }, [jobs, refresh, error]);
  const leads = jobs.flatMap((j) => j.leads),
    lead = leads.find((l) => l.id === leadId),
    job = jobs.find((j) => j.id === jobId);
  const qualified = leads.filter((l) => l.score >= 65);
  function go(i: number) {
    setView(i);
    toggle(false);
    notify("");
    filterJob("");
    search("");
    refine("All leads");
    window.scrollTo(0, 0);
  }
  function open(l: Lead, i = 5) {
    go(i);
    select(l.id);
    write(l.proposal);
  }
  function results(j: Job) {
    go(2);
    filterJob(j.id);
  }
  async function act(
    body: object,
    done?: (v: { id: string; proposal: string }) => void,
  ) {
    working(true);
    notify("");
    try {
      const v = await request(body);
      await refresh();
      done?.(v);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Request failed";
      if (message.startsWith("Cannot reach Scout")) fail(message);
      else notify(message);
    } finally {
      working(false);
    }
  }
  const start = (
    <B onClick={() => go(1)}>
      <Plus />
      New research
    </B>
  );
  const filtered = leads.filter(
    (l) =>
      (!jobId || l.jobId === jobId) &&
      [
        l.name,
        l.domain,
        l.report.location,
        l.report.service,
        ...channels.map((k) => display(l.report, k)),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (filter === "All leads" ||
        (filter === "No website found"
          ? !!l.report.listing
          : filter === "Website found"
            ? !l.report.listing
            : filter === "Qualified"
              ? l.score >= 65
              : filter === "Monitored"
                ? !!l.report.monitor
                : l.phase === filter)),
  );
  const selectedServices = input.service.split(", ").filter(Boolean);
  const firstSite = !noGoal && newWebsite(input);
  const audit = !noGoal && (!firstSite || input.focus === "both");
  const focus = firstSite && audit ? "both" : firstSite ? "new" : "audit";
  function chooseGoals(first: boolean, existing: boolean) {
    setNoGoal(!first && !existing);
    edit({
      ...input,
      focus: first && existing ? "both" : first ? "new" : "audit",
    });
  }
  const sourceMissing =
    firstSite && input.google === false && input.maps === false;
  const areas = input.areas ?? empty.areas;
  const minimum = areas.length * (focus === "both" ? 2 : 1);
  const areaError = locationError(areas, input.count);
  const goalError = noGoal
    ? "Choose at least one business type."
    : minimum > 50
      ? "Choose up to 25 locations for both business types."
      : focus === "both" && input.count < minimum
        ? "Set Total leads to at least " +
          minimum +
          " for both groups in each location."
        : "";

  const readyToGenerate = !!(
    !!input.service &&
    !areaError &&
    input.category.trim() &&
    input.location.trim() &&
    Number.isInteger(input.count) &&
    input.count >= 1 &&
    input.count <= 50 &&
    !goalError &&
    !sourceMissing
  );
  async function draftQuery() {
    if (!readyToGenerate || generating) return;
    setGenerating(true);
    setQueryError("");
    try {
      const { query, notice } = await request({
        action: "generateQuery",
        input: {
          ...input,
          query: undefined,
          preferences,
          focus,
        },
      });
      setQueryError(notice ?? "");
      setPrevious(input.query);
      edit({ ...input, query });
    } catch (e) {
      setQueryError(
        e instanceof Error ? e.message : "Could not generate a query.",
      );
    } finally {
      setGenerating(false);
    }
  }
  function history(j: Job) {
    return (
      <div className="job" key={j.id}>
        <button onClick={() => results(j)} className="text-left min-w-0 flex-1">
          <strong className="line-clamp-2">{j.input.query}</strong>
          {j.input.areas && <small>{j.input.location}</small>}
          <small>
            {stamp(j.createdAt)} · {j.leads.length}/{j.input.count} leads ·{" "}
            {j.credits} reported credits
          </small>
          <small>{j.stage}</small>
          {!!j.leads.length && (
            <small className="font-semibold">
              {j.leads
                .slice(0, 3)
                .map((l) => l.name)
                .join(" · ")}
              {j.leads.length > 3 ? " +" + (j.leads.length - 3) : ""}
            </small>
          )}
          {active(j) && <progress value={j.leads.length} max={j.input.count} />}
        </button>
        <span className="pill">{j.status}</span>
        {["Partial", "Failed"].includes(j.status) && (
          <B
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => act({ action: "retry", id: j.id })}
          >
            Retry
          </B>
        )}
        <B
          size="sm"
          variant="ghost"
          aria-label="View results"
          onClick={() => results(j)}
        >
          Results
          <ChevronRight />
        </B>
      </div>
    );
  }
  const blank = (
    <div className="blank">
      <div className="ico">
        <Scope />
      </div>
      <h3>No research yet</h3>
      <p>Run your first search to discover businesses.</p>
      <B variant="ghost" onClick={() => go(1)}>
        Start research <ArrowRight />
      </B>
    </div>
  );
  const editor = lead && (
    <section className="card stack">
      <div className="row">
        <h2>Business proposal</h2>
        <div className="flex gap-2">
          <select
            aria-label="Language"
            value={language}
            onChange={(e) => lang(e.target.value)}
          >
            <option>English</option>
            <option>Urdu</option>
          </select>
          <B
            disabled={busy || lead.report.confidence === "Low"}
            onClick={() =>
              act({ action: "draft", id: lead.id, language }, (v) =>
                write(v.proposal),
              )
            }
          >
            <Sparkles />
            {busy ? "Working…" : "Generate"}
          </B>
        </div>
      </div>
      {lead.report.confidence === "Low" && (
        <p>AI drafting needs a confirmed or potential finding.</p>
      )}
      <textarea
        aria-label="Proposal"
        dir="auto"
        rows={14}
        maxLength={10000}
        placeholder="Generate a proposal or write your own…"
        value={draft}
        onChange={(e) => write(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <B
          disabled={busy || !draft.trim()}
          onClick={() =>
            act({ action: "save", id: lead.id, proposal: draft }, () =>
              notify("Proposal saved"),
            )
          }
        >
          <Save />
          Save
        </B>
        <B
          disabled={!draft}
          variant="outline"
          onClick={() =>
            navigator.clipboard
              .writeText(draft)
              .then(() => notify("Copied"))
              .catch(() =>
                notify(
                  "Clipboard unavailable. Select and copy the text manually.",
                ),
              )
          }
        >
          <Copy />
          Copy
        </B>
        <B
          variant="outline"
          disabled={!draft}
          onClick={() => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(
              new Blob([draft], { type: "text/plain;charset=utf-8" }),
            );
            a.download = lead.domain + "-proposal.txt";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 5000);
          }}
        >
          <Download />
          Export .txt
        </B>
      </div>
    </section>
  );
  return (
    <div className={dark ? "dark shell" : "shell"}>
      {mobile && (
        <button
          className="overlay"
          aria-label="Close menu"
          onClick={() => toggle(false)}
        />
      )}
      <aside className={mobile ? "show" : ""}>
        <button onClick={() => go(0)} className="brand">
          <span>
            <Scope size={25} />
          </span>
          Cyphex <b>Scout</b>
        </button>
        <div className="caption">Workspace</div>
        {icons.map((Icon, i) => (
          <button
            className={
              "nav " + ((view === 5 ? 2 : view) === i ? "selected" : "")
            }
            key={i}
            onClick={() => go(i)}
          >
            <Icon />
            {nav[i]}
            {i === 2 && leads.length > 0 && (
              <small className="ml-auto">{leads.length}</small>
            )}
          </button>
        ))}
        <div className="mt-auto" />
        <button className="nav" onClick={() => go(6)}>
          <BookOpen />
          Setup guide
        </button>
        <form action={signOut}>
          <button className="nav" type="submit">
            <LogOut />
            Sign out
          </button>
        </form>
        <div className="account">
          <span>{username.slice(0, 2).toUpperCase()}</span>
          <div>
            <strong className="block truncate max-w-32">{username}</strong>
            <small>Private workspace</small>
          </div>
        </div>
      </aside>
      <main>
        <header>
          <button
            className="hamb"
            aria-label="Open menu"
            onClick={() => toggle(true)}
          >
            <Menu />
          </button>
          <PanelLeft className="panelIcon" aria-hidden="true" />
          <span className="crumb">Workspace</span>
          <ChevronRight size={15} className="crumb" />
          <strong>{nav[view]}</strong>
          <div className="ml-auto" />
          <B
            size="icon"
            variant="ghost"
            aria-label="Toggle theme"
            onClick={() => {
              theme(!dark);
              localStorage.theme = dark ? "light" : "dark";
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </B>
          {view !== 1 && start}
        </header>
        <article>
          {error && (
            <div className="alert">
              {error}{" "}
              <B variant="outline" onClick={refresh}>
                Reconnect
              </B>
            </div>
          )}
          {notice && (
            <button className="toast" onClick={() => notify("")}>
              {notice}
              <X size={16} />
            </button>
          )}
          {loading ? (
            <p role="status">Loading workspace…</p>
          ) : (
            <>
              {view === 0 && (
                <>
                  <h1>Dashboard</h1>
                  <p>Track your research, leads and business opportunities.</p>
                  <div className="hero">
                    <Radar />
                    <div className="relative">
                      <div className="kicker">
                        <Sparkles size={15} /> AI RESEARCH AGENT
                      </div>
                      <h2>Find your next client</h2>
                      <p>
                        Discover businesses, verify opportunities and draft
                        <br className="hidden sm:block" /> personalized
                        proposals with Scout.
                      </p>
                      <B variant="lime" onClick={() => go(1)}>
                        Start research <ArrowRight />
                      </B>
                    </div>
                  </div>
                  <div className="metrics">
                    {[UsersRound, BadgeCheck, ChartNoAxesColumn, Layers].map(
                      (Icon, i) => (
                        <div className="card metric" key={i}>
                          <div className="row">
                            <span>
                              {
                                [
                                  "Total leads",
                                  "Qualified leads",
                                  "Avg. opportunity score",
                                  "Research jobs",
                                ][i]
                              }
                            </span>
                            <div className={"ico c" + i}>
                              <Icon />
                            </div>
                          </div>
                          <b>
                            {
                              [
                                leads.length,
                                qualified.length,
                                leads.length
                                  ? Math.round(
                                      leads.reduce((n, l) => n + l.score, 0) /
                                        leads.length,
                                    )
                                  : "—",
                                jobs.length,
                              ][i]
                            }
                          </b>
                          {i === 2 && <span> / 100</span>}
                        </div>
                      ),
                    )}
                  </div>
                  <div className="split">
                    <section className="card">
                      <div className="row">
                        <h2>
                          <Activity />
                          Recent activity
                        </h2>
                        <B variant="ghost" size="sm" onClick={() => go(4)}>
                          View all <ArrowUpRight />
                        </B>
                      </div>
                      {jobs.length
                        ? [...jobs]
                            .sort((a, b) =>
                              b.updatedAt.localeCompare(a.updatedAt),
                            )
                            .slice(0, 3)
                            .map(history)
                        : blank}
                    </section>
                    <section className="card">
                      <h2>
                        <Layers />
                        Lead pipeline
                      </h2>
                      <div className="pipe">
                        {phases.map((p, i) => {
                          const n = leads.filter((l) => l.phase === p).length;
                          return (
                            <button
                              key={p}
                              onClick={() => {
                                go(2);
                                refine(p);
                              }}
                            >
                              <i
                                style={{
                                  background: [
                                    "#6097ea",
                                    "#9675df",
                                    "#eead44",
                                    "#27b07d",
                                    "#a3acb4",
                                  ][i],
                                }}
                              />
                              {p}
                              <span>
                                <em
                                  style={{
                                    width:
                                      (100 * n) / (leads.length || 1) + "%",
                                  }}
                                />
                              </span>
                              <strong>{n}</strong>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  </div>
                </>
              )}
              {view !== 0 && <h1>{nav[view]}</h1>}
              {view === 1 && (
                <>
                  <p>Describe the businesses you want Scout to investigate.</p>
                  <form
                    className="card stack"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (
                        generating ||
                        busy ||
                        goalError ||
                        areaError ||
                        !input.service
                      )
                        return;
                      if (firstSite && !input.category.trim()) {
                        document.getElementById("category-button")?.click();
                        return;
                      }
                      void act(
                        {
                          action: "start",
                          input: {
                            ...input,
                            focus,
                          },
                        },
                        (v) => {
                          go(2);
                          filterJob(v.id);
                        },
                      );
                    }}
                  >
                    <fieldset
                      className="stack min-w-0"
                      disabled={generating || busy}
                    >
                      <div className="row">
                        <h2>
                          <Compass />
                          Research brief
                        </h2>
                        <B
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setNoGoal(false);
                            edit(demo);
                            setPrevious(null);
                            setQueryError("");
                            setPreferences([]);
                          }}
                        >
                          Use Lahore example
                        </B>
                      </div>
                      <LocationPicker
                        areas={areas}
                        error={areas.some((a) => !a.country) ? "" : areaError}
                        change={(next) => {
                          edit({
                            ...input,
                            areas: next,
                            location: summary(next),
                          });
                          setPrevious(null);
                          setQueryError("");
                        }}
                      />
                      <div className="grid sm:grid-cols-2 gap-4">
                        <CategoryPicker
                          value={input.category}
                          required={firstSite}
                          onChange={(category) => edit({ ...input, category })}
                        />
                        <label>
                          Total leads
                          <input
                            type="number"
                            required
                            min={minimum}
                            max={50}
                            value={input.count || ""}
                            onChange={(e) =>
                              edit({ ...input, count: Number(e.target.value) })
                            }
                          />
                        </label>
                        <section
                          className="researchOptions serviceChoices sm:col-span-2"
                          role="group"
                          aria-labelledby="service-heading"
                        >
                          <div className="row">
                            <strong id="service-heading">Service types</strong>
                            <small aria-live="polite">
                              {selectedServices.length
                                ? selectedServices.length + " selected"
                                : "Select at least one service"}
                            </small>
                          </div>
                          <div className="grid sm:grid-cols-2 gap-2 mt-3">
                            {serviceOptions.map((option) => (
                              <label key={option}>
                                <input
                                  type="checkbox"
                                  checked={selectedServices.includes(option)}
                                  onChange={(e) => {
                                    const next = e.target.checked
                                      ? [...selectedServices, option]
                                      : selectedServices.filter(
                                          (v) => v !== option,
                                        );
                                    edit({
                                      ...input,
                                      service: next.join(", "),
                                    });
                                  }}
                                />
                                {option}
                              </label>
                            ))}
                          </div>
                        </section>
                      </div>
                      <div className="researchOptions">
                        <strong>Which businesses should Scout find?</strong>
                        <div className="grid sm:grid-cols-2 gap-3 mt-4">
                          <label>
                            <input
                              type="checkbox"
                              checked={firstSite}
                              onChange={(e) =>
                                chooseGoals(e.target.checked, audit)
                              }
                            />
                            <span>
                              Need a first website
                              <small>
                                Exclude businesses with a known website
                              </small>
                            </span>
                          </label>
                          <label>
                            <input
                              type="checkbox"
                              checked={audit}
                              onChange={(e) =>
                                chooseGoals(firstSite, e.target.checked)
                              }
                            />
                            <span>
                              Already have a website
                              <small>
                                Audit for redesign, marketing or SEO
                              </small>
                            </span>
                          </label>
                        </div>
                        {goalError ? (
                          <p className="mt-3" role="alert">
                            {goalError}
                          </p>
                        ) : (
                          <p className="mt-3">
                            {focus === "both"
                              ? "Total leads are split between both groups in each location."
                              : "Select one or both groups."}
                          </p>
                        )}
                      </div>
                      {firstSite && (
                        <div className="researchOptions">
                          <div className="row">
                            <strong>Find businesses on</strong>
                            <span className="pill">Olostep</span>
                          </div>
                          <div className="grid sm:grid-cols-2 gap-3 mt-4">
                            <label>
                              <input
                                type="checkbox"
                                checked={input.google !== false}
                                onChange={(e) =>
                                  edit({ ...input, google: e.target.checked })
                                }
                              />
                              <span>
                                Google Search
                                <small>Business profiles and directories</small>
                              </span>
                            </label>
                            <label>
                              <input
                                type="checkbox"
                                checked={input.maps !== false}
                                onChange={(e) =>
                                  edit({ ...input, maps: e.target.checked })
                                }
                              />
                              <span>
                                Google Maps
                                <small>
                                  Local listings without a business site
                                </small>
                              </span>
                            </label>
                          </div>
                          <p className="mt-3">
                            {sourceMissing
                              ? "Select at least one source."
                              : "Scout checks each name on Google for a website and looks for a public contact and a reason to offer a site. Confirm with the owner before outreach."}
                          </p>
                        </div>
                      )}
                      {audit && (
                        <div className="researchOptions">
                          <div className="row">
                            <strong>Website research</strong>
                            <span className="pill">Olostep</span>
                          </div>
                          <p>
                            Search and Scrape run on every job. Explore more
                            pages when the site needs a closer look.
                          </p>
                          <div className="grid sm:grid-cols-2 gap-3 mt-4">
                            <label>
                              <input
                                type="checkbox"
                                checked={input.map !== false}
                                onChange={(e) =>
                                  edit({ ...input, map: e.target.checked })
                                }
                              />
                              <span>
                                Map the site
                                <small>
                                  Discover links and read a relevant page
                                </small>
                              </span>
                            </label>
                            <label>
                              <input
                                type="checkbox"
                                checked={input.crawl !== false}
                                onChange={(e) =>
                                  edit({ ...input, crawl: e.target.checked })
                                }
                              />
                              <span>
                                Selective crawl
                                <small>
                                  Up to three pages for sparse results
                                </small>
                              </span>
                            </label>
                          </div>
                        </div>
                      )}
                      <section className="queryWriter" aria-busy={generating}>
                        <div className="row">
                          <label htmlFor="research-query">Search query</label>
                          <B
                            type="button"
                            size="sm"
                            disabled={generating || !readyToGenerate}
                            onClick={draftQuery}
                          >
                            <Sparkles />
                            {generating ? "Generating…" : "Generate query"}
                          </B>
                        </div>
                        <fieldset className="queryChips">
                          <legend>Optional priorities for OpenRouter</legend>
                          {queryOptions.map((option) => (
                            <label key={option}>
                              <input
                                type="checkbox"
                                checked={preferences.includes(option)}
                                onChange={(e) =>
                                  setPreferences(
                                    e.target.checked
                                      ? [...preferences, option]
                                      : preferences.filter((v) => v !== option),
                                  )
                                }
                              />
                              {option}
                            </label>
                          ))}
                        </fieldset>
                        <textarea
                          id="research-query"
                          required
                          minLength={4}
                          maxLength={600}
                          rows={4}
                          value={input.query}
                          placeholder="Write your own query or select priorities and click Generate query."
                          onChange={(e) => {
                            const query = e.target.value;
                            setPrevious(null);
                            setQueryError("");
                            edit({
                              ...input,
                              query,
                              count:
                                Number(
                                  query.match(
                                    /^\s*(?:find|research|discover|show me|get)\s+(\d{1,2})\b/i,
                                  )?.[1],
                                ) || input.count,
                            });
                          }}
                        />
                        <div className="row" aria-live="polite">
                          <small>
                            {generating
                              ? "Writing your query with OpenRouter Free…"
                              : !readyToGenerate
                                ? "Choose a location, category, service, valid lead count and source to generate."
                                : previous !== null
                                  ? "Draft ready. Edit it before starting research."
                                  : "OpenRouter Free · Generates text only. You can also type your own."}
                          </small>
                          {previous !== null && (
                            <B
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                edit({ ...input, query: previous });
                                setPrevious(null);
                                setQueryError("");
                              }}
                            >
                              Undo
                            </B>
                          )}
                        </div>
                        {queryError && (
                          <div className="alert mt-2" role="alert">
                            {queryError}
                          </div>
                        )}
                      </section>
                    </fieldset>
                    {setup.some(
                      (key) => audit || key !== "OPENROUTER_API_KEY",
                    ) && (
                      <button
                        type="button"
                        className="alert text-left"
                        onClick={() => go(6)}
                      >
                        Setup required · {setup.join(", ")} →
                      </button>
                    )}
                    <div className="row">
                      <small>
                        Live searches and website reads use Olostep credits.
                      </small>
                      <B
                        disabled={
                          busy ||
                          sourceMissing ||
                          generating ||
                          !!goalError ||
                          !!areaError ||
                          !input.service
                        }
                      >
                        <Scope />
                        Start research
                      </B>
                    </div>
                  </form>
                  {jobs.filter(active).map(history)}
                </>
              )}
              {view === 4 && (
                <section className="card">
                  {jobs.length ? jobs.map(history) : blank}
                </section>
              )}
              {view === 2 && (
                <>
                  {job && (
                    <div className="card">
                      {history(job)}
                      {!!job.input.discovered?.length && (
                        <details className="my-4">
                          <summary className="cursor-pointer font-semibold">
                            {job.input.discovered.length} sites discovered by
                            Olostep
                          </summary>
                          <small>
                            Search results awaiting review or excluded from the
                            final leads.
                          </small>
                          {job.input.discovered
                            .filter(
                              (s) => !job.leads.some((l) => l.url === s.url),
                            )
                            .map((site) => (
                              <a
                                key={site.url}
                                href={site.url}
                                target="_blank"
                                rel="noreferrer"
                                className="block mt-2"
                              >
                                {site.title} ↗
                              </a>
                            ))}
                        </details>
                      )}
                      <B variant="ghost" onClick={() => go(2)}>
                        Show all leads
                      </B>
                    </div>
                  )}
                  <Preview leads={filtered} apiKey={mapsKey} open={open} />
                  <section className="card">
                    <Exports leads={filtered} />
                    <div className="row">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-3" size={17} />
                        <input
                          aria-label="Search leads"
                          className="pl-10"
                          placeholder="Search businesses, locations, services…"
                          value={query}
                          onChange={(e) => search(e.target.value)}
                        />
                      </div>
                      <select
                        aria-label="Filter"
                        value={filter}
                        onChange={(e) => refine(e.target.value)}
                      >
                        {[
                          "All leads",
                          "No website found",
                          "Website found",
                          "Qualified",
                          "Monitored",
                          ...phases,
                        ].map((p) => (
                          <option key={p}>{p}</option>
                        ))}
                      </select>
                    </div>
                    {filtered.length ? (
                      <LeadTable leads={filtered} open={open} />
                    ) : (
                      <div className="blank">
                        {job && active(job)
                          ? "Research in progress…"
                          : "No matching leads"}
                      </div>
                    )}
                  </section>
                </>
              )}
              {view === 3 && (
                <>
                  <div className="card">
                    <select
                      className="w-full"
                      value={leadId}
                      aria-label="Select business"
                      onChange={(e) =>
                        open(leads.find((l) => l.id === e.target.value)!, 3)
                      }
                    >
                      <option disabled value="">
                        Choose a researched business
                      </option>
                      {leads.map((l) => (
                        <option value={l.id} key={l.id}>
                          {l.name} · {l.score}/100
                        </option>
                      ))}
                    </select>
                    {!leads.length && blank}
                  </div>
                  {editor}
                </>
              )}
              {view === 5 && lead && (
                <>
                  <section className="card stack">
                    <div className="row">
                      <h2>{lead.name}</h2>
                      <select
                        aria-label="Pipeline stage"
                        value={lead.phase}
                        onChange={(e) =>
                          act({
                            action: "phase",
                            id: lead.id,
                            phase: e.target.value,
                          })
                        }
                      >
                        {phases.map((p) => (
                          <option key={p}>{p}</option>
                        ))}
                      </select>
                    </div>
                    <p>
                      <MapPin size={15} className="inline" />{" "}
                      {lead.report.location} ·{" "}
                      <a href={lead.url}>
                        {lead.report.listing?.source || lead.domain} ↗
                      </a>
                    </p>
                    {lead.report.listing && (
                      <div className="alert">
                        No website found on{" "}
                        {stamp(lead.report.listing.checkedAt)}.{" "}
                        <a
                          href={lead.report.listing.check}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Repeat Google check ↗
                        </a>{" "}
                        · Confirm with the owner.
                      </div>
                    )}
                    <div className="grid sm:grid-cols-3 gap-3">
                      {channels.map((key, i) => (
                        <div key={key}>
                          <small>{["Email", "Phone", "WhatsApp"][i]}</small>
                          <Channel lead={lead} channel={key} />
                        </div>
                      ))}
                    </div>
                    {lead.report.reviewReason && (
                      <div className="alert">
                        Manual review needed. Scout matched the search terms
                        against published website text because AI analysis was
                        unavailable ({lead.report.reviewReason}). Verify the
                        business category, location and service fit before
                        outreach.
                      </div>
                    )}
                    <strong>Recommended service · {lead.report.service}</strong>
                    <B onClick={() => open(lead, 3)}>
                      <FileText />
                      Open proposal
                    </B>
                  </section>
                  <Intelligence
                    key={lead.id}
                    lead={lead}
                    busy={busy}
                    act={act}
                  />
                  <div className="split">
                    <section className="card stack">
                      <h2>Website findings</h2>
                      {!lead.report.findings.length && (
                        <p>Unknown · No verifiable finding.</p>
                      )}
                      {lead.report.findings.map((f, i) => (
                        <div className="finding" key={i}>
                          <span className="pill">{f.status}</span>
                          <h3>{f.observation}</h3>
                          <blockquote>{f.quote}</blockquote>
                          <a href={f.url} target="_blank" rel="noreferrer">
                            Inspect source ↗
                          </a>
                          <p>{f.solution}</p>
                        </div>
                      ))}
                      <strong>Pages reviewed</strong>
                      {lead.report.sources.map((s) => (
                        <a key={s} href={s}>
                          {s}
                        </a>
                      ))}
                    </section>
                    <section className="card stack">
                      <h2>Opportunity · {lead.score}/100</h2>
                      <p>
                        {lead.report.confidence} confidence ·{" "}
                        {lead.score >= 65 ? "Qualified" : "Needs review"}
                      </p>
                      {Object.entries(lead.report.breakdown).map(
                        ([k, v], i) => (
                          <div className="row" key={k}>
                            {k}
                            <b>
                              {v}/{[20, 30, 20, 20, 10][i]}
                            </b>
                          </div>
                        ),
                      )}
                      <small>
                        Scores measure service opportunity, not conversion
                        probability. Qualification starts at 65.
                      </small>
                    </section>
                  </div>
                </>
              )}
              {view === 6 && (
                <section className="card stack">
                  <h2>
                    <Clock3 />
                    Connect your workspace
                  </h2>
                  <p>
                    {setup.length
                      ? "Missing settings · " + setup.join(", ")
                      : "Environment variables configured. Provider access is checked during research."}
                  </p>
                  <p>
                    Copy .env.example to .env, add your PostgreSQL URL and
                    provider keys, then run the commands in the README. Keep the
                    worker running alongside the web app.
                  </p>

                  <code>
                    npx prisma migrate deploy
                    <br />
                    npm run worker
                  </code>
                  <B
                    onClick={() => {
                      edit(demo);
                      go(1);
                    }}
                  >
                    Prepare Lahore example <ArrowRight />
                  </B>
                </section>
              )}
            </>
          )}
        </article>
      </main>
    </div>
  );
}
