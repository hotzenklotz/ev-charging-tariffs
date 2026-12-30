import type { Provider } from "../../util.ts";
import { mer, totalenergies } from "./adhoc-only.ts";
import { aldiSued } from "./aldi-sued.ts";
import { allego } from "../../operators/allego.ts";
import { aral } from "./aral.ts";
import { carBrands } from "./car-brands.ts";
import { cityProviders } from "./city.ts";
import { citywatt } from "./citywatt.ts";
import { electra } from "../../operators/electra.ts";
import { enbw } from "./enbw.ts";
import { eon } from "./eon.ts";
import { ewe } from "./ewe.ts";
import { fastned } from "../../operators/fastned.ts";
import { ionity } from "../../operators/ionity.ts";
import { kaufland } from "./kaufland.ts";
import { lidl } from "./lidl.ts";
import { pfalzwerke } from "./pfalzwerke.ts";
import { shell } from "./shell.ts";
import { teag } from "./teag.ts";
import { tesla } from "./tesla.ts";
import { vattenfall } from "./vattenfall.ts";

/** Ordered by number of fast charging points in Germany, then municipal utilities and car makers */
export const providers: Provider[] = [
  enbw, tesla, aral, shell, ewe, allego("de"), pfalzwerke, lidl, eon, ionity("de"),
  vattenfall, kaufland, aldiSued, mer, teag, totalenergies,
  citywatt, electra("de"), fastned("de"), ...cityProviders, ...carBrands,
];
