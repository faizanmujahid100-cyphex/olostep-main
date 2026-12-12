"use client";
import { Plus, X } from "lucide-react";
import { codes, countryName, type Area } from "../lib/locations";
import { SearchPicker } from "./category-picker";
import { Button } from "./ui/button";

const countries = codes
  .map(countryName)
  .sort((a, b) => a.localeCompare(b, "en"));
const shortcuts: Record<string, string> = {
  US: "usa america",
  GB: "uk britain england",
  AE: "uae emirates",
  SA: "ksa",
  KR: "korea",
  TR: "turkey",
  NL: "holland",
};
const aliases = Object.fromEntries(
  codes.map((code) => [
    countryName(code),
    code + " " + (shortcuts[code] || ""),
  ]),
);
// Offline suggestions. Custom city entry is available in every country.
const cities: Record<string, string> = {
  PK: "Lahore|Karachi|Islamabad|Rawalpindi|Faisalabad|Multan|Peshawar|Quetta|Sialkot|Gujranwala|Hyderabad|Bahawalpur|Sargodha|Gujrat|Sukkur|Abbottabad|Sheikhupura|Jhelum|Okara|Sahiwal|Mardan|Mirpur|Kasur|Rahim Yar Khan|Dera Ghazi Khan|Larkana|Wah Cantt|Gilgit|Muzaffarabad",
  US: "New York|Los Angeles|Chicago|Houston|Phoenix|Philadelphia|San Antonio|San Diego|Dallas|Austin|San Francisco|San Jose|Seattle|Miami|Boston|Washington|Atlanta|Las Vegas|Denver|Orlando|Portland|Detroit|Charlotte|Nashville|Tampa",
  GB: "London|Manchester|Birmingham|Leeds|Edinburgh|Glasgow|Bristol|Sheffield|Liverpool|Cardiff|Belfast|Bradford|Oxford|Cambridge|Leicester|Nottingham",
  AE: "Dubai|Abu Dhabi|Sharjah|Ajman|Al Ain|Ras Al Khaimah|Fujairah|Umm Al Quwain",
  IN: "Mumbai|Delhi|New Delhi|Bengaluru|Hyderabad|Chennai|Kolkata|Pune|Jaipur|Ahmedabad|Lucknow|Surat|Chandigarh|Kochi|Noida|Gurugram|Indore|Bhopal|Nagpur|Patna",
  SA: "Riyadh|Jeddah|Dammam|Mecca|Medina|Khobar|Taif",
  CA: "Toronto|Vancouver|Montreal|Calgary|Ottawa|Edmonton|Winnipeg|Quebec City|Brampton|Mississauga|Halifax",
  AU: "Sydney|Melbourne|Brisbane|Perth|Adelaide|Canberra|Gold Coast|Hobart",
  NZ: "Auckland|Wellington|Christchurch",
  BD: "Dhaka|Chattogram|Sylhet|Khulna|Rajshahi",
  QA: "Doha|Al Wakrah|Al Rayyan",
  OM: "Muscat|Salalah|Sohar",
  KW: "Kuwait City|Hawalli",
  BH: "Manama|Muharraq",
  AF: "Kabul|Herat|Kandahar",
  CN: "Beijing|Shanghai|Shenzhen|Guangzhou|Chengdu|Hangzhou",
  JP: "Tokyo|Osaka|Kyoto|Yokohama",
  KR: "Seoul|Busan|Incheon",
  TR: "Istanbul|Ankara|Izmir|Antalya",
  DE: "Berlin|Munich|Hamburg|Frankfurt|Cologne|Stuttgart|Düsseldorf",
  FR: "Paris|Lyon|Marseille|Nice|Toulouse",
  IT: "Rome|Milan|Naples|Florence|Venice",
  ES: "Madrid|Barcelona|Valencia|Seville",
  NL: "Amsterdam|Rotterdam|The Hague|Utrecht",
  IE: "Dublin|Cork|Galway",
  ZA: "Johannesburg|Cape Town|Durban|Pretoria",
  NG: "Lagos|Abuja|Kano",
  KE: "Nairobi|Mombasa",
  EG: "Cairo|Alexandria|Giza",
  MY: "Kuala Lumpur|George Town|Johor Bahru",
  ID: "Jakarta|Surabaya|Bandung",
  TH: "Bangkok|Phuket|Chiang Mai",
  PH: "Manila|Cebu City|Davao City",
  SG: "Singapore",
  BR: "São Paulo|Rio de Janeiro|Brasília",
  MX: "Mexico City|Guadalajara|Monterrey",
  AR: "Buenos Aires|Córdoba",
  CH: "Zurich|Geneva|Basel",
  SE: "Stockholm|Gothenburg|Malmö",
  NO: "Oslo|Bergen",
  DK: "Copenhagen|Aarhus",
  PL: "Warsaw|Kraków|Gdańsk",
  PT: "Lisbon|Porto",
  RU: "Moscow|Saint Petersburg",
  LK: "Colombo|Kandy",
  NP: "Kathmandu|Pokhara",
  VN: "Hanoi|Ho Chi Minh City",
};
export function LocationPicker({
  areas,
  change,
  error,
}: {
  areas: Area[];
  change: (items: Area[]) => void;
  error: string;
}) {
  function update(i: number, next: Area) {
    change(areas.map((a, j) => (i === j ? next : a)));
  }
  return (
    <div className="locationGroup">
      {areas.map(({ country, city }, i) => (
        <div className="locationRow" key={i + "-" + country}>
          <SearchPicker
            id={"country-" + i}
            required
            label="Country"
            items={countries}
            allowCustom={false}
            aliases={aliases}
            placeholder="Select country"
            searchLabel="Search countries"
            value={countryName(country)}
            onChange={(name) => {
              const code = codes.find((c) => countryName(c) === name)!;
              update(i, { country: code, city: code === country ? city : "" });
            }}
          />
          <SearchPicker
            id={"city-" + i}
            required={false}
            limit={80}
            label="City (optional)"
            items={cities[country]?.split("|") || []}
            placeholder={country ? "Entire country" : "Select country first"}
            disabled={!country}
            searchLabel="Search or type a city"
            value={city}
            onChange={(city) => update(i, { country, city })}
          />
          {areas.length > 1 && (
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label={"Remove location " + (i + 1)}
              onClick={() => change(areas.filter((_, j) => i !== j))}
            >
              <X />
            </Button>
          )}
        </div>
      ))}
      <div className="row">
        <small>
          {areas.length > 1
            ? "The lead total is split across all locations."
            : "Leave city blank to search the entire country."}
        </small>
        <Button
          variant="ghost"
          type="button"
          size="sm"
          disabled={areas.length >= 50 || areas.some((a) => !a.country)}
          onClick={() => change([...areas, { country: "", city: "" }])}
        >
          <Plus />
          Add location
        </Button>
      </div>
      {error && (
        <small className="text-amber-700" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}
