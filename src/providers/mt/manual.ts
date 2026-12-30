import chargemyrideJson from "./manual/chargemyride.json" with { type: "json" };
import { manualProvider } from "../../manual.ts";

export const chargemyride = manualProvider("chargemyride", "Charge My Ride", "https://chargemyride.mt/", chargemyrideJson);
