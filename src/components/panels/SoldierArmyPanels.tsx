import React, { useState } from 'react';
import { Shield, Swords, Users } from 'lucide-react';
import { getNPCDef } from '../../game/data/npcs';
import {
  computeSquadCombatModifiers,
  getMaxSquadSize,
  SQUAD_FORMATIONS,
  SQUAD_ORDERS,
  SQUAD_ROLE_DEFS,
} from '../../game/data/soldierSquad';
import { SquadFormation, SquadOrderId, SquadRole } from '../../game/types';
import { PanelBodyProps, PanelFeedbackBanner, StatMetricTile } from './PanelShared';

export const SoldierSquadBody: React.FC<PanelBodyProps> = ({ engine, onRefresh }) => {
  const [msg, setMsg] = useState<string | null>(null);
  const squad = engine.world.soldierSquad;

  if (engine.player.professionId !== 'soldier' || !squad) {
    return (
      <div className="text-xs text-slate-400">
        Tactical squad command is exclusive to the Soldier profession.
      </div>
    );
  }

  const combatLv = engine.player.skills.combat.level;
  const maxSlots = getMaxSquadSize(combatLv);
  const mods = computeSquadCombatModifiers(squad, combatLv);
  const orderUsedToday = squad.lastOrderDay === engine.world.day;

  const eligibleDraftNpcs = engine.npcs.filter(
    (n) =>
      n.status !== 'dead' &&
      (n.status === 'enlisted' || n.trust >= 50) &&
      !squad.members.some((m) => m.sourceNpcId === n.id)
  );

  const pickFormation = (f: SquadFormation) => {
    const res = engine.setSoldierFormation(f);
    setMsg(res.message);
    onRefresh();
  };

  const recruit = (role: SquadRole, sourceNpcId?: string) => {
    const res = engine.recruitSquadMember(role, sourceNpcId);
    setMsg(res.message);
    onRefresh();
  };

  const issueOrder = (id: SquadOrderId) => {
    const res = engine.issueSoldierOrder(id);
    setMsg(res.message);
    onRefresh();
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#0d1118] border border-slate-800 rounded-lg p-3 font-mono tabular-nums">
        <StatMetricTile
          label="Squad Slots"
          value={`${squad.members.length}/${maxSlots}`}
          valueClassName="text-amber-200 font-bold text-sm"
        />
        <StatMetricTile
          label="Readiness"
          value={`${squad.readiness}%`}
          valueClassName={
            squad.readiness >= 30 ? 'text-emerald-300 font-bold text-sm' : 'text-rose-300 font-bold text-sm'
          }
        />
        <StatMetricTile
          label="Combat Modifiers"
          value={`+${mods.atkBonus} ATK · +${mods.defBonus} DEF`}
        />
        <StatMetricTile
          label="Support / Trauma"
          value={`${mods.supportBoltDmg} dmg · -${Math.round(mods.traumaMitigation * 100)}% Trauma`}
          valueClassName="text-sky-300 font-semibold"
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-slate-200 font-semibold">
          <Shield className="w-3.5 h-3.5 text-sky-400" />
          <span>Tactical Formation</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(['phalanx', 'wedge', 'skirmish'] as SquadFormation[]).map((fId) => {
            const def = SQUAD_FORMATIONS[fId];
            const active = squad.formation === fId;
            return (
              <button
                key={fId}
                onClick={() => pickFormation(fId)}
                className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-950/60 border-sky-400 text-slate-100'
                    : 'bg-[#0d1118] border-slate-800 hover:border-slate-600 text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1 font-semibold">
                  <span>{def.label}</span>
                  <span className="text-[10px] font-mono tabular-nums text-sky-300">
                    {active ? 'ACTIVE' : def.stance}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1 leading-snug">{def.summary}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-slate-200 font-semibold">
          <span className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-amber-400" />
            <span>Active Squad Roster</span>
          </span>
          <span className="text-[11px] text-slate-400 font-mono tabular-nums">
            {combatLv < 3
              ? `Next slot unlocks at Combat Lv.${combatLv + 1}`
              : 'Max command slots unlocked'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {squad.members.map((m) => {
            const rDef = SQUAD_ROLE_DEFS[m.role];
            return (
              <div
                key={m.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0d1118] border border-slate-800"
              >
                <div>
                  <div className="font-semibold text-slate-100">{m.name}</div>
                  <div className="text-[11px] text-slate-400">{rDef.summary}</div>
                </div>
                <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-200 text-[10px] font-mono uppercase shrink-0">
                  {rDef.label}
                </span>
              </div>
            );
          })}
        </div>

        {squad.members.length < maxSlots && (
          <div className="space-y-2 pt-1">
            <div className="text-[11px] text-slate-300 font-medium">
              Recruit Garrison Specialist (Gold:{' '}
              <span className="font-mono tabular-nums text-amber-300">{engine.player.gold}g</span>)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(['pikeman', 'shieldbearer', 'scout', 'medic'] as SquadRole[]).map((role) => {
                const def = SQUAD_ROLE_DEFS[role];
                const canAfford = engine.player.gold >= def.costGold;
                return (
                  <button
                    key={role}
                    disabled={!canAfford}
                    onClick={() => recruit(role)}
                    className="text-left px-3 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-100">
                      <span>Recruit {def.label}</span>
                      <span className="font-mono tabular-nums text-amber-300">{def.costGold}g</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{def.summary}</div>
                  </button>
                );
              })}
            </div>

            {eligibleDraftNpcs.length > 0 && (
              <div className="pt-1 space-y-1.5">
                <div className="text-[11px] text-emerald-300 font-medium">
                  Draft Trusted Town Veteran (-18g discount)
                </div>
                <div className="flex flex-wrap gap-2">
                  {eligibleDraftNpcs.slice(0, 3).map((npc) => {
                    const def = getNPCDef(npc.id);
                    const draftRole: SquadRole =
                      npc.id === 'finn'
                        ? 'medic'
                        : npc.id === 'rowan' || npc.id === 'pip'
                          ? 'scout'
                          : npc.id === 'dorn'
                            ? 'pikeman'
                            : 'shieldbearer';
                    const discountCost = Math.max(18, SQUAD_ROLE_DEFS[draftRole].costGold - 18);
                    return (
                      <button
                        key={npc.id}
                        disabled={engine.player.gold < discountCost}
                        onClick={() => recruit(draftRole, npc.id)}
                        className="px-2.5 py-1.5 rounded-md bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-700/70 disabled:opacity-50 text-emerald-200 cursor-pointer"
                      >
                        Draft {def.name} as {SQUAD_ROLE_DEFS[draftRole].label} ({discountCost}g)
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-slate-200 font-semibold">
          <span className="flex items-center gap-1.5">
            <Swords className="w-3.5 h-3.5 text-rose-400" />
            <span>Daily Tactical Orders (1 per day)</span>
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-400">
            {orderUsedToday ? 'Order issued today' : `Ready for Day ${engine.world.day}`}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {SQUAD_ORDERS.map((ord) => {
            const missingMembers = Boolean(ord.minMembers && squad.members.length < ord.minMembers);
            const missingArmy = Boolean(ord.minArmy && engine.world.armySupplies < ord.minArmy);
            const missingStamina = engine.player.stamina < ord.staminaCost;
            const missingGold = Boolean(ord.goldCost && engine.player.gold < ord.goldCost);
            const missingFood = Boolean(ord.foodCost && engine.world.foodReserves < ord.foodCost);
            const disabled =
              orderUsedToday ||
              missingMembers ||
              missingArmy ||
              missingStamina ||
              missingGold ||
              missingFood;

            return (
              <button
                key={ord.id}
                disabled={disabled}
                onClick={() => issueOrder(ord.id)}
                className="text-left p-2.5 rounded-lg border border-slate-700 bg-[#0d1118] hover:bg-slate-800/80 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 font-semibold text-amber-200">
                  <span>{ord.label}</span>
                  <span className="text-[10px] font-mono tabular-nums text-slate-300">
                    {ord.costSummary}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300 mt-1">{ord.effectSummary}</div>
              </button>
            );
          })}
        </div>
      </div>

      <PanelFeedbackBanner message={msg} />
    </div>
  );
};

export const ArmySupplyBody: React.FC<PanelBodyProps> = ({ engine, onRefresh }) => {
  const [msg, setMsg] = useState<string | null>(null);

  type SupplyDonationKind =
    | 'gold_army'
    | 'gold_food'
    | 'gold_morale'
    | 'wheat'
    | 'fish'
    | 'stew'
    | 'steel'
    | 'uniform'
    | 'timber'
    | 'tonic';

  const donate = (kind: SupplyDonationKind) => {
    const res = engine.contributeArmySupply(kind);
    setMsg(res.message);
    onRefresh();
  };

  const supplyButtons: Array<{
    kind: SupplyDonationKind;
    label: string;
    disabled: boolean;
    toneClass: string;
  }> = [
    {
      kind: 'gold_army',
      label: 'Fund Munitions 40g (+8% Army)',
      disabled: engine.player.gold < 40,
      toneClass: 'bg-amber-600 text-slate-950',
    },
    {
      kind: 'gold_food',
      label: 'Buy Granary Rations 35g (+10% Food)',
      disabled: engine.player.gold < 35,
      toneClass: 'bg-emerald-600 text-white',
    },
    {
      kind: 'gold_morale',
      label: 'Sponsor Relief 35g (+8% Morale)',
      disabled: engine.player.gold < 35,
      toneClass: 'bg-sky-600 text-white',
    },
    {
      kind: 'wheat',
      label: 'Supply Wheat x2 (+8% Food)',
      disabled: engine.getItemCount('wheat') < 2,
      toneClass: 'bg-emerald-700 text-white',
    },
    {
      kind: 'fish',
      label: 'Supply Silver Perch x2 (+9% Food)',
      disabled: engine.getItemCount('river_fish') < 2,
      toneClass: 'bg-cyan-700 text-white',
    },
    {
      kind: 'stew',
      label: 'Serve Hearthside Stew (+8% Food, +3% Morale)',
      disabled: engine.getItemCount('hearth_stew') < 1,
      toneClass: 'bg-orange-600 text-white',
    },
    {
      kind: 'steel',
      label: 'Arm Garrison: Steel Blade (+15% Army)',
      disabled: engine.getItemCount('steel_blade') < 1,
      toneClass: 'bg-rose-600 text-white',
    },
    {
      kind: 'uniform',
      label: 'Equip Brigandine (+12% Army, +4% Morale)',
      disabled: engine.getItemCount('guard_uniform') < 1,
      toneClass: 'bg-purple-600 text-white',
    },
    {
      kind: 'timber',
      label: 'Palisade Timber x4 (+8% Army)',
      disabled: engine.getItemCount('wood_common') < 4,
      toneClass: 'bg-amber-800 text-white',
    },
    {
      kind: 'tonic',
      label: 'Infirmary Tonic (+6% Morale & Cure)',
      disabled: engine.getItemCount('herbal_tonic') < 1,
      toneClass: 'bg-teal-600 text-white',
    },
  ];

  return (
    <div className="space-y-4 text-xs">
      {engine.player.professionId === 'soldier' && (
        <div className="pb-4 border-b border-slate-800">
          <SoldierSquadBody engine={engine} onRefresh={onRefresh} />
        </div>
      )}
      <div className="text-slate-300 font-mono tabular-nums">
        Army Readiness: {engine.world.armySupplies}% · Food Reserves: {engine.world.foodReserves}% ·
        Village Morale: {engine.world.villageMorale}% · Demon Threat: {engine.world.demonThreat}%
      </div>
      <div className="flex flex-wrap gap-2">
        {supplyButtons.map((btn) => (
          <button
            key={btn.kind}
            disabled={btn.disabled}
            onClick={() => donate(btn.kind)}
            className={`px-3.5 py-2 rounded-lg ${btn.toneClass} disabled:bg-slate-800 disabled:text-slate-500 font-semibold cursor-pointer disabled:cursor-not-allowed`}
          >
            {btn.label}
          </button>
        ))}
      </div>
      <PanelFeedbackBanner message={msg} />
    </div>
  );
};
