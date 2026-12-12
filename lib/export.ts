import { strToU8, zipSync } from "fflate";
import type { Lead } from "./model";
import { display, listed, channels } from "./contacts";
export function rows(leads: Lead[]) {
  return [
    [
      "Business",
      "Location",
      "Website",
      "Website status",
      "Email",
      "Phone",
      "WhatsApp",
      "Listing source",
      "Contact source",
      "Score",
      "Confidence",
      "Stage",
      "Recommended service",
      "Findings",
      "Evidence",
      "Source URLs",
      "Proposal",
      "Olostep question",
      "Olostep answer",
      "Answer sources",
      "Monitor status",
      "Job ID",
    ],
    ...leads.map((l) => {
      const r = l.report;
      return [
        l.name,
        r.location,
        r.listing ? "" : l.url,
        r.listing ? "No website found · verify" : "Website found",
        display(r, "email"),
        display(r, "phone"),
        display(r, "whatsapp"),
        r.listing ? l.url : "",
        channels
          .flatMap((key) =>
            listed(r)[key].map((c) => key + " · " + c.value + " · " + c.url),
          )
          .join("\n"),
        l.score,
        r.reviewReason ? "Manual review · " + r.confidence : r.confidence,
        l.phase,
        r.service,
        r.findings
          .map((f) => f.status + " · " + f.observation + " — " + f.solution)
          .join("\n"),
        r.findings.map((f) => f.quote + " " + f.url).join("\n"),
        r.sources.join("\n"),
        l.proposal,
        r.answer?.question || "",
        r.answer?.text || "",
        r.answer?.sources.join("\n") || "",
        r.monitor?.status || "",
        l.jobId,
      ];
    }),
  ];
}
export function csv(leads: Lead[]) {
  return (
    "\ufeff" +
    rows(leads)
      .map((row) =>
        row
          .map((value) => {
            const v = String(value);
            return (
              '"' +
              (/^\s*[=+@-]|^[\t\r\n]/.test(v) ? "'" : "") +
              v.replaceAll('"', '""') +
              '"'
            );
          })
          .join(","),
      )
      .join("\r\n")
  );
}
const xml = (value: string) =>
  Array.from(value)
    .filter(
      (c) =>
        c === "\n" ||
        c === "\r" ||
        c === "\t" ||
        (c.codePointAt(0)! >= 32 && !/[\uFFFE\uFFFF]/.test(c)),
    )
    .join("")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function excel(leads: Lead[]) {
  const data = rows(leads);
  const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const relations = (type: string, target: string) =>
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' +
    rel +
    "/" +
    type +
    '" Target="' +
    target +
    '"/></Relationships>';
  const files: Record<string, string> = {
    "[Content_Types].xml":
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels": relations("officeDocument", "xl/workbook.xml"),
    "xl/workbook.xml":
      '<workbook xmlns="' +
      ns +
      '" xmlns:r="' +
      rel +
      '"><sheets><sheet name="Scout leads" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": relations(
      "worksheet",
      "worksheets/sheet1.xml",
    ),
    "xl/worksheets/sheet1.xml":
      '<worksheet xmlns="' +
      ns +
      '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="5" width="30" customWidth="1"/><col min="6" max="8" width="16" customWidth="1"/><col min="9" max="18" width="45" customWidth="1"/></cols><sheetData>' +
      data
        .map(
          (row, i) =>
            '<row r="' +
            (i + 1) +
            '">' +
            row
              .map((v, j) => {
                const ref = String.fromCharCode(65 + j) + (i + 1);
                return (
                  '<c r="' +
                  ref +
                  '" ' +
                  (typeof v === "number"
                    ? 't="n"><v>' + v + "</v>"
                    : 't="inlineStr"><is><t xml:space="preserve">' +
                      xml(v) +
                      "</t></is>") +
                  "</c>"
                );
              })
              .join("") +
            "</row>",
        )
        .join("") +
      '</sheetData><autoFilter ref="A1:V' +
      data.length +
      '"/></worksheet>',
  };
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([key, value]) => [key, strToU8(value)]),
    ),
  );
}
