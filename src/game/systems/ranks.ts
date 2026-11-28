export interface SkillRankInfo {
  title: string;
  color: string;
  powerBonus: number;
  nextRankTitle: string | null;
  nextRankLevel: number | null;
}

export function getNextXpForLevel(level: number): number {
  return Math.floor(45 * Math.pow(1.48, Math.max(0, level - 1)));
}

export function getQuestXpForLevel(level: number): number {
  const lv = Math.max(1, level);
  return Math.floor(50 + (lv - 1) * 35 + Math.pow(lv - 1, 1.6) * 12);
}

export function getSkillRankInfo(level: number): SkillRankInfo {
  if (level >= 14) {
    return {
      title: 'Grandmaster',
      color: '#fde047',
      powerBonus: 12,
      nextRankTitle: null,
      nextRankLevel: null,
    };
  }
  if (level >= 10) {
    return {
      title: 'Master',
      color: '#f59e0b',
      powerBonus: 8,
      nextRankTitle: 'Grandmaster',
      nextRankLevel: 14,
    };
  }
  if (level >= 7) {
    return {
      title: 'Expert',
      color: '#c084fc',
      powerBonus: 5,
      nextRankTitle: 'Master',
      nextRankLevel: 10,
    };
  }
  if (level >= 5) {
    return {
      title: 'Adept',
      color: '#38bdf8',
      powerBonus: 3,
      nextRankTitle: 'Expert',
      nextRankLevel: 7,
    };
  }
  if (level >= 3) {
    return {
      title: 'Apprentice',
      color: '#4ade80',
      powerBonus: 1,
      nextRankTitle: 'Adept',
      nextRankLevel: 5,
    };
  }
  return {
    title: 'Novice',
    color: '#cbd5e1',
    powerBonus: 0,
    nextRankTitle: 'Apprentice',
    nextRankLevel: 3,
  };
}
