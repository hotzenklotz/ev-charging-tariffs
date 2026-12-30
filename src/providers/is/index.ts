import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { hsorka, on, orkusalan } from "./energy.ts";
import { isorka, n1 } from "./manual.ts";
import { atlantsolia, instavolt, orkan } from "./networks.ts";

/** Large operators first */
export const providers: Provider[] = [on, isorka, n1, tesla("is"), orkusalan, orkan, instavolt, atlantsolia, hsorka];
