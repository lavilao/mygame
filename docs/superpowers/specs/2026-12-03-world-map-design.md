# Diegetic World Map — Design

## Intent and scope
Replace the hand-drawn regional diagram in `JournalAndMapModal` with a diegetic map of the existing 17 zones. Give players geographic orientation, clear discovery versus rumor states, routes that match the world, and live conditions that are supported by game state.

## Approach
Use authored positions for geography, but generate route lines from `WORLD_MAPS` portal metadata (deduplicating paired/directional portals). Show routes from discovered places and rumor destinations reached by a portal from a discovered zone; keep more distant undiscovered zones visibly unknown. Integrate all zones, including interiors and mine floors, without inventing regions.

## Travel and state
Preserve `fastTravelToZone` rules. Explain the one-hour, 10-stamina, +6-fatigue cost, high-fatigue stamina surcharge, danger restriction, discovery requirement, exhaustion/run-ended state, and lower-mine-floor lift restriction. Show live world conditions only when backed by current HUD/engine state, such as weather, sick NPC locations, market strain, supplies, morale and demon threat; do not imply nonexistent blocked roads or empty stalls.

## Non-goals and constraints
No changes to travel mechanics, portals, discovery persistence, zones or game balance. No invented rumor/discovery progress, world conditions, routes, or destinations. Add focused checks for portal/map consistency, discovery/rumor rendering inputs, route reachability and travel eligibility while retaining existing balance and bot checks.

## Alternatives considered
- **Authored geography with portal-derived routes (selected):** gives the world a readable geographic shape while keeping every route grounded in actual traversable topology.
- **Automatic graph layout:** stays close to topology but does not communicate the established cardinal geography or regional scale as clearly.
- **Hand-authored routes:** offers full drawing control but risks diverging from portal rules, the current map’s core defect.
