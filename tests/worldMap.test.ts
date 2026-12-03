import assert from 'node:assert/strict';
import test from 'node:test';
import { GameEngine } from '../src/game/engine/GameEngine';
import { resetLegacy } from '../src/game/systems/legacy';
import { type CharacterAppearance } from '../src/game/types';
import { WORLD_MAP_LAYOUT, WORLD_MAP_POSITIONS, getVisibleWorldMapRoutes, getWorldMapDiscovery, getWorldMapRoutes, WORLD_MAPS } from '../src/game/data/maps';

test('authored world positions cover every zone and portal routes are deduplicated and exact', () => {
  const zones = Object.keys(WORLD_MAPS) as Array<keyof typeof WORLD_MAPS>;
  assert.deepEqual(Object.keys(WORLD_MAP_POSITIONS).sort(), zones.sort());

  const routes = getWorldMapRoutes();
  const routeKeys = routes.map(({ from, to }) => [from, to].sort().join(':'));
  assert.equal(new Set(routeKeys).size, routeKeys.length, 'paired portals draw only one route');

  const expected = new Set<string>();
  for (const [from, map] of Object.entries(WORLD_MAPS)) {
    for (const portal of map.portals) {
      expected.add([from, portal.targetZone].sort().join(':'));
    }
  }
  assert.deepEqual(new Set(routeKeys), expected, 'every drawn route comes from actual portal metadata');
  assert.equal(routes.some(({ from, to }) => [from, to].includes('plaza') && [from, to].includes('mine')), false);
  assert.equal(routes.some(({ from, to }) => [from, to].includes('plaza') && [from, to].includes('tower')), false);
});

test('portal fast travel retains discovery, danger, stamina, fatigue and mine lift restrictions', () => {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() { return store.size; },
    clear() { store.clear(); },
    getItem(key: string) { return store.get(key) ?? null; },
    key(index: number) { return [...store.keys()][index] ?? null; },
    removeItem(key: string) { store.delete(key); },
    setItem(key: string, value: string) { store.set(key, String(value)); },
  };
  resetLegacy();
  const appearance: CharacterAppearance = { name: 'Map Test', hairStyle: 'short', hairColor: '#111827', cloakColor: '#1d4ed8', skinColor: '#f2c9a0' };
  const engine = new GameEngine({ onHudUpdate: () => {}, onOpenPanel: () => {}, onRunEnded: () => {} });
  engine.startNewRun('hero', appearance);
  const plazaArrival = WORLD_MAPS.plaza.portals.find((portal) => portal.targetZone === 'farm')!;
  const staminaBeforeDiscovery = engine.player.stamina;
  assert.equal(engine.fastTravelToZone('farm', plazaArrival.targetX, plazaArrival.targetY), false, 'undiscovered destination remains blocked');
  assert.equal(engine.player.stamina, staminaBeforeDiscovery);

  engine.world.discoveredZones.push('farm');
  const staminaBefore = engine.player.stamina;
  const fatigueBefore = engine.player.fatigue;
  const hourBefore = engine.world.hour;
  assert.equal(engine.fastTravelToZone('farm', plazaArrival.targetX, plazaArrival.targetY), true);
  assert.equal(engine.player.stamina, staminaBefore - 10);
  assert.equal(engine.player.fatigue, fatigueBefore + 6);
  assert.equal((engine.world.hour - hourBefore + 24) % 24, 1);

  engine.player.zone = 'plaza';
  engine.world.discoveredZones.push('forest');
  engine.player.fatigue = 70;
  engine.player.stamina = 100;
  const staminaBeforeFatiguedTrip = engine.player.stamina;
  assert.equal(engine.fastTravelToZone('forest', 2, 12), true);
  assert.equal(engine.player.stamina, staminaBeforeFatiguedTrip - 13, '70+ fatigue applies the 25% stamina surcharge');

  engine.player.zone = 'mine';
  engine.world.discoveredZones.push('mine_2');
  const staminaBeforeMineHop = engine.player.stamina;
  assert.equal(engine.fastTravelToZone('mine_2', 13, 20), false, 'lower floors remain lift-only');
  assert.equal(engine.player.stamina, staminaBeforeMineHop);

  engine.player.zone = 'plaza';
  engine.world.discoveredZones.push('forest');
  const forestArrival = WORLD_MAPS.plaza.portals.find((portal) => portal.targetZone === 'forest')!;
  engine.enemies.push({ id: 'map-danger', bestiaryId: 'imp', zone: 'plaza', kind: 'imp', name: 'Imp', x: engine.player.x, y: engine.player.y, vx: 0, vy: 0, hp: 10, maxHp: 10, damage: 1, speed: 1, color: '#f00', accentColor: '#000', isMiniBoss: false, abilityKind: 'lunge', state: 'patrol', stateTimer: 0, hitFlash: 0, attackAngle: 0 });
  assert.equal(engine.fastTravelToZone('forest', forestArrival.targetX, forestArrival.targetY), false, 'nearby danger remains blocking');
  resetLegacy();
});

test('authored map cards do not overlap and stay inside the map edges', () => {
  const { width, height, cardWidth, cardHeight } = WORLD_MAP_LAYOUT;
  const boxes = Object.entries(WORLD_MAP_POSITIONS).map(([zone, position]) => ({
    zone,
    left: (position.x / 100) * width - cardWidth / 2,
    top: (position.y / 100) * height - cardHeight / 2,
  }));

  for (const box of boxes) {
    assert.ok(box.left >= 0, `${box.zone} card overflows the west edge`);
    assert.ok(box.left + cardWidth <= width, `${box.zone} card overflows the east edge`);
    assert.ok(box.top >= 0, `${box.zone} card overflows the north edge`);
    assert.ok(box.top + cardHeight <= height, `${box.zone} card overflows the south edge`);
  }

  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const overlaps =
        a.left < b.left + cardWidth &&
        b.left < a.left + cardWidth &&
        a.top < b.top + cardHeight &&
        b.top < a.top + cardHeight;
      assert.equal(overlaps, false, `${a.zone} and ${b.zone} cards overlap`);
    }
  }
});

test('discovery projection distinguishes charted, one-portal rumors and unknown regions', () => {
  const discovered = ['plaza'] as const;
  assert.equal(getWorldMapDiscovery('plaza', [...discovered]), 'discovered');
  assert.equal(getWorldMapDiscovery('farm', [...discovered]), 'rumored');
  assert.equal(getWorldMapDiscovery('mine', [...discovered]), 'unknown', 'no invented Plaza shortcut');
  assert.equal(getWorldMapDiscovery('mine', ['farm']), 'rumored', 'real portal connection reveals a rumor');
  assert.equal(getWorldMapDiscovery('deep_mine', ['mine']), 'unknown', 'rumors do not propagate past one portal');
  const visibleRoutes = getVisibleWorldMapRoutes([...discovered]);
  assert.deepEqual(new Set(visibleRoutes.map(({ from, to }) => [from, to].sort().join(':'))), new Set(['farm:plaza', 'plaza:smithy', 'forest:plaza', 'harbor:plaza', 'palace:plaza', 'barracks:plaza', 'market:plaza', 'plaza:tavern']));
});
