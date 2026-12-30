import type { ParsedTariff } from "../../schema.ts";
import { find, pageText, parseAmount, type Provider } from "../../util.ts";
import { tariff } from "./common.ts";

const url = "https://www.incharge.gr/el/drivers-club/";

export function parseIncharge(html: string): ParsedTariff[] {
  const text = pageText(html);
  find(text, /( 1 Τελική τιμή συμπεριλαμβανομένου ΦΠΑ 6%)/, "incharge: VAT footnote");
  find(text, /(Το κόστος κατειλημμένης θέσης αποτελεί χρέωση που επιβάλλεται όταν ένα όχημα παραμένει συνδεδεμένο σε σταθμό φόρτισης χωρίς να πραγματοποιείται φόρτιση)/, "incharge: blocking fee");
  // The first letter is sometimes a Latin A.
  const [from, to, discount] = find(text,
    /[AΑ]πό (\d\d:\d\d)μμ έως (\d\d:\d\d)πμ υπάρχει πρόσθετη έκπτωση (\d+)% σε όλα τα AC σημεία φόρτισης, με εξαίρεση τα ξενοδοχεία\. 1 Τελική/, "incharge: night discount");
  const [fee, promo] = find(text, /Ετήσια συνδρομή (\d+€) Έκπτωση 50% για τον πρώτο χρόνο συνδρομής \((\d+€)\)/, "incharge: Premium base fee");

  const energy = (plan: string): ParsedTariff["versions"][number]["energy"] => {
    const [ac, dc, motorway] = find(text, new RegExp(
      `${plan} AC φόρτιση: (€ \\S+) 1 DC φόρτιση: (€ \\S+) 1 DC φόρτιση \\(ΣΕΑ/Εθνικές Οδοί\\): (€ \\S+) 1 `), "incharge: prices").map((p) => parseAmount(p));
    return [
      { price: ac!, precision: "exact", current: "AC" },
      { price: Math.round(ac! * (100 - Number(discount)) * 10) / 1000, precision: "exact", current: "AC", time: { from: from!, to: to! } },
      { price: dc!, price_max: motorway!, precision: "range", current: "DC" },
    ];
  };
  const notes = "The higher DC price applies at motorway service areas and national roads. The night price is calculated from the stated discount and does not apply at hotels. " +
    "There is a fee for staying connected after charging, the page does not state its amount.";
  return [
    tariff({ id: "nrg-incharge-adhoc", provider: "nrg-incharge", name: "Guest", kind: "adhoc" }, url,
      { energy: energy("Guest Δεν απαιτείται εγγραφή στην υπηρεσία\\. .{1,100} βάσει των παρακάτω χρεώσεων:"), notes }),
    tariff({ id: "nrg-incharge-member", provider: "nrg-incharge", name: "Member", kind: "registered" }, url,
      { energy: energy("Member Εξασφαλίστε προνομιακές τιμές φόρτισης"), notes }),
    tariff({ id: "nrg-incharge-premium", provider: "nrg-incharge", name: "Premium", kind: "subscription" }, url,
      { base_fee: { amount: parseAmount(fee!), per: "year" }, energy: energy("Premium Εξασφαλίστε προνομιακές τιμές φόρτισης"),
        notes: `${notes} The first year costs ${promo}.` }),
  ];
}

export const incharge: Provider = {
  id: "nrg-incharge", name: "incharge (nrg)", url,
  load: async (fetchText) => parseIncharge(await fetchText(url, "el")),
};
