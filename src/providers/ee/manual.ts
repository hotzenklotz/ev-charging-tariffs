import elektrumJson from "./manual/elektrum.json" with { type: "json" };
import { manualProvider } from "../../manual.ts";

export const elektrum = manualProvider(
  "elektrum", "Elektrum Drive", "https://www.elektrum.ee/ee/eraklient/elektriauto-laadimine", elektrumJson,
);
