import React, { useState } from 'react';
import { X } from 'lucide-react';
import { soundEngine } from '../game/audio/soundEngine';
import { getNPCDef } from '../game/data/npcs';
import { GameEngine } from '../game/engine/GameEngine';
import { ActivePanelType } from '../game/types';
import {
  AlchemyBody,
  CookingBody,
  FishingBody,
  SmithyForgeBody,
  TailorBody,
} from './panels/ArtisanPanels';
import {
  BardBody,
  CultivatorBody,
  MerchantBody,
  NobleBody,
} from './panels/CivicSpiritPanels';
import { MageGrimoireBody } from './panels/MageGrimoirePanel';
import { NPCDialogBody } from './panels/NpcDialogPanel';
import { ArmySupplyBody, SoldierSquadBody } from './panels/SoldierArmyPanels';

interface InteractionPanelsProps {
  panel: ActivePanelType;
  contextId?: string;
  engine: GameEngine;
  onClose: () => void;
}

const PANEL_TITLES: Partial<Record<Exclude<ActivePanelType, null>, string>> = {
  SMITHY_FORGE: 'Master Smithy Anvil',
  FISHING: 'Harbor & River Fishing',
  MAGE_GRIMOIRE: 'Arcane Grimoire & Rune Altar',
  ALCHEMY_LAB: 'Apothecary Lab',
  COOKING_HEARTH: 'Kitchen Hearth',
  TAILOR_LOOM: 'Tailor Loom',
  BARD_CHRONICLE: 'Chronicle Stage',
  NOBLE_DECREE: 'Magistrate Decree Ledger',
  MERCHANT_LEDGER: 'Morning Market Ledger',
  CULTIVATOR_SHRINE: 'Summit Meditation Shrine',
  SOLDIER_SQUAD: 'Tactical Garrison Squad',
  ARMY_SUPPLY: 'Garrison Supply Banner',
};

export const InteractionPanels: React.FC<InteractionPanelsProps> = ({
  panel,
  contextId,
  engine,
  onClose,
}) => {
  const [, setTick] = useState(0);
  const refresh = () => {
    setTick((t) => t + 1);
    engine.emitHud();
  };

  if (!panel || panel === 'JOURNAL_MAP' || panel === 'TASK_BOARD') return null;

  const title =
    panel === 'NPC_DIALOG' && contextId
      ? getNPCDef(contextId).name
      : PANEL_TITLES[panel] || 'Garrison Supply Banner';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-2xl bg-[#121720] border border-slate-700 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0d1118]">
          <h2 className="font-display text-lg font-bold text-amber-200">{title}</h2>
          <button
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            aria-label="Close panel"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4 text-sm">
          {panel === 'NPC_DIALOG' && contextId && (
            <NPCDialogBody npcId={contextId} engine={engine} onRefresh={refresh} />
          )}
          {panel === 'SMITHY_FORGE' && <SmithyForgeBody engine={engine} onRefresh={refresh} />}
          {panel === 'FISHING' && <FishingBody engine={engine} onRefresh={refresh} />}
          {panel === 'MAGE_GRIMOIRE' && <MageGrimoireBody engine={engine} onRefresh={refresh} />}
          {panel === 'ALCHEMY_LAB' && <AlchemyBody engine={engine} onRefresh={refresh} />}
          {panel === 'COOKING_HEARTH' && <CookingBody engine={engine} onRefresh={refresh} />}
          {panel === 'TAILOR_LOOM' && <TailorBody engine={engine} onRefresh={refresh} />}
          {panel === 'BARD_CHRONICLE' && <BardBody engine={engine} onRefresh={refresh} />}
          {panel === 'NOBLE_DECREE' && <NobleBody engine={engine} onRefresh={refresh} />}
          {panel === 'MERCHANT_LEDGER' && <MerchantBody engine={engine} onRefresh={refresh} />}
          {panel === 'CULTIVATOR_SHRINE' && <CultivatorBody engine={engine} onRefresh={refresh} />}
          {panel === 'SOLDIER_SQUAD' && <SoldierSquadBody engine={engine} onRefresh={refresh} />}
          {panel === 'ARMY_SUPPLY' && <ArmySupplyBody engine={engine} onRefresh={refresh} />}
        </div>
      </div>
    </div>
  );
};
