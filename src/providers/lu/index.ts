import { electra } from "../../operators/electra.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { bestcharge } from "./bestcharge.ts";
import { enodrive } from "./enodrive.ts";
import { lidl } from "./lidl.ts";
import { q8 } from "./q8.ts";
import { shell } from "./shell.ts";
import { sudstroum } from "./sudstroum.ts";

/** Large operators first */
export const providers: Provider[] = [enodrive, bestcharge, sudstroum, lidl, q8, electra("lu"), shell, tesla("lu")];
