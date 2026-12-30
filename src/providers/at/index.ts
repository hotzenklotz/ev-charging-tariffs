import { allego } from "../../operators/allego.ts";
import { electra } from "../../operators/electra.ts";
import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";
import { daEmobil, oeamtc, omv } from "./networks.ts";
import { shell } from "./shell.ts";
import { smatrics } from "./smatrics.ts";
import {
  burgenlandEnergie, energieAg, energieSteiermark, evn, ikb, kelag, linzAg, salzburgAg, tiwag, vkw, wienEnergie,
} from "./utilities.ts";

/** Large operators first */
export const providers: Provider[] = [
  wienEnergie, evn, smatrics, omv, ionity("at"), shell,
  kelag, energieAg, energieSteiermark, salzburgAg, linzAg, tiwag, ikb, vkw, burgenlandEnergie,
  oeamtc, daEmobil, electra("at"), allego("at"),
];
