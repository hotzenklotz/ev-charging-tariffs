import type { Provider } from "../../util.ts";
import { eac } from "./eac.ts";

/** Large operators first */
export const providers: Provider[] = [eac];
