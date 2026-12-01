import React, { useState } from 'react';
import {
  getPairFamilyLabel,
  getRuneFamily,
  getRunePairKey,
  getRuneResonance,
  getRuneResonanceById,
  RUNE_ORDER,
  RUNES,
} from '../../game/data/runes';
import {
  estimateExperimentStability,
  getKnownSpellIds,
  getSpellQuality,
  RUNE_INSIGHT_COSTS,
  type RuneInsightSpend,
} from '../../game/systems/runeExperimentation';
import { ExperimentMode, RuneExperimentResult, RuneId } from '../../game/types';
import { PanelBodyProps } from './PanelShared';

export const MageGrimoireBody: React.FC<PanelBodyProps> = ({ engine, onRefresh }) => {
  const knowledge = engine.player.runeKnowledge;
  const [tab, setTab] = useState<'altar' | 'journal' | 'loadout' | 'insight'>('altar');
  const [selected, setSelected] = useState<RuneId[]>([]);
  const [anchor, setAnchor] = useState<RuneId | ''>('');
  const [mode, setMode] = useState<ExperimentMode>('standard');
  const [log, setLog] = useState(
    'Select two runes and 1 Mana Shard. Unknown pairs are discovered by experimenting.'
  );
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
        RUNE_ORDER.indexOf(a1) * 10 +
        RUNE_ORDER.indexOf(a2) -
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
        <span className="ml-auto text-[11px] font-mono tabular-nums text-slate-400 self-center">
          Insight {knowledge.insight} · Scars {knowledge.anomalies.length}
        </span>
      </div>

      {tab === 'altar' && (
        <div className="space-y-4">
          <div className="text-xs text-slate-300">
            Mana Shards:{' '}
            <span className="font-mono tabular-nums text-sky-300">{engine.getItemCount('mana_crystal')}</span>{' '}
            · Focus:{' '}
            <span className="font-mono tabular-nums text-amber-300">
              {Math.round(engine.player.focus)}/{engine.player.maxFocus}
            </span>{' '}
            · Arcana Lv.{engine.player.skills.arcana.level}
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
              <div className="text-[11px] uppercase tracking-wide text-slate-400 mb-1.5">
                Anchor rune (optional, +stability)
              </div>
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
                <span
                  className={
                    stability >= 0.65
                      ? 'text-emerald-300'
                      : stability >= 0.45
                        ? 'text-amber-300'
                        : 'text-rose-300'
                  }
                >
                  Stability {Math.round(stability * 100)}%
                </span>
              </div>
              <div className="text-slate-400">
                {preview.family} · {RUNES[selected[0]].name} ({RUNES[selected[0]].aspects.join('/')}) +{' '}
                {RUNES[selected[1]].name} ({RUNES[selected[1]].aspects.join('/')})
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
              <div className="font-bold uppercase tracking-wide">
                {result.outcome}: {result.spellName}
              </div>
              <div>{result.resonance.description}</div>
              <div className="text-slate-300">
                +{result.insightGained} insight · +{result.arcanaXp} Arcana XP
                {result.consequences.hp ? ` · -${result.consequences.hp} HP` : ''}
                {result.consequences.focus ? ` · -${result.consequences.focus} Focus` : ''}
                {result.consequences.demonThreat ? ` · +${result.consequences.demonThreat} Demon Threat` : ''}
              </div>
              {result.unlockedRune && (
                <div className="text-amber-200 font-semibold">
                  New rune: {RUNES[result.unlockedRune].name}
                </div>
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
              <div
                key={p.pairKey}
                className="rounded-lg border border-slate-800 bg-slate-950/50 p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={known ? 'text-slate-100 font-semibold' : 'text-slate-500'}>
                    {known ? resonance.name : 'Uncharted resonance'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md font-mono tabular-nums text-[10px] uppercase ${
                      p.state === 'mastered'
                        ? 'bg-emerald-900/60 text-emerald-200'
                        : p.state === 'tested'
                          ? 'bg-amber-900/60 text-amber-200'
                          : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {p.state}
                  </span>
                </div>
                <div className="text-slate-400 mt-0.5">
                  {RUNES[a].name} + {RUNES[b].name} · {getPairFamilyLabel(getRuneFamily(a, b))} · Mastery{' '}
                  {p.mastery}/3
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
            <div
              key={kind}
              className="flex items-start justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/40 p-3"
            >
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
              Selected pair: {pairKnowledge.pairKey} · Mastery {pairKnowledge.mastery}/3 ·{' '}
              {pairKnowledge.stabilized ? 'stabilized' : 'not stabilized'}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
