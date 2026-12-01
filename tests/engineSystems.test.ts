import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../src/game/engine/GameEngine';
import {
  advanceHours,
  advanceMinutes,
  computeWeatherForTime,
  consumeActionEffort,
  getCurrentTownEvent,
  getWeatherLabel,
  isPositionWalkable,
  onNewDay,
} from '../src/game/engine/systems/WorldClockSystem';
import { computeGridPath, getPortalHop, syncNPCSchedules } from '../src/game/engine/systems/NpcScheduleSystem';
import {
  acceptTask,
  completeTask,
  getBoardTasksForProfession,
  getDailyGuildContracts,
  syncActGoals,
} from '../src/game/engine/systems/QuestStorySystem';
import {
  getComboBonuses,
  issueSoldierOrder,
  recruitSquadMember,
  setSoldierFormation,
} from '../src/game/engine/systems/CombatEnemySystem';
import {
  burnCharcoal,
  getMarketTradeIds,
  getMarketTradeQuote,
  performBardStage,
} from '../src/game/engine/systems/ProfessionActionSystem';
import { getRunePairPreview, synthesizeRuneSpell } from '../src/game/engine/systems/MageRuneSystem';
import {
  ACTIVE_RUN_KEY,
  addItem,
  getItemCount,
  hasSavedRunInStorage,
  removeItem,
  saveActiveRunState,
} from '../src/game/engine/systems/LegacySaveSystem';
import { getRuneResonance } from '../src/game/data/runes';
import { resetLegacy } from '../src/game/systems/legacy';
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
  name: 'Systems Tester',
  hairStyle: 'short',
  hairColor: '#111827',
  cloakColor: '#1d4ed8',
  skinColor: '#f2c9a0',
};

function getEngineContext(engine: GameEngine) {
  return (engine as unknown as { sysCtx: Parameters<typeof advanceHours>[0] }).sysCtx;
}

function makeStartedEngine(profId: Parameters<GameEngine['startNewRun']>[0] = 'hero') {
  installMemoryStorageIfMissing();
  localStorage.clear();
  resetLegacy();
  const engine = new GameEngine({
    onHudUpdate: () => {},
    onOpenPanel: () => {},
    onRunEnded: () => {},
  });
  engine.startNewRun(profId, appearance);
  return { engine, ctx: getEngineContext(engine) };
}

test('WorldClockSystem: walkability, weather, effort & day rollover work directly', () => {
  const { engine, ctx } = makeStartedEngine('hero');

  assert.equal(isPositionWalkable('plaza', 15, 13), true);
  assert.equal(isPositionWalkable('plaza', -2, -2), false);

  const weather = computeWeatherForTime(15, 14, 1);
  assert.ok(['clear', 'mist', 'rain', 'ash_fall'].includes(weather));
  assert.ok(getWeatherLabel(weather).length > 0);

  const staminaBefore = engine.player.stamina;
  assert.equal(consumeActionEffort(ctx, 5, 4, 'test'), true);
  assert.equal(engine.player.stamina, staminaBefore - 5);

  const startDay = engine.world.day;
  advanceMinutes(ctx, 90);
  assert.equal(engine.world.hour, 8);
  assert.equal(engine.world.minute, 30);

  onNewDay(ctx);
  assert.equal(engine.world.day, startDay + 1);
  assert.ok(getCurrentTownEvent(ctx).title.length > 0);
});

test('NpcScheduleSystem: portal routing, A* pathfinding and schedule sync resolve validly', () => {
  const { engine, ctx } = makeStartedEngine('hero');

  const hop = getPortalHop('plaza', 'deep_mine');
  assert.ok(hop !== null);
  assert.equal(hop!.targetZone, 'farm');

  const path = computeGridPath('plaza', 15, 13, 18, 13);
  assert.ok(path.length > 0);
  assert.deepEqual(path[path.length - 1], { x: 18, y: 13 });

  engine.world.hour = 14;
  syncNPCSchedules(ctx, true);
  assert.ok(engine.npcs.every((npc) => Boolean(npc.targetZone) && npc.currentActivity.length > 0));
});

test('QuestStorySystem: task board, daily contracts and act goals evaluate cleanly', () => {
  const { engine, ctx } = makeStartedEngine('hero');

  const tasks = getBoardTasksForProfession(ctx);
  assert.ok(tasks.length > 0);
  const firstTask = tasks[0];
  acceptTask(ctx, firstTask.id);
  assert.ok(engine.world.acceptedTaskIds.includes(firstTask.id));

  if (firstTask.reqType === 'item' && firstTask.reqItemId) {
    addItem(ctx, firstTask.reqItemId, firstTask.reqQty);
    assert.equal(completeTask(ctx, firstTask.id), true);
    assert.ok(engine.world.completedTaskIds.includes(firstTask.id));
  }

  const contracts = getDailyGuildContracts(ctx);
  assert.equal(contracts.length, 3);

  engine.world.demonsSlainThisRun = Math.max(engine.world.demonsSlainThisRun, 5);
  syncActGoals(ctx, true);
  assert.ok(Array.isArray(engine.world.completedActGoals));
});

test('CombatEnemySystem: combo tiers and Soldier squad commands work via extracted module', () => {
  assert.equal(getComboBonuses(0).tier, 'Chain Started');
  assert.equal(getComboBonuses(4).tier, 'Warmed Up');
  assert.equal(getComboBonuses(8).tier, 'Fierce Tempo');
  assert.equal(getComboBonuses(12).tier, 'Master Flow');

  const { engine, ctx } = makeStartedEngine('soldier');
  engine.player.gold = 200;
  const recruited = recruitSquadMember(ctx, 'shieldbearer');
  assert.equal(recruited.ok, true);
  assert.equal(setSoldierFormation(ctx, 'wedge').ok, true);
  assert.equal(engine.world.soldierSquad?.formation, 'wedge');
  const order = issueSoldierOrder(ctx, 'hold_perimeter');
  assert.equal(order.ok, true);
});

test('ProfessionActionSystem: market quotes, charcoal kiln and bard stage execute cleanly', () => {
  const { engine, ctx } = makeStartedEngine('bard');

  const tradeIds = getMarketTradeIds();
  assert.ok(tradeIds.includes('wheat'));
  const quote = getMarketTradeQuote(ctx, 'wheat');
  assert.ok(quote.buyPrice > quote.sellPrice);

  addItem(ctx, 'wood_common', 2);
  const kiln = burnCharcoal(ctx);
  assert.equal(kiln.ok, true);
  assert.equal(getItemCount(ctx, 'coal'), 2);

  const stage = performBardStage(ctx, false);
  assert.equal(stage.ok, true);
  assert.equal(engine.world.songsPerformed, 1);
});

test('MageRuneSystem & LegacySaveSystem: spell synthesis, inventory & storage persistence work', () => {
  const { engine, ctx } = makeStartedEngine('mage');

  const initialShards = getItemCount(ctx, 'mana_crystal');
  addItem(ctx, 'mana_crystal', 2);
  assert.equal(getItemCount(ctx, 'mana_crystal'), initialShards + 2);
  engine.player.focus = engine.player.maxFocus;

  const preview = getRunePairPreview(ctx, 'earth', 'time');
  assert.equal(preview.resonance.name, getRuneResonance('earth', 'time').name);

  const synth = synthesizeRuneSpell(ctx, ['Earth', 'Time']);
  assert.equal(synth.ok, true);
  assert.equal(synth.spell, getRuneResonance('earth', 'time').name);

  assert.equal(removeItem(ctx, 'mana_crystal', 1), true);
  assert.equal(getItemCount(ctx, 'mana_crystal'), initialShards);

  saveActiveRunState(ctx);
  assert.equal(hasSavedRunInStorage(), true);
  assert.ok(localStorage.getItem(ACTIVE_RUN_KEY));
});
