import { soundEngine } from '../../audio/soundEngine';
import { JOB_CLIMAXES, EvaluatedJobClimax, evaluateJobClimax } from '../../data/jobClimaxes';
import { WORLD_MAPS } from '../../data/maps';
import { getItem } from '../../data/itemsAndRecipes';
import { getNPCDef, isOpportunityMatch, resolveNPCScheduleEntry } from '../../data/npcs';
import {
  evaluateNPCStoryStep,
  EvaluatedNPCStoryStep,
  getNPCStoryArc,
  NPCStoryConsequences,
} from '../../data/npcStoryArcs';
import { evaluateProfessionActProgression } from '../../data/professionActGoals';
import { evaluateProfessionEnding } from '../../data/professionEndings';
import { getProfessionById } from '../../data/professions';
import { TASK_BOARD_QUESTS } from '../../data/taskBoard';
import { saveLegacy } from '../../systems/legacy';
import {
  NPCHudSummary,
  NPCOpportunityDef,
  NPCRuntimeState,
  ProfessionId,
  TaskBoardQuest,
} from '../../types';
import { TILE_SIZE } from '../worldRenderer';
import { EndingContextSnapshot, EngineContext } from './EngineContext';

export function getBoardTasksForProfession(ctx: EngineContext): TaskBoardQuest[] {
  const pid = ctx.player.professionId;
  return TASK_BOARD_QUESTS.filter(
    (q) => q.professionId === pid || q.professionId === 'any'
  );
}

export function isTaskRequirementMet(ctx: EngineContext, task: TaskBoardQuest): boolean {
  if (ctx.world.completedTaskIds.includes(task.id)) return false;
  if (task.requiresZone && !ctx.world.discoveredZones.includes(task.requiresZone)) return false;
  switch (task.reqType) {
    case 'item':
      return task.reqItemId ? ctx.getItemCount(task.reqItemId) >= task.reqQty : false;
    case 'demon_kills':
      return ctx.world.demonsSlainThisRun >= task.reqQty;
    case 'gold':
      return ctx.player.gold >= task.reqQty;
    case 'qi_stage':
      return ctx.player.qiStage >= task.reqQty;
    case 'skill_level':
      return ctx.player.level >= task.reqQty;
  }
}

export function getTaskProgressLabel(ctx: EngineContext, task: TaskBoardQuest): string {
  if (task.requiresZone && !ctx.world.discoveredZones.includes(task.requiresZone)) {
    return `Discover ${WORLD_MAPS[task.requiresZone].name} to unlock this contract`;
  }
  switch (task.reqType) {
    case 'item': {
      const item = getItem(task.reqItemId || '');
      const have = task.reqItemId ? ctx.getItemCount(task.reqItemId) : 0;
      return `${item.name}: ${have}/${task.reqQty}`;
    }
    case 'demon_kills':
      return `Demons Slain: ${ctx.world.demonsSlainThisRun}/${task.reqQty}`;
    case 'gold':
      return `Gold: ${ctx.player.gold}/${task.reqQty}g`;
    case 'qi_stage':
      return `Qi Stage: ${ctx.player.qiStage}/${task.reqQty}`;
    case 'skill_level':
      return `Profession Lv: ${ctx.player.level}/${task.reqQty}`;
  }
}

export function getDailyGuildContracts(ctx: EngineContext): Array<{
  id: string;
  title: string;
  reqItemId: string;
  reqQty: number;
  rewardGold: number;
  rewardQuestXp: number;
  rewardSkillXp: number;
  reserveNote: string;
  reserveKind: 'food' | 'army' | 'morale';
  claimed: boolean;
  ready: boolean;
}> {
  const day = ctx.world.day;
  const phase = ctx.world.phase;
  const claimedList = ctx.world.dailyContractsClaimedToday || [];

  const gatherPool = [
    { itemId: 'wood_common', qty: 3, title: 'Timber Palisade Quota', gold: 28, reserve: 'army' as const, note: '+4 Army Supplies' },
    { itemId: 'iron_ore', qty: 3, title: 'Foundry Iron Order', gold: 34, reserve: 'army' as const, note: '+4 Army Supplies' },
    { itemId: 'wild_herb', qty: 2, title: 'Infirmary Herb Quota', gold: 26, reserve: 'morale' as const, note: '+4 Village Morale' },
    { itemId: 'wheat', qty: 2, title: 'Granary Flour Call', gold: 30, reserve: 'food' as const, note: '+5 Food Reserves' },
    { itemId: 'river_fish', qty: 2, title: 'Garrison Rations: Fish', gold: 32, reserve: 'food' as const, note: '+5 Food Reserves' },
    { itemId: 'coal', qty: 3, title: 'Smithy Coal Shipment', gold: 30, reserve: 'army' as const, note: '+4 Army Supplies' },
  ];
  const artisanPool = [
    { itemId: 'herbal_tonic', qty: 1, title: 'Patrol Tonic Supply', gold: 36, reserve: 'morale' as const, note: '+5 Village Morale' },
    { itemId: 'hearth_stew', qty: 1, title: 'Gatehouse Warm Bowls', gold: 38, reserve: 'food' as const, note: '+6 Food Reserves' },
    { itemId: 'linen_cloth', qty: 2, title: 'Cloak Seam Requisition', gold: 34, reserve: 'army' as const, note: '+4 Army Supplies' },
    { itemId: 'mana_crystal', qty: 1, title: 'Beacon Shard Relay', gold: 40, reserve: 'army' as const, note: '+5 Army Supplies' },
  ];

  const gPick = gatherPool[day % gatherPool.length];
  const aPick = artisanPool[(day + phase) % artisanPool.length];
  const huntQty = phase >= 3 ? 2 : 1;

  const specs = [
    {
      id: 'daily_gather',
      title: gPick.title,
      reqItemId: gPick.itemId,
      reqQty: gPick.qty,
      rewardGold: gPick.gold,
      rewardQuestXp: 40,
      rewardSkillXp: 16,
      reserveNote: gPick.note,
      reserveKind: gPick.reserve,
    },
    {
      id: 'daily_artisan',
      title: aPick.title,
      reqItemId: aPick.itemId,
      reqQty: aPick.qty,
      rewardGold: aPick.gold,
      rewardQuestXp: 45,
      rewardSkillXp: 20,
      reserveNote: aPick.note,
      reserveKind: aPick.reserve,
    },
    {
      id: 'daily_bounty',
      title: 'Daily Abyssal Essence Bounty',
      reqItemId: 'demon_ichor',
      reqQty: huntQty,
      rewardGold: 45 * huntQty,
      rewardQuestXp: 55,
      rewardSkillXp: 22,
      reserveNote: '+5 Army & -3% Threat',
      reserveKind: 'army' as const,
    },
  ];

  return specs.map((s) => {
    const claimed = claimedList.includes(s.id);
    const ready = !claimed && ctx.getItemCount(s.reqItemId) >= s.reqQty;
    return { ...s, claimed, ready };
  });
}

export function completeDailyContract(ctx: EngineContext, contractId: string): boolean {
  const contract = getDailyGuildContracts(ctx).find((c) => c.id === contractId);
  if (!contract || contract.claimed || !contract.ready) return false;
  if (!ctx.removeItem(contract.reqItemId, contract.reqQty)) return false;

  if (!Array.isArray(ctx.world.dailyContractsClaimedToday)) {
    ctx.world.dailyContractsClaimedToday = [];
  }
  ctx.world.dailyContractsClaimedToday.push(contractId);
  ctx.player.gold += contract.rewardGold;
  ctx.player.questsCompletedCount += 1;

  if (contract.reserveKind === 'food') {
    ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + 5);
  } else if (contract.reserveKind === 'morale') {
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 5);
  } else {
    ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 5);
    if (contract.id === 'daily_bounty') {
      ctx.world.demonThreat = Math.max(0, Number((ctx.world.demonThreat - 3).toFixed(1)));
    }
  }

  soundEngine.playCoin();
  ctx.grantSkillXp(getProfessionById(ctx.player.professionId).primarySkill, contract.rewardSkillXp);
  ctx.grantQuestXp(contract.rewardQuestXp, contract.title);
  ctx.pushToast(
    `${contract.title} delivered! (+${contract.rewardGold}g, +${contract.rewardQuestXp} Quest XP, ${contract.reserveNote})`,
    'good'
  );
  ctx.saveActiveRun();
  ctx.emitHud();
  return true;
}

export function getReadyTaskCount(ctx: EngineContext): number {
  const boardReady = getBoardTasksForProfession(ctx).filter(
    (t) => ctx.world.phase >= t.minPhase && isTaskRequirementMet(ctx, t)
  ).length;
  const dailyReady = getDailyGuildContracts(ctx).filter((c) => c.ready).length;
  return boardReady + dailyReady;
}

export function acceptTask(ctx: EngineContext, taskId: string) {
  if (
    ctx.world.acceptedTaskIds.includes(taskId) ||
    ctx.world.completedTaskIds.includes(taskId)
  ) {
    return;
  }
  ctx.world.acceptedTaskIds.push(taskId);
  soundEngine.playUiClick();
  ctx.emitHud();
}

export function recordNpcTalk(ctx: EngineContext, npcId: string): { lineIdx: number } {
  const def = getNPCDef(npcId);
  const npc = ctx.npcs.find((n) => n.id === npcId);
  if (!npc) return { lineIdx: 0 };
  npc.talkCount += 1;
  if (npc.status !== 'dead') {
    npc.trust = Math.min(100, npc.trust + 4);
  }
  const phaseLines = def.dialogsByPhase[ctx.world.phase];
  const lineIdx = phaseLines.length > 0 ? npc.talkCount % phaseLines.length : 0;
  ctx.saveActiveRun();
  ctx.emitHud();
  return { lineIdx };
}

export function getNPCStoryState(ctx: EngineContext, npcId: string): EvaluatedNPCStoryStep | null {
  const npc = ctx.npcs.find((n) => n.id === npcId);
  if (!npc) return null;
  return evaluateNPCStoryStep(npc, ctx.player, ctx.world, ctx.npcs);
}

export function applyStoryConsequences(
  ctx: EngineContext,
  npc: NPCRuntimeState,
  def: { name: string; secret: string; testimony: string },
  consequences?: NPCStoryConsequences
) {
  const trustDelta =
    typeof consequences?.trustDelta === 'number' ? consequences.trustDelta : 15;
  const respectDelta =
    typeof consequences?.respectDelta === 'number' ? consequences.respectDelta : 10;

  npc.trust = Math.max(0, Math.min(100, npc.trust + trustDelta));
  npc.respect = Math.max(0, Math.min(100, npc.respect + respectDelta));

  if (!consequences) return;

  if (typeof consequences.moraleDelta === 'number') {
    ctx.world.villageMorale = Math.max(
      0,
      Math.min(100, ctx.world.villageMorale + consequences.moraleDelta)
    );
  }
  if (typeof consequences.armyDelta === 'number') {
    ctx.world.armySupplies = Math.max(
      0,
      Math.min(100, ctx.world.armySupplies + consequences.armyDelta)
    );
  }
  if (typeof consequences.foodDelta === 'number') {
    ctx.world.foodReserves = Math.max(
      0,
      Math.min(100, ctx.world.foodReserves + consequences.foodDelta)
    );
  }
  if (typeof consequences.threatDelta === 'number') {
    ctx.world.demonThreat = Math.max(
      0,
      Math.min(100, Number((ctx.world.demonThreat + consequences.threatDelta).toFixed(1)))
    );
  }
  if (consequences.status === 'enlisted' && npc.status !== 'dead') {
    npc.status = 'enlisted';
  }
  if (consequences.cureIfSick && npc.status === 'sick') {
    npc.status = 'alive';
    ctx.world.patientsHealed += 1;
    ctx.world.plagueActiveCount = ctx.npcs.filter((n) => n.status === 'sick').length;
  }
  if (consequences.unlockSecret && !npc.secretDiscovered) {
    npc.secretDiscovered = true;
    if (!ctx.world.secretsFound.includes(def.secret)) {
      ctx.world.secretsFound.push(def.secret);
    }
  }
  if (consequences.unlockTestimony && !npc.testimonyCollected) {
    npc.testimonyCollected = true;
    const line = `${def.name}: ${def.testimony}`;
    if (!ctx.world.testimoniesCollected.includes(line)) {
      ctx.world.testimoniesCollected.push(line);
    }
  }
  if (consequences.legacySecretNote && !ctx.world.secretsFound.includes(consequences.legacySecretNote)) {
    ctx.world.secretsFound.push(consequences.legacySecretNote);
  }
  if (typeof consequences.rewardGold === 'number' && consequences.rewardGold > 0) {
    ctx.player.gold += consequences.rewardGold;
  }
  if (consequences.rewardItems) {
    for (const r of consequences.rewardItems) {
      ctx.addItem(r.id, r.qty);
    }
  }
  if (consequences.rewardSkillXp && consequences.rewardSkill) {
    ctx.grantSkillXp(consequences.rewardSkill, consequences.rewardSkillXp);
  }
}

export function completeNpcQuest(ctx: EngineContext, npcId: string, choiceId?: string): boolean {
  const def = getNPCDef(npcId);
  const npc = ctx.npcs.find((n) => n.id === npcId);
  if (!npc || npc.status === 'dead' || npc.questCompleted) return false;

  const arc = getNPCStoryArc(npcId);
  if (arc.length > 0) {
    npc.questArcId = npc.questArcId || npc.id;
    npc.questStep = Math.max(0, Math.min(arc.length, npc.questStep));
    if (npc.questStep >= arc.length) {
      npc.questCompleted = true;
      return false;
    }

    const evalState = evaluateNPCStoryStep(npc, ctx.player, ctx.world, ctx.npcs);
    const step = evalState.currentStep;
    if (!step || !evalState.requirementMet) return false;

    let chosen = null;
    if (evalState.choices.length > 0) {
      chosen = choiceId
        ? evalState.choices.find((c) => c.id === choiceId && c.available) || null
        : evalState.choices.find((c) => c.available) || null;
      if (!chosen) return false;
    }

    if (step.reqType === 'item') {
      if (!step.reqItemId || !ctx.removeItem(step.reqItemId, step.reqQty)) return false;
    } else if (step.reqType === 'gold') {
      if (ctx.player.gold < step.reqQty) return false;
      ctx.player.gold -= step.reqQty;
    }

    if (chosen?.reqItemId) {
      if (!ctx.removeItem(chosen.reqItemId, chosen.reqItemQty || 1)) return false;
    }
    if (chosen?.costGold) {
      if (ctx.player.gold < chosen.costGold) return false;
      ctx.player.gold -= chosen.costGold;
    }

    if (!npc.questChoices) npc.questChoices = {};
    if (chosen) {
      npc.questChoices[String(step.step)] = chosen.id;
      npc.questOutcome = chosen.outcomeText;
    } else if (step.outcomeText) {
      npc.questOutcome = step.outcomeText;
    }

    npc.questStep += 1;

    const mergedConsequences: NPCStoryConsequences = {
      ...step.consequences,
      ...chosen?.consequences,
      rewardGold: (step.consequences?.rewardGold || 0) + (chosen?.consequences.rewardGold || 0),
      rewardItems: [
        ...(step.consequences?.rewardItems || []),
        ...(chosen?.consequences.rewardItems || []),
      ],
    };
    ctx.applyStoryConsequences(npc, def, mergedConsequences);

    ctx.player.gold += step.rewardGold;
    if (step.rewardItems) {
      for (const r of step.rewardItems) ctx.addItem(r.id, r.qty);
    }
    ctx.player.questsCompletedCount += 1;
    soundEngine.playCoin();
    if (step.rewardSkillXp) {
      ctx.grantSkillXp(step.rewardSkill || 'lore', step.rewardSkillXp);
    }
    ctx.grantQuestXp(75, step.title);
    const totalGold = step.rewardGold + (chosen?.consequences.rewardGold || 0) + (step.consequences?.rewardGold || 0);
    if (npc.questStep >= arc.length) {
      npc.questCompleted = true;
      ctx.pushToast(
        `Completed "${def.name}" arc: ${chosen ? chosen.label : step.title} (+${totalGold}g)!`,
        'good'
      );
    } else {
      ctx.pushToast(
        `Completed "${step.title}" (${npc.questStep}/${arc.length}) (+${totalGold}g)!`,
        'good'
      );
    }
    ctx.syncActGoals();
    ctx.saveActiveRun();
    ctx.emitHud();
    return true;
  }

  if (!ctx.removeItem(def.questItemRequired, 1)) return false;
  npc.questCompleted = true;
  npc.questStep = 1;
  npc.trust = Math.min(100, npc.trust + 25);
  npc.respect = Math.min(100, npc.respect + 20);
  ctx.player.gold += def.questRewardGold;
  ctx.player.questsCompletedCount += 1;
  soundEngine.playCoin();
  ctx.pushToast(`Completed "${def.questTitle}" (+${def.questRewardGold}g, +75 Quest XP)!`, 'good');
  ctx.grantQuestXp(75, def.questTitle);
  ctx.syncActGoals();
  ctx.saveActiveRun();
  ctx.emitHud();
  return true;
}

export function cureOrTreatNpc(
  ctx: EngineContext,
  npcId: string
): { ok: boolean; curedPlague: boolean; message: string } {
  const def = getNPCDef(npcId);
  const npc = ctx.npcs.find((n) => n.id === npcId);
  if (!npc || npc.status === 'dead') {
    return { ok: false, curedPlague: false, message: 'Villager is unavailable.' };
  }

  if (npc.status === 'sick') {
    const usedPanacea = ctx.removeItem('plague_panacea', 1);
    const usedTonic = !usedPanacea && ctx.removeItem('herbal_tonic', 1);
    if (!usedPanacea && !usedTonic) {
      return { ok: false, curedPlague: false, message: 'Need Sanctified Panacea or Moonleaf Tonic.' };
    }
    npc.status = 'alive';
    npc.trust = Math.min(100, npc.trust + 20);
    npc.respect = Math.min(100, npc.respect + 12);
    ctx.world.patientsHealed += 1;
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + (usedPanacea ? 8 : 5));
    ctx.world.plagueActiveCount = ctx.npcs.filter((n) => n.status === 'sick').length;
    if (usedPanacea) {
      ctx.world.plagueCuredThisRun = true;
      ctx.legacy.plagueCured = true;
    }
    ctx.grantSkillXp('alchemy', usedPanacea ? 42 : 32);
    ctx.grantQuestXp(35, `Cured ${def.name}`);
    soundEngine.playSplash();
    const msg = `Cured ${def.name} of Demon Plague (+${usedPanacea ? 8 : 5} Morale, +35 Quest XP)!`;
    ctx.pushToast(msg, 'good');
    ctx.saveActiveRun();
    ctx.emitHud();
    return { ok: true, curedPlague: true, message: msg };
  }

  if (!ctx.removeItem('herbal_tonic', 1)) {
    return { ok: false, curedPlague: false, message: 'Need Moonleaf Tonic.' };
  }
  npc.trust = Math.min(100, npc.trust + 15);
  ctx.world.patientsHealed += 1;
  ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 4);
  ctx.grantSkillXp('alchemy', 30);
  soundEngine.playSplash();
  const msg = `Treated ${def.name} with Moonleaf Tonic (+4 Morale).`;
  ctx.pushToast(msg, 'good');
  ctx.saveActiveRun();
  ctx.emitHud();
  return { ok: true, curedPlague: false, message: msg };
}

export function completeTask(ctx: EngineContext, taskId: string, inPersonNpcId?: string): boolean {
  const task = TASK_BOARD_QUESTS.find((t) => t.id === taskId);
  if (!task || ctx.world.completedTaskIds.includes(taskId)) return false;
  if (ctx.world.phase < task.minPhase || !isTaskRequirementMet(ctx, task)) return false;

  if (task.reqType === 'item' && task.reqItemId) {
    ctx.removeItem(task.reqItemId, task.reqQty);
  } else if (task.reqType === 'gold') {
    ctx.player.gold -= task.reqQty;
  }

  ctx.world.completedTaskIds.push(taskId);
  ctx.world.acceptedTaskIds = ctx.world.acceptedTaskIds.filter((id) => id !== taskId);
  ctx.player.questsCompletedCount += 1;

  const isInPerson = inPersonNpcId !== undefined && inPersonNpcId === task.issuerNpcId;
  const bonusGold = isInPerson && task.rewardGold > 0 ? Math.max(10, Math.round(task.rewardGold * 0.2)) : 0;
  const totalGold = task.rewardGold + bonusGold;
  if (totalGold > 0) ctx.player.gold += totalGold;

  if (task.rewardItems) {
    for (const st of task.rewardItems) {
      ctx.addItem(st.id, st.qty);
    }
  }
  if (task.rewardBuff) {
    ctx.player.activeBuff = { ...task.rewardBuff };
  }
  if (task.rewardTownStats) {
    if (task.rewardTownStats.army) {
      ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + task.rewardTownStats.army);
    }
    if (task.rewardTownStats.morale) {
      ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + task.rewardTownStats.morale);
    }
    if (task.rewardTownStats.food) {
      ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + task.rewardTownStats.food);
    }
  }

  const tierQuestXp = task.tier === 1 ? 50 : task.tier === 2 ? 90 : 140;
  const totalQuestXp = tierQuestXp + (isInPerson ? 15 : 0);

  const issuer = ctx.npcs.find((n) => n.id === task.issuerNpcId);
  if (issuer) {
    issuer.trust = Math.min(100, issuer.trust + 12 + (isInPerson ? 5 : 0));
    issuer.respect = Math.min(100, issuer.respect + 10 + (isInPerson ? 5 : 0));
  }

  soundEngine.playLevelUp();
  ctx.pushToast(
    isInPerson
      ? `Handed "${task.title}" to ${getNPCDef(task.issuerNpcId).name}! (+${bonusGold}g, +${totalQuestXp} Quest XP)`
      : `Task Completed: "${task.title}" (+${totalQuestXp} Quest XP)!`,
    'good'
  );
  ctx.grantQuestXp(totalQuestXp, task.title);
  if (task.rewardSkillXp) {
    ctx.grantSkillXp(getProfessionById(ctx.player.professionId).primarySkill, task.rewardSkillXp);
  }
  ctx.saveActiveRun();
  ctx.emitHud();
  return true;
}

export function getNPCReadyTasks(ctx: EngineContext, npcId: string): TaskBoardQuest[] {
  const pid = ctx.player.professionId;
  return TASK_BOARD_QUESTS.filter(
    (q) =>
      q.issuerNpcId === npcId &&
      (q.professionId === pid || q.professionId === 'any') &&
      ctx.world.phase >= q.minPhase &&
      isTaskRequirementMet(ctx, q)
  );
}

export function getNPCOpportunity(ctx: EngineContext, npcId: string): {
  opportunity: NPCOpportunityDef | null;
  isMatch: boolean;
  claimed: boolean;
  sourceLabel: string;
} {
  const ev = ctx.getCurrentTownEvent();
  const res = resolveNPCScheduleEntry(
    npcId,
    ctx.world.hour,
    ctx.world.phase,
    ctx.world.weather,
    ev.type,
    ctx.world.incursionEnemiesRemaining > 0
  );
  const opp = res.entry.opportunity || null;
  if (!opp) {
    return { opportunity: null, isMatch: false, claimed: false, sourceLabel: res.sourceLabel };
  }
  const key = `${ctx.world.day}_${opp.id}`;
  return {
    opportunity: opp,
    isMatch: isOpportunityMatch(opp, ctx.player.professionId),
    claimed: ctx.world.claimedOpportunityKeys.includes(key),
    sourceLabel: res.sourceLabel,
  };
}

export function claimNPCOpportunity(ctx: EngineContext, npcId: string): boolean {
  const npc = ctx.npcs.find((n) => n.id === npcId);
  const { opportunity, claimed } = getNPCOpportunity(ctx, npcId);
  if (!npc || !opportunity || claimed) return false;

  const key = `${ctx.world.day}_${opportunity.id}`;
  ctx.world.claimedOpportunityKeys.push(key);

  if (opportunity.rewardGold) {
    ctx.player.gold += opportunity.rewardGold;
    soundEngine.playCoin();
  }
  if (opportunity.rewardItems) {
    for (const st of opportunity.rewardItems) {
      ctx.addItem(st.id, st.qty);
    }
  }
  if (opportunity.rewardBuff) {
    ctx.player.activeBuff = { ...opportunity.rewardBuff };
  }
  if (opportunity.rewardSkillXp) {
    ctx.grantSkillXp(opportunity.rewardSkillXp.skill, opportunity.rewardSkillXp.amount);
  }
  if (opportunity.rewardTownStats) {
    if (opportunity.rewardTownStats.army) {
      ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + opportunity.rewardTownStats.army);
    }
    if (opportunity.rewardTownStats.morale) {
      ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + opportunity.rewardTownStats.morale);
    }
    if (opportunity.rewardTownStats.food) {
      ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + opportunity.rewardTownStats.food);
    }
  }
  if (opportunity.rewardHeal) {
    if (opportunity.rewardHeal.hp) {
      ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + opportunity.rewardHeal.hp);
    }
    if (opportunity.rewardHeal.stamina) {
      ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + opportunity.rewardHeal.stamina);
      ctx.player.fatigue = Math.max(0, ctx.player.fatigue - 10);
    }
    if (opportunity.rewardHeal.focus) {
      ctx.player.focus = Math.min(ctx.player.maxFocus, ctx.player.focus + opportunity.rewardHeal.focus);
    }
  }
  if (opportunity.rewardQiStage && ctx.player.professionId === 'cultivator') {
    ctx.player.qiStage = Math.min(10, ctx.player.qiStage + opportunity.rewardQiStage);
  }

  npc.trust = Math.min(100, npc.trust + 6);
  npc.respect = Math.min(100, npc.respect + 5);
  npc.speechBubble = opportunity.title;
  npc.speechTimer = 3.5;

  soundEngine.playLevelUp();
  ctx.spawnParticles(npc.x * TILE_SIZE + 21, npc.y * TILE_SIZE + 21, getNPCDef(npcId).color, 12);
  ctx.pushToast(`${getNPCDef(npcId).name} · ${opportunity.title}: +35 Quest XP`, 'good');
  ctx.grantQuestXp(35, opportunity.title);
  ctx.syncActGoals();
  ctx.saveActiveRun();
  ctx.emitHud();
  return true;
}

export function getEndingContext(ctx: EngineContext): EndingContextSnapshot {
  const npcTrusts: Record<string, number> = {};
  for (const npc of ctx.npcs) {
    npcTrusts[npc.id] = npc.trust;
  }
  return {
    player: ctx.player,
    world: ctx.world,
    legacy: ctx.legacy,
    sickNpcCount: ctx.npcs.filter((n) => n.status === 'sick').length,
    npcTrusts,
  };
}

export function syncActGoals(ctx: EngineContext, silent = false) {
  if (!ctx.player || !ctx.world || ctx.syncingActGoals) return;
  ctx.syncingActGoals = true;
  try {
    const prevSet = new Set(ctx.world.completedActGoals || []);
    const progression = evaluateProfessionActProgression(ctx.player.professionId, getEndingContext(ctx));
    const newlyCompleted = progression.goals.filter((g) => g.completed && !prevSet.has(g.id));
    const merged = Array.from(new Set([...(ctx.world.completedActGoals || []), ...progression.completedIds]));
    ctx.world.completedActGoals = merged;

    if (!silent && !ctx.world.runEnded && newlyCompleted.length > 0) {
      for (const goal of newlyCompleted) {
        const xp = goal.act === 1 ? 40 : goal.act === 2 ? 60 : 85;
        const nextAct = progression.goals.find((g) => g.act === goal.act + 1);
        soundEngine.playLevelUp();
        if (nextAct) {
          const gateNote =
            ctx.world.phase >= nextAct.minPhase
              ? `Act ${nextAct.act === 2 ? 'II' : 'III'} unlocked!`
              : `Act ${nextAct.act === 2 ? 'II' : 'III'} opens in Phase ${nextAct.minPhase}.`;
          ctx.pushToast(`Act ${goal.act === 1 ? 'I' : 'II'} Complete (+${xp} Quest XP) · ${gateNote}`, 'good');
        } else {
          const prof = getProfessionById(ctx.player.professionId);
          ctx.pushToast(`Act III Complete (+${xp} Quest XP) · ${prof.name} Mastery ready for Climax!`, 'good');
        }
        ctx.grantQuestXp(xp, `${getProfessionById(ctx.player.professionId).name} Act ${goal.act}`);
      }
    }
  } finally {
    ctx.syncingActGoals = false;
  }
}

export function getActProgression(ctx: EngineContext) {
  return evaluateProfessionActProgression(ctx.player.professionId, getEndingContext(ctx));
}

export function resolveCampaignEnding(ctx: EngineContext) {
  if (ctx.world.runEnded) return;
  ctx.syncActGoals();
  resolveDay365Climax(ctx);
}

export function resolveDay365Climax(ctx: EngineContext) {
  const ending = evaluateProfessionEnding(ctx.player.professionId, getEndingContext(ctx));
  const townCollapsed =
    ctx.world.foodReserves <= 0 ||
    (ctx.world.armySupplies <= 0 && ctx.world.villageMorale <= 0);

  if (ctx.world.demonKingDefeated) {
    ctx.commitVictoryLegacy('VICTORY_SLAYER', ending.victorySummary);
    return;
  }
  if (ending.victory && !townCollapsed) {
    ctx.commitVictoryLegacy('VICTORY_SURVIVOR', ending.victorySummary);
    return;
  }
  ctx.commitFallenLegacy('FALLEN', ending.defeatSummary);
}

export function getJobClimaxStatus(ctx: EngineContext): EvaluatedJobClimax {
  const sickCount = ctx.npcs.filter((n) => n.status === 'sick').length;
  return evaluateJobClimax(ctx.player.professionId, {
    player: ctx.player,
    world: ctx.world,
    legacy: ctx.legacy,
    sickNpcCount: sickCount,
  });
}

export function attemptJobClimax(ctx: EngineContext): { ok: boolean; message: string } {
  if (ctx.world.climaxCompletedThisRun) {
    return { ok: false, message: 'This run’s Guild War Climax has already been anchored.' };
  }
  const status = getJobClimaxStatus(ctx);
  if (!status.allMet) {
    return { ok: false, message: 'Not all Climax requirements are fulfilled yet.' };
  }

  ctx.syncActGoals();
  const actCount = (ctx.world.completedActGoals || []).length;

  const def = JOB_CLIMAXES[ctx.player.professionId];
  ctx.world.climaxCompletedThisRun = true;

  if (def.worldReward.army) {
    ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + def.worldReward.army);
  }
  if (def.worldReward.morale) {
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + def.worldReward.morale + (actCount >= 2 ? 5 : 0));
  } else if (actCount >= 2) {
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 5);
  }
  if (def.worldReward.food) {
    ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + def.worldReward.food);
  }
  if (def.worldReward.threatDelta) {
    ctx.world.demonThreat = Math.max(0, Number((ctx.world.demonThreat + def.worldReward.threatDelta).toFixed(1)));
  }
  if (def.worldReward.gold) {
    ctx.player.gold += def.worldReward.gold;
  }

  if (ctx.player.professionId === 'alchemist') {
    for (const npc of ctx.npcs) {
      if (npc.status === 'sick') {
        npc.status = 'alive';
        ctx.world.patientsHealed += 1;
      }
    }
    ctx.world.plagueActiveCount = 0;
    ctx.world.plagueCuredThisRun = true;
  }

  const updatedClimaxes = Array.from(
    new Set<ProfessionId>([...(ctx.legacy.completedJobClimaxes || []), ctx.player.professionId])
  );
  ctx.legacy = {
    ...ctx.legacy,
    ...def.legacyFlagUpdates,
    completedJobClimaxes: updatedClimaxes,
  };
  saveLegacy(ctx.legacy);

  ctx.grantQuestXp(80 + (actCount >= 3 ? 30 : 0), def.title);
  ctx.syncActGoals();
  soundEngine.playLevelUp();
  ctx.spawnParticles(ctx.player.x * TILE_SIZE + 21, ctx.player.y * TILE_SIZE + 21, '#fde047', 24);
  ctx.pushToast(
    `WAR CLIMAX COMPLETE · ${def.title} (${updatedClimaxes.length}/16 Voices United!)`,
    'good'
  );
  ctx.saveActiveRun();
  ctx.emitHud();
  return { ok: true, message: `${def.title} anchored into the United 16 Voices!` };
}

export function getNPCSummaries(ctx: EngineContext): NPCHudSummary[] {
  return ctx.npcs.map((npc) => {
    const def = getNPCDef(npc.id);
    const { opportunity, isMatch, claimed } = ctx.getNPCOpportunity(npc.id);
    const isCommuting =
      npc.zone !== npc.targetZone || Math.hypot(npc.targetX - npc.x, npc.targetY - npc.y) > 0.35;
    const storyEval = evaluateNPCStoryStep(npc, ctx.player, ctx.world, ctx.npcs);
    const baseQuestReady = !npc.questCompleted && storyEval.requirementMet ? 1 : 0;
    const readyTasks = ctx.getNPCReadyTasks(npc.id).length + baseQuestReady;

    return {
      id: npc.id,
      name: def.name,
      role: def.role,
      color: def.color,
      zone: npc.zone,
      targetZone: npc.targetZone,
      zoneName: WORLD_MAPS[npc.zone].name,
      activity: npc.currentActivity,
      isMoving: isCommuting,
      status: npc.status,
      trust: npc.trust,
      relationships: (def.relationships || []).map(
        (r) => `${r.kind}: ${getNPCDef(r.npcId).name} — ${r.note}`
      ),
      hasOpportunityForPlayer: Boolean(opportunity && isMatch && !claimed),
      opportunityTitle: opportunity ? opportunity.title : null,
      opportunityClaimed: claimed,
      readyTaskCount: readyTasks,
      questStep: storyEval.currentStepIndex,
      questTotalSteps: storyEval.totalSteps,
      questCompleted: storyEval.completed,
      questCurrentTitle: storyEval.currentStep?.title || null,
      questRequirementSummary: storyEval.requirementSummary,
      questReady: storyEval.requirementMet,
      questOutcome: storyEval.outcomeText,
    };
  });
}
