import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { mol, omv, petrom, rompetrol } from "./fuel.ts";
import { echarge, ppcblue } from "./manual.ts";
import { eldrive, eon, evconnect, evspots, sibiu } from "./networks.ts";

/** Large operators first */
export const providers: Provider[] = [
  echarge, ppcblue, omv, petrom, eldrive, evconnect, mol, eon, evspots, rompetrol, tesla("ro"), sibiu,
];
