import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { eldrive } from "./eldrive.ts";
import { electrocharge } from "./electrocharge.ts";
import { fines } from "./fines.ts";
import { kaufland } from "./kaufland.ts";
import { omv } from "./omv.ts";
import { wink } from "./wink.ts";

/** Large operators first */
export const providers: Provider[] = [eldrive, fines, wink, electrocharge, omv, kaufland, tesla("bg")];
