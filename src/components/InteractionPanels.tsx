import React, { useEffect, useState } from 'react';
import { X, Clock, Sparkles } from 'lucide-react';
import { GameEngine } from '../game/engine/GameEngine';
import { getItem } from '../game/data/itemsAndRecipes';
import { WORLD_MAPS } from '../game/data/maps';
import { getEffectiveNPCScheduleForDay, getNPCDef } from '../game/data/npcs';
import { soundEngine } from '../game/audio/soundEngine';
import {
  getRuneDef,
  getRuneFamily,
  getPairFamilyLabel,
  getRunePairKey,
  getRuneResonance,
  getRuneResonanceById,
  RUNE_ORDER,
  RUNES,
} from '../game/data/runes';
import {
  estimateExperimentStability,
  getKnownSpellIds,
  getSpellQuality,
  RUNE_INSIGHT_COSTS,
  type RuneInsightSpend,
} from '../game/systems/runeExperimentation';
import { ActivePanelType, ExperimentMode, RuneExperimentResult, RuneId } from '../game/types';

interface InteractionPanelsProps {
  panel: ActivePanelType;
  contextId?: string;
  engine: GameEngine;
  onClose: () => void;
}

export const InteractionPanels: React.FC<InteractionPanelsProps> = ({
  panel,
  contextId,
  engine,
  onClose,
}) => {
  const [, setTick] = useState(0);
  const refresh = () => {
    setTick((t) => t + 1);
    engine.emitHud();
  };

  if (!panel || panel === 'JOURNAL_MAP' || panel === 'TASK_BOARD') return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-2xl bg-[#121720] border border-slate-700 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0d1118]">
          <h2 className="font-display text-lg font-bold text-amber-200">
            {panel === 'NPC_DIALOG' && contextId ? getNPCDef(contextId).name :
             panel === 'SMITHY_FORGE' ? 'Master Smithy Anvil' :
             panel === 'FISHING' ? 'Harbor & River Fishing' :
             panel === 'MAGE_GRIMOIRE' ? 'Arcane Grimoire & Rune Altar' :
             panel === 'ALCHEMY_LAB' ? 'Apothecary Lab' :
             panel === 'COOKING_HEARTH' ? 'Kitchen Hearth' :
             panel === 'TAILOR_LOOM' ? 'Tailor Loom' :
             panel === 'BARD_CHRONICLE' ? 'Chronicle Stage' :
             panel === 'NOBLE_DECREE' ? 'Magistrate Decree Ledger' :
             panel === 'MERCHANT_LEDGER' ? 'Morning Market Ledger' :
             panel === 'CULTIVATOR_SHRINE' ? 'Summit Meditation Shrine' :
             'Garrison Supply Banner'}
          </h2>
          <button
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            aria-label="Close panel"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4 text-sm">
          {panel === 'NPC_DIALOG' && contextId && (
            <NPCDialogBody npcId={contextId} engine={engine} onRefresh={refresh} />
          )}
          {panel === 'SMITHY_FORGE' && <SmithyForgeBody engine={engine} onRefresh={refresh} />}
          {panel === 'FISHING' && <FishingBody engine={engine} onRefresh={refresh} />}
          {panel === 'MAGE_GRIMOIRE' && <MageGrimoireBody engine={engine} onRefresh={refresh} />}
          {panel === 'ALCHEMY_LAB' && <AlchemyBody engine={engine} onRefresh={refresh} />}
          {panel === 'COOKING_HEARTH' && <CookingBody engine={engine} onRefresh={refresh} />}
          {panel === 'TAILOR_LOOM' && <TailorBody engine={engine} onRefresh={refresh} />}
          {panel === 'BARD_CHRONICLE' && <BardBody engine={engine} onRefresh={refresh} />}
          {panel === 'NOBLE_DECREE' && <NobleBody engine={engine} onRefresh={refresh} />}
          {panel === 'MERCHANT_LEDGER' && <MerchantBody engine={engine} onRefresh={refresh} />}
          {panel === 'CULTIVATOR_SHRINE' && <CultivatorBody engine={engine} onRefresh={refresh} />}
          {panel === 'ARMY_SUPPLY' && <ArmySupplyBody engine={engine} onRefresh={refresh} />}
        </div>
      </div>
    </div>
  );
};

// 1. NPC DIALOG
const NPCDialogBody: React.FC<{ npcId: string; engine: GameEngine; onRefresh: () => void }> = ({
  npcId,
  engine,
  onRefresh,
}) => {
  const def = getNPCDef(npcId);
  const npc = engine.npcs.find((n) => n.id === npcId)!;
  const basePhaseLines = def.dialogsByPhase[engine.world.phase];
  const phaseLines = [...basePhaseLines];
  if (npcId === 'orin' && engine.player.professionId === 'mage') {
    const knowledge = engine.player.runeKnowledge;
    const tested = Object.values(knowledge.pairs).filter((p) => p.state !== 'unknown');
    const latest = [...tested].sort((a, b) => b.lastTestedDay - a.lastTestedDay)[0];
    if (tested.length === 0) {
      phaseLines.push(
        'Start with two runes you already trust. The altar will tell you what the books cannot.'
      );
    } else if (latest?.bestOutcome === 'breakthrough') {
      phaseLines.push(
        'A breakthrough already? Good. Write it down before the ley lines forget it for you.'
      );
    } else if (latest?.bestOutcome === 'backfire') {
      phaseLines.push(
        'I smelled the scorch from the tower. A backfire is still data — just expensive data.'
      );
    } else if (tested.length >= 6) {
      phaseLines.push(
        `${tested.length} resonances documented. You are no longer repeating my notes; you are writing new ones.`
      );
    } else {
      phaseLines.push(
        `${tested.length} resonance${tested.length === 1 ? '' : 's'} so far. Push one unknown pair and bring me the result.`
      );
    }
    if (knowledge.anomalies.length > 0) {
      phaseLines.push(
        `Those ${knowledge.anomalies.length} rune scar${knowledge.anomalies.length === 1 ? '' : 's'} will keep biting until repaired. Do not pretend otherwise.`
      );
    }
  }
  const [lineIdx] = useState(() => {
    npc.talkCount += 1;
    npc.trust = Math.min(100, npc.trust + 4);
    return npc.talkCount % phaseLines.length;
  });

  const [showSchedule, setShowSchedule] = useState(false);

  const hasQuestItem = engine.getItemCount(def.questItemRequired) > 0;
  const reqItemName = getItem(def.questItemRequired).name;

  const oppState = engine.getNPCOpportunity(npcId);
  const readyTasks = engine.getNPCReadyTasks(npcId);
  const activeEv = engine.getCurrentTownEvent();
  const todaySched = getEffectiveNPCScheduleForDay(
    npcId,
    activeEv.type,
    engine.world.incursionEnemiesRemaining > 0
  );

  const handleTurnIn = () => {
    if (engine.completeNpcQuest(npcId)) {
      onRefresh();
    }
  };

  const handleExtractSecret = () => {
    if (!npc.secretDiscovered) {
      npc.secretDiscovered = true;
      if (!engine.world.secretsFound.includes(def.secret)) {
        engine.world.secretsFound.push(def.secret);
      }
      engine.grantSkillXp('stealth', 35);
      soundEngine.playSpell();
      engine.pushToast(`Uncovered secret about ${def.name}!`, 'good');
      onRefresh();
    }
  };

  const handleCollectTestimony = () => {
    if (!npc.testimonyCollected) {
      npc.testimonyCollected = true;
      if (!engine.world.testimoniesCollected.includes(`${def.name}: ${def.testimony}`)) {
        engine.world.testimoniesCollected.push(`${def.name}: ${def.testimony}`);
      }
      engine.grantSkillXp('lore', 35);
      soundEngine.playUiClick();
      engine.pushToast(`Recorded ${def.name}'s testimony.`, 'good');
      onRefresh();
    }
  };

  const handleHealNpc = () => {
    const res = engine.cureOrTreatNpc(npcId);
    if (!res.ok) {
      engine.pushToast(res.message, 'warn');
    }
    onRefresh();
  };

  const hasCureItem = engine.getItemCount('plague_panacea') > 0 || engine.getItemCount('herbal_tonic') > 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span className="flex flex-wrap items-center gap-2">
          <span>
            {def.role} · {WORLD_MAPS[npc.zone].name} · {npc.currentActivity}
          </span>
          {npc.status === 'sick' && (
            <span className="px-2 py-0.5 rounded bg-purple-900/70 border border-purple-500/40 text-purple-200 font-semibold">
              Demon Plague
            </span>
          )}
        </span>
        <div className="flex items-center gap-3">
          <span className="font-mono tabular-nums text-amber-300">
            Trust {npc.trust}% · Respect {npc.respect}%
          </span>
          <button
            onClick={() => {
              soundEngine.playUiClick();
              setShowSchedule((s) => !s);
            }}
            className="flex items-center gap-1 text-sky-300 hover:text-sky-200 underline underline-offset-2 cursor-pointer"
          >
            <Clock className="w-3 h-3" />
            <span>{showSchedule ? 'Hide Schedule' : 'View Schedule'}</span>
          </button>
        </div>
      </div>

      <div className="p-4 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 leading-relaxed">
        "{phaseLines[lineIdx]}"
      </div>

      {/* Active Schedule Window of Opportunity */}
      {oppState.opportunity && (
        <div
          className={`p-3.5 rounded-lg border space-y-2 ${
            oppState.claimed
              ? 'bg-slate-900/50 border-slate-800 opacity-75'
              : oppState.isMatch
                ? 'bg-[#0f1d1b] border-emerald-600/60'
                : 'bg-slate-900/90 border-amber-600/40'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>
                {oppState.sourceLabel} Window: {oppState.opportunity.title}
              </span>
            </div>
            <span className="text-[11px] text-slate-400">
              {oppState.isMatch ? 'Class Affinity Bonus Active' : 'Open Community Window'}
            </span>
          </div>
          <p className="text-xs text-slate-300">{oppState.opportunity.description}</p>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <span className="text-emerald-200 font-medium">{oppState.opportunity.rewardSummary}</span>
            {oppState.claimed ? (
              <span className="text-[11px] font-semibold text-emerald-400">Claimed Today</span>
            ) : (
              <button
                onClick={() => {
                  engine.claimNPCOpportunity(npcId);
                  onRefresh();
                }}
                className="px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
              >
                {oppState.opportunity.actionLabel}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Ready In-Person Task Board Contracts (+20% Gold Bonus) */}
      {readyTasks.length > 0 && (
        <div className="p-3.5 rounded-lg bg-[#161a24] border border-amber-600/50 space-y-2.5">
          <div className="text-xs font-semibold text-amber-200">
            Ready Task Board Contracts (In-Person Delivery: +20% Bonus Gold & +5 Trust)
          </div>
          <div className="space-y-2">
            {readyTasks.map((t) => (
              <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 text-xs border-t border-slate-800/80 pt-2">
                <div className="min-w-0">
                  <div className="font-semibold text-white">{t.title}</div>
                  <div className="text-[11px] text-emerald-300">{t.rewardSummary}</div>
                </div>
                <button
                  onClick={() => {
                    engine.completeTask(t.id, npcId);
                    onRefresh();
                  }}
                  className="px-3.5 py-1.5 rounded-md bg-amber-600 hover:bg-amber-500 text-slate-950 font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Deliver in Person
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Expandable Today's Routine */}
      {showSchedule && (
        <div className="p-3.5 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2 text-xs">
          <div className="font-semibold text-sky-300">
            Today’s Timetable ({todaySched.label})
          </div>
          <div className="space-y-1.5">
            {todaySched.entries.map((slot, i) => {
              const activeNow = engine.world.hour >= slot.startHour && engine.world.hour < slot.endHour;
              return (
                <div
                  key={i}
                  className={`flex flex-wrap items-center justify-between gap-2 py-1 border-b border-slate-900 last:border-0 ${
                    activeNow ? 'text-amber-200 font-medium' : 'text-slate-400'
                  }`}
                >
                  <span className="font-mono tabular-nums">
                    {String(slot.startHour).padStart(2, '0')}:00–{String(slot.endHour).padStart(2, '0')}:00 · {WORLD_MAPS[slot.zone].name}
                  </span>
                  <span className="truncate">
                    {slot.activity}
                    {slot.opportunity ? ` (${slot.opportunity.title})` : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {engine.legacy.officialChronicle !== 'none' && (
        <div className="text-xs text-slate-400 italic">
          {engine.legacy.officialChronicle === 'heroic_myth'
            ? `"Everyone still sings the Heroic Myth from the last chronicle—it keeps our spirits steady."`
            : engine.legacy.officialChronicle === 'raw_truth'
              ? `"That old Bard wrote down the brutal truth. Nobody trusts easy promises anymore."`
              : `"The official leaflets say we’re winning, though rations grow thinner."`}
        </div>
      )}

      {def.relationships && def.relationships.length > 0 && (
        <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1 text-xs">
          <div className="font-semibold text-amber-200">Town Relationships</div>
          {def.relationships.map((rel, idx) => (
            <div key={idx} className="text-slate-300 text-[11px]">
              <span className="text-amber-300 font-medium">{rel.kind}</span> ({getNPCDef(rel.npcId).name}) — {rel.note}
            </div>
          ))}
        </div>
      )}

      {npc.secretDiscovered && (
        <div className="p-3 rounded-lg bg-purple-950/30 border border-purple-700/40 text-xs text-purple-200">
          Secret Known: {def.secret}
        </div>
      )}

      {npc.testimonyCollected && (
        <div className="p-3 rounded-lg bg-pink-950/30 border border-pink-700/40 text-xs text-pink-200">
          Testimony Recorded: "{def.testimony}"
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
        {!npc.questCompleted && (
          <button
            onClick={handleTurnIn}
            disabled={!hasQuestItem}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${
              hasQuestItem
                ? 'bg-amber-600 hover:bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            {def.questTitle}: Give {reqItemName} (+{def.questRewardGold}g · +75 XP)
          </button>
        )}

        {(engine.player.professionId === 'rogue' || npc.trust >= 40) && !npc.secretDiscovered && (
          <button
            onClick={handleExtractSecret}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-purple-200 border border-purple-500/40 cursor-pointer"
          >
            Probe Hidden Secret
          </button>
        )}

        {(engine.player.professionId === 'bard' || npc.talkCount >= 2) && !npc.testimonyCollected && (
          <button
            onClick={handleCollectTestimony}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-pink-200 border border-pink-500/40 cursor-pointer"
          >
            Record Testimony
          </button>
        )}

        {(npc.status === 'sick' || engine.getItemCount('herbal_tonic') > 0) && (
          <button
            disabled={npc.status === 'sick' && !hasCureItem}
            onClick={handleHealNpc}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${
              npc.status === 'sick'
                ? hasCureItem
                  ? 'bg-purple-600 hover:bg-purple-500 text-white font-semibold'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                : 'bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-cyan-500/40'
            }`}
          >
            {npc.status === 'sick'
              ? hasCureItem
                ? 'Cure Plague (Panacea / Moonleaf Tonic)'
                : 'Cure Plague (Need Panacea or Moonleaf Tonic)'
              : 'Offer Moonleaf Tonic (+Morale)'}
          </button>
        )}
      </div>
    </div>
  );
};

// 2. SMITHY ANVIL MINI-GAME & SMELTER
const SmithyForgeBody: React.FC<{ engine: GameEngine; onRefresh: () => void }> = ({ engine, onRefresh }) => {
  const [recipe, setRecipe] = useState<'steel_blade' | 'demon_slayer' | 'ultima_esperanza'>('steel_blade');
  const [forging, setForging] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [strikes, setStrikes] = useState<number[]>([]);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const overdrive = Boolean(engine.world.forgeOverdriveActive);

  useEffect(() => {
    if (!forging) return;
    let raf = 0;
    let t = 0;
    const step = () => {
      t += overdrive ? 0.032 : 0.045;
      setCursor((Math.sin(t) + 1) / 2);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [forging, overdrive]);

  const recipes = {
    steel_blade: { name: 'Tempered Steel Blade', req: { iron_ore: 2, coal: 2 } },
    demon_slayer: { name: 'Matademonios', req: { iron_ore: 2, coal: 2, demon_ichor: 1 } },
    ultima_esperanza: {
      name: 'Última Esperanza (Legendary)',
      req: { abyssal_ore: 2, spirit_wood: 1, coal: 2 },
    },
  };

  const forgeCost = engine.player.fatigue >= 70 ? Math.ceil(12 * 1.25) : 12;
  const hasForgeStamina = engine.player.fatigue < 95 && engine.player.stamina >= forgeCost;
  const smeltCost = engine.player.fatigue >= 70 ? Math.ceil(4 * 1.25) : 4;
  const hasSmeltStamina = engine.player.fatigue < 95 && engine.player.stamina >= smeltCost;

  const canAfford = (rKey: keyof typeof recipes) => {
    return Object.entries(recipes[rKey].req).every(([id, q]) => engine.getItemCount(id) >= q);
  };

  const burnCharcoal = () => {
    if (engine.getItemCount('wood_common') < 2) return;
    if (!engine.consumeActionEffort(4, 3, 'burn charcoal')) return;
    engine.removeItem('wood_common', 2);
    engine.addItem('coal', 2);
    engine.grantSkillXp('smithing', 10);
    engine.advanceMinutes(45);
    soundEngine.playAnvil(false);
    setResultMsg('Kiln burned Oak Timber x2 into Black Coal x2!');
    onRefresh();
  };

  const smeltSteelContract = () => {
    if (engine.getItemCount('iron_ore') < 1 || engine.getItemCount('coal') < 1) return;
    if (!engine.consumeActionEffort(4, 3, 'smelt iron stock')) return;
    engine.removeItem('iron_ore', 1);
    engine.removeItem('coal', 1);
    engine.player.gold += 24;
    engine.world.armySupplies = Math.min(100, engine.world.armySupplies + 3);
    engine.grantSkillXp('smithing', 14);
    engine.advanceMinutes(45);
    soundEngine.playCoin();
    setResultMsg('Cast garrison fittings (+24g, +3 Army Supplies).');
    onRefresh();
  };

  const startForge = () => {
    if (!canAfford(recipe)) return;
    if (!engine.consumeActionEffort(12, 8, 'forge')) return;
    Object.entries(recipes[recipe].req).forEach(([id, q]) => engine.removeItem(id, q));
    setResultMsg(null);
    setStrikes([]);
    setForging(true);
    soundEngine.playAnvil(false);
  };

  const handleStrike = () => {
    const spread = overdrive ? 1.5 : 2.4;
    const rawAcc = Math.max(0, 1 - Math.abs(cursor - 0.5) * spread);
    const score = Math.min(100, Math.round(rawAcc * 100) + (overdrive ? 15 : 0));
    const perfect = score >= 75;
    soundEngine.playAnvil(perfect);
    const next = [...strikes, score];
    setStrikes(next);

    if (next.length >= 3) {
      setForging(false);
      engine.world.forgeOverdriveActive = false;
      const avg = Math.min(100, Math.round(next.reduce((a, b) => a + b, 0) / 3));
      const outId = avg < 30 ? 'broken_sword' : recipe;
      engine.addItem(outId, 1);
      engine.equipItem(outId);
      engine.grantSkillXp('smithing', 24 + Math.round(avg * 0.25));
      engine.advanceHours(3, false);
      setResultMsg(`Forged ${getItem(outId).name} (${avg}% Temper Quality)!`);
      onRefresh();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 font-mono-num">
        <span>STA {Math.round(engine.player.stamina)}/{engine.player.maxStamina} · FAT {Math.round(engine.player.fatigue)}% ({forgeCost} STA · 3h per forge)</span>
        {overdrive && <span className="text-amber-300 font-semibold">Appraisal Eye Active (2x Sweet Spot)</span>}
      </div>

      {/* Smelting Furnace Quick Utilities */}
      <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="text-slate-300 font-mono-num">
          Stock: Timber {engine.getItemCount('wood_common')} · Iron {engine.getItemCount('iron_ore')} · Coal {engine.getItemCount('coal')}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={forging || !hasSmeltStamina || engine.getItemCount('wood_common') < 2}
            onClick={burnCharcoal}
            className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-45 border border-slate-700 text-amber-200 cursor-pointer"
          >
            Burn Timber x2 → Coal x2 ({smeltCost} STA)
          </button>
          <button
            disabled={forging || !hasSmeltStamina || engine.getItemCount('iron_ore') < 1 || engine.getItemCount('coal') < 1}
            onClick={smeltSteelContract}
            className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-45 border border-slate-700 text-emerald-200 cursor-pointer"
          >
            Smelt Garrison Fittings (+24g)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {(Object.keys(recipes) as Array<keyof typeof recipes>).map((k) => (
          <button
            key={k}
            disabled={forging}
            onClick={() => setRecipe(k)}
            className={`p-3 rounded-lg border text-left text-xs cursor-pointer ${
              recipe === k ? 'bg-slate-800 border-amber-500' : 'bg-slate-900 border-slate-800'
            }`}
          >
            <div className="font-semibold text-amber-200">{recipes[k].name}</div>
            <div className="text-slate-400 mt-1">
              {Object.entries(recipes[k].req)
                .map(([id, q]) => `${getItem(id).name} x${q} (${engine.getItemCount(id)})`)
                .join(' · ')}
            </div>
          </button>
        ))}
      </div>

      {forging ? (
        <div className="p-4 rounded-lg bg-slate-900 border border-amber-600/40 space-y-3">
          <div className="flex justify-between text-xs font-mono-num text-amber-200">
            <span>Strike {strikes.length + 1} of 3</span>
            <span>Scores: {strikes.join('% · ')}{strikes.length ? '%' : 'None yet'}</span>
          </div>
          <div className="relative h-7 bg-slate-950 rounded border border-slate-700 overflow-hidden">
            <div
              className={`absolute inset-y-0 bg-amber-500/35 border-x border-amber-400 ${
                overdrive ? 'left-[26%] right-[26%]' : 'left-[38%] right-[38%]'
              }`}
            />
            <div
              className="absolute inset-y-0 w-2 bg-white shadow-[0_0_8px_#fff]"
              style={{ left: `calc(${cursor * 100}% - 4px)` }}
            />
          </div>
          <button
            onClick={handleStrike}
            className="w-full py-2.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-semibold rounded-lg cursor-pointer"
          >
            Hammer Steel!
          </button>
        </div>
      ) : (
        <button
          onClick={startForge}
          disabled={!canAfford(recipe) || !hasForgeStamina}
          className={`w-full py-2.5 rounded-lg font-semibold cursor-pointer ${
            canAfford(recipe) && hasForgeStamina
              ? 'bg-amber-600 hover:bg-amber-500 text-slate-950'
              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
          }`}
        >
          {engine.player.fatigue >= 95
            ? 'Exhausted — Use [T] Rest or Sleep First'
            : hasForgeStamina
              ? `Begin Forging (${recipes[recipe].name} · ${forgeCost} STA)`
              : `Need ${forgeCost} Stamina to Forge`}
        </button>
      )}

      {resultMsg && <div className="text-xs text-emerald-300 font-medium">{resultMsg}</div>}
    </div>
  );
};

// 3. FISHING MINI-GAME
const FishingBody: React.FC<{ engine: GameEngine; onRefresh: () => void }> = ({ engine, onRefresh }) => {
  const [phase, setPhase] = useState<'idle' | 'waiting' | 'bite'>('idle');
  const [barPos, setBarPos] = useState(0);
  const [msg, setMsg] = useState('Cast your line into the current and wait for a tug.');

  useEffect(() => {
    if (phase !== 'waiting') return;
    const delay = 1000 + Math.random() * 1300;
    const timer = setTimeout(() => {
      soundEngine.playSplash();
      setPhase('bite');
      setMsg('Bite! Reel in when the needle hits the cyan zone!');
    }, delay);
    return () => clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'bite') return;
    let raf = 0;
    let t = 0;
    const loop = () => {
      t += 0.06;
      setBarPos((Math.sin(t) + 1) / 2);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const reelIn = () => {
    const good = Math.abs(barPos - 0.5) < 0.25;
    if (good) {
      const rareChance = engine.player.professionId === 'fisher' ? 0.32 : 0.22;
      const rare = engine.world.phase >= 2 && Math.random() < rareChance;
      const item = rare ? 'sleepless_fish' : 'river_fish';
      engine.addItem(item, 1);
      engine.grantSkillXp('fishing', rare ? 36 : 14);
      engine.advanceHours(1, false);
      soundEngine.playCoin();
      setMsg(`Caught ${getItem(item).name}!`);
      if (rare) {
        engine.world.fishRelicFoundThisRun = true;
        engine.legacy.fishRelicFound = true;
      }
    } else {
      soundEngine.playSplash();
      setMsg('The line slipped! Cast again.');
    }
    setPhase('idle');
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-300">{msg}</p>
      {phase === 'bite' && (
        <div className="relative h-7 bg-slate-950 rounded border border-slate-700 overflow-hidden">
          <div className="absolute inset-y-0 left-[32%] right-[32%] bg-sky-500/35 border-x border-sky-400" />
          <div className="absolute inset-y-0 w-2 bg-white" style={{ left: `calc(${barPos * 100}% - 4px)` }} />
        </div>
      )}
      {phase === 'idle' && (() => {
        const castCost = engine.player.fatigue >= 70 ? Math.ceil(4 * 1.25) : 4;
        const canCastLine = engine.player.fatigue < 95 && engine.player.stamina >= castCost;
        return (
          <div className="space-y-2">
            <div className="text-xs text-slate-400 font-mono-num">
              STA {Math.round(engine.player.stamina)}/{engine.player.maxStamina} · FAT {Math.round(engine.player.fatigue)}%
            </div>
            <button
              disabled={!canCastLine}
              onClick={() => {
                if (!engine.consumeActionEffort(4, 3, 'cast line')) return;
                soundEngine.playSplash();
                setPhase('waiting');
                setMsg('Watching ripples...');
                onRefresh();
              }}
              className="px-6 py-2.5 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold rounded-lg cursor-pointer"
            >
              {engine.player.fatigue >= 95 ? 'Exhausted — Rest First' : `Cast Line (${castCost} STA)`}
            </button>
          </div>
        );
      })()}
      {phase === 'waiting' && (
        <div className="text-xs text-sky-300 font-mono-num">Waiting for bite...</div>
      )}
      {phase === 'bite' && (
        <button
          onClick={reelIn}
          className="px-6 py-2.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-semibold rounded-lg cursor-pointer"
        >
          Reel Catch!
        </button>
      )}
    </div>
  );
};

// 4. MAGE GRIMOIRE
const MageGrimoireBody: React.FC<{ engine: GameEngine; onRefresh: () => void }> = ({ engine, onRefresh }) => {
  const knowledge = engine.player.runeKnowledge;
  const [tab, setTab] = useState<'altar' | 'journal' | 'loadout' | 'insight'>('altar');
  const [selected, setSelected] = useState<RuneId[]>([]);
  const [anchor, setAnchor] = useState<RuneId | ''>('');
  const [mode, setMode] = useState<ExperimentMode>('standard');
  const [log, setLog] = useState('Select two runes and 1 Mana Shard. Unknown pairs are discovered by experimenting.');
  const [result, setResult] = useState<RuneExperimentResult | null>(null);

  const unlocked = knowledge.unlockedRunes;
  const baseFocus = mode === 'push' ? 16 : 12;
  const totalFocus = baseFocus + (anchor ? 2 : 0);
  const focusRatio = engine.player.focus / Math.max(1, engine.player.maxFocus);
  const preview = selected.length === 2 ? engine.getRunePairPreview(selected[0], selected[1]) : null;
  const stability =
    selected.length === 2
      ? estimateExperimentStability(
          knowledge,
          selected[0],
          selected[1],
          engine.player.skills.arcana.level,
          focusRatio,
          mode,
          anchor || undefined
        )
      : 0;
  const pairKey = selected.length === 2 ? getRunePairKey(selected[0], selected[1]) : null;
  const pairKnowledge = pairKey ? knowledge.pairs[pairKey] : null;
  const knownSpells = getKnownSpellIds(knowledge);
  const canExperiment =
    selected.length === 2 &&
    engine.getItemCount('mana_crystal') >= 1 &&
    engine.player.focus >= totalFocus &&
    engine.player.fatigue < 95 &&
    engine.player.stamina >= 4;

  const toggle = (r: RuneId) => {
    setSelected((prev) =>
      prev.includes(r) ? prev.filter((x) => x !== r) : prev.length < 2 ? [...prev, r] : [prev[1], r]
    );
    if (anchor === r) setAnchor('');
  };

  const runExperiment = () => {
    if (selected.length !== 2) return;
    const next = engine.experimentRunes([selected[0], selected[1]], mode, anchor || undefined);
    if (next) {
      setResult(next);
      setLog(next.message);
      onRefresh();
    }
  };

  const spend = (kind: RuneInsightSpend, key?: string) => {
    const next = engine.spendRuneInsight(kind, key);
    setLog(next.message);
    onRefresh();
  };

  const outcomeColor =
    result?.outcome === 'backfire'
      ? 'text-rose-300 border-rose-500/50 bg-rose-950/30'
      : result?.outcome === 'breakthrough'
        ? 'text-amber-200 border-amber-400/50 bg-amber-950/30'
        : result?.outcome === 'imperfect'
          ? 'text-orange-200 border-orange-400/50 bg-orange-950/30'
          : 'text-emerald-200 border-emerald-400/50 bg-emerald-950/30';

  const journalPairs = Object.values(knowledge.pairs)
    .filter((p) => {
      const [a, b] = p.pairKey.split('+') as [RuneId, RuneId];
      return unlocked.includes(a) && unlocked.includes(b);
    })
    .sort((a, b) => {
      const [a1, a2] = a.pairKey.split('+') as [RuneId, RuneId];
      const [b1, b2] = b.pairKey.split('+') as [RuneId, RuneId];
      return (
        RUNE_ORDER.indexOf(a1) * 10 + RUNE_ORDER.indexOf(a2) -
        (RUNE_ORDER.indexOf(b1) * 10 + RUNE_ORDER.indexOf(b2))
      );
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {(['altar', 'journal', 'loadout', 'insight'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
              tab === t ? 'bg-blue-600 text-white' : 'bg-slate-900 text-slate-300 border border-slate-700'
            }`}
          >
            {t}
          </button>
        ))}
        <span className="ml-auto text-[11px] font-mono-num text-slate-400 self-center">
          Insight {knowledge.insight} · Scars {knowledge.anomalies.length}
        </span>
      </div>

      {tab === 'altar' && (
        <div className="space-y-4">
          <div className="text-xs text-slate-300">
            Mana Shards: <span className="font-mono-num text-sky-300">{engine.getItemCount('mana_crystal')}</span> · Focus: <span className="font-mono-num text-amber-300">{Math.round(engine.player.focus)}/{engine.player.maxFocus}</span> · Arcana Lv.{engine.player.skills.arcana.level}
          </div>

          <div>
            <div className="text-[11px] uppercase tracking-wide text-slate-400 mb-1.5">Runes</div>
            <div className="flex flex-wrap gap-2">
              {RUNE_ORDER.map((r) => {
                const def = RUNES[r];
                const isUnlocked = unlocked.includes(r);
                return (
                  <button
                    key={r}
                    disabled={!isUnlocked}
                    onClick={() => toggle(r)}
                    title={isUnlocked ? def.description : 'Undiscovered rune'}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      selected.includes(r)
                        ? 'bg-blue-600 border-blue-400 text-white'
                        : isUnlocked
                          ? 'bg-slate-900 border-slate-700 text-slate-300'
                          : 'bg-slate-950 border-slate-800 text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    {isUnlocked ? def.name : '???'}
                  </button>
                );
              })}
            </div>
          </div>

          {knowledge.thirdRuneUnlocked && (
            <div>
              <div className="text-[11px] uppercase tracking-wide text-slate-400 mb-1.5">Anchor rune (optional, +stability)</div>
              <select
                value={anchor}
                onChange={(e) => setAnchor(e.target.value as RuneId | '')}
                className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200"
              >
                <option value="">No anchor</option>
                {unlocked.map((r) => (
                  <option key={r} value={r}>
                    {RUNES[r].name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {(['careful', 'standard', 'push'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold capitalize cursor-pointer ${
                  mode === m
                    ? m === 'push'
                      ? 'bg-rose-700 border-rose-500 text-white'
                      : m === 'careful'
                        ? 'bg-emerald-700 border-emerald-500 text-white'
                        : 'bg-blue-600 border-blue-400 text-white'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {preview && (
            <div className="rounded-lg border border-slate-700 bg-slate-950/60 p-3 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-200 font-semibold">
                  {preview.pair.spellId ? preview.resonance.name : 'Uncharted resonance'}
                </span>
                <span className={stability >= 0.65 ? 'text-emerald-300' : stability >= 0.45 ? 'text-amber-300' : 'text-rose-300'}>
                  Stability {Math.round(stability * 100)}%
                </span>
              </div>
              <div className="text-slate-400">
                {preview.family} · {RUNES[selected[0]].name} ({RUNES[selected[0]].aspects.join('/')}) + {RUNES[selected[1]].name} ({RUNES[selected[1]].aspects.join('/')})
              </div>
              <div className="text-slate-400">
                {preview.pair.spellId
                  ? preview.resonance.description
                  : 'Hypothesis: the aspects suggest a result, but only experiment will name it.'}
              </div>
              {preview.pair.spellId && (
                <div className="text-slate-500">
                  Mastery {preview.pair.mastery}/3 · Best: {preview.pair.bestOutcome}
                  {preview.pair.stabilized ? ' · Stabilized' : ''}
                </div>
              )}
            </div>
          )}

          <button
            onClick={runExperiment}
            disabled={!canExperiment}
            className={`px-5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              canExperiment
                ? 'bg-blue-600 hover:bg-blue-500 text-white'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            Experiment ({totalFocus} Focus · 1 Shard · 4 STA)
          </button>
          <div className="text-xs text-sky-300">{log}</div>

          {result && (
            <div className={`rounded-lg border p-3 text-xs space-y-1 ${outcomeColor}`}>
              <div className="font-bold uppercase tracking-wide">{result.outcome}: {result.spellName}</div>
              <div>{result.resonance.description}</div>
              <div className="text-slate-300">
                +{result.insightGained} insight · +{result.arcanaXp} Arcana XP
                {result.consequences.hp ? ` · -${result.consequences.hp} HP` : ''}
                {result.consequences.focus ? ` · -${result.consequences.focus} Focus` : ''}
                {result.consequences.demonThreat ? ` · +${result.consequences.demonThreat} Demon Threat` : ''}
              </div>
              {result.unlockedRune && (
                <div className="text-amber-200 font-semibold">New rune: {RUNES[result.unlockedRune].name}</div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'journal' && (
        <div className="space-y-2 max-h-[52vh] overflow-y-auto pr-1">
          {journalPairs.map((p) => {
            const [a, b] = p.pairKey.split('+') as [RuneId, RuneId];
            const resonance = getRuneResonance(a, b);
            const known = Boolean(p.spellId);
            return (
              <div key={p.pairKey} className="rounded-lg border border-slate-800 bg-slate-950/50 p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className={known ? 'text-slate-100 font-semibold' : 'text-slate-500'}>
                    {known ? resonance.name : 'Uncharted resonance'}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase ${
                    p.state === 'mastered'
                      ? 'bg-emerald-900/60 text-emerald-200'
                      : p.state === 'tested'
                        ? 'bg-amber-900/60 text-amber-200'
                        : 'bg-slate-800 text-slate-400'
                  }`}>
                    {p.state}
                  </span>
                </div>
                <div className="text-slate-400 mt-0.5">
                  {RUNES[a].name} + {RUNES[b].name} · {getPairFamilyLabel(getRuneFamily(a, b))} · Mastery {p.mastery}/3
                </div>
                {known && (
                  <div className="text-slate-400 mt-0.5">
                    {resonance.description}
                    {p.bestOutcome ? ` · Best: ${p.bestOutcome}` : ''}
                    {p.stabilized ? ' · Stabilized' : ''}
                  </div>
                )}
                {p.notes.length > 0 && (
                  <div className="text-slate-500 mt-1 italic">{p.notes[p.notes.length - 1]}</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'loadout' && (
        <div className="space-y-3">
          <div className="text-xs text-slate-400">
            Discovered spells become combat abilities. Keys [5], [6], [7] cast equipped slots.
          </div>
          {[0, 1, 2].map((slot) => {
            const locked = slot >= knowledge.loadoutSlots;
            const equippedId = engine.player.spellLoadout[slot] || '';
            const equipped = equippedId ? getRuneResonanceById(equippedId) : undefined;
            const quality = equippedId ? getSpellQuality(knowledge, equippedId) : 'clean';
            return (
              <div key={slot} className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-200">Slot {slot + 1}</span>
                  <span className="text-slate-500">{locked ? 'Sealed — spend insight' : quality}</span>
                </div>
                <select
                  disabled={locked}
                  value={equippedId}
                  onChange={(e) => {
                    engine.equipSpell(slot, e.target.value || null);
                    onRefresh();
                  }}
                  className="mt-2 w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 disabled:opacity-50"
                >
                  <option value="">Empty</option>
                  {knownSpells.map((id) => {
                    const r = getRuneResonanceById(id);
                    return (
                      <option key={id} value={id}>
                        {r?.name || id}
                      </option>
                    );
                  })}
                </select>
                {equipped && (
                  <div className="text-slate-400 mt-1">
                    {equipped.description} · {equipped.focusCost} Focus · {equipped.cooldownSec}s
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'insight' && (
        <div className="space-y-3 text-xs">
          <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3">
            <div className="text-slate-200 font-semibold">Insight: {knowledge.insight}</div>
            <div className="text-slate-400">
              {knowledge.anomalies.length > 0
                ? `Persistent anomalies: ${knowledge.anomalies.join(', ')}`
                : 'No persistent rune scars. The ley lines are calm.'}
            </div>
          </div>
          {(
            [
              ['hint', 'Reveal a hypothesis', 'Marks the selected unknown pair with Orin’s notes.'],
              ['third_rune', 'Open third rune slot', 'Adds an optional anchor rune to experiments.'],
              ['loadout_slot', 'Open a spell slot', 'Expand the combat loadout to 2 or 3 spells.'],
              ['stabilize', 'Stabilize selected spell', 'Removes the drawback from an imperfect result.'],
              ['spirit_rune', 'Spirit rune ritual', 'Requires Life+Death mastered.'],
            ] as const
          ).map(([kind, label, detail]) => (
            <div key={kind} className="flex items-start justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/40 p-3">
              <div>
                <div className="text-slate-200 font-semibold">{label}</div>
                <div className="text-slate-500">{detail}</div>
              </div>
              <button
                onClick={() =>
                  spend(
                    kind,
                    kind === 'hint' || kind === 'stabilize' ? pairKey || undefined : undefined
                  )
                }
                disabled={knowledge.insight < RUNE_INSIGHT_COSTS[kind]}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  knowledge.insight >= RUNE_INSIGHT_COSTS[kind]
                    ? 'bg-blue-600 hover:bg-blue-500 text-white'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                {RUNE_INSIGHT_COSTS[kind]} insight
              </button>
            </div>
          ))}
          {pairKnowledge && pairKnowledge.state !== 'unknown' && (
            <div className="text-slate-400">
              Selected pair: {pairKnowledge.pairKey} · Mastery {pairKnowledge.mastery}/3 · {pairKnowledge.stabilized ? 'stabilized' : 'not stabilized'}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// 5. ALCHEMY LAB
const AlchemyBody: React.FC<{ engine: GameEngine; onRefresh: () => void }> = ({ engine, onRefresh }) => {
  const brewCost = engine.player.fatigue >= 70 ? Math.ceil(8 * 1.25) : 8;
  const hasSta = engine.player.fatigue < 95 && engine.player.stamina >= brewCost;
  const brew = (outId: 'herbal_tonic' | 'plague_panacea' | 'ashen_tonic' | 'leviathan_elixir') => {
    if (outId === 'herbal_tonic' && engine.getItemCount('wild_herb') >= 2) {
      if (!engine.consumeActionEffort(8, 5, 'brew tonic')) return;
      engine.removeItem('wild_herb', 2);
      engine.addItem('herbal_tonic', 1);
      engine.grantSkillXp('alchemy', 16);
      soundEngine.playSplash();
    } else if (
      outId === 'ashen_tonic' &&
      engine.getItemCount('demon_root') >= 1 &&
      engine.getItemCount('wild_herb') >= 1
    ) {
      if (!engine.consumeActionEffort(8, 5, 'distill antitoxin')) return;
      engine.removeItem('demon_root', 1);
      engine.removeItem('wild_herb', 1);
      engine.addItem('herbal_tonic', 2);
      engine.grantSkillXp('alchemy', 24);
      soundEngine.playSplash();
      engine.pushToast('Distilled Moonleaf Tonic x2 from Ashen Demon-Root!', 'good');
    } else if (
      outId === 'plague_panacea' &&
      engine.getItemCount('wild_herb') >= 2 &&
      engine.getItemCount('demon_ichor') >= 1
    ) {
      if (!engine.consumeActionEffort(8, 6, 'distill panacea')) return;
      engine.removeItem('wild_herb', 2);
      engine.removeItem('demon_ichor', 1);
      engine.addItem('plague_panacea', 1);
      engine.world.plagueCuredThisRun = true;
      engine.legacy.plagueCured = true;
      engine.world.villageMorale = Math.min(100, engine.world.villageMorale + 8);
      engine.grantSkillXp('alchemy', 38);
      soundEngine.playLevelUp();
      engine.pushToast('Distilled Sanctified Panacea (+8 Morale)!', 'good');
    } else if (outId === 'leviathan_elixir' && engine.getItemCount('sleepless_fish') >= 1) {
      if (!engine.consumeActionEffort(8, 6, 'refine abyssal elixir')) return;
      engine.removeItem('sleepless_fish', 1);
      engine.addItem('plague_panacea', 2);
      engine.player.maxHp += 12;
      engine.player.hp = engine.player.maxHp;
      engine.player.trauma = 0;
      engine.grantSkillXp('alchemy', 48);
      soundEngine.playLevelUp();
      engine.pushToast('Abyssal Catalyst refined! (+12 Max HP, Trauma cleared, Panacea x2)', 'good');
    }
    onRefresh();
  };

  return (
    <div className="space-y-3 text-xs">
      <p className="text-slate-300 font-mono-num">
        Moonleaf: {engine.getItemCount('wild_herb')} · Essence: {engine.getItemCount('demon_ichor')} · Demon-Root: {engine.getItemCount('demon_root')} · Sleepless Fry: {engine.getItemCount('sleepless_fish')} · STA {Math.round(engine.player.stamina)} · FAT {Math.round(engine.player.fatigue)}%
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
          <div className="font-semibold text-cyan-300">Moonleaf Tonic</div>
          <div className="text-slate-400">Moonleaf Herb x2 · 8 STA</div>
          <button
            disabled={!hasSta || engine.getItemCount('wild_herb') < 2}
            onClick={() => brew('herbal_tonic')}
            className="px-4 py-1.5 rounded bg-cyan-600 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold cursor-pointer"
          >
            Brew Tonic
          </button>
        </div>
        <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
          <div className="font-semibold text-teal-300">Ashen Antitoxin (x2 Tonics)</div>
          <div className="text-slate-400">Ashen Demon-Root x1 + Moonleaf x1 · 8 STA</div>
          <button
            disabled={!hasSta || engine.getItemCount('demon_root') < 1 || engine.getItemCount('wild_herb') < 1}
            onClick={() => brew('ashen_tonic')}
            className="px-4 py-1.5 rounded bg-teal-600 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold cursor-pointer"
          >
            Distill x2 Tonics
          </button>
        </div>
        <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
          <div className="font-semibold text-amber-300">Sanctified Panacea</div>
          <div className="text-slate-400">Moonleaf x2 + Demon Essence x1 · 8 STA</div>
          <button
            disabled={!hasSta || engine.getItemCount('wild_herb') < 2 || engine.getItemCount('demon_ichor') < 1}
            onClick={() => brew('plague_panacea')}
            className="px-4 py-1.5 rounded bg-amber-600 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold cursor-pointer"
          >
            Distill Panacea
          </button>
        </div>
        <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
          <div className="font-semibold text-indigo-300">Leviathan Vital Elixir</div>
          <div className="text-slate-400">Sleepless Fry x1 (+12 Max HP & Panacea x2) · 8 STA</div>
          <button
            disabled={!hasSta || engine.getItemCount('sleepless_fish') < 1}
            onClick={() => brew('leviathan_elixir')}
            className="px-4 py-1.5 rounded bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
          >
            Refine Catalyst
          </button>
        </div>
      </div>
    </div>
  );
};

// 6. COOKING HEARTH
const CookingBody: React.FC<{ engine: GameEngine; onRefresh: () => void }> = ({ engine, onRefresh }) => {
  const cookCost = engine.player.fatigue >= 70 ? Math.ceil(8 * 1.25) : 8;
  const hasSta = engine.player.fatigue < 95 && engine.player.stamina >= cookCost;
  const hasRootOrWheat = engine.getItemCount('wheat') >= 1 || engine.getItemCount('carrot') >= 1;
  const canRootStew = engine.getItemCount('potato') >= 1 && engine.getItemCount('carrot') >= 1;

  const cook = (id: 'hearth_stew' | 'root_stew' | 'war_feast' | 'demon_delicacy') => {
    if (id === 'hearth_stew' && hasRootOrWheat && engine.getItemCount('wild_herb') >= 1) {
      if (!engine.consumeActionEffort(8, 5, 'cook stew')) return;
      if (engine.getItemCount('wheat') >= 1) engine.removeItem('wheat', 1);
      else engine.removeItem('carrot', 1);
      engine.removeItem('wild_herb', 1);
      engine.addItem('hearth_stew', 1);
      engine.recordCookedDish('hearth_stew');
      engine.world.villageMorale = Math.min(100, engine.world.villageMorale + 3);
      engine.grantSkillXp('cooking', 16);
      soundEngine.playSplash();
    } else if (id === 'root_stew' && canRootStew) {
      if (!engine.consumeActionEffort(8, 5, 'cook root stew')) return;
      engine.removeItem('potato', 1);
      engine.removeItem('carrot', 1);
      engine.addItem('hearth_stew', 2);
      engine.recordCookedDish('hearth_stew');
      engine.world.villageMorale = Math.min(100, engine.world.villageMorale + 4);
      engine.grantSkillXp('cooking', 22);
      soundEngine.playSplash();
    } else if (id === 'war_feast' && engine.getItemCount('wheat') >= 2 && engine.getItemCount('river_fish') >= 1) {
      if (!engine.consumeActionEffort(8, 5, 'cook banquet')) return;
      engine.removeItem('wheat', 2);
      engine.removeItem('river_fish', 1);
      engine.addItem('war_feast', 1);
      engine.recordCookedDish('war_feast');
      engine.world.armySupplies = Math.min(100, engine.world.armySupplies + 5);
      engine.grantSkillXp('cooking', 28);
      soundEngine.playLevelUp();
    } else if (id === 'demon_delicacy' && engine.getItemCount('demon_ichor') >= 1 && engine.getItemCount('wild_herb') >= 1) {
      if (!engine.consumeActionEffort(8, 6, 'cook roast')) return;
      engine.removeItem('demon_ichor', 1);
      engine.removeItem('wild_herb', 1);
      engine.addItem('demon_delicacy', 1);
      engine.recordCookedDish('demon_delicacy');
      engine.grantSkillXp('cooking', 34);
      soundEngine.playSpell();
    }
    onRefresh();
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="text-slate-300 font-mono-num">
        Wheat: {engine.getItemCount('wheat')} · Carrots: {engine.getItemCount('carrot')} · Potatoes: {engine.getItemCount('potato')} · Perch: {engine.getItemCount('river_fish')} · Moonleaf: {engine.getItemCount('wild_herb')} · Essence: {engine.getItemCount('demon_ichor')}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
          <div className="font-semibold text-orange-300">Hearthside Stew</div>
          <div className="text-slate-400">Wheat or Carrot x1 + Moonleaf x1 · 8 STA</div>
          <button
            disabled={!hasSta || !hasRootOrWheat || engine.getItemCount('wild_herb') < 1}
            onClick={() => cook('hearth_stew')}
            className="px-3 py-1.5 rounded bg-pink-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
          >
            Cook Stew
          </button>
        </div>
        <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
          <div className="font-semibold text-amber-300">Root Cellar Pot (x2 Stews)</div>
          <div className="text-slate-400">Hearty Potato x1 + Sweet Carrot x1 · 8 STA</div>
          <button
            disabled={!hasSta || !canRootStew}
            onClick={() => cook('root_stew')}
            className="px-3 py-1.5 rounded bg-amber-600 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold cursor-pointer"
          >
            Cook x2 Stews
          </button>
        </div>
        <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
          <div className="font-semibold text-rose-300">War Banquet</div>
          <div className="text-slate-400">Wheat x2 + Perch x1 · 8 STA</div>
          <button
            disabled={!hasSta || engine.getItemCount('wheat') < 2 || engine.getItemCount('river_fish') < 1}
            onClick={() => cook('war_feast')}
            className="px-3 py-1.5 rounded bg-pink-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
          >
            Cook Feast
          </button>
        </div>
        <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
          <div className="font-semibold text-red-400">Ember Roast</div>
          <div className="text-slate-400">Essence x1 + Moonleaf x1 · 8 STA</div>
          <button
            disabled={!hasSta || engine.getItemCount('demon_ichor') < 1 || engine.getItemCount('wild_herb') < 1}
            onClick={() => cook('demon_delicacy')}
            className="px-3 py-1.5 rounded bg-rose-700 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
          >
            Cook Roast
          </button>
        </div>
      </div>
    </div>
  );
};

// 7. TAILOR LOOM
const TailorBody: React.FC<{ engine: GameEngine; onRefresh: () => void }> = ({ engine, onRefresh }) => {
  const sewCost = engine.player.fatigue >= 70 ? Math.ceil(10 * 1.25) : 10;
  const hasSta = engine.player.fatigue < 95 && engine.player.stamina >= sewCost;
  const sew = (id: 'guard_uniform' | 'demon_disguise' | 'unbroken_mantle') => {
    if (id === 'guard_uniform' && engine.getItemCount('linen_cloth') >= 2 && engine.getItemCount('iron_ore') >= 1) {
      if (!engine.consumeActionEffort(10, 6, 'sew uniform')) return;
      engine.removeItem('linen_cloth', 2);
      engine.removeItem('iron_ore', 1);
      engine.addItem('guard_uniform', 1);
      engine.equipItem('guard_uniform');
      engine.grantSkillXp('tailoring', 18);
    } else if (id === 'demon_disguise' && engine.getItemCount('linen_cloth') >= 2 && engine.getItemCount('demon_ichor') >= 1) {
      if (!engine.consumeActionEffort(10, 6, 'weave cloak')) return;
      engine.removeItem('linen_cloth', 2);
      engine.removeItem('demon_ichor', 1);
      engine.addItem('demon_disguise', 1);
      engine.equipItem('demon_disguise');
      engine.grantSkillXp('tailoring', 30);
    } else if (id === 'unbroken_mantle' && engine.getItemCount('linen_cloth') >= 3 && engine.getItemCount('spirit_wood') >= 1) {
      if (!engine.consumeActionEffort(10, 7, 'weave mantle')) return;
      engine.removeItem('linen_cloth', 3);
      engine.removeItem('spirit_wood', 1);
      engine.addItem('unbroken_mantle', 1);
      engine.equipItem('unbroken_mantle');
      engine.recordTailorMantle();
      engine.grantSkillXp('tailoring', 45);
    }
    onRefresh();
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="text-slate-300 font-mono-num">
        Woven Linen: {engine.getItemCount('linen_cloth')} · Iron: {engine.getItemCount('iron_ore')} · Essence: {engine.getItemCount('demon_ichor')} · Spirit Wood: {engine.getItemCount('spirit_wood')} · STA {Math.round(engine.player.stamina)} · FAT {Math.round(engine.player.fatigue)}%
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
          <div className="font-semibold text-rose-300">Militia Brigandine</div>
          <div className="text-slate-400">Linen x2 + Iron x1 (+7 DEF · 10 STA)</div>
          <button
            disabled={!hasSta || engine.getItemCount('linen_cloth') < 2 || engine.getItemCount('iron_ore') < 1}
            onClick={() => sew('guard_uniform')}
            className="px-3 py-1.5 rounded bg-purple-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
          >
            Sew & Wear
          </button>
        </div>
        <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
          <div className="font-semibold text-purple-300">Ashen Veil Cloak</div>
          <div className="text-slate-400">Linen x2 + Essence x1 (Lowers Aggro · 10 STA)</div>
          <button
            disabled={!hasSta || engine.getItemCount('linen_cloth') < 2 || engine.getItemCount('demon_ichor') < 1}
            onClick={() => sew('demon_disguise')}
            className="px-3 py-1.5 rounded bg-purple-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
          >
            Sew & Wear
          </button>
        </div>
        <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
          <div className="font-semibold text-amber-300">Unbroken Mantle</div>
          <div className="text-slate-400">Linen x3 + Spirit Wood x1 (+14 DEF · 10 STA)</div>
          <button
            disabled={!hasSta || engine.getItemCount('linen_cloth') < 3 || engine.getItemCount('spirit_wood') < 1}
            onClick={() => sew('unbroken_mantle')}
            className="px-3 py-1.5 rounded bg-amber-600 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold cursor-pointer"
          >
            Sew & Wear
          </button>
        </div>
      </div>
    </div>
  );
};

// 8. BARD CHRONICLE STAGE
const BardBody: React.FC<{ engine: GameEngine; onRefresh: () => void }> = ({ engine, onRefresh }) => {
  const performedToday = (engine.world.lastPerformDay ?? 0) === engine.world.day;
  const perfCost = engine.player.fatigue >= 70 ? Math.ceil(18 * 1.25) : 18;
  const canPerform = !performedToday && engine.player.fatigue < 95 && engine.player.stamina >= perfCost;
  const canPublish = engine.world.testimoniesCollected.length >= 2;

  const perform = () => {
    if (!canPerform) return;
    if (!engine.consumeActionEffort(18, 12, 'perform')) return;
    engine.world.lastPerformDay = engine.world.day;
    engine.world.songsPerformed += 1;
    engine.world.villageMorale = Math.min(100, engine.world.villageMorale + 4);
    engine.player.gold += 16;
    engine.grantSkillXp('lore', 18);
    engine.advanceHours(2, false);
    soundEngine.playLevelUp();
    engine.pushToast('Performed at The Cracked Cup (+16g, +4 Morale).', 'good');
    onRefresh();
  };

  const publish = (canon: 'heroic_myth' | 'raw_truth' | 'propaganda') => {
    if (!canPublish) return;
    const firstPublish = engine.world.chronicleWritten === 'none';
    engine.world.chronicleWritten = canon;
    if (firstPublish) {
      engine.grantSkillXp('lore', 45);
    }
    soundEngine.playSpell();
    engine.pushToast(`Published Official Chronicle (${canon.replace('_', ' ')})!`, 'good');
    onRefresh();
  };

  return (
    <div className="space-y-4 text-xs">
      <button
        disabled={!canPerform}
        onClick={perform}
        className="px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
      >
        {performedToday
          ? 'Performed Today (1/day)'
          : 'Perform Ballad (+16g · +4 Morale · 18 STA · 2h)'}
      </button>

      <div>
        <div className="font-semibold text-slate-200 mb-1.5">
          Collected Testimonies ({engine.world.testimoniesCollected.length} / 2 min for Canon)
        </div>
        {engine.world.testimoniesCollected.length === 0 ? (
          <div className="text-slate-400">Speak with townsfolk and record at least 2 testimonies first.</div>
        ) : (
          <ul className="space-y-1 text-slate-300 bg-slate-900 p-3 rounded border border-slate-800">
            {engine.world.testimoniesCollected.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="pt-2 border-t border-slate-800 space-y-2">
        <div className="font-semibold text-amber-200">Author Official Town Canon (Requires 2+ Testimonies)</div>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={!canPublish}
            onClick={() => publish('heroic_myth')}
            className="px-3.5 py-2 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-45 border border-amber-500/40 text-amber-200 cursor-pointer"
          >
            Heroic Myth (+Morale)
          </button>
          <button
            disabled={!canPublish}
            onClick={() => publish('raw_truth')}
            className="px-3.5 py-2 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-45 border border-sky-500/40 text-sky-200 cursor-pointer"
          >
            Raw Truth (+Preparation)
          </button>
          <button
            disabled={!canPublish}
            onClick={() => publish('propaganda')}
            className="px-3.5 py-2 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-45 border border-rose-500/40 text-rose-200 cursor-pointer"
          >
            War Propaganda (+Authority)
          </button>
        </div>
        {engine.world.chronicleWritten !== 'none' && (
          <div className="text-emerald-300">Active Canon: {engine.world.chronicleWritten.replace('_', ' ')}</div>
        )}
      </div>
    </div>
  );
};

// 9. NOBLE DECREE LEDGER
const NobleBody: React.FC<{ engine: GameEngine; onRefresh: () => void }> = ({ engine, onRefresh }) => {
  const decreeUsedToday = (engine.world.lastDecreeDay ?? 0) === engine.world.day;
  const hasFocus = engine.player.focus >= 14;
  const canIssueDaily = !decreeUsedToday && hasFocus;

  const issueDecree = (kind: 'tax' | 'relief' | 'conscript' | 'bribe') => {
    if (kind === 'bribe') {
      const result = engine.payDemonTribute();
      if (!result.ok) engine.pushToast(result.message, 'warn');
      onRefresh();
      return;
    }

    if (!canIssueDaily) return;

    if (kind === 'tax') {
      engine.player.gold += 60;
      engine.world.villageMorale = Math.max(0, engine.world.villageMorale - 8);
      engine.pushToast('Levied Emergency War Tax (+60g, -8 Morale).', 'warn');
    } else if (kind === 'relief' && engine.player.gold >= 50) {
      engine.player.gold -= 50;
      engine.world.foodReserves = Math.min(100, engine.world.foodReserves + 12);
      engine.world.villageMorale = Math.min(100, engine.world.villageMorale + 10);
      engine.pushToast('Funded Granary Relief (-50g, +12 Food, +10 Morale).', 'good');
    } else if (kind === 'conscript') {
      engine.world.armySupplies = Math.min(100, engine.world.armySupplies + 14);
      engine.world.foodReserves = Math.max(0, engine.world.foodReserves - 8);
      engine.pushToast('Enlisted Farm Militia (+14 Army, -8 Food).', 'warn');
    } else {
      return;
    }

    engine.player.focus = Math.max(0, engine.player.focus - 14);
    engine.world.lastDecreeDay = engine.world.day;
    engine.world.decreesResolved += 1;
    engine.grantSkillXp('politics', 22);
    engine.advanceHours(2, false);
    soundEngine.playUiClick();
    onRefresh();
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap justify-between gap-2 text-slate-300 font-mono-num">
        <span>
          Treasury: {engine.player.gold}g · Army {engine.world.armySupplies}% · Food {engine.world.foodReserves}% · Morale {engine.world.villageMorale}%
        </span>
        <span className={decreeUsedToday ? 'text-amber-300' : 'text-sky-300'}>
          {decreeUsedToday ? '1 Decree/day used' : `Cost: 14 Focus · 2h (Focus ${Math.round(engine.player.focus)})`}
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          disabled={!canIssueDaily}
          onClick={() => issueDecree('tax')}
          className="p-3 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-45 border border-slate-700 text-left cursor-pointer"
        >
          <div className="font-semibold text-amber-300">Levy War Tax</div>
          <div className="text-slate-400 mt-1">+60 Gold, -8 Village Morale</div>
        </button>
        <button
          disabled={!canIssueDaily || engine.player.gold < 50}
          onClick={() => issueDecree('relief')}
          className="p-3 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-45 border border-slate-700 text-left cursor-pointer"
        >
          <div className="font-semibold text-emerald-300">Subsidize Granaries</div>
          <div className="text-slate-400 mt-1">-50 Gold, +12 Food, +10 Morale</div>
        </button>
        <button
          disabled={!canIssueDaily}
          onClick={() => issueDecree('conscript')}
          className="p-3 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-45 border border-slate-700 text-left cursor-pointer"
        >
          <div className="font-semibold text-rose-300">Call Garrison Levy</div>
          <div className="text-slate-400 mt-1">+14 Army Readiness, -8 Food</div>
        </button>
        <button
          disabled={engine.player.gold < 500}
          onClick={() => issueDecree('bribe')}
          className="p-3 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-45 border border-purple-700/50 text-left cursor-pointer"
        >
          <div className="font-semibold text-purple-300">Envoy Tribute Pact (500g)</div>
          <div className="text-slate-400 mt-1">Buy survival truce with the Demon Vanguard</div>
        </button>
      </div>
    </div>
  );
};

// 10. MERCHANT MARKET LEDGER
const MerchantBody: React.FC<{ engine: GameEngine; onRefresh: () => void }> = ({ engine, onRefresh }) => {
  const TRADE_IDS = ['wheat', 'iron_ore', 'coal', 'wood_common', 'wild_herb', 'linen_cloth', 'river_fish', 'mana_crystal'];
  const { buyMult, sellMult } = engine.getEffectiveMarketMultiplier();
  const isMarketDay = engine.getCurrentTownEvent().type === 'market_day';
  const hasLedgerBuff = engine.player.activeBuff?.name === 'Golden Ledger';
  const cedricTrust = engine.npcs.find((n) => n.id === 'cedric')?.trust || 0;
  const trustDiscountMult = cedricTrust >= 50 ? 0.9 : 1;
  const skillBonus = 1 + engine.player.skills.commerce.level * 0.04;
  const dailyXpUsed = engine.world.dailyTradeXp ?? 0;

  const getBuyPrice = (id: string) => Math.max(2, Math.round(getItem(id).basePrice * buyMult * trustDiscountMult));
  const getSellPrice = (id: string) => {
    const buyP = getBuyPrice(id);
    const rawSell = Math.max(1, Math.round(getItem(id).basePrice * sellMult * 0.85 * skillBonus));
    return Math.min(buyP - 1, rawSell);
  };
  const getCraftedSellPrice = (id: string) =>
    Math.max(2, Math.round(getItem(id).basePrice * sellMult * 0.9 * skillBonus));

  const buy = (id: string) => {
    const price = getBuyPrice(id);
    if (engine.player.gold >= price) {
      engine.player.gold -= price;
      engine.addItem(id, 1);
      soundEngine.playCoin();
      onRefresh();
    }
  };

  const sell = (id: string, isCraftedOrRare = false) => {
    if (engine.removeItem(id, 1)) {
      const price = isCraftedOrRare ? getCraftedSellPrice(id) : getSellPrice(id);
      engine.player.gold += price;
      const curXp = engine.world.dailyTradeXp ?? 0;
      if (curXp < 60) {
        const xpGain = Math.min(8, 60 - curXp);
        engine.world.dailyTradeXp = curXp + xpGain;
        engine.grantSkillXp('commerce', xpGain);
      }
      soundEngine.playCoin();
      onRefresh();
    }
  };

  const sellableExtras = engine.player.inventory.filter((s) => {
    if (s.qty <= 0 || TRADE_IDS.includes(s.id)) return false;
    const cat = getItem(s.id).category;
    if (cat === 'tool') return false;
    const isSoleEquipped =
      (s.id === engine.player.equippedWeaponId || s.id === engine.player.equippedOutfitId) && s.qty <= 1;
    return !isSoleEquipped;
  });

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap justify-between gap-2 text-slate-300 font-mono-num">
        <span>
          {isMarketDay ? 'Grand Market Day (-15% Buy · +35% Sell)' : `${engine.world.marketEventLabel} (Price x${buyMult})`}
          {cedricTrust >= 50 ? ' · Patron Trust (-10% Buy)' : ''}
          {hasLedgerBuff ? ' · Golden Ledger (+25% Sell)' : ''}
        </span>
        <span className="text-slate-400">Trade XP Today: {dailyXpUsed}/60</span>
        <span className="text-amber-300 font-semibold">Purse: {engine.player.gold}g</span>
      </div>
      <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg overflow-hidden">
        {TRADE_IDS.map((id) => {
          const item = getItem(id);
          const buyP = getBuyPrice(id);
          const sellP = getSellPrice(id);
          const owned = engine.getItemCount(id);
          return (
            <div key={id} className="flex items-center justify-between px-3 py-2 bg-slate-900/60">
              <div>
                <span className="font-medium text-slate-100">{item.name}</span>
                <span className="text-slate-400 ml-2 font-mono-num">Owned: {owned}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  disabled={engine.player.gold < buyP}
                  onClick={() => buy(id)}
                  className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-mono-num cursor-pointer"
                >
                  Buy {buyP}g
                </button>
                <button
                  disabled={owned < 1}
                  onClick={() => sell(id)}
                  className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-mono-num font-semibold cursor-pointer"
                >
                  Sell {sellP}g
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {sellableExtras.length > 0 && (
        <div className="space-y-1.5 pt-2">
          <div className="font-semibold text-amber-200">Sell Harvested, Crafted & Rare Goods</div>
          <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg overflow-hidden">
            {sellableExtras.map((s) => {
              const item = getItem(s.id);
              const sellP = getCraftedSellPrice(s.id);
              return (
                <div key={s.id} className="flex items-center justify-between px-3 py-2 bg-slate-900/40">
                  <div>
                    <span className="font-medium" style={{ color: item.color }}>{item.name}</span>
                    <span className="text-slate-400 ml-2 font-mono-num">x{s.qty}</span>
                  </div>
                  <button
                    onClick={() => sell(s.id, true)}
                    className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-slate-950 font-mono-num font-semibold cursor-pointer"
                  >
                    Sell {sellP}g
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

// 11. CULTIVATOR SHRINE
const CultivatorBody: React.FC<{ engine: GameEngine; onRefresh: () => void }> = ({ engine, onRefresh }) => {
  const stage = engine.player.qiStage;
  const nextStage = stage + 1;
  const cultLv = engine.player.skills.cultivation.level;
  const reqLevel = nextStage + 1;
  const realm =
    stage < 3 ? 'Qi Condensation' :
    stage < 6 ? 'Foundation Establishment' :
    stage < 10 ? 'Golden Core' : 'Awakened Immortal';

  const catalysts: Array<{ id: string; qty: number }> =
    nextStage <= 3
      ? [{ id: 'wild_herb', qty: 1 }]
      : nextStage <= 6
        ? [{ id: 'mana_crystal', qty: 1 }]
        : nextStage <= 9
          ? [{ id: 'spirit_wood', qty: 1 }]
          : [{ id: 'spirit_wood', qty: 1 }, { id: 'mana_crystal', qty: 1 }];

  const hasCatalysts = catalysts.every((c) => engine.getItemCount(c.id) >= c.qty);
  const hasLevel = cultLv >= reqLevel;
  const cultCost = engine.player.fatigue >= 70 ? Math.ceil(25 * 1.25) : 25;
  const hasResources = engine.player.fatigue < 95 && engine.player.stamina >= cultCost && engine.player.focus >= 25;
  const canBreakthrough = stage < 10 && hasLevel && hasCatalysts && hasResources;

  const meditate = () => {
    if (!canBreakthrough) return;
    if (!engine.consumeActionEffort(25, 14, 'breakthrough')) return;
    catalysts.forEach((c) => engine.removeItem(c.id, c.qty));
    engine.player.focus = Math.max(0, engine.player.focus - 25);
    engine.advanceHours(4, false);
    engine.player.qiStage = Math.min(10, engine.player.qiStage + 1);
    engine.player.maxHp += 6;
    engine.player.hp = Math.min(engine.player.maxHp, engine.player.hp + 20);
    engine.grantSkillXp('cultivation', 18);
    soundEngine.playSpell();
    engine.pushToast(`Breakthrough! Reached Qi Stage ${engine.player.qiStage}/10 (+6 Max HP)!`, 'good');
    onRefresh();
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="p-4 rounded-lg bg-slate-900 border border-purple-700/40 space-y-2">
        <div className="text-purple-300 font-semibold text-sm">Realm: {realm} (Stage {stage}/10)</div>
        {stage < 10 ? (
          <div className="space-y-1 text-slate-300 font-mono-num">
            <div className={hasLevel ? 'text-emerald-300' : 'text-amber-300'}>
              Cultivation Lv.{reqLevel} required (Current: Lv.{cultLv})
            </div>
            <div className={hasCatalysts ? 'text-emerald-300' : 'text-amber-300'}>
              Catalyst: {catalysts.map((c) => `${getItem(c.id).name} x${c.qty} (${engine.getItemCount(c.id)})`).join(' + ')}
            </div>
            <div className={hasResources ? 'text-emerald-300' : 'text-amber-300'}>
              Cost: 25 STA · 25 Qi Focus · 4h
            </div>
          </div>
        ) : (
          <div className="text-emerald-300 font-medium">
            Stage 10 Awakened. Your spirit will endure as an Immortal Guardian in future lives.
          </div>
        )}
      </div>
      <button
        onClick={meditate}
        disabled={!canBreakthrough}
        className="px-6 py-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
      >
        {stage >= 10 ? 'Awakening Complete' : `Attempt Stage ${nextStage} Breakthrough`}
      </button>
    </div>
  );
};

// 12. ARMY SUPPLY BANNER
const ArmySupplyBody: React.FC<{ engine: GameEngine; onRefresh: () => void }> = ({ engine, onRefresh }) => {
  const donate = (kind: 'gold' | 'food' | 'steel') => {
    if (kind === 'gold' && engine.player.gold >= 40) {
      engine.player.gold -= 40;
      engine.world.armySupplies = Math.min(100, engine.world.armySupplies + 8);
      soundEngine.playCoin();
    } else if (kind === 'food' && engine.removeItem('wheat', 2)) {
      engine.world.foodReserves = Math.min(100, engine.world.foodReserves + 8);
      soundEngine.playSplash();
    } else if (kind === 'steel' && engine.removeItem('steel_blade', 1)) {
      engine.world.armySupplies = Math.min(100, engine.world.armySupplies + 15);
      soundEngine.playAnvil(true);
    }
    onRefresh();
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="text-slate-300 font-mono-num">
        Army Readiness: {engine.world.armySupplies}% · Food Reserves: {engine.world.foodReserves}% · Demon Threat: {engine.world.demonThreat}%
      </div>
      <div className="flex flex-wrap gap-2.5">
        <button
          disabled={engine.player.gold < 40}
          onClick={() => donate('gold')}
          className="px-4 py-2 rounded-lg bg-amber-600 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold cursor-pointer"
        >
          Donate 40g (+8% Army)
        </button>
        <button
          disabled={engine.getItemCount('wheat') < 2}
          onClick={() => donate('food')}
          className="px-4 py-2 rounded-lg bg-emerald-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
        >
          Supply Wheat x2 (+8% Food)
        </button>
        <button
          disabled={engine.getItemCount('steel_blade') < 1}
          onClick={() => donate('steel')}
          className="px-4 py-2 rounded-lg bg-rose-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
        >
          Arm Garrison: Steel Blade (+15% Army)
        </button>
      </div>
    </div>
  );
};
