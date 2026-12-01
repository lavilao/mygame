# Mage Rune Experimentation — Design Spec

- **Issue:** #17 — `[P2] Expand Mage rune experimentation beyond four special combinations`
- **Date:** 2026-11-30
- **Status:** Approved design, ready for implementation
- **Branch:** `feat/mage-rune-experimentation`

## 1. Problem

The Mage's rune altar currently offers seven runes and exactly four special two-rune
results (`Air+Fire`, `Earth+Life`, `Death+Time`, `Fire+Water`). Every other pair
collapses into a generic `Arcane Pulse`. Discovered spells are stored as strings but
never affect combat or exploration, so the Mage's identity is reduced to pressing a
single synthesis button.

The design goal is a Mage-specific gameplay loop: **experiment to discover, accept
risk, build knowledge, and change how the world is played**.

## 2. Goals and non-goals

### Goals

1. Replace the hardcoded four-pair table with a data-driven rune resonance system.
2. Make every two-rune combination meaningful, including a deliberate fallback for
   future runes.
3. Let the player experiment with unknown combinations rather than read recipes.
4. Produce clean, imperfect, backfire, and breakthrough outcomes.
5. Record discoveries in a consultable journal with mastery progression.
6. Make discovered spells real combat abilities with focus costs and cooldowns.
7. Give spells exploration and world effects.
8. Carry rune knowledge, anomalies, and named spells into future lives.
9. Cover valid, invalid, repeated, and legacy cases with tests.

### Non-goals

- New zones, maps, or named NPCs.
- Rebalancing the other fifteen professions.
- Full spell VFX or animation work.
- A complete save-schema rewrite. Existing fields stay compatible.

## 3. Core model

### 3.1 Runes and aspects

Seven base runes, each with two aspects:

| Rune | Aspects |
| --- | --- |
| Fire | Heat · Force |
| Water | Flow · Cold |
| Earth | Mass · Stability |
| Air | Motion · Storm |
| Life | Growth · Mending |
| Death | Decay · Soul |
| Time | Order · Echo |

`Spirit` is an unlockable eighth rune (aspects: Memory · Will) discovered through the
`Life+Death` breakthrough.

### 3.2 Pair space

- 7 monorune experiments (`Fire+Fire`, etc.).
- 21 distinct two-rune pairs.
- 28 base experiments total.
- Any pair not explicitly authored is resolved by the aspect grammar, so future runes
  do not require a code change.

### 3.3 Resonance families

Each pair is classified as one of:

- `attunement` — same rune twice; stable, cheap, focused.
- `elemental` — two elemental runes (Fire/Water/Earth/Air).
- `existential` — two existential runes (Life/Death/Time/Spirit).
- `catalyst` — one elemental and one existential rune.
- `discordant` — opposed aspects (Heat/Cold, Growth/Decay, Order/Echo, etc.).
- `harmonic` — complementary aspects.

Family and aspects determine a base stability value and a fallback effect. Authored
resonances override the fallback for the 28 base pairs.

### 3.4 Authored resonance data

Each resonance defines:

```ts
interface RuneResonance {
  id: string;
  name: string;
  runes: [RuneId, RuneId];
  effect: SpellEffect;
  focusCost: number;
  cooldownSec: number;
  stability: number; // 0..1
  description: string;
  drawback?: string;
  breakthroughRune?: RuneId;
}
```

The player never sees this table directly. The altar shows only rune aspects, a vague
hypothesis, and the experiment result.

## 4. Experiment loop

At the altar the player selects **two runes**, one **Mana Shard**, and a **mode**:

| Mode | Risk | Insight | Use |
| --- | --- | --- | --- |
| Careful | Low | Low | Learn safely, accept imperfect results |
| Standard | Medium | Medium | Default experimentation |
| Push | High | High | Chase breakthroughs and new runes |

Costs: 1 Mana Shard, 12 Focus, 4 Stamina, 4 Fatigue. Push adds 4 Focus.

### 4.1 Resolution

`resolveRuneExperiment()` is a pure function receiving the pair, Arcana level, current
Focus ratio, mastery, anomalies, mode, and an RNG function.

It returns:

```ts
interface RuneExperimentResult {
  outcome: 'clean' | 'imperfect' | 'backfire' | 'breakthrough';
  resonance: RuneResonance;
  spellName: string;
  insightGained: number;
  arcanaXp: number;
  consequences: {
    hp?: number;
    focus?: number;
    fatigue?: number;
    demonThreat?: number;
    armySupplies?: number;
    morale?: number;
    spawnAnomaly?: boolean;
  };
  unlockedRune?: RuneId;
  message: string;
}
```

Stability is computed from the resonance base, mode, Focus ratio, Arcana level,
mastery, and anomalies. The result is rolled once:

1. Breakthrough chance first (higher on Push and at high mastery).
2. Backfire chance next (higher on Push, low Focus, discordant pairs, anomalies).
3. Imperfect chance next.
4. Otherwise clean.

The **spell identity is deterministic** for a pair. Only the quality of the outcome is
risky. This keeps knowledge meaningful and avoids random reskins.

### 4.2 Outcome consequences

- **Clean:** spell is known and stable; full effect; +2 insight; normal Arcana XP.
- **Imperfect:** spell is known but unstable; it works with a drawback (extra Focus,
  reduced power, longer cooldown, or self-damage). +1 insight; reduced XP.
- **Backfire:** no stable spell; HP/Focus/Fatigue damage, possible Demon Threat increase,
  possible anomaly spawn. Grants +1 "residue" insight and a chance at a stabilizing
  material. The same pair remains learnable.
- **Breakthrough:** clean result plus a new modifier or rune. +5 insight.

Repeated experiments raise **mastery** (0→3). At mastery 3 the pair is `mastered`:
stability is high, the drawback can be removed with insight, and the spell is fully
documented in the journal.

## 5. Knowledge and progression

```ts
interface RunePairKnowledge {
  pairKey: string;
  state: 'unknown' | 'tested' | 'mastered';
  bestOutcome: RuneExperimentResult['outcome'] | null;
  mastery: number; // 0..3
  lastTestedDay: number;
  notes: string[];
  spellId: string | null;
}

interface RuneKnowledge {
  pairs: Record<string, RunePairKnowledge>;
  unlockedRunes: RuneId[];
  insight: number;
  anomalies: string[];
  thirdRuneUnlocked: boolean;
  loadoutSlots: number; // 1..3
}
```

Insight spends:

| Cost | Unlock |
| --- | --- |
| 3 | Reveal a hypothesis for one unknown pair |
| 5 | Third rune slot |
| 8 | Second/third spell loadout slot |
| 10 | Stabilize an imperfect spell |
| 12 | Spirit rune ritual (requires `Life+Death` mastered) |

Arcana levels gate the third rune (level 3+) and loadout slots (levels 3 and 5).

## 6. Combat integration

- `PlayerRuntimeState` gains `spellLoadout: string[]` (max 3), `spellCooldowns`,
  `spellShield`, and `revealTimer`.
- Keys `5`, `6`, `7` cast equipped spells. Keys `1-4` remain consumables.
- Each spell has a Focus cost and cooldown. Imperfect spells apply their drawback on cast.
- Effect kinds implemented in the engine:
  `bolt`, `burst`, `chain`, `heal`, `shield`, `drain`, `burn`, `slow`, `blink`, `reveal`.
- Enemies gain `burnTimer`, `slowTimer`, and `vulnerableTimer`. Burn ticks damage,
  slow reduces movement, vulnerable increases incoming damage.
- The basic arcane bolt remains the Mage's default attack.

## 7. Exploration and world integration

Existing maps are reused.

- `ley_fissure` ambient objects in the forest can be sealed with a `time`/`order` spell,
  lowering Demon Threat and granting insight.
- `rune_ward` objects in the mine/tower open with a `force`/`ward` spell and yield a
  cache.
- `mana_obelisk` resonance becomes richer for Mages who know matching spells.
- `Rune Sight` (Arcana 2) reveals hidden rune nodes.
- Orin's dialogue reacts to discovery count, last outcome, and backfires.
- Backfires can raise Demon Threat or spawn an anomaly; clean experiments can reinforce
  wards (Army Supplies).

## 8. Legacy and persistence

- `LegacyData` gains `runeKnowledge` with defaults and normalization for old saves.
- `discoveredSpells` remains the canonical list of known spell names for existing
  endings, tasks, and hero inheritance.
- A future Mage inherits discovered pairs and unlocked runes, but starts at mastery 0
  for each pair.
- A future Hero inherits a small Focus bonus and one named spell's passive echo.
- Persistent anomalies increase experiment risk until repaired.
- Active-run save/load normalizes missing rune fields.

## 9. UI

The `MAGE_GRIMOIRE` panel becomes four tabs:

1. **Altar:** rune picker, mode selector, cost/risk readout, experiment button, result card.
2. **Journal:** 28 pair entries with state, aspects, best outcome, mastery, notes.
3. **Loadout:** discovered spells, quality, effect summary, equip/unequip slots.
4. **Insight:** spend insight on unlocks and stabilization.

The HUD adds a compact spell-slot strip for the Mage.

## 10. Testing

Pure unit tests (`tests/runes.test.ts`):

- All 28 base pairs resolve to a named resonance.
- Unknown/future pair uses the fallback grammar.
- Pair keys are order-independent.
- Same pair returns the same spell identity across calls.
- Risk bounds stay within 0..1.
- Discovery transitions: unknown → tested → mastered.
- Repeated experiments increase mastery and never duplicate spells.
- Backfire still grants residue insight.
- Insight spending validates costs and prerequisites.

Engine integration tests:

- A Mage can experiment with a valid pair and records knowledge.
- Invalid pair / missing shard / low Focus fails cleanly.
- A discovered spell can be equipped and cast.
- Backfire consequences apply and persist.
- Legacy save/load preserves rune knowledge.
- A non-Mage cannot use the altar.

## 11. Acceptance criteria

- [x] Every base pair has a distinct, named result or an intentional fallback.
- [x] Unknown combinations can be experimented with and recorded.
- [x] Experiments can produce clean, imperfect, backfire, and breakthrough outcomes.
- [x] Discovered spells are usable in combat with real effects.
- [x] Spells have exploration/world uses.
- [x] Knowledge and anomalies persist into future lives.
- [x] Tests cover valid, invalid, repeated, and legacy cases.

## 12. Implementation order

1. Rune data and pure resolution system.
2. Types and legacy defaults/normalization.
3. Engine experiment, knowledge, loadout, and spell casting.
4. Enemy statuses and combat effects.
5. World objects and Orin reactions.
6. Grimoire UI and HUD.
7. Tests, typecheck, bots, preview script.
