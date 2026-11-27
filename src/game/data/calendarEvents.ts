import { InvasionPhase, TownEventDef } from '../types';

export function getSeasonForDay(day: number): { name: string; color: string } {
  if (day <= 90) return { name: 'Spring Awakening', color: '#4ade80' };
  if (day <= 180) return { name: 'Summer Winds', color: '#fbbf24' };
  if (day <= 270) return { name: 'Autumn Storm', color: '#fb923c' };
  return { name: 'Winter Eclipse', color: '#f43f5e' };
}

const FESTIVALS: Record<number, { title: string; desc: string; effect: string }> = {
  15: {
    title: 'First Bloom Fair',
    desc: 'Lanterns line Plaza Mayor as Maria and Lyra serve spring honeycakes.',
    effect: 'Claim Festival Feast (+HP, +Stamina, +Morale, +5 ATK/DEF buff)',
  },
  45: {
    title: 'Artisan’s Hearth Day',
    desc: 'Master Bob and Elara host open-air demonstrations of craft and steel.',
    effect: 'Claim Artisan Blessing (+Buff & Crafting Tribute)',
  },
  91: {
    title: 'Midsummer Lantern Vigil',
    desc: 'Warm golden lanterns honor the dawn of Phase 2.',
    effect: 'Claim Vigil Boon (+Morale, +Buff, +Gold)',
  },
  135: {
    title: 'Founders’ Ballad Festival',
    desc: 'Townsfolk gather at the plaza fountain to sing songs of resilience.',
    effect: 'Claim Bardic Inspiration (+Buff, +Morale, +XP Focus)',
  },
  181: {
    title: 'Autumn Harvest Conclave',
    desc: 'Every granary opens to share preserved wheat and stew before the storm.',
    effect: 'Claim Harvest Ration (+Full Stamina, +War Feast Buff)',
  },
  225: {
    title: 'Moonleaf Solstice',
    desc: 'Alchemists hang silver herbs from every doorframe to ward off blight.',
    effect: 'Claim Solstice Draught (+Free Moonleaf Tonic & +Defense Buff)',
  },
  271: {
    title: 'Lanterns Against the Dark',
    desc: 'Despite the Crimson Eclipse, Walls of Hope refuses to extinguish its hearth fires.',
    effect: 'Claim Eclipse Defiance (+10 ATK / +6 DEF Buff & +Army Supplies)',
  },
  330: {
    title: 'Eve of the Unbroken Wall',
    desc: 'Final civic gathering before the Day 365 reckoning.',
    effect: 'Claim Vanguard Blessing (+12 ATK / +8 DEF Buff & +Morale)',
  },
};

const INCURSION_DAYS = new Set<number>([
  12, 26, 48, 72, 98, 124, 152, 174, 195, 218, 244, 266, 286, 308, 336, 355,
]);

const ARCANE_DAYS = new Set<number>([
  20, 40, 65, 85, 110, 140, 165, 205, 235, 255, 295, 320, 350,
]);

export function getTownEventForDay(day: number, phase: InvasionPhase): TownEventDef {
  if (FESTIVALS[day]) {
    const f = FESTIVALS[day];
    return {
      id: `fest_${day}`,
      day,
      type: 'festival',
      title: f.title,
      subtitle: 'Town Festival',
      description: f.desc,
      effectSummary: f.effect,
      actionLabel: 'Join Celebration & Claim Boon',
      accentColor: '#fbbf24',
    };
  }

  if (INCURSION_DAYS.has(day)) {
    const tierDesc =
      phase >= 4
        ? 'Demon Vanguards and Abyss Golems breach the eastern square!'
        : phase >= 2
          ? 'Shadow Stalkers and Imps slip past the outer wall!'
          : 'A pack of scouting Imps rushes the valley perimeter!';
    return {
      id: `inc_${day}`,
      day,
      type: 'demon_incursion',
      title: 'Sudden Demon Incursion',
      subtitle: 'Active Raid Alert',
      description: tierDesc,
      effectSummary: 'Repel raiders for rare ore/essence, +Army & +Morale',
      actionLabel: 'Sound Garrison Volley (-25g)',
      accentColor: '#f43f5e',
    };
  }

  if (ARCANE_DAYS.has(day)) {
    return {
      id: `arc_${day}`,
      day,
      type: 'arcane_night',
      title: 'Leyline Convergence',
      subtitle: 'Arcane Surge',
      description: 'Violet auroras shimmer over Wizard Tower; crystals hum with double resonance.',
      effectSummary: 'Channel Leylines (+Focus, +Mana Shard) & bonus Shard drops',
      actionLabel: 'Channel Ley Convergence',
      accentColor: '#60a5fa',
    };
  }

  if (day % 7 === 0) {
    return {
      id: `mkt_${day}`,
      day,
      type: 'market_day',
      title: 'Grand Market Day',
      subtitle: 'Weekly Trade Fair',
      description: 'Caravans fill Morning Market! Merchants pay +35% for crafted & gathered goods.',
      effectSummary: '+35% Sell Prices · -15% Buy Prices · Merchant Parcel Available',
      actionLabel: 'Trade Caravan Parcel (-20g)',
      accentColor: '#34d399',
    };
  }

  return {
    id: `calm_${day}`,
    day,
    type: 'none',
    title: 'Quiet Frontier Day',
    subtitle: 'Standard Schedule',
    description: 'Townsfolk follow regular routines. Check the Task Board in Plaza Mayor for contracts.',
    effectSummary: 'Normal market & patrol activity',
    accentColor: '#94a3b8',
  };
}

export function getUpcomingTownEvents(fromDay: number, phase: InvasionPhase, lookaheadDays = 14): TownEventDef[] {
  const list: TownEventDef[] = [];
  const cap = Math.min(365, fromDay + lookaheadDays);
  for (let d = fromDay + 1; d <= cap; d++) {
    const simulatedPhase: InvasionPhase =
      d >= 271 ? 4 : d >= 181 ? 3 : d >= 91 ? 2 : phase;
    const ev = getTownEventForDay(d, simulatedPhase);
    if (ev.type !== 'none') {
      list.push(ev);
    }
  }
  return list;
}
