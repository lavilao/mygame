class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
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

  public playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume: number = 0.08,
    freqEnd?: number
  ) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public playChop() {
    this.playTone(150, 0.09, 'sawtooth', 0.1, 65);
    setTimeout(() => this.playTone(220, 0.05, 'triangle', 0.05, 110), 25);
  }

  public playMine() {
    this.playTone(980, 0.11, 'square', 0.07, 420);
    setTimeout(() => this.playTone(1320, 0.08, 'sine', 0.05, 880), 30);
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
    setTimeout(() => this.playTone(720, 0.1, 'sine', 0.05, 380), 50);
  }

  public playCoin() {
    this.playTone(1046, 0.08, 'sine', 0.07);
    setTimeout(() => this.playTone(1318, 0.12, 'sine', 0.08), 60);
  }

  public playSpell() {
    this.playTone(330, 0.22, 'sine', 0.08, 880);
    setTimeout(() => this.playTone(660, 0.2, 'triangle', 0.06, 1120), 60);
  }

  public playLevelUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.2, 'triangle', 0.09), idx * 90);
    });
  }

  public playStep() {
    this.playTone(110, 0.035, 'triangle', 0.025, 80);
  }

  public playUiClick() {
    this.playTone(640, 0.045, 'sine', 0.05, 480);
  }
}

export const soundEngine = new SoundEngine();
