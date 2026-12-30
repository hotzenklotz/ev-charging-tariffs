import type { Provider } from "../../util.ts";
import { hsorka, on, orkusalan } from "./energy.ts";
import { atlantsolia, instavolt, orkan } from "./networks.ts";

/** Large operators first */
export const providers: Provider[] = [on, orkusalan, orkan, instavolt, atlantsolia, hsorka];
