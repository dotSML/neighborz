import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket, type RawData } from 'ws';
import { MAX_PULL_DISTANCE, WEAPONS } from './src/game/constants.ts';
import { HOUSE_MAP_ORDER } from './src/game/houseBlueprints.ts';
import { normalizeWorldSeed } from './src/game/proceduralWorld.ts';
import { sanitizeEnabledMaps, sanitizeWorldMode } from './src/game/rules.ts';
import { NeighborhoodSimulation } from './src/game/simulation.ts';
import type {
  AimPreview,
  AiDifficulty,
  AiPersonalityId,
  ClientToServerMessage,
  MatchRulesConfig,
  PowerUpsMode,
  RoomPlayer,
  RoomState,
  ServerToClientMessage,
  SquadArchetypePreset,
  StreetMutatorId,
  TeamId,
  TemplateMapId,
  TurnOrderMode,
  Vec2,
  WeaponId,
  WindMode,
  WorldMode,
  WorldSnapshot,
} from './src/game/types.ts';

const VALID_SQUAD_PRESETS = new Set<SquadArchetypePreset>([
  'balanced',
  'classic_core',
  'trickshot',
  'demolition',
  'random_draft',
]);

const VALID_AI_PERSONALITIES = new Set<AiPersonalityId>([
  'demolitionist',
  'trickshot',
  'pyromaniac',
  'sharpshooter',
]);

const VALID_STREET_MUTATORS = new Set<StreetMutatorId>([
  'moon_gravity',
  'glass_facades',
  'pinball_sky',
  'gale_winds',
  'double_crates',
  'explosive_rooms',
  'fast_sudden_death',
]);

interface TacticalSimActions {
  performRoomHop?: (team: TeamId, spotIndex?: number) => boolean;
  performBrace?: (team: TeamId) => boolean;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const HEARTBEAT_INTERVAL_MS = 30_000;
const GAMEOVER_SETTLE_TICKS = 45; // ~1.5s at 30Hz broadcast cadence so KO topple settles before halting loop
const MAX_WS_MESSAGE_BYTES = 16 * 1024;

interface ConnectedClient {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
  isAlive: boolean;
}

interface ServerRoom {
  code: string;
  status: 'lobby' | 'playing' | 'gameover';
  hostId: string;
  fillWithBots: boolean;
  worldMode: WorldMode;
  worldSeed: string;
  mirrorMode: boolean;
  enabledMaps: TemplateMapId[];
  rules: Partial<MatchRulesConfig>;
  players: Map<string, RoomPlayer>;
  abandonedTeams: Record<TeamId, boolean>;
  sim: NeighborhoodSimulation | null;
  lastSnapshot: WorldSnapshot | null;
  tickInterval: ReturnType<typeof setInterval> | null;
  gameoverSettleTicks: number;
}

const clients = new Map<string, ConnectedClient>();
const rooms = new Map<string, ServerRoom>();
let nextPlayerUid = 1;

function generateRoomCode(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let attempt = 0; attempt < 500; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += letters[Math.floor(Math.random() * letters.length)];
    }
    if (!rooms.has(code)) {
      return code;
    }
  }
  let fallback = '';
  for (let i = 0; i < 5; i++) {
    fallback += letters[Math.floor(Math.random() * letters.length)];
  }
  return fallback;
}

function isValidWeaponId(raw: unknown): raw is WeaponId {
  return typeof raw === 'string' && Object.prototype.hasOwnProperty.call(WEAPONS, raw);
}

function sanitizeVec2(raw: unknown, maxAbs = 20_000): Vec2 | null {
  if (!raw || typeof raw !== 'object') return null;
  const x = (raw as { x?: unknown }).x;
  const y = (raw as { y?: unknown }).y;
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  if (Math.abs(x) > maxAbs || Math.abs(y) > maxAbs) {
    return null;
  }
  return { x, y };
}

function sanitizePull(raw: unknown): Vec2 | null {
  const vec = sanitizeVec2(raw, MAX_PULL_DISTANCE * 8);
  if (!vec) return null;
  const mag = Math.hypot(vec.x, vec.y);
  if (!Number.isFinite(mag)) return null;
  if (mag > MAX_PULL_DISTANCE) {
    const scale = MAX_PULL_DISTANCE / mag;
    return { x: vec.x * scale, y: vec.y * scale };
  }
  return vec;
}

function sanitizeMatchRules(raw: unknown): Partial<MatchRulesConfig> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const out: Partial<MatchRulesConfig> = {};
  let hasAny = false;

  if (typeof obj.teamSizeLeft === 'number' && Number.isFinite(obj.teamSizeLeft)) {
    out.teamSizeLeft = Math.max(1, Math.min(6, Math.round(obj.teamSizeLeft)));
    hasAny = true;
  }
  if (typeof obj.teamSizeRight === 'number' && Number.isFinite(obj.teamSizeRight)) {
    out.teamSizeRight = Math.max(1, Math.min(6, Math.round(obj.teamSizeRight)));
    hasAny = true;
  }
  if (typeof obj.turnTimeLimit === 'number' && Number.isFinite(obj.turnTimeLimit)) {
    const rounded = Math.round(obj.turnTimeLimit);
    out.turnTimeLimit = rounded <= 0 ? 0 : Math.max(5, Math.min(120, rounded));
    hasAny = true;
  }
  if (obj.windMode === 'off' || obj.windMode === 'gentle' || obj.windMode === 'chaotic') {
    out.windMode = obj.windMode as WindMode;
    hasAny = true;
  }
  if (obj.turnOrder === 'fixed' || obj.turnOrder === 'pick') {
    out.turnOrder = obj.turnOrder as TurnOrderMode;
    hasAny = true;
  }
  if (obj.powerUpsMode === 'standard' || obj.powerUpsMode === 'chaotic' || obj.powerUpsMode === 'off') {
    out.powerUpsMode = obj.powerUpsMode as PowerUpsMode;
    hasAny = true;
  }
  if (typeof obj.suddenDeathTurn === 'number' && Number.isFinite(obj.suddenDeathTurn)) {
    const rounded = Math.round(obj.suddenDeathTurn);
    out.suddenDeathTurn = rounded <= 0 ? 0 : Math.max(3, Math.min(60, rounded));
    hasAny = true;
  }
  if (obj.aiDifficulty === 'casual' || obj.aiDifficulty === 'normal' || obj.aiDifficulty === 'ruthless') {
    out.aiDifficulty = obj.aiDifficulty as AiDifficulty;
    hasAny = true;
  }
  if (typeof obj.bonusWeapons === 'boolean') {
    out.bonusWeapons = obj.bonusWeapons;
    hasAny = true;
  }
  if (typeof obj.magnetBombEnabled === 'boolean') {
    out.magnetBombEnabled = obj.magnetBombEnabled;
    hasAny = true;
  }
  if (typeof obj.squadPreset === 'string' && VALID_SQUAD_PRESETS.has(obj.squadPreset as SquadArchetypePreset)) {
    out.squadPreset = obj.squadPreset as SquadArchetypePreset;
    hasAny = true;
  }
  if (obj.seriesBestOf === 1 || obj.seriesBestOf === 3) {
    out.seriesBestOf = obj.seriesBestOf;
    hasAny = true;
  }
  if (typeof obj.aiPersonality === 'string' && VALID_AI_PERSONALITIES.has(obj.aiPersonality as AiPersonalityId)) {
    out.aiPersonality = obj.aiPersonality as AiPersonalityId;
    hasAny = true;
  }
  if (Array.isArray(obj.mutators)) {
    const deduped: StreetMutatorId[] = [];
    for (const item of obj.mutators) {
      if (
        typeof item === 'string' &&
        VALID_STREET_MUTATORS.has(item as StreetMutatorId) &&
        !deduped.includes(item as StreetMutatorId)
      ) {
        deduped.push(item as StreetMutatorId);
        if (deduped.length >= 4) break;
      }
    }
    out.mutators = deduped;
    hasAny = true;
  }

  return hasAny ? out : undefined;
}

function decodeWsMessage(raw: RawData): string | null {
  const buf = Buffer.isBuffer(raw)
    ? raw
    : Array.isArray(raw)
      ? Buffer.concat(raw)
      : Buffer.from(raw);
  if (buf.byteLength > MAX_WS_MESSAGE_BYTES) return null;
  return buf.toString('utf8');
}

function sendTo(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Ignore send errors on closing sockets
    }
  }
}

function serializeRoom(room: ServerRoom): RoomState {
  return {
    code: room.code,
    status: room.status,
    hostId: room.hostId,
    fillWithBots: room.fillWithBots,
    worldMode: room.worldMode,
    worldSeed: room.worldSeed,
    mirrorMode: room.mirrorMode,
    enabledMaps: [...room.enabledMaps],
    rules: {
      ...room.rules,
      ...(room.rules.mutators ? { mutators: [...room.rules.mutators] } : {}),
    },
    players: Array.from(room.players.values()),
  };
}

function broadcastRoom(room: ServerRoom, msg: ServerToClientMessage, excludeId?: string): void {
  const payload = JSON.stringify(msg);
  for (const playerId of room.players.keys()) {
    if (excludeId && playerId === excludeId) continue;
    const client = clients.get(playerId);
    if (client && client.ws.readyState === WebSocket.OPEN) {
      try {
        client.ws.send(payload);
      } catch {
        // Ignore send errors on closing sockets
      }
    }
  }
}

function stopRoomLoop(room: ServerRoom): void {
  if (room.tickInterval) {
    clearInterval(room.tickInterval);
    room.tickInterval = null;
  }
}

function destroyRoomSim(room: ServerRoom): void {
  stopRoomLoop(room);
  if (room.sim) {
    room.sim.destroy();
    room.sim = null;
  }
  room.lastSnapshot = null;
  room.gameoverSettleTicks = 0;
}

function computeRoomAiTeams(room: ServerRoom): Record<TeamId, boolean> {
  let leftHumans = 0;
  let rightHumans = 0;
  for (const player of room.players.values()) {
    if (!player.connected) continue;
    if (player.team === 'left') leftHumans++;
    else rightHumans++;
  }
  // Enable bots when a team has 0 connected humans and fillWithBots is enabled,
  // OR when an active match team was abandoned mid-match (prevents 26s empty-turn stalls & unlimited-timer deadlocks)
  return {
    left: leftHumans === 0 && (room.fillWithBots || (room.status === 'playing' && room.abandonedTeams.left)),
    right: rightHumans === 0 && (room.fillWithBots || (room.status === 'playing' && room.abandonedTeams.right)),
  };
}

function syncRoomAiTeams(room: ServerRoom): void {
  if (!room.sim || room.status !== 'playing') return;
  room.sim.setAiTeams(computeRoomAiTeams(room));
}

function startRoomMatch(room: ServerRoom): void {
  destroyRoomSim(room);
  room.abandonedTeams = { left: false, right: false };
  room.status = 'playing';
  const aiTeams = computeRoomAiTeams(room);

  const simConfig = {
    aiTeams,
    worldMode: room.worldMode,
    worldSeed: room.worldSeed,
    mirrorMode: room.mirrorMode,
    enabledMaps: room.enabledMaps,
    strictWeaponLock: true,
    ...room.rules,
    ...(room.rules.squadPreset ? { squadPreset: room.rules.squadPreset } : {}),
    ...(room.rules.mutators ? { mutators: [...room.rules.mutators] } : {}),
    ...(room.rules.aiPersonality ? { aiPersonality: room.rules.aiPersonality } : {}),
  } as ConstructorParameters<typeof NeighborhoodSimulation>[0];

  room.sim = new NeighborhoodSimulation(simConfig);
  room.gameoverSettleTicks = 0;

  const initialSnapshot = room.sim.getSnapshot(1);
  room.lastSnapshot = initialSnapshot;

  broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
  broadcastRoom(room, { type: 'match_started', snapshot: initialSnapshot });

  // Run authoritative 120Hz physics (4 fixed steps per 33.3ms tick = 30Hz network broadcasts!)
  room.tickInterval = setInterval(() => {
    if (!room.sim) {
      stopRoomLoop(room);
      return;
    }
    for (let i = 0; i < 4; i++) {
      room.sim.stepFixed();
    }
    const events = room.sim.drainEvents();
    const snapshot = room.sim.getSnapshot(1);
    room.lastSnapshot = snapshot;

    if (snapshot.hud.phase === 'gameover') {
      if (room.status !== 'gameover') {
        room.status = 'gameover';
        room.gameoverSettleTicks = 0;
        broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
      } else {
        room.gameoverSettleTicks++;
      }
    }

    broadcastRoom(room, {
      type: 'world_snapshot',
      snapshot,
      events,
    });

    if (room.status === 'gameover' && room.gameoverSettleTicks >= GAMEOVER_SETTLE_TICKS) {
      stopRoomLoop(room);
      if (room.sim) {
        room.sim.destroy();
        room.sim = null;
      }
    }
  }, 33);
}

function removeClientFromRoom(client: ConnectedClient): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  const departing = room.players.get(client.id);
  room.players.delete(client.id);
  if (room.players.size === 0) {
    destroyRoomSim(room);
    rooms.delete(room.code);
    return;
  }

  // Reassign host if host left
  if (room.hostId === client.id) {
    const nextHost = room.players.values().next().value;
    if (nextHost) {
      room.hostId = nextHost.id;
      nextHost.isHost = true;
    }
  }

  // Clear stale aim preview if the departing player was on the active aiming team, and update AI teams dynamically
  if (room.status === 'playing' && room.sim) {
    if (departing) {
      const remainingOnTeam = Array.from(room.players.values()).some(
        (p) => p.team === departing.team && p.connected
      );
      if (!remainingOnTeam) {
        room.abandonedTeams[departing.team] = true;
      }
      const meta = room.sim.getTurnMeta();
      if (meta.activeTeam === departing.team && meta.phase === 'aiming') {
        room.sim.setAimPreview(null);
        broadcastRoom(room, { type: 'aim_broadcast', aim: null });
      }
    }
    syncRoomAiTeams(room);
  }

  broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
}

function cleanupClient(client: ConnectedClient): void {
  removeClientFromRoom(client);
  clients.delete(client.id);
}

function handleClientMessage(client: ConnectedClient, msg: ClientToServerMessage): void {
  switch (msg.type) {
    case 'create_room': {
      removeClientFromRoom(client);
      const code = generateRoomCode();
      const rawName = typeof msg.name === 'string' ? msg.name : '';
      const cleanName = rawName.trim().slice(0, 18) || 'Neighbour';
      const player: RoomPlayer = {
        id: client.id,
        name: cleanName,
        team: 'left',
        isHost: true,
        connected: true,
      };
      const enabledList = Array.isArray(msg.enabledMaps) ? msg.enabledMaps : HOUSE_MAP_ORDER;
      const room: ServerRoom = {
        code,
        status: 'lobby',
        hostId: client.id,
        fillWithBots: true,
        worldMode: sanitizeWorldMode(msg.worldMode),
        worldSeed: normalizeWorldSeed(typeof msg.worldSeed === 'string' ? msg.worldSeed : undefined),
        mirrorMode: Boolean(msg.mirrorMode),
        enabledMaps: sanitizeEnabledMaps(enabledList),
        rules: sanitizeMatchRules(msg.rules) ?? {},
        players: new Map([[client.id, player]]),
        abandonedTeams: { left: false, right: false },
        sim: null,
        lastSnapshot: null,
        tickInterval: null,
        gameoverSettleTicks: 0,
      };
      rooms.set(code, room);
      client.roomCode = code;
      sendTo(client.ws, { type: 'room_state', room: serializeRoom(room) });
      break;
    }

    case 'join_room': {
      const rawCode = typeof msg.code === 'string' ? msg.code : '';
      const code = rawCode.trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        sendTo(client.ws, { type: 'room_error', message: `Room "${code}" not found.` });
        return;
      }
      if (client.roomCode === code) {
        sendTo(client.ws, { type: 'room_state', room: serializeRoom(room) });
        return;
      }
      if (room.players.size >= 8) {
        sendTo(client.ws, { type: 'room_error', message: 'Room is full (max 8 neighbours).' });
        return;
      }
      removeClientFromRoom(client);
      const leftCount = Array.from(room.players.values()).filter((p) => p.team === 'left').length;
      const rightCount = Array.from(room.players.values()).filter((p) => p.team === 'right').length;
      const team: TeamId = rightCount <= leftCount ? 'right' : 'left';
      const rawName = typeof msg.name === 'string' ? msg.name : '';
      const cleanName = rawName.trim().slice(0, 18) || 'Neighbour';

      room.players.set(client.id, {
        id: client.id,
        name: cleanName,
        team,
        isHost: false,
        connected: true,
      });
      room.abandonedTeams[team] = false;
      client.roomCode = code;

      // Disable AI on the joined team immediately if match is already in progress so human and AI never race
      syncRoomAiTeams(room);
      broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });

      // Sync latest match state to late joiners (both during active play and on gameover scoreboard)
      const latestSnapshot = room.sim ? room.sim.getSnapshot(1) : room.lastSnapshot;
      if ((room.status === 'playing' || room.status === 'gameover') && latestSnapshot) {
        sendTo(client.ws, { type: 'match_started', snapshot: latestSnapshot });
        if (room.status === 'gameover') {
          sendTo(client.ws, { type: 'world_snapshot', snapshot: latestSnapshot, events: [] });
        }
      }
      break;
    }

    case 'switch_team': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.status !== 'lobby') return;
      const player = room.players.get(client.id);
      if (!player) return;
      player.team = msg.team === 'right' ? 'right' : 'left';
      broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
      break;
    }

    case 'toggle_bots': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.hostId !== client.id || room.status !== 'lobby') return;
      room.fillWithBots = Boolean(msg.fillWithBots);
      broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
      break;
    }

    case 'update_map_settings': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.hostId !== client.id || room.status !== 'lobby') return;
      room.worldMode = sanitizeWorldMode(msg.worldMode);
      room.worldSeed = normalizeWorldSeed(typeof msg.worldSeed === 'string' ? msg.worldSeed : undefined);
      room.mirrorMode = Boolean(msg.mirrorMode);
      room.enabledMaps = sanitizeEnabledMaps(Array.isArray(msg.enabledMaps) ? msg.enabledMaps : HOUSE_MAP_ORDER);
      const nextRules = sanitizeMatchRules(msg.rules);
      if (nextRules) {
        room.rules = { ...room.rules, ...nextRules };
      }
      broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
      break;
    }

    case 'start_match':
    case 'rematch': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.hostId !== client.id) return;
      startRoomMatch(room);
      break;
    }

    case 'leave_room': {
      removeClientFromRoom(client);
      break;
    }

    case 'select_weapon': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.status !== 'playing' || !room.sim) return;
      const player = room.players.get(client.id);
      if (!player || !isValidWeaponId(msg.weapon)) return;
      room.sim.selectWeapon(player.team, msg.weapon);
      break;
    }

    case 'select_neighbor': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.status !== 'playing' || !room.sim) return;
      const player = room.players.get(client.id);
      if (!player || typeof msg.neighborId !== 'string' || msg.neighborId.length === 0 || msg.neighborId.length > 64) {
        return;
      }
      if (room.sim.selectActiveNeighbor(player.team, msg.neighborId)) {
        room.sim.setAimPreview(null);
        broadcastRoom(room, { type: 'aim_broadcast', aim: null });
      }
      break;
    }

    case 'aim_update': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.status !== 'playing' || !room.sim) return;
      const player = room.players.get(client.id);
      if (!player) return;
      const meta = room.sim.getTurnMeta();
      if (meta.activeTeam !== player.team || meta.phase !== 'aiming') return;

      if (!msg.aim) {
        room.sim.setAimPreview(null);
        broadcastRoom(room, { type: 'aim_broadcast', aim: null }, client.id);
        break;
      }
      if (typeof msg.aim !== 'object') return;
      const cleanPull = sanitizePull((msg.aim as { pull?: unknown }).pull);
      if (!cleanPull) return;

      const aim: AimPreview = {
        team: meta.activeTeam,
        shooterId: meta.activeNeighborId ?? '',
        origin: { x: meta.origin.x, y: meta.origin.y },
        pull: cleanPull,
        weapon: meta.selectedWeapon,
        active: Boolean((msg.aim as { active?: unknown }).active),
      };
      room.sim.setAimPreview(aim);
      broadcastRoom(room, { type: 'aim_broadcast', aim }, client.id);
      break;
    }

    case 'fire_shot': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.status !== 'playing' || !room.sim) return;
      const player = room.players.get(client.id);
      if (!player) return;
      const cleanPull = sanitizePull(msg.pull);
      if (!cleanPull) return;
      const weapon = isValidWeaponId(msg.weapon) ? msg.weapon : undefined;
      room.sim.fireShot(player.team, cleanPull, weapon);
      break;
    }

    case 'trigger_ability': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.status !== 'playing' || !room.sim) return;
      const player = room.players.get(client.id);
      if (!player) return;
      const targetWorld =
        msg.targetWorld !== undefined ? (sanitizeVec2(msg.targetWorld, 20_000) ?? undefined) : undefined;
      room.sim.triggerActiveAbility(player.team, targetWorld);
      break;
    }

    case 'room_hop': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.status !== 'playing' || !room.sim) return;
      const player = room.players.get(client.id);
      if (!player) return;
      const meta = room.sim.getTurnMeta();
      if (meta.activeTeam !== player.team || meta.phase !== 'aiming') return;

      let spotIndex: number | undefined;
      if (msg.spotIndex !== undefined) {
        if (
          typeof msg.spotIndex !== 'number' ||
          !Number.isInteger(msg.spotIndex) ||
          msg.spotIndex < 0 ||
          msg.spotIndex >= 64
        ) {
          return;
        }
        spotIndex = msg.spotIndex;
      }

      const simWithTactics = room.sim as NeighborhoodSimulation & TacticalSimActions;
      if (simWithTactics.performRoomHop?.(player.team, spotIndex)) {
        room.sim.setAimPreview(null);
        broadcastRoom(room, { type: 'aim_broadcast', aim: null });
      }
      break;
    }

    case 'brace': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.status !== 'playing' || !room.sim) return;
      const player = room.players.get(client.id);
      if (!player) return;
      const meta = room.sim.getTurnMeta();
      if (meta.activeTeam !== player.team || meta.phase !== 'aiming') return;

      const simWithTactics = room.sim as NeighborhoodSimulation & TacticalSimActions;
      simWithTactics.performBrace?.(player.team);
      break;
    }
  }
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);

  // Health & active rooms check endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  // WebSocket server on same port under /ws
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_WS_MESSAGE_BYTES });

  const heartbeatInterval = setInterval(() => {
    for (const client of clients.values()) {
      if (!client.isAlive) {
        try {
          client.ws.terminate();
        } catch {
          // Ignore termination error
        }
        cleanupClient(client);
        continue;
      }
      client.isAlive = false;
      if (client.ws.readyState === WebSocket.OPEN) {
        try {
          client.ws.ping();
        } catch {
          try {
            client.ws.terminate();
          } catch {
            // Ignore termination error
          }
          cleanupClient(client);
        }
      }
    }
  }, HEARTBEAT_INTERVAL_MS);
  heartbeatInterval.unref?.();

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
    for (const room of rooms.values()) {
      destroyRoomSim(room);
    }
    rooms.clear();
  });

  wss.on('connection', (ws) => {
    const id = `p_${nextPlayerUid++}_${Math.random().toString(36).slice(2, 6)}`;
    const client: ConnectedClient = { id, ws, roomCode: null, isAlive: true };
    clients.set(id, client);
    sendTo(ws, { type: 'welcome', playerId: id });

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (raw) => {
      client.isAlive = true;
      try {
        const text = decodeWsMessage(raw);
        if (!text) return;
        const parsed: unknown = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || typeof (parsed as { type?: unknown }).type !== 'string') {
          return;
        }
        handleClientMessage(client, parsed as ClientToServerMessage);
      } catch {
        // Ignore malformed JSON
      }
    });

    ws.on('error', () => {
      cleanupClient(client);
    });

    ws.on('close', () => {
      cleanupClient(client);
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`The Neighbourhood server listening on http://localhost:${PORT}`);
  });
}

startServer();
