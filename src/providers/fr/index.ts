import { allego } from "../../operators/allego.ts";
import { electra } from "../../operators/electra.ts";
import { fastned } from "../../operators/fastned.ts";
import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";
import { engieVianeo } from "./engie-vianeo.ts";
import { iziviaExpress, iziviaFast, iziviaGrandLyon } from "./izivia.ts";
import { lePlein } from "./le-plein.ts";
import { lidl } from "./lidl.ts";
import { plugInn } from "./plug-inn.ts";
import { eborn, metropolis, mobive, ouestCharge } from "./regional.ts";
import { totalenergies } from "./totalenergies.ts";

/** Roughly by size: national networks, then public networks of regions */
export const providers: Provider[] = [
  engieVianeo, lidl, totalenergies, electra("fr"), iziviaFast, allego("fr"), ionity("fr"), fastned("fr"),
  lePlein, plugInn, iziviaExpress, eborn, ouestCharge, mobive, metropolis, iziviaGrandLyon,
];
