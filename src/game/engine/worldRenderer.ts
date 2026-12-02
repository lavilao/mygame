import { getTownEventForDay } from '../data/calendarEvents';
import { isMineDungeonZone } from '../data/dungeons';
import { getNPCDef, isOpportunityMatch, resolveNPCScheduleEntry } from '../data/npcs';
import { evaluateNPCStoryStep } from '../data/npcStoryArcs';
import { getProfessionById } from '../data/professions';
import {
  AmbientObject,
  CropPlot,
  DashGhost,
  DestructibleNode,
  EnemyEntity,
  FloatingText,
  NPCRuntimeState,
  Particle,
  PlayerRuntimeState,
  ProjectileEntity,
  TileKind,
  WorldLootDrop,
  WorldRuntimeState,
  ZoneId,
  ZoneMap,
} from '../types';
import {
  drawDetailedEnemy,
  drawDetailedNPC,
  drawProfessionCharacter,
} from './spriteRenderer';

export const TILE_SIZE = 42;

const TILE_PALETTE: Record<TileKind, { base: string; alt: string; ascii: string; asciiFg: string }> = {
  grass: { base: '#34613b', alt: '#3b6b42', ascii: '.', asciiFg: '#4ade80' },
  path: { base: '#9e7c56', alt: '#91704c', ascii: ',', asciiFg: '#d6b68c' },
  cobble: { base: '#5f6775', alt: '#545c69', ascii: ':', asciiFg: '#94a3b8' },
  wood_floor: { base: '#7a4f30', alt: '#6b4428', ascii: '=', asciiFg: '#d97706' },
  stone_floor: { base: '#494f5c', alt: '#404552', ascii: '.', asciiFg: '#9ca3af' },
  water: { base: '#1e6699', alt: '#2474ab', ascii: '~', asciiFg: '#38bdf8' },
  deep_water: { base: '#15486e', alt: '#19517a', ascii: '≈', asciiFg: '#0284c7' },
  soil: { base: '#543726', alt: '#5e3e2b', ascii: '▓', asciiFg: '#a16207' },
  wall_stone: { base: '#383e4a', alt: '#2f343f', ascii: '║', asciiFg: '#94a3b8' },
  wall_wood: { base: '#593821', alt: '#4a2e1a', ascii: '#', asciiFg: '#b45309' },
  roof: { base: '#8c312b', alt: '#7a2923', ascii: '^', asciiFg: '#f87171' },
  mountain: { base: '#434854', alt: '#373b46', ascii: '▲', asciiFg: '#cbd5e1' },
  bridge: { base: '#99683b', alt: '#865a31', ascii: '≡', asciiFg: '#fbbf24' },
  abyss_rock: { base: '#2c1730', alt: '#3b1e3f', ascii: '▒', asciiFg: '#e879f9' },
  portal: { base: '#4c5f47', alt: '#64855d', ascii: '+', asciiFg: '#fde047' },
};

export interface RenderContextData {
  map: ZoneMap;
  world: WorldRuntimeState;
  player: PlayerRuntimeState;
  npcs: NPCRuntimeState[];
  destructibles: DestructibleNode[];
  crops: CropPlot[];
  ambientObjects: AmbientObject[];
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  lootDrops: WorldLootDrop[];
  dashGhosts: DashGhost[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  camX: number;
  camY: number;
  shakeX: number;
  shakeY: number;
  timeSec: number;
  visualHour?: number;
  comboCount: number;
  nearbyLabel: string | null;
}

function tileHash(row: number, col: number): number {
  let h = (row * 73856093) ^ (col * 19349663);
  h = ((h >> 16) ^ h) * 0x45d9f3b;
  h = ((h >> 16) ^ h) * 0x45d9f3b;
  return ((h >> 16) ^ h) >>> 0;
}

export function renderGameWorld(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  data: RenderContextData
) {
  const { map, world, player, timeSec } = data;
  const ascii = player.asciiVision;

  ctx.save();
  ctx.fillStyle = '#090b0f';
  ctx.fillRect(0, 0, width, height);

  const offsetX = Math.floor(width / 2 - data.camX + data.shakeX);
  const offsetY = Math.floor(height / 2 - data.camY + data.shakeY);
  ctx.translate(offsetX, offsetY);

  const startCol = Math.max(0, Math.floor((data.camX - width / 2) / TILE_SIZE) - 1);
  const endCol = Math.min(map.width - 1, Math.ceil((data.camX + width / 2) / TILE_SIZE) + 1);
  const startRow = Math.max(0, Math.floor((data.camY - height / 2) / TILE_SIZE) - 1);
  const endRow = Math.min(map.height - 1, Math.ceil((data.camY + height / 2) / TILE_SIZE) + 1);

  if (ascii) {
    ctx.font = 'bold 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
  }

  const lightSources: Array<{ x: number; y: number; r: number; color: string }> = [];

  // 1. Rich Textured Tiles
  for (let row = startRow; row <= endRow; row++) {
    for (let col = startCol; col <= endCol; col++) {
      const tile = map.tiles[row][col];
      const px = col * TILE_SIZE;
      const py = row * TILE_SIZE;
      const pal = TILE_PALETTE[tile];

      if (ascii) {
        ctx.fillStyle = '#0c0f14';
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = pal.asciiFg;
        ctx.fillText(pal.ascii, px + TILE_SIZE / 2, py + TILE_SIZE / 2);
        continue;
      }

      const h = tileHash(row, col);
      const checker = (row + col) % 2 === 0;
      ctx.fillStyle = checker ? pal.base : pal.alt;

      if (tile === 'grass' && world.phase >= 2) {
        if (world.phase === 2) {
          ctx.fillStyle = checker ? '#3a6239' : '#416c40';
        } else if (world.phase === 3) {
          ctx.fillStyle = checker ? '#4b5932' : '#556438';
        } else {
          ctx.fillStyle = checker ? '#3c3429' : '#332c22';
        }
      }

      ctx.fillRect(px, py, TILE_SIZE + 0.6, TILE_SIZE + 0.6);
      drawTileDetails(ctx, map, tile, row, col, px, py, h, world.phase, timeSec);

      if (tile === 'portal') {
        lightSources.push({
          x: px + TILE_SIZE / 2,
          y: py + TILE_SIZE / 2,
          r: 68,
          color: 'rgba(253, 224, 71, 0.25)',
        });
      }
    }
  }

  // 2. Environmental Landmarks & Cozy Props (Market Awnings, Street Lanterns, Inn Tables)
  if (!ascii) {
    drawZoneProps(ctx, map.id, timeSec, lightSources);
  }

  // 3. Crop Plots
  for (const plot of data.crops) {
    if (plot.zone !== map.id) continue;
    const px = plot.x * TILE_SIZE;
    const py = plot.y * TILE_SIZE;

    if (ascii) {
      ctx.fillStyle = plot.wateredToday ? '#38bdf8' : '#a16207';
      const sym = !plot.cropType ? '_' : plot.stage >= 3 ? '*' : plot.stage === 2 ? 'v' : '.';
      ctx.fillText(sym, px + TILE_SIZE / 2, py + TILE_SIZE / 2);
      continue;
    }

    // Furrowed garden bed
    ctx.fillStyle = plot.wateredToday ? '#2d1a10' : '#4e3121';
    ctx.beginPath();
    ctx.roundRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4, 4);
    ctx.fill();
    ctx.fillStyle = plot.wateredToday ? 'rgba(56, 189, 248, 0.14)' : 'rgba(0,0,0,0.22)';
    for (let fy = 9; fy <= 31; fy += 10) {
      ctx.fillRect(px + 6, py + fy, TILE_SIZE - 12, 3);
    }

    if (plot.cropType) {
      drawCropPlant(ctx, plot.cropType, plot.stage, px, py, timeSec);
    }
  }

  // 4. Interactive Stations
  for (const st of map.stations) {
    const px = st.x * TILE_SIZE;
    const py = st.y * TILE_SIZE;

    if (ascii) {
      const sym =
        st.kind === 'anvil' ? '∩' :
        st.kind === 'furnace' || st.kind === 'hearth' ? '&' :
        st.kind === 'demon_gate' ? 'Ω' :
        st.kind === 'abyss_seal' ? 'Θ' :
        st.kind === 'forest_shrine' ? '♣' :
        st.kind === 'rune_altar' ? '⬡' :
        st.kind === 'meditation_shrine' ? '◈' :
        st.kind === 'bed' ? 'B' : '¤';
      ctx.fillStyle =
        st.kind === 'demon_gate' ? '#f43f5e' :
        st.kind === 'abyss_seal' ? '#a855f7' :
        st.kind === 'forest_shrine' ? '#34d399' : '#fbbf24';
      ctx.fillText(sym, px + TILE_SIZE / 2, py + TILE_SIZE / 2);
      continue;
    }

    drawStation(ctx, st.kind, px, py, timeSec, lightSources);
  }

  // 5. Destructibles
  for (const node of data.destructibles) {
    if (node.zone !== map.id || node.respawnDay !== 0) continue;
    const px = node.x * TILE_SIZE;
    const py = node.y * TILE_SIZE;

    if (ascii) {
      const sym =
        node.kind.startsWith('tree') ? 'T' :
        node.kind.startsWith('ore') ? '♦' :
        node.kind === 'herb_wild' ? '♣' :
        node.kind === 'crystal_mana' ? '✦' :
        node.kind === 'barricade' ? 'X' : '□';
      ctx.fillStyle =
        node.kind === 'tree_ancient' ? '#34d399' :
        node.kind.startsWith('tree') ? '#22c55e' :
        node.kind === 'ore_abyssal' ? '#c084fc' :
        node.kind === 'crystal_mana' ? '#60a5fa' : '#d4d4d8';
      ctx.fillText(sym, px + TILE_SIZE / 2, py + TILE_SIZE / 2);
      continue;
    }

    drawDestructible(ctx, node, px, py, timeSec, lightSources);

    // Visual Sweet-Spot timing ring when standing near harvestable resource!
    if (Math.hypot(node.x - player.x, node.y - player.y) < 2.2) {
      const ncx = px + TILE_SIZE / 2;
      const ncy = py + TILE_SIZE / 2;
      const phase = (timeSec * 1.4) % 1;
      const isSweet = Math.abs(phase - node.sweetSpotAngle) < 0.24;
      ctx.save();
      ctx.strokeStyle = isSweet ? 'rgba(253, 224, 71, 0.95)' : 'rgba(226, 232, 240, 0.35)';
      ctx.lineWidth = isSweet ? 3 : 1.5;
      ctx.beginPath();
      ctx.arc(ncx, ncy + 3, 21, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating sweet-spot indicator dot
      const dotAng = phase * Math.PI * 2 - Math.PI / 2;
      const targetAng = node.sweetSpotAngle * Math.PI * 2 - Math.PI / 2;
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ncx, ncy + 3, 21, targetAng - 0.5, targetAng + 0.5);
      ctx.stroke();

      ctx.fillStyle = isSweet ? '#fef08a' : '#f8fafc';
      ctx.beginPath();
      ctx.arc(ncx + Math.cos(dotAng) * 21, ncy + 3 + Math.sin(dotAng) * 21, isSweet ? 4 : 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 5b. Interactive Ambient Objects (Lamps, Braziers, Swaying Trees, Chimes, Banners, Obelisks, Flowers)
  for (const obj of data.ambientObjects) {
    if (obj.zone !== map.id) continue;
    if (obj.hidden && player.revealTimer <= 0 && player.skills.arcana.level < 2) continue;
    const px = obj.x * TILE_SIZE;
    const py = obj.y * TILE_SIZE;

    if (ascii) {
      const sym =
        obj.kind === 'street_lamp' || obj.kind === 'forge_brazier' ? (obj.lit ? '¡' : 'i') :
        obj.kind === 'swaying_tree' ? '♣' :
        obj.kind === 'wind_chime' ? '♪' :
        obj.kind === 'prayer_banner' ? '⚑' :
        obj.kind === 'mana_obelisk' ? '◊' :
        obj.kind === 'ley_fissure' ? '≈' :
        obj.kind === 'rune_ward' ? '⌂' : '*';
      ctx.fillStyle = obj.resonanceTimer > 0 ? obj.resonanceTone : obj.lit ? '#fde047' : '#64748b';
      ctx.fillText(sym, px + TILE_SIZE / 2, py + TILE_SIZE / 2);
      continue;
    }

    drawAmbientObject(ctx, obj, player, px, py, timeSec, world.phase, lightSources);
  }

  // 6. NPCs (using distinct class sprites!)
  for (const npc of data.npcs) {
    if (npc.zone !== map.id || npc.status === 'dead') continue;
    const def = getNPCDef(npc.id);
    const px = npc.x * TILE_SIZE;
    const py = npc.y * TILE_SIZE;

    if (ascii) {
      ctx.fillStyle = def.color;
      ctx.fillText('N', px + TILE_SIZE / 2, py + TILE_SIZE / 2);
    } else {
      drawDetailedNPC(
        ctx,
        npc.id,
        px + TILE_SIZE / 2,
        py + TILE_SIZE / 2,
        npc.facing,
        npc.walkFrame,
        timeSec,
        npc.status === 'sick'
      );

      // Sleeping villagers are visibly in bed, not standing at a workstation.
      if (npc.asleep) {
        const bx = px + 4;
        const by = py + 16;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.beginPath();
        ctx.roundRect(bx - 1, by - 1, TILE_SIZE - 6, 20, 7);
        ctx.fill();
        ctx.fillStyle = def.color;
        ctx.beginPath();
        ctx.roundRect(bx, by, TILE_SIZE - 8, 18, 6);
        ctx.fill();
        // Head on a pillow so the blanket reads as a bed at a glance.
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.roundRect(bx + 2, by + 2, 10, 8, 3);
        ctx.fill();
        const zz = Math.sin(timeSec * 2.2 + px * 0.1) * 2;
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#93c5fd';
        ctx.fillText('z z', px + TILE_SIZE / 2 + 6, py - 4 + zz);
      }

      ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      const nameW = ctx.measureText(def.name).width + 12;
      ctx.fillStyle = npc.status === 'sick'
        ? 'rgba(88, 28, 135, 0.88)'
        : npc.asleep
          ? 'rgba(30, 41, 90, 0.72)'
          : 'rgba(10, 14, 20, 0.78)';
      ctx.beginPath();
      ctx.roundRect(px + TILE_SIZE / 2 - nameW / 2, py - 24, nameW, 15, 4);
      ctx.fill();
      ctx.fillStyle = npc.status === 'sick' ? '#e9d5ff' : npc.asleep ? '#bfdbfe' : '#f8fafc';
      ctx.fillText(def.name, px + TILE_SIZE / 2, py - 13);

      // Live schedule opportunity star, plague treat marker, or quest turn-in marker
      const activeEv = getTownEventForDay(world.day, world.phase);
      const sched = resolveNPCScheduleEntry(
        npc.id,
        world.hour,
        world.phase,
        world.weather,
        activeEv.type,
        world.incursionEnemiesRemaining > 0
      );
      const opp = sched.entry.opportunity;
      const oppKey = opp ? `${world.day}_${opp.id}` : '';
      const hasOpp =
        Boolean(opp) &&
        opp !== undefined &&
        isOpportunityMatch(opp, player.professionId) &&
        !(world.claimedOpportunityKeys || []).includes(oppKey);
      const storyEval = evaluateNPCStoryStep(npc, player, world, data.npcs);
      const hasQuestTurnIn = !npc.questCompleted && storyEval.requirementMet;

      if (npc.asleep) {
        // No quest or opportunity markers over a dark window.
      } else if (npc.reaction && npc.reaction !== 'calm') {
        const markerY = py - 35 + Math.sin(timeSec * 6 + px) * 2.5;
        const markerX = px + TILE_SIZE / 2;
        const icon = npc.reaction === 'guard' ? '⚔' : npc.reaction === 'heal' ? '✚' : '!';
        const color = npc.reaction === 'guard' ? '#f87171' : npc.reaction === 'heal' ? '#4ade80' : '#fbbf24';
        ctx.font = 'bold 14px "JetBrains Mono", monospace';
        ctx.fillStyle = '#090b0f';
        ctx.fillText(icon, markerX + 1, markerY + 1);
        ctx.fillStyle = color;
        ctx.fillText(icon, markerX, markerY);
      } else if (npc.status === 'sick') {
        const markerY = py - 35 + Math.sin(timeSec * 5 + px) * 2.5;
        const markerX = px + TILE_SIZE / 2;
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        ctx.fillStyle = '#090b0f';
        ctx.fillText('✚ PLAGUE', markerX + 1, markerY + 1);
        ctx.fillStyle = '#c084fc';
        ctx.fillText('✚ PLAGUE', markerX, markerY);
      } else if (hasQuestTurnIn || hasOpp) {
        const markerY = py - 35 + Math.sin(timeSec * 5 + px) * 2.5;
        const markerX = px + TILE_SIZE / 2;
        ctx.font = 'bold 12px "JetBrains Mono", monospace';
        ctx.fillStyle = '#090b0f';
        ctx.fillText(hasQuestTurnIn ? '!' : '★', markerX + 1, markerY + 1);
        ctx.fillStyle = hasQuestTurnIn ? '#fbbf24' : '#34d399';
        ctx.fillText(hasQuestTurnIn ? '!' : '★', markerX, markerY);
      }
    }

    if (npc.speechBubble && npc.speechTimer > 0) {
      ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      const bw = Math.min(200, ctx.measureText(npc.speechBubble).width + 14);
      ctx.fillStyle = 'rgba(248, 245, 236, 0.96)';
      ctx.beginPath();
      ctx.roundRect(px + TILE_SIZE / 2 - bw / 2, py - 54, bw, 19, 5);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.fillText(npc.speechBubble.slice(0, 32), px + TILE_SIZE / 2, py - 41);
    }
  }

  // 7. Enemies
  for (const enemy of data.enemies) {
    if (enemy.zone !== map.id || enemy.hp <= 0) continue;
    const px = enemy.x * TILE_SIZE + TILE_SIZE / 2;
    const py = enemy.y * TILE_SIZE + TILE_SIZE / 2;

    if (ascii) {
      ctx.fillStyle = enemy.hitFlash > 0 ? '#ffffff' : enemy.color;
      const char = enemy.kind === 'demon_king' ? 'K' : enemy.kind === 'demon_vanguard' ? 'D' : 'd';
      ctx.fillText(char, px, py);
    } else {
      drawDetailedEnemy(ctx, enemy, px, py, timeSec);
    }
  }

  // 7b. Magnetic Ground Loot Drops
  for (const drop of data.lootDrops) {
    if (drop.zone !== map.id) continue;
    const lx = drop.x * TILE_SIZE + TILE_SIZE / 2;
    const ly = drop.y * TILE_SIZE + TILE_SIZE / 2 - drop.zOffset;
    if (ascii) {
      ctx.fillStyle = drop.color;
      ctx.fillText(drop.kind === 'gold' ? '$' : '*', lx, ly);
      continue;
    }
    const pulse = 0.75 + Math.sin(timeSec * 6 + drop.id) * 0.25;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(lx, drop.y * TILE_SIZE + TILE_SIZE / 2 + 8, 6, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = drop.color;
    ctx.globalAlpha = 0.28 * pulse;
    ctx.beginPath();
    ctx.arc(lx, ly, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = drop.color;
    ctx.beginPath();
    if (drop.kind === 'gold') {
      ctx.arc(lx, ly, 5.2, 0, Math.PI * 2);
    } else {
      ctx.moveTo(lx, ly - 6);
      ctx.lineTo(lx + 5, ly);
      ctx.lineTo(lx, ly + 6);
      ctx.lineTo(lx - 5, ly);
      ctx.closePath();
    }
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // 8. Dash Ghosts & Player (Distinct Class Silhouette, Gear, Combo Aura & Tool!)
  const prof = getProfessionById(player.professionId);
  const ppx = player.x * TILE_SIZE + TILE_SIZE / 2;
  const ppy = player.y * TILE_SIZE + TILE_SIZE / 2;

  if (!ascii) {
    for (const g of data.dashGhosts) {
      const gx = g.x * TILE_SIZE + TILE_SIZE / 2;
      const gy = g.y * TILE_SIZE + TILE_SIZE / 2;
      ctx.save();
      ctx.globalAlpha = Math.max(0, (g.life / g.maxLife) * 0.45);
      ctx.fillStyle = g.color;
      ctx.beginPath();
      ctx.ellipse(gx, gy - 2, 10, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (data.comboCount >= 3) {
      const auraColor =
        data.comboCount >= 12 ? '#fde047' : data.comboCount >= 6 ? '#fb923c' : prof.accentColor;
      const pulse = 1 + Math.sin(timeSec * 8) * 0.08;
      ctx.save();
      ctx.strokeStyle = auraColor;
      ctx.globalAlpha = data.comboCount >= 12 ? 0.72 : 0.45;
      ctx.lineWidth = data.comboCount >= 12 ? 2.8 : 2;
      ctx.beginPath();
      ctx.ellipse(ppx, ppy + 14, 18 * pulse, 7.5 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  if (ascii) {
    ctx.fillStyle = player.hitFlash > 0 ? '#ffffff' : prof.color;
    ctx.fillText('@', ppx, ppy);
  } else {
    const swingProgress = player.attackSwingTimer > 0 ? player.attackSwingTimer / 0.24 : 0;
    drawProfessionCharacter(ctx, ppx, ppy, {
      professionId: player.professionId,
      cloakColor: player.appearance.cloakColor || prof.color,
      hairColor: player.appearance.hairColor,
      skinColor: player.appearance.skinColor,
      hairStyle: player.appearance.hairStyle,
      facing: player.facing,
      walkFrame: player.walkFrame,
      hitFlash: player.hitFlash > 0,
      isStealthed: player.isStealthed,
      equippedWeaponId: player.equippedWeaponId,
      equippedOutfitId: player.equippedOutfitId,
      swingProgress,
      attackAngle: player.attackAngle,
      timeSec,
    });

    if (player.professionId === 'soldier' && data.world.soldierSquad && data.world.soldierSquad.members.length > 0) {
      drawSoldierSquadEscorts(ctx, ppx, ppy, player.facing, player.walkFrame, data.world.soldierSquad, timeSec);
    }

    if (player.attackSwingTimer > 0) {
      drawClassAttackArc(ctx, player.professionId, prof.accentColor, ppx, ppy, player.attackAngle, swingProgress);
    }

    lightSources.push({
      x: ppx,
      y: ppy,
      r: player.professionId === 'miner' || player.professionId === 'mage' ? 115 : 80,
      color: player.professionId === 'mage'
        ? 'rgba(96, 165, 250, 0.22)'
        : 'rgba(253, 224, 150, 0.18)',
    });
  }

  // 9. Class Projectiles
  for (const proj of data.projectiles) {
    if (proj.zone !== map.id) continue;
    const jx = proj.x * TILE_SIZE + TILE_SIZE / 2;
    const jy = proj.y * TILE_SIZE + TILE_SIZE / 2;
    if (ascii) {
      ctx.fillStyle = proj.color;
      ctx.fillText('*', jx, jy);
    } else {
      drawProjectile(ctx, proj, jx, jy, timeSec);
    }
  }

  // 10. Particles
  for (const p of data.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size / 2 + 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const exactHour = data.visualHour ?? (world.hour + world.minute / 60);
  const cycle = computeDayNightCycle(exactHour, map.isIndoor, map.id);

  // 11. World-space Warm Lighting Pools (smoothly bloom as dusk & night deepen)
  if (!ascii && cycle.lampIntensity > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = cycle.lampIntensity;
    for (const ls of lightSources) {
      const grad = ctx.createRadialGradient(ls.x, ls.y, 4, ls.x, ls.y, ls.r);
      grad.addColorStop(0, ls.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ls.x, ls.y, ls.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 11b. Directional Gate Signposts (visible when approaching portals on foot)
  if (!ascii && map.portals.length > 0) {
    const groupedPortals = new Map<ZoneId, { sumX: number; sumY: number; count: number; label: string }>();
    for (const p of map.portals) {
      const prev = groupedPortals.get(p.targetZone);
      if (prev) {
        prev.sumX += p.x;
        prev.sumY += p.y;
        prev.count += 1;
      } else {
        groupedPortals.set(p.targetZone, { sumX: p.x, sumY: p.y, count: 1, label: p.label });
      }
    }
    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    for (const g of groupedPortals.values()) {
      const gx = g.sumX / g.count;
      const gy = g.sumY / g.count;
      const dist = Math.hypot(gx - player.x, gy - player.y);
      if (dist > 7.5) continue;
      const alpha = Math.max(0.25, Math.min(1, 1.35 - dist / 7.5));
      const sx = Math.max(64, Math.min(map.width * TILE_SIZE - 64, gx * TILE_SIZE + TILE_SIZE / 2));
      const sy = gy < 1.5 ? gy * TILE_SIZE + TILE_SIZE + 14 : gy * TILE_SIZE - 14;
      const tw = ctx.measureText(g.label).width + 14;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(13, 17, 24, 0.88)';
      ctx.beginPath();
      ctx.roundRect(sx - tw / 2, sy - 11, tw, 18, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.fillText(g.label, sx, sy + 2);
      ctx.restore();
    }
  }

  // 12. Floating Texts
  ctx.font = 'bold 13px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  for (const ft of data.floatingTexts) {
    const alpha = Math.max(0, ft.life / ft.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#090b0f';
    ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.globalAlpha = 1;

  ctx.restore();

  // 13. Smooth Continuous Day-Night Transition, Dynamic Weather, Sunbeams & Visibility
  if (!ascii) {
    const playerScreenX = width / 2 + (ppx - data.camX + data.shakeX);
    const playerScreenY = height / 2 + (ppy - data.camY + data.shakeY);

    // Drifting outdoor cloud shadows / golden sunbeams for environmental depth
    if (!map.isIndoor && world.weather === 'clear' && cycle.nightFactor < 0.35) {
      ctx.save();
      for (let i = 0; i < 4; i++) {
        const cx = ((i * 420 + timeSec * 14 - data.camX * 0.25) % (width + 480) + (width + 480)) % (width + 480) - 240;
        const cy = ((i * 230 - data.camY * 0.2) % height + height) % height;
        const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 180);
        grad.addColorStop(0, 'rgba(255, 245, 200, 0.06)');
        grad.addColorStop(1, 'rgba(255, 245, 200, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, 180, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (!map.isIndoor && world.weatherIntensity > 0.02 && world.weather !== 'clear') {
      drawWeatherEffects(
        ctx,
        width,
        height,
        world.weather,
        world.weatherIntensity,
        data.camX,
        data.camY,
        timeSec
      );
    }
    drawAtmosphericOverlay(
      ctx,
      width,
      height,
      map.isIndoor,
      world,
      cycle,
      playerScreenX,
      playerScreenY,
      timeSec
    );
  }
}

function drawTileDetails(
  ctx: CanvasRenderingContext2D,
  map: ZoneMap,
  tile: TileKind,
  row: number,
  col: number,
  px: number,
  py: number,
  h: number,
  phase: number,
  timeSec: number
) {
  const upTile = row > 0 ? map.tiles[row - 1][col] : null;
  const downTile = row < map.height - 1 ? map.tiles[row + 1][col] : null;

  if (tile === 'grass') {
    if (h % 4 === 0) {
      const sway = Math.sin(timeSec * 2 + col * 0.7) * 1.2;
      ctx.fillStyle = phase >= 3 ? '#6b6043' : '#53915a';
      ctx.fillRect(px + (h % 24) + 6 + sway, py + ((h >> 4) % 20) + 10, 2.5, 6);
      ctx.fillRect(px + (h % 24) + 10 + sway, py + ((h >> 4) % 20) + 12, 2.5, 5);
    }
    if (phase <= 2 && h % 11 === 0) {
      // Wildflower cluster (daisies & buttercups)
      const fx = px + 8 + (h % 22);
      const fy = py + 8 + ((h >> 5) % 22);
      ctx.fillStyle = h % 2 === 0 ? '#fef08a' : '#f8fafc';
      ctx.fillRect(fx, fy, 4, 4);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(fx + 1, fy + 1, 2, 2);
    }
  } else if (tile === 'path') {
    if (h % 3 === 0) {
      ctx.fillStyle = '#b59268';
      ctx.fillRect(px + 6 + (h % 24), py + 8 + ((h >> 4) % 20), 4, 3);
    }
    if (h % 5 === 0) {
      ctx.fillStyle = '#735739';
      ctx.fillRect(px + 12 + (h % 18), py + 24, 5, 3);
    }
    if (upTile === 'grass') {
      ctx.fillStyle = 'rgba(52, 97, 59, 0.35)';
      ctx.fillRect(px, py, TILE_SIZE, 3);
    }
  } else if (tile === 'cobble') {
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 2, py + 2, 18, 17);
    ctx.strokeRect(px + 22, py + 2, 18, 17);
    ctx.strokeRect(px + 10, py + 21, 20, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(px + 4, py + 4, 14, 2);
    ctx.fillRect(px + 24, py + 4, 14, 2);
  } else if (tile === 'wood_floor' || tile === 'bridge') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(px, py + 13, TILE_SIZE, 1.5);
    ctx.fillRect(px, py + 27, TILE_SIZE, 1.5);
    const jx = (h % 3) * 12 + 8;
    ctx.fillRect(px + jx, py, 1.5, 13);
    ctx.fillRect(px + ((jx + 18) % 34), py + 14, 1.5, 13);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(px, py + 2, TILE_SIZE, 2);
    if (tile === 'bridge' && (upTile === 'water' || downTile === 'water')) {
      ctx.fillStyle = '#4a2e19';
      ctx.fillRect(px, py, TILE_SIZE, 4);
      ctx.fillRect(px, py + TILE_SIZE - 4, TILE_SIZE, 4);
    }
  } else if (tile === 'water' || tile === 'deep_water') {
    const wave = Math.sin(timeSec * 2.5 + col * 0.9 + row * 0.6) * 3.5;
    ctx.fillStyle = tile === 'water' ? 'rgba(186, 230, 253, 0.28)' : 'rgba(125, 211, 252, 0.16)';
    ctx.fillRect(px + 6 + wave, py + 12, 15, 2.5);
    ctx.fillRect(px + 17 - wave, py + 28, 13, 2.5);
    if (upTile && upTile !== 'water' && upTile !== 'deep_water') {
      ctx.fillStyle = 'rgba(224, 242, 254, 0.42)';
      ctx.fillRect(px, py, TILE_SIZE, 3);
    }
    if (tile === 'water' && h % 17 === 0) {
      // Lilypad!
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(px + 22, py + 22, 7, 0.3, Math.PI * 1.9);
      ctx.lineTo(px + 22, py + 22);
      ctx.fill();
    }
  } else if (tile === 'wall_stone') {
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(px, py + TILE_SIZE - 6, TILE_SIZE, 6);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.strokeRect(px + 2, py + 2, TILE_SIZE - 4, 16);
    ctx.strokeRect(px + 12, py + 20, TILE_SIZE - 14, 16);
  } else if (tile === 'wall_wood') {
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.fillRect(px, py + TILE_SIZE - 5, TILE_SIZE, 5);
    ctx.fillStyle = '#734a2b';
    ctx.fillRect(px + 4, py + 4, TILE_SIZE - 8, TILE_SIZE - 12);
    ctx.fillStyle = '#3b2211';
    ctx.fillRect(px + 19, py, 4, TILE_SIZE - 5);
  } else if (tile === 'roof') {
    // Shingled terracotta roof courses + highlight ridge
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(px, py + 2, TILE_SIZE, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(px, py + 14, TILE_SIZE, 2);
    ctx.fillRect(px, py + 28, TILE_SIZE, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(px, py + TILE_SIZE - 6, TILE_SIZE, 6);
  } else if (tile === 'mountain') {
    ctx.fillStyle = '#5c6373';
    ctx.beginPath();
    ctx.moveTo(px + 2, py + TILE_SIZE - 2);
    ctx.lineTo(px + TILE_SIZE / 2, py + 4);
    ctx.lineTo(px + TILE_SIZE - 2, py + TILE_SIZE - 2);
    ctx.closePath();
    ctx.fill();
    // Sunlit ridge & snow cap
    ctx.fillStyle = '#747c8f';
    ctx.beginPath();
    ctx.moveTo(px + TILE_SIZE / 2, py + 4);
    ctx.lineTo(px + TILE_SIZE - 2, py + TILE_SIZE - 2);
    ctx.lineTo(px + TILE_SIZE / 2 + 2, py + TILE_SIZE - 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(px + TILE_SIZE / 2 - 5, py + 13);
    ctx.lineTo(px + TILE_SIZE / 2, py + 4);
    ctx.lineTo(px + TILE_SIZE / 2 + 5, py + 13);
    ctx.closePath();
    ctx.fill();
  } else if (tile === 'portal') {
    const pulse = 0.4 + Math.sin(timeSec * 4) * 0.25;
    ctx.strokeStyle = `rgba(253, 224, 71, ${pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px + TILE_SIZE / 2, py + TILE_SIZE / 2, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(253, 224, 71, 0.18)';
    ctx.fill();
  } else if (tile === 'abyss_rock') {
    const pulse = 0.2 + Math.sin(timeSec * 3 + col) * 0.1;
    ctx.strokeStyle = `rgba(217, 70, 239, ${pulse})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 10);
    ctx.lineTo(px + 20, py + 22);
    ctx.lineTo(px + 32, py + 15);
    ctx.stroke();
  }
}

function drawZoneProps(
  ctx: CanvasRenderingContext2D,
  zone: ZoneId,
  _timeSec: number,
  lightSources: Array<{ x: number; y: number; r: number; color: string }>
) {
  if (zone === 'market') {
    // Festive striped awnings on market stalls
    const stalls = [
      { gx: 6, gy: 5, c1: '#dc2626', c2: '#fef3c7' },
      { gx: 14, gy: 5, c1: '#2563eb', c2: '#fef3c7' },
      { gx: 6, gy: 12, c1: '#059669', c2: '#fef3c7' },
    ];
    for (const s of stalls) {
      const sx = s.gx * TILE_SIZE;
      const sy = s.gy * TILE_SIZE;
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 === 0 ? s.c1 : s.c2;
        ctx.fillRect(sx + i * 14, sy, 14, 24);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(sx, sy + 24, 84, 5);
    }
  } else if (zone === 'tavern') {
    // Cozy round wooden tables + candle glow
    const tables = [
      { gx: 6, gy: 6 },
      { gx: 11, gy: 6 },
      { gx: 6, gy: 10 },
    ];
    for (const tb of tables) {
      const x = tb.gx * TILE_SIZE + 21;
      const y = tb.gy * TILE_SIZE + 21;
      ctx.fillStyle = '#5c3419';
      ctx.beginPath();
      ctx.arc(x, y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(x, y - 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
      lightSources.push({ x, y, r: 72, color: 'rgba(251, 146, 60, 0.25)' });
    }
  }
}

function drawAmbientObject(
  ctx: CanvasRenderingContext2D,
  obj: AmbientObject,
  player: PlayerRuntimeState,
  px: number,
  py: number,
  timeSec: number,
  phase: number,
  lightSources: Array<{ x: number; y: number; r: number; color: string }>
) {
  const cx = px + TILE_SIZE / 2;
  const cy = py + TILE_SIZE / 2;
  const resonated = obj.resonanceTimer > 0;
  const e = obj.energy;

  if (resonated) {
    const ringAlpha = Math.min(0.65, obj.resonanceTimer * 0.16);
    ctx.save();
    ctx.strokeStyle = obj.resonanceTone;
    ctx.globalAlpha = ringAlpha;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 12, 16 + Math.sin(timeSec * 6) * 2, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  switch (obj.kind) {
    case 'street_lamp': {
      // Cast iron lamp post + lantern housing
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 15, 8, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx - 2, cy - 14, 4, 28);
      ctx.fillRect(cx - 6, cy + 11, 12, 4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(cx - 6, cy - 22, 12, 3);
      ctx.fillRect(cx - 4, cy - 24, 8, 2);

      if (obj.lit) {
        const flicker = Math.sin(timeSec * 14 + obj.x * 3) * 0.12 + Math.cos(timeSec * 9 + obj.y) * 0.08;
        const coreColor = resonated ? obj.resonanceTone : '#fde047';
        const haloColor = resonated ? obj.resonanceTone : 'rgba(251, 191, 36, 0.38)';
        const glowRadius = 5.5 + e * 3.5 + flicker * 3;

        ctx.fillStyle = coreColor;
        ctx.beginPath();
        ctx.arc(cx, cy - 16, glowRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, cy - 16, 2.3 + flicker, 0, Math.PI * 2);
        ctx.fill();

        lightSources.push({
          x: cx,
          y: cy - 16,
          r: 72 + e * 68 + flicker * 14,
          color: resonated ? 'rgba(96, 165, 250, 0.42)' : haloColor,
        });
      } else {
        // Snuffed by Rogue -> dark glass & faint smoke curl
        ctx.fillStyle = '#475569';
        ctx.fillRect(cx - 4, cy - 19, 8, 6);
        const wisp = Math.sin(timeSec * 3 + obj.x) * 2;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 24);
        ctx.quadraticCurveTo(cx + wisp, cy - 30, cx - wisp, cy - 35);
        ctx.stroke();
      }
      break;
    }

    case 'forge_brazier': {
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 14, 11, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Iron bowl + tripod legs
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(cx - 8, cy + 4, 3, 10);
      ctx.fillRect(cx + 5, cy + 4, 3, 10);
      ctx.fillStyle = '#27272a';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 3, 12, 6, 0, 0, Math.PI);
      ctx.fill();

      if (obj.lit) {
        const flicker = Math.sin(timeSec * 16 + obj.x) * 2;
        const flameH = 9 + e * 8 + flicker;
        ctx.fillStyle = resonated ? obj.resonanceTone : '#f97316';
        ctx.beginPath();
        ctx.moveTo(cx - 7, cy + 2);
        ctx.quadraticCurveTo(cx - 2, cy - flameH, cx, cy - flameH - 3);
        ctx.quadraticCurveTo(cx + 2, cy - flameH, cx + 7, cy + 2);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(cx - 3.5, cy + 2);
        ctx.lineTo(cx, cy - flameH * 0.55);
        ctx.lineTo(cx + 3.5, cy + 2);
        ctx.closePath();
        ctx.fill();

        lightSources.push({
          x: cx,
          y: cy - 4,
          r: 84 + e * 65 + flicker * 4,
          color: resonated ? 'rgba(251, 146, 60, 0.48)' : 'rgba(251, 146, 60, 0.36)',
        });
      }
      break;
    }

    case 'swaying_tree': {
      const pushDir = Math.abs(obj.x - player.x) < 2.5 ? Math.sign(obj.x - player.x) : 0;
      const wind = Math.sin(timeSec * (2.2 + e * 3.5) + obj.x * 0.8) * (1.8 + e * 4.2);
      const lean = wind + pushDir * e * 5.0;

      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 16, 14, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Curved swaying trunk
      ctx.strokeStyle = '#5c3a21';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy + 14);
      ctx.quadraticCurveTo(cx + lean * 0.3, cy + 2, cx + lean * 0.6, cy - 6);
      ctx.stroke();

      // Multi-layered lush crown
      const cDark = phase >= 3 ? '#3f4f28' : '#14532d';
      const cMid = phase >= 3 ? '#586937' : '#16a34a';
      const cHi = resonated ? obj.resonanceTone : phase >= 3 ? '#848f48' : '#4ade80';

      ctx.fillStyle = cDark;
      ctx.beginPath();
      ctx.arc(cx + lean * 0.75, cy - 6, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = cMid;
      ctx.beginPath();
      ctx.arc(cx - 2 + lean * 0.9, cy - 10, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = cHi;
      ctx.beginPath();
      ctx.arc(cx - 5 + lean, cy - 13, 6.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'flower_patch': {
      const sway = Math.sin(timeSec * (2.8 + e * 4) + obj.x) * (1.2 + e * 2.5);
      const scale = 1 + e * 0.28;
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 6, 11 * scale, 5 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      const blooms = [
        { ox: -6, oy: 2, col: resonated ? obj.resonanceTone : '#f472b6' },
        { ox: 5, oy: 4, col: '#fef08a' },
        { ox: 0, oy: -3, col: resonated ? obj.resonanceTone : '#fb7185' },
      ];
      for (const b of blooms) {
        ctx.fillStyle = b.col;
        ctx.beginPath();
        ctx.arc(cx + b.ox + sway, cy + b.oy, 3.6 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.arc(cx + b.ox + sway, cy + b.oy, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'wind_chime': {
      const swing = Math.sin(timeSec * (3.2 + e * 6) + obj.x) * (0.08 + e * 0.25);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(cx - 1.5, cy - 14, 3, 28);
      ctx.fillRect(cx - 8, cy - 14, 16, 3);

      ctx.save();
      ctx.translate(cx, cy - 12);
      ctx.rotate(swing);
      const tubes = [-5, 0, 5];
      for (let i = 0; i < tubes.length; i++) {
        ctx.fillStyle = resonated ? obj.resonanceTone : '#fbbf24';
        ctx.fillRect(tubes[i] - 1, 2, 2, 10 + (i % 2) * 3);
      }
      ctx.restore();

      if (e > 0.4 || resonated) {
        const rPulse = ((timeSec * 22) % 18) + 6;
        ctx.strokeStyle = resonated ? obj.resonanceTone : 'rgba(251, 191, 36, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy - 4, rPulse, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }

    case 'prayer_banner': {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 15, 8, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#78350f';
      ctx.fillRect(cx - 2, cy - 20, 4, 34);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(cx - 3, cy - 22, 6, 3);

      const wave1 = Math.sin(timeSec * (4 + e * 6) + obj.x) * (2 + e * 3.5);
      const wave2 = Math.cos(timeSec * (5 + e * 6) + obj.y) * (2 + e * 3.5);
      ctx.fillStyle = resonated ? obj.resonanceTone : '#be123c';
      ctx.beginPath();
      ctx.moveTo(cx + 2, cy - 19);
      ctx.quadraticCurveTo(cx + 10, cy - 17 + wave1, cx + 17, cy - 14 + wave2);
      ctx.lineTo(cx + 15, cy - 4 + wave2);
      ctx.quadraticCurveTo(cx + 9, cy - 6 + wave1, cx + 2, cy - 6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(cx + 4, cy - 15, 6, 2);
      break;
    }

    case 'mana_obelisk': {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 14, 12, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Runestone pillar
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy + 13);
      ctx.lineTo(cx - 6, cy - 10);
      ctx.lineTo(cx, cy - 16);
      ctx.lineTo(cx + 6, cy - 10);
      ctx.lineTo(cx + 8, cy + 13);
      ctx.closePath();
      ctx.fill();

      // Glowing carved rune & hovering crystal
      const bob = Math.sin(timeSec * 3.5) * 2.5;
      const runeColor = resonated ? obj.resonanceTone : '#60a5fa';
      ctx.fillStyle = runeColor;
      ctx.fillRect(cx - 1.5, cy - 5, 3, 12);
      ctx.beginPath();
      ctx.moveTo(cx, cy - 26 + bob);
      ctx.lineTo(cx + 5, cy - 20 + bob);
      ctx.lineTo(cx, cy - 14 + bob);
      ctx.lineTo(cx - 5, cy - 20 + bob);
      ctx.closePath();
      ctx.fill();

      if (e > 0.25 || resonated) {
        lightSources.push({
          x: cx,
          y: cy - 14,
          r: 65 + e * 60,
          color: resonated ? 'rgba(192, 132, 252, 0.36)' : 'rgba(96, 165, 250, 0.28)',
        });
      }
      break;
    }

    case 'ley_fissure': {
      const solved = obj.cooldownHours >= 999;
      const pulse = 0.45 + Math.sin(timeSec * 4 + obj.x) * 0.2;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 12, 15, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = solved ? '#475569' : `rgba(234, 179, 8, ${pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy + 10);
      ctx.lineTo(cx - 4, cy - 2);
      ctx.lineTo(cx - 7, cy - 9);
      ctx.lineTo(cx + 1, cy - 16);
      ctx.lineTo(cx + 5, cy - 5);
      ctx.lineTo(cx + 12, cy + 2);
      ctx.lineTo(cx + 8, cy + 12);
      ctx.stroke();
      if (!solved) {
        lightSources.push({ x: cx, y: cy - 4, r: 48, color: 'rgba(234, 179, 8, 0.3)' });
      }
      break;
    }

    case 'rune_ward': {
      const solved = obj.cooldownHours >= 999;
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 14, 12, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = solved ? '#334155' : '#4c1d95';
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy + 13);
      ctx.lineTo(cx - 8, cy - 10);
      ctx.lineTo(cx, cy - 18);
      ctx.lineTo(cx + 8, cy - 10);
      ctx.lineTo(cx + 10, cy + 13);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = solved ? '#64748b' : `rgba(192, 132, 252, ${0.5 + Math.sin(timeSec * 3) * 0.2})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy - 2, 5, 0, Math.PI * 2);
      ctx.stroke();
      if (!solved) {
        lightSources.push({ x: cx, y: cy - 4, r: 52, color: 'rgba(192, 132, 252, 0.28)' });
      }
      break;
    }
  }
}

function drawCropPlant(
  ctx: CanvasRenderingContext2D,
  cropType: string,
  stage: number,
  px: number,
  py: number,
  timeSec: number
) {
  const cx = px + TILE_SIZE / 2;
  const cy = py + TILE_SIZE / 2;
  const sway = Math.sin(timeSec * 2.5 + px) * 1.2;

  if (stage === 0) {
    ctx.fillStyle = '#84cc16';
    ctx.fillRect(cx - 5, cy, 3, 5);
    ctx.fillRect(cx + 2, cy - 2, 3, 5);
    return;
  }

  const h = stage === 1 ? 8 : stage === 2 ? 13 : 17;
  const color =
    cropType === 'wheat'
      ? stage >= 3 ? '#facc15' : '#84cc16'
      : cropType === 'carrot'
        ? '#fb923c'
        : cropType === 'potato'
          ? '#eab308'
          : '#f43f5e';

  // Leaves
  ctx.fillStyle = cropType === 'demon_root' ? '#7e22ce' : '#22c55e';
  ctx.beginPath();
  ctx.ellipse(cx - 5 + sway * 0.5, cy + 4, 6, 4, -0.4, 0, Math.PI * 2);
  ctx.ellipse(cx + 5 + sway * 0.5, cy + 4, 6, 4, 0.4, 0, Math.PI * 2);
  ctx.fill();

  // Stalk / Fruit
  ctx.fillStyle = color;
  if (cropType === 'wheat') {
    for (let i = -5; i <= 5; i += 5) {
      ctx.fillRect(cx + i + sway, cy + 6 - h, 3, h);
    }
  } else {
    ctx.beginPath();
    ctx.arc(cx + sway * 0.5, cy + 3, stage >= 3 ? 7 : 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  if (stage >= 3) {
    ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.beginPath();
    ctx.arc(cx + 8, py + 10, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStation(
  ctx: CanvasRenderingContext2D,
  kind: string,
  px: number,
  py: number,
  timeSec: number,
  lightSources: Array<{ x: number; y: number; r: number; color: string }>
) {
  const cx = px + TILE_SIZE / 2;
  const cy = py + TILE_SIZE / 2;

  switch (kind) {
    case 'training_yard':
      ctx.fillStyle = '#78350f';
      ctx.fillRect(px + 4, py + 30, 34, 7);
      ctx.fillStyle = '#a16207';
      ctx.fillRect(px + 9, py + 8, 24, 5);
      ctx.fillRect(px + 18, py + 13, 6, 20);
      ctx.fillStyle = '#d6d3d1';
      ctx.fillRect(px + 14, py + 15, 14, 7);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px + 10, py + 23);
      ctx.lineTo(px + 33, py + 4);
      ctx.stroke();
      break;
    case 'anvil':
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(px + 12, py + 23, 18, 10);
      ctx.fillStyle = '#71717a';
      ctx.fillRect(px + 8, py + 12, 26, 11);
      ctx.fillStyle = '#d4d4d8';
      ctx.beginPath();
      ctx.moveTo(px + 5, py + 12);
      ctx.lineTo(px + 37, py + 12);
      ctx.lineTo(px + 34, py + 17);
      ctx.lineTo(px + 8, py + 17);
      ctx.closePath();
      ctx.fill();
      break;
    case 'furnace':
    case 'hearth': {
      ctx.fillStyle = '#44403c';
      ctx.beginPath();
      ctx.roundRect(px + 5, py + 4, 32, 34, 6);
      ctx.fill();
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.arc(cx, cy + 4, 10, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 10, cy + 4, 20, 8);
      const flicker = 0.75 + Math.sin(timeSec * 13) * 0.25;
      ctx.fillStyle = `rgba(251, 146, 60, ${flicker})`;
      ctx.beginPath();
      ctx.arc(cx, cy + 6, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(cx, cy + 7, 3.8, 0, Math.PI * 2);
      ctx.fill();
      lightSources.push({ x: cx, y: cy, r: 120, color: 'rgba(251, 146, 60, 0.36)' });
      break;
    }
    case 'bed':
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.roundRect(px + 5, py + 5, 32, 32, 4);
      ctx.fill();
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(px + 8, py + 16, 26, 18);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(px + 10, py + 8, 22, 8);
      break;
    case 'shipping_bin':
    case 'market_ledger':
    case 'noble_desk':
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.roundRect(px + 5, py + 7, 32, 28, 4);
      ctx.fill();
      ctx.fillStyle = '#b45309';
      ctx.fillRect(px + 8, py + 10, 26, 22);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(px + 15, py + 15, 12, 9);
      break;
    case 'rune_altar':
    case 'meditation_shrine': {
      const isRune = kind === 'rune_altar';
      ctx.fillStyle = isRune ? '#1e1b4b' : '#2e1065';
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.fill();
      const pulse = 0.6 + Math.sin(timeSec * 4) * 0.35;
      ctx.strokeStyle = isRune ? `rgba(96,165,250,${pulse})` : `rgba(192,132,252,${pulse})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 8, timeSec * 2, timeSec * 2 + Math.PI * 1.4);
      ctx.stroke();
      lightSources.push({
        x: cx,
        y: cy,
        r: 95,
        color: isRune ? 'rgba(96, 165, 250, 0.32)' : 'rgba(192, 132, 252, 0.32)',
      });
      break;
    }
    case 'demon_gate': {
      const glow = 0.65 + Math.sin(timeSec * 5) * 0.3;
      ctx.fillStyle = '#180912';
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(244, 63, 94, ${glow})`;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(timeSec * 4) * 6, cy + Math.sin(timeSec * 4) * 6, 3, 0, Math.PI * 2);
      ctx.fill();
      lightSources.push({ x: cx, y: cy, r: 120, color: 'rgba(244, 63, 94, 0.35)' });
      break;
    }
    case 'abyss_seal': {
      const pulse = 0.65 + Math.sin(timeSec * 3.8) * 0.28;
      ctx.fillStyle = '#150d26';
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(168, 85, 247, ${pulse})`;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 9, timeSec * 1.6, timeSec * 1.6 + Math.PI * 1.3);
      ctx.stroke();
      lightSources.push({ x: cx, y: cy, r: 110, color: 'rgba(168, 85, 247, 0.32)' });
      break;
    }
    case 'forest_shrine': {
      const sway = Math.sin(timeSec * 2.4) * 2;
      ctx.fillStyle = '#2e2118';
      ctx.fillRect(cx - 8, cy - 2, 16, 16);
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(cx + sway * 0.4, cy - 6, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6ee7b7';
      ctx.beginPath();
      ctx.arc(cx, cy - 6, 4.5, 0, Math.PI * 2);
      ctx.fill();
      lightSources.push({ x: cx, y: cy - 4, r: 95, color: 'rgba(52, 211, 153, 0.28)' });
      break;
    }
    case 'fishing_pier':
      ctx.fillStyle = '#92400e';
      ctx.fillRect(px + 10, py + 12, 22, 16);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(cx, cy + 4, 6, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'notice_board': {
      // Wooden bulletin frame with roof eaves & pinned quest scrolls
      ctx.fillStyle = '#5c3317';
      ctx.fillRect(px + 9, py + 24, 5, 13);
      ctx.fillRect(px + 28, py + 24, 5, 13);
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.roundRect(px + 5, py + 5, 32, 23, 3);
      ctx.fill();
      ctx.fillStyle = '#451a03';
      ctx.fillRect(px + 8, py + 8, 26, 17);
      // Three pinned parchments
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(px + 10, py + 10, 7, 9);
      ctx.fillRect(px + 18, py + 11, 7, 10);
      ctx.fillRect(px + 26, py + 10, 6, 8);
      // Wax seals (amber/rose/emerald)
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(px + 12, py + 10, 2, 2);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(px + 20, py + 11, 2, 2);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(px + 28, py + 10, 2, 2);
      lightSources.push({ x: cx, y: cy - 4, r: 78, color: 'rgba(251, 191, 36, 0.25)' });
      break;
    }
    default:
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.roundRect(px + 9, py + 7, 24, 26, 3);
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(px + 13, py + 11, 16, 14);
      break;
  }
}

function drawDestructible(
  ctx: CanvasRenderingContext2D,
  node: DestructibleNode,
  px: number,
  py: number,
  timeSec: number,
  lightSources: Array<{ x: number; y: number; r: number; color: string }>
) {
  const cx = px + TILE_SIZE / 2;
  const cy = py + TILE_SIZE / 2;
  const flash = node.hitFlash > 0;

  if (node.kind.startsWith('tree')) {
    const sway = Math.sin(timeSec * 1.8 + node.x) * 1.6;
    const isAncient = node.kind === 'tree_ancient';
    const r = isAncient ? 18 : node.kind === 'tree_mature' ? 15 : 12;

    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 16, r * 0.9, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk with bark line
    ctx.fillStyle = isAncient ? '#4a3525' : '#633e22';
    ctx.fillRect(cx - 4.5, cy + 2, 9, 15);
    ctx.fillStyle = '#3f2614';
    ctx.fillRect(cx - 1, cy + 4, 2, 11);

    // Multi-layered lush canopy
    const dark = flash ? '#fff' : isAncient ? '#065f46' : node.kind === 'tree_mature' ? '#14532d' : '#166534';
    const mid = flash ? '#fff' : isAncient ? '#059669' : node.kind === 'tree_mature' ? '#15803d' : '#22c55e';
    const top = flash ? '#fff' : isAncient ? '#34d399' : '#4ade80';

    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(cx + sway, cy - 2, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.arc(cx - 2 + sway, cy - 6, r * 0.85, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = top;
    ctx.beginPath();
    ctx.arc(cx - 5 + sway, cy - 10, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  } else if (node.kind.startsWith('ore')) {
    ctx.fillStyle = flash ? '#ffffff' : '#52525b';
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 34);
    ctx.lineTo(px + 12, py + 11);
    ctx.lineTo(px + 29, py + 9);
    ctx.lineTo(px + 36, py + 34);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle =
      node.kind === 'ore_abyssal' ? '#c084fc' : node.kind === 'ore_coal' ? '#18181b' : '#e2e8f0';
    ctx.fillRect(cx - 6, cy - 3, 6, 6);
    ctx.fillRect(cx + 2, cy + 2, 5, 5);
    if (node.kind === 'ore_abyssal') {
      lightSources.push({ x: cx, y: cy, r: 58, color: 'rgba(192, 132, 252, 0.25)' });
    }
  } else if (node.kind === 'herb_wild') {
    ctx.fillStyle = '#15803d';
    ctx.fillRect(cx - 1, cy + 2, 2, 8);
    ctx.fillStyle = flash ? '#ffffff' : '#2dd4bf';
    ctx.beginPath();
    ctx.arc(cx - 4, cy + 2, 5, 0, Math.PI * 2);
    ctx.arc(cx + 4, cy + 2, 5, 0, Math.PI * 2);
    ctx.arc(cx, cy - 4, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (node.kind === 'crystal_mana') {
    ctx.fillStyle = flash ? '#ffffff' : '#60a5fa';
    ctx.beginPath();
    ctx.moveTo(cx, py + 5);
    ctx.lineTo(px + 31, cy + 4);
    ctx.lineTo(cx, py + 36);
    ctx.lineTo(px + 11, cy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.moveTo(cx, py + 7);
    ctx.lineTo(cx + 5, cy + 3);
    ctx.lineTo(cx, cy + 5);
    ctx.closePath();
    ctx.fill();
    lightSources.push({ x: cx, y: cy, r: 72, color: 'rgba(96, 165, 250, 0.28)' });
  } else {
    ctx.fillStyle = flash ? '#ffffff' : '#92400e';
    ctx.fillRect(px + 7, py + 7, 28, 28);
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 7, py + 7, 28, 28);
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 8);
    ctx.lineTo(px + 34, py + 34);
    ctx.stroke();
  }

  if (node.hp < node.maxHp) {
    const pct = Math.max(0, node.hp / node.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(px + 5, py - 7, TILE_SIZE - 10, 4.5);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(px + 5, py - 7, (TILE_SIZE - 10) * pct, 4.5);
  }
}

function drawClassAttackArc(
  ctx: CanvasRenderingContext2D,
  profId: string,
  accent: string,
  ppx: number,
  ppy: number,
  angle: number,
  progress: number
) {
  ctx.save();
  ctx.translate(ppx, ppy);
  ctx.rotate(angle);
  ctx.globalAlpha = Math.min(1, progress * 1.4);

  if (profId === 'soldier') {
    // Piercing spear thrust cone
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(10, -4);
    ctx.lineTo(48, 0);
    ctx.lineTo(10, 4);
    ctx.closePath();
    ctx.fill();
  } else if (profId === 'hero' || profId === 'lumberjack' || profId === 'blacksmith') {
    ctx.strokeStyle = profId === 'blacksmith' ? '#fbbf24' : accent;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 32, -1.0, 1.0);
    ctx.stroke();
  } else {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 24, -0.75, 0.75);
    ctx.stroke();
  }

  ctx.restore();
}

function drawProjectile(
  ctx: CanvasRenderingContext2D,
  proj: ProjectileEntity,
  x: number,
  y: number,
  timeSec: number
) {
  ctx.save();
  ctx.translate(x, y);
  const ang = Math.atan2(proj.vy, proj.vx);

  if (proj.kind === 'arcane_bolt') {
    ctx.fillStyle = 'rgba(96, 165, 250, 0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (proj.kind === 'qi_crescent') {
    ctx.rotate(ang);
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 12, -0.9, 0.9);
    ctx.stroke();
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(2, 0, 9, -0.7, 0.7);
    ctx.stroke();
  } else if (proj.kind === 'alchemy_flask') {
    ctx.rotate(timeSec * 12);
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(-2, -8, 4, 3);
  } else if (proj.kind === 'throwing_knife') {
    ctx.rotate(ang);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-6, -3);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-6, 3);
    ctx.closePath();
    ctx.fill();
  } else if (proj.kind === 'enemy_fireball') {
    const pulse = 1 + Math.sin(timeSec * 20) * 0.18;
    ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, 11 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (proj.kind === 'enemy_spore') {
    ctx.fillStyle = 'rgba(132, 204, 22, 0.36)';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a3e635';
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (proj.kind === 'enemy_voidbolt') {
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(168, 85, 247, 0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e879f9';
    ctx.beginPath();
    ctx.ellipse(2, 0, 6, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (proj.kind === 'enemy_tidal') {
    ctx.fillStyle = 'rgba(34, 211, 238, 0.38)';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#67e8f9';
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (proj.kind === 'squad_bolt') {
    ctx.rotate(ang);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-7, -1.5, 13, 3);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(4, -3.5);
    ctx.lineTo(4, 3.5);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.arc(-2, 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(1, -8, 2.5, 10);
    ctx.fillRect(1, -8, 6, 3);
  }

  ctx.restore();
}

function drawSoldierSquadEscorts(
  ctx: CanvasRenderingContext2D,
  ppx: number,
  ppy: number,
  facing: PlayerRuntimeState['facing'],
  walkFrame: number,
  squad: NonNullable<WorldRuntimeState['soldierSquad']>,
  timeSec: number
) {
  const dirAngle =
    facing === 'right' ? 0 :
    facing === 'down' ? Math.PI / 2 :
    facing === 'left' ? Math.PI : -Math.PI / 2;
  const fx = Math.cos(dirAngle);
  const fy = Math.sin(dirAngle);
  const rx = -fy;
  const ry = fx;

  const ringColor =
    squad.formation === 'phalanx' ? 'rgba(56, 189, 248, 0.34)' :
    squad.formation === 'wedge' ? 'rgba(244, 63, 94, 0.34)' :
    'rgba(251, 191, 36, 0.34)';

  ctx.save();
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.ellipse(ppx, ppy + 12, 26, 11, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  squad.members.forEach((member, idx) => {
    const side = idx % 2 === 0 ? -1 : 1;
    const rank = Math.floor(idx / 2);
    let forwardOff = -16;
    let lateralOff = side * (17 + rank * 9);

    if (squad.formation === 'phalanx') {
      forwardOff = -5 - rank * 12;
      lateralOff = side * (20 + rank * 8);
    } else if (squad.formation === 'wedge') {
      forwardOff = -14 - rank * 12;
      lateralOff = side * (16 + rank * 12);
    } else if (squad.formation === 'skirmish') {
      forwardOff = 4 - rank * 16;
      lateralOff = side * (26 + rank * 10);
    }

    const bob = Math.sin(walkFrame * 0.45 + idx * 1.7 + timeSec * 2) * 1.5;
    const mx = ppx + fx * forwardOff + rx * lateralOff;
    const my = ppy + fy * forwardOff + ry * lateralOff + bob;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(mx, my + 10, 6.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tunic / role color
    const bodyCol =
      member.role === 'pikeman' ? '#dc2626' :
      member.role === 'shieldbearer' ? '#0284c7' :
      member.role === 'scout' ? '#d97706' : '#059669';

    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.roundRect(mx - 5, my - 4, 10, 11, 3);
    ctx.fill();

    // Helmet
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(mx, my - 7, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.fillRect(mx - 4, my - 7, 8, 2);

    // Role emblem (spear / shield / crossbow / satchel)
    if (member.role === 'pikeman') {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mx + 6, my + 6);
      ctx.lineTo(mx + 6, my - 13);
      ctx.stroke();
    } else if (member.role === 'shieldbearer') {
      ctx.fillStyle = '#94a3b8';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.fillRect(mx - 8, my - 3, 4.5, 8);
      ctx.strokeRect(mx - 8, my - 3, 4.5, 8);
    } else if (member.role === 'scout') {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mx + 4, my - 2);
      ctx.lineTo(mx + 9, my - 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#34d399';
      ctx.fillRect(mx + 4, my - 2, 4, 4);
    }
  });
  ctx.restore();
}

interface DayNightSample {
  r: number;
  g: number;
  b: number;
  alpha: number;
  nightFactor: number;
  lampIntensity: number;
}

const OUTDOOR_KEYFRAMES: Array<{ hour: number } & DayNightSample> = [
  { hour: 0.0, r: 7, g: 10, b: 32, alpha: 0.62, nightFactor: 1.0, lampIntensity: 1.0 },
  { hour: 4.0, r: 14, g: 20, b: 52, alpha: 0.48, nightFactor: 0.82, lampIntensity: 0.88 },
  { hour: 5.5, r: 95, g: 58, b: 92, alpha: 0.28, nightFactor: 0.45, lampIntensity: 0.56 },
  { hour: 6.8, r: 251, g: 146, b: 60, alpha: 0.16, nightFactor: 0.18, lampIntensity: 0.28 },
  { hour: 8.5, r: 253, g: 224, b: 130, alpha: 0.05, nightFactor: 0.04, lampIntensity: 0.08 },
  { hour: 12.5, r: 255, g: 252, b: 235, alpha: 0.0, nightFactor: 0.0, lampIntensity: 0.0 },
  { hour: 16.0, r: 245, g: 175, b: 45, alpha: 0.08, nightFactor: 0.06, lampIntensity: 0.14 },
  { hour: 18.2, r: 210, g: 76, b: 28, alpha: 0.24, nightFactor: 0.34, lampIntensity: 0.5 },
  { hour: 19.8, r: 44, g: 32, b: 84, alpha: 0.42, nightFactor: 0.68, lampIntensity: 0.8 },
  { hour: 22.0, r: 12, g: 16, b: 46, alpha: 0.54, nightFactor: 0.88, lampIntensity: 0.94 },
  { hour: 24.0, r: 7, g: 10, b: 32, alpha: 0.62, nightFactor: 1.0, lampIntensity: 1.0 },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function computeDayNightCycle(
  rawHour: number,
  isIndoor: boolean,
  zoneId: ZoneId
): DayNightSample {
  const hour = ((rawHour % 24) + 24) % 24;
  let k0 = OUTDOOR_KEYFRAMES[0];
  let k1 = OUTDOOR_KEYFRAMES[OUTDOOR_KEYFRAMES.length - 1];

  for (let i = 0; i < OUTDOOR_KEYFRAMES.length - 1; i++) {
    if (hour >= OUTDOOR_KEYFRAMES[i].hour && hour <= OUTDOOR_KEYFRAMES[i + 1].hour) {
      k0 = OUTDOOR_KEYFRAMES[i];
      k1 = OUTDOOR_KEYFRAMES[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, k1.hour - k0.hour);
  const rawT = Math.min(1, Math.max(0, (hour - k0.hour) / span));
  const smoothT = rawT * rawT * (3 - 2 * rawT);

  const sample: DayNightSample = {
    r: Math.round(lerp(k0.r, k1.r, smoothT)),
    g: Math.round(lerp(k0.g, k1.g, smoothT)),
    b: Math.round(lerp(k0.b, k1.b, smoothT)),
    alpha: lerp(k0.alpha, k1.alpha, smoothT),
    nightFactor: lerp(k0.nightFactor, k1.nightFactor, smoothT),
    lampIntensity: lerp(k0.lampIntensity, k1.lampIntensity, smoothT),
  };

  if (isIndoor) {
    if (isMineDungeonZone(zoneId)) {
      return {
        r: 10,
        g: 12,
        b: 28,
        alpha: 0.42 + sample.nightFactor * 0.14,
        nightFactor: 0.65 + sample.nightFactor * 0.35,
        lampIntensity: 0.95,
      };
    }
    return {
      r: Math.round(lerp(42, 16, sample.nightFactor)),
      g: Math.round(lerp(24, 14, sample.nightFactor)),
      b: Math.round(lerp(18, 34, sample.nightFactor)),
      alpha: 0.12 + sample.nightFactor * 0.18,
      nightFactor: sample.nightFactor * 0.45,
      lampIntensity: 0.85,
    };
  }

  return sample;
}

function drawWeatherEffects(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  weather: WorldRuntimeState['weather'],
  intensity: number,
  camX: number,
  camY: number,
  timeSec: number
) {
  const t = Math.max(0, Math.min(1, intensity));
  ctx.save();

  if (weather === 'mist') {
    // Cool valley haze + drifting soft fog banks
    ctx.fillStyle = `rgba(186, 206, 224, ${(0.18 * t).toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);

    const bankCount = 9;
    for (let i = 0; i < bankCount; i++) {
      const driftX = ((i * 237 + timeSec * (18 + (i % 3) * 8) - camX * 0.35) % (width + 420) + (width + 420)) % (width + 420) - 210;
      const driftY = ((i * 149 - camY * 0.25 + Math.sin(timeSec * 0.4 + i) * 24) % height + height) % height;
      const radius = 150 + (i % 3) * 55;
      const grad = ctx.createRadialGradient(driftX, driftY, 12, driftX, driftY, radius);
      grad.addColorStop(0, `rgba(218, 232, 245, ${(0.22 * t).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(218, 232, 245, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(driftX, driftY, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (weather === 'rain') {
    // Cool overcast wash + slanted rain streaks & ground splashes
    ctx.fillStyle = `rgba(15, 32, 58, ${(0.18 * t).toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);

    const dropCount = Math.floor(85 * t);
    ctx.strokeStyle = `rgba(186, 230, 253, ${(0.45 * t).toFixed(3)})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i < dropCount; i++) {
      const seed = i * 97.31;
      const rx = ((seed * 19 - timeSec * 240 - camX * 0.9) % (width + 120) + (width + 120)) % (width + 120) - 60;
      const ry = ((seed * 41 + timeSec * 690 - camY * 0.9) % (height + 80) + (height + 80)) % (height + 80) - 40;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 7, ry + 18);
    }
    ctx.stroke();

    // Subtle puddle splash rings
    ctx.strokeStyle = `rgba(125, 211, 252, ${(0.35 * t).toFixed(3)})`;
    ctx.lineWidth = 1;
    const splashCount = Math.floor(16 * t);
    for (let i = 0; i < splashCount; i++) {
      const cyclePos = (timeSec * 2.2 + i * 0.37) % 1;
      const sx = ((i * 193.7 - camX * 0.8) % width + width) % width;
      const sy = ((i * 131.3 - camY * 0.8) % height + height) % height;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 2 + cyclePos * 7, 1 + cyclePos * 3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (weather === 'ash_fall') {
    // Smoky volcanic/demon ash haze + drifting grey & ember flakes
    ctx.fillStyle = `rgba(38, 18, 24, ${(0.22 * t).toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);

    const flakeCount = Math.floor(70 * t);
    for (let i = 0; i < flakeCount; i++) {
      const seed = i * 53.7;
      const ax = ((seed * 23 - timeSec * (48 + (i % 4) * 14) + Math.sin(timeSec * 1.8 + i) * 20 - camX * 0.7) % (width + 60) + (width + 60)) % (width + 60) - 30;
      const ay = ((seed * 37 + timeSec * (62 + (i % 3) * 18) - camY * 0.7) % (height + 60) + (height + 60)) % (height + 60) - 30;
      const isEmber = i % 7 === 0;
      ctx.fillStyle = isEmber
        ? `rgba(251, 146, 60, ${(0.75 * t).toFixed(3)})`
        : `rgba(203, 213, 225, ${(0.58 * t).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(ax, ay, isEmber ? 2.1 : 1.6 + (i % 2) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawAtmosphericOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  isIndoor: boolean,
  world: WorldRuntimeState,
  cycle: DayNightSample,
  playerScreenX: number,
  playerScreenY: number,
  timeSec: number
) {
  // Subtle seasonal & daily atmospheric shift (Spring breeze -> Summer gold -> Autumn amber -> Winter frost)
  const day = Math.max(1, world.day);
  let r = cycle.r;
  let g = cycle.g;
  let b = cycle.b;
  let alpha = cycle.alpha;

  if (!isIndoor) {
    if (day > 270) {
      r = Math.round(lerp(r, 24, 0.25));
      g = Math.round(lerp(g, 36, 0.25));
      b = Math.round(lerp(b, 68, 0.25));
      alpha = Math.min(0.65, alpha + 0.06);
    } else if (day > 180) {
      r = Math.round(lerp(r, 82, 0.18));
      g = Math.round(lerp(g, 48, 0.18));
      b = Math.round(lerp(b, 38, 0.18));
      alpha = Math.min(0.62, alpha + 0.03);
    }
    const wtOverlay = world.weather !== 'clear' ? Math.max(0, Math.min(1, world.weatherIntensity)) : 0;
    if (wtOverlay > 0.02) {
      if (world.weather === 'rain') {
        r = Math.round(lerp(r, 18, 0.35 * wtOverlay));
        g = Math.round(lerp(g, 34, 0.35 * wtOverlay));
        b = Math.round(lerp(b, 64, 0.35 * wtOverlay));
        alpha = Math.min(0.66, alpha + 0.09 * wtOverlay);
      } else if (world.weather === 'mist') {
        r = Math.round(lerp(r, 165, 0.28 * wtOverlay));
        g = Math.round(lerp(g, 184, 0.28 * wtOverlay));
        b = Math.round(lerp(b, 204, 0.28 * wtOverlay));
        alpha = Math.min(0.55, alpha + 0.06 * wtOverlay);
      } else if (world.weather === 'ash_fall') {
        r = Math.round(lerp(r, 56, 0.35 * wtOverlay));
        g = Math.round(lerp(g, 24, 0.35 * wtOverlay));
        b = Math.round(lerp(b, 32, 0.35 * wtOverlay));
        alpha = Math.min(0.68, alpha + 0.1 * wtOverlay);
      }
    }
  }

  if (alpha > 0.004) {
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
  }

  // Combined night + outdoor weather visibility restriction vignette
  const wt = !isIndoor && world.weather !== 'clear' ? Math.max(0, Math.min(1, world.weatherIntensity)) : 0;
  const weatherDarkness =
    world.weather === 'mist' ? 0.34 * wt :
    world.weather === 'rain' ? 0.24 * wt :
    world.weather === 'ash_fall' ? 0.40 * wt : 0;

  if (cycle.nightFactor > 0.08 || weatherDarkness > 0.02) {
    const outerR = Math.max(width, height) * (0.72 - weatherDarkness * 0.28);
    const baseInner = Math.min(width, height) * (0.24 - cycle.nightFactor * 0.06 - weatherDarkness * 0.16);
    const vig = ctx.createRadialGradient(
      playerScreenX,
      playerScreenY,
      Math.max(36, baseInner),
      playerScreenX,
      playerScreenY,
      Math.max(120, outerR)
    );
    const edgeAlpha = Math.min(0.84, cycle.nightFactor * 0.38 + weatherDarkness * 0.75);
    const edgeRgb =
      world.weather === 'mist' && cycle.nightFactor < 0.35
        ? '180, 198, 214'
        : world.weather === 'ash_fall'
        ? '18, 10, 16'
        : '4, 6, 20';
    vig.addColorStop(0, `rgba(${edgeRgb}, 0)`);
    vig.addColorStop(1, `rgba(${edgeRgb}, ${edgeAlpha.toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  if (world.phase === 3) {
    // Wartime smoke & plague miasma tension along viewport perimeter
    const pulse = 0.09 + Math.sin(timeSec * 1.6) * 0.03;
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.35,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.75
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(120, 53, 15, ${pulse.toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  if (world.phase === 4) {
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.28,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    const pulse = 0.24 + Math.sin(timeSec * 2.2) * 0.06;
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(136, 19, 55, ${pulse.toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle Crimson Eclipse Halo indicator on outdoor upper sky edge
    if (!isIndoor) {
      const ex = width - 84;
      const ey = 66;
      const corona = ctx.createRadialGradient(ex, ey, 6, ex, ey, 34);
      corona.addColorStop(0, 'rgba(244, 63, 94, 0.55)');
      corona.addColorStop(0.55, 'rgba(159, 18, 57, 0.22)');
      corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(ex, ey, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#090b10';
      ctx.beginPath();
      ctx.arc(ex, ey, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }
}
