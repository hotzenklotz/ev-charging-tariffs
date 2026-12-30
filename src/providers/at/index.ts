import { allego } from "../../operators/allego.ts";
import { electra } from "../../operators/electra.ts";
import { ionity } from "../../operators/ionity.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { daEmobil, oeamtc, omv } from "./networks.ts";
import { shell } from "./shell.ts";
import { smatrics } from "./smatrics.ts";
import {
  burgenlandEnergie, energieAg, energieSteiermark, evn, ikb, salzburgAg, tiwag, vkw, wienEnergie,
} from "./utilities.ts";

/** Large operators first */
export const providers: Provider[] = [
  wienEnergie, evn, smatrics, omv, tesla("at"), ionity("at"), shell,
  energieAg, energieSteiermark, salzburgAg, tiwag, ikb, vkw, burgenlandEnergie,
  oeamtc, daEmobil, electra("at"), allego("at"),
];
