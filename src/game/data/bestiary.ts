import { EnemyKind, ProfessionId, ZoneId } from '../types';

export interface BestiaryDef {
  kind: EnemyKind;
  name: string;
  epithet: string;
  threatRank: 'Low' | 'Moderate' | 'High' | 'Boss';
  color: string;
  habitats: ZoneId[];
  habitatLabel: string;
  dropsLabel: string;
  weaknessLabel: string;
  weaknessProfessions: ProfessionId[];
  weaknessWeapons: string[];
  tacticsTip: string;
  loreStages: [string, string, string];
}

export const BESTIARY_DEFS: BestiaryDef[] = [
  {
    kind: 'imp',
    name: 'Ash Imp',
    epithet: 'Cinderwing Scout',
    threatRank: 'Low',
    color: '#f43f5e',
    habitats: ['forest', 'mine'],
    habitatLabel: 'Old Forest · Whispering Mine',
    dropsLabel: 'Demon Essence · Gold Coins',
    weaknessLabel: 'Arcana · Water Splash · Alchemical Frost',
    weaknessProfessions: ['mage', 'fisher', 'alchemist'],
    weaknessWeapons: ['arcane_staff', 'oak_rod', 'alembic_kit'],
    tacticsTip: 'Flaps rapidly and telegraphs a short lunge. Ranged bolts or tidal splashes shatter its ember wings mid-flight.',
    loreStages: [
      'Born from soot blown over the eastern wall, Ash Imps slip through forest thickets weeks before larger armies muster.',
      'Field autopsies across prior winters proved their wing membranes solidify in cold river mist, leaving them vulnerable to Fisher lines and Arcane shards.',
      'Chronicles from veteran runs whisper that imps are not soldiers at all—they are Malakor’s drifting eyes, memorizing every gate guard’s shift.',
    ],
  },
  {
    kind: 'shadow_stalker',
    name: 'Shadow Stalker',
    epithet: 'Nightveil Assassin',
    threatRank: 'Moderate',
    color: '#a855f7',
    habitats: ['forest', 'tower'],
    habitatLabel: 'Old Forest · Wizard Peaks (Twilight)',
    dropsLabel: 'Demon Essence · Mana Shard · Gold',
    weaknessLabel: 'Sonic Resonance · Ambush Crit · Radiant Nobility',
    weaknessProfessions: ['bard', 'rogue', 'noble'],
    weaknessWeapons: ['lute_quill', 'shadow_dagger', 'signet_ring'],
    tacticsTip: 'High movement speed with swift dashes. Use [Shift] to dodge its crimson windup, then break its stealth veil with sound or a counter-blade.',
    loreStages: [
      'Tall, hooded phantoms that haunt mountain trails when darkness settles over Walls of Hope.',
      'Repeated encounters reveal their shadow-forms unravel when struck by harmonic notes or ambushed from stealth.',
      'Across multiple lives, scholars traced their cloaks to fallen frontier scouts—each Stalker clings to one distorted memory of the village.',
    ],
  },
  {
    kind: 'corrupted_ent',
    name: 'Awakened Ent',
    epithet: 'Blighted Heartwood',
    threatRank: 'Moderate',
    color: '#15803d',
    habitats: ['forest'],
    habitatLabel: 'Old Forest (Stirs near Ancient Trees)',
    dropsLabel: 'Spirit Wood · Demon Essence · Gold',
    weaknessLabel: 'Heavy Axes · Hearth Flame · Heroic Steel',
    weaknessProfessions: ['lumberjack', 'hero', 'cook'],
    weaknessWeapons: ['felling_axe', 'iron_skillet', 'rusty_sword', 'demon_slayer', 'ultima_esperanza'],
    tacticsTip: 'Sluggish stride but thick bark armor. Lumberjack axes and blazing skillets cleave its glowing corruption core cleanly.',
    loreStages: [
      'Centuries-old guardians whose sap turned bitter as demon roots crept beneath the eastern soil.',
      'Woodcutters noticed every ring of blackened heartwood splits wide against seasoned iron axes and open flame.',
      'Legacy records show that sparing or purifying the Old Forest alters its ancient pact—remembered even when another voice takes the mantle.',
    ],
  },
  {
    kind: 'abyss_golem',
    name: 'Abyss Golem',
    epithet: 'Runebound Obsidian',
    threatRank: 'High',
    color: '#6366f1',
    habitats: ['mine'],
    habitatLabel: 'Whispering Mine (Lower Shafts)',
    dropsLabel: 'Abyssal Ore · Demon Essence · Heavy Gold',
    weaknessLabel: 'Mining Picks · Forge Hammers · Internal Qi',
    weaknessProfessions: ['miner', 'blacksmith', 'cultivator'],
    weaknessWeapons: ['iron_pickaxe', 'smith_hammer', 'jade_focus'],
    tacticsTip: 'Heavy seismic slams punch hard up close. Watch the expanding ring and dodge sideways; crack its purple chest runes with heavy impacts.',
    loreStages: [
      'Slabs of amethyst-veined basalt animated by tremors echoing up from the sealed bottom shaft.',
      'Miners and smiths discovered structural fault lines along its shoulder sigils—identical to raw Abyssal Ore veins.',
      'Deep-run archives confirm the golems were ancient dwarf-human wardens built to keep the Abyss shut—now hijacked by Malakor’s resonance.',
    ],
  },
  {
    kind: 'demon_vanguard',
    name: 'Demon Vanguard',
    epithet: 'Crimson Phalanx',
    threatRank: 'High',
    color: '#dc2626',
    habitats: ['forest', 'plaza'],
    habitatLabel: 'Frontier Gate · Plaza Siege (Phase 3+)',
    dropsLabel: 'War Spoils · Demon Essence',
    weaknessLabel: 'Polearm Reach · Demon-Slayer Steel · Valor',
    weaknessProfessions: ['soldier', 'hero', 'blacksmith'],
    weaknessWeapons: ['iron_spear', 'demon_slayer', 'ultima_esperanza', 'steel_blade'],
    tacticsTip: 'Relentless shock-trooper in horned plate. Soldier spears out-range its cleave; keep combo momentum high to stagger its guard.',
    loreStages: [
      'Armored captains of the eclipse tide who lead assaults once winter nears.',
      'Soldiers drilling in the Plaza mapped the gap beneath their left pauldron—a flaw exploited by long spears and masterwork blades.',
      'Multi-life testimonies warn that Vanguard armor is quenched in battlefield regret; a united garrison weakens them before battle even begins.',
    ],
  },
  {
    kind: 'demon_king',
    name: 'Malakor, the Demon King',
    epithet: 'Sovereign of the Eclipse',
    threatRank: 'Boss',
    color: '#be123c',
    habitats: ['forest'],
    habitatLabel: 'Old Forest · Frontier Demon Gate',
    dropsLabel: 'Crown of Ash · 300g · Victory Legacy',
    weaknessLabel: 'Última Esperanza · Awakened Qi · United 16 Voices',
    weaknessProfessions: ['hero', 'cultivator', 'mage'],
    weaknessWeapons: ['ultima_esperanza', 'demon_slayer'],
    tacticsTip: 'Massive HP pool and devastating gate slams. Chain dodges with [Shift], stack 12x Combo Flow, and bring Masterwork steel or Stage 10 Qi.',
    loreStages: [
      'The horned sovereign awaiting beyond the Frontier Gate until the 365th dawn—or summoned early by fearless challengers.',
      'Only weapons tempered by a dedicated Blacksmith or Qi refined atop the Wizard Peaks pierce his sovereign wards cleanly.',
      'Truth of the 16 Voices: Malakor does not fear a single chosen hero—he fears a village where smith, farmer, bard, miner, and fool act as one.',
    ],
  },
];

export function getBestiaryDef(kind: EnemyKind): BestiaryDef {
  return BESTIARY_DEFS.find((b) => b.kind === kind) || BESTIARY_DEFS[0];
}

export function isWeaknessHit(
  kind: EnemyKind,
  professionId: ProfessionId,
  equippedWeaponId: string
): boolean {
  const def = getBestiaryDef(kind);
  return (
    def.weaknessProfessions.includes(professionId) ||
    def.weaknessWeapons.includes(equippedWeaponId)
  );
}
