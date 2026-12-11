import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { HOUSE_MAP_ORDER } from './src/game/houseBlueprints.ts';
import { normalizeWorldSeed } from './src/game/proceduralWorld.ts';
import { sanitizeEnabledMaps, sanitizeWorldMode } from './src/game/rules.ts';
import { NeighborhoodSimulation } from './src/game/simulation.ts';
import type {
  ClientToServerMessage,
  RoomPlayer,
  RoomState,
  ServerToClientMessage,
  TeamId,
  TemplateMapId,
  WorldMode,
} from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;

interface ConnectedClient {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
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
  players: Map<string, RoomPlayer>;
  sim: NeighborhoodSimulation | null;
  tickInterval: ReturnType<typeof setInterval> | null;
  broadcastCounter: number;
}

const clients = new Map<string, ConnectedClient>();
const rooms = new Map<string, ServerRoom>();
let nextPlayerUid = 1;

function generateRoomCode(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += letters[Math.floor(Math.random() * letters.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function sendTo(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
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
    players: Array.from(room.players.values()),
  };
}

function broadcastRoom(room: ServerRoom, msg: ServerToClientMessage, excludeId?: string): void {
  const payload = JSON.stringify(msg);
  for (const playerId of room.players.keys()) {
    if (excludeId && playerId === excludeId) continue;
    const client = clients.get(playerId);
    if (client && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

function stopRoomLoop(room: ServerRoom): void {
  if (room.tickInterval) {
    clearInterval(room.tickInterval);
    room.tickInterval = null;
  }
}

function startRoomMatch(room: ServerRoom): void {
  stopRoomLoop(room);
  const leftHumans = Array.from(room.players.values()).filter((p) => p.team === 'left' && p.connected).length;
  const rightHumans = Array.from(room.players.values()).filter((p) => p.team === 'right' && p.connected).length;

  const aiTeams: Record<TeamId, boolean> = {
    left: leftHumans === 0 && room.fillWithBots,
    right: rightHumans === 0 && room.fillWithBots,
  };

  room.sim = new NeighborhoodSimulation({
    aiTeams,
    worldMode: room.worldMode,
    worldSeed: room.worldSeed,
    mirrorMode: room.mirrorMode,
    enabledMaps: room.enabledMaps,
  });
  room.status = 'playing';
  room.broadcastCounter = 0;

  broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
  broadcastRoom(room, { type: 'match_started', snapshot: room.sim.getSnapshot(1) });

  // Run authoritative 120Hz physics (4 fixed steps per 33.3ms tick = 30Hz network broadcasts!)
  room.tickInterval = setInterval(() => {
    if (!room.sim) return;
    for (let i = 0; i < 4; i++) {
      room.sim.stepFixed();
    }
    const events = room.sim.drainEvents();
    const snapshot = room.sim.getSnapshot(1);

    if (snapshot.hud.phase === 'gameover' && room.status !== 'gameover') {
      room.status = 'gameover';
      broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
    }

    broadcastRoom(room, {
      type: 'world_snapshot',
      snapshot,
      events,
    });
  }, 33);
}

function removeClientFromRoom(client: ConnectedClient): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  room.players.delete(client.id);
  if (room.players.size === 0) {
    stopRoomLoop(room);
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

  broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
}

function handleClientMessage(client: ConnectedClient, msg: ClientToServerMessage): void {
  switch (msg.type) {
    case 'create_room': {
      removeClientFromRoom(client);
      const code = generateRoomCode();
      const cleanName = (msg.name || 'Neighbour').trim().slice(0, 18) || 'Neighbour';
      const player: RoomPlayer = {
        id: client.id,
        name: cleanName,
        team: 'left',
        isHost: true,
        connected: true,
      };
      const room: ServerRoom = {
        code,
        status: 'lobby',
        hostId: client.id,
        fillWithBots: true,
        worldMode: sanitizeWorldMode(msg.worldMode),
        worldSeed: normalizeWorldSeed(msg.worldSeed),
        mirrorMode: Boolean(msg.mirrorMode),
        enabledMaps: sanitizeEnabledMaps(msg.enabledMaps ?? HOUSE_MAP_ORDER),
        players: new Map([[client.id, player]]),
        sim: null,
        tickInterval: null,
        broadcastCounter: 0,
      };
      rooms.set(code, room);
      client.roomCode = code;
      sendTo(client.ws, { type: 'room_state', room: serializeRoom(room) });
      break;
    }

    case 'join_room': {
      const code = (msg.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        sendTo(client.ws, { type: 'room_error', message: `Room "${code}" not found.` });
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
      const cleanName = (msg.name || 'Neighbour').trim().slice(0, 18) || 'Neighbour';

      room.players.set(client.id, {
        id: client.id,
        name: cleanName,
        team,
        isHost: false,
        connected: true,
      });
      client.roomCode = code;
      broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });

      // If match already running, immediately sync state to late joiner!
      if (room.status === 'playing' && room.sim) {
        sendTo(client.ws, { type: 'match_started', snapshot: room.sim.getSnapshot(1) });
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
      room.worldSeed = normalizeWorldSeed(msg.worldSeed);
      room.mirrorMode = Boolean(msg.mirrorMode);
      room.enabledMaps = sanitizeEnabledMaps(msg.enabledMaps);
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
      // Weapons are strictly locked per neighbor (no weapon switching)
      break;
    }

    case 'aim_update': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || !room.sim) return;
      const player = room.players.get(client.id);
      if (!player) return;
      const snap = room.sim.getSnapshot(1);
      if (snap.hud.activeTeam !== player.team || snap.hud.phase !== 'aiming') return;
      const aim = msg.aim ? { ...msg.aim, weapon: snap.hud.selectedWeapon } : null;
      room.sim.setAimPreview(aim);
      broadcastRoom(room, { type: 'aim_broadcast', aim }, client.id);
      break;
    }

    case 'fire_shot': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || !room.sim) return;
      const player = room.players.get(client.id);
      if (!player) return;
      room.sim.fireShot(player.team, msg.pull);
      break;
    }

    case 'trigger_ability': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || !room.sim) return;
      const player = room.players.get(client.id);
      if (!player) return;
      room.sim.triggerActiveAbility(player.team);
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

  // WebSocket server on same port (3000) under /ws
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws) => {
    const id = `p_${nextPlayerUid++}_${Math.random().toString(36).slice(2, 6)}`;
    const client: ConnectedClient = { id, ws, roomCode: null };
    clients.set(id, client);
    sendTo(ws, { type: 'welcome', playerId: id });

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(String(raw)) as ClientToServerMessage;
        handleClientMessage(client, parsed);
      } catch {
        // Ignore invalid JSON
      }
    });

    ws.on('close', () => {
      removeClientFromRoom(client);
      clients.delete(id);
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
