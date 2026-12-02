import { soundEngine } from '../../audio/soundEngine';
import { getBestiaryDef } from '../../data/bestiary';
import {
  getMineDepth,
  getMineFloor,
  getMineFloorByDepth,
  getInitialMineDungeonState,
  isMineDungeonZone,
} from '../../data/dungeons';
import type { MineDungeonState, ZoneId } from '../../types';
import { TILE_SIZE } from '../worldRenderer';
import { EngineContext } from './EngineContext';

export function ensureMineDungeonState(ctx: EngineContext): MineDungeonState {
  if (!ctx.world.dungeonMine) {
    ctx.world.dungeonMine = getInitialMineDungeonState();
  }
  return ctx.world.dungeonMine;
}

/**
 * Called every time the player lands on a dungeon floor. Tracks the expedition
 * record, fires the floor's authored first-arrival content (a landmark elite,
 * the bottom boss), and keeps the lift shortcut honest.
 */
export function enterMineFloor(ctx: EngineContext, zone: ZoneId) {
  if (!isMineDungeonZone(zone)) return;
  const floor = getMineFloor(zone);
  if (!floor) return;
  const state = ensureMineDungeonState(ctx);

  state.depth = floor.depth;
  state.hazardTimer = 0;
  const firstVisit = !state.visitedFloors.includes(floor.depth);
  if (firstVisit) state.visitedFloors.push(floor.depth);

  if (floor.depth > state.maxDepthReached) {
    state.maxDepthReached = floor.depth;
    ctx.pushToast(`Abyssal Mine · Depth ${floor.depth}: ${floor.name}`, 'info');
  }
  if (firstVisit) {
    ctx.pushToast(floor.arrivalLine, 'info');
    if (floor.discovery && !ctx.world.secretsFound.includes(floor.discovery.id)) {
      ctx.world.secretsFound.push(floor.discovery.id);
      ctx.pushToast(`Discovery · ${floor.discovery.text}`, 'good');
      ctx.grantQuestXp(15, `Discovery: ${floor.discovery.id}`);
    }
  }
  if (state.maxDepthReached >= 3 && !state.shortcutUnlocked) {
    state.shortcutUnlocked = true;
    ctx.pushToast(
      'Depth 3 reached. The shaft-mouth expedition lift is now rigged to your deepest floor.',
      'good'
    );
  }

  // Depth bands end on a named fight so descending has a shape, not just numbers.
  if (firstVisit && floor.firstArrivalEliteId) {
    const elite = getBestiaryDef(floor.firstArrivalEliteId);
    const alive = ctx.enemies.some(
      (e) => e.zone === zone && e.hp > 0 && (e.bestiaryId === elite.id || e.kind === elite.kind)
    );
    if (!alive) {
      ctx.spawnMonsterFromDef(elite, zone, ctx.player.x + 3, ctx.player.y, 'dungeon_elite');
      ctx.pushToast(`${elite.name} blocks the only dry way onward.`, 'danger');
      soundEngine.playHit(true);
    }
  }

  if (floor.bossId && !state.bossDefeated) {
    const boss = getBestiaryDef(floor.bossId);
    const alive = ctx.enemies.some(
      (e) => e.zone === zone && e.hp > 0 && (e.bestiaryId === boss.id || e.kind === boss.kind)
    );
    if (!alive) {
      ctx.spawnMonsterFromDef(boss, zone, 18, 16, 'dungeon_boss');
      ctx.pushToast(`${boss.name} — ${boss.epithet} — guards the rift.`, 'danger');
      soundEngine.playLevelUp();
    }
  }

  ctx.saveActiveRun();
  ctx.emitHud();
}

/**
 * Floor hazards tick on their own clock instead of on wall time, so a floor is
 * equally dangerous at 3 in the morning as at noon, and save/load cannot farm
 * free ticks. Damage is chip damage: dungeons can kill, but never instantly.
 */
export function updateDungeonHazards(ctx: EngineContext, dt: number) {
  if (ctx.world.runEnded) return;
  const floor = getMineFloor(ctx.player.zone);
  if (!floor) return;
  const state = ensureMineDungeonState(ctx);
  const hazard = floor.hazard;
  if (hazard.kind === 'none' || hazard.intervalSec <= 0) {
    state.hazardTimer = 0;
    return;
  }

  state.hazardTimer += dt;
  if (state.hazardTimer < hazard.intervalSec) return;
  state.hazardTimer -= hazard.intervalSec;

  ctx.spawnFloatingText(
    ctx.player.x * TILE_SIZE + 21,
    ctx.player.y * TILE_SIZE - 12,
    hazard.label,
    hazard.kind === 'gas' ? '#fbbf24' : hazard.kind === 'chill' ? '#93c5fd' : '#fca5a5'
  );
  if (hazard.staminaDrain > 0) {
    ctx.player.stamina = Math.max(0, ctx.player.stamina - hazard.staminaDrain);
    ctx.player.fatigue = Math.min(ctx.player.maxFatigue, ctx.player.fatigue + 1);
  }
  soundEngine.playHit(false);
  ctx.damagePlayer(hazard.damage, `${hazard.label} (${floor.name})`);
  ctx.emitHud();
}

/**
 * A camp in the mine restores less than a bed and carries depth-scaled risk:
 * something can hear you stop moving. This is the only safe recovery in the
 * dungeon, and it is deliberately not free of consequence.
 */
export function restAtMineCamp(ctx: EngineContext) {
  const floor = getMineFloor(ctx.player.zone);
  if (!floor || !floor.restCamp) {
    ctx.pushToast('No camp here. Rest points are marked on the depth board.', 'warn');
    return;
  }
  if (ctx.hasNearbyDanger(6)) {
    ctx.pushToast('Something is still moving in the dark. Clear it before camping.', 'warn');
    return;
  }
  const state = ensureMineDungeonState(ctx);
  const recMult = ctx.getWeatherStaminaRecoveryMultiplier();
  const staGain = Math.round((34 + ctx.legacyBonuses.bonusRestStamina) * recMult);
  ctx.world.restsUsedToday = (ctx.world.restsUsedToday || 0) + 1;
  state.campsRested += 1;
  ctx.advanceHours(3, false);
  ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + staGain);
  ctx.player.fatigue = Math.max(0, ctx.player.fatigue - 45);
  ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + Math.round(ctx.player.maxHp * 0.25));
  ctx.player.focus = Math.min(ctx.player.maxFocus, ctx.player.focus + 18);
  ctx.player.trauma = Math.max(0, ctx.player.trauma - 6);
  soundEngine.playSplash();

  // Deeper camps are closer to things that hunt by sound.
  const ambushChance = 0.08 * floor.depth;
  if (Math.random() < ambushChance) {
    const ids = floor.encounterIds;
    const def = getBestiaryDef(ids[Math.floor(Math.random() * ids.length)] || ids[0]);
    ctx.spawnMonsterFromDef(
      def,
      ctx.player.zone,
      ctx.player.x + 2.4,
      ctx.player.y + 1.2,
      'camp_ambush'
    );
    ctx.pushToast(`The campfire drew something out of the dark: ${def.name}!`, 'danger');
    soundEngine.playHit(true);
  } else {
    ctx.pushToast(
      `Camped 3h at ${floor.name} (+${staGain} STA, -45% Fatigue, +QoL). Depth risk: ${Math.round(ambushChance * 100)}%.`,
      'good'
    );
  }
  ctx.saveActiveRun();
  ctx.emitHud();
}

/**
 * The optional shortcut. Once the expedition has proven depth 3 (or the rift
 * warden has fallen), the shaft-mouth lift can drop the player straight to the
 * deepest floor they have actually reached, skipping the earlier bands.
 */
export function useMineLift(ctx: EngineContext) {
  const state = ensureMineDungeonState(ctx);
  if (ctx.player.zone !== 'mine') {
    ctx.pushToast('The expedition lift is rigged at the shaft mouth, on the first floor.', 'info');
    return;
  }
  if (!state.shortcutUnlocked || state.maxDepthReached < 3) {
    ctx.pushToast(
      'The lift cable is still being rigged. Reach depth 3 to open the shortcut.',
      'warn'
    );
    return;
  }
  const target = getMineFloorByDepth(state.maxDepthReached);
  if (!target) {
    ctx.pushToast('The lift has no floor rigged yet.', 'warn');
    return;
  }
  ctx.pushToast(`The lift rattles down to ${target.name} (depth ${target.depth}).`, 'good');
  ctx.teleportToZone(target.zone, target.arrival.x, target.arrival.y);
}

export function getMineDungeonSummary(ctx: EngineContext) {
  const state = ensureMineDungeonState(ctx);
  const floor = getMineFloor(ctx.player.zone);
  return {
    inDungeon: Boolean(floor),
    depth: floor?.depth ?? state.depth,
    maxDepthReached: state.maxDepthReached,
    floorName: floor?.name ?? 'Surface',
    band: floor?.band ?? '',
    hazardLabel: floor?.hazard.label ?? 'None',
    restCamp: Boolean(floor?.restCamp),
    bossDefeated: state.bossDefeated,
    shortcutUnlocked: state.shortcutUnlocked,
    visitedFloors: [...state.visitedFloors],
    campsRested: state.campsRested,
  };
}

export function getMineDepthForZone(zone: ZoneId): number {
  return getMineDepth(zone);
}
