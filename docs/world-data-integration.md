# Original world data integration

The initial 130-port dataset and seasonal wind/current binary are sourced from the MIT-licensed project:
https://github.com/ykeli799-a11y/uncharted-waters-2

The original port coordinates are tile coordinates on a 2160 × 1080 world map, not latitude/longitude. Economy, industry, allegiances, market, region, shipyard and tile-set IDs are preserved as source data. Tourism and population are not fabricated from those values.

The source world's 2,160 × 1,080 tile map data is stored in `src/data/source/worldTilemap.wasm`. The matching `worldTileset.png` and `worldShips.png` are tracked by Git LFS upstream; the GitHub connector currently returns only their LFS pointer files, so their actual image bytes have not yet been imported. The world map must not be considered visually integrated until the matching tile graphics are available and rendered.
