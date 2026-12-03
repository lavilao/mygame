import React, { useEffect, useRef, useState } from 'react';
import { X, Lock, Award, Clock, CheckCircle2, Circle, Compass, MapPin, AlertTriangle, CloudRain, Users, ShieldAlert, Store } from 'lucide-react';
import { getWorldMapDiscovery, getVisibleWorldMapRoutes, WORLD_MAP_LAYOUT, WORLD_MAP_POSITIONS, WORLD_MAPS } from '../game/data/maps';
import { BESTIARY_DEFS, BestiaryDef } from '../game/data/bestiary';
import { getItem } from '../game/data/itemsAndRecipes';
import { getEffectiveNPCScheduleForDay } from '../game/data/npcs';
import { PROFESSIONS } from '../game/data/professions';
import { computeAggregateLegacyBonuses, evaluateAllLegacyPerks } from '../game/data/legacyPerks';
import { getSkillRankInfo } from '../game/systems/ranks';
import { GameEngine } from '../game/engine/GameEngine';
import { drawDetailedEnemy } from '../game/engine/spriteRenderer';
import { soundEngine } from '../game/audio/soundEngine';
import { EnemyEntity, HUDSnapshot, SkillKey, ZoneId } from '../game/types';

interface JournalAndMapModalProps {
  hud: HUDSnapshot;
  engine: GameEngine;
  onClose: () => void;
}

const ZONE_FAST_TRAVEL: Record<ZoneId, { x: number; y: number; gridArea: string }> = {
  mine: { x: 16, y: 18, gridArea: 'West Ridge' },
  farm: { x: 15, y: 18, gridArea: 'Valley Crossroads' },
  tower: { x: 15, y: 18, gridArea: 'Eastern Peaks' },
  deep_mine: { x: 17, y: 23, gridArea: 'Lower Mine' },
  mine_2: { x: 15, y: 20, gridArea: 'Lower Mine' },
  mine_3: { x: 16, y: 24, gridArea: 'Lower Mine' },
  mine_4: { x: 15, y: 22, gridArea: 'Lower Mine' },
  mine_5: { x: 2, y: 4, gridArea: 'Lower Mine' },
  smithy: { x: 15, y: 13, gridArea: 'West Road' },
  plaza: { x: 17, y: 15, gridArea: 'Village Center' },
  forest: { x: 8, y: 12, gridArea: 'Old Forest' },
  battlefield: { x: 20, y: 13, gridArea: 'Frontier' },
  palace: { x: 16, y: 20, gridArea: 'Civic Hall' },
  harbor: { x: 16, y: 12, gridArea: 'Southern Coast' },
  barracks: { x: 16, y: 20, gridArea: 'Garrison' },
  tavern: { x: 15, y: 14, gridArea: 'Plaza Interior' },
  market: { x: 15, y: 14, gridArea: 'Plaza Interior' },
};

const MonsterPortrait: React.FC<{ def: BestiaryDef; discovered: boolean }> = ({ def, discovered }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = 72 * dpr;
    canvas.height = 72 * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 72, 72);

    const dummyEnemy: EnemyEntity = {
      id: def.id,
      bestiaryId: def.id,
      zone: def.habitats[0],
      kind: def.kind,
      name: def.name,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      hp: 100,
      maxHp: 100,
      damage: 10,
      speed: 1,
      color: def.color,
      accentColor: def.accentColor,
      isMiniBoss: def.isMiniBoss,
      abilityKind: def.abilityKind,
      state: 'patrol',
      stateTimer: 0,
      hitFlash: 0,
      attackAngle: 0,
    };

    drawDetailedEnemy(ctx, dummyEnemy, 36, 40, 1.2, {
      silhouetteOnly: !discovered,
      hideHp: true,
      scale: def.kind === 'demon_king' ? 0.86 : def.isMiniBoss ? 0.96 : 1.15,
    });
  }, [def, discovered]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: 72, height: 72 }}
      className="shrink-0 rounded-lg bg-[#0a0e14] border border-slate-800"
    />
  );
};

export const JournalAndMapModal: React.FC<JournalAndMapModalProps> = ({
  hud,
  engine,
  onClose,
}) => {
  const [tab, setTab] = useState<'map' | 'villagers' | 'bestiary' | 'skills' | 'bag' | 'legacy'>('map');
  const [selectedMonsterId, setSelectedMonsterId] = useState<string>(BESTIARY_DEFS[0].id);
  const [bestiaryFilter, setBestiaryFilter] = useState<
    'all' | 'forest' | 'mine' | 'tower' | 'deep_mine' | 'harbor' | 'battlefield' | 'bosses'
  >('all');
  const [selectedNpcId, setSelectedNpcId] = useState<string>(hud.npcSummaries[0]?.id || 'bob');
  const [npcFilter, setNpcFilter] = useState<'all' | 'here' | 'sick'>('all');

  const discoveredCount = BESTIARY_DEFS.filter(
    (b) => (hud.bestiary?.[b.id]?.encountered || 0) > 0
  ).length;

  const filteredBestiary = BESTIARY_DEFS.filter((b) => {
    if (bestiaryFilter === 'all') return true;
    if (bestiaryFilter === 'bosses') return Boolean(b.isMiniBoss) || b.threatRank === 'Boss';
    if (bestiaryFilter === 'forest') return b.habitats.includes('forest') && !b.isMiniBoss && b.threatRank !== 'Boss';
    if (bestiaryFilter === 'mine') return b.habitats.includes('mine') && !b.isMiniBoss && b.threatRank !== 'Boss';
    if (bestiaryFilter === 'tower') return b.habitats.includes('tower') && !b.isMiniBoss && b.threatRank !== 'Boss';
    if (bestiaryFilter === 'deep_mine') return b.habitats.includes('deep_mine') && !b.isMiniBoss && b.threatRank !== 'Boss';
    if (bestiaryFilter === 'harbor') return b.habitats.includes('harbor') && !b.isMiniBoss && b.threatRank !== 'Boss';
    if (bestiaryFilter === 'battlefield') return b.habitats.includes('battlefield') && !b.isMiniBoss && b.threatRank !== 'Boss';
    return (
      (b.habitats.includes('plaza') ||
        b.habitats.includes('farm') ||
        b.habitats.includes('market') ||
        b.habitats.includes('tavern')) &&
      !b.isMiniBoss &&
      b.threatRank !== 'Boss'
    );
  });

  const handleTravel = (z: ZoneId) => {
    const dest = ZONE_FAST_TRAVEL[z];
    if (engine.fastTravelToZone(z, dest.x, dest.y)) {
      onClose();
    }
  };

  const handleRetireEarly = () => {
    engine.commitVictoryLegacy(
      'VICTORY_SURVIVOR',
      `Retired from active duty on Day ${hud.day}, passing your legacy onward to future voices.`
    );
    onClose();
  };

  const activeEntry = BESTIARY_DEFS.find((b) => b.id === selectedMonsterId) || BESTIARY_DEFS[0];
  const activeRecord = hud.bestiary?.[activeEntry.id];
  const isDiscovered = (activeRecord?.encountered || 0) > 0;
  const kills = activeRecord?.defeated || 0;
  const runs = hud.runsCompleted || 0;

  const weaknessUnlocked = isDiscovered && (kills >= 1 || runs >= 1);
  const tacticsUnlocked = isDiscovered && (kills >= 2 || runs >= 1);
  const loreStage1Unlocked = isDiscovered;
  const loreStage2Unlocked = isDiscovered && (kills >= 3 || runs >= 1);
  const loreStage3Unlocked = isDiscovered && (kills >= 5 || runs >= 2);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-4xl bg-[#121720] border border-slate-700 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0d1118] gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {([
              { id: 'map', label: 'World Map' },
              { id: 'villagers', label: 'Villagers' },
              { id: 'bestiary', label: `Bestiary (${discoveredCount}/${BESTIARY_DEFS.length})` },
              { id: 'skills', label: 'Life Ranks' },
              { id: 'bag', label: 'Inventory' },
              { id: 'legacy', label: 'Legacy' },
            ] as const).map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  soundEngine.playUiClick();
                  setTab(t.id);
                }}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tab === t.id ? 'bg-amber-600 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            onClick={onClose}
            aria-label="Close journal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {tab === 'map' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 font-mono tabular-nums">
                <span>Charted {hud.discoveredZones.length}/{Object.keys(WORLD_MAPS).length} Places</span>
                <span className="text-slate-400">Road travel: use connected gates · Fast travel: 1h · 10 STA · +6 FAT</span>
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0a1117]">
                <div className="relative mx-auto" style={{ width: WORLD_MAP_LAYOUT.width, height: WORLD_MAP_LAYOUT.height }}>
                  <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="World routes drawn from the portals between places">
                    <defs>
                      <pattern id="map-grid" width="5" height="5" patternUnits="userSpaceOnUse">
                        <path d="M 5 0 L 0 0 0 5" fill="none" stroke="#334155" strokeWidth="0.08" opacity="0.45" />
                      </pattern>
                    </defs>
                    <rect width="100" height="100" fill="url(#map-grid)" />
                    {getVisibleWorldMapRoutes(hud.discoveredZones).map(({ from, to }) => {
                      const fromKnown = getWorldMapDiscovery(from, hud.discoveredZones) !== 'unknown';
                      const toKnown = getWorldMapDiscovery(to, hud.discoveredZones) !== 'unknown';
                      if (!fromKnown && !toKnown) return null;
                      const start = WORLD_MAP_POSITIONS[from];
                      const end = WORLD_MAP_POSITIONS[to];
                      const bothDiscovered = hud.discoveredZones.includes(from) && hud.discoveredZones.includes(to);
                      return <line key={`${from}:${to}`} x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={bothDiscovered ? '#d6a85f' : '#64748b'} strokeWidth={bothDiscovered ? 0.75 : 0.6} strokeDasharray={bothDiscovered ? undefined : '1.4 1.2'} opacity={bothDiscovered ? 0.9 : 0.72} />;
                    })}
                  </svg>
                  {Object.entries(WORLD_MAP_POSITIONS).map(([zoneId, position]) => {
                    const zone = zoneId as ZoneId;
                    const discovery = getWorldMapDiscovery(zone, hud.discoveredZones);
                    const discovered = discovery === 'discovered';
                    const rumored = discovery === 'rumored';
                    const current = hud.zone === zone;
                    const map = WORLD_MAPS[zone];
                    const zoneNpcs = discovered ? (hud.npcSummaries || []).filter((npc) => npc.zone === zone) : [];
                    const hasOpportunity = zoneNpcs.some((npc) => npc.hasOpportunityForPlayer || npc.readyTaskCount > 0);
                    const lowerMineFloor = zone === 'mine_2' || zone === 'mine_3' || zone === 'mine_4' || zone === 'mine_5' || zone === 'deep_mine';
                    const canTravel = discovered && !current && !lowerMineFloor;
                    const marker = discovered ? map.name : rumored ? 'Rumored place' : 'Unknown place';
                    const sickHere = discovered ? (hud.npcSummaries || []).filter((npc) => npc.zone === zone && npc.status === 'sick').length : 0;
                    const hostileCount = discovered ? engine.enemies.filter((enemy) => enemy.hp > 0 && enemy.zone === zone).length : 0;
                    const zoneState = current ? 'You are here' : discovered ? (lowerMineFloor ? 'Lift access only' : hasOpportunity ? 'Opportunity nearby' : 'Charted') : rumored ? 'Rumored' : 'Uncharted';
                    return (
                      <button
                        key={zone}
                        style={{ left: `${position.x}%`, top: `${position.y}%`, width: WORLD_MAP_LAYOUT.cardWidth, height: WORLD_MAP_LAYOUT.cardHeight }}
                        disabled={!canTravel}
                        onClick={() => canTravel && handleTravel(zone)}
                        title={discovered ? `${map.name} · ${position.label}${lowerMineFloor ? ' · Reach by shaft-mouth lift' : ''}${sickHere ? ` · ${sickHere} sick villager${sickHere === 1 ? '' : 's'}` : ''}${hostileCount ? ` · ${hostileCount} hostile${hostileCount === 1 ? '' : 's'}` : ''}` : marker}
                        className={`absolute z-10 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-lg border px-2 py-1 text-left shadow-lg transition-colors ${
                          current ? 'bg-amber-950 border-amber-400 text-amber-100' : discovered ? hasOpportunity ? 'bg-[#123027] border-emerald-600/70 text-white hover:bg-emerald-950 cursor-pointer' : 'bg-slate-900 border-slate-500 text-white hover:bg-slate-800 cursor-pointer' : rumored ? 'bg-slate-900/85 border-dashed border-amber-700 text-amber-200' : 'bg-slate-950/90 border-dashed border-slate-700 text-slate-500'
                        }`}
                      >
                        <span className="flex items-center gap-1 text-[9px] leading-none font-mono text-slate-400">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span className="truncate">{position.label}</span>
                          <span className="ml-auto flex shrink-0 items-center gap-1">
                            {sickHere > 0 && <Users className="w-2.5 h-2.5 text-purple-300" aria-label={`${sickHere} afflicted villager${sickHere === 1 ? '' : 's'}`} />}
                            {hostileCount > 0 && <ShieldAlert className="w-2.5 h-2.5 text-rose-300" aria-label={`${hostileCount} hostile${hostileCount === 1 ? '' : 's'}`} />}
                          </span>
                        </span>
                        <span className="mt-1 block truncate text-[10px] font-semibold leading-none">{discovered ? map.name : marker}</span>
                        <span className={`mt-1 block truncate text-[9px] leading-none ${current ? 'text-amber-200' : rumored ? 'text-amber-500' : discovered && lowerMineFloor ? 'text-sky-300' : 'text-slate-400'}`}>{zoneState}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-slate-400">
                <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-amber-500" /> Charted portal route</span>
                <span className="flex items-center gap-1"><span className="w-3 h-0 border-t border-dashed border-slate-400" /> Rumored route</span>
                <span>The western column descends shaft by shaft from the northern ridge; every line is a real portal, never a drawn shortcut.</span>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 space-y-2">
                <div className="text-xs font-semibold text-amber-200">Travel ledger</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1 text-[11px] text-slate-300">
                  <span>Fast travel: 1 hour, 10 stamina, +6 fatigue.</span>
                  <span>At 70+ fatigue, stamina cost rises to 13.</span>
                  <span>Requires a charted destination and no enemies within 7.5 tiles.</span>
                  <span>Exhaustion (95+ fatigue) or an ended run prevents travel.</span>
                  <span>Lower mine floors are reached by the shaft-mouth lift, never road fast travel.</span>
                  <span>Rumored places must first be reached through their actual portal gate.</span>
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 space-y-2">
                <div className="text-xs font-semibold text-sky-200">The world, today · Day {hud.day} · Phase {hud.phase}</div>
                <div className="flex flex-wrap gap-2 text-[10px]">
                  <span className="flex items-center gap-1 rounded bg-slate-950 px-2 py-1 text-slate-200"><CloudRain className="w-3 h-3" />{hud.weatherLabel}</span>
                  {hud.incursionRemaining > 0 && <span className="flex items-center gap-1 rounded bg-rose-950/70 px-2 py-1 text-rose-200"><AlertTriangle className="w-3 h-3" />Active breach · {hud.incursionRemaining} hostile{hud.incursionRemaining === 1 ? '' : 's'}</span>}
                  {(hud.sickNpcCount || 0) > 0 && <span className="flex items-center gap-1 rounded bg-purple-950/70 px-2 py-1 text-purple-200"><Users className="w-3 h-3" />{hud.sickNpcCount} villager{hud.sickNpcCount === 1 ? '' : 's'} afflicted</span>}
                  <span className="flex items-center gap-1 rounded bg-slate-950 px-2 py-1 text-slate-200"><Store className="w-3 h-3" />{engine.world.marketEventLabel} · {Math.round(engine.world.marketMultiplier * 100)}% prices</span>
                  <span className="flex items-center gap-1 rounded bg-slate-950 px-2 py-1 text-slate-200"><ShieldAlert className="w-3 h-3" />Supplies {Math.round(hud.armySupplies)} · Morale {Math.round(hud.villageMorale)} · Threat {Math.round(hud.demonThreat)}</span>
                </div>
              </div>

              <div className="p-4 rounded-lg bg-slate-900/70 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-amber-200">
                    {hud.profession.name} Campaign · Act {hud.actProgression.currentAct} of {hud.actProgression.total}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-300">
                    {hud.actProgression.completedCount}/{hud.actProgression.total} Complete · Phase {hud.phase} (Day {hud.day})
                  </div>
                </div>
                <div className="text-xs text-sky-200">
                  Next: {hud.actProgression.nextObjectiveSummary}
                </div>
                <div className="space-y-2.5">
                  {hud.actProgression.goals.map((goal) => {
                    const roman = goal.act === 1 ? 'I' : goal.act === 2 ? 'II' : 'III';
                    const phaseDay = goal.minPhase === 1 ? 1 : goal.minPhase === 2 ? 91 : goal.minPhase === 3 ? 181 : 271;
                    return (
                      <div
                        key={goal.id}
                        className={`p-3 rounded-lg border space-y-2 text-xs ${
                          goal.completed
                            ? 'bg-[#0f1d1b] border-emerald-700/50'
                            : goal.status === 'active'
                              ? 'bg-[#121b28] border-amber-500/60'
                              : 'bg-slate-950/60 border-slate-800/80'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-semibold text-slate-100">
                            Act {roman}: {goal.title}
                          </div>
                          <div className="flex items-center gap-1.5 font-mono tabular-nums text-[11px]">
                            {goal.completed ? (
                              <span className="flex items-center gap-1 text-emerald-300 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Completed</span>
                              </span>
                            ) : goal.status === 'active' ? (
                              <span className="flex items-center gap-1 text-amber-300 font-semibold">
                                <Compass className="w-3.5 h-3.5 shrink-0" />
                                <span>Active · Phase {goal.minPhase}+</span>
                              </span>
                            ) : goal.status === 'awaiting_phase' ? (
                              <span className="flex items-center gap-1 text-sky-300 font-semibold">
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                <span>Awaiting Phase {goal.minPhase} (Day {phaseDay}+)</span>
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-slate-400">
                                <Lock className="w-3 h-3 shrink-0" />
                                <span>Locked · Finish Act {goal.act === 2 ? 'I' : 'II'}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1">
                          {goal.requirements.map((req, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between gap-3 text-[11px]"
                            >
                              <span className={`flex items-center gap-1.5 min-w-0 ${req.met ? 'text-emerald-300' : 'text-slate-300'}`}>
                                {req.met ? (
                                  <CheckCircle2 className="w-3 h-3 shrink-0 text-emerald-400" />
                                ) : (
                                  <Circle className="w-3 h-3 shrink-0 text-slate-500" />
                                )}
                                <span className="truncate">{req.label}</span>
                              </span>
                              <span className={`font-mono tabular-nums shrink-0 ${req.met ? 'text-emerald-400' : 'text-slate-400'}`}>
                                {req.progress}
                              </span>
                            </div>
                          ))}
                        </div>

                        {!goal.completed && goal.missingReasons.length > 0 && (
                          <div className="text-[11px] text-amber-200/80 pt-1 border-t border-slate-800/70">
                            Remaining: {goal.missingReasons.join(' · ')}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'villagers' && (() => {
            const allNpcs = hud.npcSummaries || [];
            const filteredNpcs = allNpcs.filter((n) => {
              if (npcFilter === 'here') return n.zone === hud.zone;
              if (npcFilter === 'sick') return n.status === 'sick';
              return true;
            });
            const activeNpc = filteredNpcs.find((n) => n.id === selectedNpcId) || filteredNpcs[0] || allNpcs[0];
            const todaySched = activeNpc
              ? getEffectiveNPCScheduleForDay(
                  activeNpc.id,
                  hud.activeEvent.type,
                  hud.incursionRemaining > 0
                )
              : null;

            return (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                <div className="md:col-span-5 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {([
                      { id: 'all', label: `All (${allNpcs.length})` },
                      { id: 'here', label: 'Nearby' },
                      { id: 'sick', label: `Plague (${hud.sickNpcCount || 0})` },
                    ] as const).map((f) => (
                      <button
                        key={f.id}
                        onClick={() => setNpcFilter(f.id)}
                        className={`px-2.5 py-1 rounded border cursor-pointer ${
                          npcFilter === f.id
                            ? 'bg-amber-600 border-amber-500 text-slate-950 font-semibold'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-2 max-h-[56vh] overflow-y-auto pr-1">
                    {filteredNpcs.length === 0 ? (
                      <div className="p-4 rounded-lg bg-slate-900/60 border border-slate-800 text-xs text-slate-400">
                        No villagers match this filter.
                      </div>
                    ) : (
                      filteredNpcs.map((n) => {
                        const selected = activeNpc?.id === n.id;
                        const npcZoneCharted = hud.discoveredZones.includes(n.zone);
                        const targetCharted = hud.discoveredZones.includes(n.targetZone);
                        return (
                          <button
                            key={n.id}
                            onClick={() => {
                              soundEngine.playUiClick();
                              setSelectedNpcId(n.id);
                            }}
                            className={`w-full p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                              selected
                                ? 'bg-slate-800 border-amber-500/80'
                                : n.status === 'sick'
                                  ? 'bg-[#1a1020] hover:bg-slate-800/80 border-purple-700/60'
                                  : 'bg-slate-900/80 hover:bg-slate-800/70 border-slate-800'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-100 flex items-center gap-1.5 truncate">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: n.color }}
                                />
                                <span className="truncate">{n.name}</span>
                                {n.status === 'sick' && (
                                  <span className="px-1.5 py-0.5 rounded bg-purple-900/80 text-purple-200 text-[10px] font-semibold">
                                    PLAGUE
                                  </span>
                                )}
                              </span>
                              <span className="font-mono tabular-nums text-[11px] text-amber-300 shrink-0">
                                {npcZoneCharted ? n.zoneName : 'Uncharted'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 mt-0.5">
                              <span className="truncate">
                                {n.isMoving
                                  ? `Walking toward ${targetCharted ? WORLD_MAPS[n.targetZone].name : 'Uncharted'}`
                                  : n.activity}
                              </span>
                              <span className="font-mono tabular-nums text-slate-500 shrink-0">
                                {n.trust}%
                              </span>
                            </div>
                            {(n.hasOpportunityForPlayer || n.readyTaskCount > 0 || n.questTotalSteps > 0) && (
                              <div className="text-[11px] font-medium mt-1 flex items-center justify-between gap-2">
                                <span className={n.readyTaskCount > 0 || n.hasOpportunityForPlayer ? 'text-emerald-300 truncate' : 'text-slate-400 truncate'}>
                                  {n.readyTaskCount > 0
                                    ? `${n.readyTaskCount} Ready Task${n.readyTaskCount > 1 ? 's' : ''}`
                                    : n.hasOpportunityForPlayer
                                      ? `Window Open: ${n.opportunityTitle}`
                                      : n.questCompleted
                                        ? 'Arc Resolved'
                                        : n.questCurrentTitle || 'Story Arc'}
                                </span>
                                {n.questTotalSteps > 0 && (
                                  <span className="font-mono tabular-nums text-[10px] text-amber-300 shrink-0">
                                    {n.questCompleted ? `${n.questTotalSteps}/${n.questTotalSteps}` : `${n.questStep}/${n.questTotalSteps}`}
                                  </span>
                                )}
                              </div>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {activeNpc && todaySched && (() => {
                  const zoneCharted = hud.discoveredZones.includes(activeNpc.zone);
                  const targetCharted = hud.discoveredZones.includes(activeNpc.targetZone);
                  const isHere = activeNpc.zone === hud.zone;
                  return (
                  <div className="md:col-span-7 bg-[#0d1118] border border-slate-800 rounded-lg p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
                      <div>
                        <div className="text-xs text-slate-400 flex flex-wrap items-center gap-2">
                          <span>{activeNpc.role} · {todaySched.label} · Trust {activeNpc.trust}%</span>
                          {activeNpc.status === 'sick' && (
                            <span className="px-2 py-0.5 rounded bg-purple-900/70 border border-purple-500/40 text-purple-200 font-semibold">
                              Afflicted by Demon Plague
                            </span>
                          )}
                        </div>
                        <h3 className="font-display text-xl font-bold text-white mt-0.5">
                          {activeNpc.name}
                        </h3>
                        <div className="text-xs text-amber-200 mt-1">
                          {zoneCharted ? activeNpc.zoneName : 'Uncharted District'} · {activeNpc.activity}
                        </div>
                        {activeNpc.isMoving && (
                          <div className="text-[11px] text-sky-300 mt-0.5">
                            En route to {targetCharted ? WORLD_MAPS[activeNpc.targetZone].name : 'Uncharted District'}
                          </div>
                        )}
                      </div>
                      <button
                        disabled={!zoneCharted || isHere}
                        onClick={() => zoneCharted && !isHere && handleTravel(activeNpc.zone)}
                        className={`px-3.5 py-2 rounded-lg font-semibold text-xs whitespace-nowrap shrink-0 ${
                          !zoneCharted || isHere
                            ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            : 'bg-amber-600 hover:bg-amber-500 text-slate-950 cursor-pointer'
                        }`}
                      >
                        {!zoneCharted
                          ? 'Uncharted District'
                          : isHere
                            ? 'Here Now'
                            : `Go to ${activeNpc.zoneName} (1h)`}
                      </button>
                    </div>

                    {activeNpc.relationships && activeNpc.relationships.length > 0 && (
                      <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1 text-xs">
                        <div className="font-semibold text-amber-200">Town Connections</div>
                        {activeNpc.relationships.map((rel, idx) => (
                          <div key={idx} className="text-slate-300 text-[11px]">
                            {rel}
                          </div>
                        ))}
                      </div>
                    )}

                    {activeNpc.questTotalSteps > 0 && (
                      <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-amber-200">
                            {activeNpc.questCompleted
                              ? 'Story Arc Complete'
                              : `Story Step ${activeNpc.questStep + 1}/${activeNpc.questTotalSteps}: ${activeNpc.questCurrentTitle}`}
                          </span>
                          <span className="font-mono tabular-nums text-[11px] text-slate-400">
                            {activeNpc.questCompleted
                              ? `${activeNpc.questTotalSteps}/${activeNpc.questTotalSteps}`
                              : activeNpc.questReady
                                ? 'Ready'
                                : 'In Progress'}
                          </span>
                        </div>
                        {!activeNpc.questCompleted && activeNpc.questRequirementSummary && (
                          <div className="text-[11px] text-slate-300">
                            Objective: {activeNpc.questRequirementSummary}
                          </div>
                        )}
                        {activeNpc.questOutcome && (
                          <div className="text-[11px] text-emerald-200/90">
                            Outcome: {activeNpc.questOutcome}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="space-y-2 text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-sky-300">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Today’s Schedule & Opportunity Windows</span>
                      </div>
                      <div className="space-y-2 pt-1 max-h-[34vh] overflow-y-auto pr-1">
                        {todaySched.entries.map((slot, i) => {
                          const isNow = hud.hour >= slot.startHour && hud.hour < slot.endHour;
                          return (
                            <div
                              key={i}
                              className={`p-3 rounded-lg border ${
                                isNow
                                  ? 'bg-[#111c24] border-amber-500/60'
                                  : 'bg-slate-900/70 border-slate-800/80'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className={`font-mono tabular-nums font-semibold ${isNow ? 'text-amber-300' : 'text-slate-300'}`}>
                                  {String(slot.startHour).padStart(2, '0')}:00 – {String(slot.endHour).padStart(2, '0')}:00
                                </span>
                                <span className="text-slate-300 font-medium">
                                  {WORLD_MAPS[slot.zone].name}{isNow ? ' (Now)' : ''}
                                </span>
                              </div>
                              <div className="text-slate-400 mt-1">{slot.activity}</div>
                              {slot.opportunity && (
                                <div className="text-emerald-300 mt-1.5 font-medium">
                                  Window: {slot.opportunity.title} · {slot.opportunity.rewardSummary}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  );
                })()}
              </div>
            );
          })()}

          {tab === 'bestiary' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              {/* Roster List */}
              <div className="md:col-span-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                  <div className="flex flex-wrap gap-1">
                    {([
                      { id: 'all', label: `All (${BESTIARY_DEFS.length})` },
                      { id: 'forest', label: 'Forest' },
                      { id: 'mine', label: 'Mine' },
                      { id: 'tower', label: 'Peaks' },
                      { id: 'deep_mine', label: 'Lower Mine' },
                      { id: 'harbor', label: 'Harbor' },
                      { id: 'battlefield', label: 'Battlefield' },
                      { id: 'bosses', label: 'Bosses' },
                    ] as const).map((f) => (
                      <button
                        key={f.id}
                        onClick={() => setBestiaryFilter(f.id)}
                        className={`px-2 py-1 rounded border cursor-pointer ${
                          bestiaryFilter === f.id
                            ? 'bg-amber-600 border-amber-500 text-slate-950 font-semibold'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2 max-h-[54vh] overflow-y-auto pr-1">
                  {filteredBestiary.map((entry) => {
                    const rec = hud.bestiary?.[entry.id];
                    const seen = (rec?.encountered || 0) > 0;
                    const active = selectedMonsterId === entry.id;
                    return (
                      <button
                        key={entry.id}
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSelectedMonsterId(entry.id);
                        }}
                        className={`w-full p-2.5 rounded-lg border flex items-center gap-3 text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-800 border-amber-500/80'
                            : entry.isMiniBoss || entry.threatRank === 'Boss'
                              ? 'bg-[#1b1218] hover:bg-slate-800/80 border-rose-800/50'
                              : 'bg-slate-900/80 hover:bg-slate-800/70 border-slate-800'
                        }`}
                      >
                        <MonsterPortrait def={entry} discovered={seen} />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-slate-100 truncate">
                            {seen ? entry.name : 'Unknown Entity'}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {seen ? entry.epithet : entry.habitatLabel}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-1">
                            {seen
                              ? `Seen ${rec?.encountered || 0} · Slain ${rec?.defeated || 0}`
                              : `${entry.threatRank} · Uncharted`}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Detail Chronicle Sheet */}
              <div className="md:col-span-7 bg-[#0d1118] border border-slate-800 rounded-lg p-5 space-y-4">
                <div className="flex items-start gap-4 border-b border-slate-800 pb-4">
                  <MonsterPortrait def={activeEntry} discovered={isDiscovered} />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-slate-400">
                      Threat: {activeEntry.threatRank} · {activeEntry.habitatLabel}
                    </div>
                    <h3 className="font-display text-xl font-bold text-white mt-0.5">
                      {isDiscovered ? activeEntry.name : 'Unrecorded Threat'}
                    </h3>
                    <div className="text-xs text-amber-300/90 mt-0.5">
                      {isDiscovered ? activeEntry.epithet : 'Approach or engage in combat to log specimen'}
                    </div>
                    {isDiscovered && (
                      <div className="text-xs font-mono tabular-nums text-slate-400 mt-2">
                        Encountered {activeRecord?.encountered || 0} · Slain {kills} · First logged Day {activeRecord?.firstSeenDay || 1}
                      </div>
                    )}
                  </div>
                </div>

                {/* Weakness & Drops */}
                <div className="space-y-3 text-xs">
                  <div>
                    <div className="font-semibold text-amber-200 mb-1">Exploitable Weaknesses (+55% DMG)</div>
                    {weaknessUnlocked ? (
                      <div className="text-emerald-300 font-medium">{activeEntry.weaknessLabel}</div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-slate-500">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Defeat 1 specimen or complete 1 run to reveal weaknesses.</span>
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="font-semibold text-slate-200 mb-1">Field Tactics & Drops</div>
                    {tacticsUnlocked ? (
                      <div className="space-y-1 text-slate-300">
                        <p>{activeEntry.tacticsTip}</p>
                        <p className="text-amber-300/90">Drops: {activeEntry.dropsLabel}</p>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-slate-500">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Slay 2 specimens or complete 1 run to unlock combat notes & drops.</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Multi-Run Progressive Lore */}
                <div className="border-t border-slate-800 pt-4 space-y-2.5 text-xs">
                  <div className="font-semibold text-slate-200">Chronicle & Multi-Run Lore</div>

                  <div className={loreStage1Unlocked ? 'text-slate-300 leading-relaxed' : 'text-slate-600 flex items-center gap-1.5'}>
                    {loreStage1Unlocked ? (
                      activeEntry.loreStages[0]
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Encounter once to unlock Chapter I.</span>
                      </>
                    )}
                  </div>

                  <div className={loreStage2Unlocked ? 'text-slate-300 leading-relaxed border-t border-slate-800/70 pt-2' : 'text-slate-600 flex items-center gap-1.5 border-t border-slate-800/70 pt-2'}>
                    {loreStage2Unlocked ? (
                      activeEntry.loreStages[1]
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Slay 3 or complete 1 run to unlock Chapter II.</span>
                      </>
                    )}
                  </div>

                  <div className={loreStage3Unlocked ? 'text-amber-200/90 leading-relaxed border-t border-slate-800/70 pt-2' : 'text-slate-600 flex items-center gap-1.5 border-t border-slate-800/70 pt-2'}>
                    {loreStage3Unlocked ? (
                      activeEntry.loreStages[2]
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Slay 5 or complete 2 runs to uncover Deep Legacy Truth.</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'skills' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-slate-200">
                    <span className="text-amber-300 font-semibold">
                      {hud.primarySkillRank} {hud.profession.name} Lv.{hud.playerLevel}
                    </span>{' '}
                    · Complete quests &amp; contracts to raise Profession Level &amp; unlock higher Skill Caps
                  </span>
                  <span className="font-mono tabular-nums text-emerald-300">
                    Skill Uses: {hud.skillUsesRemaining}/{hud.skillUsesMax} today
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
                  <span>Quest XP: {hud.questXp} / {hud.questNextXp}</span>
                  <span>Quests Completed: {hud.questsCompletedCount} · Skill Cap: Lv.{hud.playerLevel}</span>
                </div>
                <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${Math.min(100, Math.round((hud.questXp / Math.max(1, hud.questNextXp)) * 100))}%` }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {(() => {
                  const legacyBonuses = computeAggregateLegacyBonuses(engine.legacy);
                  const bonusMap = legacyBonuses.bonusSkillLevels as Partial<Record<SkillKey, number>>;
                  return (Object.keys(hud.skills) as SkillKey[]).map((k) => {
                    const s = hud.skills[k];
                    const rank = getSkillRankInfo(s.level);
                    const pct = Math.min(100, Math.round((s.xp / s.nextXp) * 100));
                    const isPrimary = k === hud.profession.primarySkill;
                    const perkBonus = bonusMap[k] || 0;
                    const effectiveCap = hud.playerLevel + perkBonus;
                    const atCap = s.level >= effectiveCap;
                    return (
                      <div
                        key={k}
                        className={`p-3 rounded-lg border ${
                          isPrimary ? 'bg-slate-800/80 border-amber-500/60' : 'bg-slate-900 border-slate-800'
                        }`}
                      >
                        <div className="flex justify-between items-baseline text-xs">
                          <span className="capitalize font-semibold text-slate-100">{k}</span>
                          <span className="font-mono tabular-nums text-amber-300">
                            Lv.{s.level}/{effectiveCap}
                          </span>
                        </div>
                        <div className="text-[11px] mt-0.5 font-medium" style={{ color: rank.color }}>
                          {rank.title}
                          {atCap
                            ? ' · Cap reached (Quest to raise)'
                            : rank.nextRankTitle
                              ? ` · Next: ${rank.nextRankTitle} Lv.${rank.nextRankLevel}`
                              : ' · Pinnacle'}
                        </div>
                        <div className="w-full h-1.5 bg-slate-950 rounded-full mt-2 overflow-hidden">
                          <div className="h-full bg-amber-500" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-1">
                          {s.xp} / {s.nextXp} XP
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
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
                        <span className="font-mono tabular-nums text-slate-300">x{stack.qty}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">{def.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'legacy' && (() => {
            const mergedLegacy = {
              ...engine.legacy,
              highestProfessionLevels: hud.highestProfessionLevels || engine.legacy.highestProfessionLevels || {},
            };
            const allPerks = evaluateAllLegacyPerks(mergedLegacy);
            const aggPerks = computeAggregateLegacyBonuses(mergedLegacy);

            return (
              <div className="space-y-4 text-xs">
                <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-amber-200 flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 shrink-0" />
                      <span>Cross-Run Legacy Perks ({aggPerks.unlockedCount}/16 Active)</span>
                    </span>
                    <span className="text-slate-400">Unlocked via peak primary skill level per profession</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {allPerks.map(({ perk, highestLevel, unlockedTier, activeBonusText }) => {
                      const profDef = PROFESSIONS.find((p) => p.id === perk.professionId);
                      const unlocked = unlockedTier > 0;
                      return (
                        <div
                          key={perk.professionId}
                          className={`p-3 rounded-lg border ${
                            unlocked
                              ? 'bg-[#101922] border-emerald-700/50'
                              : 'bg-slate-950/60 border-slate-800/80 opacity-80'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`font-semibold ${unlocked ? 'text-amber-200' : 'text-slate-300'}`}>
                              {perk.perkName}
                            </span>
                            <span
                              className={`font-mono tabular-nums text-[11px] ${
                                unlocked ? 'text-emerald-400' : 'text-slate-500 flex items-center gap-1'
                              }`}
                            >
                              {unlocked ? (
                                `Tier ${unlockedTier}/3 · Best Lv.${highestLevel}`
                              ) : (
                                <>
                                  <Lock className="w-3 h-3" />
                                  <span>Lv.{perk.tierThresholds[0]}</span>
                                </>
                              )}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {profDef?.name || perk.professionId} · {perk.summary}
                          </div>
                          <div className={`mt-1.5 font-medium ${unlocked ? 'text-emerald-300' : 'text-slate-500'}`}>
                            {activeBonusText}
                          </div>
                          {(unlockedTier === 1 || unlockedTier === 2) && (
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              Next Tier (Lv.{perk.tierThresholds[unlockedTier]}): {perk.tierBonusLabels[unlockedTier]}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800 space-y-1.5">
                  <div className="font-semibold text-amber-200">Active World Legacy Modifiers</div>
                  {hud.legacyActiveNotes.length === 0 ? (
                    <p className="text-slate-400">
                      No prior world modifiers have completed yet. Your actions in this run will shape future runs.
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
                      Commit your crafts, food reserves, Bestiary records, and peak profession level ({hud.primarySkillLevel}) to unlock Legacy Perks and begin a new profession.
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
            );
          })()}
        </div>
      </div>
    </div>
  );
};
