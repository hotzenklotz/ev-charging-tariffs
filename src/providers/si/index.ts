import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";
import { gremo } from "./gremo.ts";
import { enertec, genI, mol } from "./networks.ts";
import { petrol } from "./petrol.ts";

/** Large operators first */
export const providers: Provider[] = [
  petrol, gremo, enertec, mol, genI, ionity("si"),
];
