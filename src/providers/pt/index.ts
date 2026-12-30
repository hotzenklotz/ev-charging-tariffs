import { ionity } from "../../operators/ionity.ts";
import { powerdot } from "../../operators/powerdot.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { atlante } from "./atlante.ts";
import { continente } from "./continente.ts";
import { edp } from "./edp.ts";
import { enable } from "./enable.ts";
import { galp, iberdrola, moeve } from "./manual.ts";

/** Large operators first */
export const providers: Provider[] = [
  galp, edp, powerdot("pt"), iberdrola, atlante, continente, moeve, tesla("pt"), ionity("pt"), enable,
];
