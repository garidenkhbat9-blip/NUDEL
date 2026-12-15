import { Image } from 'expo-image';
import { palette } from '@/theme/tokens';

export type GameMarkKind = 'stride' | 'territory' | 'crew' | 'finish';

/** Original emblem artwork, never a map, character asset, or earned reward. */
export function GameMark({ kind, size = 112, color = palette.mint }: { kind: GameMarkKind; size?: number; color?: string }) {
  const symbols: Record<GameMarkKind, string> = {
    stride: '<path d="m58 36 20 10-14 13 13 9-27 24 8-24-13-9Z" fill="#101A2A"/>',
    territory: '<path d="m64 38 23 13v26L64 90 41 77V51Z" fill="none" stroke="#101A2A" stroke-width="3"/><path d="m41 51 23 13 23-13M64 64v26" fill="none" stroke="#101A2A" stroke-width="3"/>',
    crew: '<path d="M46 88V40m0 2c13-10 23 10 36 0v26c-13 10-23-10-36 0" fill="none" stroke="#101A2A" stroke-width="4" stroke-linecap="round"/>',
    finish: '<path d="m64 34 9 20 21 3-16 15 4 22-18-10-19 10 4-22-16-15 22-3Z" fill="#101A2A"/>',
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="144" viewBox="0 0 128 144"><path d="m64 8 48 27v62l-48 31-48-31V35Z" fill="#101A2A" opacity=".12" transform="translate(0 7)"/><path d="m64 8 48 27v62l-48 31-48-31V35Z" fill="${color}"/><path d="m64 8 48 27-48 28-48-28Z" fill="#FFF" opacity=".3"/><path d="M112 35v62l-48 31V63Z" fill="#101A2A" opacity=".08"/><path d="m64 19 38 22v50l-38 25-38-25V41Z" stroke="#101A2A" stroke-opacity=".2" fill="none"/>${symbols[kind]}</svg>`;
  return <Image accessible={false} source={{ uri: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` }} style={{ width: size, height: size * 144 / 128 }} contentFit="contain" />;
}
