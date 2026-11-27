export interface SkillRankInfo {
  title: string;
  color: string;
  powerBonus: number;
  nextRankTitle: string | null;
  nextRankLevel: number | null;
}

export function getSkillRankInfo(level: number): SkillRankInfo {
  if (level >= 14) {
    return {
      title: 'Grandmaster',
      color: '#fde047',
      powerBonus: 10,
      nextRankTitle: null,
      nextRankLevel: null,
    };
  }
  if (level >= 10) {
    return {
      title: 'Master',
      color: '#f59e0b',
      powerBonus: 7,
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
