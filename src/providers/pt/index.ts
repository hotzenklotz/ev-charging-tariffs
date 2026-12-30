import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";
import { atlante } from "./atlante.ts";
import { continente } from "./continente.ts";
import { edp } from "./edp.ts";
import { enable } from "./enable.ts";

/** Large operators first */
export const providers: Provider[] = [
  edp, atlante, continente, ionity("pt"), enable,
];
