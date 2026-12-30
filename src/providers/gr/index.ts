import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { athenscharge } from "./athenscharge.ts";
import { chargespot } from "./chargespot.ts";
import { electrip } from "./electrip.ts";
import { incharge } from "./incharge.ts";
import { blink, deiBlue, eko, joltie } from "./press.ts";

/** Ordered by number of charging points in the public register */
export const providers: Provider[] = [deiBlue, incharge, chargespot, eko, joltie, blink, electrip, athenscharge, tesla("gr")];
