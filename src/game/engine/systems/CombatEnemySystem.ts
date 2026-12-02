import { soundEngine } from '../../audio/soundEngine';
import {
  BestiaryDef,
  getBestiaryDef,
  isWeaknessHit,
  pickMonsterPoolForZone,
} from '../../data/bestiary';
import { getMineDangerScale, getMineDepth, getMineFloor } from '../../data/dungeons';
import { getItem } from '../../data/itemsAndRecipes';
import { WORLD_MAPS } from '../../data/maps';
import { getNPCDef } from '../../data/npcs';
import { getProfessionById } from '../../data/professions';
import {
  computeSquadCombatModifiers,
  createInitialSoldierSquad,
  getMaxSquadSize,
  SQUAD_FORMATIONS,
  SQUAD_ORDERS,
  SQUAD_ROLE_DEFS,
} from '../../data/soldierSquad';
import { logBestiaryEvent } from '../../systems/legacy';
import { getSkillRankInfo } from '../../systems/ranks';
import {
  EnemyEntity,
  EnemyKind,
  InvasionPhase,
  ProjectileEntity,
  SquadFormation,
  SquadOrderId,
  SquadRole,
  ZoneId,
} from '../../types';
import { TILE_SIZE } from '../worldRenderer';
import { ComboBonuses, EngineContext } from './EngineContext';
import * as NpcScheduleSystem from './NpcScheduleSystem';
import { ensureMineDungeonState } from './DungeonSystem';

export function getActiveSoldierSquadModifiers(ctx: EngineContext) {
  if (!ctx.player || ctx.player.professionId !== 'soldier') {
    return computeSquadCombatModifiers(undefined, 1);
  }
  return computeSquadCombatModifiers(
    ctx.world?.soldierSquad,
    ctx.player.skills.combat.level
  );
}

export function updateSoldierSquadSupport(ctx: EngineContext, dt: number) {
  if (
    ctx.player.professionId !== 'soldier' ||
    !ctx.world.soldierSquad ||
    ctx.world.soldierSquad.members.length === 0 ||
    ctx.world.soldierSquad.readiness < 15
  ) {
    return;
  }

  const mods = ctx.getActiveSoldierSquadModifiers();
  if (mods.supportBoltDmg <= 0 || mods.supportIntervalSec <= 0) return;

  ctx.squadSupportTimer = Math.max(0, ctx.squadSupportTimer - dt);
  if (ctx.squadSupportTimer > 0) return;

  let nearest: EnemyEntity | null = null;
  let bestDist = 6.5;
  for (const e of ctx.enemies) {
    if (e.zone !== ctx.player.zone || e.hp <= 0) continue;
    const d = Math.hypot(e.x - ctx.player.x, e.y - ctx.player.y);
    if (d < bestDist) {
      bestDist = d;
      nearest = e;
    }
  }
  if (!nearest) return;

  const ang = Math.atan2(nearest.y - ctx.player.y, nearest.x - ctx.player.x);
  const muzzleX = ctx.player.x + Math.cos(ang) * 0.45;
  const muzzleY = ctx.player.y + Math.sin(ang) * 0.45;
  ctx.projectiles.push({
    id: ctx.allocateId(),
    zone: ctx.player.zone,
    kind: 'squad_bolt',
    x: muzzleX,
    y: muzzleY,
    vx: Math.cos(ang) * 11.2,
    vy: Math.sin(ang) * 11.2,
    damage: mods.supportBoltDmg,
    color: '#fbbf24',
    life: 0.72,
    maxLife: 0.72,
  });
  ctx.spawnParticles(muzzleX * TILE_SIZE + 21, muzzleY * TILE_SIZE + 21, '#fbbf24', 4);
  soundEngine.playSlash();
  ctx.world.soldierSquad.readiness = Math.max(15, ctx.world.soldierSquad.readiness - 1);
  ctx.squadSupportTimer = mods.supportIntervalSec;
}

export function recruitSquadMember(
  ctx: EngineContext,
  role: SquadRole,
  sourceNpcId?: string
): { ok: boolean; message: string } {
  if (ctx.player.professionId !== 'soldier') {
    return { ok: false, message: 'Only Soldiers command a tactical garrison squad.' };
  }
  if (!ctx.world.soldierSquad) {
    ctx.world.soldierSquad = createInitialSoldierSquad();
  }
  const squad = ctx.world.soldierSquad;
  const maxSlots = getMaxSquadSize(ctx.player.skills.combat.level);
  if (squad.members.length >= maxSlots) {
    return {
      ok: false,
      message: `Squad full (${squad.members.length}/${maxSlots}). Reach Combat Lv.${ctx.player.skills.combat.level + 1} for more slots.`,
    };
  }

  const def = SQUAD_ROLE_DEFS[role];
  let costGold = def.costGold;
  let memberName =
    def.rosterNames.find((n) => !squad.members.some((m) => m.name === n)) ||
    `${def.label} #${squad.members.length + 1}`;

  if (sourceNpcId) {
    const npcState = ctx.npcs.find((n) => n.id === sourceNpcId);
    if (!npcState || npcState.status === 'dead') {
      return { ok: false, message: 'That villager is unavailable for militia draft.' };
    }
    if (squad.members.some((m) => m.sourceNpcId === sourceNpcId)) {
      return { ok: false, message: `${getNPCDef(sourceNpcId).name} is already serving in your squad.` };
    }
    if (npcState.status !== 'enlisted' && npcState.trust < 50) {
      return { ok: false, message: `Build at least 50 trust with ${getNPCDef(sourceNpcId).name} first.` };
    }
    costGold = Math.max(18, def.costGold - 18);
    memberName = getNPCDef(sourceNpcId).name;
  }

  if (ctx.player.gold < costGold) {
    return { ok: false, message: `Need ${costGold}g to outfit a ${def.label}.` };
  }

  ctx.player.gold -= costGold;
  squad.members.push({
    id: `sq_${ctx.allocateId()}`,
    name: memberName,
    role,
    recruitedDay: ctx.world.day,
    sourceNpcId,
  });
  squad.readiness = Math.min(100, squad.readiness + 5);
  ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 3);
  ctx.grantSkillXp('combat', 10);
  soundEngine.playCoin();
  ctx.pushToast(`Recruited ${memberName} (${def.label}) into squad!`, 'good');
  ctx.saveActiveRun();
  ctx.emitHud();
  return {
    ok: true,
    message: `Recruited ${memberName} as ${def.label} (-${costGold}g, +3% Army Supplies).`,
  };
}

export function setSoldierFormation(
  ctx: EngineContext,
  formation: SquadFormation
): { ok: boolean; message: string } {
  if (ctx.player.professionId !== 'soldier' || !ctx.world.soldierSquad) {
    return { ok: false, message: 'Only Soldiers command squad formations.' };
  }
  ctx.world.soldierSquad.formation = formation;
  const def = SQUAD_FORMATIONS[formation];
  soundEngine.playUiClick();
  ctx.pushToast(`Formation set to ${def.label} (${def.stance}).`, 'info');
  ctx.saveActiveRun();
  ctx.emitHud();
  return { ok: true, message: `Squad formed ${def.label}: ${def.summary}` };
}

export function issueSoldierOrder(
  ctx: EngineContext,
  orderId: SquadOrderId
): { ok: boolean; message: string } {
  if (ctx.player.professionId !== 'soldier' || !ctx.world.soldierSquad) {
    return { ok: false, message: 'Only Soldiers can issue tactical squad orders.' };
  }
  const squad = ctx.world.soldierSquad;
  if (squad.lastOrderDay === ctx.world.day) {
    return { ok: false, message: 'Already issued today’s tactical squad order.' };
  }
  const order = SQUAD_ORDERS.find((o) => o.id === orderId);
  if (!order) return { ok: false, message: 'Unknown tactical order.' };

  if (order.minMembers && squad.members.length < order.minMembers) {
    return { ok: false, message: `Need at least ${order.minMembers} squad members for ${order.label}.` };
  }
  if (order.minArmy && ctx.world.armySupplies < order.minArmy) {
    return { ok: false, message: `Need ${order.minArmy}% Army Supplies for ${order.label}.` };
  }
  if (ctx.player.stamina < order.staminaCost) {
    return { ok: false, message: `Need ${order.staminaCost} Stamina to lead ${order.label}.` };
  }
  if (order.goldCost && ctx.player.gold < order.goldCost) {
    return { ok: false, message: `Need ${order.goldCost}g to fund ${order.label}.` };
  }
  if (order.foodCost && ctx.world.foodReserves < order.foodCost) {
    return { ok: false, message: `Need ${order.foodCost}% Food Reserves for ${order.label}.` };
  }

  ctx.player.stamina = Math.max(0, ctx.player.stamina - order.staminaCost);
  if (order.goldCost) ctx.player.gold -= order.goldCost;
  if (order.foodCost) ctx.world.foodReserves = Math.max(0, ctx.world.foodReserves - order.foodCost);
  if (order.armyCost) ctx.world.armySupplies = Math.max(0, ctx.world.armySupplies - order.armyCost);

  let msg = `${order.label} executed.`;
  if (orderId === 'hold_perimeter') {
    ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 5);
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 3);
    ctx.world.demonThreat = Math.max(0, Number((ctx.world.demonThreat - 2).toFixed(1)));
    ctx.player.trauma = Math.max(0, ctx.player.trauma - 6);
    squad.readiness = Math.min(100, squad.readiness + 15);
    ctx.grantSkillXp('combat', 12);
    msg = 'Hold Perimeter: +5% Army, +3% Morale, -2% Threat, -6 Trauma, +15 Readiness.';
  } else if (orderId === 'sortie_sweep') {
    ctx.world.demonThreat = Math.max(0, Number((ctx.world.demonThreat - 6).toFixed(1)));
    ctx.player.gold += 18;
    ctx.player.trauma = Math.min(100, ctx.player.trauma + 5);
    ctx.grantSkillXp('combat', 18);
    if (ctx.world.incursionEnemiesRemaining > 0) {
      ctx.world.incursionEnemiesRemaining = Math.max(0, ctx.world.incursionEnemiesRemaining - 1);
      const idx = ctx.enemies.findIndex((e) => e.id.startsWith('incursion_') && e.hp > 0);
      if (idx >= 0) ctx.enemies.splice(idx, 1);
    }
    msg = 'Frontier Sortie: -6% Threat, +18g, +18 Combat XP, +5 Trauma.';
  } else if (orderId === 'supply_convoy') {
    ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + 7);
    ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 4);
    ctx.grantSkillXp('combat', 18);
    msg = 'Escort Convoy: +7% Food Reserves, +4% Army Supplies, +18 Combat XP.';
  } else if (orderId === 'rest_rotate') {
    ctx.player.trauma = Math.max(0, ctx.player.trauma - 14);
    ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + 18);
    ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 25);
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 5);
    squad.readiness = 100;
    msg = 'Drill & Stand-Down: -14 Trauma, +18 HP, +25 STA, +5% Morale, 100% Readiness.';
  }

  squad.lastOrderId = orderId;
  squad.lastOrderDay = ctx.world.day;
  squad.ordersIssuedCount += 1;
  soundEngine.playLevelUp();
  ctx.pushToast(msg, 'good');
  ctx.syncActGoals();
  ctx.saveActiveRun();
  ctx.emitHud();
  return { ok: true, message: msg };
}

export function performPrimaryAction(ctx: EngineContext) {
  if (!ctx.player || ctx.world.runEnded) return;
  const px = ctx.player.x;
  const py = ctx.player.y;

  for (const npc of ctx.npcs) {
    if (npc.zone === ctx.player.zone && npc.status !== 'dead') {
      if (Math.hypot(npc.x - px, npc.y - py) < 1.85) {
        soundEngine.playUiClick();
        ctx.setPaused(true);
        ctx.callbacks.onOpenPanel('NPC_DIALOG', npc.id);
        return;
      }
    }
  }

  const map = WORLD_MAPS[ctx.player.zone];
  for (const st of map.stations) {
    if (Math.hypot(st.x - px, st.y - py) < 1.85) {
      ctx.triggerStation(st.kind, st.id);
      return;
    }
  }

  for (const plot of ctx.crops) {
    if (plot.zone === ctx.player.zone && Math.hypot(plot.x - px, plot.y - py) < 1.35) {
      ctx.interactCropPlot(plot);
      return;
    }
  }

  for (const obj of ctx.ambientObjects) {
    if (obj.hidden && ctx.player.revealTimer <= 0 && ctx.player.skills.arcana.level < 2) {
      continue;
    }
    if (obj.zone === ctx.player.zone && Math.hypot(obj.x - px, obj.y - py) < 1.65) {
      ctx.reactAmbientObject(obj, 'direct');
      return;
    }
  }

  if (!ctx.consumeActionEffort(4, 3, 'strike')) {
    return;
  }

  const angle =
    ctx.player.facing === 'right' ? 0 :
    ctx.player.facing === 'down' ? Math.PI / 2 :
    ctx.player.facing === 'left' ? Math.PI : -Math.PI / 2;
  ctx.player.attackAngle = angle;
  ctx.player.attackSwingTimer = 0.24;

  const profId = ctx.player.professionId;
  const reach =
    profId === 'soldier' ? 1.85 :
    profId === 'hero' || profId === 'lumberjack' ? 1.3 : 1.1;
  const hitRadius =
    profId === 'hero' || profId === 'lumberjack' || profId === 'blacksmith' ? 1.85 : 1.5;

  const hitX = px + Math.cos(angle) * reach;
  const hitY = py + Math.sin(angle) * reach;

  let hitAnyEnemy = false;
  const weapon = getItem(ctx.player.equippedWeaponId);
  const buffAtk = ctx.player.activeBuff ? ctx.player.activeBuff.attackBonus : 0;
  const combatLvl = ctx.player.skills.combat.level;
  const rankPower = getSkillRankInfo(ctx.player.level).powerBonus;
  const comboBonuses = ctx.getComboBonuses();
  const fatigueDmgMult = ctx.player.fatigue >= 70 ? 0.8 : 1.0;
  const baseDmg =
    ((weapon.attackBonus || 6) +
      buffAtk +
      ctx.legacyBonuses.bonusAttack +
      Math.floor(ctx.player.level * 1.2) +
      Math.floor(combatLvl * 0.8) +
      Math.floor(rankPower * 0.6)) *
    fatigueDmgMult;
  const wasStealthed = ctx.player.isStealthed;

  const warSynergyMult =
    1 + Math.min(0.35, (ctx.legacy.completedJobClimaxes || []).length * 0.05);
  const squadMods = ctx.getActiveSoldierSquadModifiers();

  for (const enemy of ctx.enemies) {
    if (enemy.zone !== ctx.player.zone || enemy.hp <= 0) continue;
    if (Math.hypot(enemy.x - hitX, enemy.y - hitY) < hitRadius || Math.hypot(enemy.x - px, enemy.y - py) < 1.35) {
      hitAnyEnemy = true;
      ctx.recordEnemyEncounter(enemy);
      ctx.player.isStealthed = false;
      const crit = profId === 'rogue' && wasStealthed ? 2 : 1;
      const weak = isWeaknessHit(enemy.bestiaryId || enemy.kind, profId, ctx.player.equippedWeaponId);
      const profBonus =
        profId === 'hero' ? 3 :
        profId === 'blacksmith' ? 2 :
        profId === 'soldier' ? squadMods.atkBonus : 0;
      const bossBoost = enemy.kind === 'demon_king' || enemy.isMiniBoss ? warSynergyMult : 1;
      const squadBossBoost =
        profId === 'soldier' && (enemy.kind === 'demon_king' || enemy.isMiniBoss || enemy.shielded)
          ? squadMods.bossDmgMult
          : 1;
      const vulnerableBoost = enemy.vulnerableTimer && enemy.vulnerableTimer > 0 ? 1.25 : 1;
      let rawDmg =
        (baseDmg + profBonus) *
        crit *
        comboBonuses.dmgMult *
        (weak ? 1.55 : 1) *
        bossBoost *
        squadBossBoost *
        vulnerableBoost;

      if (enemy.shielded) {
        const shieldBreakPower = weak || crit > 1 ? 2 : 1;
        enemy.shieldHitsRemaining = Math.max(0, (enemy.shieldHitsRemaining ?? 3) - shieldBreakPower);
        if (enemy.shieldHitsRemaining <= 0) {
          enemy.shielded = false;
          ctx.spawnFloatingText(enemy.x * TILE_SIZE + 21, enemy.y * TILE_SIZE - 16, 'BARRIER SHATTERED!', '#fde047');
          soundEngine.playWeaknessCrit();
        } else {
          rawDmg *= 0.3;
        }
      }

      const dmg = Math.max(2, Math.round(rawDmg));
      enemy.hp -= dmg;
      enemy.hitFlash = 0.16;
      const kAngle = Math.atan2(enemy.y - py, enemy.x - px);
      const knock = enemy.kind === 'demon_king' ? 0.15 : profId === 'blacksmith' || profId === 'hero' ? 0.65 : 0.4;
      enemy.x += Math.cos(kAngle) * knock;
      enemy.y += Math.sin(kAngle) * knock;
      ctx.hitstopTimer = weak || profId === 'blacksmith' ? 0.065 : 0.045;
      ctx.shakeMag = weak || profId === 'blacksmith' || crit > 1 ? 8 : 5;

      ctx.registerComboHit(weak || crit > 1 ? 2 : 1);
      if (weak) soundEngine.playWeaknessCrit();
      else soundEngine.playHit(enemy.hp <= 0);

      ctx.spawnParticles(
        enemy.x * TILE_SIZE + 21,
        enemy.y * TILE_SIZE + 21,
        weak ? '#fde047' : profId === 'blacksmith' ? '#fbbf24' : crit > 1 ? '#e11d48' : '#f43f5e',
        weak ? 14 : 10
      );
      ctx.spawnFloatingText(
        enemy.x * TILE_SIZE + 21,
        enemy.y * TILE_SIZE,
        enemy.shielded ? `WARD -${dmg}` : weak ? `WEAKNESS -${dmg}!` : crit > 1 ? `CRIT -${dmg}!` : `-${dmg}`,
        enemy.shielded ? '#c084fc' : weak || crit > 1 ? '#fde047' : '#fda4af'
      );
      ctx.grantSkillXp('combat', weak ? 10 : 7);

      if (enemy.hp <= 0) {
        ctx.onEnemyDefeated(enemy);
      }
    }
  }
  if (hitAnyEnemy) {
    ctx.emitHud();
    return;
  }

  for (const node of ctx.destructibles) {
    if (node.zone !== ctx.player.zone || node.respawnDay !== 0) continue;
    if (Math.hypot(node.x - hitX, node.y - hitY) < 1.45 || Math.hypot(node.x - px, node.y - py) < 1.5) {
      ctx.strikeDestructible(node);
      return;
    }
  }

  for (const obj of ctx.ambientObjects) {
    if (obj.zone !== ctx.player.zone) continue;
    if (Math.hypot(obj.x - hitX, obj.y - hitY) < 1.35) {
      ctx.reactAmbientObject(obj, 'skill');
    }
  }

  const muzzleX = px + Math.cos(angle) * 0.55;
  const muzzleY = py + Math.sin(angle) * 0.55;
  const muzzlePx = muzzleX * TILE_SIZE + 21;
  const muzzlePy = muzzleY * TILE_SIZE + 21;

  if (profId === 'mage') {
    const hasFocus = ctx.player.focus >= 3;
    if (hasFocus) ctx.player.focus = Math.max(0, ctx.player.focus - 3);
    const boltDmg = Math.round((baseDmg + Math.floor(ctx.player.skills.arcana.level * 1.6)) * (hasFocus ? 1 : 0.55));
    ctx.projectiles.push({
      id: ctx.allocateId(),
      zone: ctx.player.zone,
      kind: 'arcane_bolt',
      x: muzzleX,
      y: muzzleY,
      vx: Math.cos(angle) * 10.5,
      vy: Math.sin(angle) * 10.5,
      damage: boltDmg,
      color: '#60a5fa',
      life: 0.9,
      maxLife: 0.9,
    });
    ctx.spawnParticles(muzzlePx, muzzlePy, '#93c5fd', 6);
    soundEngine.playSpell();
    return;
  }
  if (profId === 'cultivator') {
    const hasFocus = ctx.player.focus >= 3;
    if (hasFocus) ctx.player.focus = Math.max(0, ctx.player.focus - 3);
    const qiDmg = Math.round((baseDmg + ctx.player.qiStage * 2 + Math.floor(ctx.player.skills.cultivation.level * 1.4)) * (hasFocus ? 1 : 0.6));
    ctx.projectiles.push({
      id: ctx.allocateId(),
      zone: ctx.player.zone,
      kind: 'qi_crescent',
      x: muzzleX,
      y: muzzleY,
      vx: Math.cos(angle) * 9.5,
      vy: Math.sin(angle) * 9.5,
      damage: qiDmg,
      color: '#c084fc',
      life: 0.85,
      maxLife: 0.85,
    });
    ctx.spawnParticles(muzzlePx, muzzlePy, '#34d399', 6);
    soundEngine.playSpell();
    return;
  }
  if (profId === 'alchemist') {
    ctx.projectiles.push({
      id: ctx.allocateId(),
      zone: ctx.player.zone,
      kind: 'alchemy_flask',
      x: muzzleX,
      y: muzzleY,
      vx: Math.cos(angle) * 8.2,
      vy: Math.sin(angle) * 8.2,
      damage: baseDmg + Math.floor(ctx.player.skills.alchemy.level * 1.2),
      color: '#22d3ee',
      life: 0.75,
      maxLife: 0.75,
    });
    ctx.spawnParticles(muzzlePx, muzzlePy, '#4ade80', 5);
    soundEngine.playSplash();
    return;
  }
  if (profId === 'rogue') {
    ctx.projectiles.push({
      id: ctx.allocateId(),
      zone: ctx.player.zone,
      kind: 'throwing_knife',
      x: muzzleX,
      y: muzzleY,
      vx: Math.cos(angle) * 13.0,
      vy: Math.sin(angle) * 13.0,
      damage: Math.max(4, baseDmg - 1),
      color: '#f43f5e',
      life: 0.55,
      maxLife: 0.55,
    });
    soundEngine.playSlash();
    return;
  }
  if (profId === 'bard') {
    ctx.projectiles.push({
      id: ctx.allocateId(),
      zone: ctx.player.zone,
      kind: 'sonic_note',
      x: muzzleX,
      y: muzzleY,
      vx: Math.cos(angle) * 7.8,
      vy: Math.sin(angle) * 7.8,
      damage: Math.max(4, baseDmg),
      color: '#f472b6',
      life: 0.85,
      maxLife: 0.85,
    });
    ctx.spawnParticles(muzzlePx, muzzlePy, '#fde047', 4);
    soundEngine.playLevelUp();
    return;
  }

  const prof = getProfessionById(profId);
  ctx.spawnParticles(
    hitX * TILE_SIZE + 21,
    hitY * TILE_SIZE + 21,
    profId === 'fisher' ? '#38bdf8' : profId === 'blacksmith' ? '#fbbf24' : prof.accentColor,
    4
  );
  soundEngine.playSlash();
}

export function spawnMonsterFromDef(
  ctx: EngineContext,
  def: BestiaryDef,
  zone: ZoneId,
  x: number,
  y: number,
  idPrefix = 'enemy'
) {
  const phaseMult = 1 + (ctx.world.phase - 1) * 0.22;
  const danger = getMineDangerScale(getMineDepth(zone));
  const scaledHp = Math.round(def.baseHp * phaseMult * danger.hp);
  const scaledDmg = Math.round(def.baseDmg * (1 + (ctx.world.phase - 1) * 0.15) * danger.damage);

  ctx.enemies.push({
    id: `${idPrefix}_${ctx.allocateId()}`,
    bestiaryId: def.id,
    zone,
    kind: def.kind,
    name: def.name,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: scaledHp,
    maxHp: scaledHp,
    damage: scaledDmg,
    speed: def.baseSpeed * 0.85,
    color: def.color,
    accentColor: def.accentColor,
    state: 'patrol',
    stateTimer: 1 + Math.random() * 1.8,
    hitFlash: 0,
    attackAngle: 0,
    bossPhase: 1,
    bossActionTimer: 2.2,
    shielded: false,
    shieldHitsRemaining: 0,
    isMiniBoss: def.isMiniBoss,
    abilityKind: def.abilityKind,
  });
}

export function spawnEnemiesForPhase(ctx: EngineContext, phase: InvasionPhase) {
  const forestPool = pickMonsterPoolForZone('forest', phase, ctx.world.hour, ctx.world.weather);
  const minePool = pickMonsterPoolForZone('mine', phase, ctx.world.hour, ctx.world.weather);
  const towerPool = pickMonsterPoolForZone('tower', phase, ctx.world.hour, ctx.world.weather);
  const deepMinePool = pickMonsterPoolForZone('deep_mine', phase, ctx.world.hour, ctx.world.weather);
  const battlefieldPool = pickMonsterPoolForZone('battlefield', phase, ctx.world.hour, ctx.world.weather);

  const pickFrom = (pool: BestiaryDef[], idx: number) => pool[idx % pool.length] || getBestiaryDef('imp');

  ctx.spawnMonsterFromDef(pickFrom(forestPool, 0), 'forest', 16, 12);
  ctx.spawnMonsterFromDef(pickFrom(forestPool, 1), 'forest', 24, 11);
  ctx.spawnMonsterFromDef(pickFrom(minePool, 0), 'mine', 16, 10);
  ctx.spawnMonsterFromDef(pickFrom(minePool, 1), 'mine', 20, 5);

  if (phase >= 2) {
    ctx.spawnMonsterFromDef(pickFrom(towerPool, 0), 'tower', 14, 15);
  }
  if (phase >= 2 && ctx.world.discoveredZones.includes('deep_mine')) {
    ctx.spawnMonsterFromDef(pickFrom(deepMinePool, 0), 'deep_mine', 18, 16);
  }
  if (phase >= 3) {
    ctx.spawnMonsterFromDef(getBestiaryDef('demon_vanguard'), 'forest', 28, 12);
    if (ctx.world.discoveredZones.includes('battlefield')) {
      ctx.spawnMonsterFromDef(pickFrom(battlefieldPool, 0), 'battlefield', 20, 13);
    }
  }
  if (phase >= 4) {
    ctx.spawnMonsterFromDef(getBestiaryDef('siege_colossus'), 'plaza', 29, 13);
  }

  ensureRegionalMiniBosses(ctx);
}

export function ensureRegionalMiniBosses(ctx: EngineContext) {
  const maybeSpawnMini = (id: string, zone: ZoneId, x: number, y: number) => {
    if (!ctx.enemies.some((e) => e.bestiaryId === id && e.zone === zone && e.hp > 0)) {
      ctx.spawnMonsterFromDef(getBestiaryDef(id), zone, x, y, 'miniboss');
    }
  };
  maybeSpawnMini('gnarlheart_patriarch', 'forest', 23, 15);
  maybeSpawnMini('obsidian_colossus', 'mine', 15, 5);
  if (ctx.world.phase >= 2) {
    maybeSpawnMini('void_harpy_matriarch', 'tower', 12, 10);
    maybeSpawnMini('abyssal_leviathan', 'forest', 16, 17);
  }
  if (ctx.world.phase >= 3 && ctx.world.discoveredZones.includes('deep_mine')) {
    maybeSpawnMini('void_driller', 'deep_mine', 18, 14);
  }
  if (ctx.world.phase >= 3 && ctx.world.discoveredZones.includes('battlefield')) {
    maybeSpawnMini('battlefield_commander', 'battlefield', 22, 13);
  }
}

export function spawnEnemyNear(
  ctx: EngineContext,
  kind: EnemyKind,
  zone: ZoneId,
  x: number,
  y: number
) {
  const def = getBestiaryDef(kind);
  ctx.spawnMonsterFromDef(def, zone, x, y);
}

export function fireEnemyProjectile(
  ctx: EngineContext,
  enemy: EnemyEntity,
  angle: number,
  kind: ProjectileEntity['kind'],
  speed = 6.2,
  dmgScale = 0.85
) {
  const color =
    kind === 'enemy_fireball' ? '#fb923c' :
    kind === 'enemy_spore' ? '#a3e635' :
    kind === 'enemy_tidal' ? '#22d3ee' : '#e879f9';
  ctx.projectiles.push({
    id: ctx.allocateId(),
    zone: enemy.zone,
    kind,
    isEnemy: true,
    x: enemy.x,
    y: enemy.y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    damage: Math.max(4, Math.round(enemy.damage * dmgScale)),
    color,
    life: 2.1,
    maxLife: 2.1,
  });
}

export function updateEnemies(ctx: EngineContext, dt: number) {
  const disguiseFactor = ctx.player.equippedOutfitId === 'demon_disguise' ? 0.45 : 1.0;
  const aggroRange = (ctx.player.isStealthed ? 2.2 : 6.5) * disguiseFactor;

  for (const e of ctx.enemies) {
    if (e.zone !== ctx.player.zone || e.hp <= 0) continue;
    if (e.hitFlash > 0) e.hitFlash -= dt;
    if (e.slowTimer && e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
    if (e.vulnerableTimer && e.vulnerableTimer > 0) {
      e.vulnerableTimer = Math.max(0, e.vulnerableTimer - dt);
    }
    if (e.burnTimer && e.burnTimer > 0) {
      e.burnTimer = Math.max(0, e.burnTimer - dt);
      e.burnTickTimer = (e.burnTickTimer ?? 1) - dt;
      if (e.burnTickTimer <= 0) {
        e.burnTickTimer = 1;
        const burnDmg = Math.max(2, 3 + ctx.player.skills.arcana.level);
        e.hp -= burnDmg;
        ctx.spawnFloatingText(
          e.x * TILE_SIZE + 21,
          e.y * TILE_SIZE - 6,
          `BURN -${burnDmg}`,
          '#fb923c'
        );
        if (e.hp <= 0) {
          ctx.onEnemyDefeated(e);
          continue;
        }
      }
    }

    const dx = ctx.player.x - e.x;
    const dy = ctx.player.y - e.y;
    const dist = Math.hypot(dx, dy);
    const baseAngle = Math.atan2(dy, dx);

    if (e.kind === 'demon_king') {
      const hpRatio = e.hp / e.maxHp;
      if ((e.bossPhase ?? 1) === 1 && hpRatio <= 0.66) {
        e.bossPhase = 2;
        e.shielded = true;
        e.shieldHitsRemaining = 3;
        ctx.spawnFloatingText(e.x * TILE_SIZE + 21, e.y * TILE_SIZE - 22, 'ECLIPSE SHIELD!', '#c084fc');
        ctx.pushToast('Malakor raises an Eclipse Shield & summons Ash Imps! Strike 3x or break with Weakness.', 'danger');
        const addsAlive = ctx.enemies.filter((o) => o.zone === 'forest' && o.kind === 'imp' && o.hp > 0).length;
        if (addsAlive < 2) {
          ctx.spawnMonsterFromDef(getBestiaryDef('imp'), 'forest', 28, 10, 'summon');
          ctx.spawnMonsterFromDef(getBestiaryDef('imp'), 'forest', 28, 14, 'summon');
        }
        for (let k = -2; k <= 2; k++) {
          ctx.fireEnemyProjectile(e, baseAngle + k * 0.34, 'enemy_fireball', 6.4, 0.85);
        }
      } else if ((e.bossPhase ?? 1) === 2 && hpRatio <= 0.33) {
        e.bossPhase = 3;
        e.shielded = false;
        const blinkSpots = [
          { x: 27, y: 12 },
          { x: 31, y: 10 },
          { x: 31, y: 14 },
        ];
        const spot = blinkSpots[Math.floor(Math.random() * blinkSpots.length)];
        if (ctx.isPositionWalkable('forest', spot.x, spot.y)) {
          e.x = spot.x;
          e.y = spot.y;
        }
        for (let k = 0; k < 6; k++) {
          ctx.fireEnemyProjectile(e, (Math.PI * 2 * k) / 6, 'enemy_voidbolt', 6.8, 0.9);
        }
        e.state = 'recover';
        e.stateTimer = 1.25;
        ctx.spawnFloatingText(e.x * TILE_SIZE + 21, e.y * TILE_SIZE - 24, 'PHASE 3: ECLIPSE FURY!', '#fbbf24');
        ctx.pushToast('Malakor blinks & unleashes Void Spirals—dodge with [Shift] and punish his recovery!', 'warn');
      }
    } else if (e.bestiaryId === 'obsidian_colossus' && !e.shielded && e.bossPhase !== 2 && e.hp <= e.maxHp * 0.5) {
      e.bossPhase = 2;
      e.shielded = true;
      e.shieldHitsRemaining = 3;
      ctx.spawnFloatingText(e.x * TILE_SIZE + 21, e.y * TILE_SIZE - 18, 'OBSIDIAN GUARD!', '#c084fc');
    }

    if (e.state === 'patrol') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        const ang = Math.random() * Math.PI * 2;
        e.vx = Math.cos(ang) * 0.8;
        e.vy = Math.sin(ang) * 0.8;
        e.stateTimer = 1.2 + Math.random() * 1.5;
      }
      const nx = e.x + e.vx * dt;
      const ny = e.y + e.vy * dt;
      if (ctx.isPositionWalkable(e.zone, nx, ny)) {
        e.x = nx;
        e.y = ny;
      }
      if (dist < aggroRange) {
        e.state = 'chase';
        ctx.recordEnemyEncounter(e);
      }
    } else if (e.state === 'chase') {
      if (dist > aggroRange * 1.5 && e.kind !== 'demon_king' && !e.isMiniBoss) {
        e.state = 'patrol';
        continue;
      }

      if (e.abilityKind === 'bolt' || e.kind === 'demon_king' || e.isMiniBoss) {
        e.bossActionTimer = (e.bossActionTimer ?? 2.2) - dt;
        if (e.bossActionTimer <= 0 && dist < 8.5 && dist > 1.8) {
          e.bossActionTimer =
            e.kind === 'demon_king'
              ? (e.bossPhase ?? 1) >= 3 ? 1.8 : 2.5
              : e.isMiniBoss ? 2.6 : 3.2;
          const shotKind: ProjectileEntity['kind'] =
            e.kind === 'sea_serpent' ? 'enemy_tidal' :
            e.kind === 'corrupted_ent' || e.kind === 'plague_shade' ? 'enemy_spore' :
            e.kind === 'harpy_drake' || e.kind === 'demon_king' ? 'enemy_voidbolt' : 'enemy_fireball';
          if (e.kind === 'demon_king') {
            for (let k = -1; k <= 1; k++) {
              ctx.fireEnemyProjectile(e, baseAngle + k * 0.28, 'enemy_fireball', 6.3, 0.8);
            }
          } else if (e.isMiniBoss) {
            ctx.fireEnemyProjectile(e, baseAngle - 0.2, shotKind, 5.8, 0.78);
            ctx.fireEnemyProjectile(e, baseAngle + 0.2, shotKind, 5.8, 0.78);
          } else {
            ctx.fireEnemyProjectile(e, baseAngle, shotKind, 5.2, 0.72);
          }
        }
      }

      const engageDist = e.kind === 'abyss_golem' || e.kind === 'war_colossus' || e.kind === 'demon_king' ? 1.55 : 1.25;
      if (dist < engageDist) {
        e.state = 'windup';
        e.stateTimer =
          e.abilityKind === 'dash' ? 0.42 :
          e.abilityKind === 'slam' ? 0.72 :
          e.kind === 'demon_king' ? 0.62 : 0.55;
        e.attackAngle = baseAngle;
      } else {
        const rushBoost = e.abilityKind === 'dash' ? 1.15 : 1.0;
        const slowFactor = e.slowTimer && e.slowTimer > 0 ? 0.55 : 1;
        const nx = e.x + (dx / dist) * e.speed * rushBoost * slowFactor * dt;
        const ny = e.y + (dy / dist) * e.speed * rushBoost * slowFactor * dt;
        if (ctx.isPositionWalkable(e.zone, nx, e.y)) e.x = nx;
        if (ctx.isPositionWalkable(e.zone, e.x, ny)) e.y = ny;
      }
    } else if (e.state === 'windup') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        const hitRadius = e.abilityKind === 'slam' || e.kind === 'demon_king' ? 2.05 : 1.6;
        if (e.abilityKind === 'slam' || e.kind === 'demon_king') {
          ctx.spawnParticles(e.x * TILE_SIZE + 21, e.y * TILE_SIZE + 21, e.color, 14);
        }
        if (dist < hitRadius && ctx.player.invulnTimer <= 0) {
          // A guard in the raider's face blunts the blow meant for you.
          const guarded = ctx.npcs.some(
            (n) =>
              n.zone === e.zone &&
              n.status !== 'dead' &&
              n.reaction === 'guard' &&
              Math.hypot(n.x - e.x, n.y - e.y) < 2.3
          );
          ctx.damagePlayer(guarded ? Math.round(e.damage * 0.65) : e.damage, e.name);
        }
        // Guards and healers who stepped into reach take the blow too.
        NpcScheduleSystem.damageReactingNpcs(ctx, e, hitRadius);
        e.state = 'recover';
        e.stateTimer = e.abilityKind === 'dash' ? 0.55 : e.abilityKind === 'slam' ? 0.9 : 0.7;
      }
    } else if (e.state === 'recover') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) e.state = 'chase';
    }
  }
}

export function updateProjectiles(ctx: EngineContext, dt: number) {
  for (let i = ctx.projectiles.length - 1; i >= 0; i--) {
    const p = ctx.projectiles[i];
    p.life -= dt;
    if (p.life <= 0 || p.zone !== ctx.player.zone) {
      ctx.projectiles.splice(i, 1);
      continue;
    }

    const nx = p.x + p.vx * dt;
    const ny = p.y + p.vy * dt;

    if (!ctx.isPositionWalkable(p.zone, nx, ny)) {
      ctx.spawnParticles(p.x * TILE_SIZE + 21, p.y * TILE_SIZE + 21, p.color, 6);
      ctx.projectiles.splice(i, 1);
      continue;
    }

    p.x = nx;
    p.y = ny;

    if (Math.random() < 0.45) {
      ctx.particles.push({
        x: p.x * TILE_SIZE + 21,
        y: p.y * TILE_SIZE + 21,
        vx: (Math.random() - 0.5) * 18,
        vy: (Math.random() - 0.5) * 18,
        size: 3,
        color: p.color,
        life: 0.22,
        maxLife: 0.22,
      });
    }

    if (p.isEnemy) {
      if (Math.hypot(ctx.player.x - p.x, ctx.player.y - p.y) < 0.72) {
        if (ctx.player.invulnTimer <= 0) {
          const label =
            p.kind === 'enemy_fireball' ? 'Crimson Fireball' :
            p.kind === 'enemy_spore' ? 'Blight Spore' :
            p.kind === 'enemy_tidal' ? 'Tidal Bolt' : 'Void Bolt';
          ctx.damagePlayer(p.damage, label);
        }
        ctx.spawnParticles(p.x * TILE_SIZE + 21, p.y * TILE_SIZE + 21, p.color, 8);
        ctx.projectiles.splice(i, 1);
      }
      continue;
    }

    for (const obj of ctx.ambientObjects) {
      if (obj.zone === p.zone && Math.hypot(obj.x - p.x, obj.y - p.y) < 0.95 && obj.resonanceTimer <= 0.4) {
        ctx.reactAmbientObject(obj, 'skill');
      }
    }

    let hit = false;
    for (const e of ctx.enemies) {
      if (e.zone !== p.zone || e.hp <= 0) continue;
      if (Math.hypot(e.x - p.x, e.y - p.y) < 0.95) {
        hit = true;
        const comboMult = ctx.getComboBonuses().dmgMult;
        const isSplash = p.kind === 'alchemy_flask' || p.kind === 'qi_crescent';
        let anyWeak = false;
        const applyProjHit = (target: EnemyEntity, mult = 1) => {
          ctx.recordEnemyEncounter(target);
          const weak = isWeaknessHit(target.bestiaryId || target.kind, ctx.player.professionId, ctx.player.equippedWeaponId);
          if (weak) anyWeak = true;
          let raw =
            p.damage *
            comboMult *
            (weak ? 1.55 : 1) *
            mult *
            (target.vulnerableTimer && target.vulnerableTimer > 0 ? 1.25 : 1);
          if (target.shielded) {
            target.shieldHitsRemaining = Math.max(0, (target.shieldHitsRemaining ?? 3) - (weak ? 2 : 1));
            if (target.shieldHitsRemaining <= 0) {
              target.shielded = false;
              ctx.spawnFloatingText(target.x * TILE_SIZE + 21, target.y * TILE_SIZE - 16, 'BARRIER SHATTERED!', '#fde047');
            } else {
              raw *= 0.3;
            }
          }
          const finalDmg = Math.max(2, Math.round(raw));
          target.hp -= finalDmg;
          target.hitFlash = 0.16;
          if (p.status === 'burn') {
            target.burnTimer = Math.max(target.burnTimer || 0, p.statusDuration || 3);
            target.burnTickTimer = Math.min(target.burnTickTimer ?? 1, 0.5);
          } else if (p.status === 'slow') {
            target.slowTimer = Math.max(target.slowTimer || 0, p.statusDuration || 3);
          } else if (p.status === 'vulnerable') {
            target.vulnerableTimer = Math.max(target.vulnerableTimer || 0, p.statusDuration || 3);
          }
          ctx.spawnFloatingText(target.x * TILE_SIZE + 21, target.y * TILE_SIZE, weak ? `WEAKNESS -${finalDmg}!` : `-${finalDmg}`, weak ? '#fde047' : p.color);
          if (target.hp <= 0) ctx.onEnemyDefeated(target);
        };

        if (isSplash) {
          for (const other of ctx.enemies) {
            if (other.zone === p.zone && other.hp > 0 && Math.hypot(other.x - p.x, other.y - p.y) < 2.1) {
              applyProjHit(other, 0.95);
            }
          }
        } else {
          applyProjHit(e, 1);
        }

        ctx.registerComboHit(anyWeak ? 2 : 1);
        if (anyWeak) soundEngine.playWeaknessCrit();
        else soundEngine.playHit(e.hp <= 0);
        ctx.shakeMag = anyWeak ? 6 : 4;
        ctx.spawnParticles(p.x * TILE_SIZE + 21, p.y * TILE_SIZE + 21, anyWeak ? '#fde047' : p.color, anyWeak ? 14 : 10);
        ctx.grantSkillXp(
          p.kind === 'arcane_bolt' ? 'arcana' :
          p.kind === 'qi_crescent' ? 'cultivation' :
          p.kind === 'alchemy_flask' ? 'alchemy' :
          p.kind === 'sonic_note' ? 'lore' : 'combat',
          anyWeak ? 10 : 7
        );
        ctx.emitHud();
        break;
      }
    }

    if (hit) {
      ctx.projectiles.splice(i, 1);
    }
  }
}

export function damagePlayer(ctx: EngineContext, rawDmg: number, sourceName: string) {
  const outfitDef = getItem(ctx.player.equippedOutfitId).defenseBonus || 0;
  const buffDef = ctx.player.activeBuff ? ctx.player.activeBuff.defenseBonus : 0;
  const squadMods = ctx.getActiveSoldierSquadModifiers();
  let finalDmg = Math.max(
    1,
    rawDmg - Math.floor((outfitDef + buffDef + ctx.legacyBonuses.bonusDefense + squadMods.defBonus) * 0.6)
  );

  if (ctx.player.spellShield > 0) {
    const absorbed = Math.min(ctx.player.spellShield, finalDmg);
    ctx.player.spellShield -= absorbed;
    finalDmg -= absorbed;
    ctx.spawnFloatingText(
      ctx.player.x * TILE_SIZE + 21,
      ctx.player.y * TILE_SIZE - 18,
      `WARD -${absorbed}`,
      '#38bdf8'
    );
  }
  if (rawDmg > 0) {
    ctx.player.hp = Math.max(0, ctx.player.hp - finalDmg);
    ctx.player.invulnTimer = 0.65;
    ctx.player.hitFlash = 0.18;
    ctx.shakeMag = 8;
    if (ctx.comboCount > 0) {
      ctx.comboCount = Math.floor(ctx.comboCount / 2);
      if (ctx.comboCount === 0) ctx.comboTimer = 0;
    }
    if (ctx.player.professionId === 'soldier') {
      const traumaGain = Math.max(1, Math.round(6 * (1 - squadMods.traumaMitigation)));
      ctx.player.trauma = Math.min(100, ctx.player.trauma + traumaGain);
      if (ctx.world.soldierSquad) {
        ctx.world.soldierSquad.readiness = Math.max(0, ctx.world.soldierSquad.readiness - 3);
      }
    }

    soundEngine.playHit(true);
    ctx.spawnFloatingText(ctx.player.x * TILE_SIZE + 21, ctx.player.y * TILE_SIZE - 8, `-${finalDmg}`, '#fb7185');
    NpcScheduleSystem.alertGuardsToPlayerThreat(ctx);
  }

  if (ctx.player.hp <= 0) {
    ctx.commitFallenLegacy('FALLEN', `Defeated by ${sourceName} on Day ${ctx.world.day}.`);
  }
  ctx.emitHud();
}

export function onEnemyDefeated(ctx: EngineContext, enemy: EnemyEntity) {
  // The bottom-of-the-mine warden is a depth-gated landmark fight: beating it
  // banks the expedition reward and opens the lift shortcut.
  if (enemy.zone === 'deep_mine' && enemy.isMiniBoss) {
    const state = ensureMineDungeonState(ctx);
    if (!state.bossDefeated) {
      state.bossDefeated = true;
      state.shortcutUnlocked = true;
      ctx.addItem('abyssal_ore', 3);
      ctx.pushToast(
        'The Void Driller collapses. 3x Abyssal Ore recovered — the expedition lift is now open.',
        'good'
      );
      ctx.saveActiveRun();
    }
  }

  const bId = enemy.bestiaryId || enemy.kind;
  const res = logBestiaryEvent(ctx.legacy, bId, ctx.world.day, true);
  ctx.legacy = res.next;

  ctx.world.demonsSlainThisRun += 1;
  const squadMods = ctx.getActiveSoldierSquadModifiers();
  const wedgeBonusTrim =
    ctx.player.professionId === 'soldier' && ctx.world.soldierSquad?.formation === 'wedge'
      ? (enemy.isMiniBoss ? 1 : 0.5)
      : 0;
  ctx.world.demonThreat = Math.max(
    0,
    Number((ctx.world.demonThreat - ((enemy.isMiniBoss ? 8 : 4) + wedgeBonusTrim)).toFixed(1))
  );
  if (ctx.player.professionId === 'soldier' && squadMods.killTraumaHeal > 0) {
    ctx.player.trauma = Math.max(0, ctx.player.trauma - squadMods.killTraumaHeal);
  }
  const killXp =
    enemy.kind === 'demon_king' ? 120 :
    enemy.isMiniBoss ? 55 :
    enemy.kind === 'demon_vanguard' || enemy.kind === 'war_colossus' ? 36 :
    enemy.kind === 'abyss_golem' ? 28 :
    enemy.kind === 'corrupted_ent' || enemy.kind === 'shadow_stalker' ? 22 : 14;
  ctx.grantSkillXp('combat', killXp);
  soundEngine.playCoin();

  const goldReward =
    enemy.kind === 'demon_king' ? 300 :
    enemy.isMiniBoss ? 90 :
    enemy.kind === 'demon_vanguard' || enemy.kind === 'war_colossus' ? 38 :
    enemy.kind === 'abyss_golem' ? 28 : 18;
  ctx.spawnLootDrop(enemy.zone, enemy.x - 0.25, enemy.y, 'gold', undefined, goldReward, '#fde047', `+${goldReward}g`);
  ctx.spawnLootDrop(
    enemy.zone,
    enemy.x + 0.25,
    enemy.y,
    'item',
    'demon_ichor',
    enemy.kind === 'demon_king' ? 5 : enemy.isMiniBoss ? 2 : 1,
    '#e879f9',
    'Demon Essence'
  );
  if (bId === 'abyssal_leviathan') {
    ctx.spawnLootDrop(enemy.zone, enemy.x, enemy.y + 0.25, 'item', 'sleepless_fish', 1, '#38bdf8', 'Leviathan-Fry');
  } else if (enemy.kind === 'corrupted_ent') {
    ctx.spawnLootDrop(enemy.zone, enemy.x, enemy.y + 0.25, 'item', 'spirit_wood', enemy.isMiniBoss ? 2 : 1, '#34d399', 'Spirit Wood');
  } else if (enemy.kind === 'abyss_golem' || enemy.kind === 'war_colossus') {
    ctx.spawnLootDrop(enemy.zone, enemy.x, enemy.y + 0.25, 'item', 'abyssal_ore', enemy.isMiniBoss ? 2 : 1, '#818cf8', 'Abyssal Ore');
  } else if (enemy.kind === 'shadow_stalker' || enemy.kind === 'harpy_drake') {
    ctx.spawnLootDrop(enemy.zone, enemy.x, enemy.y + 0.25, 'item', 'mana_crystal', enemy.isMiniBoss ? 2 : 1, '#60a5fa', 'Mana Shard');
  } else if (enemy.kind === 'plague_shade') {
    ctx.spawnLootDrop(enemy.zone, enemy.x, enemy.y + 0.25, 'item', 'wild_herb', 1, '#2dd4bf', 'Moonleaf Herb');
  } else if (enemy.kind === 'sea_serpent') {
    ctx.spawnLootDrop(enemy.zone, enemy.x, enemy.y + 0.25, 'item', 'river_fish', 1, '#38bdf8', 'Silver Perch');
  }

  if (enemy.id.startsWith('incursion_')) {
    const aliveRaiders = ctx.enemies.filter((e) => e.id.startsWith('incursion_') && e.hp > 0).length;
    ctx.world.incursionEnemiesRemaining = aliveRaiders;
    if (aliveRaiders === 0) {
      ctx.player.gold += 45;
      ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 8);
      ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 6);
      ctx.addItem(ctx.world.phase >= 3 ? 'abyssal_ore' : 'spirit_wood', 1);
      ctx.grantQuestXp(35, 'Incursion Repelled');
      soundEngine.playLevelUp();
      ctx.syncNPCSchedules(false);
      ctx.pushToast('Demon Incursion Repelled! (+45g, +35 Quest XP, +8 Army, +6 Morale)', 'good');
    } else {
      ctx.pushToast(`Raider defeated! ${aliveRaiders} incursion fiends left.`, 'warn');
    }
  } else {
    if (enemy.isMiniBoss) {
      ctx.grantQuestXp(40, `${enemy.name} Slain`);
      ctx.pushToast(`MINI-BOSS DEFEATED · ${enemy.name}! (+40 Quest XP & Rare Relics)`, 'good');
    } else {
      if (enemy.kind === 'demon_vanguard' || enemy.kind === 'war_colossus') {
        ctx.grantQuestXp(25, 'Vanguard Slain');
      }
      ctx.pushToast(`Defeated ${enemy.name}! Collect drops & Bestiary updated.`, 'good');
    }
  }

  if (enemy.kind === 'demon_king') {
    ctx.world.demonKingDefeated = true;
    ctx.grantQuestXp(100, 'Demon King Slain');
    ctx.syncActGoals();
    if (
      ctx.player.professionId === 'hero' &&
      !ctx.world.climaxCompletedThisRun &&
      ctx.getJobClimaxStatus().allMet
    ) {
      ctx.attemptJobClimax();
    }
    ctx.commitVictoryLegacy(
      'VICTORY_SLAYER',
      `On Day ${ctx.world.day}, you shattered Malakor at the Frontier Gate and saved Walls of Hope!`
    );
    return;
  }
  ctx.syncActGoals();
}

export function performDash(ctx: EngineContext) {
  if (!ctx.player || ctx.world.runEnded) return;
  if (ctx.dashCooldown > 0 || ctx.dashTimer > 0) return;

  const freeDash = ctx.comboCount >= 6;
  if (!ctx.consumeActionEffort(freeDash ? 2 : 7, 4, 'dash')) {
    return;
  }

  let dx = 0;
  let dy = 0;
  if (ctx.heldKeys.has('w') || ctx.heldKeys.has('arrowup')) dy -= 1;
  if (ctx.heldKeys.has('s') || ctx.heldKeys.has('arrowdown')) dy += 1;
  if (ctx.heldKeys.has('a') || ctx.heldKeys.has('arrowleft')) dx -= 1;
  if (ctx.heldKeys.has('d') || ctx.heldKeys.has('arrowright')) dx += 1;

  if (dx === 0 && dy === 0) {
    if (ctx.player.facing === 'right') dx = 1;
    else if (ctx.player.facing === 'left') dx = -1;
    else if (ctx.player.facing === 'up') dy = -1;
    else dy = 1;
  } else {
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
  }

  const dashSpeed = 15.5;
  ctx.dashVx = dx * dashSpeed;
  ctx.dashVy = dy * dashSpeed;
  ctx.dashTimer = 0.16;
  ctx.dashCooldown = (freeDash ? 0.55 : 0.85) * ctx.legacyBonuses.dashCooldownMult;
  ctx.dashGhostAccum = 0;
  ctx.player.invulnTimer = Math.max(ctx.player.invulnTimer, 0.28);

  soundEngine.playDash();
  ctx.spawnParticles(ctx.player.x * TILE_SIZE + 21, ctx.player.y * TILE_SIZE + 24, '#e2e8f0', 7);
  ctx.emitHud();
}

export function registerComboHit(ctx: EngineContext, steps = 1) {
  ctx.comboCount += steps;
  ctx.comboTimer = ctx.comboMaxTimer + ctx.legacyBonuses.bonusComboWindowSec;
  soundEngine.playComboChime(ctx.comboCount);

  if (ctx.comboCount >= 12) {
    ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 2);
    if (ctx.comboCount % 3 === 0 && (ctx.player.cheatCooldownSec ?? 0) > 0) {
      ctx.player.cheatCooldownSec = Math.max(0, (ctx.player.cheatCooldownSec ?? 0) - 2);
      ctx.spawnFloatingText(ctx.player.x * TILE_SIZE + 21, ctx.player.y * TILE_SIZE - 20, 'SKILL CD -2S!', '#fde047');
    }
  } else if (ctx.comboCount >= 6 && ctx.comboCount % 4 === 0 && (ctx.player.cheatCooldownSec ?? 0) > 0) {
    ctx.player.cheatCooldownSec = Math.max(0, (ctx.player.cheatCooldownSec ?? 0) - 1.5);
    ctx.spawnFloatingText(ctx.player.x * TILE_SIZE + 21, ctx.player.y * TILE_SIZE - 20, 'SKILL CD -1.5S!', '#fb923c');
  }
}

export function getComboBonuses(comboCount: number): ComboBonuses {
  if (comboCount >= 12) {
    return {
      tier: 'Master Flow',
      speedMult: 1.28,
      dmgMult: 1.35,
      xpMult: 1.35,
      summary: '+28% Spd · +35% Pwr · Free Dash · -CD',
    };
  }
  if (comboCount >= 6) {
    return {
      tier: 'Fierce Tempo',
      speedMult: 1.18,
      dmgMult: 1.22,
      xpMult: 1.22,
      summary: '+18% Spd · +22% Pwr · Free Dash',
    };
  }
  if (comboCount >= 3) {
    return {
      tier: 'Warmed Up',
      speedMult: 1.08,
      dmgMult: 1.1,
      xpMult: 1.1,
      summary: '+8% Spd · +10% Pwr',
    };
  }
  return {
    tier: 'Chain Started',
    speedMult: 1.0,
    dmgMult: 1.0,
    xpMult: 1.0,
    summary: 'Chain 3+ hits for buffs',
  };
}

export function recordEnemyEncounter(ctx: EngineContext, enemy: EnemyEntity) {
  if (ctx.encounteredInSession.has(enemy.id)) return;
  ctx.encounteredInSession.add(enemy.id);
  const bId = enemy.bestiaryId || enemy.kind;
  const res = logBestiaryEvent(ctx.legacy, bId, ctx.world.day, false);
  ctx.legacy = res.next;
  if (res.isNewDiscovery) {
    ctx.pushToast(`Bestiary Discovered: ${enemy.name}! Press [J] to inspect.`, 'good');
  }
}

export function spawnLootDrop(
  ctx: EngineContext,
  zone: ZoneId,
  x: number,
  y: number,
  kind: 'gold' | 'item',
  itemId: string | undefined,
  qty: number,
  color: string,
  label: string
) {
  ctx.lootDrops.push({
    id: ctx.allocateId(),
    zone,
    x: Math.max(1.5, Math.min(WORLD_MAPS[zone].width - 2.5, x)),
    y: Math.max(1.5, Math.min(WORLD_MAPS[zone].height - 2.5, y)),
    vz: 45 + Math.random() * 20,
    zOffset: 4,
    kind,
    itemId,
    qty,
    color,
    label,
    age: 0,
  });
}

export function updateLootDrops(ctx: EngineContext, dt: number) {
  for (let i = ctx.lootDrops.length - 1; i >= 0; i--) {
    const d = ctx.lootDrops[i];
    d.age += dt;
    if (d.zOffset > 0 || d.vz > 0) {
      d.zOffset += d.vz * dt;
      d.vz -= 180 * dt;
      if (d.zOffset <= 0) {
        d.zOffset = 0;
        d.vz = 0;
      }
    }
    if (d.zone !== ctx.player.zone) continue;

    const dx = ctx.player.x - d.x;
    const dy = ctx.player.y - d.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 3.2 && d.age > 0.25) {
      const pull = 7.5 * dt;
      d.x += (dx / Math.max(0.01, dist)) * pull;
      d.y += (dy / Math.max(0.01, dist)) * pull;
    }
    if (dist < 0.65 && d.age > 0.25) {
      if (d.kind === 'gold') {
        ctx.player.gold += d.qty;
        soundEngine.playCoin();
      } else if (d.itemId) {
        ctx.addItem(d.itemId, d.qty);
        soundEngine.playCoin();
      }
      ctx.spawnFloatingText(ctx.player.x * TILE_SIZE + 21, ctx.player.y * TILE_SIZE - 14, d.label, d.color);
      ctx.lootDrops.splice(i, 1);
      ctx.emitHud();
    }
  }
}

export function replenishFrontierDemons(ctx: EngineContext, zone: ZoneId) {
  const mineDepth = getMineDepth(zone);
  if (
    zone !== 'forest' &&
    zone !== 'mine' &&
    zone !== 'tower' &&
    zone !== 'harbor' &&
    zone !== 'deep_mine' &&
    zone !== 'battlefield' &&
    mineDepth === 0
  ) {
    return;
  }
  const aliveInZone = ctx.enemies.filter((e) => e.zone === zone && e.hp > 0).length;
  const targetCap =
    mineDepth > 1 ? Math.min(5, 1 + Math.floor(mineDepth / 2) + Math.floor(ctx.world.phase / 2)) :
    zone === 'forest' ? 3 + ctx.world.phase :
    zone === 'mine' ? 2 + Math.floor(ctx.world.phase / 2) :
    zone === 'harbor' ? 2 + Math.floor(ctx.world.phase / 2) :
    zone === 'deep_mine' ? (ctx.world.phase >= 2 ? 2 + Math.floor(ctx.world.phase / 2) : 0) :
    zone === 'battlefield' ? (ctx.world.phase >= 3 ? 2 + Math.floor(ctx.world.phase / 2) : 0) :
    ctx.world.phase >= 2 ? 2 : 0;
  if (aliveInZone >= targetCap) return;

  const floor = getMineFloor(zone);
  const pool = floor
    ? floor.encounterIds.map((id) => getBestiaryDef(id)).filter((def) => def.minPhase <= ctx.world.phase)
    : pickMonsterPoolForZone(zone, ctx.world.phase, ctx.world.hour, ctx.world.weather);
  if (pool.length === 0) return;
  const spawnPts: Partial<Record<ZoneId, Array<{ x: number; y: number }>>> = {
    mine_2: [
      { x: 15, y: 12 },
      { x: 9, y: 10 },
      { x: 21, y: 12 },
      { x: 20, y: 6 },
    ],
    mine_3: [
      { x: 16, y: 6 },
      { x: 10, y: 22 },
      { x: 25, y: 5 },
      { x: 29, y: 20 },
    ],
    mine_4: [
      { x: 15, y: 8 },
      { x: 15, y: 16 },
      { x: 8, y: 11 },
      { x: 25, y: 12 },
    ],
    mine_5: [
      { x: 12, y: 3 },
      { x: 20, y: 8 },
      { x: 12, y: 13 },
      { x: 20, y: 23 },
    ],
    forest: [
      { x: 14, y: 12 },
      { x: 24, y: 10 },
      { x: 26, y: 14 },
      { x: 16, y: 17 },
    ],
    mine: [
      { x: 16, y: 10 },
      { x: 20, y: 6 },
      { x: 12, y: 16 },
    ],
    tower: [
      { x: 14, y: 15 },
      { x: 8, y: 14 },
    ],
    harbor: [
      { x: 8, y: 14 },
      { x: 25, y: 14 },
      { x: 16, y: 16 },
    ],
    deep_mine: [
      { x: 8, y: 14 },
      { x: 27, y: 14 },
      { x: 18, y: 18 },
    ],
    battlefield: [
      { x: 7, y: 19 },
      { x: 20, y: 13 },
      { x: 33, y: 19 },
    ],
  };
  const pts = spawnPts[zone];
  if (!pts) return;
  const needed = targetCap - aliveInZone;
  for (let i = 0; i < needed; i++) {
    const def = pool[Math.floor(Math.random() * pool.length)];
    const pt = pts[i % pts.length];
    if (def) {
      ctx.spawnMonsterFromDef(
        def,
        zone,
        pt.x + (Math.random() - 0.5) * 1.4,
        pt.y + (Math.random() - 0.5) * 1.4
      );
    }
  }
  ensureRegionalMiniBosses(ctx);
}
