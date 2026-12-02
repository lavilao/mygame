import { WORLD_MAPS } from '../../data/maps';
import {
  getNPCDef,
  getNPCHome,
  getNPCThreatProfile,
  resolveNPCScheduleEntry,
} from '../../data/npcs';
import { EnemyEntity, NPCRuntimeState, ZoneId } from '../../types';
import { soundEngine } from '../../audio/soundEngine';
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
    npc.asleep = Boolean(entry.asleep);
    if (npc.asleep && npc.reaction && npc.reaction !== 'calm') {
      npc.reaction = 'calm';
      npc.reactionTimer = 0;
    }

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
    // Crisis behaviour owns movement while a hostile is in the street.
    if (npc.reaction && npc.reaction !== 'calm') continue;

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

// ---- Homes, sleep and crisis reactions ----

export function getNPCSleepInfo(ctx: EngineContext, npcId: string) {
  const npc = ctx.npcs.find((n) => n.id === npcId);
  const home = getNPCHome(npcId);
  return {
    asleep: Boolean(npc?.asleep),
    homeLabel: home.label,
    sleepTalk: home.sleepTalk,
    wakeLine: home.wakeLine,
    wakeHour: home.sleep[1],
    disturbedToday: npc?.sleepDisturbDay === ctx.world.day,
  };
}

/**
 * Knock on a sleeping villager's door. They answer in character; waking them
 * just after they turned in costs a little trust, while a later check-in is
 * appreciated. One knock per night counts.
 */
export function knockOnSleepingNpc(
  ctx: EngineContext,
  npcId: string
): { ok: boolean; message: string; trustDelta: number; disturbedToday: boolean } {
  const npc = ctx.npcs.find((n) => n.id === npcId);
  const def = getNPCDef(npcId);
  const home = getNPCHome(npcId);
  if (!npc || !npc.asleep) {
    return { ok: false, message: `${def.name} is already awake.`, trustDelta: 0, disturbedToday: false };
  }

  if (npc.sleepDisturbDay === ctx.world.day) {
    npc.speechBubble = 'I already answered the door tonight...';
    npc.speechTimer = 3.5;
    return {
      ok: true,
      message: `${def.name} murmurs through the door: "I already answered once tonight..."`,
      trustDelta: 0,
      disturbedToday: true,
    };
  }

  const hoursSinceBed = ((ctx.world.hour - home.sleep[0]) % 24 + 24) % 24;
  const justTurnedIn = hoursSinceBed < 3;
  const trustDelta = justTurnedIn ? -2 : 1;
  npc.sleepDisturbDay = ctx.world.day;
  npc.trust = Math.max(0, Math.min(100, npc.trust + trustDelta));
  npc.speechBubble = home.wakeLine;
  npc.speechTimer = 4.5;
  soundEngine.playUiClick();
  const prefix = justTurnedIn ? 'A groggy voice' : 'A sleepy but warm voice';
  ctx.pushToast(
    `${prefix} from ${home.label}: "${home.wakeLine}" (${trustDelta > 0 ? '+' : ''}${trustDelta} Trust)`,
    trustDelta > 0 ? 'good' : 'info'
  );
  ctx.emitHud();
  return {
    ok: true,
    message: `${def.name}: "${home.wakeLine}"`,
    trustDelta,
    disturbedToday: true,
  };
}

function getNearestThreat(
  ctx: EngineContext,
  zone: ZoneId,
  x: number,
  y: number,
  maxDist: number
): EnemyEntity | null {
  let best: EnemyEntity | null = null;
  let bestDist = maxDist;
  for (const enemy of ctx.enemies) {
    if (enemy.zone !== zone || enemy.hp <= 0) continue;
    const d = Math.hypot(enemy.x - x, enemy.y - y);
    if (d < bestDist) {
      best = enemy;
      bestDist = d;
    }
  }
  return best;
}

/** Steer an NPC toward a point, sliding along walls instead of clipping through. */
function moveNpcToward(ctx: EngineContext, npc: NPCRuntimeState, tx: number, ty: number, step: number) {
  const dx = tx - npc.x;
  const dy = ty - npc.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.02) return;
  const nx = npc.x + (dx / dist) * step;
  const ny = npc.y + (dy / dist) * step;
  if (ctx.isPositionWalkable(npc.zone, nx, npc.y)) npc.x = nx;
  else if (ctx.isPositionWalkable(npc.zone, npc.x, npc.y + Math.sign(dy) * step)) npc.y += Math.sign(dy) * step;
  if (ctx.isPositionWalkable(npc.zone, npc.x, ny)) npc.y = ny;
  else if (ctx.isPositionWalkable(npc.zone, npc.x + Math.sign(dx) * step, npc.y)) npc.x += Math.sign(dx) * step;
  npc.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  npc.walkFrame += step * 9;
}

/**
 * The village answers violence. Guards close in and harry, healers look for the
 * wounded, merchants shutter up and civilians clear the street. All of it is
 * bounded by sight, role and phase so the watch assists the player instead of
 * playing the game for them.
 */
export function updateNPCThreatReactions(ctx: EngineContext, dt: number) {
  const zone = ctx.player.zone;
  const zoneNpcs = ctx.npcs.filter((n) => n.zone === zone && n.status !== 'dead' && !n.asleep);

  for (const npc of zoneNpcs) {
    if (npc.hp === undefined) npc.hp = 100;
    if (npc.maxHp === undefined) npc.maxHp = 100;
    const profile = getNPCThreatProfile(npc.id);
    const alreadyReacting = Boolean(npc.reaction && npc.reaction !== 'calm');
    // Once reacting, keep the memory of the fight until it is genuinely far
    // away; otherwise a fleeing civilian "forgets" the demon behind them.
    const sight = alreadyReacting
      ? 12
      : profile.role === 'guard'
        ? 9
        : profile.role === 'healer'
          ? 7
          : 6;
    const threat = getNearestThreat(ctx, zone, npc.x, npc.y, sight);

    if (!threat) {
      if (npc.reaction && npc.reaction !== 'calm') {
        npc.reaction = 'calm';
        npc.reactionTimer = 0;
        npc.currentActivity = 'Going back to the day’s work';
        npc.speechBubble = '';
      }
      const injury = npc.injury || 0;
      if ((npc.hp ?? 100) < 100 - injury) {
        npc.hp = Math.min(100 - injury, (npc.hp ?? 100) + dt * 1.5);
      }
      continue;
    }

    if (profile.role === 'guard') updateGuardReaction(ctx, npc, threat, profile, dt);
    else if (profile.role === 'healer') updateHealerReaction(ctx, npc, threat, profile, dt);
    else updateCivilianReaction(ctx, npc, threat, profile, dt);
  }
}

function updateGuardReaction(
  ctx: EngineContext,
  npc: NPCRuntimeState,
  threat: EnemyEntity,
  profile: ReturnType<typeof getNPCThreatProfile>,
  dt: number
) {
  const def = getNPCDef(npc.id);
  npc.reaction = 'guard';

  if (threat.kind === 'demon_king') {
    npc.currentActivity = 'Holding the line—no one faces the Demon King alone';
    if (npc.speechTimer <= 0) {
      npc.speechBubble = 'Hold the line! No one faces him alone!';
      npc.speechTimer = 3.5;
    }
    return;
  }

  const started = npc.reactionTimer !== -1;
  if (started) {
    npc.reactionTimer = -1;
    npc.currentActivity = `Engaging ${threat.name}`;
    npc.speechBubble = profile.line;
    npc.speechTimer = 4;

    // Alert chain: nearby guards join the same fight, once, with a bark.
    for (const other of ctx.npcs) {
      if (other.id === npc.id || other.zone !== npc.zone) continue;
      if (other.status === 'dead' || other.asleep) continue;
      if (getNPCThreatProfile(other.id).role !== 'guard') continue;
      if (Math.hypot(other.x - npc.x, other.y - npc.y) > 12) continue;
      if (other.reaction !== 'guard') {
        other.reaction = 'guard';
        other.reactionTimer = -1;
        other.currentActivity = `Backing up ${def.name}`;
        other.speechBubble = 'With you!';
        other.speechTimer = 3;
      }
    }

    ctx.pushToast(`${def.name}: “${profile.line}” · the watch is responding.`, 'warn');
  }

  // Wounded guards fall back instead of dying on their feet.
  if ((npc.hp ?? 100) < 35) {
    npc.injury = Math.max(npc.injury || 0, 100 - (npc.hp ?? 100));
    npc.currentActivity = 'Wounded—falling back to the barracks';
    const away = Math.atan2(npc.y - threat.y, npc.x - threat.x);
    moveNpcToward(ctx, npc, npc.x + Math.cos(away) * 3, npc.y + Math.sin(away) * 3, 2.6 * dt);
    return;
  }

  const dist = Math.hypot(threat.x - npc.x, threat.y - npc.y);
  if (dist > 1.55) {
    moveNpcToward(ctx, npc, threat.x, threat.y, 3.1 * dt);
    npc.currentActivity = `Closing on ${threat.name}`;
    return;
  }

  npc.attackCooldown = (npc.attackCooldown ?? 0) - dt;
  if (npc.attackCooldown > 0) return;
  npc.attackCooldown = 1.15;
  // A guard's value is control, not kill-stealing: they pin the raider's
  // attention, slow its approach and blunt its next blow. Enemy health and
  // kill credit stay entirely with the player's fight.
  threat.slowTimer = Math.max(threat.slowTimer ?? 0, 1.4);
  threat.hitFlash = 0.12;
  ctx.spawnFloatingText(threat.x * TILE_SIZE + 21, threat.y * TILE_SIZE - 8, 'HARRIED', '#fca5a5');
  soundEngine.playHit(false);
  if (npc.speechTimer <= 0) {
    npc.speechBubble = 'Keep behind me!';
    npc.speechTimer = 3;
  }
}

function updateCivilianReaction(
  ctx: EngineContext,
  npc: NPCRuntimeState,
  threat: EnemyEntity,
  profile: ReturnType<typeof getNPCThreatProfile>,
  dt: number
) {
  const started = npc.reaction !== 'flee' && npc.reaction !== 'hide';
  npc.reaction = profile.role === 'merchant' ? 'hide' : 'flee';
  if (started) {
    npc.speechBubble = profile.line;
    npc.speechTimer = 3.5;
    npc.currentActivity =
      profile.role === 'merchant' ? 'Shuttering the stall and backing away' : 'Fleeing the fighting';
  }

  const dist = Math.hypot(npc.x - threat.x, npc.y - threat.y);
  if (dist < 7) {
    const away = Math.atan2(npc.y - threat.y, npc.x - threat.x);
    const map = WORLD_MAPS[npc.zone];
    const tx = Math.max(1, Math.min(map.width - 2, npc.x + Math.cos(away) * 3));
    const ty = Math.max(1, Math.min(map.height - 2, npc.y + Math.sin(away) * 3));
    moveNpcToward(ctx, npc, tx, ty, 3.0 * dt);
    npc.currentActivity =
      profile.role === 'merchant' ? 'Getting clear of the stall' : 'Fleeing the fighting';
  } else {
    npc.currentActivity =
      profile.role === 'merchant' ? 'Hiding behind the counter' : 'Taking cover until the street is safe';
  }
}

function updateHealerReaction(
  ctx: EngineContext,
  npc: NPCRuntimeState,
  threat: EnemyEntity,
  profile: ReturnType<typeof getNPCThreatProfile>,
  dt: number
) {
  npc.reaction = 'heal';
  const threatNear = (x: number, y: number, range: number) =>
    ctx.enemies.some((e) => e.zone === npc.zone && e.hp > 0 && Math.hypot(e.x - x, e.y - y) < range);

  type Patient = { kind: 'player' | 'npc'; ref?: NPCRuntimeState; x: number; y: number; dist: number };
  let patient: Patient | null = null;
  if (ctx.player.hp < ctx.player.maxHp * 0.7 && !threatNear(ctx.player.x, ctx.player.y, 3.6)) {
    patient = {
      kind: 'player',
      x: ctx.player.x,
      y: ctx.player.y,
      dist: Math.hypot(ctx.player.x - npc.x, ctx.player.y - npc.y),
    };
  }
  for (const other of ctx.npcs) {
    if (other.id === npc.id || other.zone !== npc.zone || other.status === 'dead') continue;
    if ((other.hp ?? 100) >= 60) continue;
    if (threatNear(other.x, other.y, 3.6)) continue;
    const d = Math.hypot(other.x - npc.x, other.y - npc.y);
    if (!patient || d < patient.dist) {
      patient = { kind: 'npc', ref: other, x: other.x, y: other.y, dist: d };
    }
  }

  if (!patient) {
    npc.reaction = 'flee';
    const away = Math.atan2(npc.y - threat.y, npc.x - threat.x);
    moveNpcToward(ctx, npc, npc.x + Math.cos(away) * 2.5, npc.y + Math.sin(away) * 2.5, 2.4 * dt);
    npc.currentActivity = 'Keeping clear of the fighting';
    return;
  }

  npc.currentActivity = patient.kind === 'player' ? 'Tending your wounds' : 'Tending a wounded villager';
  if (patient.dist > 1.4) {
    moveNpcToward(ctx, npc, patient.x, patient.y, 3.0 * dt);
    return;
  }

  npc.healTimer = (npc.healTimer ?? 0) - dt;
  if (npc.healTimer > 0) return;
  npc.healTimer = 2.6;
  if (patient.kind === 'player') {
    const healed = Math.min(18, ctx.player.maxHp - ctx.player.hp);
    ctx.player.hp += healed;
    ctx.spawnFloatingText(ctx.player.x * TILE_SIZE + 21, ctx.player.y * TILE_SIZE - 12, `+${healed}`, '#4ade80');
  } else if (patient.ref) {
    const maxHp = patient.ref.maxHp ?? 100;
    patient.ref.hp = Math.min(maxHp, (patient.ref.hp ?? maxHp) + 22);
    patient.ref.injury = Math.max(0, (patient.ref.injury || 0) - 6);
    ctx.spawnFloatingText(patient.ref.x * TILE_SIZE + 21, patient.ref.y * TILE_SIZE - 12, '+22', '#4ade80');
  }
  npc.trust = Math.min(100, npc.trust + 2);
  npc.speechBubble = profile.line;
  npc.speechTimer = 3.2;
  ctx.pushToast(`${getNPCDef(npc.id).name} works quickly in the shelter of the fight.`, 'good');
}

/** Enemy blows also land on guards and healers who put themselves in reach. */
export function damageReactingNpcs(ctx: EngineContext, enemy: EnemyEntity, radius: number) {
  for (const npc of ctx.npcs) {
    if (npc.zone !== enemy.zone || npc.status === 'dead') continue;
    if (npc.reaction !== 'guard' && npc.reaction !== 'heal') continue;
    if (Math.hypot(npc.x - enemy.x, npc.y - enemy.y) > radius) continue;
    const dmg = Math.max(2, Math.round(enemy.damage * 0.55));
    npc.hp = Math.max(0, (npc.hp ?? 100) - dmg);
    ctx.spawnFloatingText(npc.x * TILE_SIZE + 21, npc.y * TILE_SIZE - 10, `-${dmg}`, '#fda4af');
    if (npc.hp <= 0) {
      npc.status = 'dead';
      npc.reaction = 'calm';
      npc.reactionTimer = 0;
      npc.injury = 100;
      npc.currentActivity = `Fell defending ${WORLD_MAPS[npc.zone].name} from ${enemy.name}`;
      npc.speechBubble = '';
      npc.speechTimer = 0;
      ctx.world.villageMorale = Math.max(0, ctx.world.villageMorale - 2);
      ctx.pushToast(`${getNPCDef(npc.id).name} fell defending the street! (-2 Morale)`, 'danger');
      soundEngine.playHit(true);
    } else if (npc.hp < 35 && npc.reaction === 'guard') {
      npc.injury = Math.max(npc.injury || 0, 100 - npc.hp);
    }
  }
}

/** Called when the player is hit: guards within sight of the attack react. */
export function alertGuardsToPlayerThreat(ctx: EngineContext) {
  const attacker = getNearestThreat(ctx, ctx.player.zone, ctx.player.x, ctx.player.y, 8);
  if (!attacker) return;
  for (const npc of ctx.npcs) {
    if (npc.zone !== ctx.player.zone || npc.status === 'dead' || npc.asleep) continue;
    if (getNPCThreatProfile(npc.id).role !== 'guard') continue;
    if (Math.hypot(npc.x - ctx.player.x, npc.y - ctx.player.y) > 10) continue;
    if (npc.reaction === 'guard') continue;
    npc.reaction = 'guard';
    npc.reactionTimer = -1;
    npc.currentActivity = `Answering the alarm—${attacker.name}`;
    npc.speechBubble = getNPCThreatProfile(npc.id).line;
    npc.speechTimer = 3.5;
  }
}
