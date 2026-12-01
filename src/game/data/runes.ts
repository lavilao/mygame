import type {
  RuneAspect,
  RuneDef,
  RuneFamily,
  RuneId,
  RuneResonance,
  SpellEffect,
} from '../types';

export const RUNE_ORDER: RuneId[] = [
  'fire',
  'water',
  'earth',
  'air',
  'life',
  'death',
  'time',
  'spirit',
];

export const BASE_RUNES: RuneId[] = ['fire', 'water', 'earth', 'air', 'life', 'death', 'time'];

export const RUNES: Record<RuneId, RuneDef> = {
  fire: {
    id: 'fire',
    name: 'Fire',
    aspects: ['heat', 'force'],
    color: '#f97316',
    description: 'Heat that consumes and force that drives change.',
  },
  water: {
    id: 'water',
    name: 'Water',
    aspects: ['flow', 'cold'],
    color: '#38bdf8',
    description: 'Flow that adapts and cold that preserves.',
  },
  earth: {
    id: 'earth',
    name: 'Earth',
    aspects: ['mass', 'stability'],
    color: '#a16207',
    description: 'Mass that endures and stability that holds.',
  },
  air: {
    id: 'air',
    name: 'Air',
    aspects: ['motion', 'storm'],
    color: '#cbd5e1',
    description: 'Motion that escapes and storm that arrives.',
  },
  life: {
    id: 'life',
    name: 'Life',
    aspects: ['growth', 'mending'],
    color: '#22c55e',
    description: 'Growth that reaches and mending that returns.',
  },
  death: {
    id: 'death',
    name: 'Death',
    aspects: ['decay', 'soul'],
    color: '#a855f7',
    description: 'Decay that ends and soul that remains.',
  },
  time: {
    id: 'time',
    name: 'Time',
    aspects: ['order', 'echo'],
    color: '#eab308',
    description: 'Order that sequences and echo that repeats.',
  },
  spirit: {
    id: 'spirit',
    name: 'Spirit',
    aspects: ['memory', 'will'],
    color: '#f0abfc',
    description: 'Memory that persists and will that chooses.',
  },
};

const DISCORDANT_ASPECTS: Array<[RuneAspect, RuneAspect]> = [
  ['heat', 'cold'],
  ['force', 'flow'],
  ['growth', 'decay'],
  ['mending', 'soul'],
  ['mass', 'motion'],
  ['stability', 'storm'],
];

const ELEMENTAL_RUNES: RuneId[] = ['fire', 'water', 'earth', 'air'];
const EXISTENTIAL_RUNES: RuneId[] = ['life', 'death', 'time', 'spirit'];

export function getRunePairKey(a: RuneId, b: RuneId): string {
  const ia = RUNE_ORDER.indexOf(a);
  const ib = RUNE_ORDER.indexOf(b);
  return ia <= ib ? `${a}+${b}` : `${b}+${a}`;
}

export function getRuneFamily(a: RuneId, b: RuneId): RuneFamily {
  if (a === b) return 'attunement';
  const aspects = [...RUNES[a].aspects, ...RUNES[b].aspects];
  for (const [x, y] of DISCORDANT_ASPECTS) {
    if (aspects.includes(x) && aspects.includes(y)) return 'discordant';
  }
  const aElemental = ELEMENTAL_RUNES.includes(a);
  const bElemental = ELEMENTAL_RUNES.includes(b);
  const aExistential = EXISTENTIAL_RUNES.includes(a);
  const bExistential = EXISTENTIAL_RUNES.includes(b);
  if (aElemental && bElemental) return 'elemental';
  if (aExistential && bExistential) return 'existential';
  return 'catalyst';
}

export function getFamilyStability(family: RuneFamily): number {
  switch (family) {
    case 'attunement':
      return 0.9;
    case 'harmonic':
      return 0.78;
    case 'elemental':
      return 0.7;
    case 'existential':
      return 0.66;
    case 'catalyst':
      return 0.56;
    case 'discordant':
      return 0.4;
    default:
      return 0.6;
  }
}

const ASPECT_LABEL: Record<RuneAspect, string> = {
  heat: 'Ember',
  force: 'Force',
  flow: 'Current',
  cold: 'Frost',
  mass: 'Stone',
  stability: 'Ward',
  motion: 'Gale',
  storm: 'Storm',
  growth: 'Bloom',
  mending: 'Mend',
  decay: 'Blight',
  soul: 'Soul',
  order: 'Hour',
  echo: 'Echo',
  memory: 'Memory',
  will: 'Will',
};

const ASPECT_EFFECT: Record<RuneAspect, { kind: SpellEffect['kind']; power: number; status?: SpellEffect['status'] }> = {
  heat: { kind: 'burn', power: 16, status: 'burn' },
  force: { kind: 'burst', power: 18 },
  flow: { kind: 'slow', power: 0.5, status: 'slow' },
  cold: { kind: 'slow', power: 0.42, status: 'slow' },
  mass: { kind: 'burst', power: 20 },
  stability: { kind: 'shield', power: 20 },
  motion: { kind: 'blink', power: 3 },
  storm: { kind: 'chain', power: 18 },
  growth: { kind: 'heal', power: 18 },
  mending: { kind: 'heal', power: 20 },
  decay: { kind: 'drain', power: 18 },
  soul: { kind: 'drain', power: 20 },
  order: { kind: 'slow', power: 0.35, status: 'slow' },
  echo: { kind: 'reveal', power: 6 },
  memory: { kind: 'reveal', power: 7 },
  will: { kind: 'shield', power: 24 },
};

function fallbackResonance(a: RuneId, b: RuneId): RuneResonance {
  const family = getRuneFamily(a, b);
  const aspectA = RUNES[a].aspects[0];
  const aspectB = RUNES[b].aspects[0];
  const effectA = ASPECT_EFFECT[aspectA];
  const effectB = ASPECT_EFFECT[aspectB];
  const chosen = effectA.power >= effectB.power ? effectA : effectB;
  const name =
    a === b
      ? `${ASPECT_LABEL[aspectA]} Attunement`
      : `${ASPECT_LABEL[aspectA]} ${ASPECT_LABEL[aspectB]}`;
  return {
    id: `spell_${getRunePairKey(a, b).replace('+', '_')}`,
    name,
    runes: [a, b],
    effect: {
      kind: chosen.kind,
      power: Math.round((effectA.power + effectB.power) / 2) + 4,
      radius: 2.3,
      duration: 4,
      status: chosen.status,
    },
    focusCost: 12,
    cooldownSec: 7,
    stability: getFamilyStability(family),
    description: `An improvised ${family} weave of ${RUNES[a].name} and ${RUNES[b].name}. The grammar is stable enough to study, but not yet named.`,
  };
}

function resonance(
  id: string,
  name: string,
  a: RuneId,
  b: RuneId,
  effect: SpellEffect,
  stability: number,
  description: string,
  extra: Partial<RuneResonance> = {}
): RuneResonance {
  return {
    id,
    name,
    runes: [a, b],
    effect,
    focusCost: extra.focusCost ?? 12,
    cooldownSec: extra.cooldownSec ?? 7,
    stability,
    description,
    drawback: extra.drawback,
    breakthroughRune: extra.breakthroughRune,
  };
}

/**
 * The 28 authored base experiments. The player does not see this table; the
 * journal only exposes what their Mage has actually tested.
 */
export const RUNE_RESONANCES: RuneResonance[] = [
  resonance('spell_cinder_crown', 'Cinder Crown', 'fire', 'fire', { kind: 'burst', power: 20, radius: 2.2, status: 'burn', duration: 4 }, 0.9, 'A ring of self-feeding flame that clings to everything nearby.', { focusCost: 10, cooldownSec: 6 }),
  resonance('spell_boiling_mist', 'Boiling Mist', 'fire', 'water', { kind: 'burst', power: 24, radius: 2.6, status: 'burn', duration: 3 }, 0.42, 'Steam born from opposed natures: it scalds, blinds, and refuses to settle.'),
  resonance('spell_magma_vein', 'Magma Vein', 'fire', 'earth', { kind: 'burst', power: 26, radius: 2.4, status: 'burn', duration: 4 }, 0.7, 'Stone remembers heat. The ground cracks and gives it back.'),
  resonance('spell_thunderbolt_arc', 'Thunderbolt Arc', 'fire', 'air', { kind: 'chain', power: 22, radius: 6, status: 'vulnerable', duration: 3 }, 0.62, 'Heat and storm braid into a lightning that seeks the next target.', { focusCost: 14, cooldownSec: 8 }),
  resonance('spell_emberheart', 'Emberheart', 'fire', 'life', { kind: 'heal', power: 22, radius: 1, duration: 4 }, 0.58, 'A warm pulse that mends flesh while it burns away fatigue.'),
  resonance('spell_ashen_pyre', 'Ashen Pyre', 'fire', 'death', { kind: 'burn', power: 24, radius: 2.2, duration: 5 }, 0.48, 'A pyre for what is already ending. The flame feeds on decay.'),
  resonance('spell_fuse_spark', 'Fuse Spark', 'fire', 'time', { kind: 'bolt', power: 28, radius: 1.5, status: 'burn', duration: 3 }, 0.52, 'A spark that arrives before the decision to cast it is finished.', { focusCost: 14, cooldownSec: 8 }),
  resonance('spell_tidal_mirror', 'Tidal Mirror', 'water', 'water', { kind: 'shield', power: 26, radius: 1, duration: 8 }, 0.9, 'A skin of moving water that turns aside force and returns it as ripple.', { focusCost: 10, cooldownSec: 8 }),
  resonance('spell_mire_grasp', 'Mire Grasp', 'water', 'earth', { kind: 'slow', power: 0.45, radius: 2.6, duration: 5, status: 'slow' }, 0.7, 'The ground softens into a hungry mire that holds ankles and ambition.'),
  resonance('spell_mistral_veil', 'Mistral Veil', 'water', 'air', { kind: 'shield', power: 22, radius: 1, duration: 7 }, 0.62, 'Cold mist wraps the caster in a cloak that arrows and eyes both misread.'),
  resonance('spell_spring_tide', 'Spring Tide', 'water', 'life', { kind: 'heal', power: 26, radius: 1, duration: 3 }, 0.6, 'Clean water and green life answer the same call.'),
  resonance('spell_brine_of_lethe', 'Brine of Lethe', 'water', 'death', { kind: 'drain', power: 22, radius: 5, status: 'slow', duration: 3 }, 0.45, 'Salt water that remembers the dead and takes a little of the living.'),
  resonance('spell_echo_current', 'Echo Current', 'water', 'time', { kind: 'reveal', power: 7, radius: 7, duration: 8 }, 0.55, 'A current that carries back the shape of things hidden upstream in time.', { focusCost: 10, cooldownSec: 10 }),
  resonance('spell_stonehide_mantle', 'Stonehide Mantle', 'earth', 'earth', { kind: 'shield', power: 32, radius: 1, duration: 9 }, 0.92, 'The caster borrows the patience and weight of bedrock.', { focusCost: 10, cooldownSec: 9 }),
  resonance('spell_dust_devil', 'Dust Devil', 'earth', 'air', { kind: 'burst', power: 22, radius: 2.6 }, 0.42, 'Mass and motion disagree violently. The disagreement has a radius.'),
  resonance('spell_bastion_heal', 'Bastion Heal', 'earth', 'life', { kind: 'heal', power: 24, radius: 1, duration: 3 }, 0.68, 'A foundation of living stone that holds a wounded body together.'),
  resonance('spell_tomb_bloom', 'Tomb Bloom', 'earth', 'death', { kind: 'drain', power: 20, radius: 5 }, 0.46, 'Something flowers in the dark under the grave, and it is hungry.'),
  resonance('spell_fossil_ward', 'Fossil Ward', 'earth', 'time', { kind: 'shield', power: 28, radius: 1, duration: 10 }, 0.62, 'A ward that has already outlasted the thing it was built to stop.'),
  resonance('spell_gale_step', 'Gale Step', 'air', 'air', { kind: 'blink', power: 4, radius: 1 }, 0.9, 'A step that the wind takes for you.', { focusCost: 8, cooldownSec: 5 }),
  resonance('spell_breath_of_dawn', 'Breath of Dawn', 'air', 'life', { kind: 'heal', power: 24, radius: 1, duration: 3 }, 0.6, 'The first clean breath after a long night.'),
  resonance('spell_soul_draft', 'Soul Draft', 'air', 'death', { kind: 'drain', power: 20, radius: 5 }, 0.44, 'A cold draft that pulls at whatever is loosely tethered to a body.'),
  resonance('spell_quickening', 'Quickening', 'air', 'time', { kind: 'blink', power: 3, radius: 1 }, 0.58, 'A borrowed instant, spent all at once.', { focusCost: 9, cooldownSec: 5 }),
  resonance('spell_verdant_bloom', 'Verdant Bloom', 'life', 'life', { kind: 'heal', power: 30, radius: 1, duration: 3 }, 0.92, 'A quiet explosion of green that closes wounds and steadies breath.', { focusCost: 10, cooldownSec: 7 }),
  resonance('spell_soul_harvest', 'Soul Harvest', 'life', 'death', { kind: 'drain', power: 28, radius: 5, status: 'vulnerable', duration: 3 }, 0.4, 'Life and death meet at the same table. Only one leaves full.', { focusCost: 14, cooldownSec: 9, breakthroughRune: 'spirit' }),
  resonance('spell_seed_of_hours', 'Seed of Hours', 'life', 'time', { kind: 'heal', power: 22, radius: 1, duration: 5 }, 0.56, 'A seed planted in an hour that has not happened yet.'),
  resonance('spell_grave_whisper', 'Grave Whisper', 'death', 'death', { kind: 'drain', power: 24, radius: 5 }, 0.9, 'The quiet after the last word, gathered and pointed.', { focusCost: 10, cooldownSec: 7 }),
  resonance('spell_chrono_seal', 'Chrono Seal', 'death', 'time', { kind: 'slow', power: 0.32, radius: 2.4, duration: 6, status: 'slow' }, 0.42, 'A moment is told to stay. It does not like being told.'),
  resonance('spell_still_hour', 'Still Hour', 'time', 'time', { kind: 'slow', power: 0.3, radius: 2.8, duration: 6, status: 'slow' }, 0.9, 'The hour holds its breath, and everything inside it slows.', { focusCost: 10, cooldownSec: 9 }),
];

const RESONANCE_BY_PAIR: Record<string, RuneResonance> = Object.fromEntries(
  RUNE_RESONANCES.map((r) => [getRunePairKey(r.runes[0], r.runes[1]), r])
);

const RESONANCE_BY_ID: Record<string, RuneResonance> = Object.fromEntries(
  RUNE_RESONANCES.map((r) => [r.id, r])
);

const RESONANCE_BY_NAME: Record<string, RuneResonance> = Object.fromEntries(
  RUNE_RESONANCES.map((r) => [r.name, r])
);

export function getRuneResonance(a: RuneId, b: RuneId): RuneResonance {
  const authored = RESONANCE_BY_PAIR[getRunePairKey(a, b)];
  if (authored) return authored;
  return fallbackResonance(a, b);
}

export function getRuneResonanceById(id: string): RuneResonance | undefined {
  const authored = RESONANCE_BY_ID[id];
  if (authored) return authored;
  // Fallback spell IDs encode their order-independent rune pair (e.g. spell_air_spirit).
  const match = /^spell_([a-z]+)_([a-z]+)$/.exec(id);
  if (!match) return undefined;
  const a = match[1] as RuneId;
  const b = match[2] as RuneId;
  if (!RUNE_ORDER.includes(a) || !RUNE_ORDER.includes(b)) return undefined;
  const fallback = getRuneResonance(a, b);
  return fallback.id === id ? fallback : undefined;
}

export function getRuneResonanceByName(name: string): RuneResonance | undefined {
  return RESONANCE_BY_NAME[name];
}

export function getRuneDef(id: RuneId): RuneDef {
  return RUNES[id];
}

export function getRuneAspectLabel(aspect: RuneAspect): string {
  return ASPECT_LABEL[aspect];
}

export function getPairFamilyLabel(family: RuneFamily): string {
  switch (family) {
    case 'attunement':
      return 'Attunement';
    case 'elemental':
      return 'Elemental Weave';
    case 'existential':
      return 'Existential Weave';
    case 'catalyst':
      return 'Catalyst';
    case 'discordant':
      return 'Discordant';
    case 'harmonic':
      return 'Harmonic';
    default:
      return 'Weave';
  }
}
