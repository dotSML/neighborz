import type {
  GauntletStageRecord,
  GauntletStageSpec,
  MatchStats,
  TeamId,
} from '../types.ts';

export const GAUNTLET_STORAGE_KEY = 'neighbourhood_gauntlet_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const GAUNTLET_STAGES: GauntletStageSpec[] = [
  {
    id: 'stage_1_cul_de_sac',
    stageNumber: 1,
    title: 'Cul-de-Sac Skirmish',
    subtitle: '3v3 backyard warm-up across sunny Maple & Oak porches.',
    badge: '3v3 · CASUAL',
    leftMapId: 'suburban_classic',
    rightMapId: 'suburban_classic',
    worldSeed: 'GAUNT-101',
    landscapeFeature: 'open_meadow',
    aiPersonality: 'sharpshooter',
    rules: {
      teamSizeLeft: 3,
      teamSizeRight: 3,
      turnTimeLimit: 28,
      windMode: 'gentle',
      turnOrder: 'pick',
      powerUpsMode: 'standard',
      suddenDeathTurn: 12,
      aiDifficulty: 'casual',
      bonusWeapons: false,
      magnetBombEnabled: false,
      squadPreset: 'classic_core',
      seriesBestOf: 1,
      mutators: [],
      aiPersonality: 'sharpshooter',
    },
  },
  {
    id: 'stage_2_gazebo_shootout',
    stageNumber: 2,
    title: 'Gazebo Shootout',
    subtitle: 'Fight over center crates against a crafty trickshot neighbor.',
    badge: '4v4 · TRICKSHOT',
    leftMapId: 'brownstone_towers',
    rightMapId: 'mansion_courtyard',
    worldSeed: 'GAUNT-202',
    landscapeFeature: 'open_meadow',
    aiPersonality: 'trickshot',
    rules: {
      teamSizeLeft: 4,
      teamSizeRight: 4,
      turnTimeLimit: 26,
      windMode: 'gentle',
      turnOrder: 'pick',
      powerUpsMode: 'standard',
      suddenDeathTurn: 12,
      aiDifficulty: 'normal',
      bonusWeapons: true,
      magnetBombEnabled: true,
      squadPreset: 'trickshot',
      seriesBestOf: 1,
      mutators: ['double_crates'],
      aiPersonality: 'trickshot',
    },
  },
  {
    id: 'stage_3_steel_bunker',
    stageNumber: 3,
    title: 'Steel Bunker Siege',
    subtitle: 'Crack reinforced steel girders with heavy armor-busters.',
    badge: '4v4 · ARMORED',
    leftMapId: 'brownstone_towers',
    rightMapId: 'bunker_attic',
    worldSeed: 'GAUNT-303',
    landscapeFeature: 'standing_stones',
    aiPersonality: 'demolitionist',
    rules: {
      teamSizeLeft: 4,
      teamSizeRight: 4,
      turnTimeLimit: 26,
      windMode: 'gentle',
      turnOrder: 'pick',
      powerUpsMode: 'standard',
      suddenDeathTurn: 12,
      aiDifficulty: 'normal',
      bonusWeapons: true,
      magnetBombEnabled: true,
      squadPreset: 'demolition',
      seriesBestOf: 1,
      mutators: [],
      aiPersonality: 'demolitionist',
    },
  },
  {
    id: 'stage_4_volcano_ridge',
    stageNumber: 4,
    title: 'Volcano Ridge',
    subtitle: 'Ignite magma vents & chain indoor fires across the ridge.',
    badge: '4v4 · PYRO',
    leftMapId: 'treehouse',
    rightMapId: 'pagoda',
    worldSeed: 'GAUNT-404',
    landscapeFeature: 'volcano_vent',
    aiPersonality: 'pyromaniac',
    rules: {
      teamSizeLeft: 4,
      teamSizeRight: 4,
      turnTimeLimit: 24,
      windMode: 'chaotic',
      turnOrder: 'pick',
      powerUpsMode: 'standard',
      suddenDeathTurn: 10,
      aiDifficulty: 'normal',
      bonusWeapons: true,
      magnetBombEnabled: true,
      squadPreset: 'balanced',
      seriesBestOf: 1,
      mutators: ['explosive_rooms'],
      aiPersonality: 'pyromaniac',
    },
  },
  {
    id: 'stage_5_sky_archipelago',
    stageNumber: 5,
    title: 'Sky Archipelago',
    subtitle: 'Moon-Gravity island artillery with sky-high bumper ricochets.',
    badge: '4v4 · MOON-G',
    leftMapId: 'sky_platforms',
    rightMapId: 'sky_tower',
    worldSeed: 'GAUNT-505',
    landscapeFeature: 'floating_isles',
    aiPersonality: 'trickshot',
    rules: {
      teamSizeLeft: 4,
      teamSizeRight: 4,
      turnTimeLimit: 24,
      windMode: 'gentle',
      turnOrder: 'pick',
      powerUpsMode: 'chaotic',
      suddenDeathTurn: 10,
      aiDifficulty: 'ruthless',
      bonusWeapons: true,
      magnetBombEnabled: true,
      squadPreset: 'trickshot',
      seriesBestOf: 1,
      mutators: ['moon_gravity', 'pinball_sky'],
      aiPersonality: 'trickshot',
    },
  },
  {
    id: 'stage_6_mega_estate_boss',
    stageNumber: 6,
    title: 'Mega-Estate Boss',
    subtitle: '4v5 final fortress siege against the Ruthless Demolitionist!',
    badge: '4v5 · FINAL BOSS',
    bossTag: 'BOSS FORTRESS',
    leftMapId: 'clockwork_opera',
    rightMapId: 'mega_skyscraper',
    worldSeed: 'GAUNT-606',
    landscapeFeature: 'canyon_bridge',
    aiPersonality: 'demolitionist',
    rules: {
      teamSizeLeft: 4,
      teamSizeRight: 5,
      turnTimeLimit: 26,
      windMode: 'chaotic',
      turnOrder: 'pick',
      powerUpsMode: 'chaotic',
      suddenDeathTurn: 12,
      aiDifficulty: 'ruthless',
      bonusWeapons: true,
      magnetBombEnabled: true,
      squadPreset: 'balanced',
      seriesBestOf: 1,
      mutators: ['gale_winds'],
      aiPersonality: 'demolitionist',
    },
  },
];

function getDefaultStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

/**
 * Evaluates 3-Star Gauntlet stage mastery:
 * - ★1: Win the stage
 * - ★2: Win in <= 10 turns
 * - ★3: Finish with >= 2 surviving neighbors
 */
export function computeGauntletStars(stats: MatchStats, playerTeam: TeamId = 'left'): number {
  if (stats.winner !== playerTeam) return 0;
  let stars = 1;
  if (stats.turnsPlayed <= 10) {
    stars += 1;
  }
  const survivors = playerTeam === 'left' ? stats.leftSurvivors : stats.rightSurvivors;
  if (survivors >= 2) {
    stars += 1;
  }
  return stars;
}

export function loadGauntletProgress(storage?: StorageLike): Record<string, GauntletStageRecord> {
  const store = getDefaultStorage(storage);
  if (!store) return {};
  try {
    const raw = store.getItem(GAUNTLET_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<GauntletStageRecord>>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, GauntletStageRecord> = {};
    for (const stage of GAUNTLET_STAGES) {
      const rec = parsed[stage.id];
      if (!rec || typeof rec !== 'object') continue;
      const stars =
        typeof rec.stars === 'number' && Number.isFinite(rec.stars)
          ? Math.max(0, Math.min(3, Math.round(rec.stars)))
          : 0;
      const bestTurns =
        typeof rec.bestTurns === 'number' && Number.isFinite(rec.bestTurns) && rec.bestTurns > 0
          ? Math.round(rec.bestTurns)
          : undefined;
      out[stage.id] = {
        completed: Boolean(rec.completed) || stars > 0,
        stars,
        bestTurns,
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function saveGauntletStageResult(
  stageId: string,
  stats: MatchStats,
  playerTeam: TeamId = 'left',
  storage?: StorageLike
): {
  record: GauntletStageRecord;
  starsEarned: number;
  progress: Record<string, GauntletStageRecord>;
} {
  const progress = loadGauntletProgress(storage);
  const starsEarned = computeGauntletStars(stats, playerTeam);
  const won = starsEarned > 0;
  const prev = progress[stageId] ?? { completed: false, stars: 0 };

  const nextBestTurns = won
    ? prev.bestTurns !== undefined
      ? Math.min(prev.bestTurns, stats.turnsPlayed)
      : stats.turnsPlayed
    : prev.bestTurns;

  const record: GauntletStageRecord = {
    completed: prev.completed || won,
    stars: Math.max(prev.stars, starsEarned),
    bestTurns: nextBestTurns,
  };
  progress[stageId] = record;

  const store = getDefaultStorage(storage);
  if (store) {
    try {
      store.setItem(GAUNTLET_STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage quota/privacy errors
    }
  }
  return { record, starsEarned, progress };
}

export function getTotalGauntletStars(
  progress: Record<string, GauntletStageRecord>
): { earned: number; max: number } {
  let earned = 0;
  for (const stage of GAUNTLET_STAGES) {
    earned += Math.max(0, Math.min(3, progress[stage.id]?.stars ?? 0));
  }
  return { earned, max: GAUNTLET_STAGES.length * 3 };
}
