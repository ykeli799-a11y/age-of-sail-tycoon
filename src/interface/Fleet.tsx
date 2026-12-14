// TODO
/* eslint-disable @eslint-react/no-array-index-key */

import { useMemo } from 'react';
import Assets from '../assets';
import { TILE_SIZE } from '../constants';
import { getPlayerFleet } from '../state/selectorsFleet';
import MessageBox from './common/MessageBox';

// number arrived at through visual inspection
const TILESET_OFFSET = 27;

export default function Fleet() {
  const backgroundImage = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = TILE_SIZE;
    canvas.height = TILE_SIZE;

    const context = canvas.getContext('2d', { alpha: false })!;

    context.drawImage(
      Assets.images('worldTileset'),
      0,
      TILE_SIZE * TILESET_OFFSET,
      TILE_SIZE,
      TILE_SIZE,
      0,
      0,
      TILE_SIZE,
      TILE_SIZE,
    );

    return canvas.toDataURL();
  }, []);

  return (
    <MessageBox>
      <div
        className="relative w-[1280px]"
        style={{ background: `url('${backgroundImage}')`, minHeight: `${Math.max(608, Math.ceil(getPlayerFleet().length / 4) * 144 + 64)}px` }}
      >
        {getPlayerFleet().map((ship, i) => (
          <img
            src={Assets.ships(ship.id)}
            alt=""
            className="absolute w-64 h-48"
            style={{ top: `${64 + Math.floor(i / 4) * 144}px`, left: `${32 + (i % 4) * 304}px` }}
            key={i}
          />
        ))}
      </div>
    </MessageBox>
  );
}
