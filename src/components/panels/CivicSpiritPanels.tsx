import React from 'react';
import { getItem } from '../../game/data/itemsAndRecipes';
import { hasEffortForCost, PanelBodyProps } from './PanelShared';

export const BardBody: React.FC<PanelBodyProps> = ({ engine, onRefresh }) => {
  const performedToday = (engine.world.lastPerformDay ?? 0) === engine.world.day;
  const { canAct: hasPerfEffort } = hasEffortForCost(engine, 18);
  const canPerform = !performedToday && hasPerfEffort;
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
          <div className="text-slate-400">
            Speak with townsfolk and record at least 2 testimonies first.
          </div>
        ) : (
          <ul className="space-y-1 text-slate-300 bg-slate-900 p-3 rounded border border-slate-800">
            {engine.world.testimoniesCollected.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="pt-2 border-t border-slate-800 space-y-2">
        <div className="font-semibold text-amber-200">
          Author Official Town Canon (Requires 2+ Testimonies)
        </div>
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
          <div className="text-emerald-300">
            Active Canon: {engine.world.chronicleWritten.replace('_', ' ')}
          </div>
        )}
      </div>
    </div>
  );
};

export const NobleBody: React.FC<PanelBodyProps> = ({ engine, onRefresh }) => {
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
      <div className="flex flex-wrap justify-between gap-2 text-slate-300 font-mono tabular-nums">
        <span>
          Treasury: {engine.player.gold}g · Army {engine.world.armySupplies}% · Food{' '}
          {engine.world.foodReserves}% · Morale {engine.world.villageMorale}%
        </span>
        <span className={decreeUsedToday ? 'text-amber-300' : 'text-sky-300'}>
          {decreeUsedToday
            ? '1 Decree/day used'
            : `Cost: 14 Focus · 2h (Focus ${Math.round(engine.player.focus)})`}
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

export const MerchantBody: React.FC<PanelBodyProps> = ({ engine, onRefresh }) => {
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
      (s.id === engine.player.equippedWeaponId || s.id === engine.player.equippedOutfitId) &&
      s.qty <= 1;
    return !isSoleEquipped;
  });

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap justify-between gap-2 text-slate-300 font-mono tabular-nums">
        <span>
          {isMarketDay
            ? 'Grand Market Day (-15% Buy · +35% Sell)'
            : `${engine.world.marketEventLabel} (Price x${buyMult})`}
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
                <span className="text-slate-400 ml-2 font-mono tabular-nums">Owned: {owned}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  disabled={engine.player.gold < buyP}
                  onClick={() => buy(id)}
                  className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-mono tabular-nums cursor-pointer"
                >
                  Buy {buyP}g
                </button>
                <button
                  disabled={owned < 1}
                  onClick={() => sell(id)}
                  className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-mono tabular-nums font-semibold cursor-pointer"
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
                <div
                  key={s.id}
                  className="flex items-center justify-between px-3 py-2 bg-slate-900/40"
                >
                  <div>
                    <span className="font-medium" style={{ color: item.color }}>
                      {item.name}
                    </span>
                    <span className="text-slate-400 ml-2 font-mono tabular-nums">x{s.qty}</span>
                  </div>
                  <button
                    onClick={() => sell(s.id, true)}
                    className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-slate-950 font-mono tabular-nums font-semibold cursor-pointer"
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

export const CultivatorBody: React.FC<PanelBodyProps> = ({ engine, onRefresh }) => {
  const stage = engine.player.qiStage;
  const nextStage = stage + 1;
  const cultLv = engine.player.skills.cultivation.level;
  const reqLevel = nextStage + 1;
  const realm =
    stage < 3
      ? 'Qi Condensation'
      : stage < 6
        ? 'Foundation Establishment'
        : stage < 10
          ? 'Golden Core'
          : 'Awakened Immortal';

  const catalysts: Array<{ id: string; qty: number }> =
    nextStage <= 3
      ? [{ id: 'wild_herb', qty: 1 }]
      : nextStage <= 6
        ? [{ id: 'mana_crystal', qty: 1 }]
        : nextStage <= 9
          ? [{ id: 'spirit_wood', qty: 1 }]
          : [
              { id: 'spirit_wood', qty: 1 },
              { id: 'mana_crystal', qty: 1 },
            ];

  const hasCatalysts = catalysts.every((c) => engine.getItemCount(c.id) >= c.qty);
  const hasLevel = cultLv >= reqLevel;
  const { canAct: hasStamina } = hasEffortForCost(engine, 25);
  const hasResources = hasStamina && engine.player.focus >= 25;
  const canBreakthrough = stage < 10 && hasLevel && hasCatalysts && hasResources;

  const meditate = () => {
    engine.attemptQiBreakthrough(true);
    onRefresh();
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="p-4 rounded-lg bg-slate-900 border border-purple-700/40 space-y-2">
        <div className="text-purple-300 font-semibold text-sm">
          Realm: {realm} (Stage {stage}/10)
        </div>
        {stage < 10 ? (
          <div className="space-y-1 text-slate-300 font-mono tabular-nums">
            <div className={hasLevel ? 'text-emerald-300' : 'text-amber-300'}>
              Cultivation Lv.{reqLevel} required (Current: Lv.{cultLv})
            </div>
            <div className={hasCatalysts ? 'text-emerald-300' : 'text-amber-300'}>
              Catalyst:{' '}
              {catalysts
                .map((c) => `${getItem(c.id).name} x${c.qty} (${engine.getItemCount(c.id)})`)
                .join(' + ')}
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
