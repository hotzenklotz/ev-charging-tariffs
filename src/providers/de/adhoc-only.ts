import type { ParsedTariff } from "../../schema.ts";
import { einfacheautoUrl, fetchAdhocPrice } from "./sources/einfacheauto.ts";
import type { Provider } from "../../util.ts";

/** Ad hoc tariff from the monthly press overview */
export const adhocTariff = (provider: string, price: Awaited<ReturnType<typeof fetchAdhocPrice>>): ParsedTariff => ({
  id: `${provider}-adhoc`, provider, name: "Ad hoc", kind: "adhoc",
  versions: [{
    valid_from: null,
    base_fee: null,
    energy: [price],
    blocking_fee: { status: "unknown" },
    source: { url: einfacheautoUrl, method: "third_party" },
    notes: "Monthly press overview. Prices differ per station.",
  }],
});

const adhocOnly = (id: string, name: string, url: string, label: string): Provider => ({
  id, name, url,
  load: async (fetchText, today) => [adhocTariff(id, await fetchAdhocPrice(fetchText, label, today))],
});

// Mer states no prices on its website, TotalEnergies only per station on a page that rejects automated requests.
export const mer = adhocOnly("mer", "Mer", "https://de.mer.eco/", "MER");
export const totalenergies = adhocOnly("totalenergies", "TotalEnergies", "https://totalenergies.de/elektromobilitaet/faq", "TotalEnergies");
