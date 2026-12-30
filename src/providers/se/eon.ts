import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { addDays, cents, find, NeedsReview, parseAmount, squash, type Provider } from "../../util.ts";
import { consumerText, DC } from "./common.ts";

/** The website of E.ON rejects bots, so the prices come from the comparison of laddpriser.nu. */
export const laddpriserUrl = "https://laddpriser.nu/laddkort";

const MONTHS = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];

/** First day after "31 december 2026" */
function dayAfter(text: string): string {
  const [day, name, year] = find(text, /^(\d{1,2}) (\p{L}+) (\d{4})$/u, `E.ON: date "${text}"`);
  const month = MONTHS.indexOf(name!) + 1;
  if (!month) throw new Error(`E.ON: cannot read date "${text}"`);
  return addDays(`${year}-${String(month).padStart(2, "0")}-${day!.padStart(2, "0")}`, 1);
}

export function parseEon(html: string, today: string): ParsedTariff[] {
  const [updated] = find(consumerText(html), /Senast uppdaterad: (\d{4}-\d\d-\d\d)/, "laddpriser.nu: date");
  if (today > addDays(updated!, 45)) throw new NeedsReview(`laddpriser.nu: not updated since ${updated}`);

  const $ = cheerio.load(html);
  const plan = (name: string) => {
    const row = $("tr[data-name]").filter((_, el) => $(el).attr("data-name") === `E.ON Drive Public ${name}`);
    const cells = row.children().toArray().map((el) => squash($(el).text()));
    if (row.length !== 1 || cells.length !== 6) throw new Error(`E.ON: plan "${name}" not found unambiguously`);
    const [, dc, ac, fee, , info] = cells;
    return {
      ac: parseAmount(`${ac} kr`, "SEK"), dc: parseAmount(`${dc} kr`, "SEK"), info: info!,
      fee: fee === "Ingen" ? null : parseAmount(find(fee!, /^(\d+ kr)\/mån$/, `E.ON: base fee of "${name}"`)[0]!, "SEK"),
    };
  };
  const version = (ac: number, dc: number, fee: number | null, notes: string, valid_from: string | null = null): ParsedTariff["versions"][number] => ({
    valid_from,
    base_fee: fee === null ? null : { amount: fee, per: "month" },
    energy: [{ price: ac, precision: "from", current: "AC" }, { price: dc, precision: "from", ...DC }],
    blocking_fee: { status: "unknown" },
    source: { url: laddpriserUrl, method: "third_party" },
    notes,
  });
  const tariff = (name: string, kind: ParsedTariff["kind"], versions: ParsedTariff["versions"]): ParsedTariff =>
    ({ id: `eon-${name.toLowerCase()}`, provider: "eon", name: `E.ON Drive ${name}`, kind, versions });
  /** Groups of the pattern if the text still mentions an introductory offer */
  const intro = (name: string, info: string, pattern: RegExp) =>
    /introduktion/i.test(info) ? find(info, pattern, `E.ON: end of the introductory offer of "${name}"`) : undefined;

  const direct = plan("Direct");
  find(direct.info, /(angivna priser är frånpriser)/, "E.ON: \"from\" prices of Direct");
  if (direct.fee !== null) throw new Error("E.ON: Direct has a base fee");

  const member = plan("Member");
  if (member.fee !== null) throw new Error("E.ON: Member has a base fee");
  const offer = intro("Member", member.info,
    /Ger rabatt på Direct-priset: (\d+) % under introduktionsperioden till (\d+ \p{L}+ \d{4}), därefter (\d+) % ordinarie/u);
  const faster = "Chargers from 100 kW cost more.";
  const memberVersions = [version(member.ac, member.dc, null, offer
    ? `${offer[0]} % off Direct as an introductory offer. ${faster}` : `Discount on Direct. ${faster}`)];
  if (offer) {
    const reduced = (amount: number) => cents(amount * (1 - Number(offer[2]) / 100));
    memberVersions.push(version(reduced(direct.ac), reduced(direct.dc), null,
      `Calculated: ${offer[2]} % off the Direct prices known so far, rounded. ${faster}`, dayAfter(offer[1]!)));
  }

  const subscription = (name: string) => {
    const { ac, dc, fee, info } = plan(name);
    if (fee === null) throw new Error(`E.ON: base fee of "${name}" not found`);
    const [kwh] = find(info, /^(?:Visa ?)?(\d+) kWh ingår per månad\./, `E.ON: included energy of "${name}"`);
    find(info, /(Efter potten: \S+ kr\/kWh på AC och från \S+ kr\/kWh på DC under 100 kW)/, `E.ON: conditions of "${name}"`);
    const later = intro(name, info, /(\d+ kr)\/mån är introduktionspris till (\d+ \p{L}+ \d{4}); därefter (\d+ kr)\/mån/u);
    if (later && parseAmount(later[0]!, "SEK") !== fee) throw new Error(`E.ON: two different base fees of "${name}"`);
    const notes = `The base fee includes ${kwh} kWh per month, the prices apply afterwards. No price is published for DC from 100 kW.`;
    return tariff(name, "subscription", [
      version(ac, dc, fee, later ? `${notes} The base fee is an introductory offer.` : notes),
      ...(later ? [version(ac, dc, parseAmount(later[2]!, "SEK"), notes, dayAfter(later[1]!))] : []),
    ]);
  };
  return [
    tariff("Direct", "adhoc", [version(direct.ac, direct.dc, null, faster)]),
    tariff("Member", "registered", memberVersions),
    subscription("Plus"),
    subscription("Premium"),
  ];
}

export const eon: Provider = {
  id: "eon", name: "E.ON Drive", url: "https://www.eon.se/",
  load: async (fetchText, today) => parseEon(await fetchText(laddpriserUrl, "sv"), today),
};
