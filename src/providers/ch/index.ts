import { electra } from "../../operators/electra.ts";
import { fastned } from "../../operators/fastned.ts";
import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";

/** Large operators first */
export const providers: Provider[] = [
  electra("ch"), fastned("ch"), ionity("ch"),
];
