import React from 'react';
import { Volume2, VolumeX, BookOpen, Pause, Eye, ClipboardList } from 'lucide-react';
import { getItem } from '../game/data/itemsAndRecipes';
import { HUDSnapshot } from '../game/types';

interface GameHUDProps {
  hud: HUDSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onToggleAscii: () => void;
  onOpenJournal: () => void;
  onOpenTaskBoard: () => void;
  onOpenSquad?: () => void;
  onPause: () => void;
  onUseSkill: () => void;
  onDash: () => void;
  onRest: () => void;
  onUseConsumable: (id: string) => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  muted,
  onToggleMute,
  onToggleAscii,
  onOpenJournal,
  onOpenTaskBoard,
  onOpenSquad,
  onPause,
  onUseSkill,
  onDash,
  onRest,
  onUseConsumable,
}) => {
  const clockStr = `${String(hud.hour).padStart(2, '0')}:${String(Math.floor(hud.minute / 10) * 10).padStart(2, '0')}`;
  const consumables = hud.inventory
    .filter((s) => {
      const cat = getItem(s.id).category;
      return cat === 'consumable' || cat === 'crop';
    })
    .slice(0, 4);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Row: Left World Clock & Right Compact Controls */}
      <div className="flex items-start justify-between gap-4">
        <div className="bg-[#0e1218]/90 border border-slate-700/80 rounded-lg px-3.5 py-2.5 text-xs shadow-lg max-w-md">
          <div className="flex items-center gap-2 font-mono-num text-amber-300 font-semibold">
            <span>DAY {hud.day}/365</span>
            <span aria-hidden="true">·</span>
            <span>{clockStr}</span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-200">{hud.zoneName}</span>
            <span aria-hidden="true">·</span>
            <span
              title={`Day ${hud.day} Weather (${hud.weatherLabel}) · Stamina Recovery: ${Math.round(hud.weatherStaminaMult * 100)}%`}
              className={hud.weather === 'ash_fall' ? 'text-rose-300' : hud.weather === 'rain' ? 'text-sky-300' : hud.weather === 'mist' ? 'text-slate-300' : 'text-amber-200'}
            >
              {hud.weatherLabel}
              {hud.weatherStaminaMult !== 1
                ? ` (${hud.weatherStaminaMult > 1 ? '+' : ''}${Math.round((hud.weatherStaminaMult - 1) * 100)}% STA)`
                : ''}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300 mt-1 font-mono-num">
            <span className={hud.phase >= 3 ? 'text-rose-400 font-semibold' : 'text-emerald-300'}>
              Phase {hud.phase}: {hud.phaseName}
            </span>
            <span aria-hidden="true">·</span>
            <span
              title={hud.actProgression.nextObjectiveSummary}
              className="text-amber-200 font-semibold"
            >
              Act {hud.actProgression.currentAct} ({hud.actProgression.completedCount}/{hud.actProgression.total})
            </span>
            <span aria-hidden="true">·</span>
            <span>Army {Math.round(hud.armySupplies)}%</span>
            <span aria-hidden="true">·</span>
            <span>Food {Math.round(hud.foodReserves)}%</span>
            <span aria-hidden="true">·</span>
            <span>Morale {Math.round(hud.villageMorale)}%</span>
          </div>
          {hud.activeEvent.type !== 'none' && (
            <div className="text-[11px] mt-1 font-medium truncate" style={{ color: hud.activeEvent.accentColor }}>
              Event: {hud.activeEvent.title}
              {hud.activeEvent.type === 'demon_incursion' && hud.incursionRemaining > 0
                ? ` (${hud.incursionRemaining} Raiders Left)`
                : ''}
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            onClick={onOpenTaskBoard}
            title="Village Task Board & Town Calendar (B)"
            className="flex items-center gap-1.5 px-3 py-2 bg-[#0e1218]/90 hover:bg-slate-800 border border-slate-700/80 rounded-lg text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ClipboardList className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              Board{hud.readyTaskCount > 0 ? ` (${hud.readyTaskCount})` : ''}
            </span>
          </button>
          <button
            onClick={onOpenJournal}
            title="Journal & World Map (J)"
            className="flex items-center gap-1.5 px-3 py-2 bg-[#0e1218]/90 hover:bg-slate-800 border border-slate-700/80 rounded-lg text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-amber-400" />
            <span>Journal</span>
          </button>
          <button
            onClick={onToggleAscii}
            title="Toggle ASCII Vision (V)"
            className={`flex items-center gap-1.5 px-3 py-2 border rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              hud.asciiVision
                ? 'bg-amber-600 text-slate-950 border-amber-500'
                : 'bg-[#0e1218]/90 hover:bg-slate-800 text-slate-200 border-slate-700/80'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>ASCII</span>
          </button>
          <button
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="p-2 bg-[#0e1218]/90 hover:bg-slate-800 border border-slate-700/80 rounded-lg text-slate-200 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>
          <button
            onClick={onPause}
            aria-label="Pause Game"
            className="p-2 bg-[#0e1218]/90 hover:bg-slate-800 border border-slate-700/80 rounded-lg text-slate-200 transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bottom Row: Combo Indicator + Nearby Prompt + Compact Player Strip */}
      <div className="flex flex-col items-center gap-2">
        {/* Live Combo Flow Indicator */}
        {hud.comboCount >= 1 && (
          <div className="bg-[#0e1218]/92 border border-amber-500/70 rounded-lg px-3.5 py-1.5 shadow-lg min-w-[210px]">
            <div className="flex items-center justify-between gap-3 text-xs font-mono tabular-nums">
              <span className={hud.comboCount >= 12 ? 'text-amber-300 font-bold' : hud.comboCount >= 6 ? 'text-orange-300 font-bold' : 'text-slate-100 font-semibold'}>
                {hud.comboCount}x {hud.comboTierLabel}
              </span>
              <span className="text-[11px] text-emerald-300">{hud.comboBonusLabel}</span>
            </div>
            <div className="w-full h-1 bg-slate-900 rounded-full mt-1 overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${
                  hud.comboCount >= 12 ? 'bg-amber-400' : hud.comboCount >= 6 ? 'bg-orange-400' : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.min(100, Math.round((hud.comboTimer / Math.max(0.1, hud.comboMaxTimer)) * 100))}%` }}
              />
            </div>
          </div>
        )}

        {/* Nearby Interaction Prompt */}
        {hud.nearbyPrompt && (
          <div className="bg-[#0e1218]/95 border border-amber-500/60 px-3.5 py-1.5 rounded-md text-xs font-medium text-amber-200 shadow-md">
            {hud.nearbyPrompt}
          </div>
        )}

        <div className="w-full flex items-end justify-between gap-4">
          {/* Toasts */}
          <div className="hidden md:flex flex-col gap-1 max-w-xs">
            {hud.toasts.map((t) => (
              <div
                key={t.id}
                className={`px-3 py-1.5 rounded bg-[#0e1218]/90 border text-xs ${
                  t.tone === 'danger'
                    ? 'border-rose-700/70 text-rose-200'
                    : t.tone === 'warn'
                      ? 'border-amber-700/70 text-amber-200'
                      : t.tone === 'good'
                        ? 'border-emerald-700/70 text-emerald-200'
                        : 'border-slate-700 text-slate-200'
                }`}
              >
                {t.text}
              </div>
            ))}
          </div>

          {/* Center Status & Hotbar */}
          <div className="pointer-events-auto mx-auto bg-[#0e1218]/92 border border-slate-700/80 rounded-lg px-4 py-2.5 flex flex-wrap items-center gap-4 shadow-xl">
            <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
              <div>
                <div className="text-[11px] text-slate-300 flex items-center gap-2">
                  <span>
                    {hud.appearance.name} · {hud.primarySkillRank} {hud.profession.name} Lv.{hud.playerLevel}
                  </span>
                  <span className="text-slate-400">
                    ({hud.questXp}/{hud.questNextXp} Quest XP)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 mt-0.5">
                  <span className="text-rose-300 font-semibold">
                    HP {Math.round(hud.hp)}/{hud.maxHp}
                  </span>
                  <span className="text-emerald-300 font-semibold">
                    STA {Math.round(hud.stamina)}/{hud.maxStamina}
                  </span>
                  <span
                    title={
                      hud.fatigue >= 95
                        ? 'Exhausted: Use [T] Rest or sleep in a Bed before acting'
                        : hud.fatigue >= 70
                          ? 'Fatigued: -15% Speed, -20% Power, +25% STA Cost'
                          : 'Fatigue accumulates with exertion and recovers via [T] Rest or Sleep'
                    }
                    className={
                      hud.fatigue >= 95
                        ? 'text-rose-400 font-bold'
                        : hud.fatigue >= 70
                          ? 'text-rose-300 font-semibold'
                          : hud.fatigue >= 50
                            ? 'text-amber-300 font-semibold'
                            : 'text-slate-300'
                    }
                  >
                    FAT {Math.round(hud.fatigue)}%
                  </span>
                  <span className="text-sky-300 font-semibold">
                    {hud.focusLabel} {Math.round(hud.focus)}/{hud.maxFocus}
                  </span>
                  <span className="text-amber-300 font-semibold">
                    {hud.gold}g
                  </span>
                  {hud.profession.id === 'cultivator' && (
                    <span className="text-purple-300 font-semibold">Qi {hud.qiStage}/10</span>
                  )}
                  {hud.profession.id === 'soldier' && (
                    <>
                      <span className="text-rose-400 font-semibold">Trauma {hud.trauma}%</span>
                      {hud.soldierSquad && (
                        <span className="text-sky-300 font-semibold">
                          Squad {hud.soldierSquad.members.length} · {hud.soldierSquad.formation.toUpperCase()} ({hud.soldierSquad.readiness}%)
                        </span>
                      )}
                    </>
                  )}
                </div>
                {hud.profession.id === 'mage' && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    {[0, 1, 2].map((slot) => {
                      const spell = hud.spellSlots[slot];
                      return (
                        <span
                          key={slot}
                          title={
                            spell?.name
                              ? `${spell.name} · ${spell.focusCost} Focus · ${spell.quality}`
                              : 'Empty spell slot'
                          }
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-mono-num ${
                            spell?.ready
                              ? 'bg-blue-900/60 border-blue-500/60 text-blue-100'
                              : spell?.name
                                ? 'bg-slate-900 border-slate-700 text-slate-400'
                                : 'bg-slate-950 border-slate-800 text-slate-600'
                          }`}
                        >
                          [{slot + 5}] {spell?.name ? spell.name : '—'}
                          {spell?.cooldownRemaining ? ` ${spell.cooldownRemaining}s` : ''}
                        </span>
                      );
                    })}
                    <span className="text-[10px] text-violet-300 font-mono-num">
                      Insight {hud.runeInsight}
                      {hud.runeAnomalies > 0 ? ` · Scars ${hud.runeAnomalies}` : ''}
                    </span>
                  </div>
                )}
                <div
                  title={`Profession Level ${hud.playerLevel}: ${hud.questXp}/${hud.questNextXp} Quest XP (${hud.questsCompletedCount} quests completed)`}
                  className="w-full h-1 bg-slate-900 rounded-full mt-1.5 overflow-hidden"
                >
                  <div
                    className="h-full bg-amber-400/90"
                    style={{ width: `${Math.min(100, Math.round((hud.questXp / Math.max(1, hud.questNextXp)) * 100))}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="h-7 w-px bg-slate-800 hidden sm:block" />

            <div className="flex items-center gap-1.5">
              <button
                onClick={onDash}
                disabled={!hud.dashReady || hud.fatigue >= 95}
                title="Dodge Dash (Shift)"
                className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  hud.dashReady && hud.fatigue < 95
                    ? 'bg-slate-800 hover:bg-slate-700 text-sky-200 border border-slate-700'
                    : 'bg-slate-900 text-slate-500 border border-slate-800 cursor-not-allowed'
                }`}
              >
                [Shift] Dash
              </button>

              <button
                onClick={onUseSkill}
                disabled={!hud.cheatReady}
                title={`${hud.profession.cheatSkillDesc} (${hud.skillUsesRemaining}/${hud.skillUsesMax} uses today · Cap scales with Lv.${hud.playerLevel})`}
                className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  hud.cheatReady
                    ? 'bg-amber-600 hover:bg-amber-500 text-slate-950 font-semibold'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                [F] {hud.profession.cheatSkillName} ({hud.skillUsesRemaining}/{hud.skillUsesMax}){!hud.cheatReady && hud.cheatCooldownSec > 0 ? ` ${hud.cheatCooldownSec}s` : ''}
              </button>

              {hud.profession.id === 'soldier' && onOpenSquad && (
                <button
                  onClick={onOpenSquad}
                  title="Command Squad Formation, Recruitment & Daily Orders (G)"
                  className="px-3 py-1.5 rounded text-xs font-medium bg-sky-900/70 hover:bg-sky-800/80 text-sky-100 border border-sky-600/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  [G] Squad ({hud.soldierSquad?.members.length ?? 1})
                </button>
              )}

              <button
                onClick={onRest}
                title="Rest 2h out of danger: recovers +55 Stamina, -55% Fatigue & +16 HP"
                className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  hud.fatigue >= 70 || hud.stamina < 25
                    ? 'bg-emerald-900/60 hover:bg-emerald-800/70 text-emerald-200 border-emerald-500/70'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                }`}
              >
                [T] Rest (+2h)
              </button>

              {consumables.map((c, idx) => (
                <button
                  key={c.id}
                  onClick={() => onUseConsumable(c.id)}
                  title={`Use ${getItem(c.id).name}`}
                  className="px-2.5 py-1.5 rounded text-xs bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-mono tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                >
                  [{idx + 1}] {getItem(c.id).name.split(' ')[0]} x{c.qty}
                </button>
              ))}
            </div>
          </div>

          <div className="hidden md:block w-40 text-right text-[11px] text-slate-400">
            {hud.equippedWeaponName}
            {hud.activeBuffName && <div className="text-emerald-300">{hud.activeBuffName}</div>}
          </div>
        </div>
      </div>
    </div>
  );
};
