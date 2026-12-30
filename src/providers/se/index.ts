import { allego } from "../../operators/allego.ts";
import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";
import { eon } from "./eon.ts";
import { eviny, mer, recharge, vattenfall } from "./networks.ts";
import { goteborg, uppsala } from "./parking.ts";
import { circlek, lidl, okq8, st1 } from "./retail.ts";

/** Large operators first */
export const providers: Provider[] = [
  vattenfall, mer, recharge, circlek, okq8, eon, st1, eviny, lidl, goteborg, uppsala,
  allego("se"), ionity("se"),
];
