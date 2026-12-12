"use client";
import { useState } from "react";
import {
  ArrowUpRight,
  MapPinned,
  Download,
  FileSpreadsheet,
  Radio,
  Globe2,
  BellRing,
  MessageSquareText,
  ChevronRight,
  MapPin,
} from "lucide-react";
import { Button as B } from "./ui/button";
import type { Lead } from "../lib/model";
import PlacesLive from "./places-live";

export function Exports({ leads }: { leads: Lead[] }) {
  const [working, setWorking] = useState(false),
    [error, setError] = useState("");
  async function download(format: "csv" | "xlsx") {
    setWorking(true);
    setError("");
    try {
      const { csv, excel } = await import("../lib/export");
      const data =
        format === "csv"
          ? new Blob([csv(leads)], { type: "text/csv;charset=utf-8" })
          : new Blob([new Uint8Array(excel(leads))], {
              type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(data);
      link.download =
        "Scout-leads-" + new Date().toISOString().slice(0, 10) + "." + format;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    } catch {
      setError("Download failed. Reload Scout and try again.");
    } finally {
      setWorking(false);
    }
  }
  return (
    <div className="row exportRow">
      <strong>
        {leads.length} {leads.length === 1 ? "business" : "businesses"}{" "}
        <small>Downloads include the current filters</small>
      </strong>
      <div className="flex gap-2">
        <B
          disabled={working || !leads.length}
          variant="outline"
          onClick={() => download("csv")}
        >
          <Download />
          CSV
        </B>
        <B disabled={working || !leads.length} onClick={() => download("xlsx")}>
          <FileSpreadsheet />
          Excel
        </B>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export function Preview({
  leads,
  apiKey,
  open,
}: {
  leads: Lead[];
  apiKey: string;
  open: (lead: Lead) => void;
}) {
  const [id, select] = useState("");
  const [show, reveal] = useState(false);
  const l = leads.find((l) => l.id === id) || leads[0];
  if (!l) return null;
  const query = l.name + ", " + l.report.location;
  return (
    <section className="card preview">
      <div className="previewCopy">
        <div className="row">
          <div className="kicker">
            <Radio size={15} />
            Business preview
          </div>
          <span className="pill">{l.score} / 100</span>
        </div>
        <select
          aria-label="Preview business"
          value={l.id}
          onChange={(e) => select(e.target.value)}
        >
          {leads.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <p>
          <MapPin size={15} />
          {l.report.location}
        </p>
        <a href={l.url} target="_blank" rel="noreferrer">
          <Globe2 size={15} />
          {l.report.listing
            ? l.report.listing.source + " · No website found"
            : l.domain}{" "}
          <ArrowUpRight size={14} />
        </a>
        <div>
          <small>Recommended service</small>
          <strong>{l.report.service}</strong>
        </div>
        <B onClick={() => open(l)}>
          Review evidence <ChevronRight />
        </B>
      </div>
      <div className="mapFrame">
        {apiKey && show ? (
          <PlacesLive apiKey={apiKey} query={query} />
        ) : (
          <div className="mapPrompt">
            <div className="pinBadge">
              <MapPinned size={30} />
            </div>
            <h3>{l.report.location}</h3>
            {apiKey ? (
              <B size="sm" onClick={() => reveal(true)}>
                Load live map
              </B>
            ) : (
              <small>
                Add a Google Maps browser key for an interactive preview.
              </small>
            )}
            <a
              target="_blank"
              rel="noreferrer"
              href={
                "https://www.google.com/maps/search/?api=1&query=" +
                encodeURIComponent(query)
              }
            >
              Open in Google Maps ↗
            </a>
          </div>
        )}
      </div>
    </section>
  );
}

export function Intelligence({
  lead,
  busy,
  act,
}: {
  lead: Lead;
  busy: boolean;
  act: (body: object) => Promise<void>;
}) {
  const { monitor, answer, mapped } = lead.report;
  const [question, ask] = useState(
    answer?.question || "How can customers make an inquiry or book a service?",
  );
  const command = (operation: string) =>
    act({ id: lead.id, action: "monitor", operation });
  return (
    <div className="split tools">
      <section className="card stack">
        <h2>
          <MessageSquareText />
          Olostep Answers
        </h2>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void act({ action: "answer", id: lead.id, question });
          }}
        >
          <textarea
            aria-label="Ask about this business"
            required
            minLength={5}
            maxLength={350}
            rows={2}
            value={question}
            onChange={(e) => ask(e.target.value)}
          />
          <div className="row">
            <small>Uses credits · replaces the last answer</small>
            <B disabled={busy || question.trim().length < 5}>
              Ask Olostep <ArrowUpRight />
            </B>
          </div>
        </form>
        {answer && (
          <div>
            <strong>{answer.question}</strong>
            <p>{answer.text}</p>
            {answer.sources.map((s, i) => (
              <a
                key={i}
                className="block mt-2"
                href={s}
                target="_blank"
                rel="noreferrer"
              >
                {s} ↗
              </a>
            ))}
            <small>
              Verify the answer against the sources. It does not affect scoring.
            </small>
          </div>
        )}
        {mapped?.length ? (
          <details>
            <summary>Site map · {mapped.length} discovered URLs</summary>
            <small>Discovery links may include pages Scout has not read.</small>
            {mapped.map((s) => (
              <a
                className="block mt-2"
                href={s}
                target="_blank"
                rel="noreferrer"
                key={s}
              >
                {s} ↗
              </a>
            ))}
          </details>
        ) : null}
      </section>
      <section className="card stack">
        <div className="row">
          <h2>
            <BellRing />
            Website monitor
          </h2>
          <span className="pill">{monitor?.status || "Off"}</span>
        </div>
        <p>
          Watch services, bookings and contact details daily at 09:00 UTC.
          Scheduled runs use Olostep credits even when Scout is closed.
        </p>
        {monitor ? (
          <>
            <div className="flex gap-2 flex-wrap">
              <B disabled={busy} onClick={() => command("refresh")}>
                Check updates
              </B>
              <B
                variant="outline"
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      "Delete this Olostep monitor and stop its scheduled runs?",
                    )
                  )
                    void command("stop");
                }}
              >
                Stop monitor
              </B>
            </div>
            <small>Monitor ID · {monitor.id}</small>
            {monitor.events.length ? (
              monitor.events.map((event, i) => (
                <div key={i}>
                  <strong>
                    {event.changed ? "Change detected" : "No change"}
                  </strong>
                  <p>{event.summary}</p>
                </div>
              ))
            ) : (
              <small>No events loaded. Check updates after provisioning.</small>
            )}
          </>
        ) : (
          <B
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  "Start a daily Olostep monitor for " +
                    lead.domain +
                    "? Each run uses credits until you stop it.",
                )
              )
                void command("start");
            }}
          >
            Enable daily monitoring
          </B>
        )}
      </section>
    </div>
  );
}
