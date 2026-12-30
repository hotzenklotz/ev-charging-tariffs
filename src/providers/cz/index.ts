import { electra } from "../../operators/electra.ts";
import { ionity } from "../../operators/ionity.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { cez } from "./cez.ts";
import { eon } from "./eon.ts";
import { mol, omv, orlen, shell } from "./fuel.ts";
import { innogy } from "./innogy.ts";
import { lidl } from "./lidl.ts";
import { pre } from "./pre.ts";
import { teplarnyBrno } from "./teplarny-brno.ts";

/** Large operators first */
export const providers: Provider[] = [
  cez, pre, eon, teplarnyBrno, lidl, mol, innogy, shell, tesla("cz"), ionity("cz"), orlen, omv, electra("cz"),
];
