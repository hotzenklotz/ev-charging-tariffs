import type { EnergyPrice, ParsedTariff } from "../../schema.ts";
import { AC, find, pageText, parseAmount, parsePrice, squash, type FetchText, type Provider } from "../../util.ts";
import { assertFullDay, tariff, window } from "./british.ts";

const url = "https://www.shell.co.uk/electric-vehicle-charging/shell-recharge-pricing.html";
// The page is rendered from this data file, which links a CSV file per price table.
const dataUrl = "https://www.shell.co.uk/electric-vehicle-charging/shell-recharge-pricing.model.json";
const onStreetUrl = "https://ubitricity.com/en/driver/pricing/";

const strings = (node: unknown): string[] =>
  typeof node === "string" ? [node] : node && typeof node === "object" ? Object.values(node).flatMap(strings) : [];

const TABLES = {
  contactless: "shell-recharge-uk-contactless", app: "shell-recharge-uk-shell-app",
  subscription: "shell-recharge-uk-subscription", onStreet: "shell-recharge-on-street",
} as const;
export type Tables = Record<keyof typeof TABLES, string>;

/** Links of the price tables. The file names end with a date, such as "-thirty-sept-2026.csv". */
export function tableUrls(json: string): Tables {
  const links = [...new Set(strings(JSON.parse(json)).filter((s) => /^https:\/\/www\.shell\.co\.uk\/\S+\.csv$/.test(s)))];
  const link = (name: string) => {
    const found = links.filter((l) => l.split("/").at(-1)!.startsWith(`${name}-`));
    if (found.length !== 1) throw new Error(`Shell: table "${name}" not found unambiguously`);
    return found[0]!;
  };
  return { contactless: link(TABLES.contactless), app: link(TABLES.app), subscription: link(TABLES.subscription), onStreet: link(TABLES.onStreet) };
}

/** Columns and rows of a table without its footnote marks */
function readTable(csv: string, columns: string[]) {
  const [header, ...rows] = csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/)
    .map((line) => line.split(",").map((c) => squash(c.replace(/[¹²³⁰⁴-⁹]/g, "").replaceAll("‑", "-"))));
  if (header?.join("|") !== ["header", "", ...columns].join("|") || !rows.length || rows.some((r) => r[0] !== "value" || r.length !== columns.length + 2))
    throw new Error(`Shell: unexpected table "${header?.join("|")}"`);
  return rows.map(([, label, ...cells]) => ({ label: label!, cells }));
}

const FAST = "Fast (AC 7-22kW)";
const RAPID = "Rapid / Ultra-rapid (DC 50-300kW)";
const DC = { current: "DC" } as const;

function subscription(json: string) {
  const text = strings(JSON.parse(json)).map(pageText).join(" ");
  const [fee, limit] = find(text,
    /Join our Shell Recharge Subscription now for just (£\d+\.\d+) per month Save an extra 30% on the Shell App price \(up to ([\d,]+) kWh per month\)/, "Shell: subscription");
  find(text, /\(Shell, Waitrose, Aldi and Roadchef - Tariff \(£\/kWh\) inc\. VAT\)/, "Shell: statement on VAT");
  return { text, limit: limit!, base_fee: { amount: parseAmount(fee!, "GBP"), per: "month" as const } };
}

export function parseShell(json: string, tables: Omit<Tables, "onStreet">): ParsedTariff[] {
  const { text, limit, base_fee } = subscription(json);
  find(text, /Blocking and transaction fees are not charged on Shell Recharge branded charge points/, "Shell: statement on blocking fees");
  const [nightPrice] = find(text, /Night Saver Charge from (\d+p\/kWh)⁴? between 7pm and 7am/, "Shell: Night Saver");

  const standard = readTable(tables.contactless, [FAST, RAPID]);
  if (standard.length !== 1 || standard[0]!.label !== "Standard Pricing") throw new Error("Shell: unknown contactless price");

  /** Night Saver only applies at participating locations, "from" the stated price. */
  const byTime = (csv: string, columns: string[]): EnergyPrice[][] => {
    const rows = readTable(csv, columns).map(({ label, cells }) => {
      const [name, hours] = find(label, /^(Standard|Night Saver) ?- ?(\d+[ap]m-\d+[ap]m)$/, `Shell: time window in "${label}"`);
      return { night: name === "Night Saver", time: window(hours!), cells };
    });
    assertFullDay(rows.map((r) => r.time), "Shell");
    return columns.map((_, i) => rows.map(({ night, time, cells }) => ({
      ...(night ? { price: parseAmount(cells[i]!, "GBP"), precision: "from" as const } : parsePrice(cells[i]!, "GBP")), time,
    })));
  };
  const [appAc, appDc] = byTime(tables.app, [FAST, RAPID]);
  const [subscriptionDc] = byTime(tables.subscription, [RAPID]);
  if (!appDc!.some((e) => e.precision === "from" && e.price === parseAmount(nightPrice!, "GBP"))) throw new Error("Shell: contradictory Night Saver prices");

  const common = { blocking_fee: { status: "none" }, source: { url, method: "scraped" } } as const;
  const notes = "Night Saver only applies at participating locations.";
  return [
    tariff({ id: "shell-adhoc", provider: "shell", name: "Contactless", kind: "adhoc" }, {
      ...common,
      energy: [
        { ...parsePrice(standard[0]!.cells[0]!, "GBP"), ...AC },
        { ...parsePrice(standard[0]!.cells[1]!, "GBP"), ...DC },
      ],
    }),
    tariff({ id: "shell-app", provider: "shell", name: "Shell App / Shell Recharge Card", kind: "registered" }, {
      ...common, energy: [...appAc!.map((e) => ({ ...e, ...AC })), ...appDc!.map((e) => ({ ...e, ...DC }))], notes,
    }),
    tariff({ id: "shell-subscription", provider: "shell", name: "Shell Recharge Subscription", kind: "subscription" }, {
      ...common, base_fee, energy: subscriptionDc!.map((e) => ({ ...e, ...DC })),
      notes: `30% off the price in the app for up to ${limit} kWh per month, no AC price stated. ${notes}`,
    }),
  ];
}

export function parseUbitricity(json: string, onStreet: string, html: string): ParsedTariff[] {
  const { limit, base_fee } = subscription(json);
  const rows = readTable(onStreet, ["Shell Recharge Subscription", "Shell App / Card", "Contactless / QR Code"]).map(({ label, cells }) => {
    const [name, hours] = find(label, /^(Off-Peak|Standard|Peak) \(5kW\) ?: (.+)$/, `ubitricity: time window in "${label}"`);
    return { name: name!, times: hours!.split(" & ").map((h) => window(h)), cells: cells.map((c) => parseAmount(c, "GBP")) };
  });
  assertFullDay(rows.flatMap((r) => r.times), "ubitricity");

  const text = pageText(html);
  const own = find(text,
    /Off-peak tariff \(12am-7am\) (\d+p per kWh) Standard tariff \(7am-4pm, 8pm-12am\) (\d+p per kWh) Peak tariff \(4pm-8pm\) (\d+p per kWh)/, "ubitricity: prices");
  if (rows.map((r) => `${r.name} ${r.cells[2]}`).join() !== ["Off-Peak", "Standard", "Peak"].map((n, i) => `${n} ${parseAmount(own[i]!, "GBP")}`).join())
    throw new Error("ubitricity: prices differ between Shell and ubitricity");
  const fee = find(text,
    /We charge Idle fees on our 7-22kW charge points between (\d+[ap]m-\d+[ap]m)\. This applies to users who pay through our PAYG webpage, or users who pay directly at the charge point\. An idle fee of (£\d+\.\d+)\/min will be applied after (\d+) minutes after your charge has been completed\./,
    "ubitricity: idle fee");

  const energy = (column: number): EnergyPrice[] => {
    const prices = new Set(rows.map((r) => r.cells[column]!));
    return prices.size === 1
      ? [{ price: [...prices][0]!, precision: "exact", current: "AC" }]
      : rows.flatMap((r) => r.times.map((time) => ({ price: r.cells[column]!, precision: "exact" as const, current: "AC" as const, time })));
  };
  const source = { url, method: "scraped" } as const;
  const notes = "Prices differ in some local authorities, e.g. Richmond, Wandsworth, Waltham Forest, Greenwich and Tower Hamlets.";
  return [
    tariff({ id: "ubitricity-adhoc", provider: "ubitricity", name: "Contactless / QR Code", kind: "adhoc" }, {
      energy: energy(2),
      blocking_fee: {
        status: "possible",
        rules: [{
          current: "AC", power_kw: { at_least: 7, up_to: 22 }, per_minute: parseAmount(fee[1]!, "GBP"),
          after_minutes: Number(fee[2]), after_charging: true, max: null, time: window(fee[0]!),
        }],
      },
      source, notes: `${notes} Charge points without smart charging have a flat price.`,
    }),
    tariff({ id: "ubitricity-app", provider: "ubitricity", name: "Shell App / Card", kind: "registered" }, { energy: energy(1), source, notes }),
    tariff({ id: "ubitricity-subscription", provider: "ubitricity", name: "Shell Recharge Subscription", kind: "subscription" }, {
      base_fee, energy: energy(0), source,
      notes: `The same subscription as at Shell Recharge, for up to ${limit} kWh per month. ${notes}`,
    }),
  ];
}

const table = async (fetchText: FetchText, json: string, name: keyof Tables) => fetchText(tableUrls(json)[name], "en");

export const shell: Provider = {
  id: "shell", name: "Shell Recharge", url,
  load: async (fetchText) => {
    const json = await fetchText(dataUrl, "en");
    return parseShell(json, {
      contactless: await table(fetchText, json, "contactless"), app: await table(fetchText, json, "app"),
      subscription: await table(fetchText, json, "subscription"),
    });
  },
};

export const ubitricity: Provider = {
  id: "ubitricity", name: "Shell Recharge On-Street (ubitricity)", url: onStreetUrl,
  load: async (fetchText) => {
    const json = await fetchText(dataUrl, "en");
    return parseUbitricity(json, await table(fetchText, json, "onStreet"), await fetchText(onStreetUrl, "en"));
  },
};
