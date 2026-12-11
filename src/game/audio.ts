import { WORLD_WIDTH } from './constants';
import type { SimEvent, SimEventType } from './types';

/**
 * Pure helper mapping world X position to a subtle stereo pan [-0.76, +0.76]
 * so left-house and right-house action sits naturally in the stereo field.
 */
export function computeSpatialPan(worldX: number, worldWidth = WORLD_WIDTH): number {
  if (!Number.isFinite(worldX) || !Number.isFinite(worldWidth) || worldWidth <= 0) return 0;
  const norm = (worldX / worldWidth) * 2 - 1;
  return Math.max(-0.76, Math.min(0.76, norm * 0.82));
}

/**
 * Rich procedural Web Audio foley synthesizer for slapstick neighborhood physics:
 * - Master dynamics compressor + warm soft-clip waveshaper for punchy, clip-free blasts
 * - Procedural stereo outdoor air/slapback convolver reverb for cinematic depth
 * - Stereo panning tied to world X position
 * - Pre-baked white & brown noise buffers (zero per-event GC)
 * - Per-event polyphony throttling so massive 6-story collapses sound crisp & physical
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbSend: GainNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;
  private warmClipCurve: Float32Array<ArrayBuffer> | null = null;
  private muted = false;
  private lastEventTime = new Map<SimEventType, number>();

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.88, this.ctx.currentTime, 0.015);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        const ctx = new AudioCtx();
        this.ctx = ctx;
        this.initAudioGraph(ctx);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private initAudioGraph(ctx: AudioContext): void {
    // Master dynamics compressor keeps dense collapses punchy with zero harsh clipping
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, ctx.currentTime);
    compressor.knee.setValueAtTime(16, ctx.currentTime);
    compressor.ratio.setValueAtTime(5.5, ctx.currentTime);
    compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    compressor.release.setValueAtTime(0.14, ctx.currentTime);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(this.muted ? 0 : 0.88, ctx.currentTime);

    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    // Subtle stereo outdoor neighborhood slapback reverb send
    const reverbSend = ctx.createGain();
    reverbSend.gain.setValueAtTime(0.22, ctx.currentTime);
    try {
      const convolver = ctx.createConvolver();
      convolver.buffer = this.createOutdoorReverbImpulse(ctx, 0.42);
      const reverbFilter = ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.setValueAtTime(2900, ctx.currentTime);
      reverbSend.connect(convolver);
      convolver.connect(reverbFilter);
      reverbFilter.connect(masterGain);
    } catch {
      // Fallback safely if ConvolverNode is unavailable
      reverbSend.connect(masterGain);
    }

    this.compressor = compressor;
    this.masterGain = masterGain;
    this.reverbSend = reverbSend;

    // Pre-generate 1.5s reusable white & brown noise buffers once
    this.whiteNoiseBuffer = this.createNoiseBuffer(ctx, 1.5, 'white');
    this.brownNoiseBuffer = this.createNoiseBuffer(ctx, 1.5, 'brown');

    // Warm soft-clip saturation curve for weighty cartoon explosions
    const samples = 512;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * 2.4);
    }
    this.warmClipCurve = curve;
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number, color: 'white' | 'brown'): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    if (color === 'white') {
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    } else {
      let last = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.045 * white) / 1.045;
        data[i] = Math.max(-1, Math.min(1, last * 3.4));
      }
    }
    return buffer;
  }

  private createOutdoorReverbImpulse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const decay = Math.pow(1 - t, 3.2);
        // Subtle early street-wall reflection around 38ms
        const earlyBump = Math.abs(t - 0.09) < 0.012 ? 1.45 : 1.0;
        data[i] = (Math.random() * 2 - 1) * decay * earlyBump * 0.45;
      }
    }
    return buffer;
  }

  private createVoiceOutput(ctx: AudioContext, pan: number, reverbAmount = 0): GainNode {
    const bus = ctx.createGain();
    const target = this.masterGain ?? ctx.destination;

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.8, Math.min(0.8, pan)), ctx.currentTime);
      bus.connect(panner);
      panner.connect(target);
      if (reverbAmount > 0 && this.reverbSend) {
        const send = ctx.createGain();
        send.gain.setValueAtTime(reverbAmount, ctx.currentTime);
        panner.connect(send);
        send.connect(this.reverbSend);
      }
    } else {
      bus.connect(target);
      if (reverbAmount > 0 && this.reverbSend) {
        const send = ctx.createGain();
        send.gain.setValueAtTime(reverbAmount, ctx.currentTime);
        bus.connect(send);
        send.connect(this.reverbSend);
      }
    }
    return bus;
  }

  private pitchJitter(base: number, spread = 0.14): number {
    return base * (1 - spread * 0.5 + Math.random() * spread);
  }

  private shouldThrottle(type: SimEventType, now: number, minIntervalSec: number): boolean {
    const prev = this.lastEventTime.get(type) ?? -10;
    if (now - prev < minIntervalSec) return true;
    this.lastEventTime.set(type, now);
    return false;
  }

  private triggerNoise(
    ctx: AudioContext,
    dest: AudioNode,
    opts: {
      startTime: number;
      duration: number;
      color?: 'white' | 'brown';
      filterType: BiquadFilterType;
      freqStart: number;
      freqEnd?: number;
      q?: number;
      volume: number;
      attack?: number;
    }
  ): void {
    const buf = opts.color === 'brown' ? this.brownNoiseBuffer : this.whiteNoiseBuffer;
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    // Randomize buffer offset so repeated noises never sound phase-locked or robotic
    const maxOffset = Math.max(0, buf.duration - opts.duration - 0.02);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.frequency.setValueAtTime(Math.max(40, opts.freqStart), opts.startTime);
    if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, opts.freqEnd),
        opts.startTime + opts.duration
      );
    }
    if (opts.q !== undefined) {
      filter.Q.setValueAtTime(opts.q, opts.startTime);
    }

    const gain = ctx.createGain();
    const atk = Math.min(opts.attack ?? 0.004, opts.duration * 0.3);
    gain.gain.setValueAtTime(0.0008, opts.startTime);
    gain.gain.linearRampToValueAtTime(opts.volume, opts.startTime + atk);
    gain.gain.exponentialRampToValueAtTime(0.0008, opts.startTime + opts.duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(opts.startTime, offset, opts.duration + 0.02);
  }

  private triggerTone(
    ctx: AudioContext,
    dest: AudioNode,
    opts: {
      startTime: number;
      duration: number;
      type: OscillatorType;
      freqStart: number;
      freqMid?: { at: number; freq: number };
      freqEnd?: number;
      volume: number;
      attack?: number;
      filterFreq?: number;
      filterType?: BiquadFilterType;
      filterQ?: number;
    }
  ): void {
    const osc = ctx.createOscillator();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(Math.max(20, opts.freqStart), opts.startTime);
    if (opts.freqMid) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.freqMid.freq),
        opts.startTime + opts.freqMid.at
      );
    }
    if (opts.freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.freqEnd),
        opts.startTime + opts.duration
      );
    }

    const gain = ctx.createGain();
    const atk = Math.min(opts.attack ?? 0.005, opts.duration * 0.35);
    gain.gain.setValueAtTime(0.0008, opts.startTime);
    gain.gain.linearRampToValueAtTime(opts.volume, opts.startTime + atk);
    gain.gain.exponentialRampToValueAtTime(0.0008, opts.startTime + opts.duration);

    if (opts.filterFreq) {
      const filter = ctx.createBiquadFilter();
      filter.type = opts.filterType ?? 'lowpass';
      filter.frequency.setValueAtTime(opts.filterFreq, opts.startTime);
      if (opts.filterQ !== undefined) filter.Q.setValueAtTime(opts.filterQ, opts.startTime);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(dest);
    osc.start(opts.startTime);
    osc.stop(opts.startTime + opts.duration + 0.02);
  }

  public playStretch(ratio: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, ratio));
    const out = this.createVoiceOutput(ctx, 0, 0.04);

    // Taut elastic rubber-band creak (filtered short friction + woody pitch tension)
    this.triggerNoise(ctx, out, {
      startTime: now,
      duration: 0.045,
      color: 'white',
      filterType: 'bandpass',
      freqStart: 420 + clamped * 680,
      freqEnd: 520 + clamped * 820,
      q: 4.5,
      volume: 0.045 + clamped * 0.03,
      attack: 0.006,
    });
    this.triggerTone(ctx, out, {
      startTime: now,
      duration: 0.055,
      type: 'triangle',
      freqStart: 120 + clamped * 165,
      freqEnd: 155 + clamped * 210,
      volume: 0.032 + clamped * 0.022,
      attack: 0.006,
      filterFreq: 750,
    });
  }

  public playEvent(evt: SimEvent): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pan = computeSpatialPan(evt.x);

    switch (evt.type) {
      case 'shot_fired': {
        const out = this.createVoiceOutput(ctx, pan, 0.22);
        const w = evt.weapon ?? 'cow';

        // Crisp elastic slingshot twang base on every launch
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.14,
          type: 'triangle',
          freqStart: this.pitchJitter(175),
          freqMid: { at: 0.04, freq: this.pitchJitter(410) },
          freqEnd: this.pitchJitter(210),
          volume: 0.13,
          attack: 0.003,
        });
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.07,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 1200,
          freqEnd: 420,
          q: 1.8,
          volume: 0.09,
        });

        // Distinct weapon signature launch flavor!
        if (w === 'cannon') {
          // Deep brass cannon thump + black-powder pop
          this.triggerTone(ctx, out, {
            startTime: now,
            duration: 0.24,
            type: 'sine',
            freqStart: 145,
            freqEnd: 38,
            volume: 0.28,
            attack: 0.002,
          });
          this.triggerNoise(ctx, out, {
            startTime: now,
            duration: 0.18,
            color: 'brown',
            filterType: 'lowpass',
            freqStart: 950,
            freqEnd: 180,
            volume: 0.22,
          });
        } else if (w === 'babzooka') {
          // Punchy bazooka tube THOOMP + sizzling thruster whoosh
          this.triggerTone(ctx, out, {
            startTime: now,
            duration: 0.22,
            type: 'sine',
            freqStart: 165,
            freqEnd: 42,
            volume: 0.26,
            attack: 0.002,
          });
          this.triggerNoise(ctx, out, {
            startTime: now + 0.015,
            duration: 0.32,
            color: 'white',
            filterType: 'bandpass',
            freqStart: 820,
            freqEnd: 2400,
            q: 1.4,
            volume: 0.16,
            attack: 0.02,
          });
        } else if (w === 'boulder') {
          // Heavy granite heave swoosh + earthy thud
          this.triggerTone(ctx, out, {
            startTime: now,
            duration: 0.18,
            type: 'sine',
            freqStart: 110,
            freqEnd: 48,
            volume: 0.22,
          });
          this.triggerNoise(ctx, out, {
            startTime: now,
            duration: 0.18,
            color: 'brown',
            filterType: 'bandpass',
            freqStart: 320,
            freqEnd: 620,
            q: 1.2,
            volume: 0.18,
            attack: 0.02,
          });
        } else if (w === 'bird') {
          // Springy wing flap + cheeky high chirp
          this.triggerTone(ctx, out, {
            startTime: now + 0.02,
            duration: 0.11,
            type: 'sine',
            freqStart: this.pitchJitter(740),
            freqEnd: this.pitchJitter(1320),
            volume: 0.12,
          });
        } else if (w === 'cow') {
          // Elastic cartoon boing launch!
          this.triggerTone(ctx, out, {
            startTime: now + 0.01,
            duration: 0.2,
            type: 'sine',
            freqStart: this.pitchJitter(180),
            freqMid: { at: 0.08, freq: this.pitchJitter(390) },
            freqEnd: this.pitchJitter(245),
            volume: 0.15,
          });
        }
        break;
      }

      case 'explosion': {
        if (this.shouldThrottle('explosion', now, 0.03)) return;
        const scale = Math.max(0.65, Math.min(1.6, ((evt.radius ?? 160) / 160) * (evt.intensity ?? 1)));
        const dur = 0.42 + scale * 0.22;
        const out = this.createVoiceOutput(ctx, pan, 0.48);

        // Warm soft-clip bus for cinematic low-end punch
        const shaper = ctx.createWaveShaper();
        if (this.warmClipCurve) shaper.curve = this.warmClipCurve;
        shaper.oversample = '2x';
        shaper.connect(out);

        // 1. Sub-bass chest-thump drop
        this.triggerTone(ctx, shaper, {
          startTime: now,
          duration: dur * 0.85,
          type: 'sine',
          freqStart: 122,
          freqMid: { at: 0.06, freq: 56 },
          freqEnd: 24,
          volume: 0.34 * Math.min(1.25, scale),
          attack: 0.002,
        });

        // 2. Sharp initial detonation transient crack
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.045,
          color: 'white',
          filterType: 'highpass',
          freqStart: 1650,
          volume: 0.22 * Math.min(1.2, scale),
          attack: 0.001,
        });

        // 3. Sweeping heavy brown-noise explosion rumble
        this.triggerNoise(ctx, shaper, {
          startTime: now,
          duration: dur,
          color: 'brown',
          filterType: 'lowpass',
          freqStart: 1150,
          freqEnd: 130,
          q: 0.8,
          volume: 0.32 * Math.min(1.25, scale),
          attack: 0.004,
        });

        // 4. Rolling fiery debris crackle tail
        this.triggerNoise(ctx, out, {
          startTime: now + 0.04,
          duration: dur * 0.9,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 920,
          freqEnd: 310,
          q: 1.3,
          volume: 0.13 * Math.min(1.2, scale),
          attack: 0.025,
        });
        break;
      }

      case 'shatter': {
        if (this.shouldThrottle('shatter', now, 0.045)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.32);
        // Crisp high-frequency glass burst
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.11,
          color: 'white',
          filterType: 'highpass',
          freqStart: 3200,
          volume: 0.13,
          attack: 0.001,
        });
        // Sparkling inharmonic glass shard chimes
        const partials = [2180, 2890, 3640, 4520, 5380];
        partials.forEach((freq, idx) => {
          const delay = idx * 0.017 + Math.random() * 0.012;
          this.triggerTone(ctx, out, {
            startTime: now + delay,
            duration: 0.09 + Math.random() * 0.07,
            type: idx % 2 === 0 ? 'sine' : 'triangle',
            freqStart: this.pitchJitter(freq, 0.18),
            freqEnd: this.pitchJitter(freq * 0.94, 0.12),
            volume: 0.062 / (1 + idx * 0.15),
            attack: 0.001,
          });
        });
        break;
      }

      case 'glass_cleave': {
        if (this.shouldThrottle('glass_cleave', now, 0.04)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.38);
        // High-speed crystalline smash-through + shimmering cascade
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.16,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 4200,
          freqEnd: 2200,
          q: 1.1,
          volume: 0.18,
          attack: 0.001,
        });
        [1980, 2670, 3490, 4380, 5620].forEach((freq, idx) => {
          const delay = idx * 0.014;
          this.triggerTone(ctx, out, {
            startTime: now + delay,
            duration: 0.14,
            type: 'sine',
            freqStart: this.pitchJitter(freq, 0.16),
            freqEnd: this.pitchJitter(freq * 0.92, 0.12),
            volume: 0.075,
            attack: 0.001,
          });
        });
        break;
      }

      case 'beam_snap': {
        if (this.shouldThrottle('beam_snap', now, 0.045)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.28);
        // Sharp dry timber crack + secondary splinter snap
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.085,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 1650,
          freqEnd: 620,
          q: 2.2,
          volume: 0.22,
          attack: 0.001,
        });
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.12,
          type: 'triangle',
          freqStart: this.pitchJitter(245),
          freqEnd: 68,
          volume: 0.2,
          attack: 0.002,
        });
        // Secondary splinter crack 28ms later
        this.triggerNoise(ctx, out, {
          startTime: now + 0.028,
          duration: 0.06,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 2300,
          freqEnd: 1100,
          q: 2.8,
          volume: 0.12,
          attack: 0.001,
        });
        break;
      }

      case 'joint_snap': {
        if (this.shouldThrottle('joint_snap', now, 0.05)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.14);
        // Subtle crisp nail/mortar pop
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.055,
          type: 'triangle',
          freqStart: this.pitchJitter(320),
          freqEnd: 115,
          volume: 0.075,
          attack: 0.001,
        });
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.03,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 2100,
          q: 2.5,
          volume: 0.055,
          attack: 0.001,
        });
        break;
      }

      case 'structural_creak': {
        if (this.shouldThrottle('structural_creak', now, 0.12)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.26);
        // Resonant timber stress groan before roof gives way
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.26,
          type: 'sawtooth',
          freqStart: this.pitchJitter(135),
          freqMid: { at: 0.14, freq: this.pitchJitter(88) },
          freqEnd: 52,
          volume: 0.12,
          attack: 0.015,
          filterFreq: 420,
          filterType: 'bandpass',
          filterQ: 4.2,
        });
        this.triggerNoise(ctx, out, {
          startTime: now + 0.06,
          duration: 0.14,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 1200,
          freqEnd: 650,
          q: 3.0,
          volume: 0.09,
        });
        break;
      }

      case 'tnt_ignite': {
        const out = this.createVoiceOutput(ctx, pan, 0.2);
        // Sparkling TNT fuse sizzle + rising warning whistle
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.2,
          color: 'white',
          filterType: 'highpass',
          freqStart: 3600,
          volume: 0.15,
          attack: 0.005,
        });
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.16,
          type: 'triangle',
          freqStart: 780,
          freqEnd: 1620,
          volume: 0.085,
          attack: 0.01,
        });
        break;
      }

      case 'impact_clack': {
        if (this.shouldThrottle('impact_clack', now, 0.04)) return;
        const intensity = Math.max(0.25, Math.min(1.2, evt.intensity ?? 0.55));
        const out = this.createVoiceOutput(ctx, pan, 0.14);
        // Hollow wooden knock + crisp contact tap
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.07,
          type: 'triangle',
          freqStart: this.pitchJitter(240, 0.25),
          freqEnd: this.pitchJitter(92, 0.2),
          volume: 0.08 * intensity,
          attack: 0.001,
        });
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.032,
          color: 'white',
          filterType: 'bandpass',
          freqStart: this.pitchJitter(1150, 0.3),
          q: 2.0,
          volume: 0.06 * intensity,
          attack: 0.001,
        });
        break;
      }

      case 'debris_dust': {
        if (this.shouldThrottle('debris_dust', now, 0.065)) return;
        const intensity = Math.max(0.3, Math.min(1.2, evt.intensity ?? 0.6));
        const out = this.createVoiceOutput(ctx, pan, 0.24);
        // Deep heavy ground thud + dusty rumble puff
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.18,
          type: 'sine',
          freqStart: this.pitchJitter(94),
          freqEnd: 30,
          volume: 0.18 * intensity,
          attack: 0.002,
        });
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.15,
          color: 'brown',
          filterType: 'lowpass',
          freqStart: 420,
          freqEnd: 120,
          volume: 0.13 * intensity,
        });
        break;
      }

      case 'wood_break': {
        if (this.shouldThrottle('wood_break', now, 0.045)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.22);
        // Woody crack + hollow plank snap
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.095,
          color: 'white',
          filterType: 'bandpass',
          freqStart: this.pitchJitter(1420, 0.22),
          freqEnd: 540,
          q: 2.1,
          volume: 0.16,
          attack: 0.001,
        });
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.09,
          type: 'triangle',
          freqStart: this.pitchJitter(310, 0.22),
          freqEnd: 112,
          volume: 0.14,
          attack: 0.001,
        });
        break;
      }

      case 'brick_break': {
        if (this.shouldThrottle('brick_break', now, 0.05)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.26);
        // Heavy masonry crumble + falling pebble clatter
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.14,
          type: 'sine',
          freqStart: this.pitchJitter(118),
          freqEnd: 42,
          volume: 0.18,
          attack: 0.002,
        });
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.19,
          color: 'brown',
          filterType: 'lowpass',
          freqStart: 680,
          freqEnd: 190,
          volume: 0.2,
          attack: 0.002,
        });
        this.triggerNoise(ctx, out, {
          startTime: now + 0.03,
          duration: 0.12,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 2200,
          freqEnd: 950,
          q: 1.5,
          volume: 0.08,
        });
        break;
      }

      case 'moo': {
        const out = this.createVoiceOutput(ctx, pan, 0.26);
        // Hilarious dual-formant cartoon cow "MOOOO!" with vocal vibrato
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        const basePitch = this.pitchJitter(136, 0.1);
        osc.frequency.setValueAtTime(basePitch, now);
        osc.frequency.linearRampToValueAtTime(basePitch * 1.18, now + 0.13);
        osc.frequency.linearRampToValueAtTime(basePitch * 0.88, now + 0.44);

        // Subtle vocal-cord vibrato
        const vib = ctx.createOscillator();
        const vibGain = ctx.createGain();
        vib.frequency.setValueAtTime(5.6, now);
        vibGain.gain.setValueAtTime(4.2, now);
        vib.connect(vibGain);
        vibGain.connect(osc.frequency);

        // Parallel formant filters F1 ("oo" ~360Hz) and F2 ("aw/oo" ~880Hz)
        const f1 = ctx.createBiquadFilter();
        f1.type = 'bandpass';
        f1.frequency.setValueAtTime(340, now);
        f1.frequency.linearRampToValueAtTime(420, now + 0.15);
        f1.frequency.linearRampToValueAtTime(310, now + 0.44);
        f1.Q.setValueAtTime(4.5, now);

        const f2 = ctx.createBiquadFilter();
        f2.type = 'bandpass';
        f2.frequency.setValueAtTime(840, now);
        f2.frequency.linearRampToValueAtTime(980, now + 0.16);
        f2.frequency.linearRampToValueAtTime(720, now + 0.44);
        f2.Q.setValueAtTime(5.5, now);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.001, now);
        env.gain.linearRampToValueAtTime(0.24, now + 0.045);
        env.gain.setValueAtTime(0.22, now + 0.28);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

        osc.connect(f1);
        osc.connect(f2);
        f1.connect(env);
        f2.connect(env);
        env.connect(out);

        osc.start(now);
        vib.start(now);
        osc.stop(now + 0.48);
        vib.stop(now + 0.48);
        break;
      }

      case 'squawk': {
        const out = this.createVoiceOutput(ctx, pan, 0.2);
        // Soft feather wing-flap whoosh + expressive cartoon bird squawk
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.1,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 620,
          freqEnd: 1180,
          q: 1.6,
          volume: 0.12,
          attack: 0.015,
        });
        [720, 960].forEach((f, idx) => {
          const t0 = now + idx * 0.05;
          this.triggerTone(ctx, out, {
            startTime: t0,
            duration: 0.085,
            type: 'triangle',
            freqStart: this.pitchJitter(f),
            freqMid: { at: 0.035, freq: f * 1.38 },
            freqEnd: f * 0.92,
            volume: 0.11,
            attack: 0.005,
            filterFreq: 2400,
          });
        });
        break;
      }

      case 'rocket': {
        const out = this.createVoiceOutput(ctx, pan, 0.34);
        // Whooshing jet ignition + rising rocket scream
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.34,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 900,
          freqEnd: 2900,
          q: 1.4,
          volume: 0.18,
          attack: 0.015,
        });
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.26,
          type: 'sawtooth',
          freqStart: 210,
          freqEnd: 920,
          volume: 0.1,
          attack: 0.01,
          filterFreq: 1800,
        });
        break;
      }

      case 'sniper_fire': {
        const out = this.createVoiceOutput(ctx, pan, 0.42);
        // 1. Supersonic rifle whip-crack
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.13,
          color: 'white',
          filterType: 'highpass',
          freqStart: 2100,
          volume: 0.26,
          attack: 0.001,
        });
        // 2. Punchy rifle body thump
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.13,
          type: 'sawtooth',
          freqStart: this.pitchJitter(680),
          freqEnd: 78,
          volume: 0.2,
          attack: 0.001,
          filterFreq: 2200,
        });
        // 3. Delayed tiny brass shell casing "tink" on the porch!
        this.triggerTone(ctx, out, {
          startTime: now + 0.11,
          duration: 0.08,
          type: 'sine',
          freqStart: this.pitchJitter(4150),
          freqEnd: 3980,
          volume: 0.045,
          attack: 0.001,
        });
        break;
      }

      case 'sniper_pierce': {
        const out = this.createVoiceOutput(ctx, pan, 0.22);
        // Metallic armor-piercing ricochet zip
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.11,
          type: 'sine',
          freqStart: this.pitchJitter(2150),
          freqEnd: 480,
          volume: 0.15,
          attack: 0.001,
        });
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.065,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 3200,
          freqEnd: 1400,
          q: 2.4,
          volume: 0.1,
          attack: 0.001,
        });
        break;
      }

      case 'boulder_crush': {
        if (this.shouldThrottle('boulder_crush', now, 0.05)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.34);
        // Deep seismic granite smash + rock crunch
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.24,
          type: 'sine',
          freqStart: 120,
          freqEnd: 32,
          volume: 0.28,
          attack: 0.002,
        });
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.22,
          color: 'brown',
          filterType: 'lowpass',
          freqStart: 720,
          freqEnd: 160,
          volume: 0.24,
          attack: 0.002,
        });
        break;
      }

      case 'damage_text': {
        if (this.shouldThrottle('damage_text', now, 0.08)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.16);
        // Playful cartoon "bonk / oof!" when a neighbor gets hit
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.13,
          type: 'triangle',
          freqStart: this.pitchJitter(410),
          freqMid: { at: 0.04, freq: this.pitchJitter(290) },
          freqEnd: this.pitchJitter(165),
          volume: 0.12,
          attack: 0.003,
          filterFreq: 1400,
        });
        break;
      }

      case 'ko': {
        const out = this.createVoiceOutput(ctx, pan, 0.32);
        // Classic cartoon descending slide-whistle + hollow KO bonk!
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.44,
          type: 'sine',
          freqStart: 880,
          freqMid: { at: 0.14, freq: 520 },
          freqEnd: 145,
          volume: 0.16,
          attack: 0.01,
        });
        this.triggerTone(ctx, out, {
          startTime: now + 0.38,
          duration: 0.12,
          type: 'triangle',
          freqStart: 220,
          freqEnd: 95,
          volume: 0.15,
          attack: 0.002,
        });
        break;
      }

      case 'turn_change': {
        const out = this.createVoiceOutput(ctx, evt.team === 'left' ? -0.25 : 0.25, 0.22);
        // Warm, breezy dual-note wooden marimba turn chime
        const notes = evt.team === 'left' ? [440, 554.37] : [392, 493.88];
        notes.forEach((f, idx) => {
          this.triggerTone(ctx, out, {
            startTime: now + idx * 0.065,
            duration: 0.16,
            type: 'sine',
            freqStart: f,
            volume: 0.075,
            attack: 0.004,
          });
          this.triggerTone(ctx, out, {
            startTime: now + idx * 0.065,
            duration: 0.08,
            type: 'triangle',
            freqStart: f * 2,
            volume: 0.025,
            attack: 0.003,
          });
        });
        break;
      }

      case 'victory': {
        const out = this.createVoiceOutput(ctx, 0, 0.45);
        // Joyful warm cartoon brass & bell victory fanfare!
        const melody = [
          { t: 0.0, f: 523.25, d: 0.16 },
          { t: 0.12, f: 659.25, d: 0.16 },
          { t: 0.24, f: 783.99, d: 0.18 },
          { t: 0.38, f: 1046.5, d: 0.58 },
        ];
        for (const n of melody) {
          this.triggerTone(ctx, out, {
            startTime: now + n.t,
            duration: n.d,
            type: 'triangle',
            freqStart: n.f,
            volume: 0.15,
            attack: 0.01,
          });
          this.triggerTone(ctx, out, {
            startTime: now + n.t,
            duration: n.d * 0.9,
            type: 'sawtooth',
            freqStart: n.f * 0.5,
            volume: 0.065,
            attack: 0.015,
            filterFreq: 1600,
          });
        }
        // Final warm major chord bloom
        for (const chordF of [523.25, 659.25, 783.99]) {
          this.triggerTone(ctx, out, {
            startTime: now + 0.38,
            duration: 0.62,
            type: 'sine',
            freqStart: chordF,
            volume: 0.07,
            attack: 0.02,
          });
        }
        break;
      }

      case 'hallelujah': {
        const out = this.createVoiceOutput(ctx, pan, 0.55);
        const chords = [
          { t: 0.0, dur: 0.36, notes: [261.63, 329.63, 392.0, 523.25] },
          { t: 0.32, dur: 0.36, notes: [293.66, 349.23, 440.0, 587.33] },
          { t: 0.64, dur: 0.52, notes: [329.63, 392.0, 523.25, 659.25] },
        ];
        for (const ch of chords) {
          for (const freq of ch.notes) {
            this.triggerTone(ctx, out, {
              startTime: now + ch.t,
              duration: ch.dur,
              type: 'triangle',
              freqStart: freq,
              volume: 0.06,
              attack: 0.05,
              filterFreq: 1900,
            });
          }
        }
        break;
      }

      case 'donkey_call': {
        const out = this.createVoiceOutput(ctx, pan, 0.34);
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.linearRampToValueAtTime(530, now + 0.14);
        osc.frequency.linearRampToValueAtTime(210, now + 0.34);
        osc.frequency.linearRampToValueAtTime(490, now + 0.46);
        osc.frequency.linearRampToValueAtTime(165, now + 0.68);
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(920, now);
        filter.Q.setValueAtTime(3.0, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.18, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
        osc.connect(filter).connect(gain).connect(out);
        osc.start(now);
        osc.stop(now + 0.74);
        break;
      }

      case 'donkey_smash': {
        const out = this.createVoiceOutput(ctx, pan, 0.48);
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.38,
          type: 'sine',
          freqStart: 102,
          freqEnd: 24,
          volume: 0.34,
          attack: 0.002,
        });
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.3,
          color: 'brown',
          filterType: 'lowpass',
          freqStart: 640,
          freqEnd: 110,
          volume: 0.28,
          attack: 0.002,
        });
        break;
      }

      case 'banana_split': {
        const out = this.createVoiceOutput(ctx, pan, 0.28);
        [520, 660, 780, 940, 1120].forEach((f, idx) => {
          this.triggerTone(ctx, out, {
            startTime: now + idx * 0.032,
            duration: 0.09,
            type: 'sine',
            freqStart: this.pitchJitter(f),
            freqEnd: f * 1.45,
            volume: 0.1,
            attack: 0.003,
          });
        });
        break;
      }

      case 'bounce': {
        if (this.shouldThrottle('bounce', now, 0.04)) return;
        const intensity = Math.max(0.35, Math.min(1.25, evt.intensity ?? 1));
        const out = this.createVoiceOutput(ctx, pan, 0.14);
        // Rubberized bouncy boing-thump
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.11,
          type: 'sine',
          freqStart: this.pitchJitter(160),
          freqMid: { at: 0.035, freq: this.pitchJitter(245) },
          freqEnd: this.pitchJitter(110),
          volume: 0.13 * intensity,
          attack: 0.002,
        });
        break;
      }

      case 'mystery_box_pickup': {
        const out = this.createVoiceOutput(ctx, pan, 0.42);
        // Sparkling golden bell arpeggio with harmonic octave shimmer!
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
          const t0 = now + idx * 0.05;
          this.triggerTone(ctx, out, {
            startTime: t0,
            duration: 0.3,
            type: 'sine',
            freqStart: f,
            volume: 0.13,
            attack: 0.004,
          });
          this.triggerTone(ctx, out, {
            startTime: t0,
            duration: 0.18,
            type: 'triangle',
            freqStart: f * 2,
            volume: 0.045,
            attack: 0.003,
          });
        });
        break;
      }

      case 'portal_warp': {
        const out = this.createVoiceOutput(ctx, pan, 0.45);
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.32,
          type: 'sine',
          freqStart: 280,
          freqMid: { at: 0.11, freq: 920 },
          freqEnd: 460,
          volume: 0.17,
          attack: 0.005,
        });
        this.triggerTone(ctx, out, {
          startTime: now + 0.04,
          duration: 0.28,
          type: 'triangle',
          freqStart: 560,
          freqEnd: 1380,
          volume: 0.09,
          attack: 0.008,
        });
        break;
      }

      case 'bumper_bounce': {
        const out = this.createVoiceOutput(ctx, pan, 0.26);
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.18,
          type: 'sine',
          freqStart: 640,
          freqMid: { at: 0.04, freq: 1180 },
          freqEnd: 880,
          volume: 0.18,
          attack: 0.002,
        });
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.11,
          type: 'triangle',
          freqStart: 240,
          freqEnd: 95,
          volume: 0.14,
          attack: 0.002,
        });
        break;
      }

      case 'jetstream_boost': {
        if (this.shouldThrottle('jetstream_boost', now, 0.16)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.32);
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.34,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 620,
          freqEnd: 2600,
          q: 1.6,
          volume: 0.16,
          attack: 0.02,
        });
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.28,
          type: 'sine',
          freqStart: 320,
          freqEnd: 860,
          volume: 0.09,
          attack: 0.015,
        });
        break;
      }

      case 'balloon_pop': {
        const out = this.createVoiceOutput(ctx, pan, 0.34);
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.055,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 1850,
          freqEnd: 460,
          q: 1.4,
          volume: 0.24,
          attack: 0.001,
        });
        [587.33, 783.99, 1046.5].forEach((f, idx) => {
          this.triggerTone(ctx, out, {
            startTime: now + 0.03 + idx * 0.045,
            duration: 0.22,
            type: 'sine',
            freqStart: f,
            volume: 0.11,
            attack: 0.004,
          });
        });
        break;
      }

      case 'wmd_unlock': {
        const out = this.createVoiceOutput(ctx, pan, 0.48);
        [392, 523.25, 659.25, 783.99].forEach((f, idx) => {
          this.triggerTone(ctx, out, {
            startTime: now + idx * 0.065,
            duration: idx === 3 ? 0.45 : 0.16,
            type: 'triangle',
            freqStart: f,
            volume: 0.14,
            attack: 0.008,
          });
        });
        break;
      }

      case 'shield_grant':
      case 'shield_block': {
        const out = this.createVoiceOutput(ctx, pan, 0.34);
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: evt.type === 'shield_grant' ? 0.38 : 0.16,
          type: 'sine',
          freqStart: evt.type === 'shield_grant' ? 420 : 1120,
          freqEnd: evt.type === 'shield_grant' ? 880 : 620,
          volume: 0.13,
          attack: 0.005,
        });
        this.triggerTone(ctx, out, {
          startTime: now + 0.03,
          duration: 0.22,
          type: 'triangle',
          freqStart: 1320,
          freqEnd: 990,
          volume: 0.06,
          attack: 0.004,
        });
        break;
      }

      case 'bell_gong': {
        const out = this.createVoiceOutput(ctx, pan, 0.6);
        // Deep bronze cathedral bell overtone series!
        const partials = [
          { f: 146.83, d: 1.35, v: 0.22 },
          { f: 293.66, d: 1.05, v: 0.16 },
          { f: 352.0, d: 0.85, v: 0.1 },
          { f: 587.33, d: 0.65, v: 0.08 },
          { f: 880.0, d: 0.42, v: 0.05 },
        ];
        for (const p of partials) {
          this.triggerTone(ctx, out, {
            startTime: now,
            duration: p.d,
            type: 'sine',
            freqStart: p.f,
            freqEnd: p.f * 0.992,
            volume: p.v,
            attack: 0.003,
          });
        }
        break;
      }

      case 'crystal_zap': {
        if (this.shouldThrottle('crystal_zap', now, 0.05)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.32);
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.14,
          type: 'sawtooth',
          freqStart: 1580,
          freqEnd: 420,
          volume: 0.12,
          attack: 0.002,
          filterFreq: 2600,
        });
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.12,
          color: 'white',
          filterType: 'highpass',
          freqStart: 2800,
          volume: 0.13,
          attack: 0.001,
        });
        break;
      }

      case 'boiler_launch': {
        const out = this.createVoiceOutput(ctx, pan, 0.35);
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.42,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 1900,
          freqEnd: 3400,
          q: 2.0,
          volume: 0.17,
          attack: 0.01,
        });
        this.triggerTone(ctx, out, {
          startTime: now + 0.04,
          duration: 0.38,
          type: 'sine',
          freqStart: 520,
          freqEnd: 1420,
          volume: 0.12,
          attack: 0.02,
        });
        break;
      }

      case 'firework_stash_burst': {
        const out = this.createVoiceOutput(ctx, pan, 0.36);
        [0, 0.06, 0.12].forEach((delay, idx) => {
          this.triggerTone(ctx, out, {
            startTime: now + delay,
            duration: 0.24,
            type: 'sine',
            freqStart: 620 + idx * 140,
            freqEnd: 1640 + idx * 180,
            volume: 0.1,
            attack: 0.005,
          });
        });
        break;
      }

      case 'meteor_call':
      case 'quake_rumble': {
        const out = this.createVoiceOutput(ctx, pan, 0.5);
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.65,
          color: 'brown',
          filterType: 'lowpass',
          freqStart: evt.type === 'meteor_call' ? 920 : 380,
          freqEnd: 95,
          volume: 0.28,
          attack: 0.02,
        });
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.58,
          type: 'sine',
          freqStart: evt.type === 'meteor_call' ? 190 : 78,
          freqEnd: 32,
          volume: 0.22,
          attack: 0.015,
        });
        break;
      }

      case 'anomaly_start':
      case 'clone_split': {
        const out = this.createVoiceOutput(ctx, pan, 0.48);
        const freqs = evt.type === 'anomaly_start' ? [261.63, 392.0, 523.25, 659.25] : [480, 640, 880];
        freqs.forEach((f, idx) => {
          this.triggerTone(ctx, out, {
            startTime: now + idx * 0.055,
            duration: 0.36,
            type: 'triangle',
            freqStart: f,
            volume: 0.11,
            attack: 0.01,
          });
        });
        break;
      }

      default:
        break;
    }
  }
}
