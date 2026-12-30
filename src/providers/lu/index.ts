import { electra } from "../../operators/electra.ts";
import type { Provider } from "../../util.ts";

/** Large operators first */
export const providers: Provider[] = [
  electra("lu"),
];
