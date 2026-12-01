import React, { useEffect, useState } from 'react';
import { X, Clock, Sparkles, CheckCircle2, Circle, BookOpen, Shield, Users, Swords } from 'lucide-react';
import { GameEngine } from '../game/engine/GameEngine';
import { getItem } from '../game/data/itemsAndRecipes';
import { WORLD_MAPS } from '../game/data/maps';
import { getEffectiveNPCScheduleForDay, getNPCDef } from '../game/data/npcs';
import { getNpcActGuidance } from '../game/data/professionActGoals';
import {
  computeSquadCombatModifiers,
  getMaxSquadSize,
  SQUAD_FORMATIONS,
  SQUAD_ORDERS,
  SQUAD_ROLE_DEFS,
} from '../game/data/soldierSquad';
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
import {
  ActivePanelType,
  ExperimentMode,
  RuneExperimentResult,
  RuneId,
  SquadFormation,
  SquadOrderId,
  SquadRole,
} from '../game/types';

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
             panel === 'SOLDIER_SQUAD' ? 'Tactical Garrison Squad' :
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
          {panel === 'SOLDIER_SQUAD' && <SoldierSquadBody engine={engine} onRefresh={refresh} />}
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
    engine.recordNpcTalk(npcId);
    return phaseLines.length > 0 ? npc.talkCount % phaseLines.length : 0;
  });
  const [showSchedule, setShowSchedule] = useState(false);

  const storyState = engine.getNPCStoryState(npcId);
  const currentStep = storyState?.currentStep || null;

  const oppState = engine.getNPCOpportunity(npcId);
  const readyTasks = engine.getNPCReadyTasks(npcId);
  const activeEv = engine.getCurrentTownEvent();
  const todaySched = getEffectiveNPCScheduleForDay(
    npcId,
    activeEv.type,
    engine.world.incursionEnemiesRemaining > 0
  );

  const handleTurnIn = (choiceId?: string) => {
    if (engine.completeNpcQuest(npcId, choiceId)) {
      onRefresh();
    }
  };

  const handleExtractSecret = () => {
    if (engine.extractNpcSecret(npcId)) {
      onRefresh();
    }
  };

  const handleCollectTestimony = () => {
    if (engine.collectNpcTestimony(npcId)) {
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
  const actProgression = engine.getActProgression();
  const actGuidance = getNpcActGuidance(engine.player.professionId, actProgression, npcId);
  const canProbeSecret =
    engine.player.professionId === 'rogue' ||
    npc.trust >= 35 ||
    (currentStep?.reqType === 'secret' && !currentStep.reqTargetNpcId && npc.trust >= 30);
  const canRecordTestimony =
    engine.player.professionId === 'bard' ||
    npc.talkCount >= 2 ||
    (currentStep?.reqType === 'testimony' && !currentStep.reqTargetNpcId);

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
          {npc.status === 'enlisted' && (
            <span className="px-2 py-0.5 rounded bg-amber-900/60 border border-amber-500/40 text-amber-200 font-semibold">
              Enlisted Watch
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

      <div className="p-4 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 leading-relaxed space-y-2">
        <div>"{phaseLines[lineIdx]}"</div>
        {storyState?.dialogueEcho && (
          <div className="pt-2 border-t border-slate-800/80 text-xs text-amber-200/90">
            "{storyState.dialogueEcho}"
          </div>
        )}
      </div>

      {actGuidance && (
        <div className="p-3 rounded-lg bg-[#101824] border border-sky-700/40 text-xs text-sky-100">
          <span className="font-semibold text-amber-200 mr-1.5">
            Act {actProgression.currentAct} Guidance:
          </span>
          <span>{actGuidance}</span>
        </div>
      )}

      {/* Multi-Step Story Arc */}
      {storyState && storyState.totalSteps > 0 && (
        <div
          className={`p-3.5 rounded-lg border space-y-2.5 ${
            storyState.completed
              ? 'bg-[#0f1d1b] border-emerald-700/50'
              : storyState.requirementMet
                ? 'bg-[#141a24] border-amber-500/60'
                : 'bg-slate-900/90 border-slate-800'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-amber-200">
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>
                {storyState.completed
                  ? `${def.name} Story Arc Complete`
                  : `Story Step ${storyState.currentStepIndex + 1}/${storyState.totalSteps}: ${currentStep?.title}`}
              </span>
            </div>
            <span className="font-mono tabular-nums text-[11px] text-slate-300">
              {storyState.progressLabel}
            </span>
          </div>

          {currentStep && (
            <>
              <p className="text-xs text-slate-300 leading-relaxed">
                {currentStep.narrativePrompt}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-slate-800/80">
                <span
                  className={`flex items-center gap-1.5 ${
                    storyState.requirementMet ? 'text-emerald-300 font-medium' : 'text-slate-300'
                  }`}
                >
                  {storyState.requirementMet ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <Circle className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                  )}
                  <span>{storyState.requirementSummary}</span>
                </span>
                <span className="font-mono tabular-nums text-[11px] text-amber-300">
                  +{currentStep.rewardGold}g · +75 XP
                </span>
              </div>

              {storyState.choices.length > 0 ? (
                <div className="space-y-2 pt-1">
                  <div className="text-[11px] font-semibold text-slate-300">
                    Choose How to Resolve:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {storyState.choices.map((choice) => (
                      <button
                        key={choice.id}
                        disabled={!choice.available || npc.status === 'dead'}
                        onClick={() => handleTurnIn(choice.id)}
                        className={`p-2.5 rounded-md border text-left transition-colors ${
                          choice.available && npc.status !== 'dead'
                            ? 'bg-slate-950/80 hover:bg-amber-950/40 border-amber-500/60 text-slate-100 cursor-pointer'
                            : 'bg-slate-950/40 border-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <div className="text-xs font-semibold text-amber-200">{choice.label}</div>
                        <div className="text-[11px] text-slate-300 mt-1 leading-snug">
                          {choice.description}
                        </div>
                        {!choice.available && choice.unavailableReason && (
                          <div className="text-[11px] text-rose-300 mt-1">
                            Locked: {choice.unavailableReason}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="pt-1">
                  <button
                    onClick={() => handleTurnIn()}
                    disabled={!storyState.requirementMet || npc.status === 'dead'}
                    className={`px-3.5 py-2 rounded-md text-xs font-semibold ${
                      storyState.requirementMet && npc.status !== 'dead'
                        ? 'bg-amber-600 hover:bg-amber-500 text-slate-950 cursor-pointer'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    Advance Story Step ({storyState.requirementSummary})
                  </button>
                </div>
              )}
            </>
          )}

          {storyState.outcomeText && (
            <div className="text-xs text-emerald-200/90 pt-1.5 border-t border-slate-800/80">
              <span className="font-semibold text-emerald-300">Consequence: </span>
              <span>{storyState.outcomeText}</span>
            </div>
          )}
        </div>
      )}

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
        {canProbeSecret && !npc.secretDiscovered && (
          <button
            onClick={handleExtractSecret}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-purple-200 border border-purple-500/40 cursor-pointer"
          >
            Probe Hidden Secret
          </button>
        )}

        {canRecordTestimony && !npc.testimonyCollected && (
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
    const res = engine.burnCharcoal();
    if (res.ok) setResultMsg(res.message);
    onRefresh();
  };

  const smeltSteelContract = () => {
    const res = engine.smeltGarrisonFittings();
    if (res.ok) setResultMsg(res.message);
    onRefresh();
  };

  const startForge = () => {
    if (!canAfford(recipe)) return;
    if (!engine.startForgeRecipe(recipe)) return;
    setResultMsg(null);
    setStrikes([]);
    setForging(true);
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
      const avg = Math.min(100, Math.round(next.reduce((a, b) => a + b, 0) / 3));
      const res = engine.completeForgeRecipe(recipe, avg);
      setResultMsg(res.message);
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
    const res = engine.resolveFishingCatch(good);
    setMsg(res.message);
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
                if (!engine.castFishingLine()) return;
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
                  <span className={`px-2 py-0.5 rounded-md font-mono-num text-[10px] uppercase ${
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
    engine.brewAlchemyRecipe(outId);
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
    engine.cookHearthRecipe(id);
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
    engine.sewTailorRecipe(id);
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
    engine.performBardStage(true);
    onRefresh();
  };

  const publish = (canon: 'heroic_myth' | 'raw_truth' | 'propaganda') => {
    engine.publishBardChronicle(canon);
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
    const res = engine.issueNobleDecree(kind, true);
    if (!res.ok) engine.pushToast(res.message, 'warn');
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
  const TRADE_IDS = engine.getMarketTradeIds();
  const { buyMult } = engine.getEffectiveMarketMultiplier();
  const isMarketDay = engine.getCurrentTownEvent().type === 'market_day';
  const hasLedgerBuff = engine.player.activeBuff?.name === 'Golden Ledger';
  const cedricTrust = engine.npcs.find((n) => n.id === 'cedric')?.trust || 0;
  const dailyXpUsed = engine.world.dailyTradeXp ?? 0;

  const getBuyPrice = (id: string) => engine.getMarketTradeQuote(id).buyPrice;
  const getSellPrice = (id: string) => engine.getMarketTradeQuote(id).sellPrice;
  const getCraftedSellPrice = (id: string) => engine.getMarketTradeQuote(id).craftedSellPrice;

  const buy = (id: string) => {
    if (engine.buyMarketItem(id, 1)) onRefresh();
  };

  const sell = (id: string, isCraftedOrRare = false) => {
    if (engine.sellMarketItem(id, isCraftedOrRare).ok) onRefresh();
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
    engine.attemptQiBreakthrough(true);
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
  const [msg, setMsg] = useState<string | null>(null);
  const donate = (
    kind:
      | 'gold_army'
      | 'gold_food'
      | 'gold_morale'
      | 'wheat'
      | 'fish'
      | 'stew'
      | 'steel'
      | 'uniform'
      | 'timber'
      | 'tonic'
  ) => {
    const res = engine.contributeArmySupply(kind);
    setMsg(res.message);
    onRefresh();
  };

  return (
    <div className="space-y-4 text-xs">
      {engine.player.professionId === 'soldier' && (
        <div className="pb-4 border-b border-slate-800">
          <SoldierSquadBody engine={engine} onRefresh={onRefresh} />
        </div>
      )}
      <div className="text-slate-300 font-mono tabular-nums">
        Army Readiness: {engine.world.armySupplies}% · Food Reserves: {engine.world.foodReserves}% · Village Morale: {engine.world.villageMorale}% · Demon Threat: {engine.world.demonThreat}%
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          disabled={engine.player.gold < 40}
          onClick={() => donate('gold_army')}
          className="px-3.5 py-2 rounded-lg bg-amber-600 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold cursor-pointer"
        >
          Fund Munitions 40g (+8% Army)
        </button>
        <button
          disabled={engine.player.gold < 35}
          onClick={() => donate('gold_food')}
          className="px-3.5 py-2 rounded-lg bg-emerald-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
        >
          Buy Granary Rations 35g (+10% Food)
        </button>
        <button
          disabled={engine.player.gold < 35}
          onClick={() => donate('gold_morale')}
          className="px-3.5 py-2 rounded-lg bg-sky-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
        >
          Sponsor Relief 35g (+8% Morale)
        </button>
        <button
          disabled={engine.getItemCount('wheat') < 2}
          onClick={() => donate('wheat')}
          className="px-3.5 py-2 rounded-lg bg-emerald-700 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
        >
          Supply Wheat x2 (+8% Food)
        </button>
        <button
          disabled={engine.getItemCount('river_fish') < 2}
          onClick={() => donate('fish')}
          className="px-3.5 py-2 rounded-lg bg-cyan-700 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
        >
          Supply Silver Perch x2 (+9% Food)
        </button>
        <button
          disabled={engine.getItemCount('hearth_stew') < 1}
          onClick={() => donate('stew')}
          className="px-3.5 py-2 rounded-lg bg-orange-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
        >
          Serve Hearthside Stew (+8% Food, +3% Morale)
        </button>
        <button
          disabled={engine.getItemCount('steel_blade') < 1}
          onClick={() => donate('steel')}
          className="px-3.5 py-2 rounded-lg bg-rose-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
        >
          Arm Garrison: Steel Blade (+15% Army)
        </button>
        <button
          disabled={engine.getItemCount('guard_uniform') < 1}
          onClick={() => donate('uniform')}
          className="px-3.5 py-2 rounded-lg bg-purple-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
        >
          Equip Brigandine (+12% Army, +4% Morale)
        </button>
        <button
          disabled={engine.getItemCount('wood_common') < 4}
          onClick={() => donate('timber')}
          className="px-3.5 py-2 rounded-lg bg-amber-800 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
        >
          Palisade Timber x4 (+8% Army)
        </button>
        <button
          disabled={engine.getItemCount('herbal_tonic') < 1}
          onClick={() => donate('tonic')}
          className="px-3.5 py-2 rounded-lg bg-teal-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold cursor-pointer"
        >
          Infirmary Tonic (+6% Morale & Cure)
        </button>
      </div>
      {msg && <div className="text-emerald-300 font-medium">{msg}</div>}
    </div>
  );
};

// 13. SOLDIER TACTICAL SQUAD COMMAND
const SoldierSquadBody: React.FC<{ engine: GameEngine; onRefresh: () => void }> = ({
  engine,
  onRefresh,
}) => {
  const [msg, setMsg] = useState<string | null>(null);
  const squad = engine.world.soldierSquad;

  if (engine.player.professionId !== 'soldier' || !squad) {
    return (
      <div className="text-xs text-slate-400">
        Tactical squad command is exclusive to the Soldier profession.
      </div>
    );
  }

  const combatLv = engine.player.skills.combat.level;
  const maxSlots = getMaxSquadSize(combatLv);
  const mods = computeSquadCombatModifiers(squad, combatLv);
  const orderUsedToday = squad.lastOrderDay === engine.world.day;

  const eligibleDraftNpcs = engine.npcs.filter(
    (n) =>
      n.status !== 'dead' &&
      (n.status === 'enlisted' || n.trust >= 50) &&
      !squad.members.some((m) => m.sourceNpcId === n.id)
  );

  const pickFormation = (f: SquadFormation) => {
    const res = engine.setSoldierFormation(f);
    setMsg(res.message);
    onRefresh();
  };

  const recruit = (role: SquadRole, sourceNpcId?: string) => {
    const res = engine.recruitSquadMember(role, sourceNpcId);
    setMsg(res.message);
    onRefresh();
  };

  const issueOrder = (id: SquadOrderId) => {
    const res = engine.issueSoldierOrder(id);
    setMsg(res.message);
    onRefresh();
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#0d1118] border border-slate-800 rounded-lg p-3 font-mono tabular-nums">
        <div>
          <div className="text-[10px] text-slate-400 uppercase">Squad Slots</div>
          <div className="text-amber-200 font-bold text-sm">
            {squad.members.length}/{maxSlots}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-400 uppercase">Readiness</div>
          <div className={squad.readiness >= 30 ? 'text-emerald-300 font-bold text-sm' : 'text-rose-300 font-bold text-sm'}>
            {squad.readiness}%
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-400 uppercase">Combat Modifiers</div>
          <div className="text-slate-100 font-semibold">
            +{mods.atkBonus} ATK · +{mods.defBonus} DEF
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-400 uppercase">Support / Trauma</div>
          <div className="text-sky-300 font-semibold">
            {mods.supportBoltDmg} dmg · -{Math.round(mods.traumaMitigation * 100)}% Trauma
          </div>
        </div>
      </div>

      {/* Formations */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-slate-200 font-semibold">
          <Shield className="w-3.5 h-3.5 text-sky-400" />
          <span>Tactical Formation</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(['phalanx', 'wedge', 'skirmish'] as SquadFormation[]).map((fId) => {
            const def = SQUAD_FORMATIONS[fId];
            const active = squad.formation === fId;
            return (
              <button
                key={fId}
                onClick={() => pickFormation(fId)}
                className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-950/60 border-sky-400 text-slate-100'
                    : 'bg-[#0d1118] border-slate-800 hover:border-slate-600 text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1 font-semibold">
                  <span>{def.label}</span>
                  <span className="text-[10px] font-mono tabular-nums text-sky-300">
                    {active ? 'ACTIVE' : def.stance}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1 leading-snug">{def.summary}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Roster & Recruitment */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-slate-200 font-semibold">
          <span className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-amber-400" />
            <span>Active Squad Roster</span>
          </span>
          <span className="text-[11px] text-slate-400 font-mono tabular-nums">
            {combatLv < 3
              ? `Next slot unlocks at Combat Lv.${combatLv + 1}`
              : 'Max command slots unlocked'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {squad.members.map((m) => {
            const rDef = SQUAD_ROLE_DEFS[m.role];
            return (
              <div
                key={m.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0d1118] border border-slate-800"
              >
                <div>
                  <div className="font-semibold text-slate-100">{m.name}</div>
                  <div className="text-[11px] text-slate-400">{rDef.summary}</div>
                </div>
                <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-200 text-[10px] font-mono uppercase shrink-0">
                  {rDef.label}
                </span>
              </div>
            );
          })}
        </div>

        {squad.members.length < maxSlots && (
          <div className="space-y-2 pt-1">
            <div className="text-[11px] text-slate-300 font-medium">
              Recruit Garrison Specialist (Gold: <span className="font-mono tabular-nums text-amber-300">{engine.player.gold}g</span>)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(['pikeman', 'shieldbearer', 'scout', 'medic'] as SquadRole[]).map((role) => {
                const def = SQUAD_ROLE_DEFS[role];
                const canAfford = engine.player.gold >= def.costGold;
                return (
                  <button
                    key={role}
                    disabled={!canAfford}
                    onClick={() => recruit(role)}
                    className="text-left px-3 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-100">
                      <span>Recruit {def.label}</span>
                      <span className="font-mono tabular-nums text-amber-300">{def.costGold}g</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{def.summary}</div>
                  </button>
                );
              })}
            </div>

            {eligibleDraftNpcs.length > 0 && (
              <div className="pt-1 space-y-1.5">
                <div className="text-[11px] text-emerald-300 font-medium">
                  Draft Trusted Town Veteran (-18g discount)
                </div>
                <div className="flex flex-wrap gap-2">
                  {eligibleDraftNpcs.slice(0, 3).map((npc) => {
                    const def = getNPCDef(npc.id);
                    const draftRole: SquadRole =
                      npc.id === 'finn' ? 'medic' :
                      npc.id === 'rowan' || npc.id === 'pip' ? 'scout' :
                      npc.id === 'dorn' ? 'pikeman' : 'shieldbearer';
                    const discountCost = Math.max(18, SQUAD_ROLE_DEFS[draftRole].costGold - 18);
                    return (
                      <button
                        key={npc.id}
                        disabled={engine.player.gold < discountCost}
                        onClick={() => recruit(draftRole, npc.id)}
                        className="px-2.5 py-1.5 rounded-md bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-700/70 disabled:opacity-50 text-emerald-200 cursor-pointer"
                      >
                        Draft {def.name} as {SQUAD_ROLE_DEFS[draftRole].label} ({discountCost}g)
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Daily Tactical Orders */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-slate-200 font-semibold">
          <span className="flex items-center gap-1.5">
            <Swords className="w-3.5 h-3.5 text-rose-400" />
            <span>Daily Tactical Orders (1 per day)</span>
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-400">
            {orderUsedToday ? 'Order issued today' : 'Ready for Day ' + engine.world.day}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {SQUAD_ORDERS.map((ord) => {
            const missingMembers = Boolean(ord.minMembers && squad.members.length < ord.minMembers);
            const missingArmy = Boolean(ord.minArmy && engine.world.armySupplies < ord.minArmy);
            const missingStamina = engine.player.stamina < ord.staminaCost;
            const missingGold = Boolean(ord.goldCost && engine.player.gold < ord.goldCost);
            const missingFood = Boolean(ord.foodCost && engine.world.foodReserves < ord.foodCost);
            const disabled =
              orderUsedToday ||
              missingMembers ||
              missingArmy ||
              missingStamina ||
              missingGold ||
              missingFood;

            return (
              <button
                key={ord.id}
                disabled={disabled}
                onClick={() => issueOrder(ord.id)}
                className="text-left p-2.5 rounded-lg border border-slate-700 bg-[#0d1118] hover:bg-slate-800/80 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 font-semibold text-amber-200">
                  <span>{ord.label}</span>
                  <span className="text-[10px] font-mono tabular-nums text-slate-300">
                    {ord.costSummary}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300 mt-1">{ord.effectSummary}</div>
              </button>
            );
          })}
        </div>
      </div>

      {msg && <div className="text-emerald-300 font-medium">{msg}</div>}
    </div>
  );
};
