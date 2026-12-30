import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, squash } from "../../util.ts";
import { huf, provider, tariff } from "./common.ts";

/** Fuel station chains */

const molUrl = "https://molplugee.hu/hu/araink";

export function parseMol(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /(NORMAL \(AC\) 25 KW névleges töltési teljesítményig RAPID \(DC\) 99 KW névleges töltési teljesítményig ULTRA \(DC\) 100 KW vagy annál nagyobb névleges töltési teljesítménytől)/,
    "MOL: columns");
  const [after, per] = find(text,
    /Ennyit fizetsz, ha appon vagy Driver portálon keresztül töltesz (\d+) perc után további (\S+) Ft\/perc díjat számítunk fel az átadott energiamennyiségen felül Regisztráltál már/,
    "MOL: blocking fee");
  const terms = (label: string, notes: string) => {
    const [ac, dc, ultra] = find(text, new RegExp(String.raw`${label} (\S+) Ft/ kWh (\S+) Ft/ kWh (\S+) Ft/ kWh (?!\d)`), `MOL: "${label}"`);
    return {
      base_fee: null,
      energy: [
        { price: huf(ac!), precision: "exact" as const, current: "AC" as const, power_kw: { up_to: 25 } },
        { price: huf(dc!), precision: "exact" as const, current: "DC" as const, power_kw: { below: 100 } },
        { price: huf(ultra!), precision: "exact" as const, current: "DC" as const, power_kw: { at_least: 100 } },
      ],
      blocking_fee: { status: "applies" as const, rules: [{ per_minute: huf(per!), after_minutes: Number(after), max: null }] },
      notes,
    };
  };
  const paid = "Paid in the app or on the Driver portal. In the shop of the fuel station, MOL sells packages of 20 or 40 kWh at a higher price.";
  return [
    tariff({
      id: "mol-move", provider: "mol", name: "MOL Move ár (Green + Silver)", kind: "registered",
      eligibility: { type: "membership", description: "MOL Move loyalty programme, account linked to the MOL Plugee app" },
    }, molUrl, terms(String.raw`MOL move ár \(green \+ Silver\)`, "The page only names the levels Green and Silver of MOL Move.")),
    tariff({ id: "mol-registered", provider: "mol", name: "Regisztrált", kind: "registered" }, molUrl, terms("Regisztráltál már", paid)),
    tariff({ id: "mol-adhoc", provider: "mol", name: "Eseti felhasználó", kind: "adhoc" }, molUrl, terms("Eseti felhasználó vagy", paid)),
  ];
}

const omvUrl = "https://www.omv.hu/hu/utazas/omv-emotion/dijcsomagok";
const omvFaqUrl = "https://www.omv.hu/hu/utazas/omv-emotion";

export function parseOmv(html: string, faqHtml: string): ParsedTariff[] {
  const [text, faq] = [pageText(html), pageText(faqHtml)];
  const [plus, fee] = find(text, /PREMIUM PLUS – A legnagyobb utazóknak (\S+) Ft\/kWh (\d+(?: \d{3})?) Ft havidíj /, "OMV: Premium Plus");
  const [premium] = find(text, /PREMIUM – Töltés állandó kedvezménnyel (\S+) Ft\/kWh Havidíj nélkül /, "OMV: Premium");
  const [basic] = find(text, /BASIC (\S+) Ft\/kWh Ultragyors töltés és azonnali fizetés bankkártya vagy hitelkártya használatával/, "OMV: Basic");
  const [adhoc] = find(faq,
    /Az eseti bankkártyás töltés egységára jelenleg bruttó (\S+) Ft\/kWh minden magyarországi OMV eMotion töltőállomáson\./, "OMV: ad hoc price in the FAQ");
  const [faqPremium, faqFee, faqPlus] = find(faq,
    /A Premium szerződés esetén nincs havidíj, a töltés ára pedig (\S+) Ft\/kWh?\. • A Premium Plus díjcsomagot (\d+(?: \d{3})?) Ft havidíjért vehetik igénybe ügyfeleink, viszont egy kedvezőbb, (\S+) Ft\/kWh? áron/,
    "OMV: plans in the FAQ");
  if ([plus, fee, premium, basic].join() !== [faqPlus, faqFee, faqPremium, adhoc].join()) throw new Error("OMV: the two pages state different prices");
  const [dc, ac, per] = find(faq,
    /DC töltés esetén (\d+) percet, AC töltés esetén (\d+) percet követően bruttó (\S+) Ft\/perc percdíjat számítunk fel\./, "OMV: blocking fee");
  const rule = { per_minute: huf(per!), max: null };
  const terms = (price: string, base: string | null) => ({
    base_fee: base === null ? null : { amount: huf(base), per: "month" as const },
    energy: [{ price: huf(price), precision: "exact" as const }],
    blocking_fee: { status: "applies" as const, rules: [
      { current: "DC" as const, ...rule, after_minutes: Number(dc) }, { current: "AC" as const, ...rule, after_minutes: Number(ac) },
    ] },
  });
  return [
    tariff({ id: "omv-premium-plus", provider: "omv", name: "Premium Plus", kind: "subscription" }, omvUrl, terms(plus!, fee!)),
    tariff({ id: "omv-premium", provider: "omv", name: "Premium", kind: "registered" }, omvUrl, terms(premium!, null)),
    tariff({ id: "omv-adhoc", provider: "omv", name: "Basic", kind: "adhoc" }, omvUrl, terms(basic!, null)),
  ];
}

const shellUrl = "https://www.shell.hu/elektromos-auto-toltes/arazas.html";
// The page is rendered from this data file.
const shellDataUrl = "https://www.shell.hu/elektromos-auto-toltes/arazas.model.json";

const strings = (node: unknown): string[] =>
  typeof node === "string" ? [node] : node && typeof node === "object" ? Object.values(node).flatMap(strings) : [];

export function parseShell(json: string): ParsedTariff[] {
  const intro = "Az eseti töltés díja a Shell Hungary zRt. által üzemeltetett Shell Recharge töltőpontokon bankkártyás és QR-kódos fizetési mód esetén:";
  const texts = strings(JSON.parse(json)).filter((s) => s.includes("<table") && pageText(s).startsWith(intro));
  if (texts.length !== 1) throw new Error("Shell: price table not found");
  const $ = cheerio.load(texts[0]!);
  const rows = $("tr").toArray().map((tr) => $(tr).find("th,td").toArray().map((c) => squash($(c).text())));
  if (rows.length !== 2) throw new Error("Shell: rows of the price table have changed");
  const price = (label: string) =>
    huf(find(rows[1]![rows[0]!.indexOf(label)] ?? "", /^(\S+) Ft\/kWh \(bruttó\)$/, `Shell: price for "${label}"`)[0]!);
  return [tariff({ id: "shell-adhoc", provider: "shell", name: "Eseti töltés", kind: "adhoc" }, shellUrl, {
    base_fee: null,
    energy: [
      { price: price("AC* töltés"), precision: "exact", current: "AC" },
      { price: price("DC** gyorstöltés - legfeljebb 100 kW"), precision: "exact", current: "DC", power_kw: { up_to: 100 } },
      { price: price("DC** gyorstöltés - legalább 150 kW"), precision: "exact", current: "DC", power_kw: { at_least: 150 } },
    ],
    blocking_fee: { status: "unknown" },
    notes: "Paid by bank card or QR code at chargers operated by Shell Hungary.",
  })];
}

export const mol = provider("mol", "MOL Plugee", [molUrl], ([html]) => parseMol(html!));
export const omv = provider("omv", "OMV eMotion", [omvUrl, omvFaqUrl], ([html, faq]) => parseOmv(html!, faq!));
export const shell = { ...provider("shell", "Shell Recharge", [shellDataUrl], ([json]) => parseShell(json!)), url: shellUrl };
