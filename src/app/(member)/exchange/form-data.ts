// Options shared by the new and edit pages.
import { SECTORS } from "@/lib/org";
import { STATES } from "@/lib/gst";
import { DISTRICTS } from "@/lib/regform";
import { OPP_CATEGORIES } from "@/lib/exchange-opportunity";

export const formOptions = () => ({
  categories: Object.entries(OPP_CATEGORIES).map(([value, label]) => ({ value, label })),
  states: STATES.map(([, n]) => n),
  industries: SECTORS,
  districts: DISTRICTS,
});
