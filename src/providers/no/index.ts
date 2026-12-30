import { allego } from "../../operators/allego.ts";
import { ionity } from "../../operators/ionity.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { circlek, st1 } from "./fuel.ts";
import { eviny, kople, mer, recharge } from "./networks.ts";
import { ishavsveien, ragde, trondheim } from "./regional.ts";

/** Large operators first */
export const providers: Provider[] = [
  tesla("no"), eviny, recharge, kople, circlek, mer, ionity("no"), st1, ishavsveien, ragde, trondheim, allego("no"),
];
