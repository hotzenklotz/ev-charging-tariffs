import { electra } from "../../operators/electra.ts";
import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";

/** Large operators first */
export const providers: Provider[] = [
  electra("cz"), ionity("cz"),
];
