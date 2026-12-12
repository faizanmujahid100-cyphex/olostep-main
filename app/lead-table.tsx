"use client";
import { useState, useRef, useEffect } from "react";
import {
  ArrowUp,
  ArrowDown,
  Columns3,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from "lucide-react";
import type { Lead } from "../lib/model";
import { listed, type Contacts } from "../lib/contacts";
import { Button as B } from "./ui/button";

const columns = [
  "Business",
  "Website",
  "Email",
  "Phone",
  "WhatsApp",
  "Score",
  "Recommended service",
  "Pipeline",
  "Source",
] as const;
type Column = (typeof columns)[number];
const storageKey = "scout.leadColumns.v1";
function readOrder(): readonly Column[] {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (
      Array.isArray(saved) &&
      saved.length === columns.length &&
      columns.every((c) => saved.includes(c))
    )
      return saved;
  } catch {
    /* Private browsing may block storage. */
  }
  return columns;
}

type Props = { leads: Lead[]; open: (lead: Lead) => void };
function cell(column: Column, l: Lead, open: Props["open"]) {
  const r = l.report;
  switch (column) {
    case "Business":
      return (
        <button className="text-left" onClick={() => open(l)}>
          <strong>{l.name}</strong>
          <small>
            {r.location} ·{" "}
            {r.listing
              ? "Verify with owner"
              : r.reviewReason
                ? "Needs verification"
                : "Researched"}
          </small>
        </button>
      );
    case "Website":
      return (
        <a href={r.listing?.check || l.url} target="_blank" rel="noreferrer">
          {r.listing ? "No website found" : l.domain} ↗
        </a>
      );
    case "Source":
      return (
        <a href={l.url} target="_blank" rel="noreferrer">
          {r.listing?.source || l.domain} ↗
        </a>
      );
    case "Score":
      return <span className="pill">{l.score}</span>;
    case "Recommended service":
      return r.service;
    case "Pipeline":
      return l.phase;
    default:
      return (
        <Channel
          lead={l}
          channel={
            column === "Phone"
              ? "phone"
              : column === "Email"
                ? "email"
                : "whatsapp"
          }
        />
      );
  }
}
export function LeadTable({ leads, open }: Props) {
  const [order, setOrder] = useState(readOrder);
  const [editing, toggle] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const box = viewport.current;
    if (!box) return;
    function measure() {
      if (!box) return;
      setEdges({
        left: box.scrollLeft > 1,
        right: box.scrollLeft + box.clientWidth < box.scrollWidth - 1,
      });
    }
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(box.querySelector("table")!);
    box.addEventListener("scroll", measure);
    return () => {
      observer.disconnect();
      box.removeEventListener("scroll", measure);
    };
  }, []);
  function save(next: readonly Column[]) {
    setOrder(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* Keep the order for this visit. */
    }
    viewport.current?.scrollTo({ left: 0 });
  }
  function move(from: number, to: number) {
    const next = [...order];
    next.splice(to, 0, ...next.splice(from, 1));
    save(next);
  }
  function scroll(direction: number) {
    const box = viewport.current;
    if (box)
      box.scrollBy({
        left: direction * box.clientWidth * 0.8,
        behavior: "smooth",
      });
  }
  return (
    <>
      <div className="row mt-4 mb-3">
        <B
          variant="outline"
          size="sm"
          aria-expanded={editing}
          aria-controls="orderPanel"
          onClick={() => toggle(!editing)}
        >
          <Columns3 />
          Column order
        </B>
        <div className="flex items-center gap-2">
          <small>
            {leads.length} {leads.length === 1 ? "lead" : "leads"}
          </small>
          <B
            size="icon"
            variant="outline"
            aria-label="Scroll columns left"
            disabled={!edges.left}
            onClick={() => scroll(-1)}
          >
            <ChevronLeft />
          </B>
          <B
            size="icon"
            variant="outline"
            aria-label="Scroll columns right"
            disabled={!edges.right}
            onClick={() => scroll(1)}
          >
            <ChevronRight />
          </B>
        </div>
      </div>
      <div
        hidden={!editing}
        id="orderPanel"
        className="mb-4 rounded-xl border p-3"
      >
        <div className="row">
          <strong>Left to right</strong>
          <B size="sm" variant="ghost" onClick={() => save(columns)}>
            <RotateCcw />
            Reset order
          </B>
        </div>
        <small>Choose a position or use the arrows to move a column.</small>
        <ol className="mt-2">
          {order.map((c, i) => (
            <li className="columnChoice" key={c}>
              <select
                aria-label={c + " position"}
                value={i}
                onChange={(e) => move(i, Number(e.target.value))}
              >
                {order.map((_, j) => (
                  <option key={j} value={j}>
                    {j + 1}
                  </option>
                ))}
              </select>
              <span>{c}</span>
              <B
                variant="ghost"
                size="icon"
                aria-label={"Move " + c + " earlier"}
                disabled={!i}
                onClick={() => move(i, i - 1)}
              >
                <ArrowUp />
              </B>
              <B
                variant="ghost"
                size="icon"
                aria-label={"Move " + c + " later"}
                disabled={i === order.length - 1}
                onClick={() => move(i, i + 1)}
              >
                <ArrowDown />
              </B>
            </li>
          ))}
        </ol>
        <div className="flex justify-end mt-2">
          <B size="sm" onClick={() => toggle(false)}>
            Done
          </B>
        </div>
      </div>
      <div
        className="leadViewport"
        ref={viewport}
        tabIndex={0}
        role="region"
        aria-label="Business details"
      >
        <table className="leadGrid">
          <thead>
            <tr>
              {order.map((c) => (
                <th scope="col" key={c}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {leads.map((l) => (
              <tr key={l.id}>
                {order.map((c) => (
                  <td key={c} data-column={c}>
                    {cell(c, l, open)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
export function Channel({
  lead,
  channel,
}: {
  lead: Lead;
  channel: keyof Contacts;
}) {
  const values = listed(lead.report)[channel];
  return values.length ? (
    <>
      {values.map((c) => (
        <a
          className="block"
          title="View public source"
          key={c.value}
          target="_blank"
          rel="noreferrer"
          href={c.url}
        >
          {c.value}
        </a>
      ))}
    </>
  ) : (
    <span className="opacity-60" title="Not publicly verified">
      —
    </span>
  );
}
