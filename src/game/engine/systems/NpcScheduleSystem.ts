import { WORLD_MAPS } from '../../data/maps';
import { getNPCDef, resolveNPCScheduleEntry } from '../../data/npcs';
import { ZoneId } from '../../types';
import { TILE_SIZE } from '../worldRenderer';
import { EngineContext } from './EngineContext';

export function syncNPCSchedules(ctx: EngineContext, instant: boolean) {
  const ev = ctx.getCurrentTownEvent();
  const incursionActive = ctx.world.incursionEnemiesRemaining > 0;

  for (const npc of ctx.npcs) {
    if (npc.status === 'dead') continue;
    const { entry } = resolveNPCScheduleEntry(
      npc.id,
      ctx.world.hour,
      ctx.world.phase,
      ctx.world.weather,
      ev.type,
      incursionActive
    );

    const changedZone = npc.targetZone !== entry.zone;
    const changedSpot = Math.hypot(npc.targetX - entry.x, npc.targetY - entry.y) > 1.2;

    npc.targetZone = entry.zone;
    npc.targetX = entry.x;
    npc.targetY = entry.y;
    npc.currentActivity = entry.activity;

    if (instant) {
      npc.zone = entry.zone;
      npc.x = entry.x;
      npc.y = entry.y;
      ctx.npcPathCache.delete(npc.id);
    } else if (changedZone || changedSpot) {
      ctx.npcPathCache.delete(npc.id);
      if (npc.zone === ctx.player.zone && !npc.speechBubble) {
        npc.speechBubble = changedZone
          ? `Heading to ${WORLD_MAPS[entry.zone].name}`
          : entry.activity.slice(0, 30);
        npc.speechTimer = 3.2;
      }
    }
  }
}

export function getPortalHop(fromZone: ZoneId, toZone: ZoneId) {
  if (fromZone === toZone) return null;

  const queue: ZoneId[] = [fromZone];
  const previous = new Map<
    ZoneId,
    { from: ZoneId; portal: (typeof WORLD_MAPS)[ZoneId]['portals'][number] }
  >();
  const visited = new Set<ZoneId>([fromZone]);

  while (queue.length > 0) {
    const zone = queue.shift()!;
    for (const portal of WORLD_MAPS[zone].portals) {
      if (visited.has(portal.targetZone)) continue;
      visited.add(portal.targetZone);
      previous.set(portal.targetZone, { from: zone, portal });
      if (portal.targetZone === toZone) {
        let step = toZone;
        let edge = previous.get(step)!;
        while (edge.from !== fromZone) {
          step = edge.from;
          edge = previous.get(step)!;
        }
        return edge.portal;
      }
      queue.push(portal.targetZone);
    }
  }
  return null;
}

export function computeGridPath(
  zone: ZoneId,
  startX: number,
  startY: number,
  goalX: number,
  goalY: number
): Array<{ x: number; y: number }> {
  const map = WORLD_MAPS[zone];
  const sx = Math.max(0, Math.min(map.width - 1, Math.round(startX)));
  const sy = Math.max(0, Math.min(map.height - 1, Math.round(startY)));
  const gx = Math.max(0, Math.min(map.width - 1, Math.round(goalX)));
  const gy = Math.max(0, Math.min(map.height - 1, Math.round(goalY)));

  if (sx === gx && sy === gy) return [{ x: gx, y: gy }];

  const isTileOpen = (col: number, row: number) => {
    if (col < 0 || col >= map.width || row < 0 || row >= map.height) return false;
    if (col === gx && row === gy) return true;
    if (col === sx && row === sy) return true;
    const t = map.tiles[row][col];
    return (
      t !== 'wall_stone' &&
      t !== 'wall_wood' &&
      t !== 'roof' &&
      t !== 'water' &&
      t !== 'deep_water' &&
      t !== 'mountain'
    );
  };

  const total = map.width * map.height;
  const visited = new Uint8Array(total);
  const parent = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const startIdx = sy * map.width + sx;
  const goalIdx = gy * map.width + gx;
  visited[startIdx] = 1;
  queue[tail++] = startIdx;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  let found = false;

  while (head < tail) {
    const cur = queue[head++];
    if (cur === goalIdx) {
      found = true;
      break;
    }
    const cx = cur % map.width;
    const cy = Math.floor(cur / map.width);
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isTileOpen(nx, ny)) continue;
      const nIdx = ny * map.width + nx;
      if (visited[nIdx]) continue;
      visited[nIdx] = 1;
      parent[nIdx] = cur;
      queue[tail++] = nIdx;
    }
  }

  if (!found) return [{ x: gx, y: gy }];

  const path: Array<{ x: number; y: number }> = [];
  let trace = goalIdx;
  while (trace !== -1 && trace !== startIdx) {
    path.push({ x: trace % map.width, y: Math.floor(trace / map.width) });
    trace = parent[trace];
  }
  path.reverse();
  return path.length > 0 ? path : [{ x: gx, y: gy }];
}

export function updateNPCMovement(ctx: EngineContext, dt: number) {
  const moveSpeed = 2.45;
  for (const npc of ctx.npcs) {
    if (npc.speechTimer > 0) npc.speechTimer = Math.max(0, npc.speechTimer - dt);
    if (npc.status === 'dead') continue;

    let destX = npc.targetX;
    let destY = npc.targetY;
    let hopPortal: ReturnType<typeof getPortalHop> = null;

    if (npc.zone !== npc.targetZone) {
      hopPortal = getPortalHop(npc.zone, npc.targetZone);
      if (hopPortal) {
        destX = hopPortal.x;
        destY = hopPortal.y;
      } else {
        npc.zone = npc.targetZone;
        npc.x = npc.targetX;
        npc.y = npc.targetY;
        ctx.npcPathCache.delete(npc.id);
        continue;
      }
    }

    const distToFinal = Math.hypot(destX - npc.x, destY - npc.y);
    if (distToFinal <= 0.2) {
      if (hopPortal) {
        npc.zone = hopPortal.targetZone;
        npc.x = hopPortal.targetX;
        npc.y = hopPortal.targetY;
        ctx.npcPathCache.delete(npc.id);
        if (npc.zone === ctx.player.zone && !npc.speechBubble) {
          npc.speechBubble =
            npc.zone === npc.targetZone ? npc.currentActivity.slice(0, 30) : 'Passing through Plaza';
          npc.speechTimer = 2.8;
        }
      } else if (npc.zone === ctx.player.zone) {
        if (Math.random() < dt * 0.14) {
          if (npc.status === 'sick') {
            ctx.spawnParticles(npc.x * TILE_SIZE + 21, npc.y * TILE_SIZE + 14, '#c084fc', 3);
            if (npc.speechTimer <= 0) {
              npc.speechBubble = '*cough* Fever rising...';
              npc.speechTimer = 2.6;
            }
          } else {
            const def = getNPCDef(npc.id);
            if (def.relationships && npc.lastBanterDay !== ctx.world.day) {
              const partner = def.relationships.find((r) => {
                const other = ctx.npcs.find((o) => o.id === r.npcId);
                return (
                  other &&
                  other.status !== 'dead' &&
                  other.zone === npc.zone &&
                  Math.hypot(other.x - npc.x, other.y - npc.y) < 5.5
                );
              });
              if (partner) {
                const partnerNpc = ctx.npcs.find((o) => o.id === partner.npcId);
                const partnerDef = getNPCDef(partner.npcId);
                npc.lastBanterDay = ctx.world.day;
                npc.speechBubble = `Hey ${partnerDef.name.split(' ').pop()}, stay sharp!`;
                npc.speechTimer = 3.2;
                if (partnerNpc && partnerNpc.speechTimer <= 0) {
                  partnerNpc.lastBanterDay = ctx.world.day;
                  partnerNpc.speechBubble = `${def.name.split(' ')[0]}, good to see you!`;
                  partnerNpc.speechTimer = 3.2;
                }
              }
            } else if (npc.speechTimer <= 0 && Math.random() < 0.15) {
              ctx.spawnParticles(npc.x * TILE_SIZE + 21, npc.y * TILE_SIZE + 12, def.color, 2);
              npc.speechBubble = npc.currentActivity.slice(0, 28);
              npc.speechTimer = 2.4;
            }
          }
        }
      }
      continue;
    }

    const sig = `${npc.zone}:${Math.round(destX)}:${Math.round(destY)}`;
    let cached = ctx.npcPathCache.get(npc.id);
    if (!cached || cached.sig !== sig || cached.steps.length === 0) {
      cached = {
        sig,
        steps: computeGridPath(npc.zone, npc.x, npc.y, destX, destY),
      };
      ctx.npcPathCache.set(npc.id, cached);
    }

    const nextNode = cached.steps[0];
    const wx = nextNode ? nextNode.x : destX;
    const wy = nextNode ? nextNode.y : destY;
    const dx = wx - npc.x;
    const dy = wy - npc.y;
    const stepDist = Math.hypot(dx, dy);

    if (stepDist <= 0.14) {
      npc.x = wx;
      npc.y = wy;
      cached.steps.shift();
    } else {
      const move = Math.min(stepDist, moveSpeed * dt);
      npc.x += (dx / stepDist) * move;
      npc.y += (dy / stepDist) * move;
      npc.walkFrame += dt * 10;
      npc.facing =
        Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    }
  }
}
