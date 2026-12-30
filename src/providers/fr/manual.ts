import belibJson from "./manual/belib.json" with { type: "json" };
import drivecoJson from "./manual/driveco.json" with { type: "json" };
import eleclercJson from "./manual/eleclerc.json" with { type: "json" };
import freshmileJson from "./manual/freshmile.json" with { type: "json" };
import { manualProvider } from "../../manual.ts";

export const belib = manualProvider("belib", "Belib'", "https://belib.paris/", belibJson);
export const eleclerc = manualProvider("eleclerc", "E.Leclerc (Charge E-Lec)", "https://charge-elec.leclerc/", eleclercJson);
export const driveco = manualProvider("driveco", "Driveco", "https://driveco.com/", drivecoJson);
export const freshmile = manualProvider(
  "freshmile", "Freshmile", "https://www.freshmile.com/nos-solutions/cartes-de-recharge/cartes-de-recharge-particuliers/", freshmileJson,
);
