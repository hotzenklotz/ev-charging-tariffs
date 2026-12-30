import { ionity } from "../../operators/ionity.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { gremo } from "./gremo.ts";
import { enertec, genI, mol } from "./networks.ts";
import { petrol } from "./petrol.ts";
import { megatel, mooncharge } from "./reviewed.ts";

/** Large operators first */
export const providers: Provider[] = [
  petrol, gremo, mooncharge, megatel, enertec, mol, genI, tesla("si"), ionity("si"),
];
