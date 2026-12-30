import { allego } from "../../operators/allego.ts";
import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";

/** Large operators first */
export const providers: Provider[] = [
  allego("fi"), ionity("fi"),
];
