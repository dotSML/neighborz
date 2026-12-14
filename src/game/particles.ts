import { GROUND_Y } from './constants.ts';
import type { ProjectileState, SimEvent, TeamId } from './types.ts';

export interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  vAngle: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'circle' | 'shard' | 'spark' | 'smoke' | 'feather';
  gravity: number;
}

export interface RingSlot {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface CalloutSlot {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  priority: number;
  scale: number;
}

export interface FlashSlot {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  coreColor: string;
  rimColor: string;
}

export interface BoltSlot {
  active: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
  seed: number;
}

export interface SpeechBubbleSlot {
  active: boolean;
  neighborId?: string;
  x: number;
  y: number;
  text: string;
  team?: TeamId;
  color: string;
  life: number;
  maxLife: number;
}

/**
 * Zero-GC pre-allocated visual FX pool for smooth 120fps rendering.
 */
export class ParticlePool {
  public readonly particles: ParticleSlot[];
  public readonly rings: RingSlot[];
  public readonly callouts: CalloutSlot[];
  public readonly bolts: BoltSlot[];
  public readonly flashes: FlashSlot[];
  public readonly speechBubbles: SpeechBubbleSlot[];
  private pCursor = 0;
  private rCursor = 0;
  private cCursor = 0;
  private bCursor = 0;
  private fCursor = 0;
  private sbCursor = 0;
  private trailAccum = 0;
  private trailTick = 0;

  constructor(
    maxParticles = 900,
    maxRings = 48,
    maxCallouts = 40,
    maxBolts = 24,
    maxFlashes = 20,
    maxSpeechBubbles = 3
  ) {
    const safeP = Math.max(maxParticles, 900);
    const safeR = Math.max(maxRings, 48);
    const safeC = Math.max(maxCallouts, 40);
    const safeB = Math.max(maxBolts, 24);
    const safeF = Math.max(maxFlashes, 20);
    const safeSB = Math.max(1, Math.min(3, Math.round(maxSpeechBubbles)));
    this.particles = Array.from({ length: safeP }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      angle: 0,
      vAngle: 0,
      life: 0,
      maxLife: 1,
      color: '#ffffff',
      shape: 'circle',
      gravity: 400,
    }));

    this.rings = Array.from({ length: safeR }, () => ({
      active: false,
      x: 0,
      y: 0,
      radius: 10,
      maxRadius: 100,
      life: 0,
      maxLife: 0.35,
      color: '#f59e0b',
    }));

    this.callouts = Array.from({ length: safeC }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -55,
      text: '',
      color: '#ffffff',
      life: 0,
      maxLife: 1.0,
      priority: 0,
      scale: 1,
    }));

    this.bolts = Array.from({ length: safeB }, () => ({
      active: false,
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 0,
      color: '#38bdf8',
      life: 0,
      maxLife: 0.35,
      seed: 1,
    }));

    this.flashes = Array.from({ length: safeF }, () => ({
      active: false,
      x: 0,
      y: 0,
      radius: 80,
      life: 0,
      maxLife: 0.1,
      coreColor: '#ffffff',
      rimColor: '#fb923c',
    }));

    this.speechBubbles = Array.from({ length: safeSB }, () => ({
      active: false,
      neighborId: undefined,
      x: 0,
      y: 0,
      text: '',
      team: undefined,
      color: '#fff8eb',
      life: 0,
      maxLife: 1.35,
    }));
  }

  public clear(): void {
    for (const p of this.particles) p.active = false;
    for (const r of this.rings) r.active = false;
    for (const c of this.callouts) c.active = false;
    for (const b of this.bolts) b.active = false;
    for (const f of this.flashes) f.active = false;
    for (const sb of this.speechBubbles) sb.active = false;
    this.trailAccum = 0;
  }

  public spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string,
    shape: ParticleSlot['shape'],
    gravity = 520
  ): void {
    const slot = this.particles[this.pCursor];
    this.pCursor = (this.pCursor + 1) % this.particles.length;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.size = size;
    slot.angle = Math.random() * Math.PI * 2;
    slot.vAngle = (Math.random() - 0.5) * 12;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.color = color;
    slot.shape = shape;
    slot.gravity = gravity;
  }

  public spawnRing(x: number, y: number, maxRadius: number, maxLife: number, color: string): void {
    const slot = this.rings[this.rCursor];
    this.rCursor = (this.rCursor + 1) % this.rings.length;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.radius = 12;
    slot.maxRadius = maxRadius;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.color = color;
  }

  public spawnCallout(
    x: number,
    y: number,
    text: string,
    color: string,
    maxLife = 1.05,
    priority = 0,
    scale = 1
  ): void {
    // Stagger vertically when overlapping another active callout so multi-hit numbers stay crisp!
    let targetY = y;
    for (let attempt = 0; attempt < 4; attempt++) {
      let clash = false;
      for (let i = 0; i < this.callouts.length; i++) {
        const other = this.callouts[i];
        if (!other.active) continue;
        if (Math.abs(other.x - x) < 76 && Math.abs(other.y - targetY) < 34) {
          clash = true;
          break;
        }
      }
      if (!clash) break;
      targetY -= 32;
    }

    // Prefer an inactive slot, otherwise overwrite lowest-priority/oldest slot (never clobbering active KO/victory callouts!)
    let chosenIdx = -1;
    for (let i = 0; i < this.callouts.length; i++) {
      const idx = (this.cCursor + i) % this.callouts.length;
      if (!this.callouts[idx].active) {
        chosenIdx = idx;
        break;
      }
    }
    if (chosenIdx === -1) {
      let bestScore = Infinity;
      for (let i = 0; i < this.callouts.length; i++) {
        const idx = (this.cCursor + i) % this.callouts.length;
        const c = this.callouts[idx];
        const score = c.priority * 10 + c.life;
        if (score < bestScore && c.priority <= priority) {
          bestScore = score;
          chosenIdx = idx;
        }
      }
      if (chosenIdx === -1) {
        chosenIdx = this.cCursor;
      }
    }
    this.cCursor = (chosenIdx + 1) % this.callouts.length;
    const slot = this.callouts[chosenIdx];
    slot.active = true;
    slot.x = x;
    slot.y = targetY;
    slot.vy = priority >= 2 ? -48 : -60;
    slot.text = text;
    slot.color = color;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.priority = priority;
    slot.scale = scale;
  }

  public spawnFlash(
    x: number,
    y: number,
    radius: number,
    maxLife = 0.1,
    coreColor = '#ffffff',
    rimColor = '#fb923c'
  ): void {
    const slot = this.flashes[this.fCursor];
    this.fCursor = (this.fCursor + 1) % this.flashes.length;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.radius = radius;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.coreColor = coreColor;
    slot.rimColor = rimColor;
  }

  public spawnBolt(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    maxLife = 0.32
  ): void {
    const slot = this.bolts[this.bCursor];
    this.bCursor = (this.bCursor + 1) % this.bolts.length;
    slot.active = true;
    slot.x1 = x1;
    slot.y1 = y1;
    slot.x2 = x2;
    slot.y2 = y2;
    slot.color = color;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.seed = Math.random() * 1000;
  }

  public spawnSpeechBubble(
    x: number,
    y: number,
    text: string,
    opts?: { neighborId?: string; team?: TeamId; color?: string; maxLife?: number }
  ): void {
    const trimmed = text.trim();
    if (!trimmed) return;
    const maxLife = opts?.maxLife ?? 1.35;
    let chosenIdx = -1;

    // Update existing bubble on the same neighbor so one character never stacks overlapping bubbles
    if (opts?.neighborId) {
      for (let i = 0; i < this.speechBubbles.length; i++) {
        const s = this.speechBubbles[i];
        if (s.active && s.neighborId === opts.neighborId) {
          chosenIdx = i;
          break;
        }
      }
    }
    if (chosenIdx === -1) {
      for (let i = 0; i < this.speechBubbles.length; i++) {
        const idx = (this.sbCursor + i) % this.speechBubbles.length;
        if (!this.speechBubbles[idx].active) {
          chosenIdx = idx;
          break;
        }
      }
    }
    if (chosenIdx === -1) {
      // Overwrite oldest (lowest remaining life) bubble
      let lowestLife = Infinity;
      for (let i = 0; i < this.speechBubbles.length; i++) {
        if (this.speechBubbles[i].life < lowestLife) {
          lowestLife = this.speechBubbles[i].life;
          chosenIdx = i;
        }
      }
      if (chosenIdx === -1) chosenIdx = this.sbCursor;
    }

    this.sbCursor = (chosenIdx + 1) % this.speechBubbles.length;
    const slot = this.speechBubbles[chosenIdx];
    slot.active = true;
    slot.neighborId = opts?.neighborId;
    slot.x = x;
    slot.y = y;
    slot.text = trimmed;
    slot.team = opts?.team;
    slot.color = opts?.color ?? '#fff8eb';
    slot.life = maxLife;
    slot.maxLife = maxLife;
  }

  public emitFromEvent(evt: SimEvent): void {
    if (evt.type === 'speech_bark') {
      if (evt.text) {
        this.spawnSpeechBubble(evt.x, evt.y, evt.text, {
          neighborId: evt.neighborId,
          team: evt.team,
          color: evt.color ?? '#fff8eb',
          maxLife: 1.35,
        });
      }
      return;
    }

    if (evt.text && evt.type !== 'impact_clack') {
      const isHigh =
        evt.type === 'ko' ||
        evt.type === 'victory' ||
        evt.type === 'hype_ready' ||
        evt.type === 'last_stand' ||
        evt.type === 'trick_shot' ||
        evt.type === 'volcano_erupt';
      const isMed =
        evt.type === 'wmd_unlock' ||
        evt.type === 'anomaly_start' ||
        evt.type === 'storm_strike' ||
        evt.type === 'supply_drop' ||
        evt.type === 'neighbor_glass_crash';
      const highScale =
        evt.type === 'hype_ready' || evt.type === 'last_stand'
          ? 1.42
          : evt.type === 'trick_shot' || evt.type === 'volcano_erupt'
            ? 1.34
            : 1.28;
      this.spawnCallout(
        evt.x,
        evt.y,
        evt.text,
        evt.color ?? '#ffffff',
        isHigh ? 1.55 : isMed ? 1.25 : 1.02,
        isHigh ? 2 : isMed ? 1 : 0,
        isHigh ? highScale : isMed ? 1.14 : 1.0
      );
    }

    switch (evt.type) {
      case 'explosion': {
        const r = evt.radius ?? 120;
        const isCow = evt.weapon === 'cow';
        const isBird = evt.weapon === 'bird';
        const isFirework = evt.weapon === 'firework';
        const isBanana = evt.weapon === 'banana';
        const isHoly = evt.weapon === 'holy';
        const isDonkey = evt.weapon === 'donkey';

        const outerColor = isHoly
          ? '#fef08a'
          : isFirework
            ? '#f472b6'
            : isBanana
              ? '#fde047'
              : isDonkey
                ? '#e2e8f0'
                : isCow
                  ? '#ffffff'
                  : '#ffedd5';
        const innerColor = isHoly
          ? '#f59e0b'
          : isFirework
            ? '#38bdf8'
            : isBanana
              ? '#facc15'
              : isDonkey
                ? '#64748b'
                : isCow
                  ? '#f59e0b'
                  : '#f97316';

        this.spawnRing(evt.x, evt.y, r * 1.22, isHoly ? 0.5 : 0.36, outerColor);
        this.spawnRing(evt.x, evt.y, r * 0.85, isHoly ? 0.36 : 0.25, innerColor);
        this.spawnFlash(
          evt.x,
          evt.y,
          r * (isHoly ? 1.38 : 1.05),
          isHoly ? 0.16 : 0.1,
          '#ffffff',
          innerColor
        );
        if (isHoly) {
          this.spawnRing(evt.x, evt.y, r * 1.48, 0.58, '#ffffff');
        }

        const count = isHoly ? 40 : isFirework ? 34 : 28;
        const fwPalette = ['#ec4899', '#facc15', '#38bdf8', '#34d399', '#f97316', '#a855f7'];
        for (let i = 0; i < count; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = (isHoly ? 180 : 130) + Math.random() * (isHoly ? 420 : 350);
          const isSmoke = !isFirework && i >= Math.floor(count * 0.62);
          const shape = isBird && i < 12 ? 'feather' : isDonkey && i < 16 ? 'shard' : isSmoke ? 'smoke' : 'spark';
          const color = isSmoke
            ? isCow || isHoly
              ? '#fef9c3'
              : isDonkey
                ? '#94a3b8'
                : '#475569'
            : isFirework
              ? fwPalette[i % fwPalette.length]
              : isHoly
                ? i % 2 === 0
                  ? '#fef08a'
                  : '#f59e0b'
                : isBanana
                  ? i % 2 === 0
                    ? '#fde047'
                    : '#ffffff'
                  : isDonkey
                    ? i % 2 === 0
                      ? '#cbd5e1'
                      : '#64748b'
                    : isCow
                      ? i % 3 === 0
                        ? '#ffffff'
                        : i % 3 === 1
                          ? '#facc15'
                          : '#ef4444'
                      : isBird
                        ? i % 2 === 0
                          ? '#f8fafc'
                          : '#38bdf8'
                        : i % 2 === 0
                          ? '#facc15'
                          : '#ef4444';

          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 95,
            isSmoke ? 12 + Math.random() * 14 : 5 + Math.random() * 6,
            isSmoke ? 0.65 + Math.random() * 0.4 : 0.38 + Math.random() * 0.3,
            color,
            shape,
            isSmoke ? -70 : shape === 'feather' ? 130 : isDonkey ? 680 : 460
          );
        }
        break;
      }
      case 'hallelujah': {
        this.spawnRing(evt.x, evt.y, 140, 0.75, '#fef08a');
        this.spawnRing(evt.x, evt.y, 90, 0.5, '#f59e0b');
        for (let i = 0; i < 20; i++) {
          const a = (Math.PI * 2 * i) / 20;
          const sp = 50 + Math.random() * 110;
          this.spawnParticle(
            evt.x + Math.cos(a) * 16,
            evt.y + Math.sin(a) * 16,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 80,
            5 + Math.random() * 4,
            0.85,
            i % 2 === 0 ? '#fef08a' : '#ffffff',
            'spark',
            -40
          );
        }
        break;
      }
      case 'donkey_call': {
        this.spawnRing(evt.x, evt.y, 130, 0.45, '#e2e8f0');
        break;
      }
      case 'donkey_smash': {
        this.spawnRing(evt.x, evt.y, 128, 0.32, '#cbd5e1');
        this.spawnFlash(evt.x, evt.y, 118, 0.11, '#ffffff', '#94a3b8');
        for (let i = 0; i < 18; i++) {
          const a = -Math.PI * Math.random();
          const sp = 120 + Math.random() * 260;
          this.spawnParticle(
            evt.x + (Math.random() - 0.5) * 44,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 60,
            6 + Math.random() * 6,
            0.55 + Math.random() * 0.25,
            i % 2 === 0 ? '#94a3b8' : '#475569',
            'shard',
            740
          );
        }
        break;
      }
      case 'banana_split': {
        this.spawnRing(evt.x, evt.y, 110, 0.3, '#fde047');
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 90 + Math.random() * 210;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 60,
            5 + Math.random() * 4,
            0.45,
            '#facc15',
            'spark',
            380
          );
        }
        break;
      }
      case 'shatter': {
        for (let i = 0; i < 16; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 90 + Math.random() * 240;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 80,
            5 + Math.random() * 6,
            0.5 + Math.random() * 0.35,
            i % 2 === 0 ? '#bae6fd' : '#e0f2fe',
            'shard',
            620
          );
        }
        break;
      }
      case 'glass_cleave': {
        // High-speed directional cone of glinting glass shards bursting inward along projectile path!
        const baseAngle = Math.atan2(evt.vy ?? 0, evt.vx ?? 1);
        this.spawnRing(evt.x, evt.y, 56, 0.22, '#7dd3fc');
        for (let i = 0; i < 20; i++) {
          const spread = (Math.random() - 0.5) * 1.15;
          const a = baseAngle + spread;
          const sp = 175 + Math.random() * 290;
          this.spawnParticle(
            evt.x + (Math.random() - 0.5) * 10,
            evt.y + (Math.random() - 0.5) * 18,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 45,
            4.5 + Math.random() * 5.5,
            0.58 + Math.random() * 0.38,
            i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#7dd3fc' : '#bae6fd',
            'shard',
            640
          );
        }
        break;
      }
      case 'beam_snap': {
        // Visceral splintering burst & mortar puff at the structural fracture kerf!
        this.spawnRing(evt.x, evt.y, 48, 0.18, '#fbbf24');
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * Math.PI * 2;
          const isDust = i >= 10;
          const sp = isDust ? 35 + Math.random() * 75 : 95 + Math.random() * 210;
          this.spawnParticle(
            evt.x + (Math.random() - 0.5) * 12,
            evt.y + (Math.random() - 0.5) * 12,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 65,
            isDust ? 9 + Math.random() * 6 : 5 + Math.random() * 5,
            isDust ? 0.45 + Math.random() * 0.25 : 0.55 + Math.random() * 0.3,
            isDust ? '#e2e8f0' : i % 2 === 0 ? '#d49456' : '#8c5322',
            isDust ? 'smoke' : 'shard',
            isDust ? -35 : 680
          );
        }
        break;
      }
      case 'joint_snap': {
        // Subtle mortar/nail seam pop when cantilevered masonry or carpentry tears loose
        for (let i = 0; i < 6; i++) {
          const a = Math.random() * Math.PI * 2;
          const isSmoke = i >= 4;
          const sp = 35 + Math.random() * 95;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 35,
            isSmoke ? 6 + Math.random() * 4 : 3.5 + Math.random() * 3,
            0.35 + Math.random() * 0.2,
            isSmoke ? '#cbd5e1' : '#d49456',
            isSmoke ? 'smoke' : 'shard',
            isSmoke ? -25 : 580
          );
        }
        break;
      }
      case 'structural_creak': {
        // Cantilever beam groaning & snapping under collapsing roof load
        this.spawnRing(evt.x, evt.y, 44, 0.22, '#f59e0b');
        for (let i = 0; i < 10; i++) {
          const a = Math.random() * Math.PI * 2;
          const isDust = i >= 5;
          const sp = 40 + Math.random() * 130;
          this.spawnParticle(
            evt.x + (Math.random() - 0.5) * 18,
            evt.y + (Math.random() - 0.5) * 10,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 30,
            isDust ? 9 + Math.random() * 6 : 4.5 + Math.random() * 3.5,
            0.48 + Math.random() * 0.25,
            isDust ? '#e2e8f0' : '#b45309',
            isDust ? 'smoke' : 'shard',
            isDust ? -20 : 620
          );
        }
        break;
      }
      case 'tnt_ignite': {
        // Frantic hot yellow/orange spark fountain on sizzling TNT chain-reaction barrel!
        this.spawnRing(evt.x, evt.y, 38, 0.14, '#fef08a');
        for (let i = 0; i < 12; i++) {
          const a = -Math.PI * 0.9 + Math.random() * Math.PI * 0.8;
          const sp = 90 + Math.random() * 190;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 45,
            3.5 + Math.random() * 3,
            0.22 + Math.random() * 0.14,
            i % 2 === 0 ? '#fef08a' : '#f97316',
            'spark',
            440
          );
        }
        break;
      }
      case 'impact_clack': {
        // Crisp contact dust & splinters where tumbling structural beams slam together
        const count = Math.round(5 + (evt.intensity ?? 0.6) * 5);
        for (let i = 0; i < count; i++) {
          const a = Math.random() * Math.PI * 2;
          const isDust = i >= Math.ceil(count * 0.55);
          const sp = 35 + Math.random() * 115;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 30,
            isDust ? 8 + Math.random() * 5 : 3.5 + Math.random() * 2.5,
            0.34 + Math.random() * 0.22,
            isDust ? '#e2e8f0' : '#d49456',
            isDust ? 'smoke' : 'shard',
            isDust ? -25 : 540
          );
        }
        break;
      }
      case 'debris_dust': {
        // Billowing horizontal lawn/street dust cloud when collapsing stories slam the ground!
        const intensity = Math.min(1.5, evt.intensity ?? 0.8);
        const count = Math.round(8 + intensity * 8);
        for (let i = 0; i < count; i++) {
          const side = i % 2 === 0 ? 1 : -1;
          const vx = side * (55 + Math.random() * 175 * intensity);
          const vy = -(22 + Math.random() * 75 * intensity);
          this.spawnParticle(
            evt.x + (Math.random() - 0.5) * 28,
            evt.y - Math.random() * 6,
            vx,
            vy,
            10 + Math.random() * 10 * intensity,
            0.55 + Math.random() * 0.38,
            i % 3 === 0 ? '#cbd5e1' : '#d6c7b2',
            'smoke',
            -38
          );
        }
        break;
      }
      case 'wood_break': {
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 80 + Math.random() * 220;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 70,
            6 + Math.random() * 6,
            0.55 + Math.random() * 0.3,
            i % 2 === 0 ? '#d49456' : '#8c5322',
            'shard',
            640
          );
        }
        break;
      }
      case 'brick_break': {
        for (let i = 0; i < 16; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 85 + Math.random() * 220;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 80,
            6 + Math.random() * 7,
            0.6 + Math.random() * 0.35,
            i % 3 === 0 ? '#9ca3af' : '#b85343',
            'shard',
            720
          );
        }
        break;
      }
      case 'squawk': {
        this.spawnRing(evt.x, evt.y, 68, 0.25, '#38bdf8');
        for (let i = 0; i < 12; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 60 + Math.random() * 140;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            6 + Math.random() * 4,
            0.65 + Math.random() * 0.3,
            i % 2 === 0 ? '#f8fafc' : '#94a3b8',
            'feather',
            120
          );
        }
        break;
      }
      case 'rocket': {
        this.spawnRing(evt.x, evt.y, 64, 0.22, '#34d399');
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 70 + Math.random() * 180;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            6 + Math.random() * 5,
            0.35 + Math.random() * 0.25,
            i % 2 === 0 ? '#f97316' : '#fde047',
            'spark',
            100
          );
        }
        break;
      }
      case 'sniper_fire':
      case 'sniper_pierce': {
        const baseAngle = Math.atan2(evt.vy ?? 0, evt.vx ?? 1);
        this.spawnRing(evt.x, evt.y, 68, 0.2, '#f87171');
        this.spawnFlash(evt.x, evt.y, evt.type === 'sniper_fire' ? 58 : 42, 0.08, '#ffffff', '#f87171');
        for (let i = 0; i < 14; i++) {
          const a = baseAngle + (Math.random() - 0.5) * 0.7;
          const sp = 180 + Math.random() * 310;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            4.5 + Math.random() * 3.5,
            0.3 + Math.random() * 0.18,
            i % 2 === 0 ? '#fca5a5' : '#fef08a',
            'spark',
            60
          );
        }
        if (evt.type === 'sniper_fire') {
          // Eject spinning golden brass shell casing backward!
          const backDir = (evt.vx ?? 1) >= 0 ? -1 : 1;
          this.spawnParticle(
            evt.x + backDir * 8,
            evt.y - 4,
            backDir * (85 + Math.random() * 45),
            -155 - Math.random() * 45,
            4.2,
            0.78,
            '#facc15',
            'shard',
            660
          );
        }
        break;
      }
      case 'boulder_crush': {
        this.spawnRing(evt.x, evt.y, 92, 0.28, '#cbd5e1');
        for (let i = 0; i < 16; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 90 + Math.random() * 220;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 60,
            6 + Math.random() * 5,
            0.5 + Math.random() * 0.25,
            i % 2 === 0 ? '#94a3b8' : '#64748b',
            'shard',
            680
          );
        }
        break;
      }
      case 'ko':
      case 'victory': {
        const colors = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#fde047'];
        const count = evt.type === 'victory' ? 42 : 18;
        for (let i = 0; i < count; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 110 + Math.random() * 280;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 120,
            6 + Math.random() * 5,
            0.9 + Math.random() * 0.5,
            colors[i % colors.length],
            'shard',
            360
          );
        }
        break;
      }
      case 'bounce':
      case 'moo': {
        for (let i = 0; i < 7; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 45 + Math.random() * 115;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 30,
            4 + Math.random() * 4,
            0.35 + Math.random() * 0.2,
            evt.type === 'moo' && i % 2 === 0 ? '#fef08a' : '#f8fafc',
            'smoke',
            80
          );
        }
        break;
      }
      case 'shot_fired': {
        const dir = evt.team === 'right' ? -1 : 1;
        const baseA = Math.atan2(evt.vy ?? -8, evt.vx ?? dir * 16);
        const w = evt.weapon ?? 'cow';
        if (w === 'sniper') {
          // Sniper has dedicated directional muzzle FX in sniper_fire; emit crisp supersonic ring only
          this.spawnRing(evt.x, evt.y, 44, 0.16, '#fca5a5');
        } else if (w === 'babzooka') {
          // Orange front ignition flare + smoky rear backblast plume!
          this.spawnFlash(evt.x, evt.y, 64, 0.09, '#fef08a', '#f97316');
          this.spawnRing(evt.x, evt.y, 58, 0.22, '#fb923c');
          for (let i = 0; i < 14; i++) {
            const isBack = i < 9;
            const a = isBack ? baseA + Math.PI + (Math.random() - 0.5) * 0.55 : baseA + (Math.random() - 0.5) * 0.4;
            const sp = isBack ? 110 + Math.random() * 180 : 140 + Math.random() * 140;
            this.spawnParticle(
              evt.x,
              evt.y,
              Math.cos(a) * sp,
              Math.sin(a) * sp - 10,
              isBack ? 7 + Math.random() * 6 : 4.5 + Math.random() * 3,
              isBack ? 0.45 + Math.random() * 0.22 : 0.24,
              isBack ? (i % 3 === 0 ? '#fb923c' : '#94a3b8') : '#fde047',
              isBack && i % 3 !== 0 ? 'smoke' : 'spark',
              isBack ? -35 : 80
            );
          }
        } else if (w === 'cannon') {
          // Black-powder blast puff + hot orange embers
          this.spawnFlash(evt.x, evt.y, 56, 0.085, '#fef08a', '#f59e0b');
          this.spawnRing(evt.x, evt.y, 54, 0.2, '#fb923c');
          for (let i = 0; i < 12; i++) {
            const a = baseA + (Math.random() - 0.5) * 0.85;
            const sp = 85 + Math.random() * 195;
            const isSmoke = i >= 6;
            this.spawnParticle(
              evt.x,
              evt.y,
              Math.cos(a) * sp,
              Math.sin(a) * sp - 18,
              isSmoke ? 8 + Math.random() * 6 : 4 + Math.random() * 3,
              isSmoke ? 0.48 + Math.random() * 0.2 : 0.28,
              isSmoke ? '#64748b' : i % 2 === 0 ? '#fde047' : '#f97316',
              isSmoke ? 'smoke' : 'spark',
              isSmoke ? -45 : 220
            );
          }
        } else if (w === 'boulder' || w === 'mole') {
          // Heavy dusty heave kick-up
          this.spawnRing(evt.x, evt.y, 52, 0.2, '#cbd5e1');
          for (let i = 0; i < 10; i++) {
            const a = baseA + (Math.random() - 0.5) * 1.1;
            const sp = 60 + Math.random() * 150;
            this.spawnParticle(
              evt.x,
              evt.y + 8,
              Math.cos(a) * sp,
              Math.sin(a) * sp - 30,
              i % 2 === 0 ? 7 + Math.random() * 4 : 4.5 + Math.random() * 3,
              0.42 + Math.random() * 0.2,
              i % 2 === 0 ? '#d6c7b2' : '#78716c',
              i % 2 === 0 ? 'smoke' : 'shard',
              i % 2 === 0 ? -20 : 540
            );
          }
        } else if (w === 'bird') {
          this.spawnRing(evt.x, evt.y, 44, 0.18, '#38bdf8');
          for (let i = 0; i < 9; i++) {
            const a = baseA + Math.PI + (Math.random() - 0.5) * 1.1;
            const sp = 55 + Math.random() * 120;
            this.spawnParticle(
              evt.x,
              evt.y,
              Math.cos(a) * sp,
              Math.sin(a) * sp - 20,
              5.5 + Math.random() * 3,
              0.55 + Math.random() * 0.25,
              i % 2 === 0 ? '#f8fafc' : '#7dd3fc',
              'feather',
              110
            );
          }
        } else if (w === 'firework' || w === 'holy' || w === 'magnet' || w === 'boomerang') {
          const accent =
            w === 'firework'
              ? '#ec4899'
              : w === 'holy'
                ? '#fef08a'
                : w === 'magnet'
                  ? '#a855f7'
                  : '#10b981';
          this.spawnRing(evt.x, evt.y, 48, 0.2, accent);
          for (let i = 0; i < 10; i++) {
            const a = baseA + (Math.random() - 0.5) * 1.0;
            const sp = 80 + Math.random() * 165;
            this.spawnParticle(
              evt.x,
              evt.y,
              Math.cos(a) * sp,
              Math.sin(a) * sp - 15,
              4.2 + Math.random() * 3,
              0.36 + Math.random() * 0.2,
              i % 2 === 0 ? accent : '#ffffff',
              'spark',
              60
            );
          }
        } else {
          // Snappy elastic pop + puff for Cow / Banana / Donkey Flare
          this.spawnRing(evt.x, evt.y, 42, 0.16, w === 'banana' ? '#fde047' : '#f8fafc');
          for (let i = 0; i < 8; i++) {
            const a = baseA + (Math.random() - 0.5) * 1.2;
            const sp = 55 + Math.random() * 125;
            this.spawnParticle(
              evt.x,
              evt.y,
              Math.cos(a) * sp,
              Math.sin(a) * sp - 25,
              5 + Math.random() * 4,
              0.36 + Math.random() * 0.2,
              w === 'banana' && i % 2 === 0 ? '#fef08a' : '#f8fafc',
              i < 4 ? 'spark' : 'smoke',
              i < 4 ? 140 : -20
            );
          }
        }
        break;
      }
      case 'mystery_box_pickup': {
        const ringColor = evt.color ?? '#facc15';
        this.spawnRing(evt.x, evt.y, 118, 0.36, ringColor);
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
          const sp = 110 + Math.random() * 230;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 75,
            5 + Math.random() * 4.5,
            0.52 + Math.random() * 0.34,
            i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? ringColor : '#fde047',
            i % 4 === 0 ? 'shard' : 'spark',
            260
          );
        }
        break;
      }
      case 'portal_warp': {
        const col = evt.color ?? '#06b6d4';
        this.spawnRing(evt.x, evt.y, 92, 0.34, '#f97316');
        const tx = evt.targetX ?? evt.x;
        const ty = evt.targetY ?? evt.y;
        this.spawnRing(tx, ty, 108, 0.38, col);
        if (evt.targetX !== undefined && evt.targetY !== undefined) {
          this.spawnBolt(evt.x, evt.y, tx, ty, col, 0.34);
        }
        for (let i = 0; i < 20; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 90 + Math.random() * 220;
          const isExit = i >= 10;
          this.spawnParticle(
            isExit ? tx : evt.x,
            isExit ? ty : evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            4.5 + Math.random() * 4,
            0.42 + Math.random() * 0.22,
            isExit ? col : '#fde047',
            'spark',
            40
          );
        }
        break;
      }
      case 'bumper_bounce': {
        const col = evt.color ?? '#ec4899';
        this.spawnRing(evt.x, evt.y, 114, 0.32, col);
        this.spawnRing(evt.x, evt.y, 76, 0.22, '#fef08a');
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          const sp = 140 + Math.random() * 210;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            5 + Math.random() * 4,
            0.38 + Math.random() * 0.2,
            i % 2 === 0 ? col : '#fef08a',
            'spark',
            180
          );
        }
        break;
      }
      case 'jetstream_boost': {
        const baseA = Math.atan2(evt.vy ?? 0, evt.vx ?? 1);
        this.spawnRing(evt.x, evt.y, 68, 0.22, '#38bdf8');
        for (let i = 0; i < 14; i++) {
          const a = baseA + Math.PI + (Math.random() - 0.5) * 0.7;
          const sp = 160 + Math.random() * 220;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            4.5 + Math.random() * 3.5,
            0.3 + Math.random() * 0.16,
            i % 2 === 0 ? '#bae6fd' : '#38bdf8',
            'spark',
            0
          );
        }
        break;
      }
      case 'balloon_pop':
      case 'firework_stash_burst': {
        const palette = ['#ec4899', '#facc15', '#38bdf8', '#22c55e', '#f97316', '#a855f7'];
        this.spawnRing(evt.x, evt.y, 126, 0.38, evt.color ?? '#facc15');
        for (let i = 0; i < 28; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 110 + Math.random() * 260;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 95,
            5 + Math.random() * 5,
            0.6 + Math.random() * 0.4,
            palette[i % palette.length],
            i % 2 === 0 ? 'shard' : 'spark',
            290
          );
        }
        break;
      }
      case 'wmd_unlock':
      case 'anomaly_start': {
        const col = evt.color ?? '#facc15';
        this.spawnRing(evt.x, evt.y, 165, 0.52, col);
        this.spawnRing(evt.x, evt.y, 108, 0.36, '#ffffff');
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          const sp = 95 + Math.random() * 220;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 60,
            5.5 + Math.random() * 4,
            0.65 + Math.random() * 0.3,
            i % 2 === 0 ? col : '#fef08a',
            'spark',
            60
          );
        }
        break;
      }
      case 'shield_grant':
      case 'shield_block': {
        this.spawnRing(evt.x, evt.y, evt.type === 'shield_grant' ? 88 : 66, 0.32, '#38bdf8');
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const sp = 65 + Math.random() * 145;
          this.spawnParticle(
            evt.x + Math.cos(a) * 14,
            evt.y + Math.sin(a) * 14,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 30,
            4.5 + Math.random() * 3,
            0.42 + Math.random() * 0.22,
            i % 2 === 0 ? '#7dd3fc' : '#ffffff',
            'spark',
            30
          );
        }
        break;
      }
      case 'bell_gong': {
        const r = evt.radius ?? 205;
        this.spawnRing(evt.x, evt.y, r * 1.1, 0.58, '#facc15');
        this.spawnRing(evt.x, evt.y, r * 0.72, 0.4, '#fef08a');
        for (let i = 0; i < 20; i++) {
          const a = (i / 20) * Math.PI * 2;
          const sp = 120 + Math.random() * 180;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            4.5 + Math.random() * 3.5,
            0.48 + Math.random() * 0.24,
            i % 2 === 0 ? '#fde047' : '#ffffff',
            'spark',
            120
          );
        }
        break;
      }
      case 'crystal_zap': {
        this.spawnRing(evt.x, evt.y, 74, 0.28, '#38bdf8');
        if (evt.targetX !== undefined && evt.targetY !== undefined) {
          this.spawnBolt(evt.x, evt.y, evt.targetX, evt.targetY, '#38bdf8', 0.36);
          this.spawnRing(evt.targetX, evt.targetY, 54, 0.24, '#bae6fd');
        }
        for (let i = 0; i < 16; i++) {
          const useTarget = i >= 8 && evt.targetX !== undefined && evt.targetY !== undefined;
          const ox = useTarget ? evt.targetX! : evt.x;
          const oy = useTarget ? evt.targetY! : evt.y;
          const a = Math.random() * Math.PI * 2;
          const sp = 95 + Math.random() * 210;
          this.spawnParticle(
            ox,
            oy,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            4.5 + Math.random() * 3,
            0.34 + Math.random() * 0.18,
            i % 2 === 0 ? '#38bdf8' : '#ffffff',
            'spark',
            180
          );
        }
        break;
      }
      case 'boiler_launch': {
        this.spawnRing(evt.x, evt.y, 72, 0.3, '#e2e8f0');
        for (let i = 0; i < 18; i++) {
          const isSmoke = i < 12;
          this.spawnParticle(
            evt.x + (Math.random() - 0.5) * 20,
            evt.y + 8,
            (Math.random() - 0.5) * 140,
            isSmoke ? 40 + Math.random() * 120 : -40 + Math.random() * 120,
            isSmoke ? 10 + Math.random() * 8 : 4 + Math.random() * 3,
            isSmoke ? 0.55 + Math.random() * 0.3 : 0.35,
            isSmoke ? '#f1f5f9' : '#fb923c',
            isSmoke ? 'smoke' : 'spark',
            isSmoke ? -60 : 320
          );
        }
        break;
      }
      case 'meteor_call':
      case 'clone_split': {
        const col = evt.color ?? '#f97316';
        this.spawnRing(evt.x, evt.y, 130, 0.42, col);
        for (let i = 0; i < 18; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 100 + Math.random() * 210;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            5 + Math.random() * 4,
            0.45 + Math.random() * 0.25,
            i % 2 === 0 ? col : '#fef08a',
            'spark',
            140
          );
        }
        break;
      }
      case 'quake_rumble': {
        this.spawnRing(evt.x, evt.y, 190, 0.48, '#ef4444');
        for (let i = 0; i < 24; i++) {
          this.spawnParticle(
            evt.x + (Math.random() - 0.5) * 340,
            GROUND_Y - 4,
            (Math.random() - 0.5) * 160,
            -90 - Math.random() * 160,
            i % 2 === 0 ? 11 + Math.random() * 8 : 5 + Math.random() * 4,
            0.6 + Math.random() * 0.35,
            i % 2 === 0 ? '#d6c7b2' : '#78716c',
            i % 2 === 0 ? 'smoke' : 'shard',
            i % 2 === 0 ? -35 : 640
          );
        }
        break;
      }
      case 'grill_ignite': {
        // Pressurized propane blue-flame jet + warning sparks!
        this.spawnRing(evt.x, evt.y, 52, 0.2, '#38bdf8');
        this.spawnFlash(evt.x, evt.y, 44, 0.08, '#ffffff', '#38bdf8');
        for (let i = 0; i < 14; i++) {
          const a = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
          const sp = 95 + Math.random() * 185;
          this.spawnParticle(
            evt.x,
            evt.y - 6,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 50,
            4 + Math.random() * 3.5,
            0.26 + Math.random() * 0.15,
            i % 3 === 0 ? '#38bdf8' : i % 2 === 0 ? '#f97316' : '#fef08a',
            'spark',
            180
          );
        }
        break;
      }
      case 'tv_zap': {
        this.spawnRing(evt.x, evt.y, 76, 0.28, '#38bdf8');
        this.spawnFlash(evt.x, evt.y, 56, 0.09, '#ffffff', '#38bdf8');
        if (evt.targetX !== undefined && evt.targetY !== undefined) {
          this.spawnBolt(evt.x, evt.y, evt.targetX, evt.targetY, '#38bdf8', 0.36);
        } else {
          for (let b = 0; b < 3; b++) {
            const ba = (b / 3) * Math.PI * 2 + Math.random() * 0.6;
            this.spawnBolt(evt.x, evt.y, evt.x + Math.cos(ba) * 68, evt.y + Math.sin(ba) * 68, '#38bdf8', 0.28);
          }
        }
        for (let i = 0; i < 16; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 90 + Math.random() * 210;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            4 + Math.random() * 3,
            0.3 + Math.random() * 0.2,
            i % 2 === 0 ? '#7dd3fc' : '#fef08a',
            'spark',
            220
          );
        }
        break;
      }
      case 'couch_bounce': {
        this.spawnRing(evt.x, evt.y, 64, 0.24, '#fb923c');
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI * 0.9 + Math.random() * Math.PI * 0.8;
          const sp = 55 + Math.random() * 120;
          this.spawnParticle(
            evt.x + (Math.random() - 0.5) * 26,
            evt.y - 6,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 25,
            5.5 + Math.random() * 4,
            0.4 + Math.random() * 0.22,
            i % 2 === 0 ? '#fed7aa' : '#fef08a',
            i < 5 ? 'smoke' : 'spark',
            i < 5 ? -20 : 200
          );
        }
        break;
      }
      case 'steel_ricochet': {
        const baseA = Math.atan2(evt.vy ?? -6, evt.vx ?? 10);
        this.spawnRing(evt.x, evt.y, 52, 0.18, '#fef08a');
        this.spawnFlash(evt.x, evt.y, 40, 0.07, '#ffffff', '#facc15');
        for (let i = 0; i < 14; i++) {
          const a = baseA + (Math.random() - 0.5) * 1.4;
          const sp = 160 + Math.random() * 280;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 30,
            3.5 + Math.random() * 2.5,
            0.25 + Math.random() * 0.18,
            i % 2 === 0 ? '#ffffff' : '#fde047',
            'spark',
            420
          );
        }
        break;
      }
      case 'fuse_tick': {
        this.spawnRing(evt.x, evt.y, 34, 0.14, '#ef4444');
        for (let i = 0; i < 5; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 45 + Math.random() * 85;
          this.spawnParticle(
            evt.x,
            evt.y - 10,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 25,
            3.5,
            0.18,
            i % 2 === 0 ? '#fef08a' : '#ef4444',
            'spark',
            260
          );
        }
        break;
      }
      case 'mole_dig': {
        this.spawnRing(evt.x, evt.y, 72, 0.26, '#a16207');
        for (let i = 0; i < 16; i++) {
          const a = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
          const sp = 110 + Math.random() * 230;
          this.spawnParticle(
            evt.x + (Math.random() - 0.5) * 18,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 50,
            5.5 + Math.random() * 4.5,
            0.52 + Math.random() * 0.28,
            i % 3 === 0 ? '#d6c7b2' : i % 2 === 0 ? '#92400e' : '#78716c',
            i % 4 === 0 ? 'smoke' : 'shard',
            i % 4 === 0 ? -25 : 680
          );
        }
        break;
      }
      case 'boomerang_whip': {
        this.spawnRing(evt.x, evt.y, 78, 0.24, '#10b981');
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          const sp = 110 + Math.random() * 170;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            4.5 + Math.random() * 3,
            0.32 + Math.random() * 0.16,
            i % 2 === 0 ? '#34d399' : '#ffffff',
            'spark',
            30
          );
        }
        break;
      }
      case 'magnet_pull': {
        this.spawnRing(evt.x, evt.y, evt.radius ?? 140, 0.26, '#a855f7');
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
          const rStart = 55 + Math.random() * 85;
          this.spawnParticle(
            evt.x + Math.cos(a) * rStart,
            evt.y + Math.sin(a) * rStart,
            -Math.cos(a) * 185,
            -Math.sin(a) * 185,
            4.2,
            0.34,
            i % 2 === 0 ? '#c084fc' : '#38bdf8',
            'spark',
            0
          );
        }
        break;
      }
      case 'magnet_burst': {
        const r = evt.radius ?? 180;
        this.spawnFlash(evt.x, evt.y, r * 1.15, 0.14, '#ffffff', '#a855f7');
        this.spawnRing(evt.x, evt.y, r * 1.25, 0.44, '#c084fc');
        this.spawnRing(evt.x, evt.y, r * 0.8, 0.3, '#38bdf8');
        for (let b = 0; b < 4; b++) {
          const ba = (b / 4) * Math.PI * 2 + Math.random() * 0.4;
          this.spawnBolt(evt.x, evt.y, evt.x + Math.cos(ba) * r * 0.72, evt.y + Math.sin(ba) * r * 0.72, '#c084fc', 0.34);
        }
        for (let i = 0; i < 28; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 140 + Math.random() * 320;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 45,
            4.5 + Math.random() * 4,
            0.42 + Math.random() * 0.25,
            i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#a855f7' : '#38bdf8',
            'spark',
            180
          );
        }
        break;
      }
      case 'crate_break': {
        this.spawnFlash(evt.x, evt.y, 76, 0.1, '#ffffff', '#facc15');
        this.spawnRing(evt.x, evt.y, 110, 0.36, '#facc15');
        for (let i = 0; i < 22; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 100 + Math.random() * 240;
          const isPlank = i < 10;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 80,
            isPlank ? 6 + Math.random() * 5 : 4.5 + Math.random() * 3.5,
            0.55 + Math.random() * 0.32,
            isPlank ? '#d97706' : i % 2 === 0 ? '#fef08a' : '#ffffff',
            isPlank ? 'shard' : 'spark',
            isPlank ? 620 : 180
          );
        }
        break;
      }
      case 'trampoline_deflect': {
        this.spawnRing(evt.x, evt.y, 92, 0.28, '#22d3ee');
        this.spawnRing(evt.x, evt.y, 58, 0.18, '#a7f3d0');
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 110 + Math.random() * 190;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            4.5 + Math.random() * 3,
            0.34,
            i % 2 === 0 ? '#22d3ee' : '#34d399',
            'spark',
            100
          );
        }
        break;
      }
      case 'duct_tape_repair': {
        this.spawnRing(evt.x, evt.y, 118, 0.42, '#94a3b8');
        this.spawnRing(evt.x, evt.y, 82, 0.3, '#38bdf8');
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          const sp = 75 + Math.random() * 150;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 55,
            4.5 + Math.random() * 3,
            0.52,
            i % 2 === 0 ? '#e2e8f0' : '#7dd3fc',
            'spark',
            40
          );
        }
        break;
      }
      case 'storm_strike': {
        // Dramatic Sudden Death lightning bolt from upper sky straight to impact point!
        const skyY = Math.min(-450, evt.y - 880);
        this.spawnBolt(evt.x + (Math.random() - 0.5) * 90, skyY, evt.x, evt.y, '#fef08a', 0.44);
        this.spawnBolt(evt.x + (Math.random() - 0.5) * 40, skyY, evt.x, evt.y, '#38bdf8', 0.34);
        this.spawnFlash(evt.x, evt.y, 145, 0.15, '#ffffff', '#fde047');
        this.spawnRing(evt.x, evt.y, 165, 0.44, '#fef08a');
        for (let i = 0; i < 24; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 140 + Math.random() * 320;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 90,
            4.5 + Math.random() * 4,
            0.45 + Math.random() * 0.25,
            i % 2 === 0 ? '#fef08a' : '#7dd3fc',
            'spark',
            260
          );
        }
        break;
      }
      case 'fire_ignite': {
        this.spawnRing(evt.x, evt.y, 56, 0.26, '#fb923c');
        this.spawnFlash(evt.x, evt.y, 52, 0.1, '#fef08a', '#f97316');
        for (let i = 0; i < 14; i++) {
          const a = -Math.PI + Math.random() * Math.PI;
          const sp = 55 + Math.random() * 145;
          const isSmoke = i >= 10;
          this.spawnParticle(
            evt.x + (Math.random() - 0.5) * 18,
            evt.y + (Math.random() - 0.5) * 10,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 45,
            isSmoke ? 8 + Math.random() * 5 : 4 + Math.random() * 3.5,
            isSmoke ? 0.55 + Math.random() * 0.25 : 0.38 + Math.random() * 0.24,
            isSmoke ? '#475569' : i % 3 === 0 ? '#fef08a' : i % 2 === 0 ? '#f97316' : '#ef4444',
            isSmoke ? 'smoke' : 'spark',
            isSmoke ? -65 : -90
          );
        }
        break;
      }
      case 'fire_spread': {
        const fx = evt.fromX ?? evt.x;
        const fy = evt.fromY ?? evt.y;
        this.spawnRing(evt.x, evt.y, 42, 0.22, '#f97316');
        for (let i = 0; i < 10; i++) {
          const t = i / 10;
          const px = fx + (evt.x - fx) * t + (Math.random() - 0.5) * 12;
          const py = fy + (evt.y - fy) * t + (Math.random() - 0.5) * 12;
          this.spawnParticle(
            px,
            py,
            (evt.x - fx) * 0.8 + (Math.random() - 0.5) * 55,
            (evt.y - fy) * 0.8 - 55 - Math.random() * 45,
            3.8 + Math.random() * 3,
            0.4 + Math.random() * 0.24,
            i % 2 === 0 ? '#fb923c' : '#fde047',
            'spark',
            -70
          );
        }
        break;
      }
      case 'steel_conduct': {
        const sx = evt.fromX ?? evt.x;
        const sy = evt.fromY ?? evt.y - 24;
        this.spawnBolt(sx, sy, evt.x, evt.y, '#38bdf8', 0.36);
        this.spawnBolt(sx, sy, evt.x, evt.y, '#e0f2fe', 0.24);
        this.spawnRing(evt.x, evt.y, 58, 0.24, '#38bdf8');
        this.spawnFlash(evt.x, evt.y, 48, 0.09, '#ffffff', '#38bdf8');
        for (let i = 0; i < 12; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 110 + Math.random() * 210;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 40,
            3.6 + Math.random() * 3,
            0.3 + Math.random() * 0.18,
            i % 2 === 0 ? '#7dd3fc' : '#ffffff',
            'spark',
            180
          );
        }
        break;
      }
      case 'volcano_erupt': {
        this.spawnFlash(evt.x, evt.y, 165, 0.18, '#fef08a', '#ef4444');
        this.spawnRing(evt.x, evt.y, 160, 0.48, '#f97316');
        this.spawnRing(evt.x, evt.y, 102, 0.34, '#fde047');
        for (let i = 0; i < 30; i++) {
          const isAsh = i >= 20;
          const a = -Math.PI * 0.88 + Math.random() * Math.PI * 0.76;
          const sp = isAsh ? 80 + Math.random() * 140 : 190 + Math.random() * 360;
          this.spawnParticle(
            evt.x + (Math.random() - 0.5) * 32,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 110,
            isAsh ? 14 + Math.random() * 10 : 5.5 + Math.random() * 5,
            isAsh ? 0.78 + Math.random() * 0.35 : 0.55 + Math.random() * 0.35,
            isAsh ? '#334155' : i % 3 === 0 ? '#fef08a' : i % 2 === 0 ? '#f97316' : '#dc2626',
            isAsh ? 'smoke' : i % 4 === 0 ? 'shard' : 'spark',
            isAsh ? -55 : 540
          );
        }
        break;
      }
      case 'neighbor_glass_crash': {
        const baseAngle = Math.atan2(evt.vy ?? 0, evt.vx ?? 1);
        this.spawnRing(evt.x, evt.y, 68, 0.25, '#7dd3fc');
        this.spawnFlash(evt.x, evt.y, 56, 0.08, '#ffffff', '#38bdf8');
        for (let i = 0; i < 22; i++) {
          const a = baseAngle + (Math.random() - 0.5) * 1.4;
          const sp = 140 + Math.random() * 280;
          this.spawnParticle(
            evt.x + (Math.random() - 0.5) * 14,
            evt.y + (Math.random() - 0.5) * 18,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 55,
            5 + Math.random() * 5.5,
            0.55 + Math.random() * 0.35,
            i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#7dd3fc' : '#bae6fd',
            'shard',
            620
          );
        }
        break;
      }
      case 'room_hop': {
        const fx = evt.fromX ?? evt.x;
        const fy = evt.fromY ?? evt.y;
        this.spawnRing(fx, fy, 44, 0.22, '#e2e8f0');
        this.spawnRing(evt.x, evt.y, 56, 0.28, '#38bdf8');
        for (let i = 0; i < 12; i++) {
          const t = i / 12;
          const px = fx + (evt.x - fx) * t;
          const py = fy + (evt.y - fy) * t - Math.sin(t * Math.PI) * 32;
          this.spawnParticle(
            px,
            py,
            (Math.random() - 0.5) * 55,
            -25 - Math.random() * 35,
            i % 2 === 0 ? 7 : 4.2,
            0.35 + Math.random() * 0.2,
            i % 2 === 0 ? '#e0f2fe' : '#38bdf8',
            i % 2 === 0 ? 'smoke' : 'spark',
            -20
          );
        }
        break;
      }
      case 'neighbor_brace': {
        this.spawnRing(evt.x, evt.y, 64, 0.34, '#38bdf8');
        this.spawnRing(evt.x, evt.y, 44, 0.24, '#fef08a');
        for (let i = 0; i < 14; i++) {
          const a = (Math.PI * 2 * i) / 14;
          this.spawnParticle(
            evt.x + Math.cos(a) * 22,
            evt.y + Math.sin(a) * 22,
            Math.cos(a) * 55,
            Math.sin(a) * 55 - 45,
            4.2,
            0.42,
            i % 2 === 0 ? '#7dd3fc' : '#fde047',
            'spark',
            -35
          );
        }
        break;
      }
      case 'hype_ready': {
        this.spawnFlash(evt.x, evt.y, 130, 0.14, '#ffffff', '#facc15');
        this.spawnRing(evt.x, evt.y, 140, 0.45, '#facc15');
        this.spawnRing(evt.x, evt.y, 94, 0.32, '#f97316');
        const palette = ['#facc15', '#f97316', '#ffffff', '#38bdf8', '#ec4899'];
        for (let i = 0; i < 24; i++) {
          const a = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.2;
          const sp = 110 + Math.random() * 230;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 90,
            5.5 + Math.random() * 4,
            0.65 + Math.random() * 0.35,
            palette[i % palette.length],
            i % 3 === 0 ? 'shard' : 'spark',
            260
          );
        }
        break;
      }
      case 'last_stand': {
        this.spawnFlash(evt.x, evt.y, 118, 0.14, '#fef08a', '#ef4444');
        this.spawnRing(evt.x, evt.y, 128, 0.46, '#ef4444');
        this.spawnRing(evt.x, evt.y, 82, 0.34, '#facc15');
        for (let i = 0; i < 22; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 95 + Math.random() * 200;
          this.spawnParticle(
            evt.x + (Math.random() - 0.5) * 20,
            evt.y + (Math.random() - 0.5) * 20,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 110,
            5 + Math.random() * 4,
            0.55 + Math.random() * 0.35,
            i % 2 === 0 ? '#facc15' : '#ef4444',
            'spark',
            -40
          );
        }
        break;
      }
      case 'trick_shot': {
        this.spawnRing(evt.x, evt.y, 98, 0.36, '#ec4899');
        this.spawnRing(evt.x, evt.y, 62, 0.24, '#facc15');
        for (let i = 0; i < 16; i++) {
          const a = (Math.PI * 2 * i) / 16;
          const sp = 95 + Math.random() * 170;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 55,
            4.8 + Math.random() * 3.2,
            0.48 + Math.random() * 0.25,
            i % 3 === 0 ? '#ec4899' : i % 2 === 0 ? '#fde047' : '#38bdf8',
            'spark',
            140
          );
        }
        break;
      }
      case 'supply_drop': {
        this.spawnRing(evt.x, evt.y, 92, 0.4, '#facc15');
        this.spawnRing(evt.x, evt.y, 58, 0.28, '#38bdf8');
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 60 + Math.random() * 130;
          this.spawnParticle(
            evt.x,
            evt.y,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 35,
            4.5 + Math.random() * 3,
            0.55 + Math.random() * 0.25,
            i % 2 === 0 ? '#fef08a' : '#7dd3fc',
            'spark',
            50
          );
        }
        break;
      }
      default:
        break;
    }
  }

  /**
   * Emits continuous aerodynamic wake & propulsion particles behind active projectiles at 45Hz.
   */
  public emitProjectileTrails(projectiles: ReadonlyArray<ProjectileState>, dt: number): void {
    if (projectiles.length === 0) {
      this.trailAccum = 0;
      return;
    }
    this.trailAccum = Math.min(0.08, this.trailAccum + dt);
    const step = 0.022;
    while (this.trailAccum >= step) {
      this.trailAccum -= step;
      this.trailTick++;
      for (let i = 0; i < projectiles.length; i++) {
        const pr = projectiles[i];
        const speed = Math.hypot(pr.vx, pr.vy);
        if (speed < 1.2 && pr.variant !== 'singing') continue;
        const backX = speed > 0.2 ? -pr.vx / speed : 0;
        const backY = speed > 0.2 ? -pr.vy / speed : 0;
        const tailX = pr.x + backX * (pr.radius * 0.85);
        const tailY = pr.y + backY * (pr.radius * 0.85);

        if (pr.weapon === 'sniper') {
          this.spawnParticle(
            tailX,
            tailY,
            backX * 30,
            backY * 30,
            4.2,
            0.22,
            this.trailTick % 2 === 0 ? '#fca5a5' : '#ffffff',
            'spark',
            0
          );
        } else if (pr.weapon === 'babzooka') {
          this.spawnParticle(
            tailX + (Math.random() - 0.5) * 5,
            tailY + (Math.random() - 0.5) * 5,
            backX * 95 + (Math.random() - 0.5) * 32,
            backY * 95 + (Math.random() - 0.5) * 32,
            5 + Math.random() * 3.5,
            0.28,
            this.trailTick % 2 === 0 ? '#fb923c' : '#fde047',
            'spark',
            50
          );
          this.spawnParticle(
            tailX,
            tailY,
            backX * 40 + (Math.random() - 0.5) * 20,
            backY * 40 + (Math.random() - 0.5) * 20,
            7.5 + Math.random() * 4.5,
            0.42,
            '#cbd5e1',
            'smoke',
            -40
          );
        } else if (pr.weapon === 'boulder' && this.trailTick % 2 === 0) {
          this.spawnParticle(
            tailX,
            tailY,
            backX * 22 + (Math.random() - 0.5) * 24,
            backY * 22 + 12,
            4.8 + Math.random() * 3,
            0.34,
            '#94a3b8',
            'shard',
            420
          );
        } else if (pr.weapon === 'firework') {
          if (pr.abilityUsed) {
            // Blazing multi-color bottle-rocket exhaust plume
            const sparkColors = ['#f472b6', '#fde047', '#38bdf8', '#fb923c'];
            this.spawnParticle(
              tailX + (Math.random() - 0.5) * 6,
              tailY + (Math.random() - 0.5) * 6,
              backX * (120 + Math.random() * 90) + (Math.random() - 0.5) * 45,
              backY * (120 + Math.random() * 90) + (Math.random() - 0.5) * 45,
              4.5 + Math.random() * 3.5,
              0.26 + Math.random() * 0.14,
              sparkColors[(this.trailTick + i) % sparkColors.length],
              'spark',
              60
            );
            this.spawnParticle(
              tailX,
              tailY,
              backX * 45 + (Math.random() - 0.5) * 22,
              backY * 45 + (Math.random() - 0.5) * 22,
              7 + Math.random() * 5,
              0.38,
              '#f8fafc',
              'smoke',
              -45
            );
          } else if (this.trailTick % 2 === 0) {
            this.spawnParticle(
              tailX,
              tailY,
              backX * 40 + (Math.random() - 0.5) * 24,
              backY * 40 + (Math.random() - 0.5) * 24,
              4.5,
              0.28,
              this.trailTick % 4 === 0 ? '#fde047' : '#e2e8f0',
              this.trailTick % 4 === 0 ? 'spark' : 'smoke',
              this.trailTick % 4 === 0 ? 120 : -30
            );
          }
        } else if (pr.weapon === 'cannon') {
          this.spawnParticle(
            tailX + (Math.random() - 0.5) * 5,
            tailY + (Math.random() - 0.5) * 5,
            backX * 28 + (Math.random() - 0.5) * 20,
            backY * 28 - 18,
            5.5 + Math.random() * 3.5,
            0.34,
            this.trailTick % 3 === 0 ? '#fb923c' : '#94a3b8',
            this.trailTick % 3 === 0 ? 'spark' : 'smoke',
            this.trailTick % 3 === 0 ? 160 : -35
          );
        } else if (pr.weapon === 'donkey' && pr.variant === 'flare') {
          this.spawnParticle(
            tailX,
            tailY,
            (Math.random() - 0.5) * 28,
            -45 - Math.random() * 35,
            6.5 + Math.random() * 4,
            0.46,
            this.trailTick % 2 === 0 ? '#fca5a5' : '#ef4444',
            'smoke',
            -55
          );
        } else if (pr.weapon === 'holy') {
          if (this.trailTick % 2 === 0 || pr.variant === 'singing') {
            this.spawnParticle(
              pr.x + (Math.random() - 0.5) * 18,
              pr.y + (Math.random() - 0.5) * 18,
              (Math.random() - 0.5) * 32,
              -28 - Math.random() * 32,
              3.8 + Math.random() * 2.5,
              0.42,
              this.trailTick % 2 === 0 ? '#fef08a' : '#ffffff',
              'spark',
              -30
            );
          }
        } else if (pr.weapon === 'bird' && this.trailTick % 4 === 0) {
          this.spawnParticle(
            tailX,
            tailY,
            backX * 24 + (Math.random() - 0.5) * 30,
            backY * 24 + 12,
            4.5 + Math.random() * 2.5,
            0.48,
            this.trailTick % 8 === 0 ? '#bae6fd' : '#f8fafc',
            'feather',
            95
          );
        } else if ((pr.weapon === 'cow' || pr.weapon === 'banana') && pr.bounces >= 1 && this.trailTick % 2 === 0) {
          this.spawnParticle(
            tailX,
            tailY,
            (Math.random() - 0.5) * 25,
            -18,
            4.5 + Math.random() * 3,
            0.26,
            pr.weapon === 'banana' ? '#fef08a' : '#f1f5f9',
            'smoke',
            -20
          );
        } else if (pr.weapon === 'mole' && this.trailTick % 2 === 0) {
          this.spawnParticle(
            tailX,
            tailY,
            backX * 45 + (Math.random() - 0.5) * 36,
            backY * 45 - 20,
            4.5 + Math.random() * 3,
            0.34,
            this.trailTick % 4 === 0 ? '#fbbf24' : '#92400e',
            this.trailTick % 4 === 0 ? 'spark' : 'shard',
            460
          );
        } else if (pr.weapon === 'boomerang' && this.trailTick % 2 === 0) {
          this.spawnParticle(
            tailX,
            tailY,
            backX * 35 + (Math.random() - 0.5) * 28,
            backY * 35 + (Math.random() - 0.5) * 28,
            4.2,
            0.26,
            pr.variant === 'returning' ? '#34d399' : '#a7f3d0',
            'spark',
            0
          );
        } else if (pr.weapon === 'magnet') {
          if (this.trailTick % 2 === 0 || pr.variant === 'vortex') {
            const a = this.trailTick * 0.9 + i;
            const rOff = pr.variant === 'vortex' ? 28 : 10;
            this.spawnParticle(
              pr.x + Math.cos(a) * rOff,
              pr.y + Math.sin(a) * rOff,
              -Math.cos(a) * 45,
              -Math.sin(a) * 45,
              4.0,
              0.28,
              this.trailTick % 2 === 0 ? '#c084fc' : '#38bdf8',
              'spark',
              0
            );
          }
        }

        if (pr.boosted) {
          this.spawnParticle(
            pr.x + (Math.random() - 0.5) * 14,
            pr.y + (Math.random() - 0.5) * 14,
            backX * 60 + (Math.random() - 0.5) * 36,
            backY * 60 + (Math.random() - 0.5) * 36,
            4.6 + Math.random() * 2.8,
            0.3,
            this.trailTick % 2 === 0 ? '#facc15' : '#fb923c',
            'spark',
            40
          );
        }
      }
    }
  }

  public update(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.vAngle * dt;
      if (p.shape !== 'smoke' && p.y >= GROUND_Y - 2 && p.vy > 0) {
        // Real ground bounce & skittering friction for shards, sparks & feathers!
        p.y = GROUND_Y - 2;
        p.vy = -p.vy * (p.shape === 'spark' ? 0.52 : p.shape === 'feather' ? 0.18 : 0.38);
        p.vx *= p.shape === 'feather' ? 0.55 : 0.74;
        p.vAngle *= 0.7;
      }
      if (p.shape === 'smoke' || p.shape === 'feather') {
        p.vx *= Math.pow(0.96, dt * 60);
      }
    }

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      r.radius = r.maxRadius * (1 - Math.pow(1 - progress, 3));
    }

    for (let i = 0; i < this.callouts.length; i++) {
      const c = this.callouts[i];
      if (!c.active) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.active = false;
        continue;
      }
      c.y += c.vy * dt;
      c.vy *= Math.pow(0.94, dt * 60);
    }

    for (let i = 0; i < this.bolts.length; i++) {
      const b = this.bolts[i];
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
      }
    }

    for (let i = 0; i < this.flashes.length; i++) {
      const f = this.flashes[i];
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
      }
    }

    for (let i = 0; i < this.speechBubbles.length; i++) {
      const sb = this.speechBubbles[i];
      if (!sb.active) continue;
      sb.life -= dt;
      if (sb.life <= 0) {
        sb.active = false;
      }
    }
  }
}
