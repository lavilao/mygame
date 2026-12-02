import { soundEngine } from '../../audio/soundEngine';
import { getBestiaryDef } from '../../data/bestiary';
import { getTownEventForDay } from '../../data/calendarEvents';
import { WORLD_MAPS } from '../../data/maps';
import { getNPCDef } from '../../data/npcs';
import { getProfessionById } from '../../data/professions';
import { logBestiaryEvent } from '../../systems/legacy';
import {
  EnemyKind,
  InvasionPhase,
  TownEventDef,
  WeatherType,
  ZoneId,
} from '../../types';
import { TILE_SIZE } from '../worldRenderer';
import { enterMineFloor } from './DungeonSystem';
import { isMineDungeonZone } from '../../data/dungeons';
import { EngineContext } from './EngineContext';

export function isPositionWalkable(zone: ZoneId, tx: number, ty: number): boolean {
  const map = WORLD_MAPS[zone];
  const margin = 0.28;
  const corners = [
    [tx - margin, ty - margin],
    [tx + margin, ty - margin],
    [tx - margin, ty + margin],
    [tx + margin, ty + margin],
  ];
  for (const [cx, cy] of corners) {
    const col = Math.round(cx);
    const row = Math.round(cy);
    if (row < 0 || row >= map.height || col < 0 || col >= map.width) return false;
    const t = map.tiles[row][col];
    if (
      t === 'wall_stone' ||
      t === 'wall_wood' ||
      t === 'roof' ||
      t === 'water' ||
      t === 'deep_water' ||
      t === 'mountain'
    ) {
      return false;
    }
  }
  return true;
}

export function computeWeatherForTime(day: number, hour: number, phase: InvasionPhase): WeatherType {
  const dailySeed = (day * 7 + Math.floor(day / 3)) % 10;

  if (
    (phase >= 3 && (hour >= 19 || hour < 5)) ||
    (phase >= 2 && hour >= 21 && (day + hour) % 4 === 0) ||
    (day >= 181 && phase >= 3 && dailySeed >= 8)
  ) {
    return 'ash_fall';
  }
  if (
    (hour >= 5 && hour <= 8 && ((day + Math.floor(hour / 4)) % 2 === 0 || phase >= 2)) ||
    (dailySeed <= 1 && hour < 13)
  ) {
    return 'mist';
  }
  if (
    (hour >= 13 && hour <= 20 && (day + Math.floor((hour - 13) / 4)) % 3 === 1) ||
    dailySeed === 2 ||
    dailySeed === 3
  ) {
    return 'rain';
  }
  if (phase >= 3 && (day + Math.floor(hour / 6)) % 3 === 2) {
    return 'ash_fall';
  }
  return 'clear';
}

export function getWeatherLabel(weather: WeatherType): string {
  switch (weather) {
    case 'mist':
      return 'Mist';
    case 'rain':
      return 'Rain';
    case 'ash_fall':
      return 'Ash-Fall';
    default:
      return 'Clear';
  }
}

export function getTargetWeatherIntensity(ctx: EngineContext): number {
  if (!ctx.player || !ctx.world) return 0;
  if (WORLD_MAPS[ctx.player.zone].isIndoor) return 0;
  const dayWave = Math.sin(ctx.world.day * 0.9) * 0.08;
  switch (ctx.world.weather) {
    case 'mist':
      return Math.max(
        0.45,
        Math.min(0.96, 0.62 + Math.max(0, 1 - Math.abs(ctx.visualHour - 6.5) / 3.5) * 0.28 + dayWave)
      );
    case 'rain':
      return Math.max(
        0.5,
        Math.min(0.96, 0.72 + Math.sin(ctx.world.day * 1.9 + ctx.world.hour * 0.5) * 0.16)
      );
    case 'ash_fall':
      return Math.min(1, (ctx.world.phase === 4 ? 0.92 : 0.72) + Math.max(0, dayWave));
    default:
      return 0;
  }
}

export function getWeatherStaminaRecoveryMultiplier(ctx: EngineContext): number {
  if (!ctx.player || !ctx.world) return 1;
  const day = Math.max(1, ctx.world.day);
  const seasonMod =
    day <= 90 ? 0.04 :
    day <= 180 ? 0.0 :
    day <= 270 ? -0.03 : -0.06;
  const dailyBarometer = Math.sin(day * 0.85) * 0.02;

  const zone = ctx.player.zone;
  const isIndoor = WORLD_MAPS[zone].isIndoor;
  if (isIndoor) {
    const shelterMod = zone === 'mine' || zone === 'deep_mine' ? -0.04 : 0.05;
    return Number(Math.max(0.8, Math.min(1.14, 1 + seasonMod * 0.5 + shelterMod)).toFixed(2));
  }

  const intensity = Math.max(0, Math.min(1, ctx.world.weatherIntensity));
  const prof = ctx.player.professionId;
  let weatherMod = 0;

  switch (ctx.world.weather) {
    case 'clear': {
      const isDaylight = ctx.world.hour >= 6 && ctx.world.hour <= 18;
      weatherMod = isDaylight ? 0.06 : 0.02;
      break;
    }
    case 'mist':
      weatherMod = (prof === 'mage' || prof === 'cultivator' ? -0.02 : -0.06) * intensity;
      break;
    case 'rain':
      weatherMod = (prof === 'fisher' || prof === 'alchemist' ? 0.02 : -0.10) * intensity;
      break;
    case 'ash_fall':
      weatherMod = (prof === 'hero' || prof === 'soldier' ? -0.09 : -0.15) * intensity;
      break;
  }

  return Number(Math.max(0.76, Math.min(1.14, 1 + seasonMod + dailyBarometer + weatherMod)).toFixed(2));
}

export function getWeatherSpeedMultiplier(ctx: EngineContext): number {
  if (!ctx.player || !ctx.world) return 1;
  if (WORLD_MAPS[ctx.player.zone].isIndoor) return 1;
  const t = Math.max(0, Math.min(1, ctx.world.weatherIntensity));
  if (t <= 0.02 || ctx.world.weather === 'clear') return 1;

  const prof = ctx.player.professionId;
  switch (ctx.world.weather) {
    case 'mist': {
      const penalty = prof === 'mage' || prof === 'cultivator' ? 0.04 : 0.1;
      return 1 - penalty * t;
    }
    case 'rain': {
      const penalty = prof === 'fisher' || prof === 'alchemist' ? 0.05 : 0.16;
      return 1 - penalty * t;
    }
    case 'ash_fall': {
      const penalty = prof === 'hero' || prof === 'soldier' ? 0.1 : 0.2;
      return 1 - penalty * t;
    }
    default:
      return 1;
  }
}

export function checkPortals(ctx: EngineContext) {
  const map = WORLD_MAPS[ctx.player.zone];
  for (const portal of map.portals) {
    if (Math.hypot(portal.x - ctx.player.x, portal.y - ctx.player.y) <= 0.65) {
      teleportToZone(ctx, portal.targetZone, portal.targetX, portal.targetY);
      return;
    }
  }
}

export function hasNearbyDanger(ctx: EngineContext, radius = 7.0): boolean {
  if (!ctx.player) return false;
  return ctx.enemies.some(
    (e) =>
      e.zone === ctx.player.zone &&
      e.hp > 0 &&
      Math.hypot(e.x - ctx.player.x, e.y - ctx.player.y) <= radius
  );
}

export function getMaxSkillUsesForLevel(ctx: EngineContext): number {
  return 1 + Math.floor(Math.max(1, ctx.player?.level || 1) / 2);
}

export function consumeActionEffort(
  ctx: EngineContext,
  staminaCost: number,
  fatigueGain: number,
  actionLabel = 'act'
): boolean {
  if (!ctx.player) return false;
  if (ctx.player.fatigue >= 95) {
    ctx.pushToast('Exhausted! Use [T] Rest or sleep in a Bed to recover.', 'warn');
    return false;
  }
  const effectiveCost = ctx.player.fatigue >= 70 ? Math.ceil(staminaCost * 1.25) : staminaCost;
  if (ctx.player.stamina < effectiveCost) {
    ctx.pushToast(
      `Low Stamina (${Math.ceil(effectiveCost)} STA needed to ${actionLabel}). Use [T] Rest.`,
      'warn'
    );
    return false;
  }
  ctx.player.stamina = Math.max(0, ctx.player.stamina - effectiveCost);
  ctx.player.fatigue = Math.min(ctx.player.maxFatigue, ctx.player.fatigue + fatigueGain);
  ctx.emitHud();
  return true;
}

export function fastTravelToZone(
  ctx: EngineContext,
  zone: ZoneId,
  x: number,
  y: number
): boolean {
  if (!ctx.player || !ctx.world || ctx.world.runEnded) return false;
  if (ctx.player.zone === zone) return true;
  if (isMineDungeonZone(zone) && zone !== 'mine') {
    ctx.pushToast('Lower mine floors cannot be reached by road. Use the shaft-mouth lift.', 'warn');
    return false;
  }
  if (!ctx.world.discoveredZones.includes(zone)) {
    ctx.pushToast(
      `${WORLD_MAPS[zone].name} is uncharted. Reach it through the gates on foot first!`,
      'warn'
    );
    return false;
  }
  if (ctx.hasNearbyDanger(7.5)) {
    ctx.pushToast('Enemies nearby! Defeat them or escape through a gate on foot.', 'warn');
    return false;
  }
  if (!ctx.consumeActionEffort(10, 6, 'fast travel')) {
    return false;
  }
  ctx.advanceHours(1, false);
  ctx.teleportToZone(zone, x, y);
  return true;
}

export function restField(ctx: EngineContext) {
  if (!ctx.player || !ctx.world || ctx.world.runEnded) return;
  if (ctx.hasNearbyDanger(7.5)) {
    ctx.pushToast('Danger nearby! Clear foes or flee to safety before resting.', 'warn');
    return;
  }
  ctx.world.restsUsedToday = (ctx.world.restsUsedToday || 0) + 1;
  ctx.advanceHours(2, false);
  const recMult = ctx.getWeatherStaminaRecoveryMultiplier();
  const staGain = Math.round((55 + ctx.legacyBonuses.bonusRestStamina) * recMult);
  ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + staGain);
  ctx.player.fatigue = Math.max(0, ctx.player.fatigue - 55);
  ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + 16);
  ctx.player.focus = Math.min(ctx.player.maxFocus, ctx.player.focus + 16);
  soundEngine.playSplash();
  const weatherNote =
    recMult >= 1.05
      ? ' (Brisk air)'
      : recMult <= 0.92
        ? ` (${ctx.getWeatherLabel(ctx.world.weather)} drag)`
        : '';
  ctx.pushToast(
    `Rested 2h (+${staGain} Stamina, -55% Fatigue, +16 HP)${weatherNote}.`,
    'good'
  );
  ctx.emitHud();
}

export function teleportToZone(ctx: EngineContext, zone: ZoneId, x: number, y: number) {
  ctx.player.zone = zone;
  ctx.player.x = x;
  ctx.player.y = y;
  ctx.projectiles = [];
  ctx.lootDrops = [];
  ctx.dashGhosts = [];
  ctx.particles = [];
  ctx.camX = x * TILE_SIZE;
  ctx.camY = y * TILE_SIZE;
  if (!ctx.world.discoveredZones.includes(zone)) {
    ctx.world.discoveredZones.push(zone);
    ctx.grantSkillXp(getProfessionById(ctx.player.professionId).primarySkill, 18);
    ctx.grantQuestXp(20, `Charted ${WORLD_MAPS[zone].name}`);
    soundEngine.playLevelUp();
    ctx.pushToast(`Charted New District: ${WORLD_MAPS[zone].name}! (+20 Quest XP)`, 'good');
    ctx.syncActGoals();
  } else {
    soundEngine.playUiClick();
    ctx.pushToast(`Entered ${WORLD_MAPS[zone].name}`, 'info');
  }
  if ((ctx.world.zoneLastEnemyDay?.[zone] ?? 0) < ctx.world.day) {
    if (!ctx.world.zoneLastEnemyDay) ctx.world.zoneLastEnemyDay = {};
    ctx.world.zoneLastEnemyDay[zone] = ctx.world.day;
    ctx.replenishFrontierDemons(zone);
  }
  // Dungeon floors own their state machine: depth record, first-arrival
  // content, floor boss and the expedition lift shortcut.
  enterMineFloor(ctx, zone);
  ctx.emitHud();
}

export function sleepUntilMorning(ctx: EngineContext) {
  const hoursToSix = ctx.world.hour >= 6 ? 24 - ctx.world.hour + 6 : 6 - ctx.world.hour;
  ctx.advanceHours(hoursToSix, true);
  const starved = ctx.world.foodReserves <= 0;
  ctx.player.hp = starved ? Math.round(ctx.player.maxHp * 0.65) : ctx.player.maxHp;
  ctx.player.stamina = starved ? Math.round(ctx.player.maxStamina * 0.65) : ctx.player.maxStamina;
  ctx.player.fatigue = starved ? 30 : 0;
  ctx.player.focus = starved ? Math.round(ctx.player.maxFocus * 0.7) : ctx.player.maxFocus;
  ctx.player.cheatCooldownHours = 0;
  ctx.player.cheatCooldownSec = 0;
  ctx.world.restsUsedToday = 0;
  ctx.world.skillUsesToday = 0;
  ctx.syncActGoals();
  ctx.saveActiveRun();
  soundEngine.playLevelUp();
  ctx.pushToast(
    starved
      ? `Dawn of Day ${ctx.world.day}. Granaries empty—slept hungry! (-Morale, 65% recovery)`
      : `Dawn of Day ${ctx.world.day}. Fully rested & game saved.`,
    starved ? 'warn' : 'good'
  );
  ctx.emitHud();
}

export function advanceMinutes(ctx: EngineContext, mins: number) {
  ctx.world.minute += mins;
  while (ctx.world.minute >= 60) {
    ctx.world.minute -= 60;
    ctx.advanceHours(1, false);
  }
}

export function advanceHours(ctx: EngineContext, hours: number, recoverStamina: boolean) {
  const prevWeather = ctx.world.weather;
  for (let i = 0; i < hours; i++) {
    ctx.world.hour += 1;
    for (const obj of ctx.ambientObjects) {
      if (obj.cooldownHours > 0) obj.cooldownHours -= 1;
    }
    if (ctx.player.activeBuff) {
      ctx.player.activeBuff.hoursLeft -= 1;
      if (ctx.player.activeBuff.hoursLeft <= 0) ctx.player.activeBuff = null;
    }
    if (recoverStamina) {
      const recMult = ctx.getWeatherStaminaRecoveryMultiplier();
      ctx.player.stamina = Math.min(
        ctx.player.maxStamina,
        ctx.player.stamina + Math.round((18 + ctx.legacyBonuses.bonusRestStamina) * recMult)
      );
      ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + 6);
    }

    if (ctx.world.hour >= 24) {
      ctx.world.hour = 0;
      onNewDay(ctx);
    }

    const hourWeather = ctx.computeWeatherForTime(ctx.world.day, ctx.world.hour, ctx.world.phase);
    if (hourWeather === 'rain') {
      for (const plot of ctx.crops) {
        if (plot.cropType && !plot.wateredToday) {
          plot.wateredToday = true;
        }
      }
    }
    ctx.world.weather = hourWeather;
  }

  if (ctx.world.weather !== prevWeather && !WORLD_MAPS[ctx.player.zone].isIndoor) {
    const msg =
      ctx.world.weather === 'mist'
        ? 'Cool mist rolls gently over the valley.'
        : ctx.world.weather === 'rain'
        ? 'Steady rain begins to fall, watering the fields.'
        : ctx.world.weather === 'ash_fall'
        ? 'Dark ash-fall drifts across the horizon.'
        : 'The skies clear above the frontier.';
    ctx.pushToast(msg, ctx.world.weather === 'ash_fall' ? 'warn' : 'info');
  }

  ctx.syncNPCSchedules(hours >= 2);
  ctx.emitHud();
}

export function onNewDay(ctx: EngineContext) {
  ctx.world.day += 1;
  ctx.world.restsUsedToday = 0;
  ctx.world.skillUsesToday = 0;
  ctx.world.dailyTradeXp = 0;
  ctx.world.dailyContractsClaimedToday = [];

  const foodCost =
    ctx.world.phase >= 4 ? 2 :
    ctx.world.phase === 3 ? (ctx.world.day % 2 === 0 ? 2 : 1) : 1;
  if (ctx.world.foodReserves >= foodCost) {
    ctx.world.foodReserves -= foodCost;
  } else {
    ctx.world.foodReserves = 0;
    ctx.world.villageMorale = Math.max(0, ctx.world.villageMorale - 3);
  }

  const prefix = `${ctx.world.day}_`;
  ctx.world.claimedOpportunityKeys = ctx.world.claimedOpportunityKeys.filter((k) =>
    k.startsWith(prefix)
  );

  for (const plot of ctx.crops) {
    if (plot.cropType && plot.wateredToday && plot.stage < 3) {
      const blighted =
        ctx.world.phase >= 3 &&
        plot.cropType !== 'demon_root' &&
        ctx.player.professionId !== 'farmer' &&
        Math.random() < 0.25;
      if (!blighted) {
        plot.daysGrown += 1;
        plot.stage = Math.min(3, Math.floor((plot.daysGrown / plot.daysRequired) * 3));
      }
    }
    plot.wateredToday = false;
  }

  for (const node of ctx.destructibles) {
    if (node.respawnDay > 0 && ctx.world.day >= node.respawnDay) {
      node.respawnDay = 0;
      node.hp = node.maxHp;
    }
  }

  const prevPhase = ctx.world.phase;
  const nextPhase: InvasionPhase =
    ctx.world.day >= 271 ? 4 :
    ctx.world.day >= 181 ? 3 :
    ctx.world.day >= 91 ? 2 : 1;

  if (nextPhase !== prevPhase) {
    ctx.world.phase = nextPhase;
    ctx.spawnEnemiesForPhase(nextPhase);
    soundEngine.playLevelUp();
    const phaseTitle =
      nextPhase === 2 ? 'Phase 2: The Wind (Refugees & Shortages)' :
      nextPhase === 3 ? 'Phase 3: The Storm (Open War & Plague)' :
      'Phase 4: The End (Crimson Eclipse)';
    ctx.pushToast(phaseTitle, 'danger');
  }

  const squadMods = ctx.getActiveSoldierSquadModifiers();
  if (ctx.player.professionId === 'soldier' && ctx.world.soldierSquad) {
    ctx.world.soldierSquad.readiness = Math.min(
      100,
      ctx.world.soldierSquad.readiness + squadMods.overnightReadinessGain
    );
  }

  if (ctx.world.phase >= 3 && !ctx.world.demonKingDefeated) {
    const trained = Boolean(ctx.legacy.soldierTrainedRecruits);
    let armyAttrition =
      ctx.world.phase === 3
        ? (ctx.world.day % (trained ? 3 : 2) === 0 ? 1 : 0)
        : (trained && ctx.world.day % 3 === 0 ? 0 : 1);
    if (ctx.player.professionId === 'soldier') {
      armyAttrition = Math.max(0, armyAttrition - squadMods.overnightAttritionSave);
    }
    if (armyAttrition > 0) {
      ctx.world.armySupplies = Math.max(0, ctx.world.armySupplies - armyAttrition);
      if (ctx.world.armySupplies === 0) {
        ctx.world.villageMorale = Math.max(0, ctx.world.villageMorale - 2);
      }
    }
  }

  if (ctx.world.phase >= 3 && !ctx.world.plagueCuredThisRun && !ctx.legacy.plagueCured) {
    const cap = ctx.world.phase >= 4 ? 4 : 3;
    const healthyCivs = ctx.npcs.filter(
      (n) => n.status === 'alive' && n.id !== 'kael' && n.id !== 'dorn' && n.id !== 'corvus'
    );
    const currentSick = ctx.npcs.filter((n) => n.status === 'sick').length;
    if (currentSick < cap && healthyCivs.length > 0 && (nextPhase === 3 || Math.random() < 0.4)) {
      const victim = healthyCivs[Math.floor(Math.random() * healthyCivs.length)];
      victim.status = 'sick';
      victim.speechBubble = '*cough* Need tonic...';
      victim.speechTimer = 4;
      ctx.pushToast(
        `PLAGUE · ${getNPCDef(victim.id).name} fell ill! Treat with Moonleaf Tonic or Panacea.`,
        'warn'
      );
    }
  }
  const sickNow = ctx.npcs.filter((n) => n.status === 'sick').length;
  ctx.world.plagueActiveCount = sickNow;
  if (sickNow > 0) {
    ctx.world.villageMorale = Math.max(0, ctx.world.villageMorale - Math.ceil(sickNow / 2));
  }

  if (ctx.world.day % 5 === 0) {
    const base =
      ctx.world.phase === 1 ? 1.0 :
      ctx.world.phase === 2 ? 1.35 :
      ctx.world.phase === 3 ? 1.85 : 2.4;
    const variance = (Math.random() - 0.3) * 0.4;
    ctx.world.marketMultiplier = Number(Math.max(0.75, base + variance).toFixed(2));
    ctx.world.marketEventLabel =
      ctx.world.marketMultiplier > 1.7 ? 'Wartime Scarcity Surge' :
      ctx.world.marketMultiplier > 1.2 ? 'Supply Routes Strained' : 'Steady Market';
  }

  let threatStep =
    ctx.world.phase === 1 ? 0.25 :
    ctx.world.phase === 2 ? 0.4 :
    ctx.world.phase === 3 ? 0.55 : 0.7;
  if (ctx.legacy.abyssSealed) threatStep = Math.max(0.15, threatStep - 0.18);
  if (ctx.legacy.plagueCured) threatStep = Math.max(0.12, threatStep - 0.06);
  ctx.world.demonThreat = Math.min(100, Number((ctx.world.demonThreat + threatStep).toFixed(1)));
  if (!ctx.world.zoneLastEnemyDay) ctx.world.zoneLastEnemyDay = {};
  ctx.world.zoneLastEnemyDay.forest = ctx.world.day;
  ctx.world.zoneLastEnemyDay.mine = ctx.world.day;
  ctx.replenishFrontierDemons('forest');
  ctx.replenishFrontierDemons('mine');
  if (ctx.world.phase >= 2) ctx.replenishFrontierDemons('tower');
  if (ctx.world.discoveredZones.includes('deep_mine')) {
    ctx.world.zoneLastEnemyDay.deep_mine = ctx.world.day;
    ctx.replenishFrontierDemons('deep_mine');
  }
  if (ctx.world.discoveredZones.includes('battlefield')) {
    ctx.world.zoneLastEnemyDay.battlefield = ctx.world.day;
    ctx.replenishFrontierDemons('battlefield');
  }
  if (ctx.world.discoveredZones.includes('harbor')) {
    ctx.world.zoneLastEnemyDay.harbor = ctx.world.day;
    ctx.replenishFrontierDemons('harbor');
  }

  if (
    ctx.world.phase === 4 &&
    (ctx.world.armySupplies < 70 || ctx.world.demonThreat >= 85) &&
    !ctx.world.demonKingDefeated &&
    ctx.world.day % 2 === 0
  ) {
    const plazaRaiders = ctx.enemies.filter((e) => e.zone === 'plaza' && e.hp > 0).length;
    if (plazaRaiders < 2) {
      ctx.spawnMonsterFromDef(
        getBestiaryDef(ctx.world.day % 4 === 0 ? 'siege_colossus' : 'eclipse_zealot'),
        'plaza',
        28,
        13
      );
      ctx.pushToast('ECLIPSE SIEGE · Demons breached Plaza East Gate!', 'danger');
    }
  }

  if (ctx.world.incursionEnemiesRemaining > 0) {
    const lossScale = ctx.player.professionId === 'soldier' ? squadMods.incursionLossScale : 1;
    const threatGain = Math.max(1, Math.round(6 * lossScale));
    const moraleLoss = Math.max(1, Math.round(4 * lossScale));
    const armyLoss = Math.max(1, Math.round(3 * lossScale));
    ctx.world.demonThreat = Math.min(100, ctx.world.demonThreat + threatGain);
    ctx.world.villageMorale = Math.max(0, ctx.world.villageMorale - moraleLoss);
    ctx.world.armySupplies = Math.max(0, ctx.world.armySupplies - armyLoss);
    ctx.world.foodReserves = Math.max(0, ctx.world.foodReserves - 1);
    ctx.enemies = ctx.enemies.filter((e) => !e.id.startsWith('incursion_'));
    ctx.world.incursionEnemiesRemaining = 0;
    ctx.pushToast(
      `Yesterday’s unrepelled demon raiders withdrew (+${threatGain}% Threat, -${moraleLoss} Morale, -${armyLoss} Army).`,
      'warn'
    );
  }

  const todayEvent = getTownEventForDay(ctx.world.day, ctx.world.phase);
  if (todayEvent.type === 'demon_incursion') {
    spawnIncursionWave(ctx, ctx.world.day, ctx.world.phase);
    soundEngine.playHit(true);
    ctx.pushToast(`EVENT · ${todayEvent.title}: Raiders spotted near Plaza & Forest!`, 'danger');
  } else if (todayEvent.type === 'market_day') {
    soundEngine.playCoin();
    ctx.pushToast(`EVENT · ${todayEvent.title}: +35% sell prices & -15% buys today!`, 'good');
  } else if (todayEvent.type === 'festival') {
    soundEngine.playLevelUp();
    ctx.pushToast(`EVENT · ${todayEvent.title}: Open Board [B] to join the festival!`, 'good');
  } else if (todayEvent.type === 'arcane_night') {
    soundEngine.playSpell();
    ctx.pushToast(`EVENT · ${todayEvent.title}: Tower Mana Shards yield double drops!`, 'info');
  }

  if (ctx.world.day >= 365 && !ctx.world.runEnded) {
    ctx.resolveDay365Climax();
  }
}

export function getCurrentTownEvent(ctx: EngineContext): TownEventDef {
  return getTownEventForDay(ctx.world.day, ctx.world.phase);
}

export function getEffectiveMarketMultiplier(ctx: EngineContext): { buyMult: number; sellMult: number } {
  const base = ctx.world.marketMultiplier;
  const isMarketDay = ctx.getCurrentTownEvent().type === 'market_day';
  const hasLedgerBuff = ctx.player?.activeBuff?.name === 'Golden Ledger';
  const contactDiscount = 1 - Math.min(0.08, (ctx.legacy.merchantContacts || 0) * 0.02);
  const buyMult = (isMarketDay ? Number((base * 0.85).toFixed(2)) : base) * contactDiscount;
  let sellMult = isMarketDay ? base * 1.35 : base;
  if (hasLedgerBuff) sellMult *= 1.25;
  return {
    buyMult,
    sellMult: Number(sellMult.toFixed(2)),
  };
}

export function spawnIncursionWave(ctx: EngineContext, day: number, phase: InvasionPhase) {
  const waveSpecs: Array<{ kind: EnemyKind; zone: ZoneId; x: number; y: number }> = [
    { kind: phase >= 3 ? 'shadow_stalker' : 'imp', zone: 'plaza', x: 27, y: 12 },
    { kind: phase >= 4 ? 'demon_vanguard' : phase >= 2 ? 'shadow_stalker' : 'imp', zone: 'plaza', x: 29, y: 14 },
  ];
  if (phase >= 2) {
    waveSpecs.push({ kind: phase >= 3 ? 'abyss_golem' : 'imp', zone: 'forest', x: 10, y: 12 });
  }
  if (phase >= 3) {
    waveSpecs.push({ kind: 'demon_vanguard', zone: 'battlefield', x: 20, y: 13 });
  }
  if (phase >= 4) {
    waveSpecs.push({ kind: 'demon_vanguard', zone: 'farm', x: 16, y: 12 });
  }

  for (let i = 0; i < waveSpecs.length; i++) {
    const s = waveSpecs[i];
    const stats =
      s.kind === 'imp' ? { name: 'Incursion Imp', hp: 34, dmg: 6, spd: 2.3, col: '#f43f5e' } :
      s.kind === 'shadow_stalker' ? { name: 'Raider Stalker', hp: 58, dmg: 10, spd: 2.9, col: '#a855f7' } :
      s.kind === 'abyss_golem' ? { name: 'Breach Golem', hp: 88, dmg: 14, spd: 1.5, col: '#6366f1' } :
      { name: 'Raid Vanguard', hp: 125, dmg: 17, spd: 2.1, col: '#dc2626' };

    ctx.enemies.push({
      id: `incursion_${day}_${i}_${ctx.allocateId()}`,
      zone: s.zone,
      kind: s.kind,
      name: stats.name,
      x: s.x,
      y: s.y,
      vx: 0,
      vy: 0,
      hp: stats.hp,
      maxHp: stats.hp,
      damage: stats.dmg,
      speed: stats.spd,
      color: stats.col,
      state: 'patrol',
      stateTimer: 1,
      hitFlash: 0,
      attackAngle: 0,
    });
  }
  ctx.world.incursionEnemiesRemaining = waveSpecs.length;
}

export function triggerTownEventAction(ctx: EngineContext): string | null {
  const ev = ctx.getCurrentTownEvent();
  if (ev.type === 'none') return 'No special town event active today.';
  if (ctx.world.eventResolvedDay === ctx.world.day) {
    return 'Today’s special event action has already been claimed.';
  }

  if (ev.type === 'festival') {
    ctx.world.eventResolvedDay = ctx.world.day;
    ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + 25);
    ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 30);
    ctx.player.gold += 25;
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 6);
    ctx.player.activeBuff = {
      name: `${ev.title} Spirit`,
      attackBonus: 7,
      defenseBonus: 5,
      hoursLeft: 14,
    };
    ctx.grantQuestXp(45, ev.title);
    soundEngine.playLevelUp();
    ctx.spawnParticles(ctx.player.x * TILE_SIZE + 21, ctx.player.y * TILE_SIZE + 21, '#fbbf24', 18);
    ctx.pushToast(`${ev.title}: Claimed +25g, +6 Morale, +45 Quest XP & +7 ATK/+5 DEF!`, 'good');
    ctx.emitHud();
    return 'Festival boon claimed!';
  }

  if (ev.type === 'market_day') {
    if (ctx.player.gold < 20) return 'Need 20 gold for the Caravan Parcel.';
    ctx.player.gold -= 20;
    ctx.world.eventResolvedDay = ctx.world.day;
    ctx.addItem('herbal_tonic', 1);
    ctx.addItem('mana_crystal', 1);
    ctx.addItem('iron_ore', 2);
    ctx.grantQuestXp(45, ev.title);
    soundEngine.playCoin();
    ctx.pushToast('Grand Market Parcel claimed (+45 Quest XP): Tonic, Mana Shard & Iron Ore x2!', 'good');
    ctx.emitHud();
    return 'Caravan Parcel acquired!';
  }

  if (ev.type === 'arcane_night') {
    if (!ctx.consumeActionEffort(8, 5, 'channel leylines')) {
      return 'Exhausted! Rest before channeling leylines.';
    }
    ctx.world.eventResolvedDay = ctx.world.day;
    ctx.player.focus = Math.min(ctx.player.maxFocus, ctx.player.focus + 35);
    ctx.addItem('mana_crystal', 1);
    ctx.grantQuestXp(45, ev.title);
    soundEngine.playSpell();
    ctx.pushToast('Leyline Convergence channeled (+35 Focus, +1 Mana Shard, +45 Quest XP)!', 'good');
    ctx.emitHud();
    return 'Leyline channeled!';
  }

  if (ev.type === 'demon_incursion') {
    if (ctx.world.incursionEnemiesRemaining <= 0) {
      return 'All incursion raiders have already been repelled today.';
    }
    if (ctx.player.gold < 30) return 'Need 30 gold to fund a Garrison Volley.';
    ctx.player.gold -= 30;
    ctx.world.eventResolvedDay = ctx.world.day;
    ctx.grantQuestXp(30, ev.title);
    const volleyDmg = 65 + Math.round(ctx.world.armySupplies * 0.75);
    let repelled = 0;
    for (const e of ctx.enemies) {
      if (e.id.startsWith('incursion_') && e.hp > 0) {
        e.hp -= volleyDmg;
        e.hitFlash = 0.25;
        if (e.hp <= 0) {
          e.hp = 0;
          repelled += 1;
          const res = logBestiaryEvent(ctx.legacy, e.bestiaryId || e.kind, ctx.world.day, true);
          ctx.legacy = res.next;
        }
      }
    }
    const aliveAfter = ctx.enemies.filter((e) => e.id.startsWith('incursion_') && e.hp > 0).length;
    ctx.world.incursionEnemiesRemaining = aliveAfter;
    if (repelled > 0) {
      ctx.world.demonThreat = Math.max(0, Number((ctx.world.demonThreat - repelled * 1.5).toFixed(1)));
    }
    if (aliveAfter === 0) {
      ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 4);
      ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 4);
      ctx.syncNPCSchedules(false);
    }
    soundEngine.playAnvil(true);
    ctx.pushToast(
      aliveAfter === 0
        ? `Garrison Volley (${volleyDmg} DMG) repelled all raiders! (+4 Army, +4 Morale)`
        : `Garrison Volley (${volleyDmg} DMG) weakened the breach; ${aliveAfter} vanguard remain!`,
      aliveAfter === 0 ? 'good' : 'warn'
    );
    ctx.emitHud();
    return 'Garrison volley launched!';
  }

  return null;
}
