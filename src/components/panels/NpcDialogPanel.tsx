import React, { useState } from 'react';
import { BookOpen, CheckCircle2, Circle, Clock, Moon, Sparkles } from 'lucide-react';
import { soundEngine } from '../../game/audio/soundEngine';
import { WORLD_MAPS } from '../../game/data/maps';
import { getEffectiveNPCScheduleForDay, getNPCDef } from '../../game/data/npcs';
import { getNpcActGuidance } from '../../game/data/professionActGoals';
import { GameEngine } from '../../game/engine/GameEngine';

export interface NPCDialogBodyProps {
  npcId: string;
  engine: GameEngine;
  onRefresh: () => void;
}

export const NPCDialogBody: React.FC<NPCDialogBodyProps> = (props) => {
  const npc = props.engine.npcs.find((n) => n.id === props.npcId);
  if (npc?.asleep) {
    return <SleepingNPCDialogBody {...props} />;
  }
  return <AwakeNPCDialogBody {...props} />;
};

const SleepingNPCDialogBody: React.FC<NPCDialogBodyProps> = ({ npcId, engine, onRefresh }) => {
  const def = getNPCDef(npcId);
  const info = engine.getNPCSleepInfo(npcId);
  const [response, setResponse] = useState<{ message: string; trustDelta: number } | null>(null);

  const handleKnock = () => {
    const res = engine.knockOnSleepingNpc(npcId);
    setResponse({ message: res.message, trustDelta: res.trustDelta });
    onRefresh();
  };

  const wakeLabel = `${String(info.wakeHour).padStart(2, '0')}:00`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>
          {def.role} · {WORLD_MAPS[def.schedule[0].zone].name} · {info.homeLabel}
        </span>
        <span className="px-2 py-0.5 rounded bg-indigo-950/80 border border-indigo-500/40 text-indigo-200 font-semibold">
          Asleep · wakes ~{wakeLabel}
        </span>
      </div>

      <div className="p-5 rounded-lg bg-[#0b1220] border border-indigo-900/60 text-slate-200 space-y-3">
        <div className="flex items-center gap-2 text-indigo-200 font-semibold">
          <Moon className="w-4 h-4" />
          <span>{def.name} is asleep</span>
        </div>
        <div className="text-sm italic text-slate-400">
          From inside {info.homeLabel}: “{info.sleepTalk}”
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          The door is barred and the window is dark. Whatever business you have can wait for morning —
          unless you want to knock.
        </p>

        {response ? (
          <div className="p-3 rounded-lg bg-indigo-950/50 border border-indigo-700/50 text-sm text-indigo-100">
            {response.message}
            {response.trustDelta !== 0 && (
              <span className="ml-2 font-mono text-xs text-amber-300">
                ({response.trustDelta > 0 ? '+' : ''}
                {response.trustDelta} Trust)
              </span>
            )}
          </div>
        ) : (
          <button
            onClick={handleKnock}
            className="px-3 py-2 rounded-md bg-indigo-800/80 hover:bg-indigo-700 border border-indigo-500/50 text-indigo-100 text-sm font-semibold cursor-pointer"
          >
            Knock softly on the door
          </button>
        )}
        {info.disturbedToday && !response && (
          <div className="text-xs text-slate-500">You already knocked here tonight.</div>
        )}
      </div>
    </div>
  );
};

const AwakeNPCDialogBody: React.FC<NPCDialogBodyProps> = ({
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

  const hasCureItem =
    engine.getItemCount('plague_panacea') > 0 || engine.getItemCount('herbal_tonic') > 0;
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
          {npc.reaction && npc.reaction !== 'calm' && (
            <span
              className={`px-2 py-0.5 rounded border font-semibold ${
                npc.reaction === 'guard'
                  ? 'bg-red-950/80 border-red-500/40 text-red-200'
                  : npc.reaction === 'heal'
                    ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-200'
                    : 'bg-amber-950/80 border-amber-500/40 text-amber-200'
              }`}
            >
              {npc.reaction === 'guard'
                ? 'Holding the street'
                : npc.reaction === 'heal'
                  ? 'Tending the wounded'
                  : npc.reaction === 'hide'
                    ? 'Shuttered and hiding'
                    : 'Fleeing to cover'}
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

      {readyTasks.length > 0 && (
        <div className="p-3.5 rounded-lg bg-[#161a24] border border-amber-600/50 space-y-2.5">
          <div className="text-xs font-semibold text-amber-200">
            Ready Task Board Contracts (In-Person Delivery: +20% Bonus Gold & +5 Trust)
          </div>
          <div className="space-y-2">
            {readyTasks.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 text-xs border-t border-slate-800/80 pt-2"
              >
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
                    {String(slot.startHour).padStart(2, '0')}:00–
                    {String(slot.endHour).padStart(2, '0')}:00 · {WORLD_MAPS[slot.zone].name}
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
              <span className="text-amber-300 font-medium">{rel.kind}</span> ({getNPCDef(rel.npcId).name}) —{' '}
              {rel.note}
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
