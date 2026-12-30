import galpJson from "./manual/galp.json" with { type: "json" };
import iberdrolaJson from "./manual/iberdrola.json" with { type: "json" };
import moeveJson from "./manual/moeve.json" with { type: "json" };
import { manualProvider } from "../../manual.ts";

export const galp = manualProvider(
  "galp", "Galp", "https://www.galp.com/pt/pt/particulares/estrada/mobilidade-eletrica", galpJson,
);
export const iberdrola = manualProvider(
  "iberdrola", "Iberdrola / bp pulse", "https://www.iberdrola.pt/mobilidade-eletrica", iberdrolaJson,
);
export const moeve = manualProvider(
  "moeve", "Moeve", "https://www.moeve.pt/pt/particular/mobilidade-eletrica", moeveJson,
);
