import type { Page, Report } from "./model";

export const channels = ["email", "phone", "whatsapp"] as const;
export type Contacts = Record<
  (typeof channels)[number],
  { value: string; url: string }[]
>;
export function contacts(pages: Page[]): Contacts {
  const output: Contacts = { email: [], phone: [], whatsapp: [] };
  for (const { url, text } of pages) {
    const add = (type: keyof Contacts, value: string) => {
      const clean = value.trim().replace(/\s+/g, " ");
      const normalized =
        type === "email" ? clean.toLowerCase() : clean.replace(/\D/g, "");
      if (type !== "email" && (normalized.length < 7 || normalized.length > 15))
        return;
      if (
        !output[type].some(
          (c) =>
            (type === "email"
              ? c.value.toLowerCase()
              : c.value.replace(/\D/g, "")) === normalized,
        )
      )
        output[type].push({ value: clean, url });
    };
    for (const m of text.matchAll(/[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi))
      if (!/\.(png|jpg|svg|webp)$/i.test(m[0])) add("email", m[0]);
    for (const m of text.matchAll(
      /(?:wa\.me\/|(?:api\.|web\.)?whatsapp\.com\/send\/?\?[^ \s)]*?phone=)(?:%2B|\+)?(\d{7,15})/gi,
    ))
      add("whatsapp", "+" + m[1]);
    for (const m of text.matchAll(/(?:\+?\d[\d(). \t-]{5,23}\d)(?!\d)/g)) {
      const before = text
        .slice(Math.max(0, m.index - 60), m.index)
        .toLowerCase();
      const after = text.slice(
        m.index + m[0].length,
        m.index + m[0].length + 28,
      );
      if (
        /(?:wa\.me\/|phone=|\/|id=|%2b)$/.test(before) ||
        /^\d{4}-\d{2}-\d{2}$/.test(m[0])
      )
        continue;
      const wa =
        /(?:whats\s*app|wa)\s*(?:number|no\.?|us|at)?[^\w\d]{0,10}$/i.test(
          before,
        ) || /^\s*(?:\(|on |via )whats\s*app\b/i.test(after);
      if (wa) add("whatsapp", m[0]);
      const labeled =
        /(?:telephone|phone|tel|contact|mobile|call|cell|hotline|landline)(?:\s*(?:\/|or|&)\s*whats\s*app)?\s*(?:number|no\.?|us|at)?[^\w\d]{0,10}$/i.test(
          before,
        );
      if (
        labeled ||
        (!wa && /^(?:\+|0\d)/.test(m[0]) && m[0].replace(/\D/g, "").length >= 9)
      )
        add("phone", m[0]);
    }
  }
  return output;
}
export function listed(r: Report) {
  if (r.contacts) return r.contacts;
  const result = contacts([
    { url: r.contactUrl || r.sources[0], text: "Phone: " + r.contact },
  ]);
  if (
    r.contact &&
    !r.contact.includes("@") &&
    !result.phone.length &&
    /^\+?[\d() -]+$/.test(r.contact)
  )
    result.phone.push({ value: r.contact, url: r.contactUrl });
  return result;
}
export const display = (report: Report, key: keyof Contacts) =>
  listed(report)
    [key].map((c) => c.value)
    .join(", ");
