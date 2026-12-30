import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { AC, DC_FROM_150, pageText, parseAmount, squash } from "../../util.ts";
import { DC, EURO, exact, find, idleFee, provider, range, tariff } from "./common.ts";

const freeToXUrl = "https://freeto-x.it/metodi-di-pagamento/pagamento-con-carta-di-credito/";
const freeToXPowerUrl = "https://freeto-x.it/articolo/come-funzionano-le-colonnine-di-ricarica-auto-elettriche/";

export function parseFreeToX(html: string, powerHtml: string): ParsedTariff[] {
  const [ac, dc, hpc] = find(pageText(html),
    /Costi di ricarica con carta alle stazioni Free To X Corrente Alternata (€\d,\d\d)\/kWh Corrente Continua (€\d,\d\d)\/kWh Ricarica ad Alta Potenza (€\d,\d\d)\/kWh Tutti i prezzi sono IVA inclusa/,
    "Free To X: card prices");
  const kw = Number(find(pageText(powerHtml), /Le colonnine Fast Multi-Standard di Free To X hanno una potenza di (\d+) ?kW/, "Free To X: power of Fast")[0]);
  return [tariff({ id: "free-to-x-adhoc", provider: "free-to-x", name: "Pagamento con carta di credito", kind: "adhoc" }, freeToXUrl, {
    base_fee: null,
    energy: [exact(ac!, { current: "AC" }), exact(dc!, { ...DC, power_kw: { up_to: kw } }), exact(hpc!, { ...DC, power_kw: { over: kw } })],
    blocking_fee: { status: "unknown" },
    notes: "There is a surcharge for parking after the end of charging, but the page does not state its amount.",
  })];
}

const electripUrl = "https://electripglobal.com/driver";
const electripPowerUrl = "https://electripglobal.com/blog/ricarica-auto-elettrica-come-funziona";

export function parseElectrip(html: string, powerHtml: string): ParsedTariff[] {
  const text = pageText(html);
  find(pageText(powerHtml), /(DC indica la categoria fino a 150 kW; HPC, oltre 150 kW)/, "Electrip: power classes");
  const group = String.raw`AC: ${EURO}/kWh DC: ${EURO}/kWh HPC: ${EURO}/kWh`;
  const amounts = find(text, new RegExp(
    String.raw`valida su tutta la rete italiana\. Utenti Registrati ${group} Utenti Guest ${group} \*Prezzi IVA inclusa`,
  ), "Electrip: prices");
  const user = (id: string, name: string, kind: ParsedTariff["kind"], [ac, dc, hpc]: string[]) =>
    tariff({ id, provider: "electrip", name, kind }, electripUrl, {
      base_fee: null,
      energy: [exact(ac!, AC), exact(dc!, { ...DC, power_kw: { up_to: 150 } }), exact(hpc!, { ...DC, power_kw: { over: 150 } })],
      blocking_fee: { status: "unknown" },
      notes: "The idle fee is only shown in the app. Prepaid kWh packages are not included.",
    });
  return [
    user("electrip-registered", "Utenti Registrati", "registered", amounts.slice(0, 3)),
    user("electrip-guest", "Utenti Guest", "adhoc", amounts.slice(3)),
  ];
}

const powyUrl = "https://powy.energy/ricarica-veicolo/costi-di-ricarica/";
const DC_UP_TO_60 = { ...DC, power_kw: { up_to: 60 } };
const DC_60_TO_150 = { ...DC, power_kw: { over: 60, below: 150 } };

export function parsePowy(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [activation] = find(text, new RegExp(
    `Sulle sessioni avviate tramite Direct Payment o POS è prevista una commissione di attivazione di ${EURO}, assente sull’App Powy Charge`,
  ), "Powy: activation fee");
  const [ac, acFee, dc, dcFee, dcPlus, hpc, hpcFee] = find(text, new RegExp(
    String.raw`Tariffe di ricarica Powy in Italia, IVA inclusa Tipologia Costo a kWh \* Penale di occupazione \*\* ` +
    String.raw`AC fino a 22kW ${EURO} ${EURO}/min DC da 23kW fino a 60kW ${EURO} ${EURO}/min DC\+ da 61kW fino a 149kW ${EURO} ` +
    String.raw`HPC da 150kW ${EURO} ${EURO}/min \*IVA inclusa\. \*\*Calcolata a partire da 60 minuti dopo la fine della ricarica; ` +
    String.raw`per le stazioni AC non si applica tra le 23:00 e le 07:00`,
  ), "Powy: prices for Italy");
  // DC and DC+ share one cell.
  const shared = squash(cheerio.load(html)("table").filter((_, t) => /Powy in Italia/.test(cheerio.load(t)("caption").text())).find('[rowspan="2"]').text());
  if (shared !== `${dcFee}/min`) throw new Error("Powy: idle fee of DC+ not found");

  const way = (id: string, name: string, kind: ParsedTariff["kind"], extra: { session_fee?: number }, notes?: string) =>
    tariff({ id, provider: "powy", name, kind }, powyUrl, {
      base_fee: null,
      energy: [
        exact(ac!, { ...AC, ...extra }), exact(dc!, { ...DC_UP_TO_60, ...extra }),
        exact(dcPlus!, { ...DC_60_TO_150, ...extra }), exact(hpc!, { ...DC_FROM_150, ...extra }),
      ],
      blocking_fee: {
        status: "applies",
        rules: [
          idleFee(acFee!, { ...AC, time: { from: "07:00", to: "23:00" } }),
          idleFee(dcFee!, { ...DC, power_kw: { below: 150 } }), idleFee(hpcFee!, DC_FROM_150),
        ],
      },
      ...(notes ? { notes } : {}),
    });
  return [
    way("powy-app", "Powy Charge", "registered", {}, "Promotions in the app are not included."),
    way("powy-direct", "Direct Payment / POS", "adhoc", { session_fee: parseAmount(activation!) }),
  ];
}

const neogyUrl = "https://www.neogy.it/rete-di-ricarica/direct-payment.html";
const ALTO_ADIGE = { location: { id: "alto-adige", name: "Alto Adige / Südtirol" } };

export function parseNeogy(html: string): ParsedTariff[] {
  const [ac, fast, hyper, localAc, localDc] = find(pageText(html), new RegExp(
    String.raw`Costi di ricarica per le stazioni Neogy sul territorio italiano escluso l'Alto Adige Stazione Tipologia di ricarica Costi \(IVA inclusa\) ` +
    String.raw`Neogy Quick corrente alternata ${EURO}/kWh Neogy Fast corrente continua ${EURO}/kWh Neogy Hyper corrente continua ${EURO}/kWh ` +
    String.raw`Costi di ricarica per le stazioni Neogy in Alto Adige Stazione Tipologia di ricarica Costi \(IVA inclusa\) ` +
    String.raw`Neogy Quick corrente alternata ${EURO}/kWh Neogy Fast e Hyper corrente continua ${EURO}/kWh`,
  ), "Neogy: prices");
  return [tariff({ id: "neogy-direct", provider: "neogy", name: "Direct payment", kind: "adhoc" }, neogyUrl, {
    base_fee: null,
    energy: [
      exact(ac!, { current: "AC" }), range(fast!, hyper!, DC),
      exact(localAc!, { current: "AC", ...ALTO_ADIGE }), exact(localDc!, { ...DC, ...ALTO_ADIGE }),
    ],
    blocking_fee: { status: "unknown" },
    notes: "Rules without a location apply outside Alto Adige. The lower DC price is for Neogy Fast, the higher one for Neogy Hyper, " +
      "the page does not state their power.",
  })];
}

const dufercoUrl = "https://dufercoenergia.com/dufercomobility/servizi-ricarica/";
const PEAK = [{ from: "08:00", to: "12:00" }, { from: "15:00", to: "22:00" }].map((w) => ({ ...w, days: [1, 2, 3, 4, 5, 6] }));
const OFF_PEAK = [{ from: "12:00", to: "15:00" }, { from: "22:00", to: "08:00" }, { from: "08:00", to: "22:00", days: [7] }];

export function parseDuferco(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /(Tutte le tariffe sono IVA inclusa)/, "Duferco: VAT");
  const both = `${EURO}/kWh su Quick/Fast e ${EURO}/kWh su Ultra Fast`;
  const [peak, peakUltra, low, lowUltra, sunday, sundayUltra] = find(text, new RegExp(
    `Ricarica nelle infrastrutture Duferco Mobility da lunedì a sabato 08:00-12:00 e 15:00-22:00 ${both} ` +
    `da lunedì a sabato 12:00-15:00 e 22:00-08:00 ${both} Domenica e festivi ${both}`,
  ), "Duferco: prices");
  if (sunday !== low || sundayUltra !== lowUltra) throw new Error("Duferco: Sunday price differs from the off-peak price");
  return [tariff({ id: "duferco-pay-per-use", provider: "duferco", name: "Pay per Use", kind: "registered" }, dufercoUrl, {
    base_fee: null,
    energy: [
      ...PEAK.flatMap((time) => [exact(peak!, { ...AC, time }), range(peak!, peakUltra!, { ...DC, time })]),
      ...OFF_PEAK.flatMap((time) => [exact(low!, { ...AC, time }), range(low!, lowUltra!, { ...DC, time })]),
    ],
    blocking_fee: { status: "unknown" },
    notes: "Public holidays are charged like Sundays. If a session extends over two time slots, the higher price applies to all of it. " +
      "The lower DC price is for Fast, the higher one for Ultra Fast, the page does not state their power.",
  })];
}

export const freeToX = provider("free-to-x", "Free To X", [freeToXUrl, freeToXPowerUrl], parseFreeToX);
export const electrip = provider("electrip", "Electrip", [electripUrl, electripPowerUrl], parseElectrip);
export const powy = provider("powy", "Powy", [powyUrl], parsePowy);
export const neogy = provider("neogy", "Neogy", [neogyUrl], parseNeogy);
export const duferco = provider("duferco", "Duferco Mobility", [dufercoUrl], parseDuferco);
