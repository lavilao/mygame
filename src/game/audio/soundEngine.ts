import { TileKind } from '../types';

export type SurfaceType =
  | 'grass'
  | 'path'
  | 'cobble'
  | 'wood'
  | 'stone'
  | 'soil'
  | 'wet_soil'
  | 'bridge'
  | 'abyss'
  | 'portal'
  | 'water';

export function tileToSurfaceType(tile: TileKind, wateredPlot: boolean = false): SurfaceType {
  if (wateredPlot) return 'wet_soil';
  switch (tile) {
    case 'grass':
      return 'grass';
    case 'path':
      return 'path';
    case 'cobble':
      return 'cobble';
    case 'wood_floor':
      return 'wood';
    case 'stone_floor':
    case 'wall_stone':
    case 'mountain':
      return 'stone';
    case 'soil':
      return 'soil';
    case 'bridge':
      return 'bridge';
    case 'abyss_rock':
      return 'abyss';
    case 'portal':
      return 'portal';
    case 'water':
    case 'deep_water':
      return 'water';
    default:
      return 'grass';
  }
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean = false;
  private currentSurface: SurfaceType = 'grass';
  private stepPolarity: boolean = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.noiseBuffer) {
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 0.5);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public updateSurface(surface: SurfaceType): SurfaceType {
    this.currentSurface = surface;
    return this.currentSurface;
  }

  public getCurrentSurface(): SurfaceType {
    return this.currentSurface;
  }

  private playFilteredNoise(
    duration: number,
    filterType: BiquadFilterType,
    filterFreq: number,
    q: number,
    volume: number,
    delaySec: number = 0
  ) {
    const ctx = this.ensureCtx();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime + delaySec;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, volume), now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 0.25, duration + 0.02);
  }

  public playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume: number = 0.08,
    freqEnd?: number,
    delaySec: number = 0
  ) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(Math.max(0.0002, volume), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public playChop() {
    this.playTone(150, 0.09, 'sawtooth', 0.1, 65);
    this.playTone(220, 0.05, 'triangle', 0.05, 110, 0.025);
  }

  public playMine() {
    this.playTone(980, 0.11, 'square', 0.07, 420);
    this.playTone(1320, 0.08, 'sine', 0.05, 880, 0.03);
  }

  public playAnvil(perfect: boolean = false) {
    this.playTone(perfect ? 880 : 620, 0.25, 'triangle', 0.12, perfect ? 1320 : 500);
    this.playTone(perfect ? 1760 : 930, 0.18, 'sine', 0.08, perfect ? 2200 : 700);
  }

  public playSlash() {
    this.playTone(420, 0.1, 'sawtooth', 0.08, 120);
  }

  public playHit(heavy: boolean = false) {
    this.playTone(heavy ? 110 : 170, heavy ? 0.16 : 0.1, 'square', heavy ? 0.12 : 0.08, 42);
  }

  public playSplash() {
    this.playTone(540, 0.12, 'sine', 0.07, 260);
    this.playTone(720, 0.1, 'sine', 0.05, 380, 0.05);
  }

  public playCoin() {
    this.playTone(1046, 0.08, 'sine', 0.07);
    this.playTone(1318, 0.12, 'sine', 0.08, undefined, 0.06);
  }

  public playSpell() {
    this.playTone(330, 0.22, 'sine', 0.08, 880);
    this.playTone(660, 0.2, 'triangle', 0.06, 1120, 0.06);
  }

  public playLevelUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.2, 'triangle', 0.09, undefined, idx * 0.09);
    });
  }

  public playDash() {
    this.playFilteredNoise(0.11, 'bandpass', 1100, 1.5, 0.06);
    this.playTone(320, 0.1, 'sine', 0.05, 160);
  }

  public playWeaknessCrit() {
    this.playTone(740, 0.1, 'triangle', 0.09, 1180);
    this.playTone(1180, 0.14, 'sine', 0.07, 1560, 0.04);
  }

  public playComboChime(combo: number) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
    const freq = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
    this.playTone(freq, 0.09, 'sine', 0.045, freq * 1.06);
  }

  public playStep() {
    this.playSurfaceStep(this.currentSurface);
  }

  public playSurfaceStep(
    surface: SurfaceType = this.currentSurface,
    options?: { stealthed?: boolean }
  ) {
    this.currentSurface = surface;
    this.stepPolarity = !this.stepPolarity;
    const pitchMod = (this.stepPolarity ? 1.06 : 0.94) * (0.97 + Math.random() * 0.06);
    const volScale = options?.stealthed ? 0.45 : 1.0;

    switch (surface) {
      case 'grass':
        // Soft leafy brush + gentle turf thump
        this.playFilteredNoise(0.07, 'bandpass', 1450 * pitchMod, 1.4, 0.038 * volScale);
        this.playTone(88 * pitchMod, 0.035, 'sine', 0.018 * volScale, 55);
        break;

      case 'path':
        // Crisp gravel/dirt scuffle + muted ground tap
        this.playFilteredNoise(0.055, 'bandpass', 2100 * pitchMod, 1.8, 0.042 * volScale);
        this.playTone(115 * pitchMod, 0.03, 'triangle', 0.024 * volScale, 72);
        break;

      case 'soil':
        // Rich soft earth crunch
        this.playFilteredNoise(0.065, 'lowpass', 780 * pitchMod, 1.1, 0.045 * volScale);
        this.playTone(95 * pitchMod, 0.04, 'sine', 0.028 * volScale, 52);
        break;

      case 'wet_soil':
      case 'water':
        // Damp squelch / shallow puddle splash
        this.playFilteredNoise(0.08, 'bandpass', 1050 * pitchMod, 2.2, 0.045 * volScale);
        this.playTone(280 * pitchMod, 0.05, 'sine', 0.025 * volScale, 420);
        break;

      case 'cobble':
        // Sharp cobblestone heel-toe clack
        this.playTone(480 * pitchMod, 0.024, 'triangle', 0.036 * volScale, 190);
        this.playFilteredNoise(0.022, 'highpass', 1800 * pitchMod, 1.2, 0.026 * volScale);
        break;

      case 'stone':
        // Resonant sanctuary / cavern stone tap with slight tail
        this.playTone(390 * pitchMod, 0.032, 'triangle', 0.034 * volScale, 150);
        this.playTone(260 * pitchMod, 0.05, 'sine', 0.015 * volScale, 120, 0.018);
        break;

      case 'wood':
        // Warm hollow floorboard thud
        this.playTone(145 * pitchMod, 0.045, 'triangle', 0.042 * volScale, 82);
        this.playFilteredNoise(0.025, 'bandpass', 920 * pitchMod, 2.4, 0.02 * volScale);
        break;

      case 'bridge':
        // Deep hollow timber bridge plank resonance
        this.playTone(112 * pitchMod, 0.065, 'triangle', 0.048 * volScale, 66);
        this.playTone(195 * pitchMod, 0.04, 'sine', 0.018 * volScale, 98, 0.01);
        break;

      case 'abyss':
        // Crystalline obsidian crunch + faint glassy ping
        this.playFilteredNoise(0.05, 'highpass', 2600 * pitchMod, 2.0, 0.035 * volScale);
        this.playTone(690 * pitchMod, 0.045, 'sine', 0.018 * volScale, 520);
        break;

      case 'portal':
        // Soft step + delicate threshold shimmer
        this.playTone(320 * pitchMod, 0.03, 'triangle', 0.025 * volScale, 160);
        this.playTone(880 * pitchMod, 0.07, 'sine', 0.016 * volScale, 1180);
        break;
    }
  }

  public playUiClick() {
    this.playTone(640, 0.045, 'sine', 0.05, 480);
  }
}

export const soundEngine = new SoundEngine();
