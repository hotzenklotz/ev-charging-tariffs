import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, type Provider } from "../../util.ts";
import { tariff } from "./common.ts";

const url = "https://athenscharge.cityofathens.gr/";

export function parseAthensCharge(html: string): ParsedTariff[] {
  const text = pageText(html);
  const [price] = find(text,
    /Η τιμή είναι (\d,\d\d €) ανά κιλοβατώρα ?, με τον ΦΠΑ\. Πληρώνετε μόνο την ενέργεια που φορτίσατε, δεν υπάρχει πάγιο, ή χρέωση για τον χρόνο που μένετε στη θέση\./,
    "AthensCharge: price");
  find(text, /(Επιλέγετε «Συνέχεια ως Επισκέπτης».{0,100} Η τιμή της ενέργειας είναι ακριβώς η ίδια\.)/, "AthensCharge: price for guests");
  const terms = { energy: [{ price: parseAmount(price!), precision: "exact" as const }], blocking_fee: { status: "none" as const } };
  return [
    tariff({ id: "athenscharge-registered", provider: "athenscharge", name: "AthensCharge", kind: "registered" }, url, terms),
    tariff({ id: "athenscharge-adhoc", provider: "athenscharge", name: "Επισκέπτης", kind: "adhoc" }, url, terms),
  ];
}

export const athenscharge: Provider = {
  id: "athenscharge", name: "AthensCharge (City of Athens)", url,
  load: async (fetchText) => parseAthensCharge(await fetchText(url, "el")),
};
