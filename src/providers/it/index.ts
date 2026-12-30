import { allego } from "../../operators/allego.ts";
import { electra } from "../../operators/electra.ts";
import { fastned } from "../../operators/fastned.ts";
import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";
import { enel, ewiva } from "./enel.ts";
import { duferco, electrip, freeToX, neogy, powy } from "./networks.ts";
import { plenitude } from "./plenitude.ts";

/** Large operators first */
export const providers: Provider[] = [
  enel, plenitude, ewiva, powy, electrip, freeToX, neogy, duferco,
  ionity("it"), electra("it"), allego("it"), fastned("it"),
];
