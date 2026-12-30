import { allego } from "../../operators/allego.ts";
import { atlante } from "../../operators/atlante.ts";
import { electra } from "../../operators/electra.ts";
import { fastned } from "../../operators/fastned.ts";
import { ionity } from "../../operators/ionity.ts";
import { powerdot } from "../../operators/powerdot.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { engieVianeo } from "./engie-vianeo.ts";
import { iziviaExpress, iziviaFast, iziviaGrandLyon } from "./izivia.ts";
import { lePlein } from "./le-plein.ts";
import { lidl } from "./lidl.ts";
import { belib, driveco, eleclerc, freshmile } from "./manual.ts";
import { plugInn } from "./plug-inn.ts";
import { eborn, metropolis, mobive, ouestCharge } from "./regional.ts";
import { totalenergies } from "./totalenergies.ts";

/** Roughly by size: national networks, then public networks of regions */
export const providers: Provider[] = [
  tesla("fr"), powerdot("fr"), engieVianeo, lidl, totalenergies, driveco, eleclerc, freshmile,
  electra("fr"), iziviaFast, allego("fr"), ionity("fr"), fastned("fr"), atlante("fr"),
  lePlein, plugInn, iziviaExpress, belib, eborn, ouestCharge, mobive, metropolis, iziviaGrandLyon,
];
