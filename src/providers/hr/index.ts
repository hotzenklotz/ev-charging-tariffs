import { ionity } from "../../operators/ionity.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { electrip } from "./electrip.ts";
import { elen } from "./elen.ts";
import { eleport } from "./eleport.ts";
import { greenway } from "./greenway.ts";
import { hrvatskiTelekom } from "./hrvatski-telekom.ts";
import { lidl } from "./lidl.ts";
import { mol } from "./mol.ts";
import { petrol } from "./petrol.ts";

/** Large operators first */
export const providers: Provider[] = [
  elen, petrol, hrvatskiTelekom, electrip, tesla("hr"), ionity("hr"), eleport, greenway, mol, lidl,
];
