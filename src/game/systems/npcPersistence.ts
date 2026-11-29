import { LegacyNpcRuntime, NPCRuntimeState } from '../types';

/**
 * NPC persistence across profession runs (issue #1).
 *
 * CANON (survives every future run):
 *   - dead villagers stay dead — their fate is part of the world's history.
 *   - enlisted villagers stay enlisted (garrison recruits remain recruited).
 *   - trust / respect social memory (clamped 0..100).
 *   - questCompleted, secretDiscovered, testimonyCollected flags.
 *
 * TEMPORAL (rebuilt fresh each run):
 *   - position / schedule (zone, x, y, target, activity).
 *   - 'sick' status — disease is a run-scoped affliction, not canon.
 *   - speech bubbles, timers, banter memory.
 */

export interface NpcBootstrapResult {
  states: NPCRuntimeState[];
  /** How many NPCs had a persisted canon snapshot applied. */
  persistedCount: number;
  /** How many NPCs are canonically dead in this world. */
  deadCount: number;
}

function clampSocial(value: unknown, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * Build the per-NPC legacy snapshot at the moment a run ends.
 * Only canon fields are captured; positional state is intentionally dropped.
 */
export function snapshotNpcRuntime(
  npcs: NPCRuntimeState[],
  recordedAtDay: number,
  recordedAtRun: number
): Record<string, LegacyNpcRuntime> {
  const snapshot: Record<string, LegacyNpcRuntime> = {};
  for (const npc of npcs) {
    snapshot[npc.id] = {
      status: npc.status,
      trust: clampSocial(npc.trust, 0),
      respect: clampSocial(npc.respect, 0),
      questCompleted: Boolean(npc.questCompleted),
      secretDiscovered: Boolean(npc.secretDiscovered),
      testimonyCollected: Boolean(npc.testimonyCollected),
      recordedAtDay,
      recordedAtRun,
    };
  }
  return snapshot;
}

/**
 * Merge persisted canon NPC state into freshly-created run defaults.
 * NPCs without a snapshot start fresh; snapshots for unknown NPC ids are
 * ignored (definitions may have changed between versions).
 */
export function applyPersistedNpcStates(
  defaults: NPCRuntimeState[],
  persisted: Record<string, LegacyNpcRuntime> | undefined
): NpcBootstrapResult {
  const store = persisted && typeof persisted === 'object' ? persisted : {};
  let persistedCount = 0;
  let deadCount = 0;

  const states = defaults.map((npc) => {
    const saved = store[npc.id];
    if (!saved || typeof saved !== 'object') {
      return { ...npc };
    }

    persistedCount += 1;

    // Canon status: dead & enlisted survive; sickness does not.
    const status: NPCRuntimeState['status'] =
      saved.status === 'dead' || saved.status === 'enlisted' ? saved.status : 'alive';
    if (status === 'dead') deadCount += 1;

    return {
      ...npc,
      status,
      trust: clampSocial(saved.trust, npc.trust),
      respect: clampSocial(saved.respect, npc.respect),
      questCompleted: Boolean(saved.questCompleted),
      secretDiscovered: Boolean(saved.secretDiscovered),
      testimonyCollected: Boolean(saved.testimonyCollected),
    };
  });

  return { states, persistedCount, deadCount };
}
