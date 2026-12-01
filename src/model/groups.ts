// Adopter-group sizes per market from the generated EAFO file (docs/segments.md), by mapping.

import groups from "../data/generated/groups.json";
import { ADOPTER_GROUPS, type Market } from "../domain/types";
import type { GroupSizes } from "./market";

export type GroupMappingId = "ladder" | "original";

export function groupSizesFor(m: Market, mapping: GroupMappingId = "ladder"): GroupSizes {
  const by = groups.markets[m].byMapping[mapping];
  const out = {} as GroupSizes;
  for (const g of ADOPTER_GROUPS) out[g] = by[g].value;
  return out;
}
