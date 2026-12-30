import type { ParsedTariff } from "../../schema.ts";
import { find, pageText } from "../../util.ts";
import { exact, provider, range, ron, tariff } from "./common.ts";

/** Fuel station chains */

const omvUrl = "https://www.omv.ro/ro/mobilitate/mobilitate-electrica/abonamente-si-tarife";
const petromUrl = "https://www.petrom.ro/ro/mobilitate/mobilitate-electrica/aplicatia-emotion";

const kwh = String.raw`(\d+,\d+) lei/kWh`;
/** One block per charging speed. The descriptions repeat the prices, not always correctly. */
const block = new RegExp(
  String.raw`PREMIUM PLUS - Planul pentru utilizatorii loiali, care încarcă frecvent ${kwh} Abonament de (\d+,\d+) lei/lună ` +
  String.raw`.{0,250}?Cu un abonament lunar de (\d+,\d+) lei, vei plăti doar (\d+,\d+) lei/kWh?\. .{0,300}?` +
  String.raw`PREMIUM - Preț avantajos prin aplicația noastră intuitivă ${kwh} Plată convenabilă prin aplicație .{0,150}?mai atractiv de ${kwh}, .{0,400}?` +
  String.raw`BASIC - Planul de bază pentru șoferii ocazionali ${kwh} Încărcare simplă și plată imediată la terminal\. .{0,100}?preț corect de ${kwh} și `, "g");

/** OMV and Petrom stations belong to the same company and share app, plans and page layout, but not the prices. */
function eMotion(id: string, name: string, url: string, text: string, speeds: string, blocking_fee: ParsedTariff["versions"][number]["blocking_fee"], notes: string) {
  const blocks = [...text.matchAll(block)].map((m) => m.slice(1) as string[]);
  if (blocks.length !== 3 || text.match(/\d lei\/kWh/g)?.length !== 3 * 5) throw new Error(`${name}: price blocks have changed`);
  const fees = new Set(blocks.flatMap((b) => [b[1]!, b[2]!]));
  if (fees.size !== 1) throw new Error(`${name}: different subscription fees`);

  const plan = (key: string, title: string, kind: ParsedTariff["kind"], price: number, described: number) => {
    const prices = blocks.map((b) => b[price]!);
    const other = blocks.filter((b) => b[price] !== b[described]).map((b) => `${b[described]} instead of ${b[price]}`.replaceAll(",", "."));
    return tariff({ id: `${id}-${key}`, provider: id, name: `eMotion ${title}`, kind }, url, {
      base_fee: kind === "subscription" ? { amount: ron([...fees][0]!), per: "month" } : null,
      energy: [range(prices)],
      blocking_fee,
      notes: `The price depends on the charging speed, ${speeds}: ${prices.join(" / ").replaceAll(",", ".")} lei. The page does not say from which power they apply.`
        + (other.length ? ` The description of the plan states ${other.join(", ")} lei.` : "") + notes,
    });
  };
  return [
    plan("premium-plus", "Premium Plus", "subscription", 0, 3),
    plan("premium", "Premium", "registered", 4, 5),
    plan("adhoc", "Basic", "adhoc", 6, 7),
  ];
}

export function parseOmv(html: string): ParsedTariff[] {
  const text = pageText(html);
  // The sections have no visible heading, but the menu links to them in this order.
  const sections = [...html.matchAll(/<div id="(-nc-rcare-[a-z-]*rapid-)"/g)].map((m) => m[1]);
  if (sections.join() !== "-nc-rcare-ultra-rapid-,-nc-rcare-rapid-,-nc-rcare-semi-rapid-") throw new Error("OMV: sections have changed");
  find(text, /(Mergi la : Încărcare ultra-rapidă Încărcare rapidă Încărcare semi-rapidă)/, "OMV: menu");
  const [after, per] = find(text,
    /Taxă adițională: după (\d+) de minute consecutive de încărcare ultra rapidă, va fi percepută o taxă de (\d+,\d+) lei\/minut \(TVA inclus\)/, "OMV: fee");
  return eMotion("omv", "OMV", omvUrl, text, "\"ultra-rapidă\" / \"rapidă\" / \"semi-rapidă\"",
    { status: "possible", rules: [{ per_minute: ron(per!), after_minutes: Number(after), max: null }] },
    " The fee per minute applies to ultra fast charging.");
}

export function parsePetrom(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /(Toate prețurile includ TVA)/, "Petrom: VAT statement");
  return eMotion("petrom", "Petrom", petromUrl, text, "three levels without a name", { status: "unknown" }, " Paid in the OMV eMotion app or, with Basic, at the terminal.");
}

const molUrl = "https://molplugee.ro/ro/tarife";

export function parseMol(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /(NORMAL \(AC\) PUTERE NOMINALĂ PÂNĂ LA 25KW RAPID \(DC\) PUTERE NOMINALĂ PÂNĂ LA 99KW ULTRA \(DC\) .{0,20}PUTEREA NOMINALĂ EGALĂ SAU MAI MARE DE 100KW ATÂT PLĂTEȘTI DACĂ ÎNCARCI CU APLICAţIA SAU PORTALUL ȘOFERULUI)/,
    "MOL: columns");
  const row = (id: string, name: string, kind: ParsedTariff["kind"], label: string) => {
    const [ac, dc, ultra] = find(text, new RegExp(
      String.raw`(?<!\p{L})${label} (\d+\.\d+) LEI/ unitate ${label}: (\d+\.\d+) LEI/ unitate ${label}: (\d+\.\d+) LEI/ unitate`, "u"), `MOL: "${label}"`);
    return tariff({ id, provider: "mol", name, kind }, molUrl, {
      base_fee: null,
      energy: [
        exact(ac!, { current: "AC", power_kw: { up_to: 25 } }),
        exact(dc!, { current: "DC", power_kw: { below: 100 } }),
        exact(ultra!, { current: "DC", power_kw: { at_least: 100 } }),
      ],
      blocking_fee: { status: "unknown" },
      notes: "Paid in the app or on the driver portal. The page states the price per \"unit\", which is taken as a kWh.",
    });
  };
  return [
    row("mol-registered", "Utilizator înregistrat", "registered", "UTILIZATOR ÎNREGISTRAT"),
    row("mol-adhoc", "Utilizator neînregistrat", "adhoc", "UTILIZATOR NEÎNREGISTRAT"),
  ];
}

const rompetrolUrl = "https://www.rompetrol.ro/ev-charge";

/** The price cards are defined in a script on the page, which is only read as text. */
export function parseRompetrol(html: string): ParsedTariff[] {
  const [guest, registered] = find(html, /const data = \{\s*neinregistrat: \[(.*?)\],\s*inregistrat: \[(.*?)\]\s*\};/s, "Rompetrol: price data");
  find(html, /(\$\{card\.price\} RON<span>\/kWh<\/span>)/, "Rompetrol: unit");
  const row = (id: string, name: string, kind: ParsedTariff["kind"], data: string) => {
    const cards = [...data.matchAll(/label: ?"([^"]*)",\s*label_color: ?"[^"]*",\s*title: ?"([^"]*)",\s*info: ?"([^"]*)",\s*price: ?"([^"]*)",\s*bullets: \[(.*?\})\s*,?\s*\]/gs)]
      .map((m) => m.slice(1) as [string, string, string, string, string]);
    if (cards.length !== 4 || data.match(/price:/g)?.length !== 4) throw new Error(`Rompetrol: cards for "${name}" have changed`);
    const price = (label: string, title: string, info: RegExp, connector: string) => {
      const found = cards.filter((c) => c[0] === label && c[1] === title && info.test(c[2]) && c[4].includes(`text: "Conector ${connector}`));
      if (found.length !== 1) throw new Error(`Rompetrol: "${title}" at "${label}" not found`);
      return found[0]![3];
    };
    const [motorway, elsewhere] = ["Autostradă", "În afara autostrăzii"] as const;
    // One of the cards says "22kW DC", but its connector is Type 2.
    const ac = [motorway, elsewhere].map((l) => price(l, "Încărcare standard", /^22kW (AC|DC)$/, 'Type 2"'));
    const dc = [price(motorway, "Încărcare rapidă", /^Până la 300kW DC$/, "CCS2"), price(elsewhere, "Încărcare rapidă", /^Până la 150kW DC$/, "CCS2")];
    return tariff({ id, provider: "rompetrol", name, kind }, rompetrolUrl, {
      base_fee: null,
      energy: [range(ac, { current: "AC", power_kw: { up_to: 22 } }), range(dc, { current: "DC" })],
      blocking_fee: { status: "unknown" },
      notes: `On motorways (up to 300 kW): AC ${ac[0]}, DC ${dc[0]} RON/kWh. Elsewhere (up to 150 kW): AC ${ac[1]}, DC ${dc[1]} RON/kWh.`,
    });
  };
  return [
    row("rompetrol-registered", "Înregistrat", "registered", registered!),
    row("rompetrol-adhoc", "Neînregistrat", "adhoc", guest!),
  ];
}

export const omv = provider("omv", "OMV eMotion", [omvUrl], parseOmv);
export const petrom = provider("petrom", "Petrom (OMV eMotion)", [petromUrl], parsePetrom);
export const mol = provider("mol", "MOL Plugee", [molUrl], parseMol);
export const rompetrol = provider("rompetrol", "Rompetrol EV-Charge", [rompetrolUrl], parseRompetrol);
