import { allego } from "../../operators/allego.ts";
import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";
import { budimex } from "./budimex.ts";
import { greenway } from "./greenway.ts";
import { moya } from "./moya.ts";
import { orlen } from "./orlen.ts";
import { polenergia } from "./polenergia.ts";
import { chargeeuropa, lidl } from "./registry.ts";
import { eleport, enefit, kaufland } from "./simple.ts";
import { tauron } from "./tauron.ts";

/** Roughly by number of charging points in Poland */
export const providers: Provider[] = [
  greenway, lidl, orlen, kaufland, moya, budimex, tauron, eleport,
  chargeeuropa, enefit, polenergia, ionity("pl"), allego("pl"),
];
