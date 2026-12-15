import type { ThemeValues } from 'maplibre-landmarks';

export type VisualMode = 'normal' | 'neon';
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

// Stable family keys shared by native buildings and cached crown geometry.
// Keys are identities, not required hues: Neon uses only cool facade materials.
const DAY_FAMILIES: readonly ArchitectureFamily[] = [
  { name: 'ivory', facade: '#E9D5B9', roof: '#C9AF90', accent: '#B9896B' },
  { name: 'terracotta', facade: '#D98970', roof: '#B86E5C', accent: '#E6B49A' },
  { name: 'blue', facade: '#A8BFCA', roof: '#7D9BAC', accent: '#A8D0D9' },
  { name: 'sage', facade: '#A5BDA5', roof: '#769989', accent: '#D8D4AB' },
  { name: 'lavender', facade: '#A99BCB', roof: '#827AA7', accent: '#D1C5DF' },
  { name: 'sandstone', facade: '#D6B992', roof: '#B79B7D', accent: '#E6D7BE' },
];
const NIGHT_FAMILIES: readonly ArchitectureFamily[] = [
  { name: 'ivory', facade: '#68685F', roof: '#887C68', accent: '#C6A477' },
  { name: 'terracotta', facade: '#725857', roof: '#8B6259', accent: '#CF967A' },
  { name: 'blue', facade: '#425B73', roof: '#567B91', accent: '#85BCCB' },
  { name: 'sage', facade: '#4C6860', roof: '#5D8274', accent: '#A4B58C' },
  { name: 'lavender', facade: '#5B587A', roof: '#79759E', accent: '#B5A5D2' },
  { name: 'sandstone', facade: '#6B6053', roof: '#8B775C', accent: '#C9AE83' },
];

const originalDay: EnvironmentTheme = {
  ground: { base: '#E6E9DB', alternate: '#DDE5D7', urban: '#DFDDD1', soil: '#B99C79', dry: '#CBAE86', ice: '#DAEBEB' },
  green: { grass: '#A8CF8E', park: '#93C58A', garden: '#79B985', forest: '#4E8660', wood: '#639D71', meadow: '#B4C58A', scrub: '#91AD7A', wetland: '#86B5A0' },
  water: { river: '#6CBDE4', pond: '#80CAEA', deep: '#469CC8', shore: '#B8E2E6' },
  road: { major: '#AEB9BE', secondary: '#C3C8C3', residential: '#CFD0C7', pedestrian: '#E5D7BC', sidewalk: '#DDD9CD', casing: '#F0EADC', marking: '#F5F1E6', rail: '#8D9692' },
  families: DAY_FAMILIES,
  windows: { glass: '#709EAF', warm: '#E5B777', cool: '#75A6BD', edge: '#DDD5BA', occupied: .42, towerOccupied: .53 },
  text: { primary: '#4A605F', halo: '#EEEEDF', water: '#367695' },
  atmosphere: { sky: '#A4D4E7', horizon: '#DFE6D4', fog: '#DEE6D9', groundBlend: .22 },
  lighting: {
    color: '#FFF2DC', intensity: .36, position: [1.15, 210, 45],
    shared: { sky: 0xe5f0de, ground: 0xa2a684, hemi: 1.5, sun: 1.8, sunColor: 0xffecd0, sunDir: [-.5, 1, .35], palette: { foliage: 0x639d71, foliageJitter: .22, trunk: 0x79604b } },
    fillSky: '#E8EEDC', fillGround: '#B5B08F', fillIntensity: .25, roofEmission: .04, trimEmission: .08,
  },
  shadow: 'rgba(69, 70, 48, 0.24)',
  uiAccent: '#88CBB9',
};
// Curated architectural families. Legacy keys remain compatible with cached
// roofs and Night/Neon; "terracotta" is a blue-teal tower material in Normal Day.
const NORMAL_DAY_MATERIALS = {
  ivory: { facade: '#BFC8D2', roof: '#AAB5C1', accent: '#CED6DE' },
  blue: { facade: '#90A9BE', roof: '#7C96AA', accent: '#B5C9D8' },
  sandstone: { facade: '#C0BAB1', roof: '#AAA79F', accent: '#D5D0C6' },
  sage: { facade: '#8EAFA8', roof: '#7B9B95', accent: '#B8D0CA' },
  lavender: { facade: '#B1AEC0', roof: '#9899AC', accent: '#CFD0DD' },
  terracotta: { facade: '#8E9FAF', roof: '#758A9E', accent: '#B6C7D5' },
};
const materialSlots = (weights: readonly (readonly [number, number])[]) =>
  weights.flatMap(([index, count]) => Array<number>(count).fill(index));

// Approved Normal Day palette. Neon is curated separately below.
const normalDay: EnvironmentTheme = {
  ...originalDay,
  ground: { ...originalDay.ground, base: '#DFE4E8', urban: '#D9DFE4', alternate: '#D7DEE4', recreation: '#CCD6D9' },
  green: { grass: '#B1D3A6', park: '#A9CFA1', garden: '#8CBD8E', forest: '#568F66', wood: '#639E72', meadow: '#A3C497', scrub: '#8EB086', wetland: '#83B49E' },
  water: { river: '#8EC5E8', pond: '#A2D1EA', deep: '#73ADD2', shore: '#C1E0ED' },
  road: { major: '#98A5B1', secondary: '#ABB5C0', residential: '#B6BEC8', pedestrian: '#CDD4DC', sidewalk: '#C8CFD6', casing: '#C8CED5', marking: '#E3E6E9', rail: '#8B969F' },
  families: DAY_FAMILIES.map(family => ({ name: family.name,
    ...NORMAL_DAY_MATERIALS[family.name as keyof typeof NORMAL_DAY_MATERIALS] })),
  // With ~20% towers: 50% silver, 25% glass blue, 15% stone, 10%
  // restrained accents. Height, never zoom, selects the more glassy tower mix.
  familySlots: materialSlots([[0, 55], [2, 22], [5, 15], [3, 4], [4, 4]]),
  towerFamilySlots: materialSlots([[0, 30], [2, 37], [5, 15], [3, 8], [4, 3], [1, 7]]),
  buildingOutline: '#9CAAB4',
  windows: { ...originalDay.windows, glass: '#8EA7B6', edge: '#D8E1E4' },
  text: { ...originalDay.text, primary: '#455867', halo: '#DFE4E8' },
  atmosphere: { ...originalDay.atmosphere, horizon: '#D7E1E8', fog: '#DAE2E8' },
  lighting: {
    ...originalDay.lighting, color: '#F4F7FF',
    shared: { ...originalDay.lighting.shared, sky: 0xe4edf0, ground: 0xb9c4ba, sunColor: 0xf4f7ff,
      palette: { ...originalDay.lighting.shared.palette, foliage: 0x5e9a6d } },
    fillSky: '#E6EDF1', fillGround: '#B6C3BB',
  },
  shadow: 'rgba(53, 68, 78, 0.24)',
};
const normalNight: EnvironmentTheme = {
  ground: { base: '#182939', alternate: '#21363D', urban: '#253442', soil: '#625447', dry: '#74634E', ice: '#708C9A' },
  green: { grass: '#365B43', park: '#315C44', garden: '#397258', forest: '#214C37', wood: '#2C5942', meadow: '#4F6244', scrub: '#3D5741', wetland: '#315B56' },
  water: { river: '#235B79', pond: '#33799A', deep: '#214D6A', shore: '#4B8391' },
  road: { major: '#536A80', secondary: '#465568', residential: '#414F5D', pedestrian: '#817966', sidewalk: '#5C6469', casing: '#657780', marking: '#99A4A1', rail: '#4D5B68' },
  families: NIGHT_FAMILIES,
  windows: { glass: '#304B60', warm: '#E5B777', cool: '#75A6BD', edge: '#A4B3AA', occupied: .42, towerOccupied: .53 },
  text: { primary: '#BACACD', halo: '#20303F', water: '#8DBFCB' },
  atmosphere: { sky: '#182E48', horizon: '#344B60', fog: '#2D4557', groundBlend: .24 },
  lighting: {
    color: '#D6E5EE', intensity: .3, position: [1.15, 210, 50],
    shared: { sky: 0xa0bac4, ground: 0x344d48, hemi: 1.65, sun: .65, sunColor: 0xb9d0df, sunDir: [.3, 1, -.4], palette: { foliage: 0x517d63, foliageJitter: .18, trunk: 0x675847 } },
    fillSky: '#B4C7CD', fillGround: '#526359', fillIntensity: .5, roofEmission: .16, trimEmission: .35,
  },
  shadow: 'rgba(7, 18, 28, 0.45)',
  uiAccent: '#82C4C4',
};

// Neon changes materials, light and selected accents, never building identity.
// Keep the six existing family slots so native caps and cached crowns agree.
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
  'normal-day': normalDay,
  'normal-night': normalNight,
  'neon-day': {
    ...normalDay,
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
      ...normalDay.lighting, color: '#ECF5FF', intensity: .32,
      shared: { ...normalDay.lighting.shared, sky: 0xe1efff, ground: 0x8eabb9, sunColor: 0xe5f1ff,
        palette: { foliage: 0x589e78, foliageJitter: .16, trunk: 0x58635e } },
      fillSky: '#DBEBFF', fillGround: '#94B0C2', roofEmission: .06, trimEmission: .38,
    },
    shadow: 'rgba(40, 59, 88, 0.30)',
    uiAccent: '#69E6FF',
  },
  'neon-night': {
    ...normalNight,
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
      ...normalNight.lighting, color: '#C9E1FF', intensity: .27,
      shared: { ...normalNight.lighting.shared, sky: 0x9bbddf, ground: 0x294758, sunColor: 0xa5d3fa,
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
