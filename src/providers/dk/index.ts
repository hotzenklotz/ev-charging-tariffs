import { allego } from "../../operators/allego.ts";
import { fastned } from "../../operators/fastned.ts";
import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";
import { clever, eon, nrgi, shell, tesla } from "./fdm.ts";
import { circlek, ok, q8, unox } from "./fuel.ts";
import { eviny, recharge } from "./nordic.ts";
import { norlys } from "./norlys.ts";

/** Large operators first */
export const providers: Provider[] = [
  clever, norlys, eon, ok, tesla, circlek, q8, unox, shell, nrgi, recharge, eviny,
  allego("dk"), fastned("dk"), ionity("dk"),
];
