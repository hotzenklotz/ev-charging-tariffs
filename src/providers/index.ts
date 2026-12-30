import aldiSued from "../../manual/aldi-sued.json" with { type: "json" };
import eon from "../../manual/eon.json" with { type: "json" };
import mer from "../../manual/mer.json" with { type: "json" };
import shell from "../../manual/shell.json" with { type: "json" };
import teag from "../../manual/teag.json" with { type: "json" };
import tesla from "../../manual/tesla.json" with { type: "json" };
import totalenergies from "../../manual/totalenergies.json" with { type: "json" };
import type { Provider } from "../util.ts";
import { allego } from "./allego.ts";
import { aral } from "./aral.ts";
import { citywatt } from "./citywatt.ts";
import { electra } from "./electra.ts";
import { enbw } from "./enbw.ts";
import { ewe } from "./ewe.ts";
import { fastned } from "./fastned.ts";
import { ionity } from "./ionity.ts";
import { kaufland } from "./kaufland.ts";
import { lidl } from "./lidl.ts";
import { manualProvider } from "./manual.ts";
import { pfalzwerke } from "./pfalzwerke.ts";
import { vattenfall } from "./vattenfall.ts";

/** Ordered by number of fast charging points in Germany */
export const providers: Provider[] = [
  enbw, manualProvider(tesla), aral, manualProvider(shell), ewe, allego, pfalzwerke, lidl, manualProvider(eon), ionity,
  vattenfall, kaufland, manualProvider(aldiSued), manualProvider(mer), manualProvider(teag), manualProvider(totalenergies),
  citywatt, electra, fastned,
];
