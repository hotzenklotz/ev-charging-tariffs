import { allego } from "../../operators/allego.ts";
import { fastned } from "../../operators/fastned.ts";
import { ionity } from "../../operators/ionity.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { beev } from "./beev.ts";
import { believ } from "./believ.ts";
import { bppulse } from "./bppulse.ts";
import { chargy } from "./chargy.ts";
import { evyve } from "./evyve.ts";
import { gridserve } from "./gridserve.ts";
import { instavolt } from "./instavolt.ts";
import { mfg } from "./mfg.ts";
import { osprey } from "./osprey.ts";
import { arnoldClark, lidl, smartCharge } from "./retail.ts";
import { shell, ubitricity } from "./shell.ts";

/** Large operators first */
export const providers: Provider[] = [
  ubitricity, tesla("gb"), instavolt, mfg, bppulse, gridserve, shell, osprey, believ, beev, chargy, lidl, smartCharge, evyve,
  ionity("gb"), fastned("gb"), arnoldClark, allego("gb"),
];
