import { ionity } from "../../operators/ionity.ts";
import type { Provider } from "../../util.ts";
import { ejoin } from "./ejoin.ts";
import { mol, omv, shell } from "./fuel.ts";
import { greenway } from "./greenway.ts";
import { zseDrive } from "./zse-drive.ts";

/** Large operators first */
export const providers: Provider[] = [
  zseDrive, greenway, ejoin, omv, shell, mol, ionity("sk"),
];
