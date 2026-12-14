import { wrapAngleRad } from './rules.ts';
import type {
  AimPreview,
  BlockState,
  ClientToServerMessage,
  DebrisState,
  MatchRulesConfig,
  NeighborState,
  ProjectileState,
  RoomState,
  ServerToClientMessage,
  ShockwaveState,
  SimEvent,
  SkySurpriseState,
  TeamId,
  TemplateMapId,
  TrampolineShieldState,
  Vec2,
  WeaponId,
  WorldMode,
  WorldSnapshot,
} from './types.ts';

const PORTAL_SNAP_DIST_SQ = 250 * 250;
const NEIGHBOR_HOP_SNAP_DIST_SQ = 140 * 140;

export interface NetworkCallbacks {
  onWelcome?: (playerId: string) => void;
  onRoomState?: (room: RoomState) => void;
  onRoomError?: (message: string) => void;
  onMatchStarted?: (snapshot: WorldSnapshot) => void;
  onWorldSnapshot?: (snapshot: WorldSnapshot, events: SimEvent[]) => void;
  onAimBroadcast?: (aim: AimPreview | null) => void;
  onRoomClosed?: (reason: string) => void;
  onConnectionChange?: (connected: boolean) => void;
}

function lerpAngle(a: number, b: number, t: number): number {
  return a + wrapAngleRad(b - a) * t;
}

/**
 * Real-time WebSocket client for browser-to-browser multiplayer rooms (no main screen required).
 * Uses low-allocation snapshot interpolation so 30Hz authoritative server updates render at silky 120fps+.
 */
export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private connectPromise: Promise<void> | null = null;
  private connectReject: ((err: Error) => void) | null = null;
  private callbacks: NetworkCallbacks;
  private playerId: string | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private shouldStayConnected = false;

  // Snapshot interpolation buffer
  private prevSnap: WorldSnapshot | null = null;
  private currSnap: WorldSnapshot | null = null;
  private lastSnapReceivedAt = 0;
  private snapIntervalMs = 34;

  // Reusable lookup maps rebuilt ONLY when prevSnap changes (0 Map allocs per rendered frame!)
  private indexedPrevSnap: WorldSnapshot | null = null;
  private readonly prevBlocksMap = new Map<string, BlockState>();
  private readonly prevDebrisMap = new Map<string, DebrisState>();
  private readonly prevNeighborsMap = new Map<string, NeighborState>();
  private readonly prevProjectilesMap = new Map<string, ProjectileState>();
  private readonly prevShockwavesMap = new Map<string, ShockwaveState>();
  private readonly prevSkyMap = new Map<string, SkySurpriseState>();
  private readonly prevShieldsMap = new Map<string, TrampolineShieldState>();

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
  }

  public getPlayerId(): string | null {
    return this.playerId;
  }

  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearLookupMaps(): void {
    this.indexedPrevSnap = null;
    this.prevBlocksMap.clear();
    this.prevDebrisMap.clear();
    this.prevNeighborsMap.clear();
    this.prevProjectilesMap.clear();
    this.prevShockwavesMap.clear();
    this.prevSkyMap.clear();
    this.prevShieldsMap.clear();
  }

  private ensurePrevMapsIndexed(prev: WorldSnapshot): void {
    if (this.indexedPrevSnap === prev) return;
    this.indexedPrevSnap = prev;

    this.prevBlocksMap.clear();
    for (let i = 0; i < prev.blocks.length; i++) {
      const b = prev.blocks[i];
      this.prevBlocksMap.set(b.id, b);
    }

    this.prevDebrisMap.clear();
    const prevDebris = prev.debris;
    if (prevDebris) {
      for (let i = 0; i < prevDebris.length; i++) {
        const d = prevDebris[i];
        this.prevDebrisMap.set(d.id, d);
      }
    }

    this.prevNeighborsMap.clear();
    for (let i = 0; i < prev.neighbors.length; i++) {
      const n = prev.neighbors[i];
      this.prevNeighborsMap.set(n.id, n);
    }

    this.prevProjectilesMap.clear();
    for (let i = 0; i < prev.projectiles.length; i++) {
      const p = prev.projectiles[i];
      this.prevProjectilesMap.set(p.id, p);
    }

    this.prevShockwavesMap.clear();
    const prevWaves = prev.shockwaves;
    if (prevWaves) {
      for (let i = 0; i < prevWaves.length; i++) {
        const w = prevWaves[i];
        this.prevShockwavesMap.set(w.id, w);
      }
    }

    this.prevSkyMap.clear();
    const prevSky = prev.skySurprises;
    if (prevSky) {
      for (let i = 0; i < prevSky.length; i++) {
        const s = prevSky[i];
        this.prevSkyMap.set(s.id, s);
      }
    }

    this.prevShieldsMap.clear();
    const prevShields = prev.trampolineShields;
    if (prevShields) {
      for (let i = 0; i < prevShields.length; i++) {
        const sh = prevShields[i];
        this.prevShieldsMap.set(sh.id, sh);
      }
    }
  }

  public connect(): Promise<void> {
    this.shouldStayConnected = true;
    this.clearReconnectTimer();

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING && this.connectPromise) {
      return this.connectPromise;
    }

    const promise = new Promise<void>((resolve, reject) => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      this.ws = ws;

      let settled = false;
      const failOnce = (err: Error) => {
        if (!settled) {
          settled = true;
          reject(err);
        }
      };
      this.connectReject = failOnce;

      ws.onopen = () => {
        if (this.ws !== ws) return;
        this.connectPromise = null;
        this.connectReject = null;
        this.callbacks.onConnectionChange?.(true);
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      ws.onerror = () => {
        if (this.ws !== ws) return;
        this.connectPromise = null;
        this.connectReject = null;
        failOnce(new Error('Could not connect to multiplayer server.'));
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        this.ws = null;
        this.connectPromise = null;
        this.connectReject = null;
        this.callbacks.onConnectionChange?.(false);
        failOnce(new Error('Multiplayer connection closed before opening.'));
        if (this.shouldStayConnected) {
          this.clearReconnectTimer();
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            if (this.shouldStayConnected) {
              this.connect().catch(() => {});
            }
          }, 1800);
        }
      };

      ws.onmessage = (ev) => {
        if (this.ws !== ws) return;
        try {
          const parsed: unknown = JSON.parse(String(ev.data));
          if (!parsed || typeof parsed !== 'object' || typeof (parsed as { type?: unknown }).type !== 'string') {
            return;
          }
          this.handleMessage(parsed as ServerToClientMessage);
        } catch {
          // Ignore malformed packet
        }
      };
    });

    this.connectPromise = promise;
    return promise;
  }

  public disconnect(): void {
    this.shouldStayConnected = false;
    this.clearReconnectTimer();
    const pendingReject = this.connectReject;
    this.connectPromise = null;
    this.connectReject = null;
    const prevWs = this.ws;
    this.ws = null;
    if (prevWs) {
      prevWs.onopen = null;
      prevWs.onerror = null;
      prevWs.onclose = null;
      prevWs.onmessage = null;
      prevWs.close();
      this.callbacks.onConnectionChange?.(false);
    }
    pendingReject?.(new Error('Disconnected before connection completed.'));
    this.prevSnap = null;
    this.currSnap = null;
    this.lastSnapReceivedAt = 0;
    this.clearLookupMaps();
  }

  private send(msg: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private handleMessage(msg: ServerToClientMessage): void {
    switch (msg.type) {
      case 'welcome':
        this.playerId = msg.playerId;
        this.callbacks.onWelcome?.(msg.playerId);
        break;
      case 'room_state':
        this.callbacks.onRoomState?.(msg.room);
        break;
      case 'room_error':
        this.callbacks.onRoomError?.(msg.message);
        break;
      case 'match_started':
        this.prevSnap = msg.snapshot;
        this.currSnap = msg.snapshot;
        this.lastSnapReceivedAt = performance.now();
        this.clearLookupMaps();
        this.callbacks.onMatchStarted?.(msg.snapshot);
        break;
      case 'world_snapshot': {
        const now = performance.now();
        if (this.lastSnapReceivedAt > 0) {
          const dt = now - this.lastSnapReceivedAt;
          if (dt > 10 && dt < 160) {
            this.snapIntervalMs = this.snapIntervalMs * 0.8 + dt * 0.2;
          }
        }
        this.prevSnap = this.currSnap ?? msg.snapshot;
        this.currSnap = msg.snapshot;
        this.lastSnapReceivedAt = now;
        this.callbacks.onWorldSnapshot?.(msg.snapshot, msg.events);
        break;
      }
      case 'aim_broadcast':
        if (this.currSnap) {
          this.currSnap = { ...this.currSnap, aim: msg.aim };
        }
        this.callbacks.onAimBroadcast?.(msg.aim);
        break;
      case 'room_closed':
        this.callbacks.onRoomClosed?.(msg.reason);
        break;
    }
  }

  /**
   * Produces a 120fps-interpolated WorldSnapshot between the last two server snapshots
   * using reusable lookup Maps, O(1) angle wrapping, and portal-warp snap protection.
   */
  public getInterpolatedSnapshot(
    nowMs: number = performance.now(),
    localAimOverride: AimPreview | null = null
  ): WorldSnapshot | null {
    if (!this.currSnap) return null;
    if (!this.prevSnap || this.prevSnap === this.currSnap) {
      return localAimOverride ? { ...this.currSnap, aim: localAimOverride } : this.currSnap;
    }

    const effectiveNow = Number.isFinite(nowMs) ? nowMs : performance.now();
    const alpha = Math.max(
      0,
      Math.min(1, (effectiveNow - this.lastSnapReceivedAt) / Math.max(16, this.snapIntervalMs))
    );
    if (alpha >= 0.999) {
      return localAimOverride ? { ...this.currSnap, aim: localAimOverride } : this.currSnap;
    }

    this.ensurePrevMapsIndexed(this.prevSnap);

    const blocks = this.currSnap.blocks.map((b) => {
      const p = this.prevBlocksMap.get(b.id);
      if (!p) return b;
      return {
        ...b,
        x: p.x + (b.x - p.x) * alpha,
        y: p.y + (b.y - p.y) * alpha,
        angle: lerpAngle(p.angle, b.angle, alpha),
      };
    });

    const debris = (this.currSnap.debris ?? []).map((d) => {
      const p = this.prevDebrisMap.get(d.id);
      if (!p) return d;
      return {
        ...d,
        x: p.x + (d.x - p.x) * alpha,
        y: p.y + (d.y - p.y) * alpha,
        angle: lerpAngle(p.angle, d.angle, alpha),
        alpha: p.alpha + (d.alpha - p.alpha) * alpha,
      };
    });

    const neighbors = this.currSnap.neighbors.map((n) => {
      const p = this.prevNeighborsMap.get(n.id);
      if (!p) return n;
      const dx = n.x - p.x;
      const dy = n.y - p.y;
      // Snap instead of sliding through walls when a neighbor uses tactical Room-Hop
      if (dx * dx + dy * dy > NEIGHBOR_HOP_SNAP_DIST_SQ) {
        return n;
      }
      return {
        ...n,
        x: p.x + dx * alpha,
        y: p.y + dy * alpha,
        angle: lerpAngle(p.angle, n.angle, alpha),
        squash: (p.squash ?? 0) + ((n.squash ?? 0) - (p.squash ?? 0)) * alpha,
      };
    });

    const projectiles = this.currSnap.projectiles.map((pr) => {
      const p = this.prevProjectilesMap.get(pr.id);
      if (!p) return pr;
      const dx = pr.x - p.x;
      const dy = pr.y - p.y;
      // Snap instead of stretching across the arena when a projectile teleports through a warp portal (>250px)
      if (dx * dx + dy * dy > PORTAL_SNAP_DIST_SQ) {
        return pr;
      }
      return {
        ...pr,
        x: p.x + dx * alpha,
        y: p.y + dy * alpha,
        angle: lerpAngle(p.angle, pr.angle, alpha),
      };
    });

    const shockwaves = (this.currSnap.shockwaves ?? []).map((sw) => {
      const p = this.prevShockwavesMap.get(sw.id);
      if (!p) return sw;
      return {
        ...sw,
        radius: p.radius + (sw.radius - p.radius) * alpha,
      };
    });

    const skySurprises = (this.currSnap.skySurprises ?? []).map((s) => {
      const p = this.prevSkyMap.get(s.id);
      if (!p) return s;
      return {
        ...s,
        x: p.x + (s.x - p.x) * alpha,
        y: p.y + (s.y - p.y) * alpha,
      };
    });

    const currShields = this.currSnap.trampolineShields;
    const trampolineShields = currShields
      ? currShields.map((sh) => {
          const p = this.prevShieldsMap.get(sh.id);
          if (!p) return sh;
          return {
            ...sh,
            x: p.x + (sh.x - p.x) * alpha,
            y: p.y + (sh.y - p.y) * alpha,
            phase: p.phase + (sh.phase - p.phase) * alpha,
            flashTimer: p.flashTimer + (sh.flashTimer - p.flashTimer) * alpha,
          };
        })
      : undefined;

    return {
      ...this.currSnap,
      blocks,
      debris,
      neighbors,
      projectiles,
      shockwaves,
      skySurprises,
      trampolineShields,
      aim: localAimOverride ?? this.currSnap.aim,
    };
  }

  public createRoom(
    name: string,
    mirrorMode?: boolean,
    enabledMaps?: TemplateMapId[],
    worldMode?: WorldMode,
    worldSeed?: string,
    rules?: Partial<MatchRulesConfig>
  ): void {
    this.send({ type: 'create_room', name, mirrorMode, enabledMaps, worldMode, worldSeed, rules });
  }

  public joinRoom(code: string, name: string): void {
    this.send({ type: 'join_room', code: code.trim().toUpperCase(), name });
  }

  public switchTeam(team: TeamId): void {
    this.send({ type: 'switch_team', team });
  }

  public toggleBots(fillWithBots: boolean): void {
    this.send({ type: 'toggle_bots', fillWithBots });
  }

  public updateMapSettings(
    mirrorMode: boolean,
    enabledMaps: TemplateMapId[],
    worldMode: WorldMode,
    worldSeed: string,
    rules?: Partial<MatchRulesConfig>
  ): void {
    this.send({ type: 'update_map_settings', mirrorMode, enabledMaps, worldMode, worldSeed, rules });
  }

  public startMatch(): void {
    this.send({ type: 'start_match' });
  }

  public rematch(): void {
    this.send({ type: 'rematch' });
  }

  public leaveRoom(): void {
    this.send({ type: 'leave_room' });
    this.prevSnap = null;
    this.currSnap = null;
    this.lastSnapReceivedAt = 0;
    this.clearLookupMaps();
  }

  public selectWeapon(weapon: WeaponId): void {
    this.send({ type: 'select_weapon', weapon });
  }

  public selectNeighbor(neighborId: string): void {
    this.send({ type: 'select_neighbor', neighborId });
  }

  public sendAim(aim: AimPreview | null): void {
    this.send({ type: 'aim_update', aim });
  }

  public fireShot(pull: Vec2, weapon: WeaponId): void {
    this.send({ type: 'fire_shot', pull, weapon });
  }

  public triggerAbility(targetWorld?: Vec2): void {
    if (targetWorld) {
      this.send({ type: 'trigger_ability', targetWorld });
    } else {
      this.send({ type: 'trigger_ability' });
    }
  }

  public roomHop(spotIndex?: number): void {
    if (typeof spotIndex === 'number' && Number.isInteger(spotIndex) && spotIndex >= 0) {
      this.send({ type: 'room_hop', spotIndex });
    } else {
      this.send({ type: 'room_hop' });
    }
  }

  public brace(): void {
    this.send({ type: 'brace' });
  }
}
