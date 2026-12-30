import { ionity } from "../../operators/ionity.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { brite } from "./brite.ts";
import { esb } from "./esb.ts";
import { ezo } from "./ezo.ts";
import { lidl } from "./lidl.ts";
import { source } from "./source.ts";
import { weev } from "./weev.ts";

/** Large operators first */
export const providers: Provider[] = [
  esb, ezo, lidl, tesla("ie"), ionity("ie"), weev, source, brite,
];
