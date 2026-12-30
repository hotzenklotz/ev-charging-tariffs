import { allego } from "../../operators/allego.ts";
import { electra } from "../../operators/electra.ts";
import { fastned } from "../../operators/fastned.ts";
import { ionity } from "../../operators/ionity.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { lidl } from "./lidl.ts";
import { qwello } from "./qwello.ts";
import { shell } from "./shell.ts";
import { totalenergies } from "./totalenergies.ts";
import { vattenfall } from "./vattenfall.ts";
import { velian } from "./velian.ts";

/** Large operators first */
export const providers: Provider[] = [
  vattenfall, totalenergies, allego("nl"), fastned("nl"), tesla("nl"), shell, qwello, velian, ionity("nl"), lidl, electra("nl"),
];
