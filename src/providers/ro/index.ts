import type { Provider } from "../../util.ts";
import { mol, omv, petrom, rompetrol } from "./fuel.ts";
import { eldrive, eon, evconnect, evspots, sibiu } from "./networks.ts";

/** Large operators first */
export const providers: Provider[] = [
  omv, petrom, eldrive, evconnect, mol, eon, evspots, rompetrol, sibiu,
];
