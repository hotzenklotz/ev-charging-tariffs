import { allego } from "../../operators/allego.ts";
import { electra } from "../../operators/electra.ts";
import { fastned } from "../../operators/fastned.ts";
import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";
import { endesa, zunder } from "./app-prices.ts";
import { acciona, endolla, eranovum } from "./networks.ts";
import { repsol } from "./repsol.ts";
import { wenea } from "./wenea.ts";

/** Large operators first */
export const providers: Provider[] = [
  endesa, repsol, zunder, wenea, acciona, endolla, eranovum, ionity("es"), allego("es"), fastned("es"), electra("es"),
];
