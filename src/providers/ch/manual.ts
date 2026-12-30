import agrolaJson from "./manual/agrola.json" with { type: "json" };
import aviavoltJson from "./manual/aviavolt.json" with { type: "json" };
import evpassJson from "./manual/evpass.json" with { type: "json" };
import { manualProvider } from "../../manual.ts";

export const evpass = manualProvider("evpass", "evpass", "https://www.evpass.ch/", evpassJson);
export const agrola = manualProvider("agrola", "AGROLA", "https://agrola.ch/de/private/public-charging", agrolaJson);
export const aviavolt = manualProvider("aviavolt", "AVIA VOLT", "https://aviavolt.ch/", aviavoltJson);
