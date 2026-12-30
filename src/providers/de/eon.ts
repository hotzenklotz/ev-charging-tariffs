import type { ParsedTariff } from "../../schema.ts";
import { adacUrl, parseAdac } from "./sources/adac.ts";
import { fetchAdhocPrice } from "./sources/einfacheauto.ts";
import { parseAmount, type Provider } from "../../util.ts";
import { adhocTariff } from "./adhoc-only.ts";

export function parseEon(adacHtml: string, today: string): ParsedTariff[] {
  const adac = parseAdac(adacHtml, today);
  return (["More", "Light"] as const).map((name) => {
    const t = adac.tariff(`E.ON Drive ${name}`);
    const energy = (["AC", "DC"] as const).flatMap((current) => {
      const price = t.price(current, "E.ON");
      return price ? [{ ...price, current }] : [];
    });
    return {
      id: `eon-${name.toLowerCase()}`, provider: "eon", name: `Drive ${name}`, kind: t.baseFee ? "subscription" : "registered",
      versions: [{
        valid_from: null,
        base_fee: t.baseFee ? { amount: parseAmount(t.baseFee), per: "month" } : null,
        energy,
        blocking_fee: { status: "unknown" },
        source: { url: adacUrl, method: "third_party" },
        ...(energy.length ? {} : { notes: "Variable prices according to ADAC, shown in the app." }),
      }],
    };
  });
}

/** The website rejects automated requests (403), so this relies on ADAC and a press overview. */
export const eon: Provider = {
  id: "eon", name: "E.ON Drive", url: "https://www.eon-drive.de/de/unterwegs-laden.html",
  load: async (fetchText, today) => {
    const [adac, adhoc] = await Promise.all([fetchText(adacUrl), fetchAdhocPrice(fetchText, "E.ON Drive", today)]);
    return [...parseEon(adac, today), adhocTariff("eon", adhoc)];
  },
};
