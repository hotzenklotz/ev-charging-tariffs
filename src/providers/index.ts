import type { Country } from "../country.ts";
import type { Provider } from "../util.ts";
import { providers as at } from "./at/index.ts";
import { providers as be } from "./be/index.ts";
import { providers as ch } from "./ch/index.ts";
import { providers as cz } from "./cz/index.ts";
import { providers as de } from "./de/index.ts";
import { providers as dk } from "./dk/index.ts";
import { providers as fr } from "./fr/index.ts";
import { providers as lu } from "./lu/index.ts";
import { providers as nl } from "./nl/index.ts";
import { providers as pl } from "./pl/index.ts";

export const providers: Record<Country, Provider[]> = { de, at, be, ch, cz, dk, fr, lu, nl, pl };
