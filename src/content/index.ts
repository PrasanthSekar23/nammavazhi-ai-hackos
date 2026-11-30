import { journeyPackSchema, type JourneyPack } from "@/core/content/journey-pack";
import { pudhumaiPenn } from "./pudhumai-penn";

/**
 * The journey topic in use. Reusable code imports `ACTIVE_PACK` from here and never names a
 * scheme, so a different topic can be swapped in without changing any component. The pack
 * is validated when the module loads: an invalid pack fails fast instead of reaching users.
 */
export const ACTIVE_PACK: JourneyPack = journeyPackSchema.parse(pudhumaiPenn);
