import isorkaJson from "./manual/isorka.json" with { type: "json" };
import n1Json from "./manual/n1.json" with { type: "json" };
import { manualProvider } from "../../manual.ts";

export const isorka = manualProvider("isorka", "Ísorka", "https://isorka.is/", isorkaJson);
export const n1 = manualProvider("n1", "N1", "https://www.n1.is/", n1Json);
