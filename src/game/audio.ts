import { WORLD_WIDTH } from './constants.ts';
import type { SimEvent, SimEventType } from './types.ts';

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
  private explosionShaper: WaveShaperNode | null = null;
  private panBuses: Array<{
    dry: GainNode;
    wet: GainNode;
    panner: StereoPannerNode | null;
    wetSend: GainNode | null;
  }> = [];
  private windSrc: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;
  private warmClipCurve: Float32Array<ArrayBuffer> | null = null;
  private muted = false;
  private volume = 1.0;
  private lastEventTime = new Map<SimEventType, number>();
  private lastBlastTime = -10;
  private blastChainCount = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setVolume(v: number): void {
    const clamped = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : this.volume;
    this.volume = clamped;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.88, this.ctx.currentTime, 0.015);
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : this.volume * 0.88, this.ctx.currentTime, 0.015);
    }
    if (m && this.windGain && this.ctx) {
      this.windGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /**
   * Proactively creates/resumes AudioContext synchronously inside a trusted user gesture
   * (pointerdown / keydown / button click) so iOS Safari / PWA never stay silently suspended.
   */
  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        const ctx = new AudioCtx();
        this.ctx = ctx;
        this.initAudioGraph(ctx);
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public dispose(): void {
    if (this.windSrc) {
      try {
        this.windSrc.stop();
        this.windSrc.disconnect();
      } catch {
        // Ignore already-stopped node
      }
      this.windSrc = null;
    }
    this.windFilter?.disconnect();
    this.windGain?.disconnect();
    this.windFilter = null;
    this.windGain = null;

    for (const slot of this.panBuses) {
      try {
        slot.dry.disconnect();
        slot.wet.disconnect();
        slot.panner?.disconnect();
        slot.wetSend?.disconnect();
      } catch {
        // Ignore teardown race
      }
    }
    this.panBuses = [];
    if (this.explosionShaper) {
      try {
        this.explosionShaper.disconnect();
      } catch {
        // Ignore teardown race
      }
      this.explosionShaper = null;
    }

    if (this.ctx) {
      try {
        this.ctx.close().catch(() => {});
      } catch {
        // Ignore close error
      }
      this.ctx = null;
    }
    this.masterGain = null;
    this.compressor = null;
    this.reverbSend = null;
    this.whiteNoiseBuffer = null;
    this.brownNoiseBuffer = null;
    this.warmClipCurve = null;
    this.lastEventTime.clear();
    this.blastChainCount = 0;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || this.volume <= 0.001 || typeof window === 'undefined') return null;
    if (!this.ctx) {
      this.unlock();
    }
    if (!this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
      // Never schedule voices onto a suspended context (prevents autoplay bursts on later click!)
      return null;
    }
    return this.ctx.state === 'running' ? this.ctx : null;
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
    masterGain.gain.setValueAtTime(this.muted ? 0 : this.volume * 0.88, ctx.currentTime);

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

    // Warm soft-clip saturation curve + SINGLE shared WaveShaperNode (zero per-blast node leak!)
    const samples = 512;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * 2.4);
    }
    this.warmClipCurve = curve;
    try {
      const shaper = ctx.createWaveShaper();
      shaper.curve = curve;
      shaper.oversample = '2x';
      shaper.connect(masterGain);
      const shaperRev = ctx.createGain();
      shaperRev.gain.setValueAtTime(0.32, ctx.currentTime);
      shaper.connect(shaperRev);
      shaperRev.connect(reverbSend);
      this.explosionShaper = shaper;
    } catch {
      this.explosionShaper = null;
    }

    // Fixed 9-slot stereo panner bus pool (-1.0 .. +1.0 in 0.25 steps): ZERO per-voice Gain/Panner leaks!
    const panValues = [-1.0, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1.0];
    this.panBuses = panValues.map((panVal) => {
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      let panner: StereoPannerNode | null = null;
      let wetSend: GainNode | null = null;
      if (typeof ctx.createStereoPanner === 'function') {
        panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(Math.max(-0.8, Math.min(0.8, panVal)), ctx.currentTime);
        dry.connect(panner);
        wet.connect(panner);
        panner.connect(masterGain);
      } else {
        dry.connect(masterGain);
        wet.connect(masterGain);
      }
      wetSend = ctx.createGain();
      wetSend.gain.setValueAtTime(0.38, ctx.currentTime);
      wet.connect(wetSend);
      wetSend.connect(reverbSend);
      return { dry, wet, panner, wetSend };
    });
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

  private createVoiceOutput(ctx: AudioContext, pan: number, reverbAmount = 0): AudioNode {
    if (this.panBuses.length > 0) {
      const clampedPan = Math.max(-1, Math.min(1, Number.isFinite(pan) ? pan : 0));
      const idx = Math.max(
        0,
        Math.min(this.panBuses.length - 1, Math.round(((clampedPan + 1) * 0.5) * (this.panBuses.length - 1)))
      );
      const slot = this.panBuses[idx];
      return reverbAmount >= 0.16 ? slot.wet : slot.dry;
    }
    return this.masterGain ?? ctx.destination;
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
    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // Ignore teardown race
      }
    };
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

    let filter: BiquadFilterNode | null = null;
    if (opts.filterFreq) {
      filter = ctx.createBiquadFilter();
      filter.type = opts.filterType ?? 'lowpass';
      filter.frequency.setValueAtTime(opts.filterFreq, opts.startTime);
      if (opts.filterQ !== undefined) filter.Q.setValueAtTime(opts.filterQ, opts.startTime);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(dest);
    osc.onended = () => {
      try {
        osc.disconnect();
        filter?.disconnect();
        gain.disconnect();
      } catch {
        // Ignore teardown race
      }
    };
    osc.start(opts.startTime);
    osc.stop(opts.startTime + opts.duration + 0.02);
  }

  public playUiClick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.createVoiceOutput(ctx, 0, 0.04);
    this.triggerTone(ctx, out, {
      startTime: now,
      duration: 0.045,
      type: 'triangle',
      freqStart: this.pitchJitter(680, 0.08),
      freqEnd: 420,
      volume: 0.075,
      attack: 0.002,
      filterFreq: 1800,
    });
  }

  public playTimerTick(secondsLeft = 5): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const urgency = Math.max(0, Math.min(1, (6 - secondsLeft) / 5));
    const out = this.createVoiceOutput(ctx, 0, 0.08);
    this.triggerTone(ctx, out, {
      startTime: now,
      duration: 0.065,
      type: 'triangle',
      freqStart: 540 + urgency * 340,
      freqEnd: 380 + urgency * 220,
      volume: 0.065 + urgency * 0.045,
      attack: 0.002,
      filterFreq: 2100,
    });
  }

  public setWindAmbience(wind: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.brownNoiseBuffer || !this.masterGain) {
      if (this.windGain && this.ctx) {
        this.windGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      return;
    }
    const mag = Math.min(1, Math.abs(wind) / 9);
    if (!this.windSrc) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = this.brownNoiseBuffer;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(240 + mag * 360, ctx.currentTime);
        filter.Q.setValueAtTime(1.4, ctx.currentTime);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        src.start();
        this.windSrc = src;
        this.windFilter = filter;
        this.windGain = gain;
      } catch {
        return;
      }
    }
    if (this.windFilter && this.windGain) {
      const targetVol = mag < 0.14 ? 0 : 0.012 + mag * 0.032;
      this.windFilter.frequency.setTargetAtTime(220 + mag * 420, ctx.currentTime, 0.25);
      this.windGain.gain.setTargetAtTime(targetVol, ctx.currentTime, 0.25);
    }
  }

  public playStretch(ratio: number, worldX?: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, ratio));
    const pan = worldX !== undefined ? computeSpatialPan(worldX) : 0;
    const out = this.createVoiceOutput(ctx, pan, 0.04);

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
        const w = evt.weapon ?? 'cow';
        // Sniper uses dedicated supersonic rifle crack (`sniper_fire`) — skip rubber slingshot twang overlap!
        if (w === 'sniper') {
          break;
        }
        const out = this.createVoiceOutput(ctx, pan, 0.22);

        // Crisp elastic slingshot twang base on slung weapons (skip for tube-launched Babzooka)
        if (w !== 'babzooka') {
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
        }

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
            duration: 0.24,
            type: 'sine',
            freqStart: 168,
            freqEnd: 40,
            volume: 0.3,
            attack: 0.002,
          });
          this.triggerNoise(ctx, out, {
            startTime: now + 0.012,
            duration: 0.34,
            color: 'white',
            filterType: 'bandpass',
            freqStart: 820,
            freqEnd: 2400,
            q: 1.4,
            volume: 0.18,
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
        } else if (w === 'firework') {
          // Bottle-rocket ignition fizz + rising whistle
          this.triggerNoise(ctx, out, {
            startTime: now,
            duration: 0.22,
            color: 'white',
            filterType: 'highpass',
            freqStart: 2400,
            volume: 0.13,
          });
          this.triggerTone(ctx, out, {
            startTime: now + 0.01,
            duration: 0.2,
            type: 'sine',
            freqStart: 520,
            freqEnd: 1380,
            volume: 0.09,
          });
        } else if (w === 'banana') {
          // Playful cartoon rubber zip-boing
          this.triggerTone(ctx, out, {
            startTime: now + 0.01,
            duration: 0.18,
            type: 'sine',
            freqStart: 310,
            freqMid: { at: 0.07, freq: 640 },
            freqEnd: 420,
            volume: 0.12,
          });
        } else if (w === 'holy') {
          // Ethereal golden shimmer triad launch
          [523.25, 659.25, 783.99].forEach((f, idx) => {
            this.triggerTone(ctx, out, {
              startTime: now + idx * 0.022,
              duration: 0.22,
              type: 'sine',
              freqStart: f,
              volume: 0.06,
              attack: 0.01,
            });
          });
        } else if (w === 'donkey') {
          // Target flare ignition pop + hissing smoke jet
          this.triggerNoise(ctx, out, {
            startTime: now,
            duration: 0.22,
            color: 'white',
            filterType: 'bandpass',
            freqStart: 2200,
            freqEnd: 1200,
            q: 2.0,
            volume: 0.13,
          });
        } else if (w === 'mole') {
          // Churning subterranean drill rev
          this.triggerTone(ctx, out, {
            startTime: now,
            duration: 0.2,
            type: 'sawtooth',
            freqStart: 95,
            freqEnd: 185,
            volume: 0.12,
            filterFreq: 520,
          });
        } else if (w === 'boomerang') {
          // Whirling aerodynamic blade whoosh
          this.triggerNoise(ctx, out, {
            startTime: now,
            duration: 0.18,
            color: 'white',
            filterType: 'bandpass',
            freqStart: 540,
            freqEnd: 1280,
            q: 2.6,
            volume: 0.13,
          });
        } else if (w === 'magnet') {
          // Electromagnetic coil charge hum
          this.triggerTone(ctx, out, {
            startTime: now,
            duration: 0.2,
            type: 'triangle',
            freqStart: 260,
            freqEnd: 680,
            volume: 0.11,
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
        // Stagger rapid simultaneous multi-blasts (e.g. Banana Bomb 5-way / TNT chains) by 16ms up to 90ms cap!
        const prevBlast = this.lastEventTime.get('explosion') ?? -10;
        const t0 = Math.max(now, prevBlast + 0.016);
        if (t0 - now > 0.09) return;
        this.lastEventTime.set('explosion', t0);

        if (now - this.lastBlastTime < 1.45) {
          this.blastChainCount = Math.min(6, this.blastChainCount + 1);
        } else {
          this.blastChainCount = 0;
        }
        this.lastBlastTime = now;
        const chainLift = 1 + this.blastChainCount * 0.045;

        const scale = Math.max(0.65, Math.min(1.6, ((evt.radius ?? 160) / 160) * (evt.intensity ?? 1)));
        const dur = 0.42 + scale * 0.22;
        const out = this.createVoiceOutput(ctx, pan, 0.48);

        // Shared warm soft-clip bus for cinematic low-end punch (0 WaveShaperNodes allocated per blast!)
        const shaperDest: AudioNode = this.explosionShaper ?? out;

        // 1. Sub-bass chest-thump drop
        this.triggerTone(ctx, shaperDest, {
          startTime: t0,
          duration: dur * 0.85,
          type: 'sine',
          freqStart: 122 * Math.min(1.22, chainLift),
          freqMid: { at: 0.06, freq: 56 },
          freqEnd: 24,
          volume: 0.34 * Math.min(1.25, scale),
          attack: 0.002,
        });

        // 2. Sharp initial detonation transient crack
        this.triggerNoise(ctx, out, {
          startTime: t0,
          duration: 0.045,
          color: 'white',
          filterType: 'highpass',
          freqStart: 1650 * chainLift,
          volume: 0.22 * Math.min(1.2, scale),
          attack: 0.001,
        });

        // 3. Sweeping heavy brown-noise explosion rumble
        this.triggerNoise(ctx, shaperDest, {
          startTime: t0,
          duration: dur,
          color: 'brown',
          filterType: 'lowpass',
          freqStart: 1150 * Math.min(1.25, chainLift),
          freqEnd: 130,
          q: 0.8,
          volume: 0.32 * Math.min(1.25, scale),
          attack: 0.004,
        });

        // 4. Rolling fiery debris crackle tail
        this.triggerNoise(ctx, out, {
          startTime: t0 + 0.04,
          duration: dur * 0.9,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 920 * chainLift,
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
        const mat = (evt.text ?? 'wood').toLowerCase();
        const out = this.createVoiceOutput(ctx, pan, mat === 'steel' ? 0.24 : 0.14);
        if (mat === 'steel') {
          // Resonant metallic steel clang!
          [1120, 1790, 2640].forEach((f, idx) => {
            this.triggerTone(ctx, out, {
              startTime: now,
              duration: 0.18 - idx * 0.03,
              type: 'sine',
              freqStart: this.pitchJitter(f, 0.1),
              freqEnd: f * 0.985,
              volume: (0.08 / (1 + idx * 0.5)) * intensity,
              attack: 0.001,
            });
          });
        } else if (mat === 'glass') {
          // Crisp crystalline glass clink
          [2420, 3560].forEach((f, idx) => {
            this.triggerTone(ctx, out, {
              startTime: now + idx * 0.008,
              duration: 0.08,
              type: 'sine',
              freqStart: this.pitchJitter(f, 0.15),
              volume: 0.065 * intensity,
              attack: 0.001,
            });
          });
        } else if (mat === 'brick' || mat === 'roof') {
          // Solid masonry stone knock
          this.triggerTone(ctx, out, {
            startTime: now,
            duration: 0.085,
            type: 'sine',
            freqStart: this.pitchJitter(145, 0.2),
            freqEnd: 52,
            volume: 0.1 * intensity,
            attack: 0.001,
          });
          this.triggerNoise(ctx, out, {
            startTime: now,
            duration: 0.045,
            color: 'brown',
            filterType: 'lowpass',
            freqStart: 620,
            volume: 0.075 * intensity,
            attack: 0.001,
          });
        } else {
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
        }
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

      case 'grill_ignite': {
        const out = this.createVoiceOutput(ctx, pan, 0.22);
        // Pressurized propane hiss + rising gas valve whine
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.26,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 2800,
          freqEnd: 4600,
          q: 1.8,
          volume: 0.16,
          attack: 0.006,
        });
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.22,
          type: 'sine',
          freqStart: 540,
          freqEnd: 1360,
          volume: 0.08,
        });
        break;
      }

      case 'tv_zap': {
        if (this.shouldThrottle('tv_zap', now, 0.05)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.3);
        // Short-circuit electric arc crackle + CRT discharge pop
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.16,
          type: 'sawtooth',
          freqStart: 1420,
          freqMid: { at: 0.05, freq: 380 },
          freqEnd: 1850,
          volume: 0.12,
          filterFreq: 2800,
        });
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.14,
          color: 'white',
          filterType: 'highpass',
          freqStart: 2600,
          volume: 0.14,
          attack: 0.001,
        });
        break;
      }

      case 'couch_bounce': {
        if (this.shouldThrottle('couch_bounce', now, 0.05)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.18);
        // Springy mattress coil BOING!
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.22,
          type: 'sine',
          freqStart: 150,
          freqMid: { at: 0.07, freq: 360 },
          freqEnd: 210,
          volume: 0.16,
          attack: 0.003,
        });
        break;
      }

      case 'steel_ricochet': {
        if (this.shouldThrottle('steel_ricochet', now, 0.045)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.32);
        // Classic metallic bullet/cannonball ricochet ZING!
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.22,
          type: 'sine',
          freqStart: this.pitchJitter(1850, 0.14),
          freqMid: { at: 0.06, freq: 2980 },
          freqEnd: 940,
          volume: 0.14,
          attack: 0.001,
        });
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.16,
          type: 'triangle',
          freqStart: 1220,
          freqEnd: 1180,
          volume: 0.08,
          attack: 0.001,
        });
        break;
      }

      case 'fuse_tick': {
        if (this.shouldThrottle('fuse_tick', now, 0.08)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.08);
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.045,
          type: 'triangle',
          freqStart: 920,
          freqEnd: 620,
          volume: 0.085,
          attack: 0.001,
        });
        break;
      }

      case 'mole_dig': {
        if (this.shouldThrottle('mole_dig', now, 0.05)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.22);
        // Subterranean drill crunch + gravel chew
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.2,
          type: 'sawtooth',
          freqStart: 135,
          freqEnd: 65,
          volume: 0.16,
          filterFreq: 480,
        });
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.18,
          color: 'brown',
          filterType: 'bandpass',
          freqStart: 540,
          freqEnd: 240,
          q: 1.5,
          volume: 0.2,
        });
        break;
      }

      case 'boomerang_whip': {
        const out = this.createVoiceOutput(ctx, pan, 0.24);
        // Crisp snapping boomerang reversal whoosh
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.2,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 480,
          freqEnd: 1950,
          q: 2.4,
          volume: 0.16,
          attack: 0.01,
        });
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.16,
          type: 'sine',
          freqStart: 380,
          freqMid: { at: 0.06, freq: 860 },
          freqEnd: 460,
          volume: 0.12,
        });
        break;
      }

      case 'magnet_pull': {
        if (this.shouldThrottle('magnet_pull', now, 0.14)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.28);
        // Resonant magnetic tractor hum
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.22,
          type: 'sine',
          freqStart: 190,
          freqEnd: 340,
          volume: 0.1,
          attack: 0.02,
        });
        break;
      }

      case 'magnet_burst': {
        const out = this.createVoiceOutput(ctx, pan, 0.44);
        // Punchy EMP bass drop + electric crackle
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.34,
          type: 'sine',
          freqStart: 220,
          freqEnd: 32,
          volume: 0.28,
          attack: 0.002,
        });
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.22,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 2400,
          freqEnd: 640,
          q: 1.6,
          volume: 0.18,
          attack: 0.002,
        });
        break;
      }

      case 'crate_break': {
        const out = this.createVoiceOutput(ctx, pan, 0.36);
        // Crisp wooden smash + golden bonus chime!
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.09,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 1350,
          freqEnd: 520,
          q: 1.8,
          volume: 0.16,
          attack: 0.001,
        });
        [587.33, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
          this.triggerTone(ctx, out, {
            startTime: now + 0.02 + idx * 0.045,
            duration: 0.24,
            type: 'sine',
            freqStart: f,
            volume: 0.11,
            attack: 0.004,
          });
        });
        break;
      }

      case 'trampoline_deflect': {
        const out = this.createVoiceOutput(ctx, pan, 0.26);
        // Sci-fi trampoline energy boing!
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.24,
          type: 'sine',
          freqStart: 220,
          freqMid: { at: 0.06, freq: 720 },
          freqEnd: 480,
          volume: 0.18,
          attack: 0.002,
        });
        this.triggerTone(ctx, out, {
          startTime: now + 0.02,
          duration: 0.18,
          type: 'triangle',
          freqStart: 880,
          freqEnd: 1320,
          volume: 0.07,
        });
        break;
      }

      case 'duct_tape_repair': {
        const out = this.createVoiceOutput(ctx, pan, 0.24);
        // Classic duct-tape rip + cheerful repair chime!
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.14,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 1800,
          freqEnd: 3400,
          q: 2.2,
          volume: 0.13,
        });
        [440, 554.37, 659.25].forEach((f, idx) => {
          this.triggerTone(ctx, out, {
            startTime: now + 0.08 + idx * 0.055,
            duration: 0.22,
            type: 'triangle',
            freqStart: f,
            volume: 0.095,
          });
        });
        break;
      }

      case 'storm_strike': {
        const out = this.createVoiceOutput(ctx, pan, 0.58);
        // Jagged thunderbolt crack + rolling sub-bass thunderclap!
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.08,
          color: 'white',
          filterType: 'highpass',
          freqStart: 1900,
          volume: 0.26,
          attack: 0.001,
        });
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.55,
          type: 'sine',
          freqStart: 115,
          freqEnd: 24,
          volume: 0.32,
          attack: 0.002,
        });
        this.triggerNoise(ctx, out, {
          startTime: now + 0.03,
          duration: 0.62,
          color: 'brown',
          filterType: 'lowpass',
          freqStart: 840,
          freqEnd: 95,
          volume: 0.28,
        });
        break;
      }

      case 'fire_ignite': {
        if (this.shouldThrottle('fire_ignite', now, 0.06)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.22);
        // Warm whoosh ignition + crackling kindling sparks
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.24,
          color: 'brown',
          filterType: 'bandpass',
          freqStart: 320,
          freqEnd: 1120,
          q: 1.3,
          volume: 0.16,
          attack: 0.012,
        });
        this.triggerNoise(ctx, out, {
          startTime: now + 0.03,
          duration: 0.14,
          color: 'white',
          filterType: 'highpass',
          freqStart: 2800,
          volume: 0.09,
          attack: 0.004,
        });
        break;
      }

      case 'fire_spread': {
        if (this.shouldThrottle('fire_spread', now, 0.09)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.18);
        // Quick ember crackle & flame lick
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.15,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 1850,
          freqEnd: 920,
          q: 2.2,
          volume: 0.095,
          attack: 0.005,
        });
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.08,
          type: 'triangle',
          freqStart: this.pitchJitter(520),
          freqEnd: 240,
          volume: 0.055,
        });
        break;
      }

      case 'steel_conduct': {
        if (this.shouldThrottle('steel_conduct', now, 0.045)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.34);
        // High-voltage metallic arc ZZZAP + steel ring resonance
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.18,
          type: 'sawtooth',
          freqStart: this.pitchJitter(1680),
          freqMid: { at: 0.05, freq: 520 },
          freqEnd: 2150,
          volume: 0.12,
          filterFreq: 3200,
        });
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.2,
          type: 'sine',
          freqStart: 1320,
          freqEnd: 1240,
          volume: 0.075,
        });
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.12,
          color: 'white',
          filterType: 'highpass',
          freqStart: 3000,
          volume: 0.12,
          attack: 0.001,
        });
        break;
      }

      case 'volcano_erupt': {
        const out = this.createVoiceOutput(ctx, pan, 0.56);
        // Deep volcanic eruption rumble + pressurized magma blast
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.65,
          type: 'sine',
          freqStart: 112,
          freqMid: { at: 0.14, freq: 62 },
          freqEnd: 26,
          volume: 0.34,
          attack: 0.005,
        });
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.72,
          color: 'brown',
          filterType: 'lowpass',
          freqStart: 1050,
          freqEnd: 140,
          volume: 0.3,
          attack: 0.015,
        });
        this.triggerNoise(ctx, out, {
          startTime: now + 0.04,
          duration: 0.42,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 1400,
          freqEnd: 460,
          q: 1.4,
          volume: 0.14,
        });
        break;
      }

      case 'neighbor_glass_crash': {
        if (this.shouldThrottle('neighbor_glass_crash', now, 0.05)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.36);
        // Slapstick body thud + sparkling pane crash-through!
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.12,
          type: 'sine',
          freqStart: 190,
          freqEnd: 68,
          volume: 0.18,
          attack: 0.002,
        });
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.14,
          color: 'white',
          filterType: 'highpass',
          freqStart: 2900,
          volume: 0.16,
          attack: 0.001,
        });
        [2340, 3120, 4180, 5200].forEach((freq, idx) => {
          this.triggerTone(ctx, out, {
            startTime: now + idx * 0.018,
            duration: 0.11,
            type: 'sine',
            freqStart: this.pitchJitter(freq, 0.1),
            freqEnd: freq * 0.85,
            volume: 0.055,
            attack: 0.001,
          });
        });
        break;
      }

      case 'room_hop': {
        const out = this.createVoiceOutput(ctx, pan, 0.18);
        // Snappy cartoon zip swoosh + soft landing hop
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.18,
          type: 'sine',
          freqStart: 280,
          freqMid: { at: 0.09, freq: 840 },
          freqEnd: 460,
          volume: 0.13,
          attack: 0.004,
        });
        this.triggerNoise(ctx, out, {
          startTime: now,
          duration: 0.12,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 700,
          freqEnd: 2100,
          q: 2.2,
          volume: 0.09,
        });
        break;
      }

      case 'neighbor_brace': {
        const out = this.createVoiceOutput(ctx, pan, 0.24);
        // Solid metallic shield lock-in thud + resonant barrier hum
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.14,
          type: 'triangle',
          freqStart: 260,
          freqEnd: 95,
          volume: 0.18,
          attack: 0.002,
        });
        [440, 659.25].forEach((f, idx) => {
          this.triggerTone(ctx, out, {
            startTime: now + 0.025 + idx * 0.035,
            duration: 0.22,
            type: 'sine',
            freqStart: f,
            freqEnd: f * 1.04,
            volume: 0.09,
          });
        });
        break;
      }

      case 'hype_ready': {
        const out = this.createVoiceOutput(ctx, pan, 0.42);
        // Triumphant brassy 4-note W.M.D. fanfare!
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          this.triggerTone(ctx, out, {
            startTime: now + idx * 0.065,
            duration: idx === 3 ? 0.42 : 0.18,
            type: idx % 2 === 0 ? 'sawtooth' : 'triangle',
            freqStart: f,
            volume: idx === 3 ? 0.14 : 0.1,
            attack: 0.008,
            filterFreq: 2400,
          });
        });
        break;
      }

      case 'last_stand': {
        const out = this.createVoiceOutput(ctx, pan, 0.44);
        // Dramatic clutch adrenaline power chord + deep heartbeat thump
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.28,
          type: 'sine',
          freqStart: 130,
          freqEnd: 46,
          volume: 0.24,
          attack: 0.003,
        });
        [293.66, 440, 587.33, 739.99].forEach((f, idx) => {
          this.triggerTone(ctx, out, {
            startTime: now + 0.03 + idx * 0.04,
            duration: 0.44,
            type: 'triangle',
            freqStart: f,
            volume: 0.095,
            attack: 0.015,
          });
        });
        break;
      }

      case 'trick_shot': {
        if (this.shouldThrottle('trick_shot', now, 0.08)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.34);
        // Crisp arcade trick-shot sparkle arpeggio!
        [783.99, 987.77, 1174.66, 1567.98].forEach((f, idx) => {
          this.triggerTone(ctx, out, {
            startTime: now + idx * 0.042,
            duration: 0.22,
            type: 'sine',
            freqStart: f,
            volume: 0.1,
            attack: 0.003,
          });
        });
        break;
      }

      case 'supply_drop': {
        const out = this.createVoiceOutput(ctx, pan, 0.26);
        // Airy descending parachute whistle + soft canopy pop
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.34,
          type: 'sine',
          freqStart: 1120,
          freqEnd: 540,
          volume: 0.085,
          attack: 0.02,
        });
        this.triggerNoise(ctx, out, {
          startTime: now + 0.18,
          duration: 0.12,
          color: 'white',
          filterType: 'bandpass',
          freqStart: 1100,
          freqEnd: 520,
          q: 1.8,
          volume: 0.09,
        });
        break;
      }

      case 'speech_bark': {
        if (this.shouldThrottle('speech_bark', now, 0.12)) return;
        const out = this.createVoiceOutput(ctx, pan, 0.08);
        // Subtle friendly comic bubble pop
        this.triggerTone(ctx, out, {
          startTime: now,
          duration: 0.055,
          type: 'sine',
          freqStart: this.pitchJitter(460, 0.18),
          freqEnd: 740,
          volume: 0.06,
          attack: 0.003,
        });
        break;
      }

      default:
        break;
    }
  }
}
