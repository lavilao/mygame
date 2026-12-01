import { soundEngine } from '../../audio/soundEngine';
import {
  getPairFamilyLabel,
  getRuneDef,
  getRuneFamily,
  getRunePairKey,
  getRuneResonance,
  getRuneResonanceById,
  RUNES,
} from '../../data/runes';
import {
  applyExperimentToKnowledge,
  estimateExperimentStability,
  getExperimentCost,
  getKnownSpellIds,
  getPairKnowledge,
  getSpellQuality,
  resolveRuneExperiment,
  spendRuneInsight as spendInsightOnRunes,
  type RuneInsightSpend,
} from '../../systems/runeExperimentation';
import {
  EnemyEntity,
  ExperimentMode,
  RuneExperimentResult,
  RuneId,
  RuneResonance,
} from '../../types';
import { TILE_SIZE } from '../worldRenderer';
import { EngineContext } from './EngineContext';

const RUNE_NAME_MAP: Record<string, RuneId> = {
  fire: 'fire',
  water: 'water',
  earth: 'earth',
  air: 'air',
  life: 'life',
  death: 'death',
  time: 'time',
  spirit: 'spirit',
};

function parseRuneInput(name: string): RuneId | null {
  return RUNE_NAME_MAP[name.trim().toLowerCase()] ?? null;
}

export function synthesizeRuneSpell(
  ctx: EngineContext,
  runes: [string, string]
): { ok: boolean; spell?: string; message: string } {
  if (runes.length < 2 || ctx.getItemCount('mana_crystal') < 1 || ctx.player.focus < 12) {
    return { ok: false, message: 'Need 2 runes, Mana Shard x1, and 12 Focus.' };
  }
  if (!ctx.consumeActionEffort(4, 4, 'synthesize runes')) {
    return { ok: false, message: 'Too exhausted to channel runes.' };
  }
  ctx.removeItem('mana_crystal', 1);
  ctx.player.focus = Math.max(0, ctx.player.focus - 12);

  const a = parseRuneInput(runes[0]);
  const b = parseRuneInput(runes[1]);
  let spell = 'Arcane Pulse';

  if (a && b) {
    const resonance = getRuneResonance(a, b);
    spell = resonance.name;
    const key = getRunePairKey(a, b);
    if (ctx.player.runeKnowledge?.pairs[key] && !ctx.player.runeKnowledge.pairs[key].spellId) {
      ctx.player.runeKnowledge.pairs[key] = {
        ...ctx.player.runeKnowledge.pairs[key],
        state: 'tested',
        bestOutcome: 'clean',
        mastery: Math.max(1, ctx.player.runeKnowledge.pairs[key].mastery),
        spellId: resonance.id,
        notes: [
          ...ctx.player.runeKnowledge.pairs[key].notes,
          `Synthesized ${resonance.name} at the altar.`,
        ].slice(-8),
      };
    }
  }

  if (!ctx.player.discoveredSpells.includes(spell)) {
    ctx.player.discoveredSpells.push(spell);
  }
  ctx.grantSkillXp('arcana', 24);
  ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 5);
  ctx.world.demonThreat = Math.max(0, Number((ctx.world.demonThreat - 3).toFixed(1)));
  soundEngine.playSpell();
  ctx.syncActGoals();
  ctx.emitHud();
  return {
    ok: true,
    spell,
    message: `Synthesized "${spell}"! Town wards strengthened (+5 Army, -3% Threat).`,
  };
}

export function getRunePairPreview(ctx: EngineContext, a: RuneId, b: RuneId) {
  const resonance = getRuneResonance(a, b);
  const pair = getPairKnowledge(ctx.player.runeKnowledge, a, b);
  return {
    resonance,
    pair,
    family: getPairFamilyLabel(getRuneFamily(a, b)),
    stability: estimateExperimentStability(
      ctx.player.runeKnowledge,
      a,
      b,
      ctx.player.skills.arcana.level,
      ctx.player.focus / Math.max(1, ctx.player.maxFocus),
      'standard'
    ),
  };
}

export function experimentRunes(
  ctx: EngineContext,
  runes: [RuneId, RuneId],
  mode: ExperimentMode,
  anchor?: RuneId
): RuneExperimentResult | null {
  if (ctx.player.professionId !== 'mage') {
    ctx.pushToast('Only a Mage can conduct rune experiments.', 'warn');
    return null;
  }
  const [a, b] = runes;
  const knowledge = ctx.player.runeKnowledge;
  if (!knowledge.unlockedRunes.includes(a) || !knowledge.unlockedRunes.includes(b)) {
    ctx.pushToast('That rune is not part of your known grammar yet.', 'warn');
    return null;
  }
  if (anchor && (!knowledge.thirdRuneUnlocked || !knowledge.unlockedRunes.includes(anchor))) {
    ctx.pushToast('That anchor rune is not available.', 'warn');
    return null;
  }
  const cost = getExperimentCost(mode);
  if (anchor) cost.focus += 2;
  if (ctx.getItemCount('mana_crystal') < cost.shards) {
    ctx.pushToast('A rune experiment needs 1 Mana Shard.', 'warn');
    return null;
  }
  if (ctx.player.focus < cost.focus) {
    ctx.pushToast(`Need ${cost.focus} Focus to conduct that experiment.`, 'warn');
    return null;
  }
  if (!ctx.consumeActionEffort(cost.stamina, cost.fatigue, 'experiment with runes')) {
    return null;
  }

  ctx.removeItem('mana_crystal', cost.shards);
  ctx.player.focus = Math.max(0, ctx.player.focus - cost.focus);

  const result = resolveRuneExperiment({
    runes,
    knowledge,
    arcanaLevel: ctx.player.skills.arcana.level,
    focusRatio: ctx.player.focus / Math.max(1, ctx.player.maxFocus),
    mode,
    day: ctx.world.day,
    rng: Math.random,
    anchor,
  });

  ctx.player.runeKnowledge = applyExperimentToKnowledge(knowledge, result, runes, ctx.world.day);

  if (result.consequences.hp) {
    ctx.player.hp = Math.max(1, ctx.player.hp - result.consequences.hp);
  }
  if (result.consequences.focus) {
    ctx.player.focus = Math.max(0, ctx.player.focus - result.consequences.focus);
  }
  if (result.consequences.fatigue) {
    ctx.player.fatigue = Math.min(100, ctx.player.fatigue + result.consequences.fatigue);
  }
  if (result.consequences.demonThreat) {
    ctx.world.demonThreat = Math.min(100, ctx.world.demonThreat + result.consequences.demonThreat);
  }
  if (result.consequences.armySupplies) {
    ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + result.consequences.armySupplies);
  }
  if (result.consequences.morale) {
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + result.consequences.morale);
  }
  if (result.consequences.spawnAnomaly) {
    ctx.spawnEnemyNear(
      'shadow_stalker',
      ctx.player.zone,
      ctx.player.x + 2,
      ctx.player.y
    );
    ctx.pushToast('A rune anomaly tears free nearby!', 'danger');
  }

  if (result.outcome !== 'backfire' && !ctx.player.discoveredSpells.includes(result.spellName)) {
    ctx.player.discoveredSpells.push(result.spellName);
  }

  ctx.grantSkillXp('arcana', result.arcanaXp);

  if (result.outcome === 'backfire') {
    soundEngine.playHit(true);
  } else if (result.outcome === 'breakthrough') {
    soundEngine.playLevelUp();
  } else {
    soundEngine.playSpell();
  }

  const px = ctx.player.x * TILE_SIZE + 21;
  const py = ctx.player.y * TILE_SIZE + 21;
  const color =
    result.outcome === 'backfire'
      ? '#fb7185'
      : result.outcome === 'breakthrough'
        ? '#fde047'
        : result.resonance.runes[0] === 'fire'
          ? '#fb923c'
          : '#60a5fa';
  ctx.spawnParticles(px, py, color, result.outcome === 'backfire' ? 18 : 12);
  ctx.pushToast(result.message, result.outcome === 'backfire' ? 'danger' : 'good');
  if (result.unlockedRune) {
    ctx.pushToast(`New rune unlocked: ${getRuneDef(result.unlockedRune).name}!`, 'good');
  }
  ctx.syncActGoals();
  ctx.saveActiveRun();
  ctx.emitHud();
  return result;
}

export function equipSpell(ctx: EngineContext, slot: number, spellId: string | null): boolean {
  if (ctx.player.professionId !== 'mage') return false;
  const knowledge = ctx.player.runeKnowledge;
  if (slot < 0 || slot >= knowledge.loadoutSlots) {
    ctx.pushToast('That spell slot is still sealed. Spend insight to open it.', 'warn');
    return false;
  }
  if (spellId && !getKnownSpellIds(knowledge).includes(spellId)) {
    ctx.pushToast('You have not discovered that spell yet.', 'warn');
    return false;
  }
  const loadout = [...ctx.player.spellLoadout];
  while (loadout.length < 3) loadout.push('');
  if (spellId) {
    for (let i = 0; i < loadout.length; i++) {
      if (loadout[i] === spellId) loadout[i] = '';
    }
  }
  loadout[slot] = spellId || '';
  ctx.player.spellLoadout = loadout.filter((_, i) => i < 3);
  ctx.saveActiveRun();
  ctx.emitHud();
  return true;
}

export function castSpellSlot(ctx: EngineContext, slot: number): boolean {
  if (ctx.player.professionId !== 'mage') return false;
  const spellId = ctx.player.spellLoadout[slot];
  if (!spellId) return false;
  const resonance = getRuneResonanceById(spellId);
  if (!resonance) return false;
  if ((ctx.player.spellCooldowns[spellId] || 0) > 0) {
    ctx.pushToast(`${resonance.name} is recharging.`, 'warn');
    return false;
  }
  const quality = getSpellQuality(ctx.player.runeKnowledge, spellId);
  const focusCost = resonance.focusCost + (quality === 'imperfect' ? 4 : 0);
  if (ctx.player.focus < focusCost) {
    ctx.pushToast(`Need ${focusCost} Focus to cast ${resonance.name}.`, 'warn');
    return false;
  }

  ctx.player.focus -= focusCost;
  ctx.player.spellCooldowns[spellId] =
    resonance.cooldownSec + (quality === 'imperfect' ? 2 : 0);
  applySpellEffect(ctx, resonance, quality);
  tryRuneSpellOnNearbyObject(ctx, resonance);
  ctx.grantSkillXp('arcana', 8);
  soundEngine.playSpell();
  ctx.spawnParticles(
    ctx.player.x * TILE_SIZE + 21,
    ctx.player.y * TILE_SIZE + 21,
    RUNES[resonance.runes[0]].color,
    10
  );
  ctx.emitHud();
  return true;
}

export function spendRuneInsight(
  ctx: EngineContext,
  kind: RuneInsightSpend,
  pairKey?: string
): { ok: boolean; message: string } {
  const result = spendInsightOnRunes(
    ctx.player.runeKnowledge,
    kind,
    ctx.player.skills.arcana.level,
    pairKey
  );
  if (result.ok) {
    ctx.player.runeKnowledge = result.knowledge;
    ctx.saveActiveRun();
    ctx.emitHud();
  }
  ctx.pushToast(result.message, result.ok ? 'good' : 'warn');
  return { ok: result.ok, message: result.message };
}

function damageEnemyWithSpell(
  ctx: EngineContext,
  enemy: EnemyEntity,
  amount: number,
  status?: 'burn' | 'slow' | 'vulnerable',
  duration?: number
) {
  if (enemy.hp <= 0) return;
  let damage = Math.max(2, Math.round(amount));
  if (enemy.shielded) {
    enemy.shieldHitsRemaining = Math.max(0, (enemy.shieldHitsRemaining ?? 3) - 1);
    if (enemy.shieldHitsRemaining <= 0) {
      enemy.shielded = false;
      ctx.spawnFloatingText(enemy.x * TILE_SIZE + 21, enemy.y * TILE_SIZE - 16, 'BARRIER SHATTERED!', '#fde047');
    } else {
      damage = Math.max(1, Math.round(damage * 0.3));
    }
  }
  enemy.hp -= damage;
  enemy.hitFlash = 0.18;
  if (status === 'burn') {
    enemy.burnTimer = Math.max(enemy.burnTimer || 0, duration || 3);
    enemy.burnTickTimer = Math.min(enemy.burnTickTimer ?? 1, 0.5);
  } else if (status === 'slow') {
    enemy.slowTimer = Math.max(enemy.slowTimer || 0, duration || 3);
  } else if (status === 'vulnerable') {
    enemy.vulnerableTimer = Math.max(enemy.vulnerableTimer || 0, duration || 3);
  }
  ctx.spawnFloatingText(
    enemy.x * TILE_SIZE + 21,
    enemy.y * TILE_SIZE,
    `-${damage}`,
    status === 'burn' ? '#fb923c' : '#93c5fd'
  );
  ctx.spawnParticles(enemy.x * TILE_SIZE + 21, enemy.y * TILE_SIZE + 21, '#93c5fd', 8);
  if (enemy.hp <= 0) ctx.onEnemyDefeated(enemy);
}

function applySpellEffect(
  ctx: EngineContext,
  resonance: RuneResonance,
  quality: 'clean' | 'imperfect' | 'mastered'
) {
  const effect = resonance.effect;
  const qualityMult = quality === 'imperfect' ? 0.75 : quality === 'mastered' ? 1.1 : 1;
  const power = Math.max(1, Math.round(effect.power * qualityMult));
  const radius = effect.radius ?? 2.4;
  const duration = effect.duration ?? 3;
  const enemies = ctx.enemies.filter((e) => e.zone === ctx.player.zone && e.hp > 0);

  if (effect.kind === 'bolt') {
    const angle =
      ctx.player.facing === 'left' ? Math.PI :
      ctx.player.facing === 'up' ? -Math.PI / 2 :
      ctx.player.facing === 'down' ? Math.PI / 2 : 0;
    ctx.projectiles.push({
      id: ctx.allocateId(),
      zone: ctx.player.zone,
      kind: 'arcane_bolt',
      x: ctx.player.x + Math.cos(angle) * 0.55,
      y: ctx.player.y + Math.sin(angle) * 0.55,
      vx: Math.cos(angle) * 11,
      vy: Math.sin(angle) * 11,
      damage: power,
      color: RUNES[resonance.runes[0]].color,
      life: 1.1,
      maxLife: 1.1,
      spellId: resonance.id,
      status: effect.status,
      statusDuration: duration,
    });
    return;
  }

  if (effect.kind === 'burst') {
    for (const enemy of enemies) {
      if (Math.hypot(enemy.x - ctx.player.x, enemy.y - ctx.player.y) <= radius) {
        damageEnemyWithSpell(ctx, enemy, power, effect.status, duration);
      }
    }
    ctx.spawnParticles(
      ctx.player.x * TILE_SIZE + 21,
      ctx.player.y * TILE_SIZE + 21,
      RUNES[resonance.runes[0]].color,
      22
    );
    return;
  }

  if (effect.kind === 'chain') {
    const targets = enemies
      .map((e) => ({ e, d: Math.hypot(e.x - ctx.player.x, e.y - ctx.player.y) }))
      .filter((t) => t.d <= radius)
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    for (const target of targets) {
      damageEnemyWithSpell(ctx, target.e, power, effect.status, duration);
    }
    return;
  }

  if (effect.kind === 'heal') {
    ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + power);
    ctx.spawnFloatingText(
      ctx.player.x * TILE_SIZE + 21,
      ctx.player.y * TILE_SIZE - 10,
      `+${power} HP`,
      '#4ade80'
    );
    return;
  }

  if (effect.kind === 'shield') {
    ctx.player.spellShield = Math.max(ctx.player.spellShield, power);
    ctx.spawnFloatingText(
      ctx.player.x * TILE_SIZE + 21,
      ctx.player.y * TILE_SIZE - 10,
      `WARD ${power}`,
      '#38bdf8'
    );
    return;
  }

  if (effect.kind === 'drain') {
    const nearest = enemies
      .map((e) => ({ e, d: Math.hypot(e.x - ctx.player.x, e.y - ctx.player.y) }))
      .filter((t) => t.d <= (effect.radius ?? 5))
      .sort((a, b) => a.d - b.d)[0];
    if (nearest) {
      damageEnemyWithSpell(ctx, nearest.e, power, effect.status, duration);
      const heal = Math.round(power * 0.5);
      ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + heal);
      ctx.spawnFloatingText(
        ctx.player.x * TILE_SIZE + 21,
        ctx.player.y * TILE_SIZE - 10,
        `+${heal} HP`,
        '#4ade80'
      );
    }
    return;
  }

  if (effect.kind === 'burn' || effect.kind === 'slow') {
    for (const enemy of enemies) {
      if (Math.hypot(enemy.x - ctx.player.x, enemy.y - ctx.player.y) <= radius) {
        damageEnemyWithSpell(
          ctx,
          enemy,
          effect.kind === 'burn' ? power : 0,
          effect.kind === 'burn' ? 'burn' : 'slow',
          duration
        );
      }
    }
    return;
  }

  if (effect.kind === 'blink') {
    const dir =
      ctx.player.facing === 'left' ? { x: -1, y: 0 } :
      ctx.player.facing === 'right' ? { x: 1, y: 0 } :
      ctx.player.facing === 'up' ? { x: 0, y: -1 } : { x: 0, y: 1 };
    for (let step = 1; step <= effect.power; step++) {
      const nx = ctx.player.x + dir.x;
      const ny = ctx.player.y + dir.y;
      if (!ctx.isPositionWalkable(ctx.player.zone, nx, ny)) break;
      ctx.player.x = nx;
      ctx.player.y = ny;
    }
    ctx.spawnParticles(
      ctx.player.x * TILE_SIZE + 21,
      ctx.player.y * TILE_SIZE + 21,
      '#e2e8f0',
      12
    );
    return;
  }

  if (effect.kind === 'reveal') {
    ctx.player.revealTimer = Math.max(ctx.player.revealTimer, duration);
    for (const obj of ctx.ambientObjects) {
      if (obj.zone === ctx.player.zone && obj.hidden) obj.hidden = false;
    }
    ctx.pushToast('Rune Sight reveals hidden ley marks nearby.', 'info');
  }
}

export function tryRuneSpellOnNearbyObject(ctx: EngineContext, resonance: RuneResonance) {
  const nearby = ctx.ambientObjects.filter(
    (obj) =>
      obj.zone === ctx.player.zone &&
      Math.hypot(obj.x - ctx.player.x, obj.y - ctx.player.y) <= 3.2
  );
  for (const obj of nearby) {
    if (obj.kind === 'ley_fissure' && obj.cooldownHours < 999) {
      const canSeal = resonance.runes.includes('time') || resonance.effect.kind === 'slow';
      if (canSeal) {
        obj.cooldownHours = 999;
        obj.energy = 0;
        ctx.world.demonThreat = Math.max(0, ctx.world.demonThreat - 6);
        ctx.player.runeKnowledge.insight += 3;
        ctx.pushToast('Ley fissure sealed! (-6 Demon Threat, +3 Insight)', 'good');
        ctx.spawnParticles(obj.x * TILE_SIZE + 21, obj.y * TILE_SIZE + 21, '#eab308', 18);
        return;
      }
      ctx.pushToast('The fissure answers only to Time or a slowing weave.', 'info');
    } else if (obj.kind === 'rune_ward' && obj.cooldownHours < 999) {
      const canBreak =
        resonance.effect.kind === 'burst' ||
        resonance.effect.kind === 'shield' ||
        resonance.runes.includes('earth');
      if (canBreak) {
        obj.cooldownHours = 999;
        obj.energy = 0;
        ctx.addItem('mana_crystal', 2);
        ctx.addItem('abyssal_ore', 1);
        ctx.player.runeKnowledge.insight += 2;
        ctx.pushToast('Rune ward shattered! (+2 Mana Shards, +1 Abyssal Ore, +2 Insight)', 'good');
        ctx.spawnParticles(obj.x * TILE_SIZE + 21, obj.y * TILE_SIZE + 21, '#a855f7', 18);
        return;
      }
      ctx.pushToast('The ward needs force or a shielding weave to break.', 'info');
    } else if (obj.kind === 'mana_obelisk' && obj.cooldownHours <= 0) {
      const matches = resonance.runes.some((r) => r === 'time' || r === 'air');
      if (matches) {
        obj.cooldownHours = 6;
        obj.resonanceTimer = 4;
        ctx.player.focus = Math.min(ctx.player.maxFocus, ctx.player.focus + 8);
        ctx.player.runeKnowledge.insight += 1;
        ctx.pushToast('Obelisk resonance! (+8 Focus, +1 Insight)', 'good');
        return;
      }
    }
  }
}
