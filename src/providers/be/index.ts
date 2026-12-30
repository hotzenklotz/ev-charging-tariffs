import { allego } from "../../operators/allego.ts";
import { electra } from "../../operators/electra.ts";
import { fastned } from "../../operators/fastned.ts";
import { ionity } from "../../operators/ionity.ts";
import { powerdot } from "../../operators/powerdot.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { q8, shell } from "./fuel.ts";
import { antwerp, energyvision, interparking, sparki } from "./networks.ts";
import { aldi, dats24, lidl } from "./retail.ts";

/** Large operators first */
export const providers: Provider[] = [
  allego("be"), energyvision, antwerp, interparking, dats24, electra("be"), fastned("be"), tesla("be"), powerdot("be"),
  q8, lidl, sparki, ionity("be"), shell, aldi,
];
