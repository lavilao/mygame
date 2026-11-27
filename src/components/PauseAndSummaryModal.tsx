import React from 'react';
import { X } from 'lucide-react';
import { LegacyData, WorldRuntimeState } from '../game/types';
import { describeActiveLegacyModifiers } from '../game/systems/legacy';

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
          <p className="text-xs text-slate-400 mt-1">
            WASD Move · Shift Dash · Space/E Act · F Skill · T Rest · V ASCII · J Journal
          </p>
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-xl bg-[#121720] border border-slate-700 rounded-xl p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div>
          <div className={`text-xs font-semibold ${isFallen ? 'text-rose-400' : 'text-emerald-400'}`}>
            {isFallen ? 'Tragedy Recorded' : 'Chronicle Preserved'} · Day {world.day} of 365
          </div>
          <h2 className="font-display text-2xl font-bold text-white mt-1">
            {world.endingType === 'VICTORY_SLAYER'
              ? 'The Demon King Shattered'
              : world.endingType === 'PACT'
                ? 'The Cold Truce'
                : world.endingType === 'FALLEN'
                  ? 'A Voice Silenced'
                  : 'Walls of Hope Endures'}
          </h2>
          <p className="text-sm text-slate-300 mt-2 leading-relaxed">{world.endingReason}</p>
        </div>

        <div className="grid grid-cols-3 gap-3 py-3 border-y border-slate-800 text-xs font-mono-num">
          <div>
            <div className="text-slate-400">Lives Completed</div>
            <div className="text-base font-semibold text-amber-300">{legacy.runsCompleted}</div>
          </div>
          <div>
            <div className="text-slate-400">Professions</div>
            <div className="text-base font-semibold text-white">{legacy.completedProfessions.length} / 16</div>
          </div>
          <div>
            <div className="text-slate-400">Food Reserves</div>
            <div className="text-base font-semibold text-emerald-300">{legacy.foodReserves}%</div>
          </div>
        </div>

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
            <div className="font-semibold text-slate-200">Recorded Lives</div>
            {legacy.records.map((r, i) => (
              <div key={i} className="p-3 rounded-lg bg-slate-900/70 border border-slate-800">
                <div className="flex justify-between text-amber-200 font-medium">
                  <span>{r.characterName} · {r.endingTitle}</span>
                  <span className="font-mono-num text-slate-400">Day {r.completedDay}</span>
                </div>
                <p className="text-slate-300 mt-1">{r.summary}</p>
              </div>
            ))}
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
