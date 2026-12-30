import { electra } from "../../operators/electra.ts";
import { fastned } from "../../operators/fastned.ts";
import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";
import { iwb } from "./iwb.ts";
import { joya } from "./joya.ts";
import { agrola, tesla } from "./pv-strom.ts";
import { amag, lidl, migrol, socar } from "./retail.ts";
import { shell } from "./shell.ts";

/** Large operators first */
export const providers: Provider[] = [
  joya, shell, tesla, migrol, agrola, ionity("ch"), lidl, electra("ch"), fastned("ch"), socar, iwb, amag,
];
