import type { ParsedTariff } from "../../schema.ts";
import { DC_BELOW_150, DC_FROM_150, germanDate, pageText, parseAmount, type Provider } from "../../util.ts";
import { AC, applies, DC, EURO, exact, fee, find, free, KWH, monthly, simple, tariff, unknown } from "./common.ts";

/** Regional energy suppliers, prices as plain text on their own websites */

const wienUrl = "https://www.wienenergie.at/privat/produkte/e-mobilitaet/tanke-tarife/";

export function parseWienEnergie(html: string): ParsedTariff[] {
  const [price] = find(pageText(html), new RegExp(
    String.raw`Laden ohne Ladekarte mit Direct Payment .{0,250}?Sie zahlen ${KWH} für das Normal- \(AC\) und Schnellladen \(DC\)\. ` +
    String.raw`Auch bei Direct Payment fällt ein Standzeitzuschlag an\. .{0,40}?Alle Preisangaben in Euro und inklusive Umsatzsteuer`), "Wien Energie: Direct Payment");
  return [tariff({ id: "wien-energie-direct", provider: "wien-energie", name: "Direct Payment", kind: "adhoc" }, wienUrl, {
    base_fee: null, energy: [exact(price!, AC), exact(price!, DC)], blocking_fee: unknown,
    notes: "An idle fee applies, but the page does not state its amount for Direct Payment.",
  })];
}

const evnUrl = "https://www.evn.at/home/e-mobilitaet/e-mobilitaet-tarifuebersicht";

export function parseEvn(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /(HPC-Ladepreis \S+ EUR\/kWh Tarif wählen Tarifdetails ansehen Alle Preise inkl\. 20 % USt\.)/, "EVN: VAT");
  return ["Easy", "Smart"].map((name) => {
    const [base, until, ac, dc, hpc] = find(text, new RegExp(
      String.raw`#Drive ${name} Keine Bindung (Keine Grundgebühr|Grundgebühr ${EURO.slice(1, -1)} / Monat) Keine Standgebühr beim Laden an allen EVN Ladestationen ` +
      String.raw`Preisgarantie bis (\d+\.\d+\.\d{4}) Gültig .{0,60}? EVN Ladenetz AC-Ladepreis ${KWH} DC-Ladepreis ${KWH} HPC-Ladepreis ${KWH} Partnerladenetz`), `EVN: tariff ${name}`);
    const base_fee = base === "Keine Grundgebühr" ? null : monthly(base!.replace("Grundgebühr ", "").replace(" / Monat", ""));
    return tariff({ id: `evn-drive-${name.toLowerCase()}`, provider: "evn", name: `#Drive ${name}`, kind: base_fee ? "subscription" : "registered" }, evnUrl, {
      base_fee,
      energy: [exact(ac!, AC), exact(dc!, DC_BELOW_150), exact(hpc!, DC_FROM_150)],
      blocking_fee: unknown,
      // after_minutes counts from the start of the session, so this fee cannot be expressed.
      notes: `No idle fee while charging. After the end of charging and a grace period, a fee per minute applies. Price guaranteed until ${until}.`,
    });
  });
}

const kelagUrl = "https://www.kelag.at/privatkunden/laden-unterwegs.htm";

export function parseKelag(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /(DIREKTZAHLUNG Grundpauschale .{0,300}? Alle Preise inkl\. 20 % USt)/, "Kelag: VAT");
  const amount = String.raw`(\d+,\d+|--,--)`;
  const parse = (heading: string) => {
    const [customer, base, session, ac, dc] = find(text, new RegExp(
      String.raw`${heading} (?:Für \S+ Laden )?Grundpauschale €/Monat mit aktivem Kelag-Stromliefervertrag ${amount} ohne Kelag-Stromliefervertrag ${amount} ` +
      String.raw`Ansteckgebühr\* €/Ladevorgang ${amount} Ladepreis an Kelag-Stationen ct/kWh AC (\d+,\d+) DC (\d+,\d+) `), `Kelag: tariff ${heading}`);
    const session_fee = session === "--,--" ? {} : { session_fee: parseAmount(`${session} €`) };
    return { customer, base, energy: [exact(`${ac} ct`, { ...AC, ...session_fee }), exact(`${dc} ct`, { ...DC, ...session_fee })] };
  };
  const feeNote = "The price sheet may add an idle fee.";
  const direct = parse("DIREKTZAHLUNG");
  if (direct.base !== "--,--") throw new Error("Kelag: direct payment has a base fee");
  return [
    tariff({ id: "kelag-direct", provider: "kelag", name: "Direktzahlung", kind: "adhoc" }, kelagUrl,
      { base_fee: null, energy: direct.energy, blocking_fee: unknown, notes: feeNote }),
    ...["eStart", "ePlus", "eMax"].map((name) => {
      const { customer, base, energy } = parse(`KELAG e${name.slice(1).toUpperCase()}`);
      return tariff({ id: `kelag-${name.toLowerCase()}`, provider: "kelag", name: `Kelag ${name}`, kind: "subscription" }, kelagUrl, {
        base_fee: monthly(`${base} €`), energy, blocking_fee: unknown,
        notes: `With a Kelag electricity contract the base fee is ${customer} € per month. ${feeNote}`,
      });
    }),
  ];
}

const energieAgUrl = "https://www.energieag.at/privat/elektromobilitaet/unterwegs-laden/ladekarte";

export function parseEnergieAg(html: string): ParsedTariff[] {
  const text = pageText(html);
  return ["Energie Mobil", "Energie Mobil+"].map((name) => {
    const [ac, dc, base, issue, rest, rate, acMin, dcMin] = find(text, new RegExp(
      String.raw`Ladetarif ${name.replace("+", "\\+")} AC ${KWH} BRUTTO DC ${KWH} BRUTTO monatliche Grundgebühr\*? ${EURO} BRUTTO Ausgabegebühr einmalig ${EURO} / Ladekarte BRUTTO ` +
      String.raw`(.{0,350}?)Preise gelten an den Energie AG Ladestationen zzgl\. Blockiergebühr in Höhe von € (\d+,\d+) / Minute\. ` +
      String.raw`Bei AC-Stationen ab Minute (\d+)\. Bei DC-Stationen ab Minute (\d+)\.`), `Energie AG: tariff ${name}`);
    const base_fee = monthly(base!);
    const customer = rest!.match(new RegExp(String.raw`\*Für Kund:innen der Energie AG Vertrieb GmbH: nur ${EURO} Grundgebühr`))?.[1];
    return tariff({
      id: base_fee ? "energie-ag-mobil-plus" : "energie-ag-mobil", provider: "energie-ag", name, kind: base_fee ? "subscription" : "registered",
    }, energieAgUrl, {
      base_fee,
      energy: [exact(ac!, AC), exact(dc!, DC)],
      blocking_fee: applies(fee(AC, `€ ${rate}`, free(acMin!)), fee(DC, `€ ${rate}`, free(dcMin!))),
      notes: `One-time issuing fee of ${issue} per card.` + (customer ? ` Energy customers of Energie AG pay a base fee of ${customer} per month.` : ""),
    });
  });
}

const steiermarkUrl = "https://www.e-steiermark.com/privat/produkte/e-mobility/lade-app/";

export function parseEnergieSteiermark(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [minimum] = find(text, new RegExp(
    String.raw`1 Wird der angegebene Mindestumsatz durch Ladevorgänge nicht erreicht, werden € (\d+,\d+) pro Monat verrechnet\.`), "Energie Steiermark: minimum turnover");
  const [acMin, acFee, dcMin, dcFee] = find(text, new RegExp(
    String.raw`3 Infrastrukturabgabe: Bei AC-Ladestellen ab der (\d+)\. Minute des Ladevorgangs von ${EURO}/Minute\. ` +
    String.raw`Bei DC-Ladestellen ab der (\d+)\. Minute des Ladevorgangs ${EURO}/Minute\. Alle angegebenen Preise sind Bruttopreise`), "Energie Steiermark: infrastructure fee");
  return ["S", "M", "L"].map((size) => {
    const [base, ac, dc, end] = find(text, new RegExp(
      String.raw`Ladetarif ${size} für \S+ öffentliches Laden ${EURO} pro Monat (?:\S+ €/Monat Mindes\S+ ¹ )?` +
      String.raw`E-Steiermark Ladestellennetz 2 AC ${KWH} DC ${KWH} Partner-Verbund 2 (.{0,420}?)Tarif bestellen`), `Energie Steiermark: tariff ${size}`);
    const base_fee = monthly(base!);
    const promo = end!.match(/(?:Keine Grundgebühr|Kein Mindestumsatz) bis Jahresende (\d{4})/)?.[1];
    const notes = [
      ...(base_fee ? [] : [`${minimum} € per month are charged if charging sessions do not reach this amount.`]),
      ...(promo ? [`${base_fee ? "Base fee" : "Minimum turnover"} waived until the end of ${promo}.`] : []),
    ].join(" ");
    return tariff({
      id: `energie-steiermark-${size.toLowerCase()}`, provider: "energie-steiermark", name: `Ladetarif ${size}`, kind: base_fee ? "subscription" : "registered",
    }, steiermarkUrl, {
      base_fee,
      energy: [exact(ac!, AC), exact(dc!, DC)],
      blocking_fee: applies(fee(AC, acFee!, free(acMin!)), fee(DC, dcFee!, free(dcMin!))),
      ...(notes ? { notes } : {}),
    });
  });
}

const salzburgUrl = "https://www.salzburg-ag.at/e-mobilitaet/ladeloesungen/ladestationen/ladetarife.html";

export function parseSalzburgAg(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [easyAc, easyDc, proAc, proDc, base] = find(text, new RegExp(
    String.raw`Stromladen Easy Einfach laden AC: ${KWH} DC: ${KWH} Keine Grundgebühr Keine Bindung .{0,120}?Stromladen Pro Grundgebühr \+ günstigerer Ladetarif ` +
    String.raw`AC: ${KWH} DC: ${KWH} Monatliche Grundgebühr ${EURO} Die Grundgebühr entfällt für Kund:innen der Salzburg AG`), "Salzburg AG: tariffs");
  const row = (power: string) => String.raw`${power} \d+ (\d+) € (\d+,\d+) € (\d+) `;
  const [ac11, ac11Fee, ac11Max, ac22, ac22Fee, ac22Max, slow, slowFee, slowMax, fast, fastFee, fastMax] = find(text, new RegExp(
    String.raw`Standgebühr an Salzburg AG Ladestationen wie folgt an: Leistung nach Stunden ab Minute Entgelt pro Minute Deckelung ` +
    String.raw`AC-Laden ${row("11 kW")}${row("22 kW")}DC-Laden ${row("50 kW")}${row("75-350 kW")}inkl\. 20 % USt\.`), "Salzburg AG: idle fee");
  if (ac11 !== ac22 || ac11Fee !== ac22Fee || ac11Max !== ac22Max) throw new Error("Salzburg AG: idle fee differs between 11 and 22 kW");
  const blocking_fee = applies(
    fee(AC, `€ ${ac11Fee}`, free(ac11!), Number(ac11Max)),
    fee({ ...DC, power_kw: { up_to: 50 } }, `€ ${slowFee}`, free(slow!), Number(slowMax)),
    fee({ ...DC, power_kw: { at_least: 75 } }, `€ ${fastFee}`, free(fast!), Number(fastMax)),
  );
  const notes = "Partner stations operated by Salzburg AG may charge different prices.";
  return [
    tariff({ id: "salzburg-ag-easy", provider: "salzburg-ag", name: "Stromladen Easy", kind: "registered" }, salzburgUrl,
      { base_fee: null, energy: [exact(easyAc!, AC), exact(easyDc!, DC)], blocking_fee, notes }),
    tariff({ id: "salzburg-ag-pro", provider: "salzburg-ag", name: "Stromladen Pro", kind: "subscription" }, salzburgUrl, {
      base_fee: monthly(base!), energy: [exact(proAc!, AC), exact(proDc!, DC)], blocking_fee,
      notes: `Customers of Salzburg AG pay no base fee. ${notes}`,
    }),
  ];
}

const linzUrl = "https://www.linzag.at/portal/de/privatkunden/unterwegs/e_mobilitaet_1/unterwegs_laden/ladetarife";
const linzDirectUrl = "https://www.linzag.at/portal/de/privatkunden/unterwegs/e_mobilitaet_1/unterwegs_laden/direktbezahlen";
const UP_TO_200 = { ...DC, power_kw: { up_to: 200 } };
const OVER_200 = { ...DC, power_kw: { over: 200 } };

export function parseLinzAg(html: string, directHtml: string): ParsedTariff[] {
  const text = pageText(html);
  const [rate, acMin, dcMin] = find(text, new RegExp(
    String.raw`Infrastrukturbelegung wird mit ${EURO}/Minute ab Minute (\d+) bei AC-Stationen und ab Minute (\d+) bei DC- und HPC-Stationen verrechnet`), "LINZ AG: idle fee");
  const blocking_fee = applies(fee(AC, rate!, free(acMin!)), fee(DC, rate!, free(dcMin!)));
  const card = (id: string, name: string, extra: { eligibility?: ParsedTariff["eligibility"]; notes?: string } = {}) => {
    // The cents are in superscript: 7<sup>50</sup>
    const m = find(text, new RegExp(
      String.raw`${name} LINZ STROM GAS WÄRME GmbH (?:(?!StromMOBIL).){0,350}?Grundgebühr pro Karte (\d+) (\d\d) EUR / Monat inkl\. USt ` +
      String.raw`AC (\d) (\d\d) EUR ?/ ?kWh AC \(3,7 kW bis 43 kW\) DC (\d) (\d\d) EUR ?/ ?kWh DC \(bis 200 kW\) DC\+ (\d) (\d\d) EUR ?/ ?kWh DC\+ \(ab 201 kW\)`),
      `LINZ AG: tariff ${name}`);
    const [base, ac, dc, hpc] = [0, 2, 4, 6].map((i) => `${m[i]},${m[i + 1]} EUR`);
    const base_fee = monthly(base!);
    return tariff({ id, provider: "linz-ag", name, kind: base_fee ? "subscription" : "registered", ...(extra.eligibility ? { eligibility: extra.eligibility } : {}) }, linzUrl, {
      base_fee,
      energy: [exact(ac!, { ...AC, power_kw: { up_to: 43 } }), exact(dc!, UP_TO_200), exact(hpc!, OVER_200)],
      blocking_fee,
      ...(extra.notes ? { notes: extra.notes } : {}),
    });
  };
  find(text, /Optimal für LINZ AG-Stromkund\*innen – (die Grundgebühr entfällt) auf die erste Ladekarte/, "LINZ AG: customer benefit");

  const [ac, dc, hpc, directRate, directAcMin, directDcMin, since] = find(pageText(directHtml), new RegExp(
    String.raw`Ad hoc-Ladetarife ohne LINZ AG-Ladekarte Leistung Preis in EUR / kWh AC bis 22 kW (\d,\d\d)\* DC bis 200 kW (\d,\d\d)\* DC\+ ab 201 kW (\d,\d\d)\* ` +
    String.raw`Infrastrukturbelegung\*: ${EURO}/Minute ab Minute (\d+) bei AC-Stationen und ab Minute (\d+) bei DC und DC\+ Stationen\. ` +
    String.raw`Die Ladung wird nach kWh abgerechnet\. Alle Preise verstehen sich inkl\. 20 % MwSt\. und sind ab (\d+\.\d+\.\d{4}) gültig`), "LINZ AG: ad hoc price");
  return [
    tariff({ id: "linz-ag-adhoc", provider: "linz-ag", name: "Direktbezahlen", kind: "adhoc" }, linzDirectUrl, {
      valid_from: germanDate(since!),
      base_fee: null,
      energy: [exact(`${ac} EUR`, { ...AC, power_kw: { up_to: 22 } }), exact(`${dc} EUR`, UP_TO_200), exact(`${hpc} EUR`, OVER_200)],
      blocking_fee: applies(fee(AC, directRate!, free(directAcMin!)), fee(DC, directRate!, free(directDcMin!))),
    }),
    card("linz-ag-easy-power", "StromMOBIL EASY POWER"),
    card("linz-ag-more-power", "StromMOBIL MORE POWER", { notes: "Electricity customers of LINZ AG pay no base fee for the first card." }),
    card("linz-ag-partner", "StromMOBIL Partner", {
      eligibility: { type: "membership", description: "Customers of Business Solution Home, members and employees of partner companies" },
    }),
  ];
}

const tiwagUrl = "https://www.tiwag.at/privat/e-mobilitaet/produkt/tiwag-mobil/";

export function parseTiwag(html: string): ParsedTariff[] {
  const vat = String.raw`brutto - inkl\. 20 % USt`;
  const [ac, dc, minute, max, rate] = find(pageText(html), new RegExp(
    String.raw`TIWAG mobil Preisinformation AC-Ladesysteme ${KWH} ${vat} DC-Ladesysteme ${KWH} ${vat} ab der (\d+)\. Minute Maximal (\d+) Euro \+ (\d+,\d+ Cent) ?/Minute ${vat} ` +
    String.raw`Produkt bestellen Wichtiger Hinweis: Die oben genannten Preise gelten ausschließlich an Ladesystemen von TIWAG`), "TIWAG: tariff");
  return [tariff({ id: "tiwag-mobil", provider: "tiwag", name: "TIWAG mobil", kind: "registered" }, tiwagUrl, {
    base_fee: null,
    energy: [exact(ac!, AC), exact(dc!, DC)],
    // The page lists the fee under DC only.
    blocking_fee: applies(fee(DC, rate!, free(minute!), Number(max))),
    notes: "Requires a mobility contract via the TIWAG customer portal, where one registers with a TIWAG customer number.",
  })];
}

const ikbUrl = "https://www.ikb.at/energie/e-mobilitaet/e-ladekarte-e-lade-app-e-tarife";
const hour = (h: string) => `${h.padStart(2, "0")}:00`;

export function parseIkb(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [ac, acMin, from, to, acFee, dc, dcMin, dcFee] = find(text, new RegExp(
    String.raw`Preise für e-laden Tirol Ladestationen AC-Wechselstrom 3,7 kW 11 kW 22 kW (\d+,\d+ €) pro kWh ` +
    String.raw`Ab der (\d+)\. Minute im Zeitraum von (\d+)\.00 bis (\d+)\.00 Uhr: ${EURO} pro Minute DC-Gleichstrom 50 kW bis 150 kW (\d+,\d+ €) pro kWh ` +
    String.raw`Ab (\d+)\. Minute: ${EURO} pro Minute Preise für Partnerladestationen`), "IKB: tariff");
  const [discount] = find(text, /IKB-Energiekund:innen erhalten bis auf Widerruf (\d+) % Rabatt auf die IKB-e-laden-Tarife an e-laden Tirol-Ladestationen/, "IKB: customer discount");
  return [tariff({ id: "ikb-e-laden", provider: "ikb", name: "IKB e-laden", kind: "registered" }, ikbUrl, {
    base_fee: null,
    energy: [exact(ac!, { ...AC, power_kw: { up_to: 22 } }), exact(dc!, { ...DC, power_kw: { up_to: 150 } })],
    blocking_fee: applies(fee({ ...AC, time: { from: hour(from!), to: hour(to!) } }, acFee!, free(acMin!)), fee(DC, dcFee!, free(dcMin!))),
    notes: `At the stations of e-laden Tirol, with card or app. Energy customers of IKB get a discount of ${discount} %. No fee per minute where parking is charged.`,
  })];
}

const vkwUrl = "https://www.vkw.at/ladetarife";

export function parseVkw(html: string): ParsedTariff[] {
  const text = pageText(html);
  // While there is a temporary discount, the large figure is the reduced price and the regular one is in the details.
  const price = (label: string) => String.raw`${KWH} ${label}(?: Preisdetails Schließen Regulärer Preis: ${KWH} Sonderrabatt: -${KWH})? `;
  const [ac, acRegular, acOff, dc, dcRegular, dcOff] = find(text, new RegExp(
    String.raw`PUBLIC Privat Für alle, die hauptsächlich unterwegs laden ${price(String.raw`Normalladen unterwegs \(AC\)`)}${price(String.raw`Schnellladen unterwegs \(DC\)`)}`), "vkw: tariff PUBLIC");
  const regular = (shown: string, full: string | undefined, off: string | undefined) => {
    if (!full || !off) return shown;
    if (Math.abs(parseAmount(full) - parseAmount(off) - parseAmount(shown)) > 1e-6) throw new Error("vkw: discount does not add up");
    return full;
  };
  const until = acOff && find(text, /Bis (\d+\. \p{L}+ \d{4}) erhalten Sie an vkw-Ladestationen einen Preisvorteil/u, "vkw: end of the discount")[0]!;
  find(text, /(Alle Preise verstehen sich inklusive 20 % Umsatzsteuer\. Es gibt keine Vertragsbindung und keine monatliche Servicepauschale)/, "vkw: conditions");
  const [rate, acHours, longHours, dcMinutes] = find(text, new RegExp(
    String.raw`Gebühr von ${EURO} pro Minute an: Normalladen \(AC\): nach (\d+) Stunden Langzeitladen \(AC Destination\): nach (\d+) Stunden Schnellladen \(DC\): nach (\d+) Minuten`), "vkw: idle fee");
  return [tariff({ id: "vkw-public", provider: "vkw", name: "PUBLIC", kind: "registered" }, vkwUrl, {
    base_fee: null,
    energy: [exact(regular(ac!, acRegular, acOff), AC), exact(regular(dc!, dcRegular, dcOff), DC)],
    blocking_fee: applies(fee(AC, rate!, Number(acHours) * 60), fee(DC, rate!, Number(dcMinutes))),
    notes: `At AC Destination stations the idle fee starts after ${longHours} hours.` +
      (until ? ` Customers from Vorarlberg and the Allgäu supply area get a discount of ${acOff} until ${germanDate(until)}.` : ""),
  })];
}

const burgenlandUrl = "https://burgenlandenergie.at/de/privat/e-mobilitaetstarif/";

export function parseBurgenlandEnergie(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [ac, dc, rate, acMin, dcMin] = find(text, new RegExp(
    String.raw`Standard: Burgenland Energie Ladestationen kWh-Tarif\* AC (\d,\d\d) DC (\d,\d\d) Preise nach geladenen kWh in Euro inkl\. USt\. ` +
    String.raw`zzgl\. Blockiergebühr: ${EURO}/Minute AC-Ladestationen ab Minute (\d+)\*\* DC-Ladestationen ab Minute (\d+)`), "Burgenland Energie: tariff");
  const [max, from, to] = find(text, new RegExp(
    String.raw`pro Ladevorgang mit einem Höchstbetrag von (\d+) Euro \(inkl\. USt\) begrenzt\. An AC-Ladepunkten entfällt zusätzlich die Blockiergebühr nachts ` +
    String.raw`im Zeitraum (\d\d:\d\d) – (\d\d:\d\d) Uhr`), "Burgenland Energie: limits of the idle fee");
  return [tariff({ id: "burgenland-energie-card", provider: "burgenland-energie", name: "Bessere Energie Ladekarte", kind: "registered" }, burgenlandUrl, {
    base_fee: null,
    energy: [exact(`${ac} €`, AC), exact(`${dc} €`, DC)],
    blocking_fee: applies(fee({ ...AC, time: { from: to!, to: from! } }, rate!, free(acMin!), Number(max)), fee(DC, rate!, free(dcMin!), Number(max))),
    notes: "Older stations without calibrated meters are billed per minute instead. At AC Destination stations the idle fee starts later.",
  })];
}

export const wienEnergie = simple("wien-energie", "Wien Energie", wienUrl, parseWienEnergie);
export const evn = simple("evn", "EVN", evnUrl, parseEvn);
export const kelag = simple("kelag", "Kelag", kelagUrl, parseKelag);
export const energieAg = simple("energie-ag", "Energie AG Oberösterreich", energieAgUrl, parseEnergieAg);
export const energieSteiermark = simple("energie-steiermark", "Energie Steiermark", steiermarkUrl, parseEnergieSteiermark);
export const salzburgAg = simple("salzburg-ag", "Salzburg AG", salzburgUrl, parseSalzburgAg);
export const linzAg: Provider = {
  id: "linz-ag", name: "LINZ AG", url: linzUrl,
  load: async (fetchText) => parseLinzAg(await fetchText(linzUrl), await fetchText(linzDirectUrl)),
};
export const tiwag = simple("tiwag", "TIWAG", tiwagUrl, parseTiwag);
export const ikb = simple("ikb", "IKB", ikbUrl, parseIkb);
export const vkw = simple("vkw", "illwerke vkw", vkwUrl, parseVkw);
export const burgenlandEnergie = simple("burgenland-energie", "Burgenland Energie", burgenlandUrl, parseBurgenlandEnergie);
