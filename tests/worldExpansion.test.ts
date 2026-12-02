import assert from 'node:assert/strict';
import test from 'node:test';
import { BESTIARY_DEFS, pickMonsterPoolForZone } from '../src/game/data/bestiary';
import { WORLD_MAPS, createInitialAmbientObjects, createInitialDestructibles } from '../src/game/data/maps';
import { NPCS } from '../src/game/data/npcs';
import { PROFESSIONS } from '../src/game/data/professions';
import { TASK_BOARD_QUESTS } from '../src/game/data/taskBoard';
import { GameEngine } from '../src/game/engine/GameEngine';
import { resetLegacy } from '../src/game/systems/legacy';

const BLOCKED = new Set(['wall_stone', 'wall_wood', 'roof', 'water', 'deep_water', 'mountain']);

function isWalkable(zone: string, x: number, y: number): boolean {
  const map = WORLD_MAPS[zone as keyof typeof WORLD_MAPS];
  return !!map && y >= 0 && y < map.height && x >= 0 && x < map.width && !BLOCKED.has(map.tiles[y][x]);
}

function isReachable(zone: string, start: { x: number; y: number }, goal: { x: number; y: number }) {
  const seen = new Set<string>([`${start.x},${start.y}`]);
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    if (current.x === goal.x && current.y === goal.y) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = current.x + dx;
      const y = current.y + dy;
      const key = `${x},${y}`;
      if (seen.has(key) || !isWalkable(zone, x, y)) continue;
      seen.add(key);
      queue.push({ x, y });
    }
  }
  return false;
}

test('Harbor has reciprocal walkable portals and every station is reachable from its arrival point', () => {
  const plaza = WORLD_MAPS.plaza;
  const harbor = WORLD_MAPS.harbor;
  const toHarbor = plaza.portals.find((portal) => portal.targetZone === 'harbor');
  const toPlaza = harbor.portals.find((portal) => portal.targetZone === 'plaza');

  assert.ok(toHarbor, 'Plaza must expose a Harbor portal');
  assert.ok(toPlaza, 'Harbor must return to Plaza');
  assert.equal(plaza.tiles[toHarbor!.y][toHarbor!.x], 'portal');
  assert.equal(harbor.tiles[toPlaza!.y][toPlaza!.x], 'portal');
  assert.ok(isWalkable('harbor', toHarbor!.targetX, toHarbor!.targetY));
  assert.ok(isWalkable('plaza', toPlaza!.targetX, toPlaza!.targetY));

  for (const station of harbor.stations) {
    assert.ok(isWalkable('harbor', station.x, station.y), `${station.id} must be placed on a walkable tile`);
    assert.ok(isReachable('harbor', { x: toHarbor!.targetX, y: toHarbor!.targetY }, station),
      `${station.id} must be reachable from the Plaza entrance`);
  }
});

test('Harbor supports fishing, shipping, trade, salvage, and an NPC Market Day activity', () => {
  const harbor = WORLD_MAPS.harbor;
  const stationKinds = new Set(harbor.stations.map((station) => station.kind));
  assert.ok(stationKinds.has('fishing_pier'));
  assert.ok(stationKinds.has('shipping_bin'));
  assert.ok(stationKinds.has('market_ledger'));

  assert.ok(createInitialDestructibles().some((node) => node.zone === 'harbor' && node.kind === 'crate'));
  assert.ok(createInitialAmbientObjects().filter((object) => object.zone === 'harbor').length >= 2);

  const saltyPete = NPCS.find((npc) => npc.id === 'salty');
  assert.ok(saltyPete?.schedule.some((entry) => entry.zone === 'harbor'));
  assert.ok(saltyPete?.calendarSchedules?.market_day?.some((entry) => entry.zone === 'harbor' && entry.opportunity?.id === 'salty_tide_market'));
});

test('Harbor has a regular coastal encounter pool and hosts the existing Leviathan encounter', () => {
  const pool = pickMonsterPoolForZone('harbor', 1, 12, 'clear');
  assert.ok(pool.some((monster) => monster.id === 'brine_eel'));
  const leviathan = BESTIARY_DEFS.find((monster) => monster.id === 'abyssal_leviathan');
  assert.ok(leviathan?.habitats.includes('harbor'));
  assert.equal(leviathan?.isMiniBoss, true);
});

test('Fisher Harbor contract requires discovery as well as the requested catch', () => {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() { return store.size; },
    clear() { store.clear(); },
    getItem(key: string) { return store.has(key) ? store.get(key)! : null; },
    key(index: number) { return Array.from(store.keys())[index] ?? null; },
    removeItem(key: string) { store.delete(key); },
    setItem(key: string, value: string) { store.set(key, String(value)); },
  };

  resetLegacy();
  const engine = new GameEngine({ onHudUpdate: () => {}, onOpenPanel: () => {}, onRunEnded: () => {} });
  engine.startNewRun('fisher', {
    name: 'HarborTest',
    hairStyle: 'short',
    hairColor: '#1e293b',
    cloakColor: '#0ea5e9',
    skinColor: '#f1c27d',
  });
  engine.addItem('river_fish', 3);
  const contract = TASK_BOARD_QUESTS.find((task) => task.id === 'tb_fisher_1');
  assert.ok(contract);

  assert.equal(engine.isTaskRequirementMet(contract!), false, 'fish alone must not bypass Harbor discovery');
  assert.match(engine.getTaskProgressLabel(contract!), /Southern Harbor/);
  engine.teleportToZone('harbor', 16, 2);
  assert.ok(engine.enemies.some((enemy) => enemy.zone === 'harbor' && enemy.bestiaryId === 'brine_eel'),
    'first arrival should seed the Harbor encounter pool');
  assert.equal(engine.isTaskRequirementMet(contract!), true, 'discovery plus fish should unlock the contract');
  assert.match(engine.getTaskProgressLabel(contract!), /3\/3/);
  resetLegacy();
});


test('All portal metadata points to portal tiles and walkable landing points', () => {
  for (const [zone, map] of Object.entries(WORLD_MAPS)) {
    for (const portal of map.portals) {
      assert.equal(map.tiles[portal.y]?.[portal.x], 'portal',
        `${zone} portal to ${portal.targetZone} must match its portal tile`);
      assert.ok(isWalkable(portal.targetZone, portal.targetX, portal.targetY),
        `${zone} portal to ${portal.targetZone} must land on a walkable tile`);
    }
  }
});

test('Walls of Hope regions follow one connected valley route graph', () => {
  const routes: Array<[keyof typeof WORLD_MAPS, keyof typeof WORLD_MAPS]> = [
    ['plaza', 'farm'],
    ['plaza', 'smithy'],
    ['plaza', 'forest'],
    ['plaza', 'harbor'],
    ['plaza', 'palace'],
    ['plaza', 'barracks'],
    ['farm', 'mine'],
    ['farm', 'tower'],
    ['mine', 'mine_2'],
    ['mine_2', 'mine_3'],
    ['mine_3', 'mine_4'],
    ['mine_4', 'mine_5'],
    ['mine_5', 'deep_mine'],
    ['forest', 'battlefield'],
  ];

  for (const [from, to] of routes) {
    const forward = WORLD_MAPS[from].portals.find((portal) => portal.targetZone === to);
    const reverse = WORLD_MAPS[to].portals.find((portal) => portal.targetZone === from);
    assert.ok(forward, `${from} must have an explicit route to ${to}`);
    assert.ok(reverse, `${to} must have a return route to ${from}`);
    assert.equal(WORLD_MAPS[from].tiles[forward!.y][forward!.x], 'portal',
      `${from} → ${to} portal metadata must match a portal tile`);
    assert.equal(WORLD_MAPS[to].tiles[reverse!.y][reverse!.x], 'portal',
      `${to} → ${from} portal metadata must match a portal tile`);
    assert.ok(isWalkable(to, forward!.targetX, forward!.targetY),
      `${from} → ${to} must land on a walkable tile`);
    assert.ok(isWalkable(from, reverse!.targetX, reverse!.targetY),
      `${to} → ${from} must land on a walkable tile`);
  }

  assert.equal(WORLD_MAPS.plaza.portals.some((portal) => portal.targetZone === 'mine'), false,
    'Mine should connect through the Farm, not via a shortcut from Plaza');
  assert.equal(WORLD_MAPS.plaza.portals.some((portal) => portal.targetZone === 'tower'), false,
    'Peaks should connect through the Farm, not via a shortcut from Plaza');
});

test('Every new district entrance reaches its stations and profession starting area', () => {
  const districts: Array<{
    zone: keyof typeof WORLD_MAPS;
    arrival: { x: number; y: number };
  }> = [
    { zone: 'harbor', arrival: { x: 16, y: 2 } },
    { zone: 'palace', arrival: { x: 16, y: 2 } },
    { zone: 'barracks', arrival: { x: 15, y: 2 } },
    { zone: 'deep_mine', arrival: { x: 17, y: 23 } },
    { zone: 'battlefield', arrival: { x: 2, y: 13 } },
  ];

  for (const { zone, arrival } of districts) {
    const map = WORLD_MAPS[zone];
    assert.ok(isWalkable(zone, arrival.x, arrival.y), `${zone} arrival point must be walkable`);
    for (const station of map.stations) {
      assert.ok(isWalkable(zone, station.x, station.y), `${zone}:${station.id} must be on a walkable tile`);
      assert.ok(isReachable(zone, arrival, station),
        `${zone}:${station.id} must be reachable from its entrance`);
    }
  }

  const noble = PROFESSIONS.find((profession) => profession.id === 'noble');
  const soldier = PROFESSIONS.find((profession) => profession.id === 'soldier');
  assert.ok(noble && soldier);
  assert.equal(noble!.startZone, 'palace');
  assert.equal(soldier!.startZone, 'barracks');
  assert.ok(isReachable('palace', { x: noble!.startX, y: noble!.startY }, { x: 16, y: 10 }),
    'Noble start must connect to the Council Hall stations');
  assert.ok(isReachable('barracks', { x: soldier!.startX, y: soldier!.startY }, { x: 16, y: 11 }),
    'Soldier start must connect to the drill yard');

  assert.equal(WORLD_MAPS.plaza.stations.some((station) => station.kind === 'noble_desk'), false,
    'Council decrees belong inside the Palace, not on the Plaza doorstep');
  assert.equal(WORLD_MAPS.plaza.stations.some((station) => station.kind === 'army_banner'), false,
    'Garrison supplies belong inside the Barracks, not on the Plaza doorstep');
  assert.ok(WORLD_MAPS.palace.stations.some((station) => station.kind === 'noble_desk'));
  assert.ok(WORLD_MAPS.barracks.stations.some((station) => station.kind === 'army_banner'));

  const visited = new Set<keyof typeof WORLD_MAPS>(['plaza']);
  const queue: Array<keyof typeof WORLD_MAPS> = ['plaza'];
  for (let index = 0; index < queue.length; index += 1) {
    for (const portal of WORLD_MAPS[queue[index]].portals) {
      if (visited.has(portal.targetZone)) continue;
      visited.add(portal.targetZone);
      queue.push(portal.targetZone);
    }
  }
  assert.equal(visited.size, Object.keys(WORLD_MAPS).length,
    'Every outdoor district and Plaza interior must be reachable from the town center');
});
