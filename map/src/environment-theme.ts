import type { ThemeValues } from 'maplibre-landmarks';

/** Normal was removed; Neon is the only map style. */
export type VisualMode = 'neon';
export type Phase = 'day' | 'night';
export type EnvironmentKey = `${VisualMode}-${Phase}`;
export interface ArchitectureFamily { name: string; facade: string; roof: string; accent: string }
export interface EnvironmentTheme {
  ground: { base: string; alternate: string; urban: string; soil: string; dry: string; ice: string; recreation?: string };
  green: { grass: string; park: string; garden: string; forest: string; wood: string; meadow: string; scrub: string; wetland: string };
  water: { river: string; pond: string; deep: string; shore: string };
  road: { major: string; secondary: string; residential: string; pedestrian: string; sidewalk: string; casing: string; marking: string; rail: string };
  families: readonly ArchitectureFamily[];
  /** Optional weighted family slots; absent keeps the established tier mix. */
  familySlots?: readonly number[];
  towerFamilySlots?: readonly number[];
  buildingOutline?: string;
  windows: { glass: string; warm: string; cool: string; edge: string; occupied: number; towerOccupied: number };
  text: { primary: string; halo: string; water: string };
  atmosphere: { sky: string; horizon: string; fog: string; groundBlend: number };
  lighting: { color: string; intensity: number; position: [number, number, number]; shared: ThemeValues; fillSky: string; fillGround: string; fillIntensity: number; roofEmission: number; trimEmission: number };
  shadow: string;
  uiAccent: string;
}

// Neon is the only map style: Day is light enough to read in sunlight, Night is dark.
// Six stable family slots, so native caps and cached crowns agree.
const NEON_DAY_FAMILIES: readonly ArchitectureFamily[] = [
  { name: 'ivory', facade: '#C5D3E0', roof: '#A5B9CD', accent: '#69E6FF' },
  { name: 'terracotta', facade: '#98B0C8', roof: '#7C95B3', accent: '#8EACFF' },
  { name: 'blue', facade: '#86A9C7', roof: '#688FAF', accent: '#69E6FF' },
  { name: 'sage', facade: '#99BDBF', roof: '#7AA3AD', accent: '#42D8D0' },
  { name: 'lavender', facade: '#A8AEC8', roof: '#8D96B7', accent: '#9B7CFF' },
  { name: 'sandstone', facade: '#BAC7D6', roof: '#98ACBF', accent: '#8EDCD9' },
];
const NEON_NIGHT_FAMILIES: readonly ArchitectureFamily[] = [
  { name: 'ivory', facade: '#354860', roof: '#405A74', accent: '#69E6FF' },
  { name: 'terracotta', facade: '#2F405D', roof: '#3C5273', accent: '#8EACFF' },
  { name: 'blue', facade: '#294761', roof: '#345B7A', accent: '#69E6FF' },
  { name: 'sage', facade: '#304F5D', roof: '#3C6570', accent: '#42D8D0' },
  { name: 'lavender', facade: '#3D4265', roof: '#4D557D', accent: '#9B7CFF' },
  { name: 'sandstone', facade: '#3A485C', roof: '#4A5D73', accent: '#83DDDF' },
];

export const ENVIRONMENT_THEMES: Record<EnvironmentKey, EnvironmentTheme> = {
  'neon-day': {
    ground: { base: '#DDE6EF', alternate: '#D2DFE9', urban: '#D5DFEA', soil: '#9CAEB9', dry: '#B5C3CC', ice: '#CCEDF5', recreation: '#B6D0D4' },
    green: { grass: '#A3D3AF', park: '#91CDA5', garden: '#70B98F', forest: '#437F66', wood: '#569777', meadow: '#95C5A0', scrub: '#83B693', wetland: '#75B7A5' },
    water: { river: '#42C8DD', pond: '#6CDEEA', deep: '#32B5D0', shore: '#A8F2F5' },
    road: { major: '#7C91A7', secondary: '#93A5B8', residential: '#AAB9C9', pedestrian: '#BECFD9', sidewalk: '#BDCDD9', casing: '#ADBBCD', marking: '#D7E5ED', rail: '#76889C' },
    families: NEON_DAY_FAMILIES, familySlots: undefined, towerFamilySlots: undefined,
    buildingOutline: '#7F9DB6',
    windows: { glass: '#78B8D0', warm: '#F8EAD0', cool: '#A4F0FF', edge: '#69E6FF', occupied: .48, towerOccupied: .67 },
    text: { primary: '#374F68', halo: '#DEE7F0', water: '#217389' },
    atmosphere: { sky: '#93BDD9', horizon: '#C9DDEA', fog: '#C8DBE8', groundBlend: .16 },
    lighting: {
      color: '#ECF5FF', intensity: .32, position: [1.15, 210, 45],
      shared: { sky: 0xe1efff, ground: 0x8eabb9, hemi: 1.5, sun: 1.8, sunColor: 0xe5f1ff, sunDir: [-.5, 1, .35],
        palette: { foliage: 0x589e78, foliageJitter: .16, trunk: 0x58635e } },
      fillSky: '#DBEBFF', fillGround: '#94B0C2', fillIntensity: .25, roofEmission: .06, trimEmission: .38,
    },
    shadow: 'rgba(40, 59, 88, 0.30)',
    uiAccent: '#69E6FF',
  },
  'neon-night': {
    ground: { base: '#101B2D', alternate: '#17263A', urban: '#1C2C42', soil: '#374655', dry: '#435263', ice: '#527D94', recreation: '#274D55' },
    green: { grass: '#285541', park: '#2B634C', garden: '#347C5D', forest: '#1B4539', wood: '#255542', meadow: '#355D47', scrub: '#2D5342', wetland: '#255B56' },
    water: { river: '#168C9E', pond: '#35BACB', deep: '#13768E', shore: '#64DFE8' },
    road: { major: '#26394F', secondary: '#2C4056', residential: '#304258', pedestrian: '#466073', sidewalk: '#3E5267', casing: '#48647A', marking: '#7F9BAF', rail: '#3C526C' },
    families: NEON_NIGHT_FAMILIES,
    buildingOutline: '#4A6889',
    windows: { glass: '#346079', warm: '#FFE6B9', cool: '#8FE8FF', edge: '#69E6FF', occupied: .58, towerOccupied: .76 },
    text: { primary: '#C0D4E8', halo: '#142239', water: '#8DE5EE' },
    atmosphere: { sky: '#0B1428', horizon: '#253C59', fog: '#243950', groundBlend: .16 },
    lighting: {
      color: '#C9E1FF', intensity: .27, position: [1.15, 210, 50],
      shared: { sky: 0x9bbddf, ground: 0x294758, hemi: 1.65, sun: .65, sunColor: 0xa5d3fa, sunDir: [.3, 1, -.4],
        palette: { foliage: 0x437c61, foliageJitter: .14, trunk: 0x46544e } },
      fillSky: '#AECDF0', fillGround: '#38576C', fillIntensity: .5, roofEmission: .18, trimEmission: .85,
    },
    shadow: 'rgba(4, 12, 26, 0.48)',
    uiAccent: '#69E6FF',
  },
};

export function autoPhase(date = new Date()): Phase {
  const hour = Number(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ulaanbaatar', hour: '2-digit', hourCycle: 'h23',
  }).format(date));
  return hour >= 7 && hour < 19 ? 'day' : 'night';
}
