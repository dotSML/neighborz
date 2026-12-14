import { GROUND_Y, WORLD_WIDTH } from './constants.ts';
import type {
  BlockBlueprint,
  BlockMaterial,
  BlockStyle,
  HouseMapSpec,
  LandscapeFeatureId,
  ProceduralOrnament,
  PropKind,
  Vec2,
  WallpaperPattern,
  WallpaperRect,
  WorldBiomeId,
} from './types.ts';

export interface BiomePalette {
  id: WorldBiomeId;
  name: string;
  tagline: string;
  skyTop: string;
  skyMid: string;
  skyLow: string;
  sunCore: string;
  sunHalo: string;
  farHill: string;
  nearHill: string;
  lawnTop: string;
  lawnBody: string;
  soilTop: string;
  soilDeep: string;
  fenceColor: string;
  fenceStroke: string;
  treeTints: [string, string, string];
  treeStyle: 'round' | 'pine' | 'palm' | 'maple' | 'cactus' | 'sakura';
}

export const WORLD_BIOMES: Record<WorldBiomeId, BiomePalette> = {
  suburban: {
    id: 'suburban',
    name: 'Sunny Suburbia',
    tagline: 'Emerald hills, white picket fences & classic backyard lawns',
    skyTop: '#5db7f2',
    skyMid: '#9cd9fb',
    skyLow: '#dff5ff',
    sunCore: 'rgba(255, 251, 214, 0.95)',
    sunHalo: 'rgba(255, 238, 173, 0.44)',
    farHill: '#97c98f',
    nearHill: '#7db974',
    lawnTop: '#6ec25d',
    lawnBody: '#539e46',
    soilTop: '#4c3a2c',
    soilDeep: '#423225',
    fenceColor: '#f8fafc',
    fenceStroke: '#cbd5e1',
    treeTints: ['#4b8f48', '#5da657', '#63a85c'],
    treeStyle: 'round',
  },
  alpine: {
    id: 'alpine',
    name: 'Alpine Ridge',
    tagline: 'Snow-capped mountain peaks, tall spruce pines & crisp mountain air',
    skyTop: '#4f9de8',
    skyMid: '#96ccf8',
    skyLow: '#e6f5ff',
    sunCore: 'rgba(255, 253, 232, 0.96)',
    sunHalo: 'rgba(224, 242, 254, 0.48)',
    farHill: '#8ca9c4',
    nearHill: '#629c76',
    lawnTop: '#63b476',
    lawnBody: '#488d5b',
    soilTop: '#4b433b',
    soilDeep: '#3d362f',
    fenceColor: '#d6b48a',
    fenceStroke: '#8c6239',
    treeTints: ['#265c42', '#2f7250', '#38855c'],
    treeStyle: 'pine',
  },
  coastal: {
    id: 'coastal',
    name: 'Harbor Promenade',
    tagline: 'Turquoise bay horizon, sunny boardwalk palms & sea-breeze cliffs',
    skyTop: '#38bdf8',
    skyMid: '#8de1fc',
    skyLow: '#e0faff',
    sunCore: 'rgba(255, 250, 205, 0.96)',
    sunHalo: 'rgba(254, 240, 138, 0.45)',
    farHill: '#5cb8d1',
    nearHill: '#7cc285',
    lawnTop: '#78c96b',
    lawnBody: '#5aa653',
    soilTop: '#8f7250',
    soilDeep: '#745b3e',
    fenceColor: '#fef3c7',
    fenceStroke: '#b48a5a',
    treeTints: ['#3b9c56', '#4ab364', '#2e8548'],
    treeStyle: 'palm',
  },
  autumn: {
    id: 'autumn',
    name: 'Maple Harvest Lane',
    tagline: 'Crisp blue skies, fiery crimson & amber hills & warm cider lawns',
    skyTop: '#5ca9e6',
    skyMid: '#a7d6f5',
    skyLow: '#fef3d6',
    sunCore: 'rgba(255, 247, 194, 0.96)',
    sunHalo: 'rgba(253, 214, 138, 0.46)',
    farHill: '#c98a55',
    nearHill: '#9ab059',
    lawnTop: '#9bbf52',
    lawnBody: '#7c9d3f',
    soilTop: '#593b27',
    soilDeep: '#472f1f',
    fenceColor: '#f5e1c3',
    fenceStroke: '#b0895c',
    treeTints: ['#c94a2a', '#e07a24', '#d9a426'],
    treeStyle: 'maple',
  },
  mesa: {
    id: 'mesa',
    name: 'Canyon Mesa',
    tagline: 'Red-rock sandstone buttes, saguaro silhouettes & sunny desert ranch',
    skyTop: '#4ea7e8',
    skyMid: '#9cd6f7',
    skyLow: '#fdecd2',
    sunCore: 'rgba(255, 250, 200, 0.97)',
    sunHalo: 'rgba(254, 215, 140, 0.5)',
    farHill: '#cf825b',
    nearHill: '#c99761',
    lawnTop: '#b7b95c',
    lawnBody: '#989a47',
    soilTop: '#7d4a31',
    soilDeep: '#663a25',
    fenceColor: '#d9b589',
    fenceStroke: '#8a5a36',
    treeTints: ['#4e8f4b', '#5ca158', '#427d40'],
    treeStyle: 'cactus',
  },
  sunset: {
    id: 'sunset',
    name: 'Amber Dusk Valley',
    tagline: 'Molten coral skies, golden-hour hills & warm amber twilight lawns',
    skyTop: '#4c326e',
    skyMid: '#d96b52',
    skyLow: '#fcd37a',
    sunCore: 'rgba(255, 232, 168, 0.96)',
    sunHalo: 'rgba(251, 146, 60, 0.52)',
    farHill: '#8a5772',
    nearHill: '#9c6648',
    lawnTop: '#8f9e46',
    lawnBody: '#6e7c34',
    soilTop: '#4f3328',
    soilDeep: '#3d251d',
    fenceColor: '#fde8cc',
    fenceStroke: '#a66a46',
    treeTints: ['#b8422a', '#d96f26', '#8a343b'],
    treeStyle: 'maple',
  },
  snowy: {
    id: 'snowy',
    name: 'Frostpine Winter',
    tagline: 'Snow-capped evergreen pines, frosty glacier hills & crisp winter lawns',
    skyTop: '#5b9ee0',
    skyMid: '#b5dcf7',
    skyLow: '#f1f5f9',
    sunCore: 'rgba(255, 255, 245, 0.97)',
    sunHalo: 'rgba(224, 242, 254, 0.56)',
    farHill: '#b8cbe0',
    nearHill: '#d7e6f2',
    lawnTop: '#eef6fc',
    lawnBody: '#cbdbe8',
    soilTop: '#475569',
    soilDeep: '#334155',
    fenceColor: '#e2e8f0',
    fenceStroke: '#94a3b8',
    treeTints: ['#1f5946', '#2a6f59', '#348068'],
    treeStyle: 'pine',
  },
  twilight: {
    id: 'twilight',
    name: 'Starlight Midnight',
    tagline: 'Twinkling starry cosmos, silver crescent moon & moonlit emerald lawns',
    skyTop: '#0b1120',
    skyMid: '#1e2948',
    skyLow: '#3b4a72',
    sunCore: 'rgba(241, 245, 255, 0.96)',
    sunHalo: 'rgba(147, 197, 253, 0.34)',
    farHill: '#243454',
    nearHill: '#204552',
    lawnTop: '#317d6a',
    lawnBody: '#225e50',
    soilTop: '#242938',
    soilDeep: '#181c28',
    fenceColor: '#cbd5e1',
    fenceStroke: '#64748b',
    treeTints: ['#1a4d4c', '#235e59', '#163f42'],
    treeStyle: 'pine',
  },
  sakura: {
    id: 'sakura',
    name: 'Sakura Blossom Park',
    tagline: 'Pastel spring skies, blooming pink cherry trees & lush petal meadows',
    skyTop: '#6ec4f7',
    skyMid: '#f9d5e5',
    skyLow: '#fff5f7',
    sunCore: 'rgba(255, 250, 224, 0.97)',
    sunHalo: 'rgba(251, 207, 232, 0.52)',
    farHill: '#d9a1be',
    nearHill: '#8cc781',
    lawnTop: '#7bcc68',
    lawnBody: '#5da64d',
    soilTop: '#5c4234',
    soilDeep: '#473227',
    fenceColor: '#fff5f7',
    fenceStroke: '#e5a9be',
    treeTints: ['#f48fb1', '#f8bbd0', '#ec6f99'],
    treeStyle: 'sakura',
  },
  cloudscape: {
    id: 'cloudscape',
    name: 'Sky Kingdom',
    tagline: 'Stratosphere azure skies, distant floating islands & glowing sunlit clouds',
    skyTop: '#2563eb',
    skyMid: '#60a5fa',
    skyLow: '#e0f2fe',
    sunCore: 'rgba(255, 253, 224, 0.98)',
    sunHalo: 'rgba(186, 230, 253, 0.62)',
    farHill: '#bae6fd',
    nearHill: '#7dd3fc',
    lawnTop: '#64c878',
    lawnBody: '#48a45c',
    soilTop: '#475569',
    soilDeep: '#334155',
    fenceColor: '#f8fafc',
    fenceStroke: '#93c5fd',
    treeTints: ['#38a169', '#48bb78', '#2f855a'],
    treeStyle: 'round',
  },
  redwood_fjord: {
    id: 'redwood_fjord',
    name: 'Emerald Fjord',
    tagline: 'Soaring granite fjord cliffs, cascading glacier waterfalls & giant ancient redwoods',
    skyTop: '#2b6cb0',
    skyMid: '#76b5e0',
    skyLow: '#d9f2f7',
    sunCore: 'rgba(255, 253, 224, 0.96)',
    sunHalo: 'rgba(186, 230, 253, 0.5)',
    farHill: '#4a6b7c',
    nearHill: '#3b7358',
    lawnTop: '#4da86b',
    lawnBody: '#357c4d',
    soilTop: '#473a32',
    soilDeep: '#342922',
    fenceColor: '#d9b991',
    fenceStroke: '#7c5838',
    treeTints: ['#1c5236', '#256845', '#2f7a52'],
    treeStyle: 'pine',
  },
  canyon_oasis: {
    id: 'canyon_oasis',
    name: 'Grand Canyon',
    tagline: 'Towering red-rock sandstone arches, emerald oasis river & golden desert cliffs',
    skyTop: '#3182ce',
    skyMid: '#90cdf4',
    skyLow: '#fee4c3',
    sunCore: 'rgba(255, 246, 186, 0.97)',
    sunHalo: 'rgba(253, 186, 116, 0.54)',
    farHill: '#c05638',
    nearHill: '#d4824c',
    lawnTop: '#96b355',
    lawnBody: '#738f3d',
    soilTop: '#874429',
    soilDeep: '#6b331d',
    fenceColor: '#ebd0ab',
    fenceStroke: '#9c6638',
    treeTints: ['#3d8c52', '#4ea163', '#2e7342'],
    treeStyle: 'palm',
  },
};

export const WORLD_BIOME_ORDER: WorldBiomeId[] = [
  'suburban',
  'alpine',
  'coastal',
  'autumn',
  'mesa',
  'sunset',
  'snowy',
  'twilight',
  'sakura',
  'cloudscape',
  'redwood_fjord',
  'canyon_oasis',
];

export const FEATURED_WORLD_SEEDS: Array<{ seed: string; label: string }> = [
  { seed: 'OAK-1002', label: 'Suburban' },
  { seed: 'PINE-1008', label: 'Alpine' },
  { seed: 'COVE-1013', label: 'Coastal' },
  { seed: 'MAPLE-1011', label: 'Autumn' },
  { seed: 'MESA-1028', label: 'Mesa' },
  { seed: 'DUSK-1003', label: 'Sunset' },
  { seed: 'FROST-1012', label: 'Snowy' },
  { seed: 'NEON-1014', label: 'Midnight' },
  { seed: 'SAKURA-1006', label: 'Sakura' },
  { seed: 'SKY-1015', label: 'Sky Kingdom' },
  { seed: 'FJORD-1005', label: 'Emerald Fjord' },
  { seed: 'CANYON-1005', label: 'Grand Canyon' },
];

const SEED_PREFIXES = ['OAK', 'SKY', 'TNT', 'COW', 'FORT', 'BAY', 'PINE', 'BELL', 'GOLD', 'STAR'];

export function normalizeWorldSeed(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\-_]/g, '')
    .slice(0, 20);
}

export function generateRandomSeed(rng: () => number = Math.random): string {
  const prefix = SEED_PREFIXES[Math.floor(rng() * SEED_PREFIXES.length) % SEED_PREFIXES.length];
  const num = 1000 + Math.floor(rng() * 9000);
  return `${prefix}-${num}`;
}

/**
 * FNV-1a 32-bit string hash -> non-zero uint32 seed.
 */
export function hashSeedString(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h === 0 ? 0x9e3779b9 : h;
}

/**
 * Fast, high-quality Mulberry32 deterministic PRNG in [0, 1).
 */
export function createSeededRng(seed: string): () => number {
  let state = hashSeedString(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function selectProceduralBiome(seed: string): WorldBiomeId {
  const clean = normalizeWorldSeed(seed) || 'DEFAULT';
  const rng = createSeededRng(`biome::${clean}`);
  return WORLD_BIOME_ORDER[Math.floor(rng() * WORLD_BIOME_ORDER.length)];
}

export const ALL_LANDSCAPE_FEATURES: LandscapeFeatureId[] = [
  'open_meadow',
  'mountain_peak',
  'canyon_bridge',
  'volcano_vent',
  'waterfall_cliff',
  'giant_redwood',
  'frozen_glacier',
  'standing_stones',
  'floating_isles',
];

/**
 * Deterministically picks a dramatic center-valley natural landscape feature matched to the biome & seed!
 */
export function selectLandscapeFeature(seed: string | null | undefined, biomeId: WorldBiomeId): LandscapeFeatureId {
  const clean = normalizeWorldSeed(seed) || '';
  if (!clean) return 'open_meadow';
  const rng = createSeededRng(`landscape::${clean}`);
  if (rng() < 0.14) return 'open_meadow';

  if (biomeId === 'snowy') {
    const pool: LandscapeFeatureId[] = ['frozen_glacier', 'mountain_peak', 'standing_stones', 'waterfall_cliff'];
    return pool[Math.floor(rng() * pool.length)];
  }
  if (biomeId === 'mesa' || biomeId === 'canyon_oasis') {
    const pool: LandscapeFeatureId[] = ['canyon_bridge', 'volcano_vent', 'standing_stones', 'mountain_peak'];
    return pool[Math.floor(rng() * pool.length)];
  }
  if (biomeId === 'redwood_fjord' || biomeId === 'alpine') {
    const pool: LandscapeFeatureId[] = ['waterfall_cliff', 'giant_redwood', 'mountain_peak', 'canyon_bridge'];
    return pool[Math.floor(rng() * pool.length)];
  }
  if (biomeId === 'cloudscape') {
    const pool: LandscapeFeatureId[] = ['floating_isles', 'waterfall_cliff', 'mountain_peak'];
    return pool[Math.floor(rng() * pool.length)];
  }
  const activePool = ALL_LANDSCAPE_FEATURES.filter((f) => f !== 'open_meadow');
  return activePool[Math.floor(rng() * activePool.length)];
}

/**
 * Builds physical natural center-valley landscape blocks centered around x = 0 (placed at WORLD_WIDTH / 2 = 2200).
 * Strictly stays within |x| <= 265 so even two 1,440px-wide colossal compounds have >250px clearance on both sides!
 * Returns blocks (with exact flush Y resting math) and `minClearY` (topmost Y so Mystery Boxes clear it cleanly).
 */
export function buildLandscapeFeatureBlocks(
  featureId: LandscapeFeatureId,
  biomeId: WorldBiomeId
): { blocks: BlockBlueprint[]; minClearY: number } {
  const blocks: BlockBlueprint[] = [];
  if (featureId === 'open_meadow') {
    return { blocks, minClearY: 0 };
  }

  const cliffStyle: BlockStyle =
    biomeId === 'mesa' || biomeId === 'canyon_oasis'
      ? 'sandstone_mesa'
      : biomeId === 'snowy'
        ? 'glacial_ice'
        : biomeId === 'sunset'
          ? 'volcanic_basalt'
          : biomeId === 'redwood_fjord' || biomeId === 'alpine'
            ? 'moss_cliff'
            : 'cliff_rock';

  if (featureId === 'mountain_peak') {
    // 3-tier layered alpine granite peak (w=430 -> 284 -> 146, height 278px) + dynamic crush boulder on summit!
    blocks.push({ x: 0, y: -54, w: 430, h: 108, material: 'brick', style: cliffStyle, isStatic: true });
    blocks.push({ x: 0, y: -158, w: 284, h: 100, material: 'brick', style: 'cliff_rock', isStatic: true });
    blocks.push({ x: 0, y: -248, w: 146, h: 80, material: 'brick', style: 'moss_cliff', isStatic: true });
    // Perched Giant Natural Boulder at summit (-288 - 30 = -318) you can knock off into rival houses!
    blocks.push({ x: 0, y: -318, w: 60, h: 60, material: 'prop', propKind: 'rolling_boulder' });
    return { blocks, minClearY: -365 };
  }

  if (featureId === 'canyon_bridge') {
    // Twin natural canyon cliff pillars (±190, h=172) spanned by a destructible timber/stone bridge + TNT cache!
    const pillarStyle: BlockStyle = biomeId === 'mesa' || biomeId === 'canyon_oasis' ? 'sandstone_mesa' : 'cliff_rock';
    blocks.push({ x: -190, y: -86, w: 136, h: 172, material: 'brick', style: pillarStyle, isStatic: true });
    blocks.push({ x: 190, y: -86, w: 136, h: 172, material: 'brick', style: pillarStyle, isStatic: true });
    // Destructible bridge deck resting flush on top of both cliffs (y = -172 - 13 = -185)
    blocks.push({ x: 0, y: -185, w: 460, h: 26, material: 'wood', style: 'alpine_log' });
    // Explosive supply crate resting dead-center on bridge (-198 - 24 = -222)
    blocks.push({ x: 0, y: -222, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
    return { blocks, minClearY: -275 };
  }

  if (featureId === 'volcano_vent') {
    // Layered dark volcanic basalt cone (w=410 -> 264 -> 148, 250px tall) + volatile lava TNT pockets!
    blocks.push({ x: 0, y: -56, w: 410, h: 112, material: 'brick', style: 'volcanic_basalt', isStatic: true });
    blocks.push({ x: 0, y: -158, w: 264, h: 92, material: 'brick', style: 'obsidian_lava', isStatic: true });
    blocks.push({ x: 0, y: -232, w: 148, h: 56, material: 'brick', style: 'volcanic_basalt', isStatic: true });
    // Twin volatile magma TNT kegs sitting on the volcanic rim shoulders (-112 - 24 = -136)
    blocks.push({ x: -168, y: -136, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
    blocks.push({ x: 168, y: -136, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
    return { blocks, minClearY: -310 };
  }

  if (featureId === 'waterfall_cliff') {
    // Asymmetric stepped twin mossy waterfall cliffs (260px high left ledge + 168px right cascade shelf)
    blocks.push({ x: -92, y: -130, w: 210, h: 260, material: 'brick', style: 'moss_cliff', isStatic: true });
    blocks.push({ x: 118, y: -84, w: 196, h: 168, material: 'brick', style: 'moss_cliff', isStatic: true });
    // Natural stone lookout boulder perched cleanly on the higher waterfall crest (-260 - 30 = -290)
    blocks.push({ x: -92, y: -290, w: 60, h: 60, material: 'prop', propKind: 'rolling_boulder' });
    return { blocks, minClearY: -345 };
  }

  if (featureId === 'giant_redwood') {
    // Colossal Ancient Redwood Tree right in the valley: static root base + destructible trunk & canopy!
    blocks.push({ x: 0, y: -54, w: 156, h: 108, material: 'wood', style: 'redwood_bark', isStatic: true });
    blocks.push({ x: 0, y: -164, w: 116, h: 112, material: 'wood', style: 'redwood_bark' });
    blocks.push({ x: 0, y: -272, w: 94, h: 104, material: 'wood', style: 'redwood_bark' });
    // Wide destructible leafy redwood canopy bough resting atop the trunk (-324 - 16 = -340)
    blocks.push({ x: 0, y: -340, w: 320, h: 32, material: 'roof', style: 'canopy' });
    return { blocks, minClearY: -595 };
  }

  if (featureId === 'frozen_glacier') {
    // Static frost bedrock shelf + shatterable shimmering crystal glacier spires!
    blocks.push({ x: 0, y: -52, w: 380, h: 104, material: 'brick', style: 'glacial_ice', isStatic: true });
    // Destructible crystal ice monoliths standing flush on the shelf (-104)
    blocks.push({ x: -112, y: -170, w: 72, h: 132, material: 'glass', style: 'glacial_ice' });
    blocks.push({ x: 0, y: -206, w: 92, h: 204, material: 'glass', style: 'glacial_ice' });
    blocks.push({ x: 112, y: -170, w: 72, h: 132, material: 'glass', style: 'glacial_ice' });
    return { blocks, minClearY: -340 };
  }

  if (featureId === 'standing_stones') {
    // Ancient Megalithic Stonehenge Arch: twin static monoliths + heavy destructible lintel + perched crush boulder!
    blocks.push({ x: -116, y: -112, w: 68, h: 224, material: 'brick', style: 'cliff_rock', isStatic: true });
    blocks.push({ x: 116, y: -112, w: 68, h: 224, material: 'brick', style: 'cliff_rock', isStatic: true });
    blocks.push({ x: 0, y: -244, w: 324, h: 40, material: 'brick', style: 'stone_arch' });
    // Perched Giant Rolling Boulder centered atop the ancient lintel (-264 - 30 = -294)
    blocks.push({ x: 0, y: -294, w: 60, h: 60, material: 'prop', propKind: 'rolling_boulder' });
    return { blocks, minClearY: -350 };
  }

  // floating_isles: 3 tiered hovering natural sky islands in the center valley for trick shots!
  const skyStyle: BlockStyle = biomeId === 'cloudscape' ? 'cloud_deck' : 'sky_island';
  blocks.push({ x: -160, y: -230, w: 170, h: 34, material: 'brick', style: skyStyle, isStatic: true });
  blocks.push({ x: 160, y: -230, w: 170, h: 34, material: 'brick', style: skyStyle, isStatic: true });
  blocks.push({ x: 0, y: -420, w: 200, h: 36, material: 'brick', style: skyStyle, isStatic: true });
  // TNT perched cleanly on the high floating valley island (-438 - 24 = -462)
  blocks.push({ x: 0, y: -462, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
  return { blocks, minClearY: -520 };
}

const LANDSCAPE_CRATE_HALF = 17; // PROP_DIMS.bonus_crate is 34x34

const LANDSCAPE_CRATE_LOCAL_PERCHES: Record<
  Exclude<LandscapeFeatureId, 'open_meadow'>,
  ReadonlyArray<Vec2>
> = {
  mountain_peak: [
    { x: -178, y: -125 }, // Left Tier-1 granite shoulder (top -108)
    { x: 178, y: -125 }, // Right Tier-1 granite shoulder (top -108)
  ],
  canyon_bridge: [
    { x: -150, y: -215 }, // Left timber bridge span over cliff pier (deck top -198)
    { x: 150, y: -215 }, // Right timber bridge span over cliff pier (deck top -198)
  ],
  volcano_vent: [
    { x: -103, y: -221 }, // Left Tier-2 obsidian shoulder (top -204)
    { x: 103, y: -221 }, // Right Tier-2 obsidian shoulder (top -204)
  ],
  waterfall_cliff: [
    { x: -160, y: -277 }, // Upper waterfall ledge clear of summit boulder (top -260)
    { x: 118, y: -185 }, // Lower mossy cascade shelf (top -168)
  ],
  giant_redwood: [
    { x: -96, y: -373 }, // Balanced left leafy redwood canopy perch (top -356)
    { x: 96, y: -373 }, // Balanced right leafy redwood canopy perch (top -356)
  ],
  frozen_glacier: [
    { x: -112, y: -253 }, // Left crystal ice spire top (top -236)
    { x: 112, y: -253 }, // Right crystal ice spire top (top -236)
  ],
  standing_stones: [
    { x: -112, y: -281 }, // Left Stonehenge lintel flank above monolith (top -264)
    { x: 112, y: -281 }, // Right Stonehenge lintel flank above monolith (top -264)
  ],
  floating_isles: [
    { x: -160, y: -264 }, // Left floating sky island deck (top -247)
    { x: 160, y: -264 }, // Right floating sky island deck (top -247)
  ],
};

function hasCrateBlockOverlap(
  spot: Vec2,
  blocks: ReadonlyArray<{ x: number; y: number; w: number; h: number }>
): boolean {
  const sL = spot.x - LANDSCAPE_CRATE_HALF;
  const sR = spot.x + LANDSCAPE_CRATE_HALF;
  const sT = spot.y - LANDSCAPE_CRATE_HALF;
  const sB = spot.y + LANDSCAPE_CRATE_HALF;
  for (const b of blocks) {
    const ox = Math.min(sR, b.x + b.w * 0.5) - Math.max(sL, b.x - b.w * 0.5);
    const oy = Math.min(sB, b.y + b.h * 0.5) - Math.max(sT, b.y - b.h * 0.5);
    if (ox > 0.5 && oy > 0.5) return true;
  }
  return false;
}

/**
 * Returns 2 mathematically non-overlapping, flat-resting Golden Bonus Crate perch spots on top
 * or flanks of any non-meadow center-street landscape. Automatically matches the coordinate frame
 * of `blocks` (world-space when spawned in Simulation, or local relative coords when passed raw
 * `buildLandscapeFeatureBlocks` blueprints). Returns `[]` for `'open_meadow'`.
 */
export function getLandscapeBonusCrateSpots(
  feature: LandscapeFeatureId,
  blocks: ReadonlyArray<{ x: number; y: number; w: number; h: number; isLandscape?: boolean }>
): Vec2[] {
  if (feature === 'open_meadow') return [];

  const landscapeBlocks = blocks.some((b) => b.isLandscape)
    ? blocks.filter((b) => b.isLandscape)
    : blocks;
  const isWorldCoords =
    landscapeBlocks.length === 0 ||
    landscapeBlocks.some((b) => b.x > WORLD_WIDTH * 0.25 || b.y > 200);
  const originX = isWorldCoords ? WORLD_WIDTH / 2 : 0;
  const originY = isWorldCoords ? GROUND_Y : 0;

  const chosen: Vec2[] = [];
  const candidates = LANDSCAPE_CRATE_LOCAL_PERCHES[feature];
  for (const localSpot of candidates) {
    const spot: Vec2 = { x: originX + localSpot.x, y: originY + localSpot.y };
    if (!hasCrateBlockOverlap(spot, blocks)) {
      chosen.push(spot);
    }
  }

  if (chosen.length < 2) {
    const flankFallbacks: Vec2[] = [
      { x: originX - 276, y: originY - LANDSCAPE_CRATE_HALF },
      { x: originX + 276, y: originY - LANDSCAPE_CRATE_HALF },
      { x: originX - 336, y: originY - LANDSCAPE_CRATE_HALF },
      { x: originX + 336, y: originY - LANDSCAPE_CRATE_HALF },
    ];
    for (const fb of flankFallbacks) {
      if (chosen.length >= 2) break;
      const overlapsChosen = chosen.some(
        (c) => Math.abs(c.x - fb.x) < LANDSCAPE_CRATE_HALF * 2 + 4 && Math.abs(c.y - fb.y) < LANDSCAPE_CRATE_HALF * 2 + 4
      );
      if (!overlapsChosen && !hasCrateBlockOverlap(fb, blocks)) {
        chosen.push(fb);
      }
    }
  }

  return chosen.slice(0, 2);
}

type ProceduralThemeId =
  | 'tudor'
  | 'mediterranean'
  | 'chalet'
  | 'industrial'
  | 'lighthouse'
  | 'adobe'
  | 'bastion'
  | 'villa'
  | 'skytech'
  | 'temple'
  | 'timber'
  | 'dreadnought'
  | 'gingerbread'
  | 'clocktower'
  | 'cyber_neon'
  | 'wizard'
  | 'circus'
  | 'crystal_palace'
  | 'egyptian'
  | 'rocket_pad'
  | 'haunted'
  | 'bamboo_tiki'
  | 'ice_fortress'
  | 'volcano_forge'
  | 'submarine_dock'
  | 'kawaii_pastel'
  | 'mushroom'
  | 'pirate_cove'
  | 'lego_mech'
  | 'mayan_jungle'
  | 'cathedral'
  | 'beaux_arts'
  | 'art_deco_empire';

type RoofCrownStyle =
  | 'gable'
  | 'snow_gable'
  | 'windmill_gable'
  | 'water_tower'
  | 'lighthouse'
  | 'dome'
  | 'spire'
  | 'foliage'
  | 'chimney_gable'
  | 'battlement'
  | 'wizard_cone'
  | 'giant_clock'
  | 'circus_top'
  | 'onion_dome'
  | 'neon_beacon'
  | 'radio_spire'
  | 'pyramid_cap'
  | 'rocket_nose'
  | 'haunted_belfry'
  | 'tiki_thatch'
  | 'ice_crown'
  | 'lava_vent'
  | 'periscope_tower'
  | 'pinwheel_roof'
  | 'mushroom_cap'
  | 'pirate_mast'
  | 'mech_crest'
  | 'sun_altar'
  | 'bell_belfry'
  | 'mansard_dormer';

interface ProceduralThemeConfig {
  id: ProceduralThemeId;
  adjectives: string[];
  nouns: string[];
  outerWallMat: BlockMaterial;
  outerWallStyle?: BlockStyle;
  innerWallMat: BlockMaterial;
  innerWallStyle?: BlockStyle;
  floorMat: BlockMaterial;
  floorStyle?: BlockStyle;
  roofStyle?: BlockStyle;
  glassStyle?: BlockStyle;
  wallpaperTint: string;
  wallpaperVariants?: string[];
  wallpaperPattern?: WallpaperPattern;
  props: PropKind[];
  roofCrown: RoofCrownStyle;
  gableColor?: string;
  gableSecondary?: string;
  accentVariants?: Array<[string, string]>;
}

const PROCEDURAL_THEMES: ProceduralThemeConfig[] = [
  {
    id: 'tudor',
    adjectives: ['Tudor', 'Storybook', 'Half-Timber', 'Briarwood', 'Oakhaven'],
    nouns: ['Manor', 'Cottage', 'Hall', 'Inn'],
    outerWallMat: 'brick',
    outerWallStyle: 'half_timber',
    innerWallMat: 'wood',
    innerWallStyle: 'half_timber',
    floorMat: 'wood',
    floorStyle: 'half_timber',
    roofStyle: 'half_timber',
    glassStyle: 'stained_glass',
    wallpaperTint: '#f6eedc',
    props: ['clock', 'bookshelf', 'couch', 'lamp', 'lantern', 'gas_grill'],
    roofCrown: 'chimney_gable',
    gableColor: '#475569',
    gableSecondary: '#f4ead2',
  },
  {
    id: 'mediterranean',
    adjectives: ['Tuscan', 'Sunlit', 'Terracotta', 'Riviera', 'Amalfi'],
    nouns: ['Villa', 'Palazzo', 'Courtyard', 'Estate'],
    outerWallMat: 'brick',
    outerWallStyle: 'terracotta',
    innerWallMat: 'wood',
    innerWallStyle: 'terracotta',
    floorMat: 'wood',
    floorStyle: 'terracotta',
    roofStyle: 'terracotta',
    glassStyle: 'standard',
    wallpaperTint: '#fbf0db',
    props: ['plant', 'couch', 'lantern', 'bell', 'bookshelf', 'gas_grill'],
    roofCrown: 'gable',
    gableColor: '#c85a32',
    gableSecondary: '#f3d9b8',
  },
  {
    id: 'chalet',
    adjectives: ['Alpine', 'Timberline', 'Snowpeak', 'Cedar', 'Windmill'],
    nouns: ['Chalet', 'Lodge', 'Millhouse', 'Cabin'],
    outerWallMat: 'wood',
    outerWallStyle: 'alpine_log',
    innerWallMat: 'wood',
    innerWallStyle: 'alpine_log',
    floorMat: 'wood',
    floorStyle: 'alpine_log',
    roofStyle: 'alpine_log',
    glassStyle: 'standard',
    wallpaperTint: '#f3e7d1',
    props: ['clock', 'bookshelf', 'lantern', 'couch', 'lamp', 'gas_grill'],
    roofCrown: 'windmill_gable',
    gableColor: '#334e44',
    gableSecondary: '#f8fafc',
  },
  {
    id: 'industrial',
    adjectives: ['Ironworks', 'Clockwork', 'Foundry', 'Brickyard', 'Copper'],
    nouns: ['Loft', 'Factory', 'Mill', 'Depot'],
    outerWallMat: 'brick',
    outerWallStyle: 'brick_deco',
    innerWallMat: 'wood',
    innerWallStyle: 'brick_deco',
    floorMat: 'wood',
    floorStyle: 'brick_deco',
    roofStyle: 'brick_deco',
    glassStyle: 'standard',
    wallpaperTint: '#e7e2da',
    props: ['arcade', 'tv', 'lamp', 'crystal', 'clock'],
    roofCrown: 'water_tower',
    gableColor: '#2d7a6d',
  },
  {
    id: 'lighthouse',
    adjectives: ['Harbor', 'Beacon', 'Seawatch', 'Cape', 'Tidewater'],
    nouns: ['Lighthouse', 'Watchtower', 'Boathouse', 'Point'],
    outerWallMat: 'brick',
    outerWallStyle: 'lighthouse_stripe',
    innerWallMat: 'wood',
    innerWallStyle: 'standard',
    floorMat: 'wood',
    floorStyle: 'lighthouse_stripe',
    roofStyle: 'steel',
    glassStyle: 'standard',
    wallpaperTint: '#e6f3f8',
    props: ['helm', 'telescope', 'bell', 'lantern', 'bookshelf', 'gas_grill'],
    roofCrown: 'lighthouse',
  },
  {
    id: 'adobe',
    adjectives: ['Sandstone', 'Canyon', 'Sunbaked', 'Mesa', 'Saffron'],
    nouns: ['Pueblo', 'Casbah', 'Terrace', 'Citadel'],
    outerWallMat: 'brick',
    outerWallStyle: 'terracotta',
    innerWallMat: 'brick',
    innerWallStyle: 'stone_arch',
    floorMat: 'wood',
    floorStyle: 'terracotta',
    roofStyle: 'terracotta',
    glassStyle: 'standard',
    wallpaperTint: '#f7e6c9',
    props: ['plant', 'lantern', 'bell', 'couch', 'bookshelf', 'gas_grill'],
    roofCrown: 'battlement',
  },
  {
    id: 'bastion',
    adjectives: ['Iron', 'Gothic', 'Stone', 'Royal', 'Highland'],
    nouns: ['Bastion', 'Citadel', 'Keep', 'Stronghold'],
    outerWallMat: 'brick',
    outerWallStyle: 'stone_arch',
    innerWallMat: 'brick',
    innerWallStyle: 'stone_arch',
    floorMat: 'wood',
    floorStyle: 'stone_arch',
    roofStyle: 'standard',
    glassStyle: 'stained_glass',
    wallpaperTint: '#ede7d5',
    props: ['bell', 'clock', 'bookshelf', 'couch', 'lamp'],
    roofCrown: 'battlement',
  },
  {
    id: 'villa',
    adjectives: ['Grand', 'Breezy', 'Gabled', 'Suburban', 'Painted'],
    nouns: ['Townhouse', 'Bungalow', 'Mansion', 'Residence'],
    outerWallMat: 'brick',
    outerWallStyle: 'standard',
    innerWallMat: 'wood',
    innerWallStyle: 'standard',
    floorMat: 'wood',
    floorStyle: 'standard',
    roofStyle: 'awning',
    glassStyle: 'standard',
    wallpaperTint: '#fdf3dc',
    props: ['couch', 'tv', 'arcade', 'bookshelf', 'plant', 'lamp', 'gas_grill'],
    roofCrown: 'chimney_gable',
    gableColor: '#9a3412',
    gableSecondary: '#fde6c4',
  },
  {
    id: 'skytech',
    adjectives: ['Orbital', 'Quantum', 'Aero', 'Solar', 'Cobalt'],
    nouns: ['Sky-Lab', 'Observatory', 'Relay', 'Station'],
    outerWallMat: 'brick',
    outerWallStyle: 'steel',
    innerWallMat: 'wood',
    innerWallStyle: 'steel',
    floorMat: 'wood',
    floorStyle: 'steel',
    roofStyle: 'steel',
    glassStyle: 'standard',
    wallpaperTint: '#e2eef8',
    props: ['crystal', 'telescope', 'arcade', 'tv', 'bookshelf'],
    roofCrown: 'dome',
  },
  {
    id: 'temple',
    adjectives: ['Crimson', 'Celestial', 'Dragon', 'Jade', 'Lantern'],
    nouns: ['Pagoda', 'Pavilion', 'Sanctuary', 'Shrine'],
    outerWallMat: 'brick',
    outerWallStyle: 'standard',
    innerWallMat: 'wood',
    innerWallStyle: 'standard',
    floorMat: 'roof',
    floorStyle: 'pagoda_eave',
    roofStyle: 'pagoda_eave',
    glassStyle: 'standard',
    wallpaperTint: '#fbf0d9',
    props: ['lantern', 'bell', 'bookshelf', 'plant'],
    roofCrown: 'spire',
  },
  {
    id: 'timber',
    adjectives: ['Emerald', 'Canopy', 'Wildwood', 'Bough', 'Treetop'],
    nouns: ['Treefort', 'Outpost', 'Sanctuary', 'Perch'],
    outerWallMat: 'wood',
    outerWallStyle: 'bark',
    innerWallMat: 'brick',
    innerWallStyle: 'bark',
    floorMat: 'wood',
    floorStyle: 'standard',
    roofStyle: 'canopy',
    glassStyle: 'standard',
    wallpaperTint: '#f5ebd6',
    props: ['arcade', 'plant', 'couch', 'lamp', 'bookshelf', 'lantern', 'gas_grill'],
    roofCrown: 'foliage',
  },
  {
    id: 'dreadnought',
    adjectives: ['Corsair', 'Mahogany', 'Broadside', 'Admiral', 'Harbor'],
    nouns: ['Galleon', 'Frigate', 'Flagship', 'Drydock'],
    outerWallMat: 'brick',
    outerWallStyle: 'hull',
    innerWallMat: 'wood',
    innerWallStyle: 'bark',
    floorMat: 'wood',
    floorStyle: 'hull',
    roofStyle: 'hull',
    glassStyle: 'stained_glass',
    wallpaperTint: '#f2e4cc',
    props: ['helm', 'bell', 'lantern', 'bookshelf', 'couch'],
    roofCrown: 'battlement',
  },
  {
    id: 'gingerbread',
    adjectives: ['Sugarplum', 'Frosted', 'Peppermint', 'Gumdrop', 'Gingerbread'],
    nouns: ['Bakery', 'Cottage', 'Sweetshop', 'Chateau'],
    outerWallMat: 'wood',
    outerWallStyle: 'gingerbread',
    innerWallMat: 'wood',
    innerWallStyle: 'gingerbread',
    floorMat: 'wood',
    floorStyle: 'gingerbread',
    roofStyle: 'gingerbread',
    glassStyle: 'stained_glass',
    wallpaperTint: '#fff1f2',
    wallpaperVariants: ['#fff1f2', '#fef3c7', '#fdf2f8'],
    props: ['clock', 'lamp', 'couch', 'bookshelf', 'plant', 'gas_grill'],
    roofCrown: 'windmill_gable',
    gableColor: '#be123c',
    gableSecondary: '#ffffff',
    accentVariants: [
      ['#be123c', '#ffffff'],
      ['#0284c7', '#ffffff'],
      ['#7c3aed', '#ffffff'],
    ],
  },
  {
    id: 'clocktower',
    adjectives: ['Clockwork', 'Brassgear', 'Chrono', 'Cogwheel', 'Steampunk'],
    nouns: ['Belfry', 'Clockhouse', 'Foundry', 'Spire'],
    outerWallMat: 'brick',
    outerWallStyle: 'steampunk_brass',
    innerWallMat: 'wood',
    innerWallStyle: 'steampunk_brass',
    floorMat: 'wood',
    floorStyle: 'steampunk_brass',
    roofStyle: 'steampunk_brass',
    glassStyle: 'stained_glass',
    wallpaperTint: '#f5e8cc',
    props: ['clock', 'telescope', 'bell', 'bookshelf', 'lantern'],
    roofCrown: 'giant_clock',
    gableColor: '#92400e',
    gableSecondary: '#fbbf24',
    accentVariants: [
      ['#92400e', '#fbbf24'],
      ['#115e59', '#f59e0b'],
      ['#7f1d1d', '#fde047'],
    ],
  },
  {
    id: 'cyber_neon',
    adjectives: ['Synthwave', 'Neon', 'Cyber', 'Hyper', 'Laser'],
    nouns: ['Arcade', 'Tower', 'Spire', 'Nexus'],
    outerWallMat: 'brick',
    outerWallStyle: 'neon_arcade',
    innerWallMat: 'wood',
    innerWallStyle: 'neon_arcade',
    floorMat: 'wood',
    floorStyle: 'neon_arcade',
    roofStyle: 'neon_arcade',
    glassStyle: 'standard',
    wallpaperTint: '#e0e7ff',
    wallpaperVariants: ['#e0e7ff', '#ede9fe', '#dbeafe'],
    props: ['arcade', 'tv', 'crystal', 'lamp', 'telescope'],
    roofCrown: 'neon_beacon',
    gableColor: '#22d3ee',
    gableSecondary: '#f43f5e',
    accentVariants: [
      ['#22d3ee', '#f43f5e'],
      ['#a855f7', '#38bdf8'],
      ['#34d399', '#facc15'],
    ],
  },
  {
    id: 'wizard',
    adjectives: ['Arcane', 'Starlight', 'Moonbeam', 'Enchanted', 'Merlin'],
    nouns: ['Spire', 'Sanctum', 'Citadel', 'Observatory'],
    outerWallMat: 'brick',
    outerWallStyle: 'wizard_stone',
    innerWallMat: 'wood',
    innerWallStyle: 'wizard_stone',
    floorMat: 'wood',
    floorStyle: 'wizard_stone',
    roofStyle: 'wizard_stone',
    glassStyle: 'stained_glass',
    wallpaperTint: '#f3e8ff',
    wallpaperVariants: ['#f3e8ff', '#eef2ff', '#fae8ff'],
    props: ['crystal', 'telescope', 'bookshelf', 'lantern', 'clock'],
    roofCrown: 'wizard_cone',
    gableColor: '#4c1d95',
    gableSecondary: '#fbbf24',
    accentVariants: [
      ['#4c1d95', '#fbbf24'],
      ['#1e3a8a', '#fde047'],
      ['#065f46', '#fbbf24'],
      ['#831843', '#fde047'],
    ],
  },
  {
    id: 'circus',
    adjectives: ['Carnival', 'Big-Top', 'Jubilee', 'Starburst', 'Marquee'],
    nouns: ['Pavilion', 'Circus', 'Showhouse', 'Palace'],
    outerWallMat: 'wood',
    outerWallStyle: 'circus_tent',
    innerWallMat: 'wood',
    innerWallStyle: 'circus_tent',
    floorMat: 'wood',
    floorStyle: 'circus_tent',
    roofStyle: 'circus_tent',
    glassStyle: 'stained_glass',
    wallpaperTint: '#fef9e7',
    props: ['bell', 'arcade', 'lantern', 'lamp', 'couch', 'gas_grill'],
    roofCrown: 'circus_top',
    gableColor: '#dc2626',
    gableSecondary: '#fef9c3',
    accentVariants: [
      ['#dc2626', '#fef9c3'],
      ['#0d9488', '#fef3c7'],
      ['#9333ea', '#fef08a'],
      ['#2563eb', '#fffbeb'],
    ],
  },
  {
    id: 'crystal_palace',
    adjectives: ['Crystal', 'Emerald', 'Mirage', 'Sultana', 'Opal'],
    nouns: ['Palace', 'Pavilion', 'Conservatory', 'Citadel'],
    outerWallMat: 'brick',
    outerWallStyle: 'crystal_iron',
    innerWallMat: 'wood',
    innerWallStyle: 'crystal_iron',
    floorMat: 'wood',
    floorStyle: 'crystal_iron',
    roofStyle: 'crystal_iron',
    glassStyle: 'standard',
    wallpaperTint: '#ecfeff',
    wallpaperVariants: ['#ecfeff', '#f0fdfa', '#f0f9ff'],
    wallpaperPattern: 'chevron',
    props: ['plant', 'crystal', 'lantern', 'bell', 'couch'],
    roofCrown: 'onion_dome',
    gableColor: '#0d9488',
    gableSecondary: '#fde047',
    accentVariants: [
      ['#0d9488', '#fde047'],
      ['#be123c', '#fde047'],
      ['#d97706', '#fef9c3'],
      ['#2563eb', '#fde047'],
    ],
  },
  {
    id: 'egyptian',
    adjectives: ['Pharaoh', 'Sunstone', 'Sphinx', 'Luxor', 'Golden'],
    nouns: ['Pyramid', 'Temple', 'Obelisk', 'Sanctuary'],
    outerWallMat: 'brick',
    outerWallStyle: 'sandstone_hieroglyph',
    innerWallMat: 'brick',
    innerWallStyle: 'sandstone_hieroglyph',
    floorMat: 'wood',
    floorStyle: 'sandstone_hieroglyph',
    roofStyle: 'sandstone_hieroglyph',
    glassStyle: 'stained_glass',
    wallpaperTint: '#f6e3ba',
    wallpaperVariants: ['#f6e3ba', '#f3d7a4', '#f8ebd0'],
    wallpaperPattern: 'chevron',
    props: ['lantern', 'crystal', 'bell', 'bookshelf', 'plant'],
    roofCrown: 'pyramid_cap',
    gableColor: '#d97706',
    gableSecondary: '#1d4ed8',
    accentVariants: [
      ['#d97706', '#1d4ed8'],
      ['#eab308', '#0d9488'],
      ['#c2410c', '#fbbf24'],
    ],
  },
  {
    id: 'rocket_pad',
    adjectives: ['Apollo', 'Starship', 'Booster', 'Cosmo', 'Launchpad'],
    nouns: ['Gantry', 'Rocket', 'Pad', 'Silo'],
    outerWallMat: 'brick',
    outerWallStyle: 'rocket_truss',
    innerWallMat: 'wood',
    innerWallStyle: 'steel',
    floorMat: 'wood',
    floorStyle: 'rocket_truss',
    roofStyle: 'steel',
    glassStyle: 'standard',
    wallpaperTint: '#e2e8f0',
    wallpaperVariants: ['#e2e8f0', '#dbeafe', '#f1f5f9'],
    wallpaperPattern: 'grid_tile',
    props: ['telescope', 'crystal', 'arcade', 'tv', 'lamp'],
    roofCrown: 'rocket_nose',
    gableColor: '#dc2626',
    gableSecondary: '#f8fafc',
    accentVariants: [
      ['#dc2626', '#f8fafc'],
      ['#ea580c', '#f8fafc'],
      ['#2563eb', '#f8fafc'],
    ],
  },
  {
    id: 'haunted',
    adjectives: ['Phantom', 'Midnight', 'Cobweb', 'Raven', 'Gloom'],
    nouns: ['Manor', 'Mansion', 'Belfry', 'Crypt'],
    outerWallMat: 'brick',
    outerWallStyle: 'haunted_manor',
    innerWallMat: 'wood',
    innerWallStyle: 'haunted_manor',
    floorMat: 'wood',
    floorStyle: 'haunted_manor',
    roofStyle: 'haunted_manor',
    glassStyle: 'stained_glass',
    wallpaperTint: '#ddd6e8',
    wallpaperVariants: ['#ddd6e8', '#d5dce8', '#e2d8e5'],
    wallpaperPattern: 'stripes',
    props: ['clock', 'bookshelf', 'lantern', 'bell', 'couch'],
    roofCrown: 'haunted_belfry',
    gableColor: '#312e81',
    gableSecondary: '#a3e635',
    accentVariants: [
      ['#312e81', '#a3e635'],
      ['#3b0764', '#38bdf8'],
      ['#1e293b', '#facc15'],
    ],
  },
  {
    id: 'bamboo_tiki',
    adjectives: ['Lagoon', 'Tiki', 'Bamboo', 'Hibiscus', 'Tropical'],
    nouns: ['Hut', 'Lodge', 'Resort', 'Pavilion'],
    outerWallMat: 'wood',
    outerWallStyle: 'bamboo_tiki',
    innerWallMat: 'wood',
    innerWallStyle: 'bamboo_tiki',
    floorMat: 'wood',
    floorStyle: 'bamboo_tiki',
    roofStyle: 'bamboo_tiki',
    glassStyle: 'standard',
    wallpaperTint: '#f7ecc8',
    wallpaperVariants: ['#f7ecc8', '#f5f0d8', '#fae8c8'],
    wallpaperPattern: 'wood_paneling',
    props: ['plant', 'lantern', 'helm', 'couch', 'bell', 'gas_grill'],
    roofCrown: 'tiki_thatch',
    gableColor: '#ca8a04',
    gableSecondary: '#14b8a6',
    accentVariants: [
      ['#ca8a04', '#14b8a6'],
      ['#b45309', '#f43f5e'],
      ['#a16207', '#22c55e'],
    ],
  },
  {
    id: 'ice_fortress',
    adjectives: ['Glacier', 'Frostbite', 'Aurora', 'Icicle', 'Permafrost'],
    nouns: ['Citadel', 'Palace', 'Spire', 'Fortress'],
    outerWallMat: 'brick',
    outerWallStyle: 'glacial_ice',
    innerWallMat: 'wood',
    innerWallStyle: 'glacial_ice',
    floorMat: 'wood',
    floorStyle: 'glacial_ice',
    roofStyle: 'glacial_ice',
    glassStyle: 'standard',
    wallpaperTint: '#e0f2fe',
    wallpaperVariants: ['#e0f2fe', '#ecfeff', '#eff6ff'],
    wallpaperPattern: 'starry',
    props: ['crystal', 'telescope', 'lamp', 'bookshelf', 'clock'],
    roofCrown: 'ice_crown',
    gableColor: '#0284c7',
    gableSecondary: '#e0f2fe',
    accentVariants: [
      ['#0284c7', '#e0f2fe'],
      ['#0891b2', '#cffafe'],
      ['#4f46e5', '#e0e7ff'],
    ],
  },
  {
    id: 'volcano_forge',
    adjectives: ['Magma', 'Obsidian', 'Caldera', 'Ember', 'Volcanic'],
    nouns: ['Forge', 'Citadel', 'Foundry', 'Bastion'],
    outerWallMat: 'brick',
    outerWallStyle: 'obsidian_lava',
    innerWallMat: 'brick',
    innerWallStyle: 'obsidian_lava',
    floorMat: 'wood',
    floorStyle: 'obsidian_lava',
    roofStyle: 'obsidian_lava',
    glassStyle: 'stained_glass',
    wallpaperTint: '#e8d5cc',
    wallpaperVariants: ['#e8d5cc', '#e5dcd5', '#f2d9cc'],
    wallpaperPattern: 'brick_interior',
    props: ['lantern', 'crystal', 'bell', 'clock', 'bookshelf', 'gas_grill'],
    roofCrown: 'lava_vent',
    gableColor: '#292524',
    gableSecondary: '#f97316',
    accentVariants: [
      ['#292524', '#f97316'],
      ['#1c1917', '#ef4444'],
      ['#3f3f46', '#facc15'],
    ],
  },
  {
    id: 'submarine_dock',
    adjectives: ['Nautilus', 'Abyssal', 'Periscope', 'Brasshull', 'Deepsea'],
    nouns: ['Drydock', 'Submarine', 'Bunker', 'Station'],
    outerWallMat: 'brick',
    outerWallStyle: 'riveted_sub',
    innerWallMat: 'wood',
    innerWallStyle: 'steel',
    floorMat: 'wood',
    floorStyle: 'riveted_sub',
    roofStyle: 'riveted_sub',
    glassStyle: 'standard',
    wallpaperTint: '#d8ece8',
    wallpaperVariants: ['#d8ece8', '#dce9f2', '#e4ece2'],
    wallpaperPattern: 'grid_tile',
    props: ['helm', 'telescope', 'clock', 'lantern', 'bell'],
    roofCrown: 'periscope_tower',
    gableColor: '#0f766e',
    gableSecondary: '#eab308',
    accentVariants: [
      ['#0f766e', '#eab308'],
      ['#ca8a04', '#0f172a'],
      ['#1d4ed8', '#f59e0b'],
    ],
  },
  {
    id: 'kawaii_pastel',
    adjectives: ['Toybox', 'Bubblegum', 'Rainbow', 'Pastel', 'Brickblock'],
    nouns: ['Playhouse', 'Castle', 'Studio', 'Tower'],
    outerWallMat: 'wood',
    outerWallStyle: 'toy_brick',
    innerWallMat: 'wood',
    innerWallStyle: 'toy_brick',
    floorMat: 'wood',
    floorStyle: 'toy_brick',
    roofStyle: 'toy_brick',
    glassStyle: 'stained_glass',
    wallpaperTint: '#fce7f3',
    wallpaperVariants: ['#fce7f3', '#e0f2fe', '#fef9c3', '#dcfce7'],
    wallpaperPattern: 'polka',
    props: ['arcade', 'tv', 'couch', 'plant', 'lamp'],
    roofCrown: 'pinwheel_roof',
    gableColor: '#ec4899',
    gableSecondary: '#38bdf8',
    accentVariants: [
      ['#ec4899', '#38bdf8'],
      ['#f97316', '#34d399'],
      ['#8b5cf6', '#facc15'],
    ],
  },
  {
    id: 'mushroom',
    adjectives: ['Toadstool', 'Fairy', 'Sporecap', 'Enchanted', 'Mossy'],
    nouns: ['Cottage', 'Grove', 'Cap-House', 'Hollow'],
    outerWallMat: 'wood',
    outerWallStyle: 'fairy_moss',
    innerWallMat: 'wood',
    innerWallStyle: 'fairy_moss',
    floorMat: 'wood',
    floorStyle: 'fairy_moss',
    roofStyle: 'fairy_moss',
    glassStyle: 'stained_glass',
    wallpaperTint: '#fef9e7',
    wallpaperVariants: ['#fef9e7', '#ecfdf5', '#fdf2f8'],
    wallpaperPattern: 'polka',
    props: ['plant', 'lantern', 'bookshelf', 'lamp', 'couch'],
    roofCrown: 'mushroom_cap',
    gableColor: '#dc2626',
    gableSecondary: '#fef3c7',
    accentVariants: [
      ['#dc2626', '#fef3c7'],
      ['#9333ea', '#fde047'],
      ['#ea580c', '#ffffff'],
    ],
  },
  {
    id: 'pirate_cove',
    adjectives: ['Skullrock', 'Buccaneer', 'Blackbeard', 'Corsair', 'Tortuga'],
    nouns: ['Fort', 'Stronghold', 'Hideout', 'Cove'],
    outerWallMat: 'wood',
    outerWallStyle: 'pirate_plank',
    innerWallMat: 'wood',
    innerWallStyle: 'pirate_plank',
    floorMat: 'wood',
    floorStyle: 'pirate_plank',
    roofStyle: 'pirate_plank',
    glassStyle: 'standard',
    wallpaperTint: '#f2e3c6',
    wallpaperVariants: ['#f2e3c6', '#ebdcc4', '#e8d9bd'],
    wallpaperPattern: 'wood_paneling',
    props: ['helm', 'bell', 'lantern', 'bookshelf', 'couch', 'gas_grill'],
    roofCrown: 'pirate_mast',
    gableColor: '#1e293b',
    gableSecondary: '#f8fafc',
    accentVariants: [
      ['#1e293b', '#f8fafc'],
      ['#7f1d1d', '#fde047'],
      ['#0f172a', '#ef4444'],
    ],
  },
  {
    id: 'lego_mech',
    adjectives: ['Mecha', 'Titan', 'Hazard', 'Goliath', 'Steelbot'],
    nouns: ['Hangar', 'Bay', 'Fortress', 'Gantry'],
    outerWallMat: 'brick',
    outerWallStyle: 'hazard_steel',
    innerWallMat: 'wood',
    innerWallStyle: 'steel',
    floorMat: 'wood',
    floorStyle: 'hazard_steel',
    roofStyle: 'hazard_steel',
    glassStyle: 'standard',
    wallpaperTint: '#e2e8f0',
    wallpaperVariants: ['#e2e8f0', '#fef9c3', '#dbeafe'],
    wallpaperPattern: 'grid_tile',
    props: ['arcade', 'tv', 'crystal', 'telescope', 'lamp'],
    roofCrown: 'mech_crest',
    gableColor: '#eab308',
    gableSecondary: '#18181b',
    accentVariants: [
      ['#eab308', '#18181b'],
      ['#ef4444', '#facc15'],
      ['#2563eb', '#38bdf8'],
    ],
  },
  {
    id: 'mayan_jungle',
    adjectives: ['Mayan', 'Aztec', 'Emerald', 'Jaguar', 'Sunstone'],
    nouns: ['Temple', 'Ziggurat', 'Sanctum', 'Pyramid'],
    outerWallMat: 'brick',
    outerWallStyle: 'jade_temple',
    innerWallMat: 'brick',
    innerWallStyle: 'jade_temple',
    floorMat: 'wood',
    floorStyle: 'jade_temple',
    roofStyle: 'jade_temple',
    glassStyle: 'stained_glass',
    wallpaperTint: '#e4f0dc',
    wallpaperVariants: ['#e4f0dc', '#ecf4e4', '#f0ebd4'],
    wallpaperPattern: 'chevron',
    props: ['plant', 'crystal', 'lantern', 'bell', 'bookshelf'],
    roofCrown: 'sun_altar',
    gableColor: '#047857',
    gableSecondary: '#facc15',
    accentVariants: [
      ['#047857', '#facc15'],
      ['#0f766e', '#fbbf24'],
      ['#15803d', '#f59e0b'],
    ],
  },
  {
    id: 'cathedral',
    adjectives: ['Notre-Sky', 'High-Gothic', 'Rose-Window', 'Vaulted', 'Cathedral'],
    nouns: ['Cathedral', 'Basilica', 'Abbey', 'Minster'],
    outerWallMat: 'brick',
    outerWallStyle: 'gothic_rib',
    innerWallMat: 'brick',
    innerWallStyle: 'stone_arch',
    floorMat: 'wood',
    floorStyle: 'gothic_rib',
    roofStyle: 'copper_mansard',
    glassStyle: 'stained_glass',
    wallpaperTint: '#ede6d8',
    wallpaperVariants: ['#ede6d8', '#e6dfd1', '#ebe2d4'],
    wallpaperPattern: 'brick_interior',
    props: ['bell', 'chandelier', 'bookshelf', 'lantern', 'clock'],
    roofCrown: 'bell_belfry',
    gableColor: '#334155',
    gableSecondary: '#f59e0b',
    accentVariants: [
      ['#334155', '#f59e0b'],
      ['#1e293b', '#38bdf8'],
      ['#3f3f46', '#e11d48'],
    ],
  },
  {
    id: 'beaux_arts',
    adjectives: ['Parisian', 'Belle-Epoque', 'Marble', 'Grand', 'Imperial'],
    nouns: ['Opera', 'Palais', 'Conservatory', 'Chateau'],
    outerWallMat: 'brick',
    outerWallStyle: 'marble_colonnade',
    innerWallMat: 'wood',
    innerWallStyle: 'marble_colonnade',
    floorMat: 'wood',
    floorStyle: 'marble_colonnade',
    roofStyle: 'copper_mansard',
    glassStyle: 'stained_glass',
    wallpaperTint: '#f9f1e2',
    wallpaperVariants: ['#f9f1e2', '#f7ece5', '#edf2ee'],
    wallpaperPattern: 'stripes',
    props: ['chandelier', 'clock', 'couch', 'bookshelf', 'plant'],
    roofCrown: 'mansard_dormer',
    gableColor: '#1f7a6e',
    gableSecondary: '#f59e0b',
    accentVariants: [
      ['#1f7a6e', '#f59e0b'],
      ['#2d6a7a', '#fbbf24'],
      ['#334155', '#e2b754'],
    ],
  },
  {
    id: 'art_deco_empire',
    adjectives: ['Gilded', 'Metropolis', 'Chrysler', 'Deco', 'Sovereign'],
    nouns: ['Spire', 'Tower', 'Plaza', 'Citadel'],
    outerWallMat: 'brick',
    outerWallStyle: 'art_deco_gold',
    innerWallMat: 'wood',
    innerWallStyle: 'steel',
    floorMat: 'wood',
    floorStyle: 'art_deco_gold',
    roofStyle: 'art_deco_gold',
    glassStyle: 'standard',
    wallpaperTint: '#ece7da',
    wallpaperVariants: ['#ece7da', '#e2e8f0', '#f3ecd8'],
    wallpaperPattern: 'chevron',
    props: ['crystal', 'chandelier', 'clock', 'arcade', 'telescope'],
    roofCrown: 'radio_spire',
    gableColor: '#1e293b',
    gableSecondary: '#f59e0b',
    accentVariants: [
      ['#1e293b', '#f59e0b'],
      ['#0f172a', '#fbbf24'],
      ['#1f2937', '#38bdf8'],
    ],
  },
];

const THEME_DEFAULT_WALLPAPER_PATTERN: Partial<Record<ProceduralThemeId, WallpaperPattern>> = {
  tudor: 'wood_paneling',
  mediterranean: 'brick_interior',
  chalet: 'wood_paneling',
  industrial: 'brick_interior',
  lighthouse: 'stripes',
  adobe: 'chevron',
  bastion: 'brick_interior',
  villa: 'stripes',
  skytech: 'grid_tile',
  temple: 'wood_paneling',
  timber: 'wood_paneling',
  dreadnought: 'wood_paneling',
  gingerbread: 'polka',
  clocktower: 'chevron',
  cyber_neon: 'grid_tile',
  wizard: 'starry',
  circus: 'stripes',
  crystal_palace: 'chevron',
  cathedral: 'brick_interior',
  beaux_arts: 'stripes',
  art_deco_empire: 'chevron',
};

const ALL_WALLPAPER_PATTERNS: WallpaperPattern[] = [
  'stripes',
  'polka',
  'grid_tile',
  'brick_interior',
  'starry',
  'wood_paneling',
  'chevron',
];

type SilhouetteArchetype =
  | 'needle_skyscraper'
  | 'nine_story_megaspire'
  | 'ten_story_babel_tower'
  | 'eleven_story_cloud_spire'
  | 'twelve_story_megalith'
  | 'fourteen_story_titan'
  | 'fifteen_story_citadel_spire'
  | 'sixteen_story_twin_towers'
  | 'eighteen_story_apex'
  | 'colossal_mega_estate'
  | 'sprawling_mega_compound'
  | 'grand_five_village'
  | 'great_wall_citadel'
  | 'waterfall_cliff_citadel'
  | 'twin_mesa_bridge_fort'
  | 'giant_redwood_canopy_city'
  | 'slender_spire_tower'
  | 'uneven_twin_spires'
  | 'two_story_megabunker'
  | 'twin_bunker_compound'
  | 'three_cottage_village'
  | 'sprawling_courtyard_villa'
  | 'broad_fortress_keep'
  | 'chess_castle_crenellation'
  | 'stilt_canopy_palace'
  | 'triple_stilt_treehouse'
  | 'hollow_o_donut'
  | 'split_arch_viaduct'
  | 'twin_towers_skybridge'
  | 'skybridge_twin_towers_high'
  | 'asymmetric_bridge_canyon'
  | 'cathedral_grand_hall'
  | 'staircase_colosseum'
  | 'stepped_cantilever_loft'
  | 'cliffside_l_estate'
  | 'front_bastion_wall'
  | 'stepped_ziggurat'
  | 'staggered_hilltown'
  | 'sky_island_archipelago'
  | 'floating_cloud_fortress'
  | 'orbital_hover_platforms'
  | 'sky_citadel_metropolis'
  | 'grand_sky_archipelago';

type ShapeFamily =
  | 'needle_tall'
  | 'low_village'
  | 'hollow_cantilever'
  | 'asymmetric_stepped'
  | 'sky_floating'
  | 'mega_wide_landscape';

const ARCHETYPE_FAMILY: Record<SilhouetteArchetype, ShapeFamily> = {
  needle_skyscraper: 'needle_tall',
  nine_story_megaspire: 'needle_tall',
  ten_story_babel_tower: 'needle_tall',
  eleven_story_cloud_spire: 'needle_tall',
  twelve_story_megalith: 'needle_tall',
  fourteen_story_titan: 'needle_tall',
  fifteen_story_citadel_spire: 'needle_tall',
  sixteen_story_twin_towers: 'needle_tall',
  eighteen_story_apex: 'needle_tall',
  colossal_mega_estate: 'mega_wide_landscape',
  sprawling_mega_compound: 'mega_wide_landscape',
  grand_five_village: 'mega_wide_landscape',
  great_wall_citadel: 'mega_wide_landscape',
  waterfall_cliff_citadel: 'mega_wide_landscape',
  twin_mesa_bridge_fort: 'mega_wide_landscape',
  giant_redwood_canopy_city: 'mega_wide_landscape',
  slender_spire_tower: 'needle_tall',
  uneven_twin_spires: 'needle_tall',
  two_story_megabunker: 'low_village',
  twin_bunker_compound: 'low_village',
  three_cottage_village: 'low_village',
  sprawling_courtyard_villa: 'low_village',
  broad_fortress_keep: 'low_village',
  chess_castle_crenellation: 'low_village',
  stilt_canopy_palace: 'hollow_cantilever',
  triple_stilt_treehouse: 'hollow_cantilever',
  hollow_o_donut: 'hollow_cantilever',
  split_arch_viaduct: 'hollow_cantilever',
  twin_towers_skybridge: 'hollow_cantilever',
  skybridge_twin_towers_high: 'hollow_cantilever',
  asymmetric_bridge_canyon: 'hollow_cantilever',
  cathedral_grand_hall: 'asymmetric_stepped',
  staircase_colosseum: 'asymmetric_stepped',
  stepped_cantilever_loft: 'asymmetric_stepped',
  cliffside_l_estate: 'asymmetric_stepped',
  front_bastion_wall: 'asymmetric_stepped',
  stepped_ziggurat: 'asymmetric_stepped',
  staggered_hilltown: 'asymmetric_stepped',
  sky_island_archipelago: 'sky_floating',
  floating_cloud_fortress: 'sky_floating',
  orbital_hover_platforms: 'sky_floating',
  sky_citadel_metropolis: 'sky_floating',
  grand_sky_archipelago: 'sky_floating',
};

const ALL_ARCHETYPES: SilhouetteArchetype[] = [
  'needle_skyscraper',
  'nine_story_megaspire',
  'ten_story_babel_tower',
  'eleven_story_cloud_spire',
  'twelve_story_megalith',
  'fourteen_story_titan',
  'fifteen_story_citadel_spire',
  'sixteen_story_twin_towers',
  'eighteen_story_apex',
  'colossal_mega_estate',
  'sprawling_mega_compound',
  'grand_five_village',
  'great_wall_citadel',
  'waterfall_cliff_citadel',
  'twin_mesa_bridge_fort',
  'giant_redwood_canopy_city',
  'slender_spire_tower',
  'uneven_twin_spires',
  'two_story_megabunker',
  'twin_bunker_compound',
  'three_cottage_village',
  'sprawling_courtyard_villa',
  'broad_fortress_keep',
  'chess_castle_crenellation',
  'stilt_canopy_palace',
  'triple_stilt_treehouse',
  'hollow_o_donut',
  'split_arch_viaduct',
  'twin_towers_skybridge',
  'skybridge_twin_towers_high',
  'asymmetric_bridge_canyon',
  'cathedral_grand_hall',
  'staircase_colosseum',
  'stepped_cantilever_loft',
  'cliffside_l_estate',
  'front_bastion_wall',
  'stepped_ziggurat',
  'staggered_hilltown',
  'sky_island_archipelago',
  'floating_cloud_fortress',
  'orbital_hover_platforms',
  'sky_citadel_metropolis',
  'grand_sky_archipelago',
];

interface TierSpan {
  left: number; // leftmost column center X
  right: number; // rightmost column center X
  cols: number[]; // sorted column center X positions (>= 2)
  openAir?: boolean; // when true, emits stilt columns with NO interior wallpaper or indoor props
}

interface TierGeometry {
  tierIdx: number;
  floorY: number;
  wallH: number;
  slabH: number;
  ceilY: number;
  spans: TierSpan[];
  slabLefts: Array<{ left: number; right: number; cx: number; w: number }>;
  solidSupportRequired?: boolean;
}

const PROP_DIMS: Record<PropKind, { w: number; h: number }> = {
  plant: { w: 28, h: 52 },
  tv: { w: 40, h: 44 },
  bookshelf: { w: 36, h: 56 },
  lamp: { w: 24, h: 52 },
  chimney: { w: 30, h: 56 },
  tnt: { w: 34, h: 48 },
  clock: { w: 60, h: 60 },
  lantern: { w: 28, h: 52 },
  telescope: { w: 42, h: 52 },
  helm: { w: 38, h: 52 },
  couch: { w: 52, h: 40 },
  arcade: { w: 36, h: 56 },
  crystal: { w: 30, h: 52 },
  bell: { w: 38, h: 56 },
  rolling_boulder: { w: 60, h: 60 },
  firework_stash: { w: 38, h: 50 },
  steam_boiler: { w: 36, h: 52 },
  chandelier: { w: 44, h: 54 },
  gas_grill: { w: 34, h: 48 },
  bonus_crate: { w: 34, h: 34 },
};

function buildColumnsForSpan(left: number, right: number, targetBays: number): number[] {
  const width = right - left;
  const bays = Math.max(1, Math.min(targetBays, Math.max(1, Math.floor(width / 104))));
  const cols: number[] = [];
  for (let i = 0; i <= bays; i++) {
    cols.push(Math.round(left + (width * i) / bays));
  }
  return cols;
}

/**
 * Merges flush adjacent split slabs (separated by <= 16px structural seams) into contiguous
 * support decks so wide multi-bay upper stories span cleanly across both halves of a split floor.
 */
function mergeContiguousSlabs(
  slabs: Array<{ left: number; right: number }>
): Array<{ left: number; right: number }> {
  if (slabs.length <= 1) return slabs;
  const sorted = [...slabs].sort((a, b) => a.left - b.left);
  const merged: Array<{ left: number; right: number }> = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    if (sorted[i].left <= prev.right + 16) {
      prev.right = Math.max(prev.right, sorted[i].right);
    } else {
      merged.push({ ...sorted[i] });
    }
  }
  return merged;
}

/**
 * Ensures every column X in `cols` sits directly atop a contiguous supporting deck from the tier below
 * (with comfortable >= 18px inset margin so nothing ever wobbles or slips off a slab edge).
 */
function filterAndClampSpanToSlabs(
  desiredLeft: number,
  desiredRight: number,
  supportSlabs: Array<{ left: number; right: number }>,
  minSpanWidth: number
): { left: number; right: number } | null {
  const decks = mergeContiguousSlabs(supportSlabs);
  let best: { left: number; right: number } | null = null;
  let bestOverlap = 0;
  for (const deck of decks) {
    const safeL = deck.left + 18;
    const safeR = deck.right - 18;
    const clampedL = Math.max(desiredLeft, safeL);
    const clampedR = Math.min(desiredRight, safeR);
    const w = clampedR - clampedL;
    if (w >= minSpanWidth && w > bestOverlap) {
      bestOverlap = w;
      best = { left: Math.round(clampedL), right: Math.round(clampedR) };
    }
  }
  return best;
}

/**
 * Subtracts all upper-tier occupied column spans from a slab's top deck to return strictly
 * unobstructed, zero-overlap open terrace intervals on that slab!
 */
function computeOpenTerraceIntervals(
  slab: { left: number; right: number },
  nextTierSpans: TierSpan[]
): Array<{ left: number; right: number }> {
  let free: Array<{ left: number; right: number }> = [
    { left: slab.left + 14, right: slab.right - 14 },
  ];
  for (const sp of nextTierSpans) {
    const occL = sp.left - 24;
    const occR = sp.right + 24;
    const nextFree: Array<{ left: number; right: number }> = [];
    for (const seg of free) {
      if (occR <= seg.left || occL >= seg.right) {
        nextFree.push(seg);
      } else {
        if (occL > seg.left + 20) {
          nextFree.push({ left: seg.left, right: occL });
        }
        if (occR < seg.right - 20) {
          nextFree.push({ left: occR, right: seg.right });
        }
      }
    }
    free = nextFree;
  }
  return free.filter((seg) => seg.right - seg.left >= 64);
}

/**
 * Deterministically picks (theme, archetype) for a canonical seed, guaranteeing asymmetric
 * `-B` houses across the street ALWAYS receive a contrasting theme AND contrasting shape family
 * compared to their paired `-A` neighbor!
 */
function pickThemeAndArchetype(
  cleanSeed: string,
  slot: 'left' | 'right'
): { theme: ProceduralThemeConfig; archetype: SilhouetteArchetype } {
  const rng = createSeededRng(`style::${cleanSeed}::${slot}`);
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length) % arr.length];

  if (cleanSeed.endsWith('-B')) {
    const pairedSeedA = `${cleanSeed.slice(0, -2)}-A`;
    const pairA = pickThemeAndArchetype(pairedSeedA, slot);
    const famA = ARCHETYPE_FAMILY[pairA.archetype];

    // Guarantee contrasting theme AND contrasting roof crown silhouette across the street!
    const diffThemes = PROCEDURAL_THEMES.filter(
      (t) => t.id !== pairA.theme.id && t.roofCrown !== pairA.theme.roofCrown
    );
    const theme = pick(diffThemes.length > 0 ? diffThemes : PROCEDURAL_THEMES.filter((t) => t.id !== pairA.theme.id));

    const diffFamilyArchetypes = ALL_ARCHETYPES.filter((a) => ARCHETYPE_FAMILY[a] !== famA);
    const archetype = pick(diffFamilyArchetypes);
    return { theme, archetype };
  }

  const theme = pick(PROCEDURAL_THEMES);
  // Signature thematic biases (still allowing wild unexpected combos!)
  if ((theme.id === 'lighthouse' || theme.id === 'clocktower' || theme.id === 'rocket_pad' || theme.id === 'lego_mech' || theme.id === 'cyber_neon' || theme.id === 'skytech' || theme.id === 'art_deco_empire') && rng() < 0.56) {
    const towerBias: SilhouetteArchetype[] = [
      'eighteen_story_apex',
      'sixteen_story_twin_towers',
      'fifteen_story_citadel_spire',
      'fourteen_story_titan',
      'twelve_story_megalith',
      'grand_sky_archipelago',
      'sky_citadel_metropolis',
    ];
    return { theme, archetype: pick(towerBias) };
  }
  if ((theme.id === 'cathedral' || theme.id === 'beaux_arts') && rng() < 0.62) {
    const monumentalArchBias: SilhouetteArchetype[] = [
      'cathedral_grand_hall',
      'staircase_colosseum',
      'colossal_mega_estate',
      'great_wall_citadel',
      'sixteen_story_twin_towers',
      'twin_towers_skybridge',
      'sprawling_mega_compound',
    ];
    return { theme, archetype: pick(monumentalArchBias) };
  }
  if ((theme.id === 'bamboo_tiki' || theme.id === 'timber' || theme.id === 'mushroom' || theme.id === 'wizard' || theme.id === 'chalet') && rng() < 0.54) {
    const skyStiltBias: SilhouetteArchetype[] = [
      'giant_redwood_canopy_city',
      'waterfall_cliff_citadel',
      'grand_sky_archipelago',
      'sky_citadel_metropolis',
      'grand_five_village',
      'sprawling_mega_compound',
    ];
    return { theme, archetype: pick(skyStiltBias) };
  }
  if ((theme.id === 'egyptian' || theme.id === 'volcano_forge' || theme.id === 'mayan_jungle' || theme.id === 'bastion' || theme.id === 'ice_fortress') && rng() < 0.56) {
    const monumentBias: SilhouetteArchetype[] = [
      'great_wall_citadel',
      'twin_mesa_bridge_fort',
      'waterfall_cliff_citadel',
      'sprawling_mega_compound',
      'colossal_mega_estate',
      'sixteen_story_twin_towers',
      'eighteen_story_apex',
    ];
    return { theme, archetype: pick(monumentBias) };
  }
  if ((theme.id === 'gingerbread' || theme.id === 'tudor' || theme.id === 'circus' || theme.id === 'kawaii_pastel' || theme.id === 'pirate_cove') && rng() < 0.52) {
    const whimsicalBias: SilhouetteArchetype[] = [
      'grand_five_village',
      'sprawling_mega_compound',
      'colossal_mega_estate',
      'waterfall_cliff_citadel',
      'giant_redwood_canopy_city',
      'grand_sky_archipelago',
    ];
    return { theme, archetype: pick(whimsicalBias) };
  }
  const archetype = pick(ALL_ARCHETYPES);
  return { theme, archetype };
}

/**
 * Helper to emit a themed roof crown ornament onto any sky-platform hut or floating citadel summit!
 */
function emitCrownForSlab(
  ornaments: ProceduralOrnament[],
  crown: RoofCrownStyle,
  cx: number,
  topY: number,
  slabCy: number,
  slabW: number,
  accent?: string,
  secondaryAccent?: string
): number {
  const halfW = Math.round(slabW * 0.35);
  if (crown === 'gable' || crown === 'chimney_gable' || crown === 'windmill_gable') {
    const gh = Math.min(82, Math.max(52, Math.round(slabW * 0.34)));
    ornaments.push({ kind: 'gable_roof', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.round(slabW * 0.96), height: gh, accent, secondaryAccent });
    return topY - gh;
  } else if (crown === 'wizard_cone') {
    const ch = Math.min(118, Math.max(76, Math.round(slabW * 0.54)));
    ornaments.push({ kind: 'wizard_cone', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.round(slabW * 0.94), height: ch, accent, secondaryAccent });
    return topY - ch - 10;
  } else if (crown === 'circus_top') {
    const th = Math.min(88, Math.max(58, Math.round(slabW * 0.38)));
    ornaments.push({ kind: 'circus_top', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.round(slabW * 0.98), height: th, accent, secondaryAccent });
    return topY - th - 26;
  } else if (crown === 'onion_dome') {
    const dh = Math.min(96, Math.max(64, Math.round(slabW * 0.46)));
    ornaments.push({ kind: 'onion_dome', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.round(slabW * 0.9), height: dh, accent, secondaryAccent });
    return topY - dh - 22;
  } else if (crown === 'neon_beacon') {
    ornaments.push({ kind: 'neon_beacon', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.round(slabW * 0.86), accent, secondaryAccent });
    return topY - 72;
  } else if (crown === 'pyramid_cap') {
    const ph = Math.min(88, Math.max(56, Math.round(slabW * 0.4)));
    ornaments.push({ kind: 'pyramid_cap', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.round(slabW * 0.94), height: ph, accent, secondaryAccent });
    return topY - ph - 10;
  } else if (crown === 'rocket_nose') {
    const rh = Math.min(116, Math.max(76, Math.round(slabW * 0.54)));
    ornaments.push({ kind: 'rocket_nose', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.min(120, Math.round(slabW * 0.68)), height: rh, accent, secondaryAccent });
    return topY - rh - 18;
  } else if (crown === 'haunted_belfry') {
    const hh = Math.min(104, Math.max(68, Math.round(slabW * 0.48)));
    ornaments.push({ kind: 'haunted_belfry', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.round(slabW * 0.92), height: hh, accent, secondaryAccent });
    return topY - hh - 18;
  } else if (crown === 'tiki_thatch') {
    const th = Math.min(82, Math.max(54, Math.round(slabW * 0.36)));
    ornaments.push({ kind: 'tiki_thatch', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.round(slabW * 1.04), height: th, accent, secondaryAccent });
    return topY - th - 14;
  } else if (crown === 'ice_crown') {
    const ih = Math.min(96, Math.max(62, Math.round(slabW * 0.44)));
    ornaments.push({ kind: 'ice_crown', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.round(slabW * 0.92), height: ih, accent, secondaryAccent });
    return topY - ih - 12;
  } else if (crown === 'lava_vent') {
    const lh = Math.min(78, Math.max(54, Math.round(slabW * 0.36)));
    ornaments.push({ kind: 'lava_vent', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.min(156, Math.round(slabW * 0.78)), height: lh, accent, secondaryAccent });
    return topY - lh - 26;
  } else if (crown === 'periscope_tower') {
    const ph = Math.min(82, Math.max(56, Math.round(slabW * 0.4)));
    ornaments.push({ kind: 'periscope_tower', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.min(148, Math.round(slabW * 0.72)), height: ph, accent, secondaryAccent });
    return topY - ph - 34;
  } else if (crown === 'pinwheel_roof') {
    const gh = Math.min(72, Math.max(48, Math.round(slabW * 0.34)));
    const pr = Math.min(44, Math.max(28, Math.round(slabW * 0.18)));
    ornaments.push({ kind: 'pinwheel_roof', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.round(slabW * 0.92), height: gh, radius: pr, accent, secondaryAccent });
    return topY - gh - pr - 16;
  } else if (crown === 'mushroom_cap') {
    const mh = Math.min(94, Math.max(62, Math.round(slabW * 0.44)));
    ornaments.push({ kind: 'mushroom_cap', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.round(slabW * 1.1), height: mh, accent, secondaryAccent });
    return topY - mh - 10;
  } else if (crown === 'pirate_mast') {
    const ph = Math.min(116, Math.max(82, Math.round(slabW * 0.5)));
    ornaments.push({ kind: 'pirate_mast', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.round(slabW * 0.72), height: ph, accent, secondaryAccent });
    return topY - ph - 12;
  } else if (crown === 'mech_crest') {
    const mh = Math.min(88, Math.max(58, Math.round(slabW * 0.42)));
    ornaments.push({ kind: 'mech_crest', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.min(156, Math.round(slabW * 0.78)), height: mh, accent, secondaryAccent });
    return topY - mh - 16;
  } else if (crown === 'sun_altar') {
    const sh = Math.min(86, Math.max(58, Math.round(slabW * 0.4)));
    ornaments.push({ kind: 'sun_altar', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.round(slabW * 0.88), height: sh, accent, secondaryAccent });
    return topY - sh - 16;
  } else if (crown === 'bell_belfry') {
    const bh = Math.min(118, Math.max(80, Math.round(slabW * 0.5)));
    ornaments.push({ kind: 'bell_belfry', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.min(160, Math.round(slabW * 0.82)), height: bh, accent, secondaryAccent });
    return topY - bh - 18;
  } else if (crown === 'mansard_dormer') {
    const mh = Math.min(92, Math.max(60, Math.round(slabW * 0.36)));
    ornaments.push({ kind: 'mansard_dormer', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 8, width: Math.round(slabW * 0.96), height: mh, accent, secondaryAccent });
    return topY - mh - 14;
  }
  ornaments.push({ kind: 'pennant', x: cx, y: topY, supportX: cx, supportY: slabCy, supportHalfW: halfW, supportHalfH: 10 });
  return topY - 68;
}

/**
 * Generates an OG-inspired Floating Sky-Platform procedural world (`sky_island_archipelago`,
 * `floating_cloud_fortress`, `orbital_hover_platforms`) styled cleanly in ANY of the 30 themes!
 */
function buildProceduralSkyPlatformSpec(
  cleanSeed: string,
  name: string,
  theme: ProceduralThemeConfig,
  archetype:
    | 'sky_island_archipelago'
    | 'floating_cloud_fortress'
    | 'orbital_hover_platforms'
    | 'sky_citadel_metropolis'
    | 'grand_sky_archipelago',
  rng: () => number,
  activeAccent: string | undefined,
  activeSecondaryAccent: string | undefined,
  activeWallpaperTint: string,
  activeWallpaperPattern: WallpaperPattern,
  activeGlassStyle: BlockStyle | undefined
): HouseMapSpec {
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length) % arr.length];
  const isTechTheme =
    theme.id === 'skytech' ||
    theme.id === 'cyber_neon' ||
    theme.id === 'rocket_pad' ||
    theme.id === 'submarine_dock' ||
    theme.id === 'industrial' ||
    theme.id === 'clocktower' ||
    theme.id === 'lego_mech' ||
    archetype === 'orbital_hover_platforms';
  const platStyle: BlockStyle = isTechTheme ? 'cloud_deck' : 'sky_island';
  const slabH = 22;
  const blocks: BlockBlueprint[] = [];
  const wallpaperRects: WallpaperRect[] = [];
  const ornaments: ProceduralOrnament[] = [];
  let highestTopY = -300;
  const spots: Vec2[] = [];

  if (archetype === 'floating_cloud_fortress') {
    // 2 colossal floating multi-story citadels hovering one above the other with a huge open sky gulf!
    const lowerTopY = -260;
    const lowerPlatH = 38;
    blocks.push({
      x: 0,
      y: lowerTopY + lowerPlatH * 0.5,
      w: 684,
      h: lowerPlatH,
      material: 'brick',
      style: platStyle,
      isStatic: true,
    });

    // Lower Citadel Floor 1 (4 bays: -310..+310, wallH = 114)
    const lf1H = 114;
    const lf1Cols = [-310, -155, 0, 155, 310];
    const lf1CeilY = lowerTopY - lf1H - slabH;
    wallpaperRects.push({ x: 0, y: lf1CeilY, w: 620, h: lf1H + slabH });
    lf1Cols.forEach((cx, ci) => {
      const useGlass = ci === lf1Cols.length - 1;
      blocks.push({
        x: cx,
        y: lowerTopY - lf1H * 0.5,
        w: useGlass ? 20 : 24,
        h: lf1H,
        material: useGlass ? 'glass' : theme.outerWallMat,
        style: useGlass ? activeGlassStyle : theme.outerWallStyle,
      });
    });
    // Split deck cleanly over center column x = 0
    blocks.push({ x: -166, y: lowerTopY - lf1H - slabH * 0.5, w: 328, h: slabH, material: theme.floorMat, style: theme.floorStyle });
    blocks.push({ x: 166, y: lowerTopY - lf1H - slabH * 0.5, w: 328, h: slabH, material: theme.floorMat, style: theme.floorStyle });
    blocks.push({ x: -78, y: lowerTopY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
    const pLow = pick(theme.props);
    blocks.push({
      x: 78,
      y: pLow === 'chandelier' ? lowerTopY - lf1H + PROP_DIMS[pLow].h * 0.5 : lowerTopY - PROP_DIMS[pLow].h * 0.5,
      w: PROP_DIMS[pLow].w,
      h: PROP_DIMS[pLow].h,
      material: 'prop',
      propKind: pLow,
    });
    spots.push({ x: 232, y: lowerTopY - 24 }); // Spot 0: low front
    spots.push({ x: -232, y: lowerTopY - 24 }); // Spot 3 (will reorder below)

    // Lower Citadel Floor 2 (3 bays: -246..+246, wallH = 104)
    const lf2H = 104;
    const lf2Cols = [-246, -82, 82, 246];
    const lf2CeilY = lf1CeilY - lf2H - slabH;
    wallpaperRects.push({ x: 0, y: lf2CeilY, w: 492, h: lf2H + slabH });
    lf2Cols.forEach((cx, ci) => {
      const useGlass = ci === lf2Cols.length - 1;
      blocks.push({
        x: cx,
        y: lf1CeilY - lf2H * 0.5,
        w: useGlass ? 20 : 22,
        h: lf2H,
        material: useGlass ? 'glass' : theme.innerWallMat,
        style: useGlass ? activeGlassStyle : theme.innerWallStyle,
      });
    });
    blocks.push({ x: 0, y: lf1CeilY - lf2H - slabH * 0.5, w: 532, h: slabH, material: 'roof', style: theme.roofStyle });
    blocks.push({ x: -164, y: lf1CeilY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
    spots.push({ x: 164, y: lf1CeilY - 24 });

    // UPPER FLOATING SKY CITADEL hovering high above (-740 top surface, 180px open sky gulf!)
    const upperTopY = -740;
    const upperPlatH = 38;
    blocks.push({
      x: 0,
      y: upperTopY + upperPlatH * 0.5,
      w: 584,
      h: upperPlatH,
      material: 'brick',
      style: platStyle,
      isStatic: true,
    });
    const upperHeights = [108, 100, 94];
    const upperHalfs = [256, 198, 128];
    let curY = upperTopY;
    for (let ut = 0; ut < 3; ut++) {
      const wh = upperHeights[ut];
      const hw = upperHalfs[ut];
      const ceilY = curY - wh - slabH;
      const cols = ut === 0 ? [-hw, -86, 86, hw] : ut === 1 ? [-hw, 0, hw] : [-hw, hw];
      wallpaperRects.push({ x: 0, y: ceilY, w: hw * 2, h: wh + slabH });
      cols.forEach((cx, ci) => {
        const useGlass = ci === cols.length - 1 && ut >= 1;
        blocks.push({
          x: cx,
          y: curY - wh * 0.5,
          w: useGlass ? 20 : 24,
          h: wh,
          material: useGlass ? 'glass' : theme.outerWallMat,
          style: useGlass ? activeGlassStyle : theme.outerWallStyle,
        });
      });
      blocks.push({
        x: 0,
        y: curY - wh - slabH * 0.5,
        w: hw * 2 + 40,
        h: slabH,
        material: ut === 2 ? 'roof' : theme.floorMat,
        style: ut === 2 ? theme.roofStyle : theme.floorStyle,
      });
      if (ut === 0) {
        blocks.push({ x: 0, y: curY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
        spots.push({ x: 170, y: curY - 24 });
      } else if (ut === 1) {
        const pMid = pick(theme.props);
        blocks.push({
          x: -98,
          y: pMid === 'chandelier' ? curY - wh + PROP_DIMS[pMid].h * 0.5 : curY - PROP_DIMS[pMid].h * 0.5,
          w: PROP_DIMS[pMid].w,
          h: PROP_DIMS[pMid].h,
          material: 'prop',
          propKind: pMid,
        });
        spots.push({ x: 98, y: curY - 24 });
      } else {
        spots.push({ x: 0, y: curY - 24 });
        highestTopY = emitCrownForSlab(
          ornaments,
          theme.roofCrown,
          0,
          ceilY,
          curY - wh - slabH * 0.5,
          hw * 2 + 40,
          activeAccent,
          activeSecondaryAccent
        );
      }
      curY = ceilY;
    }

    const neighborSpots: [Vec2, Vec2, Vec2, Vec2, Vec2, Vec2] = [
      spots[0], // 0: low front
      spots[3], // 1: upper front
      spots[2], // 2: low-2 front
      spots[1], // 3: low rear
      spots[4], // 4: upper mid
      spots[5], // 5: summit
    ];
    return {
      id: 'procedural',
      name,
      tagline: `Seeded sky floating cloud fortress ${theme.id} (${cleanSeed})`,
      stories: '2 Sky Citadels',
      foundationWidth: 0,
      footprintWidth: 700,
      footprintHeight: Math.round(-highestTopY + 30),
      isSkyMap: true,
      wallpaperRects,
      blocks,
      neighborSpots,
      wallpaperTint: activeWallpaperTint,
      wallpaperPattern: activeWallpaperPattern,
      ornaments,
      proceduralSeed: cleanSeed,
    };
  }

  // Island / Hover-Platform Archipelago Layouts!
  interface SkyIslandDef {
    cx: number;
    topY: number;
    platW: number;
    stories: 1 | 2;
    openRoof?: boolean;
    hasCrown?: boolean;
    hasTnt?: boolean;
  }

  const jitter = () => Math.round((rng() - 0.5) * 28);
  const islands: SkyIslandDef[] =
    archetype === 'grand_sky_archipelago'
      ? [
          // Colossal 9-Platform Wide & Towering Stratosphere Sky-Kingdom (1,340px wide × ~1,860px tall!)
          { cx: 510, topY: -190 + jitter(), platW: 256, stories: 1, hasTnt: true },
          { cx: -510, topY: -240 + jitter(), platW: 266, stories: 2, hasTnt: true, hasCrown: true },
          { cx: 20, topY: -360 + jitter(), platW: 300, stories: 2, hasCrown: true },
          { cx: 470, topY: -620 + jitter(), platW: 224, stories: 1, openRoof: true, hasTnt: true },
          { cx: -460, topY: -760 + jitter(), platW: 258, stories: 2, hasCrown: true },
          { cx: 140, topY: -860 + jitter(), platW: 260, stories: 1, hasTnt: true, hasCrown: true },
          { cx: 430, topY: -1120 + jitter(), platW: 238, stories: 1, hasCrown: true },
          { cx: -350, topY: -1240 + jitter(), platW: 248, stories: 1, hasTnt: true, hasCrown: true },
          { cx: 10, topY: -1520 + jitter(), platW: 284, stories: 2, hasCrown: true },
        ]
      : archetype === 'sky_citadel_metropolis'
      ? [
          // Colossal 7-Platform Stratosphere Sky-City reaching y = -1480 into the high clouds!
          { cx: 266, topY: -180 + jitter(), platW: 264, stories: 1, hasTnt: true },
          { cx: -272, topY: -330 + jitter(), platW: 278, stories: 2, hasTnt: true, hasCrown: true },
          { cx: 6, topY: -570 + jitter(), platW: 312, stories: 2, hasCrown: true },
          { cx: 280, topY: -770 + jitter(), platW: 224, stories: 1, openRoof: true, hasTnt: true },
          { cx: -268, topY: -980 + jitter(), platW: 268, stories: 1, hasCrown: true },
          { cx: 196, topY: -1180 + jitter(), platW: 242, stories: 1, hasTnt: true, hasCrown: true },
          { cx: -56, topY: -1420 + jitter(), platW: 274, stories: 2, hasCrown: true },
        ]
      : archetype === 'sky_island_archipelago'
        ? [
            { cx: 232, topY: -190 + jitter(), platW: 248, stories: 1, hasTnt: true },
            { cx: -242, topY: -310 + jitter(), platW: 256, stories: 1, hasTnt: true, hasCrown: true },
            { cx: 0, topY: -530 + jitter(), platW: 266, stories: 2, hasCrown: true },
            { cx: 248, topY: -720 + jitter(), platW: 212, stories: 1, openRoof: true, hasTnt: true },
            { cx: -244, topY: -900 + jitter(), platW: 248, stories: 1, hasCrown: true },
            { cx: 36, topY: -1100 + jitter(), platW: 234, stories: 1, hasCrown: true },
          ]
        : [
            // orbital_hover_platforms: 5 dramatic ascending floating battle decks!
            { cx: 246, topY: -200 + jitter(), platW: 238, stories: 1, hasTnt: true },
            { cx: -14, topY: -400 + jitter(), platW: 246, stories: 1, hasTnt: true },
            { cx: -250, topY: -620 + jitter(), platW: 242, stories: 1, hasCrown: true },
            { cx: 242, topY: -760 + jitter(), platW: 214, stories: 1, openRoof: true, hasTnt: true },
            { cx: -10, topY: -980 + jitter(), platW: 344, stories: 2, hasCrown: true },
          ];

  const islandSpots: Vec2[] = [];
  for (let idx = 0; idx < islands.length; idx++) {
    const isl = islands[idx];
    const platH = 34;
    blocks.push({
      x: isl.cx,
      y: isl.topY + platH * 0.5,
      w: isl.platW,
      h: platH,
      material: 'brick',
      style: platStyle,
      isStatic: true,
    });

    const halfRoom = Math.round(isl.platW * 0.4);
    const wallH1 = isl.openRoof ? 98 : 108;

    if (isl.openRoof) {
      // Classic OG open-air sky sniper platform with rear windbreak & front glass shield!
      blocks.push({
        x: isl.cx - halfRoom,
        y: isl.topY - wallH1 * 0.5,
        w: 22,
        h: wallH1,
        material: theme.outerWallMat,
        style: theme.outerWallStyle,
      });
      blocks.push({
        x: isl.cx + halfRoom,
        y: isl.topY - wallH1 * 0.5,
        w: 20,
        h: wallH1,
        material: 'glass',
        style: activeGlassStyle,
      });
      if (isl.hasTnt) {
        blocks.push({ x: isl.cx - Math.round(halfRoom * 0.45), y: isl.topY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
      }
      islandSpots.push({ x: isl.cx + Math.round(halfRoom * 0.35), y: isl.topY - 24 });
      if (isl.topY - wallH1 < highestTopY) highestTopY = isl.topY - wallH1;
    } else {
      let curY = isl.topY;
      for (let st = 0; st < isl.stories; st++) {
        const wh = st === 0 ? wallH1 : 98;
        const hw = st === 0 ? halfRoom : Math.round(halfRoom * 0.8);
        const ceilY = curY - wh - slabH;
        const isLastStory = st === isl.stories - 1;
        wallpaperRects.push({ x: isl.cx, y: ceilY, w: hw * 2, h: wh + slabH });
        blocks.push({
          x: isl.cx - hw,
          y: curY - wh * 0.5,
          w: 24,
          h: wh,
          material: theme.outerWallMat,
          style: theme.outerWallStyle,
        });
        const useGlass = st === 0 || rng() < 0.55;
        blocks.push({
          x: isl.cx + hw,
          y: curY - wh * 0.5,
          w: useGlass ? 20 : 24,
          h: wh,
          material: useGlass ? 'glass' : theme.outerWallMat,
          style: useGlass ? activeGlassStyle : theme.outerWallStyle,
        });
        const slabW = hw * 2 + 36;
        const slabCy = curY - wh - slabH * 0.5;
        blocks.push({
          x: isl.cx,
          y: slabCy,
          w: slabW,
          h: slabH,
          material: isLastStory ? 'roof' : theme.floorMat,
          style: isLastStory ? theme.roofStyle : theme.floorStyle,
        });

        if (st === 0) {
          if (isl.hasTnt && hw >= 88) {
            blocks.push({ x: isl.cx - Math.round(hw * 0.45), y: curY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
            islandSpots.push({ x: isl.cx + Math.round(hw * 0.36), y: curY - 24 });
          } else {
            const pKind = pick(theme.props);
            const dims = PROP_DIMS[pKind];
            if (hw * 2 >= dims.w + 96) {
              blocks.push({
                x: isl.cx - Math.round(hw * 0.46),
                y: pKind === 'chandelier' ? curY - wh + dims.h * 0.5 : curY - dims.h * 0.5,
                w: dims.w,
                h: dims.h,
                material: 'prop',
                propKind: pKind,
              });
              islandSpots.push({ x: isl.cx + Math.round(hw * 0.36), y: curY - 24 });
            } else {
              islandSpots.push({ x: isl.cx, y: curY - 24 });
            }
          }
        } else {
          // 2nd story on a 5-island orbital layout gets the 6th neighbor!
          if (archetype === 'orbital_hover_platforms' && idx === islands.length - 1) {
            islandSpots.push({ x: isl.cx, y: curY - 24 });
          } else {
            const pKind = pick(theme.props);
            const dims = PROP_DIMS[pKind];
            blocks.push({
              x: isl.cx,
              y: pKind === 'chandelier' ? curY - wh + dims.h * 0.5 : curY - dims.h * 0.5,
              w: dims.w,
              h: dims.h,
              material: 'prop',
              propKind: pKind,
            });
          }
        }

        if (isLastStory) {
          let topAfter = ceilY;
          if (isl.hasCrown) {
            topAfter = emitCrownForSlab(
              ornaments,
              theme.roofCrown,
              isl.cx,
              ceilY,
              slabCy,
              slabW,
              activeAccent,
              activeSecondaryAccent
            );
          }
          if (topAfter < highestTopY) highestTopY = topAfter;
        }
        curY = ceilY;
      }
    }
  }

  // Ensure exactly 6 spots with Spot 0 on lowest street-front island!
  while (islandSpots.length < 6) {
    islandSpots.push({ ...islandSpots[islandSpots.length - 1] });
  }
  const neighborSpots: [Vec2, Vec2, Vec2, Vec2, Vec2, Vec2] =
    archetype === 'grand_sky_archipelago'
      ? [islandSpots[0], islandSpots[3], islandSpots[2], islandSpots[1], islandSpots[6], islandSpots[8]]
      : archetype === 'sky_citadel_metropolis'
      ? [islandSpots[0], islandSpots[3], islandSpots[2], islandSpots[1], islandSpots[5], islandSpots[6]]
      : archetype === 'sky_island_archipelago'
        ? [islandSpots[0], islandSpots[3], islandSpots[2], islandSpots[1], islandSpots[4], islandSpots[5]]
        : [islandSpots[0], islandSpots[3], islandSpots[1], islandSpots[2], islandSpots[4], islandSpots[5]];

  return {
    id: 'procedural',
    name,
    tagline: `Seeded sky ${archetype.replace(/_/g, ' ')} ${theme.id} (${cleanSeed})`,
    stories: `${islands.length} Sky Platforms`,
    foundationWidth: 0,
    footprintWidth: archetype === 'grand_sky_archipelago' ? 1340 : 740,
    footprintHeight: Math.round(-highestTopY + 32),
    isSkyMap: true,
    wallpaperRects,
    blocks,
    neighborSpots,
    wallpaperTint: activeWallpaperTint,
    wallpaperPattern: activeWallpaperPattern,
    ornaments,
    proceduralSeed: cleanSeed,
  };
}

/**
 * Generates wide, dramatic terrain-integrated natural-landscape procedural fortresses:
 * - `waterfall_cliff_citadel`: 3 ascending stepped natural bedrock cliff ledges (~1,320px wide × ~1,380px tall!)
 * - `twin_mesa_bridge_fort`: Twin giant rock mesas linked by a destructible canyon sky-bridge (~1,340px wide!)
 * - `giant_redwood_canopy_city`: Twin colossal ancient redwood trunks carrying sprawling elevated canopy treehouses (~1,300px wide!)
 */
function buildProceduralLandscapeHouseSpec(
  cleanSeed: string,
  name: string,
  theme: ProceduralThemeConfig,
  archetype: 'waterfall_cliff_citadel' | 'twin_mesa_bridge_fort' | 'giant_redwood_canopy_city',
  rng: () => number,
  activeAccent: string | undefined,
  activeSecondaryAccent: string | undefined,
  activeWallpaperTint: string,
  activeWallpaperPattern: WallpaperPattern,
  activeGlassStyle: BlockStyle | undefined
): HouseMapSpec {
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length) % arr.length];
  const blocks: BlockBlueprint[] = [];
  const wallpaperRects: WallpaperRect[] = [];
  const ornaments: ProceduralOrnament[] = [];
  const slabH = 22;
  let highestTopY = -360;

  const naturalCliffStyle: BlockStyle =
    theme.id === 'egyptian' || theme.id === 'mediterranean' || theme.id === 'mayan_jungle'
      ? 'sandstone_mesa'
      : theme.id === 'ice_fortress'
        ? 'glacial_ice'
        : theme.id === 'volcano_forge'
          ? 'volcanic_basalt'
          : theme.id === 'mushroom' || theme.id === 'timber' || theme.id === 'bamboo_tiki' || theme.id === 'chalet'
            ? 'moss_cliff'
            : 'cliff_rock';

  const buildStack = (
    cx: number,
    baseY: number,
    halfW: number,
    stories: number,
    bays: number,
    hasCrown: boolean,
    hasTnt: boolean
  ): { topY: number; floorSpots: Vec2[] } => {
    let curY = baseY;
    const floorSpots: Vec2[] = [];
    for (let st = 0; st < stories; st++) {
      const h = st === 0 ? 106 : Math.max(84, 98 - st * 3);
      const shrink = st >= 2 ? (st - 1) * 14 : 0;
      const hw = Math.max(76, halfW - shrink);
      const ceilY = curY - h - slabH;
      const effBays = Math.max(1, Math.min(bays, Math.floor((hw * 2) / 118)));
      const cols = buildColumnsForSpan(cx - hw, cx + hw, effBays);
      wallpaperRects.push({ x: cx, y: ceilY, w: hw * 2, h: h + slabH });
      for (let ci = 0; ci < cols.length; ci++) {
        const colX = cols[ci];
        const isFront = ci === cols.length - 1;
        const useGlass = isFront && (st >= 1 || rng() < 0.45);
        blocks.push({
          x: colX,
          y: curY - h * 0.5,
          w: useGlass ? 20 : 24,
          h,
          material: useGlass ? 'glass' : st === 0 ? theme.outerWallMat : theme.innerWallMat,
          style: useGlass ? activeGlassStyle : st === 0 ? theme.outerWallStyle : theme.innerWallStyle,
        });
      }
      const isLast = st === stories - 1;
      const slabW = hw * 2 + 34;
      const slabCy = curY - h - slabH * 0.5;
      blocks.push({
        x: cx,
        y: slabCy,
        w: slabW,
        h: slabH,
        material: isLast ? 'roof' : theme.floorMat,
        style: isLast ? theme.roofStyle : theme.floorStyle,
      });

      // Bay centers for props & neighbor spots
      const bayMidRight = (cols[cols.length - 2] + cols[cols.length - 1]) * 0.5;
      const bayMidLeft = (cols[0] + cols[1]) * 0.5;
      floorSpots.push({ x: Math.round(bayMidRight), y: curY - 24 });
      if (st === 0 && hasTnt && cols.length >= 3) {
        blocks.push({ x: Math.round(bayMidLeft), y: curY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
      } else if (st === 1 && cols.length >= 3) {
        const pKind = pick(theme.props);
        const dims = PROP_DIMS[pKind];
        if (cols[1] - cols[0] >= dims.w + 42) {
          blocks.push({
            x: Math.round(bayMidLeft),
            y: pKind === 'chandelier' ? curY - h + dims.h * 0.5 : curY - dims.h * 0.5,
            w: dims.w,
            h: dims.h,
            material: 'prop',
            propKind: pKind,
          });
        }
      }

      if (isLast) {
        let topAfter = ceilY;
        if (hasCrown) {
          topAfter = emitCrownForSlab(
            ornaments,
            theme.roofCrown,
            cx,
            ceilY,
            slabCy,
            slabW,
            activeAccent,
            activeSecondaryAccent
          );
        }
        if (topAfter < highestTopY) highestTopY = topAfter;
      }
      curY = ceilY;
    }
    return { topY: curY, floorSpots };
  };

  if (archetype === 'waterfall_cliff_citadel') {
    // 3 stepped natural cliff terraces rising from street-front (+455) to high summit (-375)!
    blocks.push({ x: 60, y: -90, w: 368, h: 180, material: 'brick', style: naturalCliffStyle, isStatic: true });
    blocks.push({ x: -380, y: -185, w: 486, h: 370, material: 'brick', style: naturalCliffStyle, isStatic: true });

    const front = buildStack(456, 0, 152, 2, 2, false, true);
    const mid = buildStack(60, -180, 148, 3, 2, true, true);
    const summit = buildStack(-380, -370, 198, 6, 3, true, true);

    const spots: [Vec2, Vec2, Vec2, Vec2, Vec2, Vec2] = [
      front.floorSpots[0],
      front.floorSpots[1],
      mid.floorSpots[0],
      mid.floorSpots[2],
      summit.floorSpots[0],
      summit.floorSpots[5],
    ];
    return {
      id: 'procedural',
      name,
      tagline: `Seeded waterfall cliff citadel ${theme.id} (${cleanSeed})`,
      stories: '3 Cliff Tiers',
      foundationWidth: 0,
      footprintWidth: 1320,
      footprintHeight: Math.round(-highestTopY + 36),
      wallpaperRects,
      blocks,
      neighborSpots: spots,
      wallpaperTint: activeWallpaperTint,
      wallpaperPattern: activeWallpaperPattern,
      ornaments,
      proceduralSeed: cleanSeed,
    };
  }

  if (archetype === 'twin_mesa_bridge_fort') {
    // Twin towering natural canyon mesas (left -400 h=210, right +400 h=170) linked by destructible canyon bridge!
    const mesaStyle: BlockStyle = naturalCliffStyle === 'cliff_rock' ? 'sandstone_mesa' : naturalCliffStyle;
    blocks.push({ x: -400, y: -105, w: 460, h: 210, material: 'brick', style: mesaStyle, isStatic: true });
    blocks.push({ x: 400, y: -85, w: 460, h: 170, material: 'brick', style: mesaStyle, isStatic: true });
    // Center gorge bridge deck spanning cleanly at y = -170 - 12 = -182? Wait: left mesa top is -210, right is -170!
    // Make BOTH mesas level at -180 so the destructible timber bridge rests 100% flush across the 340px chasm!
    blocks[0].y = -90;
    blocks[0].h = 180;
    blocks[1].y = -90;
    blocks[1].h = 180;
    // Destructible bridge resting on inner shoulders (-195..+195, w=390, y=-180-12=-192)
    blocks.push({ x: 0, y: -192, w: 386, h: 24, material: 'wood', style: theme.floorStyle });
    blocks.push({ x: 0, y: -228, w: 34, h: 48, material: 'prop', propKind: 'tnt' });

    const rightTower = buildStack(418, -180, 174, 5, 2, true, true);
    const leftTower = buildStack(-418, -180, 178, 7, 2, true, true);
    const spots: [Vec2, Vec2, Vec2, Vec2, Vec2, Vec2] = [
      rightTower.floorSpots[0],
      rightTower.floorSpots[2],
      rightTower.floorSpots[4],
      leftTower.floorSpots[0],
      leftTower.floorSpots[3],
      leftTower.floorSpots[6],
    ];
    return {
      id: 'procedural',
      name,
      tagline: `Seeded twin mesa bridge fort ${theme.id} (${cleanSeed})`,
      stories: 'Twin Mesas',
      foundationWidth: 0,
      footprintWidth: 1340,
      footprintHeight: Math.round(-highestTopY + 36),
      wallpaperRects,
      blocks,
      neighborSpots: spots,
      wallpaperTint: activeWallpaperTint,
      wallpaperPattern: activeWallpaperPattern,
      ornaments,
      proceduralSeed: cleanSeed,
    };
  }

  // giant_redwood_canopy_city: Twin colossal ancient redwood trunks carrying sprawling elevated canopy treehouses!
  // Static colossal root trunks (y = -210..0, w = 138) + wide static canopy bough platforms at y = -210!
  blocks.push({ x: -370, y: -105, w: 138, h: 210, material: 'wood', style: 'redwood_bark', isStatic: true });
  blocks.push({ x: 370, y: -105, w: 138, h: 210, material: 'wood', style: 'redwood_bark', isStatic: true });
  blocks.push({ x: -370, y: -226, w: 480, h: 32, material: 'wood', style: 'canopy', isStatic: true });
  blocks.push({ x: 370, y: -226, w: 480, h: 32, material: 'wood', style: 'canopy', isStatic: true });
  // Suspended destructible canopy sky-bridge linking the two giant trees (resting flush on -242)
  blocks.push({ x: 0, y: -253, w: 300, h: 22, material: 'wood', style: 'alpine_log' });
  blocks.push({ x: 0, y: -288, w: 34, h: 48, material: 'prop', propKind: 'tnt' });

  const rightTreehouse = buildStack(390, -242, 178, 4, 2, true, true);
  const leftTreehouse = buildStack(-390, -242, 184, 6, 3, true, true);
  const spots: [Vec2, Vec2, Vec2, Vec2, Vec2, Vec2] = [
    rightTreehouse.floorSpots[0],
    rightTreehouse.floorSpots[2],
    rightTreehouse.floorSpots[3],
    leftTreehouse.floorSpots[0],
    leftTreehouse.floorSpots[3],
    leftTreehouse.floorSpots[5],
  ];
  return {
    id: 'procedural',
    name,
    tagline: `Seeded giant redwood canopy city ${theme.id} (${cleanSeed})`,
    stories: 'Redwood Canopy',
    foundationWidth: 0,
    footprintWidth: 1300,
    footprintHeight: Math.round(-highestTopY + 36),
    wallpaperRects,
    blocks,
    neighborSpots: spots,
    wallpaperTint: activeWallpaperTint,
    wallpaperPattern: activeWallpaperPattern,
    ornaments,
    proceduralSeed: cleanSeed,
  };
}

const PROCEDURAL_CACHE = new Map<string, HouseMapSpec>();
const MAX_CACHE_SIZE = 64;

/**
 * Generates a 100% deterministic, architecturally varied, physics-stable 2-to-12-story procedural house
 * or floating Sky-Platform archipelago from `(seed, slot)`. Coordinates are in canonical left-house space
 * (+X faces the street); mirrored automatically for right house.
 */
export function generateProceduralHouseSpec(seed: string, slot: 'left' | 'right' = 'left'): HouseMapSpec {
  const cleanSeed = normalizeWorldSeed(seed) || 'DEFAULT';
  const cacheKey = `${cleanSeed}::${slot}`;
  const cached = PROCEDURAL_CACHE.get(cacheKey);
  if (cached) return cached;

  const { theme, archetype } = pickThemeAndArchetype(cleanSeed, slot);
  const rng = createSeededRng(`house::${cleanSeed}::${slot}`);
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length) % arr.length];
  const randRange = (min: number, max: number) => min + rng() * (max - min);

  const adj = pick(theme.adjectives);
  const noun = pick(theme.nouns);
  const name = `${adj} ${noun}`;

  // Per-seed color, interior wallpaper pattern & hybrid glass/trim variance so even same-theme houses look fresh!
  const accentPair = theme.accentVariants ? pick(theme.accentVariants) : null;
  const activeAccent = accentPair ? accentPair[0] : theme.gableColor;
  const activeSecondaryAccent = accentPair ? accentPair[1] : theme.gableSecondary;
  const activeWallpaperTint = theme.wallpaperVariants ? pick(theme.wallpaperVariants) : theme.wallpaperTint;
  const basePattern: WallpaperPattern =
    theme.wallpaperPattern ?? THEME_DEFAULT_WALLPAPER_PATTERN[theme.id] ?? 'stripes';
  const activeWallpaperPattern: WallpaperPattern = rng() < 0.76 ? basePattern : pick(ALL_WALLPAPER_PATTERNS);
  const activeGlassStyle: BlockStyle | undefined =
    rng() < 0.22 ? (theme.glassStyle === 'stained_glass' ? 'standard' : 'stained_glass') : theme.glassStyle;

  if (
    archetype === 'sky_island_archipelago' ||
    archetype === 'floating_cloud_fortress' ||
    archetype === 'orbital_hover_platforms' ||
    archetype === 'sky_citadel_metropolis' ||
    archetype === 'grand_sky_archipelago'
  ) {
    const skySpec = buildProceduralSkyPlatformSpec(
      cleanSeed,
      name,
      theme,
      archetype,
      rng,
      activeAccent,
      activeSecondaryAccent,
      activeWallpaperTint,
      activeWallpaperPattern,
      activeGlassStyle
    );
    if (PROCEDURAL_CACHE.size >= MAX_CACHE_SIZE) {
      const oldest = PROCEDURAL_CACHE.keys().next().value;
      if (oldest) PROCEDURAL_CACHE.delete(oldest);
    }
    PROCEDURAL_CACHE.set(cacheKey, skySpec);
    return skySpec;
  }

  if (
    archetype === 'waterfall_cliff_citadel' ||
    archetype === 'twin_mesa_bridge_fort' ||
    archetype === 'giant_redwood_canopy_city'
  ) {
    const landSpec = buildProceduralLandscapeHouseSpec(
      cleanSeed,
      name,
      theme,
      archetype,
      rng,
      activeAccent,
      activeSecondaryAccent,
      activeWallpaperTint,
      activeWallpaperPattern,
      activeGlassStyle
    );
    if (PROCEDURAL_CACHE.size >= MAX_CACHE_SIZE) {
      const oldest = PROCEDURAL_CACHE.keys().next().value;
      if (oldest) PROCEDURAL_CACHE.delete(oldest);
    }
    PROCEDURAL_CACHE.set(cacheKey, landSpec);
    return landSpec;
  }

  const slabH = theme.floorStyle === 'pagoda_eave' ? 26 : 22;
  const rawOverhang =
    theme.floorStyle === 'pagoda_eave'
      ? 28
      : theme.id === 'chalet' || theme.id === 'tudor' || theme.id === 'gingerbread'
        ? 24
        : 20;
  const overhang =
    archetype === 'chess_castle_crenellation'
      ? 16
      : archetype === 'three_cottage_village' ||
          archetype === 'grand_five_village' ||
          archetype === 'great_wall_citadel' ||
          archetype === 'sprawling_mega_compound' ||
          archetype === 'colossal_mega_estate' ||
          archetype === 'cathedral_grand_hall' ||
          archetype === 'stepped_cantilever_loft'
        ? Math.min(rawOverhang, 20)
        : rawOverhang;

  // Story count (2 to 18!!), colossal widths up to 1,400px, and ceiling heights vary WILDLY by archetype!
  let storyCount: number;
  let baseHalfW: number;
  let wallHeights: number[];

  if (archetype === 'eighteen_story_apex') {
    storyCount = 18;
    baseHalfW = Math.round(randRange(356, 384));
    wallHeights = [102, 98, 96, 94, 92, 90, 88, 86, 84, 84, 82, 82, 80, 80, 78, 78, 76, 74];
  } else if (archetype === 'sixteen_story_twin_towers') {
    storyCount = 16;
    baseHalfW = Math.round(randRange(472, 496));
    wallHeights = [104, 100, 96, 94, 92, 90, 88, 86, 84, 84, 82, 82, 80, 78, 76, 74];
  } else if (archetype === 'sprawling_mega_compound') {
    storyCount = 10;
    baseHalfW = Math.round(randRange(618, 646));
    wallHeights = [112, 106, 102, 98, 94, 92, 88, 86, 84, 80];
  } else if (archetype === 'grand_five_village') {
    storyCount = 8;
    baseHalfW = Math.round(randRange(632, 654));
    wallHeights = [114, 108, 102, 98, 94, 90, 86, 82];
  } else if (archetype === 'great_wall_citadel') {
    storyCount = 9;
    baseHalfW = Math.round(randRange(638, 662));
    wallHeights = [112, 106, 102, 96, 92, 88, 86, 84, 80];
  } else if (archetype === 'fifteen_story_citadel_spire') {
    storyCount = 15;
    baseHalfW = Math.round(randRange(312, 344));
    wallHeights = [104, 100, 96, 94, 92, 90, 88, 86, 84, 82, 80, 78, 76, 74, 72];
  } else if (archetype === 'fourteen_story_titan') {
    storyCount = 14;
    baseHalfW = Math.round(randRange(348, 380));
    wallHeights = [106, 102, 98, 94, 92, 90, 88, 86, 84, 82, 80, 78, 76, 74];
  } else if (archetype === 'colossal_mega_estate') {
    storyCount = 8;
    baseHalfW = Math.round(randRange(540, 582));
    wallHeights = [120, 112, 106, 102, 96, 92, 88, 84];
  } else if (archetype === 'twelve_story_megalith') {
    storyCount = 12;
    baseHalfW = Math.round(randRange(296, 330));
    wallHeights = [106, 100, 96, 92, 88, 86, 84, 82, 80, 78, 76, 74];
  } else if (archetype === 'eleven_story_cloud_spire') {
    storyCount = 11;
    baseHalfW = Math.round(randRange(306, 338));
    wallHeights = [108, 102, 98, 94, 90, 88, 86, 84, 82, 78, 76];
  } else if (archetype === 'ten_story_babel_tower') {
    storyCount = 10;
    baseHalfW = Math.round(randRange(356, 392));
    wallHeights = [110, 104, 100, 96, 92, 90, 88, 84, 80, 78];
  } else if (archetype === 'nine_story_megaspire') {
    storyCount = 9;
    baseHalfW = Math.round(randRange(212, 232));
    wallHeights = [108, 102, 96, 92, 88, 84, 80, 78, 74];
  } else if (archetype === 'needle_skyscraper') {
    storyCount = 8;
    baseHalfW = Math.round(randRange(186, 208));
    wallHeights = [110, 102, 98, 94, 90, 86, 82, 78];
  } else if (archetype === 'two_story_megabunker') {
    storyCount = 2;
    baseHalfW = Math.round(randRange(382, 396));
    wallHeights = [144, 134];
  } else if (archetype === 'slender_spire_tower') {
    storyCount = 7;
    baseHalfW = Math.round(randRange(222, 250));
    wallHeights = [122, 114, 110, 106, 102, 96, 90];
  } else if (archetype === 'twin_bunker_compound') {
    storyCount = 3;
    baseHalfW = Math.round(randRange(374, 392));
    wallHeights = [132, 122, 114];
  } else if (archetype === 'chess_castle_crenellation') {
    storyCount = 4;
    baseHalfW = 384;
    wallHeights = [124, 118, 112, 98];
  } else if (archetype === 'three_cottage_village') {
    storyCount = 5;
    baseHalfW = 382;
    wallHeights = [124, 116, 110, 104, 96];
  } else if (archetype === 'stilt_canopy_palace') {
    storyCount = 5;
    baseHalfW = 344;
    wallHeights = [134, 122, 118, 112, 104];
  } else if (archetype === 'triple_stilt_treehouse') {
    storyCount = 5;
    baseHalfW = 356;
    wallHeights = [142, 122, 114, 108, 98];
  } else if (archetype === 'skybridge_twin_towers_high') {
    storyCount = 6;
    baseHalfW = Math.round(randRange(364, 382));
    wallHeights = [122, 116, 112, 108, 102, 96];
  } else if (archetype === 'asymmetric_bridge_canyon') {
    storyCount = 6;
    baseHalfW = Math.round(randRange(366, 382));
    wallHeights = [126, 118, 114, 108, 102, 96];
  } else if (archetype === 'staircase_colosseum') {
    storyCount = 5;
    baseHalfW = Math.round(randRange(372, 388));
    wallHeights = [126, 120, 114, 108, 102];
  } else if (archetype === 'stepped_cantilever_loft') {
    storyCount = 5;
    baseHalfW = 368;
    wallHeights = [126, 120, 114, 108, 102];
  } else if (archetype === 'hollow_o_donut') {
    storyCount = 6;
    baseHalfW = Math.round(randRange(356, 374));
    wallHeights = [122, 114, 112, 108, 106, 98];
  } else if (archetype === 'cathedral_grand_hall') {
    storyCount = 6;
    baseHalfW = Math.round(randRange(358, 376));
    wallHeights = [164, 114, 108, 102, 96, 90];
  } else if (archetype === 'sprawling_courtyard_villa') {
    storyCount = 4;
    baseHalfW = Math.round(randRange(366, 386));
    wallHeights = [128, 120, 116, 108];
  } else if (archetype === 'broad_fortress_keep') {
    storyCount = 5;
    baseHalfW = Math.round(randRange(340, 366));
    wallHeights = [126, 120, 114, 110, 104];
  } else if (archetype === 'uneven_twin_spires') {
    storyCount = 7;
    baseHalfW = Math.round(randRange(348, 372));
    wallHeights = [122, 116, 112, 106, 102, 96, 90];
  } else if (archetype === 'split_arch_viaduct') {
    storyCount = rng() < 0.5 ? 5 : 6;
    baseHalfW = Math.round(randRange(356, 376));
    wallHeights = [138, 118, 112, 108, 102, 96].slice(0, storyCount);
  } else if (archetype === 'cliffside_l_estate') {
    storyCount = rng() < 0.45 ? 7 : 6;
    baseHalfW = Math.round(randRange(350, 372));
    wallHeights = [124, 116, 112, 108, 102, 96, 90].slice(0, storyCount);
  } else if (archetype === 'front_bastion_wall') {
    storyCount = 6;
    baseHalfW = Math.round(randRange(348, 370));
    wallHeights = [124, 118, 112, 108, 102, 96];
  } else if (archetype === 'stepped_ziggurat') {
    storyCount = rng() < 0.4 ? 5 : 6;
    baseHalfW = Math.round(randRange(362, 382));
    wallHeights = [124, 118, 114, 108, 102, 96].slice(0, storyCount);
  } else if (archetype === 'staggered_hilltown') {
    storyCount = rng() < 0.45 ? 5 : 6;
    baseHalfW = Math.round(randRange(348, 372));
    wallHeights = [124, 118, 114, 108, 102, 96].slice(0, storyCount);
  } else {
    // twin_towers_skybridge
    storyCount = 6;
    baseHalfW = Math.round(randRange(348, 372));
    wallHeights = [124, 118, 114, 110, 104, 96];
  }

  // Deterministic permutation of cottage heights for three_cottage_village ([3,5,4], [5,3,4], [4,3,5], etc.)
  const cottagePermutations: Array<[number, number, number]> = [
    [3, 5, 4],
    [4, 5, 3],
    [5, 3, 4],
    [3, 4, 5],
  ];
  const cottageHeights = pick(cottagePermutations);

  // Flip hilltown cascade or uneven tall-spire side deterministically for extra variety
  const tallOnRear = rng() < 0.58;
  const tiers: TierGeometry[] = [];
  let cursorY = 0;

  for (let t = 0; t < storyCount; t++) {
    const wallH = wallHeights[t];
    const floorY = cursorY;
    const ceilY = floorY - wallH - slabH;
    const prevSlabs =
      t === 0
        ? [{ left: -baseHalfW - 24, right: baseHalfW + 24 }]
        : tiers[t - 1].slabLefts.map((s) => ({ left: s.left, right: s.right }));

    const spans: TierSpan[] = [];
    let solidSupportRequired = false;

    if (archetype === 'eighteen_story_apex') {
      // Colossal 18-story stratosphere super-skyscraper (~2,050px tall!) with aligned setback tiers & continuous center spine!
      solidSupportRequired = t <= 14;
      if (t <= 3) {
        const clamped = filterAndClampSpanToSlabs(-baseHalfW, baseHalfW, prevSlabs, 480);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 6) });
      } else if (t <= 8) {
        const halfW = Math.round(baseHalfW * 0.667);
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 320);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 4) });
      } else if (t <= 13) {
        const halfW = Math.round(baseHalfW * 0.34);
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 180);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      } else {
        const halfW = t <= 15 ? 108 : 92;
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 140);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      }
    } else if (archetype === 'sixteen_story_twin_towers') {
      // Twin 16-story skyscrapers (1,020px wide × 1,850px tall!) standing side-by-side with aligned twin shafts & high sky-bridges!
      solidSupportRequired = true;
      const outer = t <= 5 ? baseHalfW : t <= 10 ? baseHalfW - 46 : baseHalfW - 84;
      const inner = t <= 5 ? 116 : t <= 10 ? 142 : 168;
      const leftT = filterAndClampSpanToSlabs(-outer, -inner, prevSlabs, 140);
      const rightT = filterAndClampSpanToSlabs(inner, outer, prevSlabs, 140);
      if (leftT) spans.push({ left: leftT.left, right: leftT.right, cols: buildColumnsForSpan(leftT.left, leftT.right, 2) });
      if (rightT) spans.push({ left: rightT.left, right: rightT.right, cols: buildColumnsForSpan(rightT.left, rightT.right, 2) });
    } else if (archetype === 'sprawling_mega_compound') {
      // Massive 1,320px-wide × 10-story sprawling imperial palace with outer wings, courtyards & soaring central keep!
      solidSupportRequired = t <= 5;
      if (t <= 2) {
        const lWing = filterAndClampSpanToSlabs(-baseHalfW + t * 8, -354, prevSlabs, 200);
        const center = filterAndClampSpanToSlabs(-286 + t * 6, 286 - t * 6, prevSlabs, 420);
        const rWing = filterAndClampSpanToSlabs(354, baseHalfW - t * 8, prevSlabs, 200);
        if (lWing) spans.push({ left: lWing.left, right: lWing.right, cols: buildColumnsForSpan(lWing.left, lWing.right, 2) });
        if (center) spans.push({ left: center.left, right: center.right, cols: buildColumnsForSpan(center.left, center.right, 4) });
        if (rWing) spans.push({ left: rWing.left, right: rWing.right, cols: buildColumnsForSpan(rWing.left, rWing.right, 2) });
      } else if (t <= 4) {
        const lWing = filterAndClampSpanToSlabs(-baseHalfW + 30, -384, prevSlabs, 150);
        const center = filterAndClampSpanToSlabs(-236 + (t - 3) * 18, 236 - (t - 3) * 18, prevSlabs, 320);
        const rWing = filterAndClampSpanToSlabs(384, baseHalfW - 30, prevSlabs, 150);
        if (lWing) spans.push({ left: lWing.left, right: lWing.right, cols: buildColumnsForSpan(lWing.left, lWing.right, 2) });
        if (center) spans.push({ left: center.left, right: center.right, cols: buildColumnsForSpan(center.left, center.right, 3) });
        if (rWing) spans.push({ left: rWing.left, right: rWing.right, cols: buildColumnsForSpan(rWing.left, rWing.right, 2) });
      } else {
        const hw = Math.max(88, 202 - (t - 5) * 24);
        const center = filterAndClampSpanToSlabs(-hw, hw, prevSlabs, 130);
        if (center) spans.push({ left: center.left, right: center.right, cols: buildColumnsForSpan(center.left, center.right, t <= 7 ? 2 : 1) });
      }
    } else if (archetype === 'grand_five_village') {
      // Sprawling 1,350px-wide neighborhood street of 5 distinct multi-story buildings standing side-by-side!
      solidSupportRequired = t <= 3;
      const bldgs: Array<{ l: number; r: number; h: number }> = [
        { l: -baseHalfW, r: -446, h: 4 },
        { l: -386, r: -186, h: 6 },
        { l: -124, r: 124, h: 8 },
        { l: 186, r: 386, h: 5 },
        { l: 446, r: baseHalfW, h: 3 },
      ];
      for (const b of bldgs) {
        if (t < b.h) {
          const inset = t * 6;
          const clamped = filterAndClampSpanToSlabs(b.l + inset, b.r - inset, prevSlabs, 118);
          if (clamped) {
            const bays = clamped.right - clamped.left >= 210 ? 2 : 1;
            spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, bays) });
          }
        }
      }
    } else if (archetype === 'great_wall_citadel') {
      // Colossal 1,380px-wide Great Wall Fortress with 4 spaced fortified curtain wall bays & 4 staggered watchtowers!
      solidSupportRequired = t <= 4;
      const wallSegs: Array<{ l: number; r: number; towerH: number }> = [
        { l: -baseHalfW, r: -366, towerH: 6 },
        { l: -302, r: -34, towerH: 9 },
        { l: 34, r: 302, towerH: 7 },
        { l: 366, r: baseHalfW, towerH: 5 },
      ];
      for (const seg of wallSegs) {
        if (t < seg.towerH) {
          const inset = t < 2 ? t * 4 : 18 + (t - 2) * 8;
          const clamped = filterAndClampSpanToSlabs(seg.l + inset, seg.r - inset, prevSlabs, 116);
          if (clamped) {
            const bays = clamped.right - clamped.left >= 210 ? 2 : 1;
            spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, bays) });
          }
        }
      }
    } else if (archetype === 'fifteen_story_citadel_spire') {
      // Colossal 15-story stratosphere skyscraper tapering cleanly onto exact aligned load-bearing column lines!
      solidSupportRequired = t <= 12;
      if (t <= 4) {
        const clamped = filterAndClampSpanToSlabs(-baseHalfW, baseHalfW, prevSlabs, 340);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 4) });
      } else if (t <= 9) {
        // Exact 0.5 * baseHalfW aligns directly onto [-0.5, 0, +0.5] columns of the 4-bay podium!
        const halfW = Math.round(baseHalfW * 0.5);
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 220);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      } else if (t <= 12) {
        const halfW = Math.round(baseHalfW * 0.5);
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 160);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      } else {
        const halfW = Math.round(baseHalfW * 0.34);
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 130);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      }
    } else if (archetype === 'fourteen_story_titan') {
      // Broad-shouldered 14-story stepped mega-monolith skyscraper!
      solidSupportRequired = t <= 8;
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 5);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t <= 3) {
        const shrink = t * 12;
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + shrink, baseHalfW - shrink, prevSlabs, 380);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 4) });
      } else if (t <= 7) {
        const shrink = 48 + (t - 4) * 16;
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + shrink, baseHalfW - shrink, prevSlabs, 260);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 3) });
      } else if (t <= 10) {
        const halfW = 178 - (t - 8) * 18;
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 180);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      } else {
        const halfW = t === 11 ? 122 : t === 12 ? 104 : 88;
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 124);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: [clamped.left, clamped.right] });
      }
    } else if (archetype === 'colossal_mega_estate') {
      // Massive 1,180px-wide 8-story colossal grand compound with twin flanking 4-story wings + soaring 8-story central keep!
      solidSupportRequired = t <= 4;
      if (t <= 1) {
        const lWing = filterAndClampSpanToSlabs(-baseHalfW + t * 8, -286, prevSlabs, 200);
        const center = filterAndClampSpanToSlabs(-224 + t * 6, 224 - t * 6, prevSlabs, 320);
        const rWing = filterAndClampSpanToSlabs(286, baseHalfW - t * 8, prevSlabs, 200);
        if (lWing) spans.push({ left: lWing.left, right: lWing.right, cols: buildColumnsForSpan(lWing.left, lWing.right, 2) });
        if (center) spans.push({ left: center.left, right: center.right, cols: buildColumnsForSpan(center.left, center.right, 3) });
        if (rWing) spans.push({ left: rWing.left, right: rWing.right, cols: buildColumnsForSpan(rWing.left, rWing.right, 2) });
      } else if (t <= 3) {
        const lWing = filterAndClampSpanToSlabs(-baseHalfW + 24, -304, prevSlabs, 150);
        const center = filterAndClampSpanToSlabs(-202 + (t - 2) * 14, 202 - (t - 2) * 14, prevSlabs, 260);
        const rWing = filterAndClampSpanToSlabs(304, baseHalfW - 24, prevSlabs, 150);
        if (lWing) spans.push({ left: lWing.left, right: lWing.right, cols: buildColumnsForSpan(lWing.left, lWing.right, 2) });
        if (center) spans.push({ left: center.left, right: center.right, cols: buildColumnsForSpan(center.left, center.right, 3) });
        if (rWing) spans.push({ left: rWing.left, right: rWing.right, cols: buildColumnsForSpan(rWing.left, rWing.right, 2) });
      } else if (t <= 6) {
        const hw = 170 - (t - 4) * 20;
        const clamped = filterAndClampSpanToSlabs(-hw, hw, prevSlabs, 150);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      } else {
        const clamped = filterAndClampSpanToSlabs(-98, 98, prevSlabs, 130);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: [clamped.left, clamped.right] });
      }
    } else if (archetype === 'twelve_story_megalith') {
      // Colossal 12-story cloud-piercing monolith skyscraper!
      solidSupportRequired = t <= 7;
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 4);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t <= 3) {
        const shrink = t * 7;
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + shrink, baseHalfW - shrink, prevSlabs, 320);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 3) });
      } else if (t <= 7) {
        const shrink = 24 + (t - 4) * 11;
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + shrink, baseHalfW - shrink, prevSlabs, 220);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      } else if (t <= 9) {
        const halfW = t === 8 ? 132 : 114;
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 160);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      } else {
        const halfW = t === 10 ? 96 : 80;
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 120);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: [clamped.left, clamped.right] });
      }
    } else if (archetype === 'eleven_story_cloud_spire') {
      // Soaring 11-story tapered cloud spire with twin stepped lower shoulders!
      solidSupportRequired = t <= 7;
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 4);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t <= 2) {
        const shrink = t * 8;
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + shrink, baseHalfW - shrink, prevSlabs, 320);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 3) });
      } else if (t <= 6) {
        const shrink = 30 + (t - 3) * 14;
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + shrink, baseHalfW - shrink, prevSlabs, 210);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      } else if (t <= 8) {
        const halfW = t === 7 ? 124 : 106;
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 148);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, t === 7 ? 2 : 1) });
      } else {
        const halfW = t === 9 ? 90 : 76;
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 118);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: [clamped.left, clamped.right] });
      }
    } else if (archetype === 'ten_story_babel_tower') {
      // Monumental 10-story terraced Babylonian / Art-Deco grand skyscraper!
      solidSupportRequired = t <= 6;
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 5);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t <= 2) {
        const shrink = t * 14;
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + shrink, baseHalfW - shrink, prevSlabs, 360);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 4) });
      } else if (t <= 5) {
        const shrink = 44 + (t - 3) * 20;
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + shrink, baseHalfW - shrink, prevSlabs, 260);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 3) });
      } else if (t <= 7) {
        const halfW = t === 6 ? 152 : 128;
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 180);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      } else {
        const halfW = t === 8 ? 104 : 84;
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 128);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: [clamped.left, clamped.right] });
      }
    } else if (archetype === 'nine_story_megaspire') {
      // Colossal 9-story megaspire tapering dramatically from base to cloud-piercing observatory!
      solidSupportRequired = t <= 5;
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 3);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t <= 2) {
        const shrink = t * 8;
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + shrink, baseHalfW - shrink, prevSlabs, 260);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 3) });
      } else if (t <= 5) {
        const shrink = 22 + (t - 3) * 12;
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + shrink, baseHalfW - shrink, prevSlabs, 200);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      } else if (t <= 7) {
        const halfW = t === 6 ? 122 : 100;
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 140);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, t === 6 ? 2 : 1) });
      } else {
        const clamped = filterAndClampSpanToSlabs(-82, 82, prevSlabs, 120);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: [clamped.left, clamped.right] });
      }
    } else if (archetype === 'two_story_megabunker') {
      // Ultra-low, ultra-wide 2-story armored megabunker hugging the lawn!
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 6);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else {
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + 18, baseHalfW - 18, prevSlabs, 580);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 5) });
      }
    } else if (archetype === 'chess_castle_crenellation') {
      // Wide 4-story fortress crowned with 4 distinct crenellated chess-rook turrets!
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 6);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t === 1) {
        const clamped = filterAndClampSpanToSlabs(-372, 372, prevSlabs, 620);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 6) });
      } else if (t === 2) {
        const clamped = filterAndClampSpanToSlabs(-362, 362, prevSlabs, 600);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 5) });
      } else {
        const merlons: Array<[number, number]> = [
          [-356, -230],
          [-152, -32],
          [32, 152],
          [230, 356],
        ];
        for (const [mL, mR] of merlons) {
          const clamped = filterAndClampSpanToSlabs(mL, mR, prevSlabs, 108);
          if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: [clamped.left, clamped.right] });
        }
      }
    } else if (archetype === 'triple_stilt_treehouse') {
      // 100% open-air ground-level stilts supporting a massive floating 4-story treetop compound!
      if (t === 0) {
        solidSupportRequired = true;
        spans.push({ left: -352, right: -286, cols: [-352, -286], openAir: true });
        spans.push({ left: -72, right: 72, cols: [-72, 0, 72], openAir: true });
        spans.push({ left: 286, right: 352, cols: [286, 352], openAir: true });
      } else if (t === 1) {
        const clamped = filterAndClampSpanToSlabs(-340, 340, prevSlabs, 520);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 5) });
      } else if (t === 2) {
        const clamped = filterAndClampSpanToSlabs(-296, 296, prevSlabs, 420);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 4) });
      } else if (t === 3) {
        const lCab = filterAndClampSpanToSlabs(-282, -88, prevSlabs, 148);
        const rCab = filterAndClampSpanToSlabs(88, 282, prevSlabs, 148);
        if (lCab) spans.push({ left: lCab.left, right: lCab.right, cols: buildColumnsForSpan(lCab.left, lCab.right, 2) });
        if (rCab) spans.push({ left: rCab.left, right: rCab.right, cols: buildColumnsForSpan(rCab.left, rCab.right, 2) });
      } else {
        const targetSlab =
          prevSlabs.length >= 2 ? (tallOnRear ? prevSlabs[0] : prevSlabs[prevSlabs.length - 1]) : prevSlabs[0];
        const clamped = filterAndClampSpanToSlabs(targetSlab.left + 20, targetSlab.right - 20, [targetSlab], 124);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: [clamped.left, clamped.right] });
      }
    } else if (archetype === 'skybridge_twin_towers_high') {
      // Twin 6-story skyscrapers separated from ground level by an open canyon, bridged high at Story 5 + twin summit turrets!
      if (t === 0) {
        solidSupportRequired = true;
        const leftCols = buildColumnsForSpan(-baseHalfW, -108, 2);
        const rightCols = buildColumnsForSpan(108, baseHalfW, 2);
        spans.push({ left: leftCols[0], right: leftCols[leftCols.length - 1], cols: leftCols });
        spans.push({ left: rightCols[0], right: rightCols[rightCols.length - 1], cols: rightCols });
      } else if (t <= 3) {
        solidSupportRequired = true;
        for (const pSlab of prevSlabs) {
          const inset = t === 3 ? 20 : 18;
          const clamped = filterAndClampSpanToSlabs(pSlab.left + inset, pSlab.right - inset, [pSlab], 140);
          if (clamped) {
            spans.push({
              left: clamped.left,
              right: clamped.right,
              cols: buildColumnsForSpan(clamped.left, clamped.right, t <= 2 ? 2 : 1),
            });
          }
        }
      } else if (t === 4) {
        // High skybridge penthouse uniting both soaring towers!
        const clamped = filterAndClampSpanToSlabs(-314, 314, prevSlabs, 460);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 4) });
      } else {
        // Twin summit observation turrets framing an open sky notch!
        const lTur = filterAndClampSpanToSlabs(-302, -132, prevSlabs, 132);
        const rTur = filterAndClampSpanToSlabs(132, 302, prevSlabs, 132);
        if (lTur) spans.push({ left: lTur.left, right: lTur.right, cols: [lTur.left, lTur.right] });
        if (rTur) spans.push({ left: rTur.left, right: rTur.right, cols: [rTur.left, rTur.right] });
      }
    } else if (archetype === 'asymmetric_bridge_canyon') {
      // Tall 6-story rear fortress + chunky 3-story gatehouse over a ground canyon, bridged at Story 3!
      if (t === 0) {
        solidSupportRequired = true;
        const leftCols = buildColumnsForSpan(-baseHalfW, -92, 3);
        const rightCols = buildColumnsForSpan(118, baseHalfW, 2);
        spans.push({ left: leftCols[0], right: leftCols[leftCols.length - 1], cols: leftCols });
        spans.push({ left: rightCols[0], right: rightCols[rightCols.length - 1], cols: rightCols });
      } else if (t === 1) {
        solidSupportRequired = true;
        for (const pSlab of prevSlabs) {
          const clamped = filterAndClampSpanToSlabs(pSlab.left + 18, pSlab.right - 18, [pSlab], 150);
          if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
        }
      } else if (t === 2) {
        const clamped = filterAndClampSpanToSlabs(-334, 334, prevSlabs, 480);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 4) });
      } else if (t === 3) {
        const desL = tallOnRear ? -318 : -14;
        const desR = tallOnRear ? 14 : 318;
        const clamped = filterAndClampSpanToSlabs(desL, desR, prevSlabs, 220);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 3) });
      } else if (t === 4) {
        const mainPrev = mergeContiguousSlabs(prevSlabs)[0];
        const clamped = filterAndClampSpanToSlabs(mainPrev.left + 22, mainPrev.right - 22, prevSlabs, 180);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      } else {
        const mainPrev = mergeContiguousSlabs(prevSlabs)[0];
        const cx = (mainPrev.left + mainPrev.right) * 0.5;
        const clamped = filterAndClampSpanToSlabs(cx - 102, cx + 102, prevSlabs, 130);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: [clamped.left, clamped.right] });
      }
    } else if (archetype === 'staircase_colosseum') {
      // Grand U-shaped amphitheater bowl stepping OUTWARD into twin stadium grandstands!
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 6);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t === 1) {
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + 12, baseHalfW - 12, prevSlabs, 580);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 5) });
      } else if (t === 2) {
        const lw = filterAndClampSpanToSlabs(-baseHalfW + 18, -92, prevSlabs, 180);
        const rw = filterAndClampSpanToSlabs(92, baseHalfW - 18, prevSlabs, 180);
        if (lw) spans.push({ left: lw.left, right: lw.right, cols: buildColumnsForSpan(lw.left, lw.right, 2) });
        if (rw) spans.push({ left: rw.left, right: rw.right, cols: buildColumnsForSpan(rw.left, rw.right, 2) });
      } else if (t === 3) {
        const lw = filterAndClampSpanToSlabs(-baseHalfW + 22, -152, prevSlabs, 148);
        const rw = filterAndClampSpanToSlabs(152, baseHalfW - 22, prevSlabs, 148);
        if (lw) spans.push({ left: lw.left, right: lw.right, cols: buildColumnsForSpan(lw.left, lw.right, 2) });
        if (rw) spans.push({ left: rw.left, right: rw.right, cols: buildColumnsForSpan(rw.left, rw.right, 2) });
      } else {
        const lw = filterAndClampSpanToSlabs(-baseHalfW + 26, -206, prevSlabs, 118);
        const rw = filterAndClampSpanToSlabs(206, baseHalfW - 26, prevSlabs, 118);
        if (lw) spans.push({ left: lw.left, right: lw.right, cols: [lw.left, lw.right] });
        if (rw) spans.push({ left: rw.left, right: rw.right, cols: [rw.left, rw.right] });
      }
    } else if (archetype === 'stepped_cantilever_loft') {
      // Dramatic modernist S-curve stacked lofts shifting left -> right -> left with architectural cantilever stilts!
      if (t === 0) {
        solidSupportRequired = true;
        spans.push({ left: -364, right: 92, cols: [-364, -212, -60, 92] });
        spans.push({ left: 252, right: 336, cols: [252, 336], openAir: true });
      } else if (t === 1) {
        solidSupportRequired = true;
        spans.push({ left: -344, right: -268, cols: [-344, -268], openAir: true });
        spans.push({ left: -96, right: 340, cols: [-96, 50, 195, 340] });
      } else if (t === 2) {
        const clamped = filterAndClampSpanToSlabs(-336, 110, prevSlabs, 320);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 3) });
      } else if (t === 3) {
        const clamped = filterAndClampSpanToSlabs(-186, 96, prevSlabs, 210);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      } else {
        const clamped = filterAndClampSpanToSlabs(-156, 68, prevSlabs, 150);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      }
    } else if (archetype === 'needle_skyscraper') {
      // Ultra-narrow 8-story needle skyscraper soaring into the clouds!
      solidSupportRequired = t <= 4;
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 3);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t <= 2) {
        const shrink = t * 10;
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + shrink, baseHalfW - shrink, prevSlabs, 250);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 3) });
      } else if (t <= 5) {
        const shrink = 26 + (t - 3) * 14;
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + shrink, baseHalfW - shrink, prevSlabs, 180);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      } else {
        const halfW = t === 6 ? 104 : 84;
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 130);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: [clamped.left, clamped.right] });
      }
    } else if (archetype === 'twin_bunker_compound') {
      // Ultra-low 3-story twin fortified bunkers separated by an open central street-level courtyard!
      if (t === 0) {
        const leftCols = buildColumnsForSpan(-baseHalfW, -64, 3);
        const rightCols = buildColumnsForSpan(64, baseHalfW, 3);
        spans.push({ left: leftCols[0], right: leftCols[leftCols.length - 1], cols: leftCols });
        spans.push({ left: rightCols[0], right: rightCols[rightCols.length - 1], cols: rightCols });
      } else {
        const inset = t === 1 ? 22 : 34;
        for (const pSlab of prevSlabs) {
          const clamped = filterAndClampSpanToSlabs(pSlab.left + inset, pSlab.right - inset, [pSlab], 150);
          if (clamped) {
            spans.push({
              left: clamped.left,
              right: clamped.right,
              cols: buildColumnsForSpan(clamped.left, clamped.right, t === 1 ? 3 : 2),
            });
          }
        }
      }
    } else if (archetype === 'three_cottage_village') {
      // THREE completely separate mini-houses of varying heights (3, 4, 5 stories) with open sky alleys!
      const villageLots: Array<[number, number]> = [
        [-380, -168],
        [-92, 92],
        [168, 380],
      ];
      if (t === 0) {
        for (const [lotL, lotR] of villageLots) {
          const cols = buildColumnsForSpan(lotL, lotR, 2);
          spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
        }
      } else {
        for (let ci = 0; ci < 3; ci++) {
          if (t >= cottageHeights[ci]) continue;
          const [lotL, lotR] = villageLots[ci];
          const shrink = t * 6;
          const clamped = filterAndClampSpanToSlabs(lotL + shrink, lotR - shrink, prevSlabs, 118);
          if (clamped) {
            const targetBays = clamped.right - clamped.left >= 180 ? 2 : 1;
            spans.push({
              left: clamped.left,
              right: clamped.right,
              cols: buildColumnsForSpan(clamped.left, clamped.right, targetBays),
            });
          }
        }
      }
    } else if (archetype === 'stilt_canopy_palace') {
      // Dramatic elevated mushroom / stilt palace: narrow lobby core + open-air outer stilts supporting a massive upper canopy!
      if (t === 0) {
        solidSupportRequired = true;
        spans.push({ left: -338, right: -270, cols: [-338, -270], openAir: true });
        spans.push({ left: -144, right: 144, cols: [-144, 0, 144] });
        spans.push({ left: 270, right: 338, cols: [270, 338], openAir: true });
      } else if (t === 1) {
        solidSupportRequired = true;
        spans.push({ left: -336, right: -272, cols: [-336, -272], openAir: true });
        spans.push({ left: -138, right: 138, cols: [-138, 0, 138] });
        spans.push({ left: 272, right: 336, cols: [272, 336], openAir: true });
      } else if (t === 2) {
        // Massive elevated full-width canopy blooming out across all stilts!
        const clamped = filterAndClampSpanToSlabs(-334, 334, prevSlabs, 520);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 5) });
      } else if (t === 3) {
        const clamped = filterAndClampSpanToSlabs(-286, 286, prevSlabs, 420);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 4) });
      } else {
        const clamped = filterAndClampSpanToSlabs(-176, 176, prevSlabs, 200);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      }
    } else if (archetype === 'hollow_o_donut') {
      // Giant Hollow O-Frame / Triumphal Arch: solid 2-story plinth, huge 2-story open sky window in center, bridged wide across top!
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 5);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t === 1) {
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + 12, baseHalfW - 12, prevSlabs, 520);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 5) });
      } else if (t === 2) {
        solidSupportRequired = true;
        const lw = filterAndClampSpanToSlabs(-baseHalfW + 16, -152, prevSlabs, 148);
        const rw = filterAndClampSpanToSlabs(152, baseHalfW - 16, prevSlabs, 148);
        if (lw && rw) {
          spans.push({ left: lw.left, right: lw.right, cols: buildColumnsForSpan(lw.left, lw.right, 2) });
          spans.push({ left: rw.left, right: rw.right, cols: buildColumnsForSpan(rw.left, rw.right, 2) });
        }
      } else if (t === 3) {
        solidSupportRequired = true;
        if (prevSlabs.length >= 2) {
          const lw = filterAndClampSpanToSlabs(prevSlabs[0].left + 18, prevSlabs[0].right - 18, [prevSlabs[0]], 130);
          const rw = filterAndClampSpanToSlabs(prevSlabs[1].left + 18, prevSlabs[1].right - 18, [prevSlabs[1]], 130);
          if (lw && rw) {
            spans.push({ left: lw.left, right: lw.right, cols: buildColumnsForSpan(lw.left, lw.right, 1) });
            spans.push({ left: rw.left, right: rw.right, cols: buildColumnsForSpan(rw.left, rw.right, 1) });
          }
        }
      } else if (t === 4) {
        // Wide grand bridge penthouse sealing the top of the giant O-frame!
        const clamped = filterAndClampSpanToSlabs(-310, 310, prevSlabs, 460);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 4) });
      } else {
        const clamped = filterAndClampSpanToSlabs(-216, 216, prevSlabs, 260);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 3) });
      }
    } else if (archetype === 'cathedral_grand_hall') {
      // Double-height 164px Grand Cathedral Hall rising into 3 Gothic peaks (two 3-story side chapels + soaring 6-story central spire)!
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 5);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t === 1) {
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + 14, baseHalfW - 14, prevSlabs, 520);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 5) });
      } else if (t === 2) {
        // Splits into 3 distinct chapels/towers: Left Chapel, Central Nave, Right Chapel!
        const lChap = filterAndClampSpanToSlabs(-baseHalfW + 20, -168, prevSlabs, 130);
        const cNave = filterAndClampSpanToSlabs(-94, 94, prevSlabs, 140);
        const rChap = filterAndClampSpanToSlabs(168, baseHalfW - 20, prevSlabs, 130);
        if (lChap) spans.push({ left: lChap.left, right: lChap.right, cols: buildColumnsForSpan(lChap.left, lChap.right, 1) });
        if (cNave) spans.push({ left: cNave.left, right: cNave.right, cols: buildColumnsForSpan(cNave.left, cNave.right, 2) });
        if (rChap) spans.push({ left: rChap.left, right: rChap.right, cols: buildColumnsForSpan(rChap.left, rChap.right, 1) });
      } else {
        // Central bell tower spire soars up through Stories 4, 5, 6 while side chapels get crowned at Story 3!
        const halfW = t === 3 ? 92 : t === 4 ? 84 : 76;
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 120);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, t === 3 ? 2 : 1) });
      }
    } else if (archetype === 'slender_spire_tower') {
      solidSupportRequired = t <= 3;
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 3);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t <= 2) {
        const shrink = t * 14;
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + shrink, baseHalfW - shrink, prevSlabs, 260);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 3) });
      } else if (t <= 4) {
        const shrink = 40 + (t - 3) * 18;
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + shrink, baseHalfW - shrink, prevSlabs, 210);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      } else {
        const halfW = t === 5 ? 128 : 96;
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 140);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, t === 5 ? 2 : 1) });
      }
    } else if (archetype === 'sprawling_courtyard_villa') {
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 6);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t === 1) {
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + 14, baseHalfW - 14, prevSlabs, 580);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 5) });
      } else if (t === 2) {
        // Two wide low flanking courtyard wings separated by an open central veranda!
        const leftWing = filterAndClampSpanToSlabs(-baseHalfW + 22, -74, prevSlabs, 210);
        const rightWing = filterAndClampSpanToSlabs(74, baseHalfW - 22, prevSlabs, 210);
        if (leftWing) spans.push({ left: leftWing.left, right: leftWing.right, cols: buildColumnsForSpan(leftWing.left, leftWing.right, 2) });
        if (rightWing) spans.push({ left: rightWing.left, right: rightWing.right, cols: buildColumnsForSpan(rightWing.left, rightWing.right, 2) });
      } else {
        // Twin cozy gabled attic wings atop both flanks!
        for (const pSlab of prevSlabs) {
          const wClamped = filterAndClampSpanToSlabs(pSlab.left + 26, pSlab.right - 26, [pSlab], 140);
          if (wClamped) {
            spans.push({ left: wClamped.left, right: wClamped.right, cols: buildColumnsForSpan(wClamped.left, wClamped.right, 2) });
          }
        }
      }
    } else if (archetype === 'split_arch_viaduct') {
      // Ground & Story 2 split into TWO separate towers with an open central archway tunnel!
      if (t === 0) {
        solidSupportRequired = true;
        const leftCols = buildColumnsForSpan(-baseHalfW, -96, 2);
        const rightCols = buildColumnsForSpan(96, baseHalfW, 2);
        spans.push({ left: leftCols[0], right: leftCols[leftCols.length - 1], cols: leftCols });
        spans.push({ left: rightCols[0], right: rightCols[rightCols.length - 1], cols: rightCols });
      } else if (t === 1) {
        solidSupportRequired = true;
        for (const pSlab of prevSlabs) {
          const clamped = filterAndClampSpanToSlabs(pSlab.left + 20, pSlab.right - 20, [pSlab], 160);
          if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
        }
      } else if (t === 2) {
        // Story 3 rises across the grand viaduct bridge connecting both towers!
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + 30, baseHalfW - 30, prevSlabs, 480);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 4) });
      } else if (t === 3) {
        const shift = tallOnRear ? -44 : 44;
        const clamped = filterAndClampSpanToSlabs(-230 + shift, 230 + shift, prevSlabs, 320);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 3) });
      } else {
        const mainPrev = mergeContiguousSlabs(prevSlabs)[0];
        const cx = (mainPrev.left + mainPrev.right) * 0.5;
        const halfW = t === storyCount - 1 ? 120 : 168;
        const clamped = filterAndClampSpanToSlabs(cx - halfW, cx + halfW, prevSlabs, 150);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, t === storyCount - 1 ? 1 : 2) });
      }
    } else if (archetype === 'cliffside_l_estate') {
      // Dramatic L-shape: wide 2-story base, then a tall 4-5 story rear cliff keep leaving a huge sunny front terrace!
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 5);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t === 1) {
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + 12, baseHalfW - 16, prevSlabs, 520);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 5) });
      } else if (t === 2) {
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + 18, 42, prevSlabs, 280);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 3) });
      } else if (t === 3) {
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + 24, 16, prevSlabs, 240);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 3) });
      } else if (t === 4) {
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + 32, -24, prevSlabs, 210);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      } else {
        const mainPrev = mergeContiguousSlabs(prevSlabs)[0];
        const cx = (mainPrev.left + mainPrev.right) * 0.5;
        const halfW = t === storyCount - 1 ? 104 : 134;
        const clamped = filterAndClampSpanToSlabs(cx - halfW, cx + halfW, prevSlabs, 140);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, t === storyCount - 1 ? 1 : 2) });
      }
    } else if (archetype === 'front_bastion_wall') {
      // Reverse L-shape: towering 6-story street-facing armored front keep guarding a low 2-story rear villa!
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 5);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t === 1) {
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + 16, baseHalfW - 12, prevSlabs, 520);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 5) });
      } else if (t === 2) {
        const clamped = filterAndClampSpanToSlabs(-42, baseHalfW - 18, prevSlabs, 280);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 3) });
      } else if (t === 3) {
        const clamped = filterAndClampSpanToSlabs(-16, baseHalfW - 22, prevSlabs, 240);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 3) });
      } else if (t === 4) {
        const clamped = filterAndClampSpanToSlabs(18, baseHalfW - 30, prevSlabs, 200);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
      } else {
        const mainPrev = mergeContiguousSlabs(prevSlabs)[0];
        const cx = (mainPrev.left + mainPrev.right) * 0.5;
        const clamped = filterAndClampSpanToSlabs(cx - 108, cx + 108, prevSlabs, 140);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: [clamped.left, clamped.right] });
      }
    } else if (archetype === 'uneven_twin_spires') {
      // Wide 2-story hall, splitting into a soaring 7-story tall spire AND a chunky 4-story short turret!
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 5);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t === 1) {
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + 12, baseHalfW - 12, prevSlabs, 520);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 5) });
      } else if (t === 2) {
        const leftWing = filterAndClampSpanToSlabs(-baseHalfW + 18, -78, prevSlabs, 180);
        const rightWing = filterAndClampSpanToSlabs(82, baseHalfW - 18, prevSlabs, 180);
        if (leftWing) spans.push({ left: leftWing.left, right: leftWing.right, cols: buildColumnsForSpan(leftWing.left, leftWing.right, 2) });
        if (rightWing) spans.push({ left: rightWing.left, right: rightWing.right, cols: buildColumnsForSpan(rightWing.left, rightWing.right, 2) });
      } else if (t === 3) {
        // Both towers continue through Story 4 (shorter turret stops after Story 4!)
        for (const pSlab of prevSlabs) {
          const clamped = filterAndClampSpanToSlabs(pSlab.left + 20, pSlab.right - 20, [pSlab], 150);
          if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 2) });
        }
      } else {
        // Only the tall spire continues for Stories 5, 6, 7!
        const targetSlab =
          prevSlabs.length >= 2 ? (tallOnRear ? prevSlabs[0] : prevSlabs[prevSlabs.length - 1]) : prevSlabs[0];
        const inset = t === 4 ? 18 : 22;
        const clamped = filterAndClampSpanToSlabs(targetSlab.left + inset, targetSlab.right - inset, [targetSlab], 124);
        if (clamped) {
          spans.push({
            left: clamped.left,
            right: clamped.right,
            cols: buildColumnsForSpan(clamped.left, clamped.right, t <= 5 ? 2 : 1),
          });
        }
      }
    } else if (archetype === 'broad_fortress_keep') {
      // Chunky 5-story flat-topped wide loft / manor compound (wide upper deck instead of pointy pyramid!)
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 5);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t <= 2) {
        const shrink = t * 14;
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + shrink, baseHalfW - shrink, prevSlabs, 480);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 5 - (t > 1 ? 1 : 0)) });
      } else {
        const shrink = t === 3 ? 34 : 52;
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + shrink, baseHalfW - shrink, prevSlabs, 420);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 4) });
      }
    } else if (archetype === 'stepped_ziggurat') {
      // Steep symmetrical terraced pyramid stepping strongly on EVERY single story!
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 5);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else {
        const frac = t / storyCount;
        const halfW = Math.round(baseHalfW * (1 - frac * 0.72));
        const clamped = filterAndClampSpanToSlabs(-halfW, halfW, prevSlabs, 148);
        if (clamped) {
          const targetBays = Math.max(1, 5 - t);
          spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, targetBays) });
        }
      }
    } else if (archetype === 'staggered_hilltown') {
      // Cascading hillside village stepping progressively to one side across all stories!
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 5);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else {
        const step = t * 56;
        const desL = tallOnRear ? -baseHalfW + t * 14 : -baseHalfW + step;
        const desR = tallOnRear ? baseHalfW - step : baseHalfW - t * 14;
        const clamped = filterAndClampSpanToSlabs(desL, desR, prevSlabs, 160);
        if (clamped) {
          const targetBays = Math.max(1, Math.min(5, Math.floor((clamped.right - clamped.left) / 128)));
          spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, targetBays) });
        }
      }
    } else {
      // twin_towers_skybridge
      if (t === 0) {
        const cols = buildColumnsForSpan(-baseHalfW, baseHalfW, 5);
        spans.push({ left: cols[0], right: cols[cols.length - 1], cols });
      } else if (t === 1) {
        const clamped = filterAndClampSpanToSlabs(-baseHalfW + 12, baseHalfW - 12, prevSlabs, 500);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 5) });
      } else if (t === 2) {
        solidSupportRequired = true;
        const leftWing = filterAndClampSpanToSlabs(-baseHalfW + 18, -116, prevSlabs, 152);
        const rightWing = filterAndClampSpanToSlabs(116, baseHalfW - 18, prevSlabs, 152);
        if (leftWing && rightWing) {
          spans.push({ left: leftWing.left, right: leftWing.right, cols: buildColumnsForSpan(leftWing.left, leftWing.right, 2) });
          spans.push({ left: rightWing.left, right: rightWing.right, cols: buildColumnsForSpan(rightWing.left, rightWing.right, 2) });
        }
      } else if (t === 3) {
        solidSupportRequired = true;
        if (prevSlabs.length >= 2) {
          const lw = filterAndClampSpanToSlabs(prevSlabs[0].left + 18, prevSlabs[0].right - 18, [prevSlabs[0]], 136);
          const rw = filterAndClampSpanToSlabs(prevSlabs[1].left + 18, prevSlabs[1].right - 18, [prevSlabs[1]], 136);
          if (lw && rw) {
            spans.push({ left: lw.left, right: lw.right, cols: buildColumnsForSpan(lw.left, lw.right, 1) });
            spans.push({ left: rw.left, right: rw.right, cols: buildColumnsForSpan(rw.left, rw.right, 1) });
          }
        }
      } else if (t === 4) {
        const clamped = filterAndClampSpanToSlabs(-210, 210, prevSlabs, 280);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: buildColumnsForSpan(clamped.left, clamped.right, 3) });
      } else {
        const mainPrev = mergeContiguousSlabs(prevSlabs)[0];
        const cx = (mainPrev.left + mainPrev.right) * 0.5;
        const clamped = filterAndClampSpanToSlabs(cx - 124, cx + 124, prevSlabs, 140);
        if (clamped) spans.push({ left: clamped.left, right: clamped.right, cols: [clamped.left, clamped.right] });
      }
    }

    // Fallback safety if a clamp ever returned empty
    if (spans.length === 0) {
      const p = mergeContiguousSlabs(prevSlabs)[0];
      const l = Math.round(p.left + 22);
      const r = Math.round(p.right - 22);
      spans.push({ left: l, right: r, cols: buildColumnsForSpan(l, r, 2) });
    }

    // Compute floor/ceiling slabs capping this tier
    const slabLefts: Array<{ left: number; right: number; cx: number; w: number }> = [];
    const spansGrandSkybridge =
      (archetype === 'twin_towers_skybridge' && t === 3 && spans.length === 2) ||
      (archetype === 'skybridge_twin_towers_high' && t === 3 && spans.length === 2) ||
      (archetype === 'sixteen_story_twin_towers' && (t === 5 || t === 10) && spans.length === 2) ||
      (archetype === 'hollow_o_donut' && t === 3 && spans.length === 2) ||
      (archetype === 'split_arch_viaduct' && t === 1 && spans.length === 2) ||
      (archetype === 'asymmetric_bridge_canyon' && t === 1 && spans.length === 2);
    const spansStiltCanopyDeck =
      (archetype === 'stilt_canopy_palace' && t === 1 && spans.length === 3) ||
      (archetype === 'triple_stilt_treehouse' && t === 0 && spans.length === 3);
    const spansCantileverDeck0 = archetype === 'stepped_cantilever_loft' && t === 0 && spans.length === 2;
    const spansCantileverDeck1 = archetype === 'stepped_cantilever_loft' && t === 1 && spans.length === 2;

    if (spansStiltCanopyDeck) {
      // Twin massive overhanging canopy deck halves meeting cleanly over the central column at x = 0!
      const L = spans[0].left - overhang;
      const R = spans[spans.length - 1].right + overhang;
      const leftR = -2;
      const rightL = 2;
      slabLefts.push({ left: L, right: leftR, cx: Math.round((L + leftR) * 0.5), w: Math.round(leftR - L) });
      slabLefts.push({ left: rightL, right: R, cx: Math.round((rightL + R) * 0.5), w: Math.round(R - rightL) });
    } else if (spansCantileverDeck0) {
      // Split cleanly over column x = +92 so both box & cantilevered right wing sit rock-solid!
      const L = spans[0].left - overhang;
      const R = spans[1].right + overhang;
      slabLefts.push({ left: L, right: 90, cx: Math.round((L + 90) * 0.5), w: Math.round(90 - L) });
      slabLefts.push({ left: 94, right: R, cx: Math.round((94 + R) * 0.5), w: Math.round(R - 94) });
    } else if (spansCantileverDeck1) {
      // Split cleanly over column x = -96 so cantilevered left wing & right loft both sit rock-solid!
      const L = spans[0].left - overhang;
      const R = spans[1].right + overhang;
      slabLefts.push({ left: L, right: -98, cx: Math.round((L - 98) * 0.5), w: Math.round(-98 - L) });
      slabLefts.push({ left: -94, right: R, cx: Math.round((-94 + R) * 0.5), w: Math.round(R + 94) });
    } else if (spansGrandSkybridge) {
      const L = spans[0].left - overhang;
      const R = spans[1].right + overhang;
      slabLefts.push({ left: L, right: R, cx: Math.round((L + R) * 0.5), w: Math.round(R - L) });
    } else {
      for (const sp of spans) {
        const L = sp.left - overhang;
        const R = sp.right + overhang;
        const totalW = R - L;
        const targetMid = (L + R) * 0.5;
        let bestSplitCol: number | null = null;
        if (totalW > 560 && sp.cols.length >= 4) {
          let bestDist = Infinity;
          for (let ci = 1; ci < sp.cols.length - 1; ci++) {
            const c = sp.cols[ci];
            const dist = Math.abs(c - targetMid);
            if (dist < bestDist && c - L >= 180 && R - c >= 180) {
              bestDist = dist;
              bestSplitCol = c;
            }
          }
        }
        if (bestSplitCol !== null) {
          const halfGap = 2;
          const leftR = bestSplitCol - halfGap;
          const rightL = bestSplitCol + halfGap;
          const wL = leftR - L;
          const wR = R - rightL;
          slabLefts.push({ left: L, right: leftR, cx: Math.round(L + wL * 0.5), w: Math.round(wL) });
          slabLefts.push({ left: rightL, right: R, cx: Math.round(rightL + wR * 0.5), w: Math.round(wR) });
        } else {
          slabLefts.push({ left: L, right: R, cx: Math.round((L + R) * 0.5), w: Math.round(totalW) });
        }
      }
    }

    // Hard structural invariant: adjacent slabs on the same tier must NEVER overlap (min 4px clean seam)
    slabLefts.sort((a, b) => a.left - b.left);
    for (let si = 0; si < slabLefts.length - 1; si++) {
      const curr = slabLefts[si];
      const next = slabLefts[si + 1];
      if (curr.right > next.left - 4) {
        const seam = Math.round((curr.right + next.left) * 0.5);
        curr.right = seam - 2;
        curr.w = Math.max(48, Math.round(curr.right - curr.left));
        curr.cx = Math.round(curr.left + curr.w * 0.5);
        next.left = seam + 2;
        next.w = Math.max(48, Math.round(next.right - next.left));
        next.cx = Math.round(next.left + next.w * 0.5);
      }
    }

    tiers.push({
      tierIdx: t,
      floorY,
      wallH,
      slabH,
      ceilY,
      spans,
      slabLefts,
      solidSupportRequired,
    });
    cursorY = ceilY;
  }

  // Emit blocks, wallpaper rects, candidate bays for neighbors & props, and ornaments!
  const blocks: BlockBlueprint[] = [];
  const wallpaperRects: WallpaperRect[] = [];
  const ornaments: ProceduralOrnament[] = [];
  const wantsRollingBoulder = rng() < 0.45;
  let bouldersPlaced = 0;
  const maxBoulders = wantsRollingBoulder ? 1 : 0;

  interface BaySlot {
    tierIdx: number;
    cx: number;
    floorY: number;
    ceilBottomY: number;
    hasOverheadSlab: boolean;
    width: number;
    isStreetFront: boolean;
  }
  const allBays: BaySlot[] = [];

  const isSteelTheme =
    theme.id === 'industrial' ||
    theme.id === 'dreadnought' ||
    theme.id === 'skytech' ||
    theme.id === 'rocket_pad' ||
    theme.id === 'submarine_dock';

  for (const tier of tiers) {
    const wallCy = tier.floorY - tier.wallH * 0.5;
    const slabCy = tier.floorY - tier.wallH - tier.slabH * 0.5;
    const isTopTier = tier.tierIdx === storyCount - 1;

    for (let spanIdx = 0; spanIdx < tier.spans.length; spanIdx++) {
      const sp = tier.spans[spanIdx];
      const isRightmostSpan = spanIdx === tier.spans.length - 1;

      if (!sp.openAir) {
        wallpaperRects.push({
          x: Math.round((sp.left + sp.right) * 0.5),
          y: tier.ceilY,
          w: Math.round(sp.right - sp.left),
          h: Math.round(tier.floorY - tier.ceilY),
        });
      }

      // Vertical wall columns (prevent adjacent glass panes & enforce sturdy load-bearing piers under bridges/spires/stilts!)
      let prevColWasGlass: boolean = false;
      for (let ci = 0; ci < sp.cols.length; ci++) {
        const colX = sp.cols[ci];
        const isLeftOuter = ci === 0;
        const isRightOuter = ci === sp.cols.length - 1;
        const isAdjacentToStreetFront = ci === sp.cols.length - 2;
        let mat: BlockMaterial;
        let style: BlockStyle | undefined;
        let w: number;

        if (sp.openAir) {
          // Sturdy load-bearing architectural stilts underneath floating canopies!
          mat = theme.outerWallMat;
          style = theme.outerWallStyle;
          w = 24;
        } else if (isRightOuter) {
          const allowGlass: boolean = !tier.solidSupportRequired && !prevColWasGlass;
          const useGlass: boolean =
            allowGlass &&
            (tier.tierIdx >= 2 ? rng() < 0.6 : rng() < 0.48);
          mat = useGlass ? 'glass' : theme.outerWallMat;
          style = useGlass ? activeGlassStyle : theme.outerWallStyle;
          w = useGlass ? 20 : 26;
        } else if (isLeftOuter) {
          mat = theme.outerWallMat;
          style = theme.outerWallStyle;
          w = tier.tierIdx <= 1 ? 28 : 24;
        } else {
          const roll = rng();
          if (
            !tier.solidSupportRequired &&
            !prevColWasGlass &&
            !isAdjacentToStreetFront &&
            tier.tierIdx >= 1 &&
            tier.tierIdx <= storyCount - 2 &&
            roll < 0.18
          ) {
            mat = 'glass';
            style = activeGlassStyle;
            w = 20;
          } else if (roll < 0.64) {
            mat = theme.outerWallMat;
            style = theme.outerWallStyle;
            w = tier.tierIdx === 0 ? 28 : 24;
          } else {
            mat = theme.innerWallMat;
            style = theme.innerWallStyle;
            w = 22;
          }
        }
        prevColWasGlass = mat === 'glass';

        // Promote a Story-1 central support pier on steel themes to genuine conductive steel
        const isSteelCorePier =
          isSteelTheme &&
          tier.tierIdx === 0 &&
          !sp.openAir &&
          !isRightOuter &&
          mat !== 'glass' &&
          ((sp.cols.length >= 3 && ci === Math.floor(sp.cols.length / 2)) ||
            (sp.cols.length === 2 && ci === 0));
        if (isSteelCorePier) {
          mat = 'steel';
          if (theme.id === 'industrial') style = 'steel';
        }

        blocks.push({
          x: colX,
          y: wallCy,
          w,
          h: tier.wallH,
          material: mat,
          style,
        });

        if (!sp.openAir && ci < sp.cols.length - 1) {
          const nextX = sp.cols[ci + 1];
          const bayW = nextX - colX;
          const bayCx = Math.round((colX + nextX) * 0.5);
          const hasFloorUnderBay =
            tier.tierIdx === 0 ||
            tiers[tier.tierIdx - 1].slabLefts.some((s) => bayCx >= s.left + 26 && bayCx <= s.right - 26);
          if (bayW >= 82 && hasFloorUnderBay) {
            const hasOverheadSlab = tier.slabLefts.some(
              (s) => bayCx - 22 >= s.left && bayCx + 22 <= s.right
            );
            allBays.push({
              tierIdx: tier.tierIdx,
              cx: bayCx,
              floorY: tier.floorY,
              ceilBottomY: tier.floorY - tier.wallH,
              hasOverheadSlab,
              width: bayW,
              isStreetFront: isRightmostSpan && ci === sp.cols.length - 2,
            });
          }
        }
      }
    }

    // Horizontal ceiling / floor slabs
    for (let si = 0; si < tier.slabLefts.length; si++) {
      const slab = tier.slabLefts[si];
      const useAwning =
        !isTopTier &&
        tier.tierIdx === 0 &&
        (theme.id === 'villa' || theme.id === 'mediterranean') &&
        si === tier.slabLefts.length - 1;
      const useSteelTransferGirder = !isTopTier && tier.tierIdx === 0 && isSteelTheme && !useAwning;

      blocks.push({
        x: slab.cx,
        y: slabCy,
        w: slab.w,
        h: tier.slabH,
        material: isTopTier || useAwning ? 'roof' : useSteelTransferGirder ? 'steel' : theme.floorMat,
        style: isTopTier
          ? theme.roofStyle
          : useAwning
            ? 'awning'
            : useSteelTransferGirder && theme.id === 'industrial'
              ? 'steel'
              : theme.floorStyle,
      });
    }

    // Mid-tier architectural facade ornaments (support-gated to this tier's ceiling slab!)
    {
      const tierBays = allBays.filter((b) => b.tierIdx === tier.tierIdx && b.width >= 114);
      if (tier.tierIdx === 0 && tierBays.length > 0) {
        // Grand entrance arch portico on the widest ground-floor bay
        const entryBay = tierBays.reduce((best, b) => (b.width > best.width ? b : best), tierBays[0]);
        ornaments.push({
          kind: 'arch_portico',
          x: entryBay.cx,
          y: tier.floorY,
          supportX: entryBay.cx,
          supportY: slabCy,
          supportHalfW: 54,
          supportHalfH: 14,
          width: Math.min(184, Math.round(entryBay.width + 14)),
          height: Math.min(96, tier.wallH),
          accent: activeAccent,
          secondaryAccent: activeSecondaryAccent,
        });
      }
      if (
        tier.tierIdx >= 1 &&
        tier.tierIdx <= Math.min(4, storyCount - 1) &&
        tierBays.length > 0 &&
        (theme.id === 'cathedral' ||
          theme.id === 'beaux_arts' ||
          theme.id === 'bastion' ||
          theme.id === 'wizard' ||
          theme.id === 'crystal_palace' ||
          theme.id === 'haunted')
      ) {
        // Monumental stained-glass rose window medallion centered in a grand upper bay
        const roseBay = tierBays[Math.floor(tierBays.length / 2)];
        const roseR = Math.min(34, Math.max(20, Math.floor(Math.min(roseBay.width, tier.wallH) * 0.34)));
        ornaments.push({
          kind: 'rose_window',
          x: roseBay.cx,
          y: Math.round(tier.floorY - tier.wallH * 0.52),
          supportX: roseBay.cx,
          supportY: slabCy,
          supportHalfW: 48,
          supportHalfH: 14,
          radius: roseR,
          accent: activeAccent,
          secondaryAccent: activeSecondaryAccent,
        });
      }
      if (
        (tier.tierIdx === 1 || tier.tierIdx === 2) &&
        tier.slabLefts.length > 0 &&
        (theme.id === 'temple' ||
          theme.id === 'circus' ||
          theme.id === 'gingerbread' ||
          theme.id === 'timber' ||
          theme.id === 'kawaii_pastel' ||
          theme.id === 'mushroom' ||
          theme.id === 'bamboo_tiki')
      ) {
        const gSlab = tier.slabLefts[Math.floor(tier.slabLefts.length / 2)];
        if (gSlab.w >= 180) {
          ornaments.push({
            kind: 'lantern_garland',
            x: gSlab.cx,
            y: tier.floorY - tier.wallH,
            supportX: gSlab.cx,
            supportY: slabCy,
            supportHalfW: Math.round(gSlab.w * 0.32),
            supportHalfH: 14,
            width: Math.min(270, Math.round(gSlab.w * 0.72)),
            accent: activeAccent,
            secondaryAccent: activeSecondaryAccent,
          });
        }
      }
    }

    // Architectural details, secondary roofs, boulders & props on open exposed terrace intervals!
    if (!isTopTier) {
      const nextTier = tiers[tier.tierIdx + 1];
      for (const slab of tier.slabLefts) {
        const freeIntervals = computeOpenTerraceIntervals(slab, nextTier.spans);
        for (const seg of freeIntervals) {
          const segW = seg.right - seg.left;
          const ledgeCx = Math.round((seg.left + seg.right) * 0.5);

          // If a whole secondary turret/wing/cottage ends on this tier (e.g. three_cottage_village cottages,
          // cathedral side chapels, or uneven_twin_spires turret!), crown it with a matching architectural roof!
          const isWholeUncappedWing = segW >= slab.w - 36 && segW >= 120;
          if (isWholeUncappedWing) {
            if (
              theme.roofCrown === 'gable' ||
              theme.roofCrown === 'chimney_gable' ||
              theme.roofCrown === 'windmill_gable'
            ) {
              ornaments.push({
                kind: 'gable_roof',
                x: slab.cx,
                y: tier.ceilY,
                supportX: slab.cx,
                supportY: slabCy,
                supportHalfW: Math.round(slab.w * 0.35),
                supportHalfH: 8,
                width: Math.round(slab.w * 0.94),
                height: Math.min(86, Math.round(slab.w * 0.36)),
                accent: activeAccent,
                secondaryAccent: activeSecondaryAccent,
              });
              continue;
            } else if (theme.roofCrown === 'wizard_cone') {
              ornaments.push({
                kind: 'wizard_cone',
                x: slab.cx,
                y: tier.ceilY,
                supportX: slab.cx,
                supportY: slabCy,
                supportHalfW: Math.round(slab.w * 0.35),
                supportHalfH: 8,
                width: Math.round(slab.w * 0.92),
                height: Math.min(118, Math.max(76, Math.round(slab.w * 0.56))),
                accent: activeAccent,
                secondaryAccent: activeSecondaryAccent,
              });
              continue;
            } else if (theme.roofCrown === 'circus_top') {
              ornaments.push({
                kind: 'circus_top',
                x: slab.cx,
                y: tier.ceilY,
                supportX: slab.cx,
                supportY: slabCy,
                supportHalfW: Math.round(slab.w * 0.35),
                supportHalfH: 8,
                width: Math.round(slab.w * 0.96),
                height: Math.min(88, Math.max(60, Math.round(slab.w * 0.38))),
                accent: activeAccent,
                secondaryAccent: activeSecondaryAccent,
              });
              continue;
            } else if (theme.roofCrown === 'onion_dome') {
              ornaments.push({
                kind: 'onion_dome',
                x: slab.cx,
                y: tier.ceilY,
                supportX: slab.cx,
                supportY: slabCy,
                supportHalfW: Math.round(slab.w * 0.35),
                supportHalfH: 8,
                width: Math.round(slab.w * 0.88),
                height: Math.min(96, Math.max(66, Math.round(slab.w * 0.48))),
                accent: activeAccent,
                secondaryAccent: activeSecondaryAccent,
              });
              continue;
            } else if (theme.roofCrown === 'neon_beacon') {
              ornaments.push({
                kind: 'neon_beacon',
                x: slab.cx,
                y: tier.ceilY,
                supportX: slab.cx,
                supportY: slabCy,
                supportHalfW: Math.round(slab.w * 0.35),
                supportHalfH: 8,
                width: Math.round(slab.w * 0.84),
                accent: activeAccent,
                secondaryAccent: activeSecondaryAccent,
              });
              continue;
            } else if (theme.roofCrown === 'giant_clock') {
              ornaments.push({
                kind: 'gable_roof',
                x: slab.cx,
                y: tier.ceilY,
                supportX: slab.cx,
                supportY: slabCy,
                supportHalfW: Math.round(slab.w * 0.35),
                supportHalfH: 8,
                width: Math.round(slab.w * 0.94),
                height: Math.min(76, Math.round(slab.w * 0.34)),
                accent: activeAccent,
                secondaryAccent: activeSecondaryAccent,
              });
              continue;
            } else if (theme.roofCrown === 'pyramid_cap') {
              ornaments.push({
                kind: 'pyramid_cap',
                x: slab.cx,
                y: tier.ceilY,
                supportX: slab.cx,
                supportY: slabCy,
                supportHalfW: Math.round(slab.w * 0.35),
                supportHalfH: 8,
                width: Math.round(slab.w * 0.94),
                height: Math.min(86, Math.max(54, Math.round(slab.w * 0.4))),
                accent: activeAccent,
                secondaryAccent: activeSecondaryAccent,
              });
              continue;
            } else if (theme.roofCrown === 'haunted_belfry') {
              ornaments.push({
                kind: 'haunted_belfry',
                x: slab.cx,
                y: tier.ceilY,
                supportX: slab.cx,
                supportY: slabCy,
                supportHalfW: Math.round(slab.w * 0.35),
                supportHalfH: 8,
                width: Math.round(slab.w * 0.92),
                height: Math.min(104, Math.max(70, Math.round(slab.w * 0.5))),
                accent: activeAccent,
                secondaryAccent: activeSecondaryAccent,
              });
              continue;
            } else if (theme.roofCrown === 'tiki_thatch') {
              ornaments.push({
                kind: 'tiki_thatch',
                x: slab.cx,
                y: tier.ceilY,
                supportX: slab.cx,
                supportY: slabCy,
                supportHalfW: Math.round(slab.w * 0.35),
                supportHalfH: 8,
                width: Math.round(slab.w * 1.04),
                height: Math.min(82, Math.max(54, Math.round(slab.w * 0.38))),
                accent: activeAccent,
                secondaryAccent: activeSecondaryAccent,
              });
              continue;
            } else if (theme.roofCrown === 'ice_crown') {
              ornaments.push({
                kind: 'ice_crown',
                x: slab.cx,
                y: tier.ceilY,
                supportX: slab.cx,
                supportY: slabCy,
                supportHalfW: Math.round(slab.w * 0.35),
                supportHalfH: 8,
                width: Math.round(slab.w * 0.9),
                height: Math.min(92, Math.max(60, Math.round(slab.w * 0.44))),
                accent: activeAccent,
                secondaryAccent: activeSecondaryAccent,
              });
              continue;
            } else if (theme.roofCrown === 'pinwheel_roof') {
              ornaments.push({
                kind: 'pinwheel_roof',
                x: slab.cx,
                y: tier.ceilY,
                supportX: slab.cx,
                supportY: slabCy,
                supportHalfW: Math.round(slab.w * 0.35),
                supportHalfH: 8,
                width: Math.round(slab.w * 0.92),
                height: Math.min(72, Math.max(48, Math.round(slab.w * 0.34))),
                radius: Math.min(44, Math.max(28, Math.round(slab.w * 0.18))),
                accent: activeAccent,
                secondaryAccent: activeSecondaryAccent,
              });
              continue;
            } else if (theme.roofCrown === 'bell_belfry') {
              ornaments.push({
                kind: 'bell_belfry',
                x: slab.cx,
                y: tier.ceilY,
                supportX: slab.cx,
                supportY: slabCy,
                supportHalfW: Math.round(slab.w * 0.35),
                supportHalfH: 8,
                width: Math.min(156, Math.round(slab.w * 0.8)),
                height: Math.min(112, Math.max(76, Math.round(slab.w * 0.48))),
                accent: activeAccent,
                secondaryAccent: activeSecondaryAccent,
              });
              continue;
            } else if (theme.roofCrown === 'mansard_dormer') {
              ornaments.push({
                kind: 'mansard_dormer',
                x: slab.cx,
                y: tier.ceilY,
                supportX: slab.cx,
                supportY: slabCy,
                supportHalfW: Math.round(slab.w * 0.35),
                supportHalfH: 8,
                width: Math.round(slab.w * 0.96),
                height: Math.min(86, Math.max(58, Math.round(slab.w * 0.34))),
                accent: activeAccent,
                secondaryAccent: activeSecondaryAccent,
              });
              continue;
            }
          }

          // Decorative architectural setback accents (strictly non-colliding, support-gated!)
          if (!isWholeUncappedWing && segW >= 70) {
            if (
              theme.id === 'cathedral' ||
              theme.id === 'bastion' ||
              theme.id === 'wizard' ||
              theme.id === 'haunted'
            ) {
              ornaments.push({
                kind: 'flying_buttress',
                x: ledgeCx,
                y: tier.ceilY,
                supportX: ledgeCx,
                supportY: slabCy,
                supportHalfW: 34,
                supportHalfH: 10,
                width: Math.min(82, Math.round(segW - 8)),
                height: Math.min(104, nextTier.wallH),
                accent: activeAccent,
                secondaryAccent: activeSecondaryAccent,
              });
            } else if (
              theme.id === 'art_deco_empire' ||
              theme.id === 'skytech' ||
              theme.id === 'cyber_neon' ||
              theme.id === 'industrial' ||
              theme.id === 'lego_mech'
            ) {
              ornaments.push({
                kind: 'deco_fin',
                x: ledgeCx,
                y: tier.ceilY,
                supportX: ledgeCx,
                supportY: slabCy,
                supportHalfW: 30,
                supportHalfH: 10,
                width: Math.min(46, Math.round(segW * 0.5)),
                height: 68,
                accent: activeAccent,
                secondaryAccent: activeSecondaryAccent,
              });
            } else if (
              theme.id === 'beaux_arts' ||
              theme.id === 'villa' ||
              theme.id === 'mediterranean' ||
              theme.id === 'tudor' ||
              theme.id === 'clocktower' ||
              theme.id === 'chalet' ||
              theme.id === 'crystal_palace' ||
              theme.id === 'adobe'
            ) {
              ornaments.push({
                kind: 'balcony_railing',
                x: ledgeCx,
                y: tier.ceilY,
                supportX: ledgeCx,
                supportY: slabCy,
                supportHalfW: 34,
                supportHalfH: 10,
                width: Math.min(138, Math.round(segW - 10)),
                height: 24,
                accent: activeAccent,
                secondaryAccent: activeSecondaryAccent,
              });
            }
          }

          if (
            bouldersPlaced < maxBoulders &&
            tier.tierIdx >= 1 &&
            tier.tierIdx <= storyCount - 2 &&
            segW >= 78 &&
            ledgeCx >= slab.left + 38 &&
            ledgeCx <= slab.right - 38
          ) {
            blocks.push({
              x: ledgeCx,
              y: tier.ceilY - 30,
              w: 60,
              h: 60,
              material: 'prop',
              propKind: 'rolling_boulder',
            });
            bouldersPlaced += 1;
          } else if (theme.id === 'industrial' && segW >= 90 && tier.tierIdx >= 2) {
            ornaments.push({
              kind: 'water_tower',
              x: ledgeCx,
              y: tier.ceilY,
              supportX: ledgeCx,
              supportY: slabCy,
              supportHalfW: 34,
              supportHalfH: 8,
            });
          } else if (
            (theme.id === 'bastion' || theme.id === 'dreadnought' || theme.id === 'adobe') &&
            segW >= 68
          ) {
            blocks.push({
              x: ledgeCx,
              y: tier.ceilY - 26,
              w: 44,
              h: 52,
              material: 'brick',
              style: theme.outerWallStyle,
            });
            if (tier.tierIdx >= 2) {
              ornaments.push({
                kind: 'pennant',
                x: ledgeCx,
                y: tier.ceilY - 52,
                supportX: ledgeCx,
                supportY: tier.ceilY - 26,
                supportHalfW: 26,
                supportHalfH: 24,
              });
            }
          } else if (theme.id === 'timber' && segW >= 76) {
            blocks.push({
              x: ledgeCx,
              y: tier.ceilY - 14,
              w: Math.min(96, Math.round(segW - 14)),
              h: 28,
              material: 'roof',
              style: 'canopy',
            });
          } else if (theme.id === 'skytech' && tier.tierIdx >= 2 && segW >= 72) {
            ornaments.push({
              kind: 'radar',
              x: ledgeCx,
              y: tier.ceilY,
              supportX: ledgeCx,
              supportY: slabCy,
              supportHalfW: 34,
              supportHalfH: 8,
            });
          } else if (segW >= 68 && rng() < 0.68) {
            const pKind: PropKind =
              theme.id === 'temple' || theme.id === 'lighthouse'
                ? 'lantern'
                : theme.id === 'mediterranean' || theme.id === 'adobe'
                  ? 'plant'
                  : 'lamp';
            const dims = PROP_DIMS[pKind];
            blocks.push({
              x: ledgeCx,
              y: tier.ceilY - dims.h * 0.5,
              w: dims.w,
              h: dims.h,
              material: 'prop',
              propKind: pKind,
            });
          }
        }
      }
    }
  }

  // Distinctive Roof Silhouette Crowns atop EVERY top-tier slab (supports twin-wing roofs cleanly!)
  const topTier = tiers[storyCount - 1];
  const topSlabCy = topTier.floorY - topTier.wallH - topTier.slabH * 0.5;
  let highestTopY = topTier.ceilY;

  for (let tsi = 0; tsi < topTier.slabLefts.length; tsi++) {
    const topSlab = topTier.slabLefts[tsi];
    let topY = topTier.ceilY;
    const crownW1 = Math.max(108, Math.round(topSlab.w * 0.68));
    const crownW2 = Math.max(60, Math.round(topSlab.w * 0.38));

    // Skyscrapers on generic battlement/dome themes can upgrade to a tall blinking radio broadcast mast!
    const effectiveCrown: RoofCrownStyle =
      (archetype === 'needle_skyscraper' ||
        archetype === 'nine_story_megaspire' ||
        archetype === 'ten_story_babel_tower' ||
        archetype === 'eleven_story_cloud_spire' ||
        archetype === 'twelve_story_megalith' ||
        archetype === 'fourteen_story_titan' ||
        archetype === 'fifteen_story_citadel_spire') &&
      (theme.roofCrown === 'battlement' || theme.roofCrown === 'water_tower' || theme.roofCrown === 'dome')
        ? 'radio_spire'
        : theme.roofCrown;

    if (effectiveCrown === 'gable') {
      // Crisp Mediterranean pitched clay gable roof!
      const gh = Math.min(96, Math.max(64, Math.round(topSlab.w * 0.32)));
      ornaments.push({
        kind: 'gable_roof',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.round(topSlab.w * 0.96),
        height: gh,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= gh;
    } else if (effectiveCrown === 'chimney_gable') {
      // Storybook Tudor / Suburban pitched gable roof + cozy smoking brick chimney!
      const gh = Math.min(104, Math.max(68, Math.round(topSlab.w * 0.36)));
      ornaments.push({
        kind: 'gable_roof',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.round(topSlab.w * 0.96),
        height: gh,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      const chOffset = Math.min(54, Math.round(topSlab.w * 0.24));
      blocks.push({
        x: topSlab.cx - chOffset,
        y: topY - 28,
        w: 30,
        h: 56,
        material: 'brick',
        propKind: 'chimney',
      });
      ornaments.push({
        kind: 'chimney_smoke',
        x: topSlab.cx - chOffset,
        y: topY - 56,
        supportX: topSlab.cx - chOffset,
        supportY: topY - 28,
        supportHalfW: 24,
        supportHalfH: 30,
      });
      topY -= Math.max(gh, 68);
    } else if (effectiveCrown === 'windmill_gable') {
      // Snow-draped Alpine chalet / Gingerbread frosted gable + rotating windmill sails!
      const gh = Math.min(106, Math.max(70, Math.round(topSlab.w * 0.38)));
      ornaments.push({
        kind: 'gable_roof',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.round(topSlab.w * 0.96),
        height: gh,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent ?? '#f8fafc',
      });
      if (tsi === 0) {
        ornaments.push({
          kind: 'windmill_blades',
          x: topSlab.cx,
          y: topY - Math.round(gh * 0.44),
          supportX: topSlab.cx,
          supportY: topSlabCy,
          supportHalfW: Math.round(topSlab.w * 0.35),
          supportHalfH: 8,
          radius: Math.min(92, Math.max(66, Math.round(topSlab.w * 0.34))),
        });
      }
      topY -= gh;
    } else if (effectiveCrown === 'wizard_cone') {
      // Tall pointed star-studded wizard turret spire!
      const ch = Math.min(148, Math.max(96, Math.round(topSlab.w * 0.62)));
      ornaments.push({
        kind: 'wizard_cone',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.round(topSlab.w * 0.96),
        height: ch,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= ch + 14;
    } else if (effectiveCrown === 'giant_clock') {
      // Ornate Victorian brass clocktower face with animated ticking hands!
      const clockR = Math.min(52, Math.max(36, Math.round(topSlab.w * 0.22)));
      ornaments.push({
        kind: 'giant_clock',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        radius: clockR,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= clockR * 2 + 52;
    } else if (effectiveCrown === 'circus_top') {
      // Sweeping striped carnival big-top marquee roof with scalloped valance & pennant!
      const th = Math.min(112, Math.max(76, Math.round(topSlab.w * 0.42)));
      ornaments.push({
        kind: 'circus_top',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.round(topSlab.w * 0.98),
        height: th,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= th + 36;
    } else if (effectiveCrown === 'onion_dome') {
      // Fairytale ribbed palace onion dome with golden spire finial!
      const dh = Math.min(122, Math.max(84, Math.round(topSlab.w * 0.5)));
      ornaments.push({
        kind: 'onion_dome',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.round(topSlab.w * 0.92),
        height: dh,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= dh + 28;
    } else if (effectiveCrown === 'neon_beacon') {
      // Retro-future glowing neon arch & pulsing twin synthwave antennae!
      ornaments.push({
        kind: 'neon_beacon',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.round(topSlab.w * 0.88),
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= 80;
    } else if (effectiveCrown === 'radio_spire') {
      // Skyscraper lattice broadcast antenna mast with blinking red aviation strobe!
      blocks.push({ x: topSlab.cx, y: topY - 12, w: crownW1, h: 24, material: 'roof', style: theme.roofStyle });
      topY -= 24;
      ornaments.push({
        kind: 'radio_spire',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topY + 12,
        supportHalfW: Math.round(crownW1 * 0.4),
        supportHalfH: 14,
        height: 112,
      });
      topY -= 136;
    } else if (effectiveCrown === 'pyramid_cap') {
      // Gleaming golden Pharaoh capstone pyramid with sunlit sandstone ribs!
      const ph = Math.min(116, Math.max(74, Math.round(topSlab.w * 0.44)));
      ornaments.push({
        kind: 'pyramid_cap',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.round(topSlab.w * 0.96),
        height: ph,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= ph + 16;
    } else if (effectiveCrown === 'rocket_nose') {
      // Sleek orbital spacecraft nosecone with launch fins, porthole & pulsing thruster glow!
      const rh = Math.min(148, Math.max(96, Math.round(topSlab.w * 0.62)));
      ornaments.push({
        kind: 'rocket_nose',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.min(142, Math.max(82, Math.round(topSlab.w * 0.68))),
        height: rh,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= rh + 24;
    } else if (effectiveCrown === 'haunted_belfry') {
      // Crooked gothic haunted mansard belfry with eerie glow & orbiting fluttering bats!
      const hh = Math.min(132, Math.max(86, Math.round(topSlab.w * 0.52)));
      ornaments.push({
        kind: 'haunted_belfry',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.round(topSlab.w * 0.94),
        height: hh,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= hh + 24;
    } else if (effectiveCrown === 'tiki_thatch') {
      // Sweeping shaggy island palm-thatch roof with carved wooden totem crest!
      const th = Math.min(104, Math.max(66, Math.round(topSlab.w * 0.4)));
      ornaments.push({
        kind: 'tiki_thatch',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.round(topSlab.w * 1.04),
        height: th,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= th + 18;
    } else if (effectiveCrown === 'ice_crown') {
      // Jagged crystalline glacier ice spires gleaming with shimmering frost facets!
      const ih = Math.min(126, Math.max(80, Math.round(topSlab.w * 0.48)));
      ornaments.push({
        kind: 'ice_crown',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.round(topSlab.w * 0.94),
        height: ih,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= ih + 16;
    } else if (effectiveCrown === 'lava_vent') {
      // Volcanic obsidian caldera chimney glowing with rising animated magma embers!
      const lh = Math.min(92, Math.max(64, Math.round(topSlab.w * 0.38)));
      ornaments.push({
        kind: 'lava_vent',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.min(180, Math.max(96, Math.round(topSlab.w * 0.78))),
        height: lh,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= lh + 32;
    } else if (effectiveCrown === 'periscope_tower') {
      // Riveted submarine conning tower with scanning animated brass periscope!
      const ph = Math.min(98, Math.max(68, Math.round(topSlab.w * 0.42)));
      ornaments.push({
        kind: 'periscope_tower',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.min(168, Math.max(92, Math.round(topSlab.w * 0.72))),
        height: ph,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= ph + 44;
    } else if (effectiveCrown === 'pinwheel_roof') {
      // Pastel playhouse roof topped with a cheerful spinning 4-color giant pinwheel!
      const gh = Math.min(86, Math.max(58, Math.round(topSlab.w * 0.34)));
      const pr = Math.min(54, Math.max(36, Math.round(topSlab.w * 0.2)));
      ornaments.push({
        kind: 'pinwheel_roof',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.round(topSlab.w * 0.94),
        height: gh,
        radius: pr,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= gh + pr + 22;
    } else if (effectiveCrown === 'mushroom_cap') {
      // Giant spotted fairy toadstool dome overhanging the upper roof!
      const mh = Math.min(118, Math.max(78, Math.round(topSlab.w * 0.48)));
      ornaments.push({
        kind: 'mushroom_cap',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.round(topSlab.w * 1.12),
        height: mh,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= mh + 14;
    } else if (effectiveCrown === 'pirate_mast') {
      // Towering wooden pirate ship mast with billowing skull-flag & crow's nest!
      const ph = Math.min(138, Math.max(96, Math.round(topSlab.w * 0.56)));
      ornaments.push({
        kind: 'pirate_mast',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.round(topSlab.w * 0.78),
        height: ph,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= ph + 16;
    } else if (effectiveCrown === 'mech_crest') {
      // Giant armored mecha-hangar V-fin crest with glowing visor scanner!
      const mh = Math.min(104, Math.max(72, Math.round(topSlab.w * 0.44)));
      ornaments.push({
        kind: 'mech_crest',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.min(176, Math.max(96, Math.round(topSlab.w * 0.8))),
        height: mh,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= mh + 18;
    } else if (effectiveCrown === 'sun_altar') {
      // Carved golden Mayan sun-disc temple altar glowing above the summit!
      const sh = Math.min(104, Math.max(70, Math.round(topSlab.w * 0.44)));
      ornaments.push({
        kind: 'sun_altar',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.round(topSlab.w * 0.9),
        height: sh,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= sh + 18;
    } else if (effectiveCrown === 'bell_belfry') {
      // Soaring Gothic cathedral stone belfry arch with hanging bronze bell & rose finial!
      const bh = Math.min(144, Math.max(96, Math.round(topSlab.w * 0.56)));
      ornaments.push({
        kind: 'bell_belfry',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.min(184, Math.round(topSlab.w * 0.86)),
        height: bh,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= bh + 24;
    } else if (effectiveCrown === 'mansard_dormer') {
      // Grand Parisian oxidized copper mansard dome roof with gilded bullseye dormers & cresting!
      const mh = Math.min(112, Math.max(74, Math.round(topSlab.w * 0.38)));
      ornaments.push({
        kind: 'mansard_dormer',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topSlabCy,
        supportHalfW: Math.round(topSlab.w * 0.35),
        supportHalfH: 8,
        width: Math.round(topSlab.w * 0.98),
        height: mh,
        accent: activeAccent,
        secondaryAccent: activeSecondaryAccent,
      });
      topY -= mh + 20;
    } else if (effectiveCrown === 'water_tower') {
      // Industrial loft rooftop: iconic wooden water tower + brick smokestack!
      const wtX = topSlab.w >= 260 ? topSlab.cx - Math.round(topSlab.w * 0.22) : topSlab.cx;
      ornaments.push({
        kind: 'water_tower',
        x: wtX,
        y: topY,
        supportX: wtX,
        supportY: topSlabCy,
        supportHalfW: 36,
        supportHalfH: 8,
      });
      if (topSlab.w >= 220) {
        const chX = topSlab.cx + Math.round(topSlab.w * 0.24);
        blocks.push({
          x: chX,
          y: topY - 28,
          w: 30,
          h: 56,
          material: 'brick',
          propKind: 'chimney',
        });
        ornaments.push({
          kind: 'chimney_smoke',
          x: chX,
          y: topY - 56,
          supportX: chX,
          supportY: topY - 28,
          supportHalfW: 24,
          supportHalfH: 30,
        });
      }
      topY -= 114;
    } else if (effectiveCrown === 'lighthouse') {
      // Coastal lighthouse glowing glass lantern gallery & sweeping beacon beam!
      blocks.push({ x: topSlab.cx, y: topY - 12, w: crownW1, h: 24, material: 'roof', style: 'steel' });
      topY -= 24;
      ornaments.push({
        kind: 'lighthouse_lantern',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topY + 12,
        supportHalfW: Math.round(crownW1 * 0.4),
        supportHalfH: 14,
      });
      topY -= 86;
    } else if (effectiveCrown === 'foliage') {
      blocks.push({ x: topSlab.cx, y: topY - 14, w: crownW1, h: 28, material: 'roof', style: 'canopy' });
      topY -= 28;
      blocks.push({ x: topSlab.cx, y: topY - 14, w: crownW2, h: 28, material: 'roof', style: 'canopy' });
      ornaments.push({
        kind: 'foliage',
        x: topSlab.cx,
        y: topY,
        supportX: topSlab.cx,
        supportY: topY - 14,
        supportHalfW: Math.round(crownW2 * 0.45),
        supportHalfH: 18,
        radius: Math.round(crownW1 * 0.72),
      });
      topY -= 28;
    } else if (effectiveCrown === 'spire') {
      blocks.push({ x: topSlab.cx, y: topY - 13, w: crownW1, h: 26, material: 'roof', style: 'pagoda_eave' });
      topY -= 26;
      blocks.push({ x: topSlab.cx, y: topY - 22, w: 42, h: 44, material: 'roof', style: 'pagoda_eave' });
      ornaments.push({
        kind: 'spire',
        x: topSlab.cx,
        y: topY - 44,
        supportX: topSlab.cx,
        supportY: topY - 22,
        supportHalfW: 28,
        supportHalfH: 22,
      });
      topY -= 44;
    } else if (effectiveCrown === 'dome') {
      blocks.push({ x: topSlab.cx, y: topY - 12, w: crownW1, h: 24, material: 'roof', style: 'steel' });
      topY -= 24;
      blocks.push({ x: topSlab.cx, y: topY - 14, w: crownW2, h: 28, material: 'roof', style: 'steel' });
      ornaments.push({
        kind: 'dome_glass',
        x: topSlab.cx,
        y: topTier.floorY,
        supportX: topSlab.cx,
        supportY: topY - 14,
        supportHalfW: Math.round(crownW2 * 0.45),
        supportHalfH: 18,
        radius: Math.round(topSlab.w * 0.46),
      });
      topY -= 28;
    } else {
      // Gothic / Adobe / Dreadnought stepped roof + central spire & fluttering team pennant!
      blocks.push({ x: topSlab.cx, y: topY - 12, w: crownW1, h: 24, material: 'roof', style: theme.roofStyle });
      topY -= 24;
      blocks.push({ x: topSlab.cx, y: topY - 28, w: 44, h: 56, material: 'roof', style: theme.roofStyle });
      ornaments.push({
        kind: 'pennant',
        x: topSlab.cx,
        y: topY - 56,
        supportX: topSlab.cx,
        supportY: topY - 28,
        supportHalfW: 28,
        supportHalfH: 28,
      });
      topY -= 56;
    }

    if (topY < highestTopY) highestTopY = topY;
  }

  // Pick 6 well-spaced, unobstructed Neighbor Spots across the variable 4..7 stories!
  // Neighbor 0 (Catacow) ALWAYS starts on Ground Floor street-front bay so ground shots exit cleanly!
  const usedBayKeys = new Set<string>();
  const bayKey = (b: BaySlot) => `${b.tierIdx}:${b.cx}`;
  const chosenBays: BaySlot[] = [];

  const pickBay = (predicate: (b: BaySlot) => boolean, preferRightmost = true): BaySlot | null => {
    const candidates = allBays.filter((b) => !usedBayKeys.has(bayKey(b)) && predicate(b));
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => (preferRightmost ? b.cx - a.cx : a.cx - b.cx));
    const chosen = candidates[0];
    usedBayKeys.add(bayKey(chosen));
    return chosen;
  };

  const midTier = Math.min(2, storyCount - 2);
  const highTier = Math.max(midTier, storyCount - 2);
  const summitTier = storyCount - 1;

  // Spot 0: Tier 0 street-front (Granny Hazel / Chef Bruno) — falls back cleanly to Tier 1 street-front on stilt houses!
  const s0 =
    pickBay((b) => b.tierIdx === 0 && b.isStreetFront, true) ??
    pickBay((b) => b.tierIdx === 0, true) ??
    pickBay((b) => b.tierIdx === 1 && b.isStreetFront, true);
  // Spot 1: Mid-tier street-side sniper perch (Baby Pip / Toddler Mimi)
  const s1 = pickBay((b) => b.tierIdx === midTier, true) ?? pickBay((b) => b.tierIdx === 1, true);
  // Spot 2: Tier 1 front/mid (Uncle Gus / Aunt Marge)
  const s2 = pickBay((b) => b.tierIdx === 1 && b.cx >= 0, true) ?? pickBay((b) => b.tierIdx === 1, true);
  // Spot 3: Tier 1 rear (Big Hank / Crusher Tiny)
  const s3 = pickBay((b) => b.tierIdx === 1 && b.cx < 0, false) ?? pickBay((b) => b.tierIdx === 0, false);
  // Spot 4: Upper elevated perch (Sgt. Roxie / Major Vance)
  const s4 = pickBay((b) => b.tierIdx === highTier, true) ?? pickBay((b) => b.tierIdx === highTier - 1, true);
  // Spot 5: Summit crow's nest (Kid Leo / Skater Zoe)
  const s5 = pickBay((b) => b.tierIdx === summitTier, true) ?? pickBay((b) => b.tierIdx === summitTier - 1, false);

  for (const cand of [s0, s1, s2, s3, s4, s5]) {
    const fallback = cand ?? pickBay(() => true, true) ?? allBays[0];
    chosenBays.push(fallback);
  }

  const neighborSpots = chosenBays.map((b) => ({ x: b.cx, y: b.floorY - 24 })) as [
    Vec2,
    Vec2,
    Vec2,
    Vec2,
    Vec2,
    Vec2,
  ];

  // Populate remaining unoccupied bays with 2-4 tactical TNT kegs + rich themed interior furniture props!
  const freeBays = allBays.filter((b) => !usedBayKeys.has(bayKey(b)));
  for (let i = freeBays.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = freeBays[i];
    freeBays[i] = freeBays[j];
    freeBays[j] = tmp;
  }

  const boulderBayKeys = new Set<string>();
  if (bouldersPlaced < maxBoulders) {
    const highFreeBays = freeBays
      .filter((b) => b.tierIdx >= 2 && b.width >= 104)
      .sort((a, b) => b.tierIdx - a.tierIdx);
    for (const bay of highFreeBays) {
      if (bouldersPlaced >= maxBoulders) break;
      blocks.push({
        x: bay.cx,
        y: bay.floorY - 30,
        w: 60,
        h: 60,
        material: 'prop',
        propKind: 'rolling_boulder',
      });
      boulderBayKeys.add(bayKey(bay));
      bouldersPlaced += 1;
    }
  }

  const remainingFreeBays = freeBays.filter((b) => !boulderBayKeys.has(bayKey(b)));
  const tntTarget = Math.min(4, Math.max(2, Math.floor(remainingFreeBays.length * 0.28)));
  let placedFirework = false;
  let placedBoiler = false;
  let placedChandelier = false;
  for (let i = 0; i < remainingFreeBays.length; i++) {
    const bay = remainingFreeBays[i];
    if (i < tntTarget) {
      blocks.push({
        x: bay.cx,
        y: bay.floorY - 24,
        w: 34,
        h: 48,
        material: 'prop',
        propKind: 'tnt',
      });
    } else if (!placedFirework && bay.width >= PROP_DIMS.firework_stash.w + 34) {
      const dims = PROP_DIMS.firework_stash;
      blocks.push({
        x: bay.cx,
        y: bay.floorY - dims.h * 0.5,
        w: dims.w,
        h: dims.h,
        material: 'prop',
        propKind: 'firework_stash',
      });
      placedFirework = true;
    } else if (!placedBoiler && bay.width >= PROP_DIMS.steam_boiler.w + 34) {
      const dims = PROP_DIMS.steam_boiler;
      blocks.push({
        x: bay.cx,
        y: bay.floorY - dims.h * 0.5,
        w: dims.w,
        h: dims.h,
        material: 'prop',
        propKind: 'steam_boiler',
      });
      placedBoiler = true;
    } else if (
      !placedChandelier &&
      bay.tierIdx >= 1 &&
      bay.hasOverheadSlab &&
      bay.width >= PROP_DIMS.chandelier.w + 34 &&
      (theme.id === 'cathedral' ||
        theme.id === 'beaux_arts' ||
        theme.id === 'art_deco_empire' ||
        theme.id === 'villa' ||
        theme.id === 'tudor' ||
        theme.id === 'crystal_palace')
    ) {
      const dims = PROP_DIMS.chandelier;
      blocks.push({
        x: bay.cx,
        y: bay.ceilBottomY + dims.h * 0.5,
        w: dims.w,
        h: dims.h,
        material: 'prop',
        propKind: 'chandelier',
      });
      placedChandelier = true;
    } else if (rng() < 0.78) {
      const rawKind = pick(theme.props);
      const pKind: PropKind = rawKind === 'chandelier' && !bay.hasOverheadSlab ? 'lantern' : rawKind;
      const dims = PROP_DIMS[pKind];
      if (bay.width >= dims.w + 34) {
        blocks.push({
          x: bay.cx,
          y: pKind === 'chandelier' ? bay.ceilBottomY + dims.h * 0.5 : bay.floorY - dims.h * 0.5,
          w: dims.w,
          h: dims.h,
          material: 'prop',
          propKind: pKind,
        });
      }
    }
  }

  const spec: HouseMapSpec = {
    id: 'procedural',
    name,
    tagline: `Seeded ${storyCount}-story ${theme.id} ${archetype.replace(/_/g, ' ')} (${cleanSeed})`,
    stories: `${storyCount} Stories`,
    foundationWidth: baseHalfW * 2 + 54,
    footprintWidth: baseHalfW * 2 + 76,
    footprintHeight: Math.round(-highestTopY + 24),
    wallpaperRects,
    blocks,
    neighborSpots,
    wallpaperTint: activeWallpaperTint,
    wallpaperPattern: activeWallpaperPattern,
    ornaments,
    proceduralSeed: cleanSeed,
  };

  if (PROCEDURAL_CACHE.size >= MAX_CACHE_SIZE) {
    const oldest = PROCEDURAL_CACHE.keys().next().value;
    if (oldest) PROCEDURAL_CACHE.delete(oldest);
  }
  PROCEDURAL_CACHE.set(cacheKey, spec);
  return spec;
}
