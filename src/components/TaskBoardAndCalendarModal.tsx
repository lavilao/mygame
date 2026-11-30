import React, { useState } from 'react';
import { Calendar, CheckCircle2, ClipboardList, Lock, ShieldAlert, Sparkles, X } from 'lucide-react';
import { soundEngine } from '../game/audio/soundEngine';
import { getSeasonForDay, getUpcomingTownEvents } from '../game/data/calendarEvents';
import { getItem } from '../game/data/itemsAndRecipes';
import { getNPCDef } from '../game/data/npcs';
import { GameEngine } from '../game/engine/GameEngine';
import { HUDSnapshot, TaskBoardQuest } from '../game/types';

interface TaskBoardAndCalendarModalProps {
  hud: HUDSnapshot;
  engine: GameEngine;
  onClose: () => void;
}

export const TaskBoardAndCalendarModal: React.FC<TaskBoardAndCalendarModalProps> = ({
  hud,
  engine,
  onClose,
}) => {
  const [tab, setTab] = useState<'tasks' | 'calendar'>('tasks');
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);

  const tasks = engine.getBoardTasksForProfession();
  const classTasks = tasks.filter((t) => t.professionId !== 'any');
  const openTasks = tasks.filter((t) => t.professionId === 'any');
  const dailyContracts = engine.getDailyGuildContracts();

  const season = getSeasonForDay(hud.day);
  const upcomingEvents = getUpcomingTownEvents(hud.day, hud.phase, 14);
  const activeEv = hud.activeEvent;

  const handleEventAction = () => {
    const msg = engine.triggerTownEventAction();
    if (msg && msg.startsWith('Need')) {
      engine.pushToast(msg, 'warn');
    }
    refresh();
  };

  const renderTaskCard = (task: TaskBoardQuest) => {
    const issuer = getNPCDef(task.issuerNpcId);
    const issuerLive = (hud.npcSummaries || []).find((n) => n.id === task.issuerNpcId);
    const isCompleted = engine.world.completedTaskIds.includes(task.id);
    const isAccepted = engine.world.acceptedTaskIds.includes(task.id);
    const phaseLocked = hud.phase < task.minPhase;
    const ready = !phaseLocked && !isCompleted && engine.isTaskRequirementMet(task);
    const progress = engine.getTaskProgressLabel(task);

    return (
      <div
        key={task.id}
        className={`p-3.5 rounded-lg border space-y-2 ${
          isCompleted
            ? 'bg-slate-900/40 border-slate-800/70 opacity-65'
            : ready
              ? 'bg-[#111c22] border-emerald-600/60'
              : 'bg-slate-900/80 border-slate-800'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] text-slate-400">
              Tier {task.tier} · Issued by <span style={{ color: issuer.color }} className="font-semibold">{issuer.name}</span> ({issuer.role})
              {issuerLive ? ` · In ${issuerLive.zoneName}` : ''}
            </div>
            <div className="font-semibold text-sm text-amber-100 mt-0.5">{task.title}</div>
          </div>
          <div className="text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0">
            {isCompleted ? (
              <span className="text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Completed</span>
              </span>
            ) : phaseLocked ? (
              <span className="text-slate-500 flex items-center gap-1">
                <Lock className="w-3 h-3" />
                <span>Phase {task.minPhase}</span>
              </span>
            ) : ready ? (
              <span className="text-emerald-300 font-semibold">Ready to Claim</span>
            ) : isAccepted ? (
              <span className="text-sky-300">Active</span>
            ) : (
              <span className="text-slate-400">Available</span>
            )}
          </div>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">{task.summary}</p>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs">
          <div className="space-y-0.5">
            <div className="font-mono tabular-nums text-amber-200">{progress}</div>
            <div className="text-[11px] text-emerald-300/90">Reward: {task.rewardSummary}</div>
            {!isCompleted && !phaseLocked && (
              <div className="text-[11px] text-slate-400">
                Tip: Hand to {issuer.name} directly in {issuerLive?.zoneName || 'town'} for +20% bonus gold.
              </div>
            )}
          </div>

          {!isCompleted && !phaseLocked && (
            <div className="shrink-0">
              {ready ? (
                <button
                  onClick={() => {
                    engine.completeTask(task.id);
                    refresh();
                  }}
                  className="px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Claim Reward
                </button>
              ) : !isAccepted ? (
                <button
                  onClick={() => {
                    engine.acceptTask(task.id);
                    refresh();
                  }}
                  className="px-3.5 py-1.5 rounded-md bg-amber-600 hover:bg-amber-500 text-slate-950 font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Accept Contract
                </button>
              ) : (
                <span className="text-[11px] text-sky-300 font-medium">In Progress</span>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-4xl bg-[#121720] border border-slate-700 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0d1118] gap-3">
          <div className="flex items-center gap-2 overflow-x-auto">
            <button
              onClick={() => {
                soundEngine.playUiClick();
                setTab('tasks');
              }}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === 'tasks' ? 'bg-amber-600 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Task Board ({hud.readyTaskCount} Ready)</span>
            </button>
            <button
              onClick={() => {
                soundEngine.playUiClick();
                setTab('calendar');
              }}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === 'calendar' ? 'bg-amber-600 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Town Calendar · Day {hud.day}/365</span>
            </button>
          </div>
          <button
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            aria-label="Close board"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* Today's Active Town Event Banner */}
          <div className="p-4 rounded-lg bg-[#0d121a] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-mono tabular-nums" style={{ color: season.color }}>
                Day {hud.day} of 365 · {season.name}
              </div>
              <div className="font-display text-lg font-bold text-white flex items-center gap-2">
                {activeEv.type === 'demon_incursion' ? (
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                ) : activeEv.type !== 'none' ? (
                  <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                ) : null}
                <span>{activeEv.title}</span>
              </div>
              <p className="text-xs text-slate-300">{activeEv.description}</p>
              <div className="text-xs font-medium" style={{ color: activeEv.accentColor }}>
                {activeEv.type === 'demon_incursion'
                  ? `Active Raiders Remaining: ${hud.incursionRemaining} · ${activeEv.effectSummary}`
                  : activeEv.effectSummary}
              </div>
            </div>

            {activeEv.actionLabel && (
              <div className="shrink-0">
                {activeEv.type === 'demon_incursion' && hud.incursionRemaining === 0 ? (
                  <span className="text-xs font-semibold text-emerald-400 whitespace-nowrap">
                    Incursion Repelled Today
                  </span>
                ) : hud.eventActionClaimed ? (
                  <span className="text-xs font-semibold text-emerald-400 whitespace-nowrap">
                    Event Action Claimed
                  </span>
                ) : (
                  <button
                    onClick={handleEventAction}
                    className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-slate-950 font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {activeEv.actionLabel}
                  </button>
                )}
              </div>
            )}
          </div>

          {tab === 'tasks' && (() => {
            const climax = engine.getJobClimaxStatus();
            const climaxDone = hud.climaxCompletedThisRun || climax.completedAlready;
            return (
            <div className="space-y-5">
              {/* Profession War Climax & United 16 Voices */}
              <div className={`p-4 rounded-lg border space-y-3 ${
                hud.climaxCompletedThisRun
                  ? 'bg-[#0f1d1b] border-emerald-500/70'
                  : climax.allMet
                    ? 'bg-[#161c28] border-amber-500/80'
                    : 'bg-slate-900/80 border-slate-800'
              }`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
                      <span className="text-amber-300 font-semibold">
                        {climax.kind} War Climax
                      </span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="text-slate-200">
                        Act {hud.actProgression.currentAct} ({hud.actProgression.completedCount}/{hud.actProgression.total} Acts)
                      </span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="text-sky-300">
                        United Voices: {hud.warSynergyCount}/16
                      </span>
                    </div>
                    <div className="font-display text-base font-bold text-white">{climax.title}</div>
                    <p className="text-xs text-slate-300 leading-relaxed">{climax.summary}</p>
                    <div className="text-[11px] text-emerald-300 font-medium">
                      {climax.warImpact} · Act Synergy: Act II+ (+5 Morale), Act III (+30 Quest XP)
                    </div>
                  </div>
                  <div className="shrink-0">
                    {hud.climaxCompletedThisRun ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-950/60 border border-emerald-600/50 text-emerald-300 text-xs font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Anchored This Run</span>
                      </span>
                    ) : (
                      <button
                        disabled={!climax.allMet}
                        onClick={() => {
                          const res = engine.attemptJobClimax();
                          if (!res.ok) engine.pushToast(res.message, 'warn');
                          refresh();
                        }}
                        className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-xs whitespace-nowrap cursor-pointer"
                      >
                        {climaxDone ? 'Re-Anchor War Climax' : 'Trigger War Climax'}
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-800/80 text-xs">
                  {climax.requirements.map((req, idx) => (
                    <div
                      key={idx}
                      className={`px-2.5 py-2 rounded border flex items-start gap-2 ${
                        req.met
                          ? 'bg-emerald-950/30 border-emerald-700/50 text-emerald-200'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400'
                      }`}
                    >
                      <CheckCircle2 className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${req.met ? 'text-emerald-400' : 'text-slate-600'}`} />
                      <span>{req.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Rotating Daily Guild Commissions */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-emerald-300">
                    Daily Guild Commissions (Repeatable · Day {hud.day})
                  </span>
                  <span className="text-slate-400 font-mono tabular-nums">
                    Claimed Today: {dailyContracts.filter((c) => c.claimed).length} / {dailyContracts.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {dailyContracts.map((c) => {
                    const owned = engine.getItemCount(c.reqItemId);
                    const reqName = getItem(c.reqItemId).name;
                    return (
                      <div
                        key={c.id}
                        className={`p-3 rounded-lg border flex flex-col justify-between gap-2.5 ${
                          c.claimed
                            ? 'bg-slate-900/40 border-slate-800/70 opacity-60'
                            : c.ready
                              ? 'bg-[#111c22] border-emerald-600/60'
                              : 'bg-slate-900/80 border-slate-800'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-xs text-amber-100">{c.title}</span>
                            {c.claimed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-amber-200">
                            {reqName}: {owned}/{c.reqQty}
                          </div>
                          <div className="text-[11px] text-emerald-300/90">
                            +{c.rewardGold}g · +{c.rewardQuestXp} Quest XP · {c.reserveNote}
                          </div>
                        </div>
                        {c.claimed ? (
                          <div className="text-[11px] text-emerald-400 font-medium">Delivered Today</div>
                        ) : (
                          <button
                            disabled={!c.ready}
                            onClick={() => {
                              engine.completeDailyContract(c.id);
                              refresh();
                            }}
                            className="w-full py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-xs cursor-pointer"
                          >
                            {c.ready ? 'Deliver Goods' : 'Gather Required'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-amber-200">
                    {hud.profession.name} Contracts (Issued by Townsfolk)
                  </span>
                  <span className="text-slate-400 font-mono tabular-nums">
                    Completed: {engine.world.completedTaskIds.length} / {tasks.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3">
                  {classTasks.map(renderTaskCard)}
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-800">
                <div className="text-xs font-semibold text-sky-300">
                  Open Frontier Bounties & Emergency Reserves
                </div>
                <div className="grid grid-cols-1 gap-3">
                  {openTasks.map(renderTaskCard)}
                </div>
              </div>
            </div>
            );
          })()}

          {tab === 'calendar' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                  <div className="text-slate-400">Spring (Phase 1)</div>
                  <div className={`font-semibold mt-0.5 ${hud.phase === 1 ? 'text-emerald-300' : 'text-slate-300'}`}>
                    Days 1 – 90
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                  <div className="text-slate-400">Summer (Phase 2)</div>
                  <div className={`font-semibold mt-0.5 ${hud.phase === 2 ? 'text-amber-300' : 'text-slate-300'}`}>
                    Days 91 – 180
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                  <div className="text-slate-400">Autumn (Phase 3)</div>
                  <div className={`font-semibold mt-0.5 ${hud.phase === 3 ? 'text-orange-300' : 'text-slate-300'}`}>
                    Days 181 – 270
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                  <div className="text-slate-400">Winter (Phase 4)</div>
                  <div className={`font-semibold mt-0.5 ${hud.phase === 4 ? 'text-rose-400' : 'text-slate-300'}`}>
                    Days 271 – 365
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-amber-200">
                  Upcoming Town Events (Next 14 Days)
                </div>
                {upcomingEvents.length === 0 ? (
                  <p className="text-xs text-slate-400">No major festivals or alerts scheduled in the remaining days before Day 365.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {upcomingEvents.map((ev) => (
                      <div key={ev.id} className="p-3 rounded-lg bg-slate-900/80 border border-slate-800 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">{ev.title}</span>
                          <span className="font-mono tabular-nums" style={{ color: ev.accentColor }}>
                            Day {ev.day} ({ev.day - hud.day}d)
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300">{ev.effectSummary}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
