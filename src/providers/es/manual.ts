import iberdrolaJson from "./manual/iberdrola.json" with { type: "json" };
import moeveJson from "./manual/moeve.json" with { type: "json" };
import { manualProvider } from "../../manual.ts";

export const iberdrola = manualProvider(
  "iberdrola", "Iberdrola / bp pulse", "https://www.iberdrola.es/movilidad-electrica/recarga-publica", iberdrolaJson,
);
export const moeve = manualProvider(
  "moeve", "Moeve", "https://www.moeve.es/es/particular/movilidad-electrica", moeveJson,
);
