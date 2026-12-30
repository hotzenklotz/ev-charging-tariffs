import { ionity } from "../../operators/ionity.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { eon, eonMyEnergy } from "./eon.ts";
import { mol, omv, shell } from "./fuel.ts";
import { lidl } from "./lidl.ts";
import { mobiliti } from "./mobiliti.ts";

/** Large operators first */
export const providers: Provider[] = [
  mobiliti, mol, eon, lidl, omv, shell, tesla("hu"), ionity("hu"), eonMyEnergy,
];
