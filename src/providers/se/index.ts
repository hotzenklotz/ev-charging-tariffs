import { allego } from "../../operators/allego.ts";
import { ionity } from "../../operators/ionity.ts";
import { powerdot } from "../../operators/powerdot.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { eon } from "./eon.ts";
import { eviny, mer, recharge, vattenfall } from "./networks.ts";
import { goteborg, uppsala } from "./parking.ts";
import { circlek, lidl, okq8, st1 } from "./retail.ts";

/** Large operators first */
export const providers: Provider[] = [
  vattenfall, recharge, mer, tesla("se"), circlek, okq8, eon, st1, eviny, lidl, goteborg, uppsala,
  powerdot("se"), allego("se"), ionity("se"),
];
