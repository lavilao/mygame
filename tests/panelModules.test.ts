import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GameEngine } from '../src/game/engine/GameEngine';
import { resetLegacy } from '../src/game/systems/legacy';
import {
  getFatigueAdjustedCost,
  hasEffortForCost,
} from '../src/components/panels/PanelShared';
import { InteractionPanels } from '../src/components/InteractionPanels';
import {
  AlchemyBody,
  CookingBody,
  FishingBody,
  SmithyForgeBody,
  TailorBody,
} from '../src/components/panels/ArtisanPanels';
import {
  BardBody,
  CultivatorBody,
  MerchantBody,
  NobleBody,
} from '../src/components/panels/CivicSpiritPanels';
import { MageGrimoireBody } from '../src/components/panels/MageGrimoirePanel';
import { NPCDialogBody } from '../src/components/panels/NpcDialogPanel';
import {
  ArmySupplyBody,
  SoldierSquadBody,
} from '../src/components/panels/SoldierArmyPanels';
import type { CharacterAppearance } from '../src/game/types';

function installMemoryStorageIfMissing() {
  if (typeof globalThis.localStorage !== 'undefined') return;
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

const appearance: CharacterAppearance = {
  name: 'Panel Tester',
  hairStyle: 'short',
  hairColor: '#111827',
  cloakColor: '#1d4ed8',
  skinColor: '#f2c9a0',
};

test('PanelShared effort helpers compute fatigue penalty and exhaustion consistently', () => {
  assert.equal(getFatigueAdjustedCost(0, 8), 8);
  assert.equal(getFatigueAdjustedCost(69, 8), 8);
  assert.equal(getFatigueAdjustedCost(70, 8), 10);
  assert.equal(getFatigueAdjustedCost(70, 12), 15);

  installMemoryStorageIfMissing();
  localStorage.clear();
  resetLegacy();
  const engine = new GameEngine({
    onHudUpdate: () => {},
    onOpenPanel: () => {},
    onRunEnded: () => {},
  });
  engine.startNewRun('blacksmith', appearance);

  engine.player.fatigue = 20;
  engine.player.stamina = 15;
  assert.deepEqual(hasEffortForCost(engine, 12), { cost: 12, canAct: true, exhausted: false });

  engine.player.fatigue = 75;
  assert.deepEqual(hasEffortForCost(engine, 12), { cost: 15, canAct: true, exhausted: false });

  engine.player.stamina = 14;
  assert.deepEqual(hasEffortForCost(engine, 12), { cost: 15, canAct: false, exhausted: false });

  engine.player.stamina = 100;
  engine.player.fatigue = 95;
  assert.deepEqual(hasEffortForCost(engine, 12), { cost: 15, canAct: false, exhausted: true });
});

test('all extracted interaction panel bodies export valid React components without circular dependencies', () => {
  const components = [
    InteractionPanels,
    NPCDialogBody,
    SmithyForgeBody,
    FishingBody,
    AlchemyBody,
    CookingBody,
    TailorBody,
    BardBody,
    NobleBody,
    MerchantBody,
    CultivatorBody,
    MageGrimoireBody,
    SoldierSquadBody,
    ArmySupplyBody,
  ];
  for (const c of components) {
    assert.equal(typeof c, 'function');
  }

  const panelsDir = path.resolve(process.cwd(), 'src/components/panels');
  const files = fs.readdirSync(panelsDir).filter((f) => f.endsWith('.tsx'));
  for (const file of files) {
    const content = fs.readFileSync(path.join(panelsDir, file), 'utf8');
    assert.equal(
      content.includes('InteractionPanels'),
      false,
      `${file} must not import parent InteractionPanels shell`
    );
    if (file !== 'PanelShared.tsx') {
      const siblingRefs = files
        .filter((other) => other !== file && other !== 'PanelShared.tsx')
        .map((other) => other.replace(/\.tsx$/, ''));
      for (const sib of siblingRefs) {
        assert.equal(
          content.includes(`'./${sib}'`),
          false,
          `${file} must not cross-import sibling panel module ${sib}`
        );
      }
    }
  }
});
