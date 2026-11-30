import React from 'react';
import { X } from 'lucide-react';
import { LegacyData, WorldRuntimeState } from '../game/types';
import { describeActiveLegacyModifiers } from '../game/systems/legacy';
import { evaluateAllLegacyPerks } from '../game/data/legacyPerks';
import { PROFESSIONS } from '../game/data/professions';

interface PauseModalProps {
  onResume: () => void;
  onSave: () => void;
  onQuitToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onSave,
  onQuitToTitle,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-sm bg-[#121720] border border-slate-700 rounded-xl p-6 space-y-5 shadow-2xl">
        <div className="text-center">
          <h2 className="font-display text-2xl font-bold text-amber-200">Game Paused</h2>
        </div>

        <div className="space-y-2.5">
          <button
            onClick={onResume}
            className="w-full py-2.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Resume
          </button>
          <button
            onClick={onSave}
            className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-medium rounded-lg transition-colors cursor-pointer"
          >
            Save Progress
          </button>
          <button
            onClick={onQuitToTitle}
            className="w-full py-2.5 bg-transparent hover:bg-slate-800/80 text-slate-300 border border-slate-700 font-medium rounded-lg transition-colors cursor-pointer"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
};

interface RunSummaryModalProps {
  world: WorldRuntimeState;
  legacy: LegacyData;
  onNextProfession: () => void;
  onTitleScreen: () => void;
}

export const RunSummaryModal: React.FC<RunSummaryModalProps> = ({
  world,
  legacy,
  onNextProfession,
  onTitleScreen,
}) => {
  const isFallen = world.endingType === 'FALLEN';
  const notes = describeActiveLegacyModifiers(legacy);
  const unlockedPerks = evaluateAllLegacyPerks(legacy).filter((p) => p.unlockedTier > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-xl bg-[#121720] border border-slate-700 rounded-xl p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="rounded-lg border border-indigo-700/40 bg-indigo-950/30 px-3.5 py-3 text-xs text-slate-300">
          <div className="font-semibold text-indigo-200">The Keeper&apos;s Loom · Life {legacy.runsCompleted}</div>
          <p className="mt-1 leading-relaxed">
            This life has ended. Another person may now live the same historical days. The Keeper carries the world&apos;s consequences forward; she cannot undo them or choose who must save Muros.
          </p>
        </div>
        <div>
          <div className={`text-xs font-semibold ${isFallen ? 'text-rose-400' : 'text-emerald-400'}`}>
            {isFallen ? 'Tragedy Recorded' : 'Chronicle Preserved'} · Day {world.day} of 365
          </div>
          <h2 className="font-display text-2xl font-bold text-white mt-1">
            {world.endingTitle ||
              (world.endingType === 'VICTORY_SLAYER'
                ? 'The Demon King Shattered'
                : world.endingType === 'PACT'
                  ? 'The Cold Truce'
                  : world.endingType === 'FALLEN'
                    ? 'A Voice Silenced'
                    : 'Walls of Hope Endures')}
          </h2>
          <p className="text-sm text-slate-300 mt-2 leading-relaxed">{world.endingReason}</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 py-3 border-y border-slate-800 text-xs font-mono-num">
          <div>
            <div className="text-slate-400">Lives Completed</div>
            <div className="text-base font-semibold text-amber-300">{legacy.runsCompleted}</div>
          </div>
          <div>
            <div className="text-slate-400">Act Goals</div>
            <div className="text-base font-semibold text-amber-200">{(world.completedActGoals || []).length} / 3</div>
          </div>
          <div>
            <div className="text-slate-400">Professions</div>
            <div className="text-base font-semibold text-white">{legacy.completedProfessions.length} / 16</div>
          </div>
          <div>
            <div className="text-slate-400">Legacy Perks</div>
            <div className="text-base font-semibold text-sky-300">{unlockedPerks.length} / 16</div>
          </div>
          <div>
            <div className="text-slate-400">Food Reserves</div>
            <div className="text-base font-semibold text-emerald-300">{legacy.foodReserves}%</div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-emerald-300">
            Unlocked Cross-Run Legacy Perks ({unlockedPerks.length} / 16)
          </div>
          {unlockedPerks.length === 0 ? (
            <p className="text-xs text-slate-400">Reach Lv.3+ in any profession&apos;s primary skill to unlock a trait.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {unlockedPerks.map(({ perk, highestLevel, unlockedTier, activeBonusText }) => (
                <div key={perk.professionId} className="p-2.5 rounded-lg bg-slate-900 border border-emerald-800/50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-amber-200">{perk.perkName}</span>
                    <span className="font-mono tabular-nums text-[11px] text-emerald-400">
                      T{unlockedTier} · Lv.{highestLevel}
                    </span>
                  </div>
                  <div className="text-[11px] text-emerald-300 mt-0.5">{activeBonusText}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {legacy.chronicleEntries.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-semibold text-indigo-200">The Keeper&apos;s record</div>
            {legacy.chronicleEntries.slice(-2).reverse().map((entry, index) => (
              <div key={`${entry.professionId}-${entry.day}-${index}`} className="rounded-lg border border-slate-800 bg-slate-900 p-3 text-xs space-y-1">
                <div className="font-semibold text-amber-200">{entry.characterName} · Day {entry.day}</div>
                <p className="text-slate-300"><span className="text-slate-500">Historical truth: </span>{entry.historicalTruth}</p>
                <p className="text-indigo-200"><span className="text-indigo-400">Public memory: </span>{entry.publicMemory}</p>
                {entry.authoredByBard && <div className="text-[10px] text-amber-300">This account was shaped by a Bard.</div>}
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2">
          <div className="text-xs font-semibold text-amber-200">
            World Legacy Active for Your Next Profession
          </div>
          {notes.length === 0 ? (
            <p className="text-xs text-slate-400">World state recorded.</p>
          ) : (
            <ul className="space-y-1 text-xs text-slate-300 bg-slate-900 p-3.5 rounded-lg border border-slate-800">
              {notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <button
            onClick={onTitleScreen}
            className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-sm font-medium cursor-pointer"
          >
            Title Screen
          </button>
          <button
            onClick={onNextProfession}
            className="px-6 py-2.5 bg-amber-600 hover:bg-amber-500 text-slate-950 rounded-lg text-sm font-semibold cursor-pointer"
          >
            Choose Next Profession
          </button>
        </div>
      </div>
    </div>
  );
};

interface LegacyViewerModalProps {
  legacy: LegacyData;
  onClose: () => void;
  onResetLegacy: () => void;
}

export const LegacyViewerModal: React.FC<LegacyViewerModalProps> = ({
  legacy,
  onClose,
  onResetLegacy,
}) => {
  const notes = describeActiveLegacyModifiers(legacy);
  const unlockedPerks = evaluateAllLegacyPerks(legacy).filter((p) => p.unlockedTier > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl bg-[#121720] border border-slate-700 rounded-xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0d1118]">
          <h2 className="font-display text-lg font-bold text-amber-200">
            World Legacy Chronicle ({legacy.completedProfessions.length}/16 Professions)
          </h2>
          <button
            onClick={onClose}
            aria-label="Close chronicle"
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          <div className="p-3.5 rounded-lg bg-indigo-950/30 border border-indigo-700/40 space-y-1.5">
            <div className="font-semibold text-indigo-200">The Keeper&apos;s Loom · {legacy.runsCompleted} lives remembered</div>
            <p className="text-slate-300 leading-relaxed">
              Each recorded life revisits the same historical days through a different person. The Keeper preserves this record; she does not choose a hero or undo what happened. This world&apos;s food, readiness, morale, knowledge, and stories carry into the next life.
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
            <div className="font-semibold text-emerald-300">Unlocked Legacy Perks ({unlockedPerks.length}/16)</div>
            {unlockedPerks.length === 0 ? (
              <div className="text-slate-400">Complete a profession run (Lv.3+ primary skill) to unlock permanent cross-run traits.</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {unlockedPerks.map(({ perk, highestLevel, unlockedTier, activeBonusText }) => {
                  const profName = PROFESSIONS.find((p) => p.id === perk.professionId)?.name || perk.professionId;
                  return (
                    <div key={perk.professionId} className="p-2.5 rounded bg-slate-950/70 border border-emerald-800/40">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-amber-200">{perk.perkName}</span>
                        <span className="font-mono tabular-nums text-[11px] text-emerald-400">
                          Tier {unlockedTier} · {profName} Lv.{highestLevel}
                        </span>
                      </div>
                      <div className="text-emerald-300 mt-0.5">{activeBonusText}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800 space-y-1.5">
            <div className="font-semibold text-amber-300">Active World Modifiers</div>
            {notes.length === 0 ? (
              <div className="text-slate-400">No modifiers recorded yet.</div>
            ) : (
              <ul className="space-y-1 text-slate-300">
                {notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-slate-200">Recorded Lives · historical truth & public memory</div>
            {[...legacy.records].map((r, i) => {
              const chronicleEntry = legacy.chronicleEntries.find(
                (entry) => entry.professionId === r.professionId && entry.characterName === r.characterName && entry.day === r.completedDay
              );
              return (
                <div key={`${r.characterName}-${r.completedDay}-${i}`} className="p-3 rounded-lg bg-slate-900/70 border border-slate-800">
                  <div className="flex justify-between text-amber-200 font-medium">
                    <span>{r.characterName} · {r.endingTitle}</span>
                    <span className="font-mono-num text-slate-400">
                      {r.peakSkillLevel ? `Lv.${r.peakSkillLevel} · ` : ''}Day {r.completedDay}
                    </span>
                  </div>
                  <p className="text-slate-300 mt-1"><span className="text-slate-500">What happened: </span>{chronicleEntry?.historicalTruth || r.historicalTruth || r.summary}</p>
                  <p className="text-indigo-200/90 mt-1"><span className="text-indigo-400">What the village remembers: </span>{chronicleEntry?.publicMemory || r.publicMemory || r.summary}</p>
                  {chronicleEntry?.authoredByBard && <div className="text-[10px] text-amber-300 mt-1">Public account shaped by a Bard</div>}
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-800 flex justify-between items-center bg-[#0d1118]">
          <button
            onClick={onResetLegacy}
            className="px-3.5 py-1.5 text-xs text-rose-400 hover:text-rose-300 border border-rose-800/50 rounded cursor-pointer"
          >
            Reset World Legacy
          </button>
          <button
            onClick={onClose}
            className="px-5 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
