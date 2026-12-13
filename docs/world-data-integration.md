# Original world data integration

The new game now uses the original world dataset from:
https://github.com/ykeli799-a11y/uncharted-waters-2

## Imported and connected

- All 130 original regular ports, preserving their source order and original 2160 × 1080 tile coordinates.
- Original economy, industry, allegiance, region, market, shipyard and tileset fields.
- Original Traditional Chinese localization table.
- Original 2160 × 1080 world tilemap binary.
- Original `worldTileset.png` and `worldShips.png` image assets, fetched through Git LFS and stored under `src/assets/source/`.
- Original tilemap-based sea-route A* algorithm, adapted into `src/game/seaRoute.ts`.
- Original seasonal wind/current binary is now sampled along the ship's position and affects the demonstration ship's sailing speed through the source-based ship-physics calculation in `src/game/voyagePhysics.ts`.

The map overview is rendered from the original tilemap and matching tileset color samples in a parchment palette. Port markers use the original tile coordinates. The demonstration ship follows a route calculated against the original sea/land collision data; this is not yet the final fleet simulation.

## Not yet integrated

- Seasonal calendar progression and the switch between summer/winter wind tables are not yet implemented; the current 1522 May demonstration uses the summer table.
- Passenger and cargo demand, company AI, quarterly accounting, events, and hotel subsidiaries remain future simulation systems.
- The overview currently reduces each original 32 × 32 tile to a representative pixel for mobile performance; it is not a full-resolution rendering of every original tile.

The original port coordinates are tile coordinates, not latitude/longitude. Population and tourism are not fabricated from economy or industry values.
