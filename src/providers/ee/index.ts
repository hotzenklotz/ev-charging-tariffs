import { allego } from "../../operators/allego.ts";
import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";
import { eleport } from "./eleport.ts";
import { enefit } from "./enefit.ts";
import { alexela, terminal } from "./fuel.ts";
import { ignitis } from "./ignitis.ts";
import { elektrum } from "./manual.ts";

/** Large operators first */
export const providers: Provider[] = [
  enefit, elektrum, eleport, ignitis, alexela, terminal, ionity("ee"), allego("ee"),
];
