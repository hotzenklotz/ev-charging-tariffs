import { allego } from "../../operators/allego.ts";
import { electra } from "../../operators/electra.ts";
import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";

/** Large operators first */
export const providers: Provider[] = [
  allego("at"), electra("at"), ionity("at"),
];
