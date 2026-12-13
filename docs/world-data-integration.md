# Original world data integration

The new game uses the original world dataset from:
https://github.com/ykeli799-a11y/uncharted-waters-2

## Imported and connected

- All 130 original regular ports, preserving source order and original 2160 × 1080 tile coordinates.
- Original economy, industry, allegiance, region, market, shipyard and tileset fields.
- Original Traditional Chinese localization table.
- Original 2160 × 1080 world tilemap binary.
- Original `worldTileset.png` and `worldShips.png` image assets, fetched through Git LFS and stored under `src/assets/source/`.
- Original tilemap-based sea-route A* algorithm, adapted into `src/game/seaRoute.ts`.
- Original seasonal wind/current binary is sampled along each vessel's position and affects its sailing speed through `src/game/voyagePhysics.ts`.
- Three independently moving player vessels are initialized from original ship designs and port coordinates in `src/game/fleet.ts`:
  - Caravela Redonda: Lisbon → London.
  - Nao: Seville → Marseille.
  - Junk: Istanbul → Alexandria.
- The map draws each calculated sea route and ship separately; the fleet panel reports each ship's route, original capacity, crew, status and voyage progress.

## Current prototype boundaries

- The three player ships use original ship definitions, crew counts, durability, capacities and map ports. Cargo is currently empty; passenger and cargo demand/loading rules are not implemented yet.
- The route endpoints are fixed demonstration routes. Player route planning, port loading/unloading, automatic return journeys and scheduled routes are not implemented yet.
- NPC merchant-company fleets and company AI are not implemented yet.
- Seasonal calendar progression and switching between summer/winter wind tables are not implemented yet; the current demonstration uses the summer table.
- Quarterly accounting, random events, hotel subsidiaries and world news are future simulation systems.
- The overview currently reduces each original 32 × 32 tile to a representative pixel for mobile performance; it is not a full-resolution rendering of every original tile.

The original port coordinates are tile coordinates, not latitude/longitude. Population and tourism are not fabricated from economy or industry values.
