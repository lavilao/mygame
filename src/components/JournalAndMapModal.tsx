import React, { useState } from 'react';
import { X } from 'lucide-react';
import { WORLD_MAPS } from '../game/data/maps';
import { getItem } from '../game/data/itemsAndRecipes';
import { GameEngine } from '../game/engine/GameEngine';
import { soundEngine } from '../game/audio/soundEngine';
import { HUDSnapshot, SkillKey, ZoneId } from '../game/types';

interface JournalAndMapModalProps {
  hud: HUDSnapshot;
  engine: GameEngine;
  onClose: () => void;
}

const ZONE_FAST_TRAVEL: Record<ZoneId, { x: number; y: number; gridArea: string }> = {
  mine: { x: 16, y: 18, gridArea: 'NW · Abyssal Shaft' },
  farm: { x: 15, y: 18, gridArea: 'N · Family Fields' },
  tower: { x: 15, y: 18, gridArea: 'NE · Wizard Peaks' },
  smithy: { x: 15, y: 13, gridArea: 'W · Forge & Anvil' },
  plaza: { x: 17, y: 15, gridArea: 'Center · Village Hub' },
  forest: { x: 8, y: 12, gridArea: 'E · Spirit Forest' },
  tavern: { x: 15, y: 14, gridArea: 'Hall · Cracked Cup' },
  market: { x: 15, y: 14, gridArea: 'Stalls · Morning Market' },
};

export const JournalAndMapModal: React.FC<JournalAndMapModalProps> = ({
  hud,
  engine,
  onClose,
}) => {
  const [tab, setTab] = useState<'map' | 'skills' | 'bag' | 'legacy'>('map');

  const handleTravel = (z: ZoneId) => {
    const dest = ZONE_FAST_TRAVEL[z];
    engine.teleportToZone(z, dest.x, dest.y);
    onClose();
  };

  const handleRetireEarly = () => {
    engine.commitVictoryLegacy(
      'VICTORY_SURVIVOR',
      `Retired from active duty on Day ${hud.day}, passing your legacy onward to future voices.`
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-3xl bg-[#121720] border border-slate-700 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0d1118]">
          <div className="flex items-center gap-2">
            {(['map', 'skills', 'bag', 'legacy'] as const).map((t) => (
              <button
                key={t}
                onClick={() => {
                  soundEngine.playUiClick();
                  setTab(t);
                }}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium capitalize cursor-pointer ${
                  tab === t ? 'bg-amber-600 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {t === 'map' ? 'World Map' : t === 'bag' ? 'Inventory' : t}
              </button>
            ))}
          </div>
          <button
            onClick={onClose}
            aria-label="Close journal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {tab === 'map' && (
            <div className="space-y-4">
              <div className="text-xs text-slate-300">
                Click any district of <span className="text-amber-300 font-medium">Walls of Hope</span> to travel there immediately, or walk through village gates on foot.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(['mine', 'farm', 'tower', 'smithy', 'plaza', 'forest', 'tavern', 'market'] as ZoneId[]).map(
                  (z) => {
                    const map = WORLD_MAPS[z];
                    const current = hud.zone === z;
                    return (
                      <button
                        key={z}
                        onClick={() => handleTravel(z)}
                        className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          current
                            ? 'bg-amber-950/35 border-amber-500'
                            : 'bg-slate-900 hover:bg-slate-800 border-slate-800'
                        }`}
                      >
                        <div className="text-[11px] text-slate-400">{ZONE_FAST_TRAVEL[z].gridArea}</div>
                        <div className="font-semibold text-sm text-white mt-0.5">
                          {map.name} {current ? '(Here)' : ''}
                        </div>
                        <div className="text-xs text-slate-400 mt-1">{map.subtitle}</div>
                      </button>
                    );
                  }
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-slate-900/70 border border-slate-800">
                <div className="text-xs font-semibold text-amber-200 mb-1.5">
                  {hud.profession.name} Act Progression
                </div>
                <ul className="space-y-1 text-xs text-slate-300">
                  {hud.profession.actGoals.map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {tab === 'skills' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {(Object.keys(hud.skills) as SkillKey[]).map((k) => {
                const s = hud.skills[k];
                const pct = Math.min(100, Math.round((s.xp / s.nextXp) * 100));
                const isPrimary = k === hud.profession.primarySkill;
                return (
                  <div
                    key={k}
                    className={`p-3 rounded-lg border ${
                      isPrimary ? 'bg-slate-800/80 border-amber-500/60' : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <div className="flex justify-between text-xs">
                      <span className="capitalize font-medium text-slate-100">{k}</span>
                      <span className="font-mono-num text-amber-300">Lv.{s.level}</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-950 rounded-full mt-2 overflow-hidden">
                      <div className="h-full bg-amber-500" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono-num mt-1">
                      {s.xp} / {s.nextXp} XP
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'bag' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-400">
                Click weapons, outfits, or consumables to equip or use them.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {hud.inventory.map((stack) => {
                  const def = getItem(stack.id);
                  const actionable =
                    def.category === 'weapon' ||
                    def.category === 'tool' ||
                    def.category === 'outfit' ||
                    def.category === 'consumable' ||
                    def.category === 'crop';
                  return (
                    <button
                      key={stack.id}
                      onClick={() => actionable && engine.equipItem(stack.id)}
                      className={`p-3 rounded-lg border text-left transition-colors ${
                        actionable
                          ? 'bg-slate-900 hover:bg-slate-800 border-slate-700 cursor-pointer'
                          : 'bg-slate-900/50 border-slate-800 cursor-default'
                      }`}
                    >
                      <div className="flex justify-between text-xs font-semibold">
                        <span style={{ color: def.color }}>{def.name}</span>
                        <span className="font-mono-num text-slate-300">x{stack.qty}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">{def.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'legacy' && (
            <div className="space-y-4 text-xs">
              <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800 space-y-1.5">
                <div className="font-semibold text-amber-200">Active Cross-Run Legacy Modifiers</div>
                {hud.legacyActiveNotes.length === 0 ? (
                  <p className="text-slate-400">
                    No prior lives have completed yet. Your actions in this run will shape future runs.
                  </p>
                ) : (
                  <ul className="space-y-1 text-slate-300">
                    {hud.legacyActiveNotes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-4">
                <div>
                  <div className="font-semibold text-slate-200">Conclude Life & Pass Legacy</div>
                  <div className="text-slate-400 mt-0.5">
                    Commit your current crafts, food reserves, chronicle, and discoveries to the world and begin a new profession.
                  </div>
                </div>
                <button
                  onClick={handleRetireEarly}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-slate-950 font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Record Legacy
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
