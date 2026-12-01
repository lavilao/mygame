import React, { useEffect, useState } from 'react';
import { soundEngine } from '../../game/audio/soundEngine';
import { getItem } from '../../game/data/itemsAndRecipes';
import {
  EffortReadout,
  hasEffortForCost,
  PanelBodyProps,
  PanelFeedbackBanner,
  PanelRecipeCard,
} from './PanelShared';

export const SmithyForgeBody: React.FC<PanelBodyProps> = ({ engine, onRefresh }) => {
  const [recipe, setRecipe] = useState<'steel_blade' | 'demon_slayer' | 'ultima_esperanza'>(
    'steel_blade'
  );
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

  const { cost: forgeCost, canAct: hasForgeStamina } = hasEffortForCost(engine, 12);
  const { cost: smeltCost, canAct: hasSmeltStamina } = hasEffortForCost(engine, 4);

  const canAfford = (rKey: keyof typeof recipes) =>
    Object.entries(recipes[rKey].req).every(([id, q]) => engine.getItemCount(id) >= q);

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
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <EffortReadout engine={engine} note={`(${forgeCost} STA · 3h per forge)`} />
        {overdrive && <span className="text-amber-300 font-semibold">Appraisal Eye Active (2x Sweet Spot)</span>}
      </div>

      <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="text-slate-300 font-mono tabular-nums">
          Stock: Timber {engine.getItemCount('wood_common')} · Iron {engine.getItemCount('iron_ore')} · Coal{' '}
          {engine.getItemCount('coal')}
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
            disabled={
              forging ||
              !hasSmeltStamina ||
              engine.getItemCount('iron_ore') < 1 ||
              engine.getItemCount('coal') < 1
            }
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
          <div className="flex justify-between text-xs font-mono tabular-nums text-amber-200">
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

      <PanelFeedbackBanner message={resultMsg} />
    </div>
  );
};

export const FishingBody: React.FC<PanelBodyProps> = ({ engine, onRefresh }) => {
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

  const { cost: castCost, canAct: canCastLine } = hasEffortForCost(engine, 4);

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-300">{msg}</p>
      {phase === 'bite' && (
        <div className="relative h-7 bg-slate-950 rounded border border-slate-700 overflow-hidden">
          <div className="absolute inset-y-0 left-[32%] right-[32%] bg-sky-500/35 border-x border-sky-400" />
          <div className="absolute inset-y-0 w-2 bg-white" style={{ left: `calc(${barPos * 100}% - 4px)` }} />
        </div>
      )}
      {phase === 'idle' && (
        <div className="space-y-2">
          <div className="text-xs text-slate-400">
            <EffortReadout engine={engine} />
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
      )}
      {phase === 'waiting' && (
        <div className="text-xs text-sky-300 font-mono tabular-nums">Waiting for bite...</div>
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

export const AlchemyBody: React.FC<PanelBodyProps> = ({ engine, onRefresh }) => {
  const { canAct: hasSta } = hasEffortForCost(engine, 8);
  const brew = (outId: 'herbal_tonic' | 'plague_panacea' | 'ashen_tonic' | 'leviathan_elixir') => {
    engine.brewAlchemyRecipe(outId);
    onRefresh();
  };

  return (
    <div className="space-y-3 text-xs">
      <p className="text-slate-300 font-mono tabular-nums">
        Moonleaf: {engine.getItemCount('wild_herb')} · Essence: {engine.getItemCount('demon_ichor')} ·
        Demon-Root: {engine.getItemCount('demon_root')} · Sleepless Fry:{' '}
        {engine.getItemCount('sleepless_fish')} · <EffortReadout engine={engine} className="text-slate-300" />
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <PanelRecipeCard
          title="Moonleaf Tonic"
          titleClassName="text-cyan-300"
          summary="Moonleaf Herb x2 · 8 STA"
          actionLabel="Brew Tonic"
          disabled={!hasSta || engine.getItemCount('wild_herb') < 2}
          onAction={() => brew('herbal_tonic')}
          buttonClassName="bg-cyan-600 text-slate-950"
        />
        <PanelRecipeCard
          title="Ashen Antitoxin (x2 Tonics)"
          titleClassName="text-teal-300"
          summary="Ashen Demon-Root x1 + Moonleaf x1 · 8 STA"
          actionLabel="Distill x2 Tonics"
          disabled={!hasSta || engine.getItemCount('demon_root') < 1 || engine.getItemCount('wild_herb') < 1}
          onAction={() => brew('ashen_tonic')}
          buttonClassName="bg-teal-600 text-slate-950"
        />
        <PanelRecipeCard
          title="Sanctified Panacea"
          titleClassName="text-amber-300"
          summary="Moonleaf x2 + Demon Essence x1 · 8 STA"
          actionLabel="Distill Panacea"
          disabled={!hasSta || engine.getItemCount('wild_herb') < 2 || engine.getItemCount('demon_ichor') < 1}
          onAction={() => brew('plague_panacea')}
          buttonClassName="bg-amber-600 text-slate-950"
        />
        <PanelRecipeCard
          title="Leviathan Vital Elixir"
          titleClassName="text-indigo-300"
          summary="Sleepless Fry x1 (+12 Max HP & Panacea x2) · 8 STA"
          actionLabel="Refine Catalyst"
          disabled={!hasSta || engine.getItemCount('sleepless_fish') < 1}
          onAction={() => brew('leviathan_elixir')}
          buttonClassName="bg-indigo-500 text-white"
        />
      </div>
    </div>
  );
};

export const CookingBody: React.FC<PanelBodyProps> = ({ engine, onRefresh }) => {
  const { canAct: hasSta } = hasEffortForCost(engine, 8);
  const hasRootOrWheat = engine.getItemCount('wheat') >= 1 || engine.getItemCount('carrot') >= 1;
  const canRootStew = engine.getItemCount('potato') >= 1 && engine.getItemCount('carrot') >= 1;

  const cook = (id: 'hearth_stew' | 'root_stew' | 'war_feast' | 'demon_delicacy') => {
    engine.cookHearthRecipe(id);
    onRefresh();
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="text-slate-300 font-mono tabular-nums">
        Wheat: {engine.getItemCount('wheat')} · Carrots: {engine.getItemCount('carrot')} · Potatoes:{' '}
        {engine.getItemCount('potato')} · Perch: {engine.getItemCount('river_fish')} · Moonleaf:{' '}
        {engine.getItemCount('wild_herb')} · Essence: {engine.getItemCount('demon_ichor')}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <PanelRecipeCard
          title="Hearthside Stew"
          titleClassName="text-orange-300"
          summary="Wheat or Carrot x1 + Moonleaf x1 · 8 STA"
          actionLabel="Cook Stew"
          disabled={!hasSta || !hasRootOrWheat || engine.getItemCount('wild_herb') < 1}
          onAction={() => cook('hearth_stew')}
          buttonClassName="bg-pink-600 text-white"
        />
        <PanelRecipeCard
          title="Root Cellar Pot (x2 Stews)"
          titleClassName="text-amber-300"
          summary="Hearty Potato x1 + Sweet Carrot x1 · 8 STA"
          actionLabel="Cook x2 Stews"
          disabled={!hasSta || !canRootStew}
          onAction={() => cook('root_stew')}
          buttonClassName="bg-amber-600 text-slate-950"
        />
        <PanelRecipeCard
          title="War Banquet"
          titleClassName="text-rose-300"
          summary="Wheat x2 + Perch x1 · 8 STA"
          actionLabel="Cook Feast"
          disabled={!hasSta || engine.getItemCount('wheat') < 2 || engine.getItemCount('river_fish') < 1}
          onAction={() => cook('war_feast')}
          buttonClassName="bg-pink-600 text-white"
        />
        <PanelRecipeCard
          title="Ember Roast"
          titleClassName="text-red-400"
          summary="Essence x1 + Moonleaf x1 · 8 STA"
          actionLabel="Cook Roast"
          disabled={!hasSta || engine.getItemCount('demon_ichor') < 1 || engine.getItemCount('wild_herb') < 1}
          onAction={() => cook('demon_delicacy')}
          buttonClassName="bg-rose-700 text-white"
        />
      </div>
    </div>
  );
};

export const TailorBody: React.FC<PanelBodyProps> = ({ engine, onRefresh }) => {
  const { canAct: hasSta } = hasEffortForCost(engine, 10);
  const sew = (id: 'guard_uniform' | 'demon_disguise' | 'unbroken_mantle') => {
    engine.sewTailorRecipe(id);
    onRefresh();
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="text-slate-300 font-mono tabular-nums">
        Woven Linen: {engine.getItemCount('linen_cloth')} · Iron: {engine.getItemCount('iron_ore')} ·
        Essence: {engine.getItemCount('demon_ichor')} · Spirit Wood:{' '}
        {engine.getItemCount('spirit_wood')} ·{' '}
        <EffortReadout engine={engine} className="text-slate-300" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <PanelRecipeCard
          title="Militia Brigandine"
          titleClassName="text-rose-300"
          summary="Linen x2 + Iron x1 (+7 DEF · 10 STA)"
          actionLabel="Sew & Wear"
          disabled={!hasSta || engine.getItemCount('linen_cloth') < 2 || engine.getItemCount('iron_ore') < 1}
          onAction={() => sew('guard_uniform')}
          buttonClassName="bg-purple-600 text-white"
        />
        <PanelRecipeCard
          title="Ashen Veil Cloak"
          titleClassName="text-purple-300"
          summary="Linen x2 + Essence x1 (Lowers Aggro · 10 STA)"
          actionLabel="Sew & Wear"
          disabled={
            !hasSta || engine.getItemCount('linen_cloth') < 2 || engine.getItemCount('demon_ichor') < 1
          }
          onAction={() => sew('demon_disguise')}
          buttonClassName="bg-purple-600 text-white"
        />
        <PanelRecipeCard
          title="Unbroken Mantle"
          titleClassName="text-amber-300"
          summary="Linen x3 + Spirit Wood x1 (+14 DEF · 10 STA)"
          actionLabel="Sew & Wear"
          disabled={
            !hasSta || engine.getItemCount('linen_cloth') < 3 || engine.getItemCount('spirit_wood') < 1
          }
          onAction={() => sew('unbroken_mantle')}
          buttonClassName="bg-amber-600 text-slate-950"
        />
      </div>
    </div>
  );
};
