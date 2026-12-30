import { ionity } from "../../operators/ionity.ts";
import { tesla } from "../../operators/tesla.ts";
import type { Provider } from "../../util.ts";
import { elektrum, enefit, virsi } from "./cenotava.ts";
import { eleport } from "./eleport.ts";
import { ignitis } from "./ignitis.ts";

/** Large operators first */
export const providers: Provider[] = [
  elektrum, ignitis, eleport, enefit, virsi, ionity("lv"), tesla("lv"),
];
