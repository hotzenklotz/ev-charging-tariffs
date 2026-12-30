import { inflateRawSync } from "node:zlib";
import * as cheerio from "cheerio";
import type { ParsedTariff } from "../../schema.ts";
import { pageText, parseAmount, squash, type Provider } from "../../util.ts";

const url = "https://www.shell.lu/recharge-electrique/tarifs-de-shell-recharge.html";
// The page is rendered from this data file. Its price table is a spreadsheet linked there.
const dataUrl = "https://www.shell.lu/recharge-electrique/tarifs-de-shell-recharge.model.json";

/** Reads a file from a zip archive, which is what an xlsx file is. */
function unzip(zip: Buffer, name: string): string {
  const end = zip.lastIndexOf("PK\x05\x06");
  if (end < 0) throw new Error("Shell: price table is not an xlsx file");
  let at = zip.readUInt32LE(end + 16);
  for (let i = zip.readUInt16LE(end + 10); i > 0; i--) {
    const [size, nameLength, extra, comment, start] = [
      zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42),
    ];
    if (zip.toString("utf8", at + 46, at + 46 + nameLength) === name) {
      const from = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28);
      const data = zip.subarray(from, from + size);
      return (zip.readUInt16LE(at + 10) ? inflateRawSync(data, { maxOutputLength: 1e6 }) : data).toString("utf8");
    }
    at += 46 + nameLength + extra + comment;
  }
  throw new Error(`Shell: ${name} not found in price table`);
}

/** Non-empty rows of the first sheet */
function sheetRows(xlsx: Buffer): string[][] {
  const strings = cheerio.load(unzip(xlsx, "xl/sharedStrings.xml"), { xml: true });
  const shared = strings("si").toArray().map((el) => squash(strings(el).text()));
  const $ = cheerio.load(unzip(xlsx, "xl/worksheets/sheet1.xml"), { xml: true });
  return $("row").toArray()
    .map((row) => $(row).children("c").toArray().map((c) => {
      const value = $(c).children("v").text();
      return $(c).attr("t") === "s" ? shared[Number(value)]! : value;
    }))
    .filter((row) => row.some(Boolean));
}

export function tableUrl(json: string): string {
  const links = new Set(json.match(/https:\/\/www\.shell\.lu\/[^"]+\.xlsx(?=")/g));
  if (links.size !== 1) throw new Error("Shell: price table not found unambiguously");
  return [...links][0]!;
}

export function parseShell(json: string, xlsx: Buffer): ParsedTariff[] {
  const text = pageText(JSON.stringify(JSON.parse(json)).replace(/\\[nrt]/g, " "));
  if (!text.includes("Les tarifs de recharge ci-dessous s’appliquent au réseau Shell Recharge au Luxembourg.")) throw new Error("Shell: scope of the prices not found");
  const fee = text.match(/Pour chaque session de recharge avec une carte de Shell Recharge, des frais de transaction de (\d+,\d+ €) s'appliquent/);
  if (!fee) throw new Error("Shell: transaction fee not found");

  const [title, header, ...rows] = sheetRows(xlsx);
  const power = header?.join("|").match(/^Mode de paiement\|Bornes de recharge ultra-rapides \(>(\d+) kW\)$/);
  if (title?.join("|") !== "|Prix en €/kWh (TTC)" || !power || rows.length !== 2) throw new Error("Shell: price table has an unknown format");

  const tariff = (id: string, name: string, kind: ParsedTariff["kind"], session?: string): ParsedTariff => {
    const row = rows.find((r) => r[0] === name);
    if (row?.length !== 2) throw new Error(`Shell: price for "${name}" not found`);
    return {
      id, provider: "shell", name, kind,
      versions: [{
        valid_from: null,
        base_fee: null,
        energy: [{
          price: parseAmount(`${row[1]} €`), precision: "exact", current: "DC", power_kw: { over: Number(power[1]) },
          ...(session ? { session_fee: parseAmount(session) } : {}),
        }],
        blocking_fee: { status: "unknown" },
        source: { url, method: "scraped" },
        notes: "According to Shell, the price shown in the app is authoritative.",
      }],
    };
  };
  return [
    tariff("shell-card", "Carte de recharge Shell Recharge", "registered", fee[1]),
    tariff("shell-adhoc", "Carte bancaire", "adhoc"),
  ];
}

// The shared fetchText would garble a binary file.
async function fetchFile(file: string): Promise<Buffer> {
  const res = await fetch(file, { headers: { "user-agent": "ev-charging-tariffs-bot/0.1" }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${file}`);
  return Buffer.from(await res.arrayBuffer());
}

export const shell: Provider = {
  id: "shell", name: "Shell Recharge", url,
  load: async (fetchText) => {
    const json = await fetchText(dataUrl, "fr");
    return parseShell(json, await fetchFile(tableUrl(json)));
  },
};
