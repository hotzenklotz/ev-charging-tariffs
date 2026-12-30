import { allego } from "../../operators/allego.ts";
import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";
import { autoliitto, faast } from "./faast.ts";
import { neste, st1 } from "./fuel.ts";
import { kLataus } from "./k-lataus.ts";
import { abc, lidl, plugit, tesla } from "./lataushinta.ts";
import { recharge } from "./recharge.ts";

/** Large operators first */
export const providers: Provider[] = [
  abc, kLataus, plugit, recharge, lidl, tesla, neste, st1, ionity("fi"), autoliitto, faast, allego("fi"),
];
