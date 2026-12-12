import { z } from "zod";
import type { Brief } from "./model";
export const codes =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW".split(
    " ",
  );
const labels = new Intl.DisplayNames(["en"], { type: "region" });
export function countryName(code: string) {
  return codes.includes(code) ? labels.of(code) || code : "";
}
export const areaSchema = z.object({
  country: z.string().refine((code) => codes.includes(code)),
  city: z
    .string()
    .trim()
    .max(80)
    .regex(/^[^,;\r\n]*$/),
});
export type Area = z.infer<typeof areaSchema>;
export function areaLabel(area: Area) {
  return [area.city.trim(), countryName(area.country)]
    .filter(Boolean)
    .join(", ");
}
export function summary(areas: Area[]) {
  return areas.map(areaLabel).join("; ");
}
export function locationError(areas: Area[], count: number) {
  if (areas.some((a) => !countryName(a.country)))
    return "Choose a country for each location.";
  if (areas.some((a) => /[,;\r\n]/.test(a.city)))
    return "Enter one city per location.";
  for (const [i, a] of areas.entries()) {
    const previous = areas.slice(0, i).filter((b) => b.country === a.country);
    const clean = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
    if (previous.some((b) => clean(a.city) === clean(b.city)))
      return "This location is already selected.";
    if (previous.some((b) => !clean(a.city) || !clean(b.city)))
      return "A whole-country search already includes its cities. Choose individual cities or the entire country.";
  }
  if (areas.length > count)
    return (
      "Set the lead count to at least " +
      areas.length +
      " so each location gets a share."
    );
  return "";
}
export function splitLocations(input: Brief): Brief[] {
  const areas = input.areas;
  if (!areas?.length) return [input];
  return areas.map((area, i) => {
    const count =
      Math.floor(input.count / areas.length) +
      Number(i < input.count % areas.length);
    const location = areaLabel(area);
    let query = input.query;
    if (areas.length > 1) {
      query = query.replace(
        /^((?:find|research|discover|get|show me)\s+)\d+\b/i,
        (_, verb) => verb + count,
      );
      query = query.replaceAll(summary(areas), () => location);
      const exclude = areas
        .flatMap((a) => [a.city.trim(), countryName(a.country)])
        .filter((n) => n && !location.toLowerCase().includes(n.toLowerCase()));
      for (const name of exclude) {
        const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        query = query.replace(
          new RegExp("(?<![\\p{L}\\d])" + escaped + "(?![\\p{L}\\d])", "giu"),
          " ",
        );
      }
      query = query
        .replace(/(?:[,;]\s*|\band\s+){2,}/gi, ", ")
        .replace(/\s+/g, " ")
        .trim();
    }
    return { ...input, location, areas: [area], count, query };
  });
}

export function researchSections(input: Brief): Brief[] {
  const locations = splitLocations(input);
  if (input.focus !== "both") return locations;
  let extraForFirst = true;
  return locations.flatMap((area) => {
    const first =
      Math.floor(area.count / 2) + (extraForFirst ? area.count % 2 : 0);
    if (area.count % 2) extraForFirst = !extraForFirst;
    function section(focus: "audit" | "new", count: number): Brief {
      return {
        ...area,
        focus,
        count,
        query: area.query.replace(
          /^((?:find|research|discover|get|show me)\s+)\d+\b/i,
          (_, verb) => verb + count,
        ),
      };
    }
    // Audit first so listing checks can exclude newly verified websites.
    return [section("audit", area.count - first), section("new", first)];
  });
}
