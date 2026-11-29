import { LegacyData } from '../types';
import { mergeSpellLists } from './legacy';

/**
 * Profession legacy appliers (issues #6, #7, #8, #9).
 *
 * Each profession keeps ONE clearly defined, bounded permanent benefit.
 * All helpers are pure so they can be unit-tested without the engine.
 *
 *  - Mage     (#6): spells discovered are inscribed in the Loom forever;
 *                   Heroes attune +2 max Focus per spell (cap +10).
 *  - Cook     (#7): feast mastery (0..100) from the run's cooking level;
 *                   cooks start with trained skill & hearth stew stocked.
 *  - Tailor   (#8): the Woven Mantle of Hope — passive DEF for every life
 *                   once tailoring reaches Lv.5.
 *  - Merchant (#9): family capital banked at run end (40% of gold, cap 500);
 *                   replaces (never stacks) to avoid inflation on reload.
 */

export const SPELL_FOCUS_PER_SPELL = 2;
export const SPELL_FOCUS_MAX = 10;
export const COOK_MASTERY_CAP = 100;
export const MANTLE_MIN_TAILORING_LEVEL = 5;
export const MANTLE_DEF_CAP = 6;
export const MERCHANT_CAPITAL_CAP = 500;
export const MERCHANT_CAPITAL_RATE = 0.4;

/** Hero bonus max Focus from inscribed spells (issue #6). */
export function getSpellLegacyFocusBonus(legacy: LegacyData): number {
  const count = (legacy.discoveredSpells || []).length;
  return Math.min(SPELL_FOCUS_MAX, count * SPELL_FOCUS_PER_SPELL);
}

/** Union of already-inscribed spells plus this run's discoveries (issue #6). */
export function buildSpellLegacyUpdate(
  legacy: LegacyData,
  runDiscoveredSpells: string[] | null | undefined
): string[] | undefined {
  if (!runDiscoveredSpells || runDiscoveredSpells.length === 0) return undefined;
  return mergeSpellLists(legacy.discoveredSpells, runDiscoveredSpells);
}

/** Feast mastery earned at the end of a Cook run (issue #7): 5 mastery per cooking level. */
export function buildCookLegacyUpdate(
  legacy: LegacyData,
  cookingLevel: number,
  isCook: boolean
): number | undefined {
  if (!isCook) return undefined;
  const earned = Math.max(0, Math.round(cookingLevel * 5));
  return Math.min(COOK_MASTERY_CAP, Math.max(legacy.cookFeastMastery || 0, earned));
}

/** Starting cooking-level bonus for a new Cook run (issue #7). */
export function getCookLegacyStartLevel(legacy: LegacyData): number {
  return Math.min(2, Math.floor((legacy.cookFeastMastery || 0) / 40));
}

/** How many hearth stews a new Cook run starts with (issue #7). */
export function getCookLegacyStarterStews(legacy: LegacyData): number {
  const mastery = legacy.cookFeastMastery || 0;
  return mastery >= 20 ? 1 + Math.floor(mastery / 50) : 0;
}

/**
 * The Tailor's permanent mantle (issue #8): null below Lv.5 tailoring,
 * otherwise +1 DEF per 3 levels past the threshold, capped.
 */
export function buildTailorMantle(
  tailoringLevel: number
): { defenseBonus: number; weaveLevel: number } | null {
  if (tailoringLevel < MANTLE_MIN_TAILORING_LEVEL) return null;
  return {
    defenseBonus: Math.min(
      MANTLE_DEF_CAP,
      1 + Math.floor((tailoringLevel - MANTLE_MIN_TAILORING_LEVEL) / 3)
    ),
    weaveLevel: tailoringLevel,
  };
}

/**
 * Family capital banked at the end of a Merchant run (issue #9).
 * Replaces any previous capital (bounded at 500) so reloading or repeating
 * the run cannot inflate the benefit without limit.
 */
export function buildMerchantCapitalUpdate(
  legacy: LegacyData,
  gold: number,
  isMerchant: boolean
): number | undefined {
  if (!isMerchant) return undefined;
  const banked = Math.min(
    MERCHANT_CAPITAL_CAP,
    Math.max(0, Math.round(Math.max(0, gold) * MERCHANT_CAPITAL_RATE))
  );
  return Math.min(MERCHANT_CAPITAL_CAP, Math.max(banked, 0));
}
