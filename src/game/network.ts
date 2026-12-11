import type {
  AimPreview,
  ClientToServerMessage,
  RoomState,
  ServerToClientMessage,
  SimEvent,
  TeamId,
  TemplateMapId,
  Vec2,
  WeaponId,
  WorldMode,
  WorldSnapshot,
} from './types';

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

/**
 * Real-time WebSocket client for browser-to-browser multiplayer rooms (no main screen required).
 * Uses snapshot interpolation so 30Hz authoritative server updates render at silky 120fps+.
 */
export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: NetworkCallbacks;
  private playerId: string | null = null;
  private reconnectTimer: number | null = null;
  private shouldStayConnected = false;

  // Snapshot interpolation buffer
  private prevSnap: WorldSnapshot | null = null;
  private currSnap: WorldSnapshot | null = null;
  private lastSnapReceivedAt = 0;
  private snapIntervalMs = 34;

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
  }

  public getPlayerId(): string | null {
    return this.playerId;
  }

  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public connect(): Promise<void> {
    this.shouldStayConnected = true;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      this.ws = ws;

      let settled = false;
      ws.onopen = () => {
        this.callbacks.onConnectionChange?.(true);
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          reject(new Error('Could not connect to multiplayer server.'));
        }
      };

      ws.onclose = () => {
        this.callbacks.onConnectionChange?.(false);
        this.ws = null;
        if (this.shouldStayConnected) {
          this.reconnectTimer = window.setTimeout(() => {
            this.connect().catch(() => {});
          }, 1800);
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as ServerToClientMessage;
          this.handleMessage(msg);
        } catch {
          // Ignore malformed packet
        }
      };
    });
  }

  public disconnect(): void {
    this.shouldStayConnected = false;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.prevSnap = null;
    this.currSnap = null;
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
   * Produces a 120fps-interpolated WorldSnapshot between the last two server snapshots.
   */
  public getInterpolatedSnapshot(nowMs: number, localAimOverride: AimPreview | null): WorldSnapshot | null {
    if (!this.currSnap) return null;
    if (!this.prevSnap) {
      return localAimOverride ? { ...this.currSnap, aim: localAimOverride } : this.currSnap;
    }

    const alpha = Math.max(0, Math.min(1, (nowMs - this.lastSnapReceivedAt) / Math.max(16, this.snapIntervalMs)));
    const prevBlocks = new Map(this.prevSnap.blocks.map((b) => [b.id, b]));
    const prevDebris = new Map((this.prevSnap.debris ?? []).map((d) => [d.id, d]));
    const prevNbrs = new Map(this.prevSnap.neighbors.map((n) => [n.id, n]));
    const prevProjs = new Map(this.prevSnap.projectiles.map((p) => [p.id, p]));
    const prevWaves = new Map((this.prevSnap.shockwaves ?? []).map((w) => [w.id, w]));
    const prevSky = new Map((this.prevSnap.skySurprises ?? []).map((s) => [s.id, s]));

    const lerpAngle = (a: number, b: number, t: number) => {
      let d = b - a;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return a + d * t;
    };

    const blocks = this.currSnap.blocks.map((b) => {
      const p = prevBlocks.get(b.id);
      if (!p) return b;
      return {
        ...b,
        x: p.x + (b.x - p.x) * alpha,
        y: p.y + (b.y - p.y) * alpha,
        angle: lerpAngle(p.angle, b.angle, alpha),
      };
    });

    const debris = (this.currSnap.debris ?? []).map((d) => {
      const p = prevDebris.get(d.id);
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
      const p = prevNbrs.get(n.id);
      if (!p) return n;
      return {
        ...n,
        x: p.x + (n.x - p.x) * alpha,
        y: p.y + (n.y - p.y) * alpha,
        angle: lerpAngle(p.angle, n.angle, alpha),
        squash: (p.squash ?? 0) + ((n.squash ?? 0) - (p.squash ?? 0)) * alpha,
      };
    });

    const projectiles = this.currSnap.projectiles.map((pr) => {
      const p = prevProjs.get(pr.id);
      if (!p) return pr;
      return {
        ...pr,
        x: p.x + (pr.x - p.x) * alpha,
        y: p.y + (pr.y - p.y) * alpha,
        angle: lerpAngle(p.angle, pr.angle, alpha),
      };
    });

    const shockwaves = (this.currSnap.shockwaves ?? []).map((sw) => {
      const p = prevWaves.get(sw.id);
      if (!p) return sw;
      return {
        ...sw,
        radius: p.radius + (sw.radius - p.radius) * alpha,
      };
    });

    const skySurprises = (this.currSnap.skySurprises ?? []).map((s) => {
      const p = prevSky.get(s.id);
      if (!p) return s;
      return {
        ...s,
        x: p.x + (s.x - p.x) * alpha,
        y: p.y + (s.y - p.y) * alpha,
      };
    });

    return {
      ...this.currSnap,
      blocks,
      debris,
      neighbors,
      projectiles,
      shockwaves,
      skySurprises,
      aim: localAimOverride ?? this.currSnap.aim,
    };
  }

  public createRoom(
    name: string,
    mirrorMode?: boolean,
    enabledMaps?: TemplateMapId[],
    worldMode?: WorldMode,
    worldSeed?: string
  ): void {
    this.send({ type: 'create_room', name, mirrorMode, enabledMaps, worldMode, worldSeed });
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
    worldSeed: string
  ): void {
    this.send({ type: 'update_map_settings', mirrorMode, enabledMaps, worldMode, worldSeed });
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
  }

  public selectWeapon(weapon: WeaponId): void {
    this.send({ type: 'select_weapon', weapon });
  }

  public sendAim(aim: AimPreview | null): void {
    this.send({ type: 'aim_update', aim });
  }

  public fireShot(pull: Vec2, weapon: WeaponId): void {
    this.send({ type: 'fire_shot', pull, weapon });
  }

  public triggerAbility(): void {
    this.send({ type: 'trigger_ability' });
  }
}
