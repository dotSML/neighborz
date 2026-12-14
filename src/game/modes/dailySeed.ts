import { createSeededRng } from '../proceduralWorld.ts';
import type {
  AiPersonalityId,
  DailyBestRecord,
  LandscapeFeatureId,
  MatchRulesConfig,
  MatchStats,
  SquadArchetypePreset,
  StreetMutatorId,
  TeamId,
  TemplateMapId,
} from '../types.ts';
import type { StorageLike } from './gauntlet.ts';
import { STREET_MUTATOR_ORDER, STREET_MUTATORS } from './mutators.ts';

export const DAILY_STORAGE_KEY = 'neighbourhood_daily_v1';

export interface DailyChallengeSpec {
  dateKey: string;
  worldSeed: string;
  title: string;
  leftMapId: TemplateMapId;
  rightMapId: TemplateMapId;
  landscapeFeature: LandscapeFeatureId;
  squadPreset: SquadArchetypePreset;
  aiPersonality: AiPersonalityId;
  mutator: StreetMutatorId;
  rules: MatchRulesConfig;
}

interface PersistedDailyStore {
  lastWinDateKey: string | null;
  streak: number;
  records: Record<string, DailyBestRecord>;
}

const DAILY_MAP_POOL: ReadonlyArray<TemplateMapId> = [
  'suburban_classic',
  'brownstone_towers',
  'bunker_attic',
  'mansion_courtyard',
  'treehouse',
  'galleon',
  'pagoda',
  'observatory',
  'citadel',
  'mansion',
  'clockwork_opera',
  'hanging_gardens',
  'sky_platforms',
  'cliffside_village',
];

const DAILY_LANDSCAPE_POOL: ReadonlyArray<LandscapeFeatureId> = [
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

const DAILY_SQUAD_POOL: ReadonlyArray<SquadArchetypePreset> = [
  'balanced',
  'classic_core',
  'trickshot',
  'demolition',
];

const DAILY_PERSONALITY_POOL: ReadonlyArray<AiPersonalityId> = [
  'demolitionist',
  'trickshot',
  'pyromaniac',
  'sharpshooter',
];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/**
 * Formats a `YYYY-MM-DD` calendar key cleanly for deterministic daily seeds.
 */
export function getDailyDateKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = pad2(now.getMonth() + 1);
  const day = pad2(now.getDate());
  return `${year}-${month}-${day}`;
}

function getPreviousDateKey(dateKey: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() - 1);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

function pickFrom<T>(pool: ReadonlyArray<T>, rng: () => number): T {
  const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
  return pool[idx];
}

/**
 * Builds the deterministic Block of the Day spec for `dateKey` (`DAY-YYYY-MM-DD`).
 */
export function getDailyChallengeSpec(dateKey: string = getDailyDateKey()): DailyChallengeSpec {
  const cleanKey = dateKey.trim() || getDailyDateKey();
  const worldSeed = `DAY-${cleanKey}`;
  const rng = createSeededRng(`daily::${cleanKey}`);

  const leftMapId = pickFrom(DAILY_MAP_POOL, rng);
  const rightPool = DAILY_MAP_POOL.filter((id) => id !== leftMapId);
  const rightMapId = pickFrom(rightPool.length > 0 ? rightPool : DAILY_MAP_POOL, rng);
  const landscapeFeature = pickFrom(DAILY_LANDSCAPE_POOL, rng);
  const squadPreset = pickFrom(DAILY_SQUAD_POOL, rng);
  const aiPersonality = pickFrom(DAILY_PERSONALITY_POOL, rng);
  const mutator = pickFrom(STREET_MUTATOR_ORDER, rng);

  const mutatorSpec = STREET_MUTATORS[mutator];
  const rules: MatchRulesConfig = {
    teamSizeLeft: 4,
    teamSizeRight: 4,
    turnTimeLimit: 26,
    windMode: mutator === 'gale_winds' ? 'chaotic' : 'gentle',
    turnOrder: 'pick',
    powerUpsMode: mutator === 'pinball_sky' ? 'chaotic' : 'standard',
    suddenDeathTurn: mutator === 'fast_sudden_death' ? 7 : 12,
    aiDifficulty: 'normal',
    bonusWeapons: true,
    magnetBombEnabled: true,
    squadPreset,
    seriesBestOf: 1,
    mutators: [mutator],
    aiPersonality,
  };

  return {
    dateKey: cleanKey,
    worldSeed,
    title: `Daily Block · ${mutatorSpec.name}`,
    leftMapId,
    rightMapId,
    landscapeFeature,
    squadPreset,
    aiPersonality,
    mutator,
    rules,
  };
}

function getDefaultStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

function loadRawStore(storage?: StorageLike): PersistedDailyStore {
  const store = getDefaultStorage(storage);
  if (!store) {
    return { lastWinDateKey: null, streak: 0, records: {} };
  }
  try {
    const raw = store.getItem(DAILY_STORAGE_KEY);
    if (!raw) return { lastWinDateKey: null, streak: 0, records: {} };
    const parsed = JSON.parse(raw) as Partial<PersistedDailyStore>;
    return {
      lastWinDateKey: typeof parsed.lastWinDateKey === 'string' ? parsed.lastWinDateKey : null,
      streak: typeof parsed.streak === 'number' && Number.isFinite(parsed.streak) ? Math.max(0, Math.round(parsed.streak)) : 0,
      records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
    };
  } catch {
    return { lastWinDateKey: null, streak: 0, records: {} };
  }
}

export function loadDailyBest(
  dateKey: string = getDailyDateKey(),
  storage?: StorageLike
): DailyBestRecord {
  const data = loadRawStore(storage);
  const existing = data.records[dateKey];
  if (existing) {
    return {
      dateKey,
      wins: Math.max(0, Math.round(existing.wins ?? 0)),
      bestTurns: existing.bestTurns ?? null,
      bestAccuracy: Math.max(0, Math.min(100, Math.round(existing.bestAccuracy ?? 0))),
      bestSurvivors: Math.max(0, Math.round(existing.bestSurvivors ?? 0)),
      streak: data.streak,
    };
  }

  // Keep streak live if the player won yesterday or today; reset display to 0 if broken
  const yesterday = getPreviousDateKey(dateKey);
  const activeStreak =
    data.lastWinDateKey === dateKey || (yesterday !== null && data.lastWinDateKey === yesterday)
      ? data.streak
      : 0;

  return {
    dateKey,
    wins: 0,
    bestTurns: null,
    bestAccuracy: 0,
    bestSurvivors: 0,
    streak: activeStreak,
  };
}

export function recordDailyAttempt(
  stats: MatchStats,
  dateKey: string = getDailyDateKey(),
  playerTeam: TeamId = 'left',
  storage?: StorageLike
): DailyBestRecord {
  const data = loadRawStore(storage);
  const prev = loadDailyBest(dateKey, storage);
  const won = stats.winner === playerTeam;
  const shots = playerTeam === 'left' ? stats.leftShots : stats.rightShots;
  const hits = playerTeam === 'left' ? stats.leftHits : stats.rightHits;
  const accuracy = shots > 0 ? Math.min(100, Math.round((hits / shots) * 100)) : 0;
  const survivors = playerTeam === 'left' ? stats.leftSurvivors : stats.rightSurvivors;

  let nextStreak = data.streak;
  let nextLastWin = data.lastWinDateKey;
  if (won) {
    if (data.lastWinDateKey === dateKey) {
      nextStreak = Math.max(1, data.streak);
    } else {
      const yesterday = getPreviousDateKey(dateKey);
      nextStreak = yesterday !== null && data.lastWinDateKey === yesterday ? data.streak + 1 : 1;
    }
    nextLastWin = dateKey;
  } else {
    const yesterday = getPreviousDateKey(dateKey);
    if (data.lastWinDateKey !== dateKey && data.lastWinDateKey !== yesterday) {
      nextStreak = 0;
    }
  }

  const nextRecord: DailyBestRecord = {
    dateKey,
    wins: prev.wins + (won ? 1 : 0),
    bestTurns: won
      ? prev.bestTurns !== null
        ? Math.min(prev.bestTurns, stats.turnsPlayed)
        : stats.turnsPlayed
      : prev.bestTurns,
    bestAccuracy: Math.max(prev.bestAccuracy, accuracy),
    bestSurvivors: won ? Math.max(prev.bestSurvivors, survivors) : prev.bestSurvivors,
    streak: nextStreak,
  };

  data.lastWinDateKey = nextLastWin;
  data.streak = nextStreak;
  data.records[dateKey] = nextRecord;

  // Keep storage lean: retain the most recent 14 daily records
  const keys = Object.keys(data.records).sort();
  if (keys.length > 14) {
    for (let i = 0; i < keys.length - 14; i++) {
      delete data.records[keys[i]];
    }
  }

  const store = getDefaultStorage(storage);
  if (store) {
    try {
      store.setItem(DAILY_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage errors
    }
  }

  return nextRecord;
}
