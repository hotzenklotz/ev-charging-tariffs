import type { Country } from "../country.ts";
import type { Provider } from "../util.ts";
import { providers as at } from "./at/index.ts";
import { providers as be } from "./be/index.ts";
import { providers as bg } from "./bg/index.ts";
import { providers as ch } from "./ch/index.ts";
import { providers as cy } from "./cy/index.ts";
import { providers as cz } from "./cz/index.ts";
import { providers as de } from "./de/index.ts";
import { providers as dk } from "./dk/index.ts";
import { providers as ee } from "./ee/index.ts";
import { providers as es } from "./es/index.ts";
import { providers as fi } from "./fi/index.ts";
import { providers as fr } from "./fr/index.ts";
import { providers as gb } from "./gb/index.ts";
import { providers as gr } from "./gr/index.ts";
import { providers as hr } from "./hr/index.ts";
import { providers as hu } from "./hu/index.ts";
import { providers as ie } from "./ie/index.ts";
import { providers as is } from "./is/index.ts";
import { providers as it } from "./it/index.ts";
import { providers as lt } from "./lt/index.ts";
import { providers as lu } from "./lu/index.ts";
import { providers as lv } from "./lv/index.ts";
import { providers as mt } from "./mt/index.ts";
import { providers as nl } from "./nl/index.ts";
import { providers as no } from "./no/index.ts";
import { providers as pl } from "./pl/index.ts";
import { providers as pt } from "./pt/index.ts";
import { providers as ro } from "./ro/index.ts";
import { providers as se } from "./se/index.ts";
import { providers as si } from "./si/index.ts";
import { providers as sk } from "./sk/index.ts";

export const providers: Record<Country, Provider[]> = {
  de, at, be, ch, cz, dk, fr, lu, nl, pl,
  es, fi, gb, gr, hu, is, it, no, pt, se, sk,
  bg, cy, ee, hr, ie, lt, lv, mt, ro, si,
};
