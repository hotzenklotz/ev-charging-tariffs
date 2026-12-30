import { allego } from "../../operators/allego.ts";
import { atlante } from "../../operators/atlante.ts";
import { electra } from "../../operators/electra.ts";
import { fastned } from "../../operators/fastned.ts";
import { ionity } from "../../operators/ionity.ts";
import { powerdot } from "../../operators/powerdot.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { endesa, zunder } from "./app-prices.ts";
import { iberdrola, moeve } from "./manual.ts";
import { acciona, endolla, eranovum } from "./networks.ts";
import { repsol } from "./repsol.ts";
import { wenea } from "./wenea.ts";

/** Large operators first */
export const providers: Provider[] = [
  iberdrola, endesa, repsol, tesla("es"), zunder, moeve, powerdot("es"), wenea, acciona, endolla, eranovum,
  ionity("es"), allego("es"), fastned("es"), electra("es"), atlante("es"),
];
