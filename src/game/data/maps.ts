import { AmbientObject, AmbientObjectKind, CropPlot, DestructibleNode, TileKind, ZoneId, ZoneMap } from '../types';

function createGrid(w: number, h: number, fill: TileKind): TileKind[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => fill));
}

function paintRect(grid: TileKind[][], x: number, y: number, w: number, h: number, kind: TileKind) {
  for (let row = y; row < y + h; row++) {
    for (let col = x; col < x + w; col++) {
      if (row >= 0 && row < grid.length && col >= 0 && col < grid[0].length) {
        grid[row][col] = kind;
      }
    }
  }
}

function paintBuilding(
  grid: TileKind[][],
  x: number,
  y: number,
  w: number,
  h: number,
  doorX: number,
  doorY: number
) {
  paintRect(grid, x, y, w, Math.max(1, Math.floor(h / 2)), 'roof');
  paintRect(grid, x, y + Math.floor(h / 2), w, h - Math.floor(h / 2), 'wall_stone');
  if (doorY >= 0 && doorY < grid.length && doorX >= 0 && doorX < grid[0].length) {
    grid[doorY][doorX] = 'portal';
  }
}

function buildPlaza(): ZoneMap {
  const w = 36;
  const h = 26;
  const tiles = createGrid(w, h, 'grass');

  // Outer stone walls around town perimeter with wide cardinal gates
  paintRect(tiles, 0, 0, w, 1, 'wall_stone');
  paintRect(tiles, 0, h - 1, w, 1, 'wall_stone');
  paintRect(tiles, 0, 0, 1, h, 'wall_stone');
  paintRect(tiles, w - 1, 0, 1, h, 'wall_stone');

  // Main cobblestone plaza & roads
  paintRect(tiles, 12, 9, 12, 8, 'cobble');
  paintRect(tiles, 16, 1, 4, h - 2, 'path'); // N-S avenue
  paintRect(tiles, 1, 12, w - 2, 3, 'path'); // W-E avenue

  // Central Fountain water
  paintRect(tiles, 17, 12, 2, 2, 'water');

  // Buildings in Plaza: Tavern (NW), Market Gate (NE), Noble Manor (SW), Barracks (SE)
  paintBuilding(tiles, 4, 3, 7, 5, 7, 7); // Tavern building
  paintBuilding(tiles, 25, 3, 7, 5, 28, 7); // Market Gatehouse
  paintBuilding(tiles, 4, 16, 7, 5, 7, 20); // Noble Manor / Town Hall
  paintBuilding(tiles, 25, 16, 7, 5, 28, 20); // Garrison Barracks

  // The river crossing marks the southern valley road; the actual coast lies beyond it.
  paintRect(tiles, 1, 22, w - 2, 3, 'water');
  paintRect(tiles, 16, 20, 4, 5, 'bridge'); // Bridge continues south toward the harbor gate
  tiles[24][18] = 'portal'; // Southern gate to Harbor
  tiles[21][7] = 'portal'; // Town Hall / Palace entrance
  tiles[21][28] = 'portal'; // Garrison / Barracks entrance

  // Gate openings on borders
  paintRect(tiles, 16, 0, 4, 1, 'portal'); // North -> Farmstead
  paintRect(tiles, 0, 12, 1, 3, 'portal'); // West -> Smithy
  paintRect(tiles, w - 1, 12, 1, 3, 'portal'); // East -> Old Forest

  return {
    id: 'plaza',
    name: 'Plaza Mayor',
    width: w,
    height: h,
    isIndoor: false,
    tiles,
    portals: [
      { x: 17, y: 0, targetZone: 'farm', targetX: 15, targetY: 22, label: 'To Family Farm' },
      { x: 18, y: 0, targetZone: 'farm', targetX: 15, targetY: 22, label: 'To Family Farm' },
      { x: 16, y: 0, targetZone: 'farm', targetX: 15, targetY: 22, label: 'To Family Farm' },
      { x: 19, y: 0, targetZone: 'farm', targetX: 15, targetY: 22, label: 'To Family Farm' },
      { x: 0, y: 12, targetZone: 'smithy', targetX: 28, targetY: 13, label: 'To Master Smithy' },
      { x: 0, y: 13, targetZone: 'smithy', targetX: 28, targetY: 13, label: 'To Master Smithy' },
      { x: 0, y: 14, targetZone: 'smithy', targetX: 28, targetY: 13, label: 'To Master Smithy' },
      { x: w - 1, y: 12, targetZone: 'forest', targetX: 2, targetY: 12, label: 'To Old Forest' },
      { x: w - 1, y: 13, targetZone: 'forest', targetX: 2, targetY: 12, label: 'To Old Forest' },
      { x: w - 1, y: 14, targetZone: 'forest', targetX: 2, targetY: 12, label: 'To Old Forest' },
      { x: 7, y: 7, targetZone: 'tavern', targetX: 15, targetY: 19, label: 'Enter Cracked Cup Tavern' },
      { x: 28, y: 7, targetZone: 'market', targetX: 15, targetY: 20, label: 'Enter Morning Market' },
      { x: 18, y: 24, targetZone: 'harbor', targetX: 16, targetY: 2, label: 'To Southern Harbor' },
      { x: 7, y: 21, targetZone: 'palace', targetX: 16, targetY: 2, label: 'Enter Palace & Town Hall' },
      { x: 28, y: 21, targetZone: 'barracks', targetX: 15, targetY: 2, label: 'Enter Garrison Barracks' },
    ],
    stations: [
      { id: 'plaza_notice', x: 15, y: 10, kind: 'notice_board', label: 'Village Task Board & Town Calendar' },
      { id: 'plaza_pier', x: 17, y: 23, kind: 'fishing_pier', label: 'Southern River Fishing Steps' },
      { id: 'plaza_pier2', x: 18, y: 23, kind: 'fishing_pier', label: 'Southern River Fishing Steps' },
    ],
  };
}

function buildSmithy(): ZoneMap {
  const w = 30;
  const h = 22;
  const tiles = createGrid(w, h, 'grass');

  // Outer fences
  paintRect(tiles, 0, 0, w, 1, 'wall_wood');
  paintRect(tiles, 0, h - 1, w, 1, 'wall_wood');
  paintRect(tiles, 0, 0, 1, h, 'wall_wood');
  paintRect(tiles, w - 1, 0, 1, h, 'wall_wood');

  // Courtyard path from East Plaza gate
  paintRect(tiles, 8, 11, 21, 4, 'path');
  paintRect(tiles, w - 1, 12, 1, 3, 'portal');

  // Smithy Workshop floor (West half)
  paintRect(tiles, 4, 4, 15, 13, 'stone_floor');
  // Workshop walls
  paintRect(tiles, 4, 4, 15, 1, 'wall_stone');
  paintRect(tiles, 4, 16, 15, 1, 'wall_stone');
  paintRect(tiles, 4, 4, 1, 13, 'wall_stone');
  paintRect(tiles, 18, 4, 1, 13, 'wall_stone');
  // Wide workshop doorway
  paintRect(tiles, 18, 12, 1, 3, 'stone_floor');

  // Bedroom corner
  paintRect(tiles, 5, 5, 5, 4, 'wood_floor');

  return {
    id: 'smithy',
    name: "Master's Smithy",
    width: w,
    height: h,
    isIndoor: false,
    tiles,
    portals: [
      { x: w - 1, y: 12, targetZone: 'plaza', targetX: 2, targetY: 13, label: 'Back to Plaza' },
      { x: w - 1, y: 13, targetZone: 'plaza', targetX: 2, targetY: 13, label: 'Back to Plaza' },
      { x: w - 1, y: 14, targetZone: 'plaza', targetX: 2, targetY: 13, label: 'Back to Plaza' },
    ],
    stations: [
      { id: 'smithy_anvil', x: 11, y: 10, kind: 'anvil', label: 'Master Anvil (Forge Weapons)' },
      { id: 'smithy_furnace', x: 7, y: 10, kind: 'furnace', label: 'Smelting Furnace' },
      { id: 'smithy_bed', x: 6, y: 6, kind: 'bed', label: 'Artisan Bed (Rest & Save)' },
      { id: 'smithy_bin', x: 22, y: 9, kind: 'shipping_bin', label: 'Army Forge Delivery Crate' },
    ],
  };
}

function buildFarm(): ZoneMap {
  const w = 32;
  const h = 24;
  const tiles = createGrid(w, h, 'grass');

  paintRect(tiles, 0, 0, w, 1, 'wall_wood');
  paintRect(tiles, 0, h - 1, w, 1, 'wall_wood');
  paintRect(tiles, 0, 0, 1, h, 'wall_wood');
  paintRect(tiles, w - 1, 0, 1, h, 'wall_wood');

  // The farm is the northern valley crossroads: a north-south road to Plaza
  // intersects the west-east ridge road linking Mine and Wizard Peaks.
  paintRect(tiles, 13, 12, 5, 11, 'path');
  paintRect(tiles, 1, 12, w - 2, 3, 'path');
  paintRect(tiles, 13, h - 1, 5, 1, 'portal');
  tiles[12][0] = 'portal'; // West road to the Mine
  tiles[12][w - 1] = 'portal'; // East road to the Peaks

  // Rich fertile crop soil field
  paintRect(tiles, 4, 3, 24, 8, 'soil');

  // Farmhouse interior patch (SE)
  paintRect(tiles, 21, 14, 7, 6, 'wood_floor');
  paintRect(tiles, 21, 14, 7, 1, 'wall_wood');
  paintRect(tiles, 21, 19, 7, 1, 'wall_wood');
  paintRect(tiles, 21, 14, 1, 6, 'wall_wood');
  paintRect(tiles, 27, 14, 1, 6, 'wall_wood');
  paintRect(tiles, 21, 16, 1, 2, 'wood_floor'); // Doorway

  // Barn & Well (SW)
  paintRect(tiles, 5, 14, 6, 5, 'wood_floor');
  paintRect(tiles, 12, 16, 1, 1, 'water'); // Well

  return {
    id: 'farm',
    name: 'Family Farmstead',
    width: w,
    height: h,
    isIndoor: false,
    tiles,
    portals: [
      { x: 13, y: h - 1, targetZone: 'plaza', targetX: 17, targetY: 2, label: 'Back to Plaza' },
      { x: 14, y: h - 1, targetZone: 'plaza', targetX: 17, targetY: 2, label: 'Back to Plaza' },
      { x: 15, y: h - 1, targetZone: 'plaza', targetX: 17, targetY: 2, label: 'Back to Plaza' },
      { x: 16, y: h - 1, targetZone: 'plaza', targetX: 17, targetY: 2, label: 'Back to Plaza' },
      { x: 17, y: h - 1, targetZone: 'plaza', targetX: 17, targetY: 2, label: 'Back to Plaza' },
      { x: 0, y: 12, targetZone: 'mine', targetX: 1, targetY: 12, label: 'West Road to Abyssal Mine' },
      { x: w - 1, y: 12, targetZone: 'tower', targetX: 2, targetY: 12, label: 'East Ascent to Wizard Peaks' },
    ],
    stations: [
      { id: 'farm_well', x: 12, y: 15, kind: 'well', label: 'Farm Well (Refill Water)' },
      { id: 'farm_bin', x: 8, y: 15, kind: 'shipping_bin', label: 'Granary Harvest Bin' },
      { id: 'farm_hearth', x: 24, y: 15, kind: 'hearth', label: 'Farmhouse Hearth (Cook)' },
      { id: 'farm_bed', x: 25, y: 17, kind: 'bed', label: 'Farmhouse Bed (Sleep)' },
    ],
  };
}

function buildTavern(): ZoneMap {
  const w = 30;
  const h = 21;
  const tiles = createGrid(w, h, 'wood_floor');

  paintRect(tiles, 0, 0, w, 1, 'wall_stone');
  paintRect(tiles, 0, h - 1, w, 1, 'wall_stone');
  paintRect(tiles, 0, 0, 1, h, 'wall_stone');
  paintRect(tiles, w - 1, 0, 1, h, 'wall_stone');

  // Bar counter area
  paintRect(tiles, 10, 4, 10, 2, 'wall_wood');
  // Stage in SW corner
  paintRect(tiles, 3, 14, 6, 4, 'cobble');
  // Kitchen area in SE corner
  paintRect(tiles, 21, 13, 7, 6, 'stone_floor');
  // Exit door
  paintRect(tiles, 14, h - 1, 3, 1, 'portal');

  return {
    id: 'tavern',
    name: 'The Cracked Cup',
    width: w,
    height: h,
    isIndoor: true,
    tiles,
    portals: [
      { x: 14, y: h - 1, targetZone: 'plaza', targetX: 7, targetY: 8, label: 'Exit to Plaza' },
      { x: 15, y: h - 1, targetZone: 'plaza', targetX: 7, targetY: 8, label: 'Exit to Plaza' },
      { x: 16, y: h - 1, targetZone: 'plaza', targetX: 7, targetY: 8, label: 'Exit to Plaza' },
    ],
    stations: [
      { id: 'tavern_bar', x: 15, y: 6, kind: 'bar_counter', label: 'Tavern Bar (Drinks & Rumors)' },
      { id: 'tavern_stage', x: 5, y: 15, kind: 'bard_stage', label: 'Chronicle Stage (Perform & Write Canon)' },
      { id: 'tavern_hearth', x: 24, y: 15, kind: 'hearth', label: 'Tavern Kitchen Hearth (Cook War Buffs)' },
      { id: 'tavern_bed', x: 3, y: 3, kind: 'bed', label: 'Inn Room Bed (Rest)' },
    ],
  };
}

function buildMarket(): ZoneMap {
  const w = 30;
  const h = 22;
  const tiles = createGrid(w, h, 'cobble');

  paintRect(tiles, 0, 0, w, 1, 'wall_stone');
  paintRect(tiles, 0, h - 1, w, 1, 'wall_stone');
  paintRect(tiles, 0, 0, 1, h, 'wall_stone');
  paintRect(tiles, w - 1, 0, 1, h, 'wall_stone');

  // Market stalls (top & side alcoves)
  paintRect(tiles, 4, 4, 4, 2, 'wall_wood');
  paintRect(tiles, 12, 4, 4, 2, 'wall_wood');
  paintRect(tiles, 20, 4, 4, 2, 'wall_wood');
  // Central Market Well
  paintRect(tiles, 14, 10, 2, 2, 'water');

  // Alchemist corner (SW) & Tailor corner (SE)
  paintRect(tiles, 3, 14, 7, 5, 'stone_floor');
  paintRect(tiles, 20, 14, 7, 5, 'wood_floor');

  paintRect(tiles, 14, h - 1, 3, 1, 'portal');

  return {
    id: 'market',
    name: 'Morning Market',
    width: w,
    height: h,
    isIndoor: false,
    tiles,
    portals: [
      { x: 14, y: h - 1, targetZone: 'plaza', targetX: 28, targetY: 8, label: 'Exit to Plaza' },
      { x: 15, y: h - 1, targetZone: 'plaza', targetX: 28, targetY: 8, label: 'Exit to Plaza' },
      { x: 16, y: h - 1, targetZone: 'plaza', targetX: 28, targetY: 8, label: 'Exit to Plaza' },
    ],
    stations: [
      { id: 'market_ledger', x: 14, y: 7, kind: 'market_ledger', label: 'Merchant Trade Ledger (Buy & Sell)' },
      { id: 'market_alchemy', x: 6, y: 16, kind: 'alchemy_bench', label: 'Apothecary Lab (Diagnose & Brew)' },
      { id: 'market_tailor', x: 23, y: 16, kind: 'tailor_loom', label: 'Tailor Loom (Sew Outfits & Cloaks)' },
    ],
  };
}

function buildForest(): ZoneMap {
  const w = 36;
  const h = 24;
  const tiles = createGrid(w, h, 'grass');

  paintRect(tiles, 0, 0, w, 1, 'wall_wood');
  paintRect(tiles, 0, h - 1, w, 1, 'wall_wood');
  paintRect(tiles, 0, 0, 1, h, 'wall_wood');
  paintRect(tiles, w - 1, 0, 1, h, 'wall_wood');

  // Winding forest trail
  paintRect(tiles, 1, 11, 20, 3, 'path');
  paintRect(tiles, 18, 5, 4, 14, 'path');
  paintRect(tiles, 21, 11, 13, 3, 'path');

  // Forest stream on south edge
  paintRect(tiles, 10, 19, 16, 3, 'water');
  paintRect(tiles, 18, 19, 2, 3, 'bridge');

  // West portal back to Plaza; east portal leads into the frontier battlefield.
  paintRect(tiles, 0, 11, 1, 3, 'portal');
  tiles[12][w - 1] = 'portal';

  return {
    id: 'forest',
    name: 'Old Forest & Frontier',
    width: w,
    height: h,
    isIndoor: false,
    tiles,
    portals: [
      { x: 0, y: 11, targetZone: 'plaza', targetX: 33, targetY: 13, label: 'Back to Plaza' },
      { x: 0, y: 12, targetZone: 'plaza', targetX: 33, targetY: 13, label: 'Back to Plaza' },
      { x: 0, y: 13, targetZone: 'plaza', targetX: 33, targetY: 13, label: 'Back to Plaza' },
      { x: w - 1, y: 12, targetZone: 'battlefield', targetX: 2, targetY: 13, label: 'Advance to the Frontier Battlefield' },
    ],
    stations: [
      { id: 'forest_fishing', x: 16, y: 18, kind: 'fishing_pier', label: 'Forest Stream Fishing Spot' },
      { id: 'forest_heart', x: 20, y: 17, kind: 'forest_shrine', label: 'Heartwood Spirit Shrine' },
    ],
  };
}

function buildMine(): ZoneMap {
  const w = 32;
  const h = 23;
  const tiles = createGrid(w, h, 'stone_floor');

  paintRect(tiles, 0, 0, w, 1, 'mountain');
  paintRect(tiles, 0, h - 1, w, 1, 'mountain');
  paintRect(tiles, 0, 0, 1, h, 'mountain');
  paintRect(tiles, w - 1, 0, 1, h, 'mountain');

  // Rock pillars
  paintRect(tiles, 7, 5, 3, 3, 'mountain');
  paintRect(tiles, 22, 5, 3, 3, 'mountain');
  paintRect(tiles, 13, 12, 5, 2, 'mountain');

  // Deep Abyssal chasm floor on northern shaft
  paintRect(tiles, 8, 2, 16, 4, 'abyss_rock');
  tiles[6][16] = 'abyss_rock'; // Old lower shaft mouth, now walled off
  tiles[2][15] = 'portal'; // Expedition descent onto the Collapsed Galleries
  tiles[12][w - 1] = 'portal'; // East tunnel to the Family Farmstead

  return {
    id: 'mine',
    name: 'Abyssal Mine',
    width: w,
    height: h,
    isIndoor: true,
    tiles,
    portals: [
      { x: w - 1, y: 12, targetZone: 'farm', targetX: 30, targetY: 12, label: 'Follow the valley road to Family Farmstead' },
      { x: 15, y: 2, targetZone: 'mine_2', targetX: 13, targetY: 20, label: 'Descend to the Collapsed Galleries' },
    ],
    stations: [
      { id: 'mine_shrine', x: 15, y: 3, kind: 'abyss_seal', label: 'Upper Shaft Warning Seal' },
      { id: 'mine_lift', x: 20, y: 8, kind: 'dungeon_lift', label: 'Expedition Lift & Depth Board' },
    ],
  };
}

/** Depth band I: a honeycomb of pillars and rubble after the old galleries gave way. */
function buildMineFloor2(): ZoneMap {
  const w = 30;
  const h = 22;
  const tiles = createGrid(w, h, 'stone_floor');
  paintRect(tiles, 0, 0, w, 1, 'mountain');
  paintRect(tiles, 0, h - 1, w, 1, 'mountain');
  paintRect(tiles, 0, 0, 1, h, 'mountain');
  paintRect(tiles, w - 1, 0, 1, h, 'mountain');

  // Collapsed pillars and rubble choke the old galleries into switchback lanes.
  paintRect(tiles, 4, 4, 3, 3, 'mountain');
  paintRect(tiles, 11, 3, 3, 3, 'mountain');
  paintRect(tiles, 19, 4, 3, 3, 'mountain');
  paintRect(tiles, 24, 9, 3, 3, 'mountain');
  paintRect(tiles, 7, 11, 4, 2, 'mountain');
  paintRect(tiles, 14, 9, 3, 4, 'mountain');
  paintRect(tiles, 20, 14, 4, 3, 'mountain');
  paintRect(tiles, 5, 17, 3, 2, 'mountain');
  paintRect(tiles, 25, 18, 3, 2, 'mountain');
  paintRect(tiles, 9, 16, 3, 2, 'abyss_rock');
  paintRect(tiles, 17, 18, 4, 2, 'abyss_rock');

  tiles[20][15] = 'portal';
  tiles[1][15] = 'portal';
  return {
    id: 'mine_2',
    name: 'Collapsed Galleries',
    width: w,
    height: h,
    isIndoor: true,
    tiles,
    portals: [
      { x: 15, y: 20, targetZone: 'mine', targetX: 15, targetY: 3, label: 'Ascend to the Upper Drift' },
      { x: 15, y: 1, targetZone: 'mine_3', targetX: 14, targetY: 24, label: 'Descend to the Flooded Drift' },
    ],
    stations: [],
  };
}

/** Depth band I: a black lake crossed by three cramped bridges, with a pump-station camp. */
function buildMineFloor3(): ZoneMap {
  const w = 34;
  const h = 26;
  const tiles = createGrid(w, h, 'stone_floor');
  paintRect(tiles, 0, 0, w, 1, 'mountain');
  paintRect(tiles, 0, h - 1, w, 1, 'mountain');
  paintRect(tiles, 0, 0, 1, h, 'mountain');
  paintRect(tiles, w - 1, 0, 1, h, 'mountain');

  // The flooded middle of the drift, with three crossings remaining above water.
  paintRect(tiles, 2, 9, 30, 9, 'water');
  paintRect(tiles, 15, 9, 3, 9, 'bridge');
  paintRect(tiles, 4, 9, 2, 9, 'bridge');
  paintRect(tiles, 28, 9, 2, 9, 'bridge');
  paintRect(tiles, 13, 11, 7, 5, 'stone_floor'); // pump-station island
  paintRect(tiles, 9, 20, 4, 3, 'water');

  tiles[24][16] = 'portal';
  tiles[1][29] = 'portal';
  return {
    id: 'mine_3',
    name: 'Flooded Drift',
    width: w,
    height: h,
    isIndoor: true,
    tiles,
    portals: [
      { x: 16, y: 24, targetZone: 'mine_2', targetX: 15, targetY: 2, label: 'Ascend to the Collapsed Galleries' },
      { x: 29, y: 1, targetZone: 'mine_4', targetX: 13, targetY: 22, label: 'Descend to the Gas-Lit Crossroads' },
    ],
    stations: [
      { id: 'mine_3_camp', x: 16, y: 13, kind: 'dungeon_camp', label: 'Pump-Station Camp (Rest)' },
    ],
  };
}

/** Depth band II: four galleries meet at a vent shrine; quadrant rubble makes the cross the only route. */
function buildMineFloor4(): ZoneMap {
  const w = 32;
  const h = 24;
  const tiles = createGrid(w, h, 'stone_floor');
  paintRect(tiles, 0, 0, w, 1, 'mountain');
  paintRect(tiles, 0, h - 1, w, 1, 'mountain');
  paintRect(tiles, 0, 0, 1, h, 'mountain');
  paintRect(tiles, w - 1, 0, 1, h, 'mountain');

  paintRect(tiles, 2, 2, 10, 6, 'mountain');
  paintRect(tiles, 20, 2, 10, 6, 'mountain');
  paintRect(tiles, 2, 16, 10, 6, 'mountain');
  paintRect(tiles, 20, 16, 10, 6, 'mountain');
  paintRect(tiles, 6, 8, 4, 1, 'abyss_rock');
  paintRect(tiles, 22, 15, 4, 1, 'abyss_rock');
  paintRect(tiles, 14, 4, 4, 2, 'path');
  paintRect(tiles, 14, 18, 4, 2, 'path');

  tiles[22][15] = 'portal';
  tiles[1][15] = 'portal';
  return {
    id: 'mine_4',
    name: 'Gas-Lit Crossroads',
    width: w,
    height: h,
    isIndoor: true,
    tiles,
    portals: [
      { x: 15, y: 22, targetZone: 'mine_3', targetX: 28, targetY: 2, label: 'Ascend to the Flooded Drift' },
      { x: 15, y: 1, targetZone: 'mine_5', targetX: 2, targetY: 4, label: 'Descend to the Long Stair' },
    ],
    stations: [],
  };
}

/** Depth band II: a stair carved for giants, zigzagging down to the rift. */
function buildMineFloor5(): ZoneMap {
  const w = 30;
  const h = 26;
  const tiles = createGrid(w, h, 'mountain');

  const carve = (x: number, y: number, cw: number, ch: number, tile: 'stone_floor' | 'abyss_rock' = 'stone_floor') =>
    paintRect(tiles, x, y, cw, ch, tile);
  // Switchback landings joined by alternating side stairs.
  carve(2, 3, 26, 2);
  carve(26, 5, 2, 3);
  carve(2, 8, 26, 2);
  carve(2, 10, 2, 3);
  carve(2, 13, 26, 2);
  carve(26, 15, 2, 3);
  carve(2, 18, 26, 2);
  carve(2, 20, 2, 3);
  carve(2, 23, 26, 2);
  carve(20, 4, 2, 2, 'abyss_rock');
  carve(9, 14, 2, 2, 'abyss_rock');

  tiles[3][2] = 'portal';
  tiles[23][26] = 'portal';
  return {
    id: 'mine_5',
    name: 'The Long Stair',
    width: w,
    height: h,
    isIndoor: true,
    tiles,
    portals: [
      { x: 2, y: 3, targetZone: 'mine_4', targetX: 15, targetY: 2, label: 'Ascend to the Gas-Lit Crossroads' },
      { x: 26, y: 23, targetZone: 'deep_mine', targetX: 17, targetY: 23, label: 'Descend into the Abyssal Lower Depths' },
    ],
    stations: [
      { id: 'mine_5_camp', x: 24, y: 18, kind: 'dungeon_camp', label: 'Stairhead Camp (Rest)' },
    ],
  };
}

function buildTower(): ZoneMap {
  const w = 30;
  const h = 23;
  const tiles = createGrid(w, h, 'grass');

  // Mountain ridges framing the peaks
  paintRect(tiles, 0, 0, w, 3, 'mountain');
  paintRect(tiles, 0, 0, 2, h, 'mountain');
  paintRect(tiles, w - 2, 0, 2, h, 'mountain');
  paintRect(tiles, 0, h - 1, w, 1, 'mountain');

  // Stone path up to Tower & Shrine
  paintRect(tiles, 14, 12, 3, 10, 'path');
  paintRect(tiles, 6, 8, 18, 2, 'path');

  // Wizard Tower interior sanctuary (East)
  paintRect(tiles, 18, 5, 9, 9, 'stone_floor');
  paintRect(tiles, 18, 5, 9, 1, 'wall_stone');
  paintRect(tiles, 18, 13, 9, 1, 'wall_stone');
  paintRect(tiles, 18, 5, 1, 9, 'wall_stone');
  paintRect(tiles, 26, 5, 1, 9, 'wall_stone');
  paintRect(tiles, 18, 8, 1, 2, 'stone_floor'); // Doorway

  // Cultivator Meditation Peak (NW)
  paintRect(tiles, 5, 5, 6, 5, 'cobble');

  tiles[12][w - 2] = 'path'; // Open the last mountain tile onto the east gate
  tiles[12][w - 1] = 'portal'; // East descent toward the farm crossroads

  return {
    id: 'tower',
    name: 'Wizard Tower & Peaks',
    width: w,
    height: h,
    isIndoor: false,
    tiles,
    portals: [
      { x: w - 1, y: 12, targetZone: 'farm', targetX: 30, targetY: 12, label: 'Descend to the Family Farmstead' },
    ],
    stations: [
      { id: 'tower_rune', x: 22, y: 9, kind: 'rune_altar', label: 'Arcane Grimoire & Rune Altar' },
      { id: 'tower_shrine', x: 7, y: 7, kind: 'meditation_shrine', label: 'Summit Meditation Shrine (Qi)' },
      { id: 'tower_bed', x: 24, y: 7, kind: 'bed', label: 'Scholar Cot (Rest)' },
    ],
  };
}


function buildHarbor(): ZoneMap {
  const w = 34;
  const h = 26;
  const tiles = createGrid(w, h, 'grass');

  // A protected northern quay opens onto the southern tidal basin.
  paintRect(tiles, 0, 0, w, 1, 'wall_wood');
  paintRect(tiles, 0, 0, 1, h, 'wall_wood');
  paintRect(tiles, w - 1, 0, 1, h, 'wall_wood');

  // Main road from Plaza, warehouse apron, and merchants' quay.
  paintRect(tiles, 15, 1, 4, 13, 'path');
  paintRect(tiles, 5, 7, 10, 6, 'wood_floor');
  paintRect(tiles, 20, 7, 9, 6, 'cobble');
  paintRect(tiles, 10, 12, 14, 4, 'wood_floor');

  // Navigable water is crossed by a broad timber pier.
  paintRect(tiles, 2, 17, 30, 9, 'water');
  paintRect(tiles, 14, 15, 6, 9, 'bridge');
  tiles[0][16] = 'portal';

  return {
    id: 'harbor',
    name: 'Southern Harbor',
    width: w,
    height: h,
    isIndoor: false,
    tiles,
    portals: [
      { x: 16, y: 0, targetZone: 'plaza', targetX: 18, targetY: 23, label: 'Back to Plaza Mayor' },
    ],
    stations: [
      { id: 'harbor_manifest', x: 9, y: 10, kind: 'shipping_bin', label: 'Harbor Cargo Manifest' },
      { id: 'harbor_ledger', x: 25, y: 10, kind: 'market_ledger', label: 'Dockside Trade Ledger' },
      { id: 'harbor_fishing', x: 16, y: 20, kind: 'fishing_pier', label: 'Outer Shoals Fishing Pier' },
    ],
  };
}


function buildPalace(): ZoneMap {
  const w = 32, h = 24;
  const tiles = createGrid(w, h, 'stone_floor');
  paintRect(tiles, 0, 0, w, 1, 'wall_stone'); paintRect(tiles, 0, h - 1, w, 1, 'wall_stone');
  paintRect(tiles, 0, 0, 1, h, 'wall_stone'); paintRect(tiles, w - 1, 0, 1, h, 'wall_stone');
  paintRect(tiles, 4, 4, 24, 2, 'cobble'); paintRect(tiles, 5, 8, 22, 1, 'wall_wood');
  paintRect(tiles, 5, 8, 1, 10, 'wall_wood'); paintRect(tiles, 26, 8, 1, 10, 'wall_wood');
  paintRect(tiles, 5, 17, 22, 1, 'wall_wood');
  // The south entrance opens into the quarters; a central doorway joins them to the hall.
  paintRect(tiles, 15, 17, 3, 1, 'stone_floor');
  tiles[12][5] = 'stone_floor'; tiles[12][26] = 'stone_floor'; tiles[0][16] = 'portal';
  return { id: 'palace', name: 'Palace & Council Hall', width: w, height: h, isIndoor: true, tiles,
    portals: [{ x: 16, y: 0, targetZone: 'plaza', targetX: 8, targetY: 21, label: 'Return to Plaza Mayor' }],
    stations: [
      { id: 'palace_decrees', x: 16, y: 10, kind: 'noble_desk', label: 'Council Decree Table' },
      { id: 'palace_archive', x: 8, y: 15, kind: 'bard_stage', label: 'Royal Archive & Chronicle Gallery' },
      { id: 'palace_edicts', x: 24, y: 15, kind: 'notice_board', label: 'Civic Edicts & Petitions' },
    ] };
}

function buildBarracks(): ZoneMap {
  const w = 32, h = 24;
  const tiles = createGrid(w, h, 'wood_floor');
  paintRect(tiles, 0, 0, w, 1, 'wall_stone'); paintRect(tiles, 0, h - 1, w, 1, 'wall_stone');
  paintRect(tiles, 0, 0, 1, h, 'wall_stone'); paintRect(tiles, w - 1, 0, 1, h, 'wall_stone');
  paintRect(tiles, 4, 4, 24, 2, 'cobble'); paintRect(tiles, 4, 8, 24, 1, 'wall_wood');
  paintRect(tiles, 4, 8, 1, 10, 'wall_wood'); paintRect(tiles, 27, 8, 1, 10, 'wall_wood');
  paintRect(tiles, 4, 17, 24, 1, 'wall_wood');
  // Keep the southern spawn/quarters connected to the drill hall.
  paintRect(tiles, 15, 17, 3, 1, 'wood_floor');
  tiles[12][4] = 'wood_floor'; tiles[12][27] = 'wood_floor'; tiles[0][15] = 'portal';
  return { id: 'barracks', name: 'Garrison Barracks', width: w, height: h, isIndoor: true, tiles,
    portals: [{ x: 15, y: 0, targetZone: 'plaza', targetX: 27, targetY: 21, label: 'Return to Plaza Mayor' }],
    stations: [
      { id: 'barracks_drill', x: 16, y: 11, kind: 'training_yard', label: 'Training Yard & Squad Drills' },
      { id: 'barracks_supply', x: 8, y: 16, kind: 'army_banner', label: 'Quartermaster Supply Banner' },
      { id: 'barracks_orders', x: 24, y: 16, kind: 'notice_board', label: 'Patrol & Battle Orders' },
      { id: 'barracks_bed', x: 8, y: 5, kind: 'bed', label: 'Garrison Bunk' },
    ] };
}

function buildDeepMine(): ZoneMap {
  const w = 36, h = 28;
  const tiles = createGrid(w, h, 'stone_floor');
  paintRect(tiles, 0, 0, w, 1, 'mountain'); paintRect(tiles, 0, h - 1, w, 1, 'mountain');
  paintRect(tiles, 0, 0, 1, h, 'mountain'); paintRect(tiles, w - 1, 0, 1, h, 'mountain');
  paintRect(tiles, 13, 1, 8, 12, 'abyss_rock'); paintRect(tiles, 15, 12, 4, 11, 'path');
  paintRect(tiles, 4, 5, 5, 5, 'mountain'); paintRect(tiles, 26, 5, 5, 5, 'mountain');
  paintRect(tiles, 5, 18, 7, 3, 'abyss_rock'); paintRect(tiles, 24, 18, 7, 3, 'abyss_rock');
  paintRect(tiles, 15, h - 1, 4, 1, 'portal'); tiles[27][17] = 'portal'; tiles[23][17] = 'path';
  return { id: 'deep_mine', name: 'Abyssal Lower Depths', width: w, height: h, isIndoor: true, tiles,
    portals: [{ x: 17, y: 27, targetZone: 'mine_5', targetX: 25, targetY: 18, label: 'Ascend the Long Stair' }],
    stations: [
      { id: 'deep_mine_seal', x: 18, y: 14, kind: 'abyss_seal', label: 'Primordial Rift Seal' },
      { id: 'deep_mine_haul', x: 8, y: 22, kind: 'shipping_bin', label: 'Lower Shaft Ore Lift' },
    ] };
}

function buildBattlefield(): ZoneMap {
  const w = 40, h = 28;
  const tiles = createGrid(w, h, 'soil');
  paintRect(tiles, 0, 0, w, 1, 'wall_wood'); paintRect(tiles, 0, h - 1, w, 1, 'wall_wood');
  paintRect(tiles, w - 1, 0, 1, h, 'wall_wood'); paintRect(tiles, 0, 0, 1, h, 'wall_wood');
  paintRect(tiles, 1, 12, 12, 3, 'path'); paintRect(tiles, 12, 9, 5, 9, 'abyss_rock');
  paintRect(tiles, 17, 12, 11, 3, 'path'); paintRect(tiles, 28, 5, 3, 18, 'abyss_rock');
  paintRect(tiles, 31, 12, 8, 3, 'path'); tiles[12][0] = 'portal';
  return { id: 'battlefield', name: 'Frontier Battlefield', width: w, height: h, isIndoor: false, tiles,
    portals: [{ x: 0, y: 12, targetZone: 'forest', targetX: 32, targetY: 12, label: 'Fall Back to Old Forest' }],
    stations: [
      { id: 'battlefield_gate', x: 35, y: 13, kind: 'demon_gate', label: 'Malakor’s Frontier Gate' },
      { id: 'battlefield_banner', x: 4, y: 18, kind: 'army_banner', label: 'Forward Command Banner' },
      { id: 'battlefield_orders', x: 8, y: 6, kind: 'notice_board', label: 'Frontline Dispatch Board' },
    ] };
}

export const WORLD_MAPS: Record<ZoneId, ZoneMap> = {
  plaza: buildPlaza(),
  smithy: buildSmithy(),
  farm: buildFarm(),
  tavern: buildTavern(),
  market: buildMarket(),
  forest: buildForest(),
  mine: buildMine(),
  mine_2: buildMineFloor2(),
  mine_3: buildMineFloor3(),
  mine_4: buildMineFloor4(),
  mine_5: buildMineFloor5(),
  tower: buildTower(),
  deep_mine: buildDeepMine(),
  palace: buildPalace(),
  barracks: buildBarracks(),
  battlefield: buildBattlefield(),
  harbor: buildHarbor(),
};

export interface WorldMapPosition {
  x: number;
  y: number;
  label: string;
}

/** Authored geographic placement for existing zones (0–100 coordinate space). */
export const WORLD_MAP_POSITIONS: Record<ZoneId, WorldMapPosition> = {
  mine: { x: 22, y: 12, label: 'Northern Ridge' },
  mine_2: { x: 22, y: 25, label: 'Collapsed Galleries' },
  mine_3: { x: 22, y: 38, label: 'Flooded Drift' },
  mine_4: { x: 22, y: 51, label: 'Gas-Lit Crossroads' },
  mine_5: { x: 22, y: 64, label: 'The Long Stair' },
  deep_mine: { x: 22, y: 77, label: 'Abyssal Depths' },
  farm: { x: 47, y: 12, label: 'Northern Valley' },
  tower: { x: 81, y: 12, label: 'Eastern Peaks' },
  smithy: { x: 8, y: 57, label: 'Western Ward' },
  plaza: { x: 47, y: 51, label: 'Village Center' },
  forest: { x: 76, y: 51, label: 'Old Forest' },
  battlefield: { x: 92, y: 51, label: 'Frontier' },
  palace: { x: 37, y: 63, label: 'Civic Hall' },
  harbor: { x: 47, y: 74, label: 'Southern Coast' },
  barracks: { x: 60, y: 63, label: 'Garrison' },
  tavern: { x: 36, y: 40, label: 'Plaza Interior' },
  market: { x: 60, y: 40, label: 'Plaza Interior' },
};

/**
 * Shared map canvas and destination-card geometry. The journal renders cards at
 * these pixel sizes and the layout test uses the same numbers to prove that no
 * two labels overlap and every card stays inside the map.
 */
export const WORLD_MAP_LAYOUT = {
  width: 840,
  height: 540,
  cardWidth: 112,
  cardHeight: 52,
} as const;

export interface WorldMapRoute {
  from: ZoneId;
  to: ZoneId;
}

export type WorldMapDiscovery = 'discovered' | 'rumored' | 'unknown';

/** A destination is a rumor only when it is directly connected to a discovered zone. */
export function getWorldMapDiscovery(zone: ZoneId, discoveredZones: ZoneId[]): WorldMapDiscovery {
  if (discoveredZones.includes(zone)) return 'discovered';
  const hasDiscoveredNeighbor = getWorldMapRoutes().some(
    ({ from, to }) => (from === zone && discoveredZones.includes(to)) || (to === zone && discoveredZones.includes(from))
  );
  return hasDiscoveredNeighbor ? 'rumored' : 'unknown';
}

/** Portal edges become visible once either endpoint is charted, revealing only adjacent rumors. */
export function getVisibleWorldMapRoutes(discoveredZones: ZoneId[]): WorldMapRoute[] {
  return getWorldMapRoutes().filter(
    ({ from, to }) => discoveredZones.includes(from) || discoveredZones.includes(to)
  );
}

/** One undirected map edge for each real portal connection, including one-way portals. */
export function getWorldMapRoutes(): WorldMapRoute[] {
  const routes = new Map<string, WorldMapRoute>();
  for (const [source, map] of Object.entries(WORLD_MAPS) as Array<[ZoneId, ZoneMap]>) {
    for (const portal of map.portals) {
      const [from, to] = [source, portal.targetZone].sort() as [ZoneId, ZoneId];
      routes.set(`${from}:${to}`, { from, to });
    }
  }
  return [...routes.values()];
}

export function createInitialDestructibles(): DestructibleNode[] {
  const nodes: DestructibleNode[] = [];
  let id = 1;

  // Old Forest trees & herbs
  const forestTrees: Array<[number, number, DestructibleNode['kind'], number]> = [
    [5, 4, 'tree_young', 30],
    [8, 6, 'tree_young', 30],
    [12, 4, 'tree_mature', 55],
    [15, 7, 'tree_mature', 55],
    [24, 5, 'tree_mature', 55],
    [28, 6, 'tree_ancient', 95],
    [30, 16, 'tree_ancient', 95],
    [26, 18, 'tree_mature', 55],
    [7, 16, 'tree_young', 30],
    [11, 15, 'tree_young', 30],
    [10, 8, 'herb_wild', 15],
    [23, 8, 'herb_wild', 15],
    [14, 16, 'herb_wild', 15],
    [29, 9, 'herb_wild', 15],
    [25, 13, 'barricade', 45],
  ];
  for (const [x, y, kind, hp] of forestTrees) {
    nodes.push({
      id: `node_${id++}`,
      zone: 'forest',
      x,
      y,
      kind,
      hp,
      maxHp: hp,
      sweetSpotAngle: (id * 0.27) % 1,
      respawnDay: 0,
      hitFlash: 0,
    });
  }

  // Abyssal Mine ore veins
  const mineNodes: Array<[number, number, DestructibleNode['kind'], number]> = [
    [4, 9, 'ore_iron', 40],
    [5, 14, 'ore_iron', 40],
    [10, 17, 'ore_iron', 40],
    [24, 14, 'ore_iron', 40],
    [26, 10, 'ore_coal', 35],
    [11, 9, 'ore_coal', 35],
    [19, 10, 'ore_coal', 35],
    [10, 3, 'ore_abyssal', 85],
    [21, 3, 'ore_abyssal', 85],
    [15, 6, 'ore_abyssal', 85],
    [7, 18, 'crate', 20],
  ];
  for (const [x, y, kind, hp] of mineNodes) {
    nodes.push({
      id: `node_${id++}`,
      zone: 'mine',
      x,
      y,
      kind,
      hp,
      maxHp: hp,
      sweetSpotAngle: (id * 0.31) % 1,
      respawnDay: 0,
      hitFlash: 0,
    });
  }

  // Tower Mana Crystals & Peak Herbs
  const towerNodes: Array<[number, number, DestructibleNode['kind'], number]> = [
    [10, 14, 'crystal_mana', 45],
    [6, 17, 'crystal_mana', 45],
    [22, 16, 'crystal_mana', 45],
    [8, 12, 'herb_wild', 15],
    [19, 18, 'herb_wild', 15],
  ];
  for (const [x, y, kind, hp] of towerNodes) {
    nodes.push({
      id: `node_${id++}`,
      zone: 'tower',
      x,
      y,
      kind,
      hp,
      maxHp: hp,
      sweetSpotAngle: (id * 0.23) % 1,
      respawnDay: 0,
      hitFlash: 0,
    });
  }

  // Smithy coal/crate stash & Plaza crates for Rogue
  nodes.push(
    { id: `node_${id++}`, zone: 'smithy', x: 24, y: 18, kind: 'crate', hp: 20, maxHp: 20, sweetSpotAngle: 0.5, respawnDay: 0, hitFlash: 0 },
    { id: `node_${id++}`, zone: 'plaza', x: 12, y: 18, kind: 'crate', hp: 20, maxHp: 20, sweetSpotAngle: 0.5, respawnDay: 0, hitFlash: 0 },
    { id: `node_${id++}`, zone: 'market', x: 26, y: 9, kind: 'crate', hp: 20, maxHp: 20, sweetSpotAngle: 0.5, respawnDay: 0, hitFlash: 0 }
  );

  // Regional salvage, lower-shaft ore, and battlefield fortifications.
  nodes.push(
    { id: `node_${id++}`, zone: 'harbor', x: 7, y: 14, kind: 'crate', hp: 20, maxHp: 20, sweetSpotAngle: 0.5, respawnDay: 0, hitFlash: 0 },
    { id: `node_${id++}`, zone: 'harbor', x: 27, y: 14, kind: 'crate', hp: 20, maxHp: 20, sweetSpotAngle: 0.5, respawnDay: 0, hitFlash: 0 },
    { id: `node_${id++}`, zone: 'deep_mine', x: 8, y: 14, kind: 'ore_abyssal', hp: 95, maxHp: 95, sweetSpotAngle: 0.23, respawnDay: 0, hitFlash: 0 },
    { id: `node_${id++}`, zone: 'deep_mine', x: 27, y: 14, kind: 'ore_abyssal', hp: 95, maxHp: 95, sweetSpotAngle: 0.61, respawnDay: 0, hitFlash: 0 },
    { id: `node_${id++}`, zone: 'deep_mine', x: 10, y: 21, kind: 'ore_coal', hp: 45, maxHp: 45, sweetSpotAngle: 0.34, respawnDay: 0, hitFlash: 0 },
    { id: `node_${id++}`, zone: 'deep_mine', x: 25, y: 21, kind: 'ore_iron', hp: 55, maxHp: 55, sweetSpotAngle: 0.47, respawnDay: 0, hitFlash: 0 },
    { id: `node_${id++}`, zone: 'battlefield', x: 7, y: 19, kind: 'barricade', hp: 55, maxHp: 55, sweetSpotAngle: 0.5, respawnDay: 0, hitFlash: 0 },
    { id: `node_${id++}`, zone: 'battlefield', x: 25, y: 7, kind: 'crate', hp: 20, maxHp: 20, sweetSpotAngle: 0.5, respawnDay: 0, hitFlash: 0 },
    { id: `node_${id++}`, zone: 'battlefield', x: 33, y: 19, kind: 'barricade', hp: 55, maxHp: 55, sweetSpotAngle: 0.5, respawnDay: 0, hitFlash: 0 }
  );

  // Deeper mine floors: ore identity changes with depth. Abyssal veins only
  // appear from the flooded drift downward, so depth gates the good loot.
  const floorNodes: Array<[ZoneId, number, number, DestructibleNode['kind'], number]> = [
    ['mine_2', 5, 7, 'ore_iron', 55],
    ['mine_2', 24, 7, 'ore_iron', 55],
    ['mine_2', 10, 14, 'ore_iron', 55],
    ['mine_2', 20, 10, 'ore_coal', 45],
    ['mine_2', 8, 19, 'ore_coal', 45],
    ['mine_3', 10, 4, 'ore_iron', 60],
    ['mine_3', 22, 5, 'ore_iron', 60],
    ['mine_3', 9, 21, 'ore_coal', 50],
    ['mine_3', 25, 22, 'ore_coal', 50],
    ['mine_3', 7, 20, 'ore_abyssal', 100],
    ['mine_4', 4, 11, 'ore_iron', 65],
    ['mine_4', 27, 12, 'ore_iron', 65],
    ['mine_4', 15, 4, 'ore_coal', 55],
    ['mine_4', 15, 19, 'ore_coal', 55],
    ['mine_4', 10, 11, 'ore_abyssal', 110],
    ['mine_5', 20, 6, 'ore_abyssal', 120],
    ['mine_5', 8, 15, 'ore_abyssal', 120],
    ['mine_5', 5, 8, 'ore_iron', 70],
    ['mine_5', 20, 21, 'ore_iron', 70],
  ];
  for (const [zone, x, y, kind, hp] of floorNodes) {
    nodes.push({
      id: `node_${id++}`,
      zone,
      x,
      y,
      kind,
      hp,
      maxHp: hp,
      sweetSpotAngle: (id * 0.29) % 1,
      respawnDay: 0,
      hitFlash: 0,
    });
  }

  return nodes;
}

export function createInitialCropPlots(): CropPlot[] {
  const plots: CropPlot[] = [];
  let idx = 1;
  // 4x3 fertile plots inside Family Farm soil patch
  for (let row = 4; row <= 8; row += 2) {
    for (let col = 6; col <= 24; col += 3) {
      const prePlanted = idx <= 3;
      plots.push({
        id: `plot_${idx++}`,
        zone: 'farm',
        x: col,
        y: row,
        cropType: prePlanted ? 'wheat' : null,
        stage: prePlanted ? 2 : 0,
        daysGrown: prePlanted ? 4 : 0,
        daysRequired: prePlanted ? 6 : 0,
        wateredToday: false,
      });
    }
  }
  return plots;
}

export function createInitialAmbientObjects(): AmbientObject[] {
  const specs: Array<{
    zone: ZoneId;
    kind: AmbientObjectKind;
    x: number;
    y: number;
    label: string;
    lit?: boolean;
    hidden?: boolean;
  }> = [
    // Plaza Mayor
    { zone: 'plaza', kind: 'street_lamp', x: 12, y: 9, label: 'Plaza Lantern', lit: true },
    { zone: 'plaza', kind: 'street_lamp', x: 19, y: 9, label: 'Plaza Lantern', lit: true },
    { zone: 'plaza', kind: 'street_lamp', x: 12, y: 16, label: 'Plaza Lantern', lit: true },
    { zone: 'plaza', kind: 'street_lamp', x: 19, y: 16, label: 'Plaza Lantern', lit: true },
    { zone: 'plaza', kind: 'prayer_banner', x: 11, y: 18, label: 'Town Hall Banner' },
    { zone: 'plaza', kind: 'prayer_banner', x: 24, y: 18, label: 'Garrison War Banner' },
    { zone: 'plaza', kind: 'swaying_tree', x: 3, y: 10, label: 'Plaza Elm Tree' },
    { zone: 'plaza', kind: 'swaying_tree', x: 32, y: 10, label: 'East Gate Oak' },
    { zone: 'plaza', kind: 'flower_patch', x: 14, y: 7, label: 'Courtyard Wildflowers' },
    { zone: 'plaza', kind: 'flower_patch', x: 21, y: 19, label: 'Harbor Blossoms' },

    // Master's Smithy
    { zone: 'smithy', kind: 'forge_brazier', x: 6, y: 13, label: 'Ember Brazier', lit: true },
    { zone: 'smithy', kind: 'forge_brazier', x: 15, y: 8, label: 'Quench Brazier', lit: true },
    { zone: 'smithy', kind: 'swaying_tree', x: 23, y: 5, label: 'Smithy Maple' },
    { zone: 'smithy', kind: 'swaying_tree', x: 25, y: 16, label: 'Courtyard Ash Tree' },

    // Family Farmstead
    { zone: 'farm', kind: 'swaying_tree', x: 4, y: 19, label: 'Orchard Apple Tree' },
    { zone: 'farm', kind: 'swaying_tree', x: 28, y: 11, label: 'Farmstead Willow' },
    { zone: 'farm', kind: 'flower_patch', x: 11, y: 12, label: 'Sunpetal Clump' },
    { zone: 'farm', kind: 'flower_patch', x: 19, y: 12, label: 'Clover Patch' },
    { zone: 'farm', kind: 'wind_chime', x: 20, y: 16, label: 'Porch Wind Chimes' },

    // Tavern
    { zone: 'tavern', kind: 'street_lamp', x: 8, y: 6, label: 'Tavern Brass Lamp', lit: true },
    { zone: 'tavern', kind: 'street_lamp', x: 21, y: 6, label: 'Hearthside Lamp', lit: true },
    { zone: 'tavern', kind: 'wind_chime', x: 8, y: 15, label: 'Bardic Stage Chimes' },

    // Market
    { zone: 'market', kind: 'street_lamp', x: 10, y: 8, label: 'Market Stall Lantern', lit: true },
    { zone: 'market', kind: 'street_lamp', x: 19, y: 8, label: 'Merchant Lantern', lit: true },
    { zone: 'market', kind: 'flower_patch', x: 4, y: 11, label: 'Apothecary Herb Planter' },
    { zone: 'market', kind: 'flower_patch', x: 25, y: 11, label: 'Dye Blossom Box' },

    // Old Forest
    { zone: 'forest', kind: 'swaying_tree', x: 6, y: 9, label: 'Whispering Pine' },
    { zone: 'forest', kind: 'swaying_tree', x: 15, y: 15, label: 'Mossy Elder Tree' },
    { zone: 'forest', kind: 'swaying_tree', x: 22, y: 7, label: 'Spiritwood Canopy' },
    { zone: 'forest', kind: 'swaying_tree', x: 27, y: 15, label: 'Frontier Oak' },
    { zone: 'forest', kind: 'prayer_banner', x: 26, y: 10, label: 'Frontier Ward Pennant' },
    { zone: 'forest', kind: 'wind_chime', x: 17, y: 17, label: 'Riverside Reed Chimes' },
    { zone: 'forest', kind: 'ley_fissure', x: 12, y: 10, label: 'Fractured Ley Fissure', hidden: true },

    // Abyssal Mine
    { zone: 'mine', kind: 'forge_brazier', x: 14, y: 19, label: 'Shaft Torch Brazier', lit: true },
    { zone: 'mine', kind: 'forge_brazier', x: 12, y: 11, label: 'Deep Seam Lamp', lit: true },
    { zone: 'mine', kind: 'forge_brazier', x: 20, y: 11, label: 'East Drift Brazier', lit: true },
    { zone: 'mine', kind: 'mana_obelisk', x: 16, y: 7, label: 'Resonant Crystal Pillar' },
    { zone: 'mine', kind: 'rune_ward', x: 22, y: 7, label: 'Sealed Rune Ward' },

    // Southern Harbor: working lights and tide signals along the open coast.
    { zone: 'harbor', kind: 'street_lamp', x: 8, y: 9, label: 'Harbor Lantern', lit: true },
    { zone: 'harbor', kind: 'wind_chime', x: 18, y: 18, label: 'Outer Shoals Tide Chimes' },
    { zone: 'harbor', kind: 'prayer_banner', x: 26, y: 11, label: 'Sailors’ Safe-Return Banner' },

    // Civic, military, and frontier districts.
    { zone: 'palace', kind: 'street_lamp', x: 8, y: 5, label: 'Council Hall Sconce', lit: true },
    { zone: 'palace', kind: 'prayer_banner', x: 23, y: 5, label: 'Walls of Hope Standard' },
    { zone: 'barracks', kind: 'forge_brazier', x: 8, y: 6, label: 'Garrison Brazier', lit: true },
    { zone: 'barracks', kind: 'prayer_banner', x: 24, y: 6, label: 'Muster Pennant' },
    { zone: 'deep_mine', kind: 'forge_brazier', x: 17, y: 17, label: 'Lower Shaft Beacon', lit: true },
    { zone: 'mine_2', kind: 'forge_brazier', x: 15, y: 12, label: 'Gutter Lamp', lit: true },
    { zone: 'mine_3', kind: 'forge_brazier', x: 16, y: 14, label: 'Pump-Station Lantern', lit: true },
    { zone: 'mine_4', kind: 'mana_obelisk', x: 15, y: 12, label: 'Vent Shrine Crystal' },
    { zone: 'mine_5', kind: 'forge_brazier', x: 24, y: 18, label: 'Stairhead Brazier', lit: true },
    { zone: 'deep_mine', kind: 'mana_obelisk', x: 28, y: 8, label: 'Abyssal Resonance Crystal' },
    { zone: 'battlefield', kind: 'prayer_banner', x: 5, y: 10, label: 'Forward Garrison Standard' },
    { zone: 'battlefield', kind: 'street_lamp', x: 9, y: 20, label: 'Field Hospital Lantern', lit: true },

    // Wizard Tower & Peaks
    { zone: 'tower', kind: 'mana_obelisk', x: 16, y: 8, label: 'Arcane Ley Obelisk' },
    { zone: 'tower', kind: 'mana_obelisk', x: 23, y: 11, label: 'Sanctum Conduit' },
    { zone: 'tower', kind: 'prayer_banner', x: 10, y: 6, label: 'Cultivator Silk Banner' },
    { zone: 'tower', kind: 'prayer_banner', x: 5, y: 8, label: 'Summit Wind Banner' },
  ];

  return specs.map((s, idx) => ({
    id: `amb_${idx + 1}`,
    zone: s.zone,
    kind: s.kind,
    x: s.x,
    y: s.y,
    label: s.label,
    lit: s.lit ?? true,
    energy: 0.15,
    resonanceTimer: 0,
    resonanceTone: '#fbbf24',
    cooldownHours: 0,
    hidden: s.hidden,
  }));
}

