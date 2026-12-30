import echargeJson from "./manual/echarge.json" with { type: "json" };
import ppcblueJson from "./manual/ppcblue.json" with { type: "json" };
import { manualProvider } from "../../manual.ts";

export const echarge = manualProvider("echarge", "e-charge (Renovatio)", "https://www.e-charge.ro/", echargeJson);
export const ppcblue = manualProvider("ppcblue", "PPC blue", "https://www.ppcblue.ro/", ppcblueJson);
