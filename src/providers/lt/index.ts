import { ionity } from "../../operators/ionity.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { eldrive, elektrum, eleport, ignitis, lidl } from "./networks.ts";
import { enefit, inbalance, kaunas, neste, stateRoads, vilnius } from "./register.ts";

/** Large operators first */
export const providers: Provider[] = [
  ignitis, eldrive, enefit, inbalance, vilnius, elektrum, lidl, stateRoads, eleport, kaunas, neste, ionity("lt"), tesla("lt"),
];
