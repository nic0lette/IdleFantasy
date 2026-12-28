class RetroSfx {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private beep(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'square',
    gain = 0.06,
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + duration);
    }
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.01);
  }

  public hit(crit = false): void {
    if (crit) {
      this.beep(260, 80, 0.12, 'sawtooth', 0.07);
      this.beep(520, 740, 0.08, 'square', 0.04, 0.02);
    } else {
      this.beep(190, 95, 0.08, 'square', 0.04);
    }
  }

  public skill(): void {
    this.beep(420, 680, 0.09, 'triangle', 0.06);
  }

  public heal(): void {
    this.beep(440, 440, 0.07, 'triangle', 0.05, 0);
    this.beep(554, 554, 0.07, 'triangle', 0.05, 0.06);
    this.beep(659, 659, 0.12, 'triangle', 0.05, 0.12);
  }

  public interrupt(): void {
    this.beep(580, 920, 0.08, 'square', 0.06, 0);
    this.beep(880, 1240, 0.12, 'square', 0.06, 0.07);
  }

  public parry(): void {
    this.beep(980, 1480, 0.08, 'triangle', 0.09, 0);
    this.beep(1320, 620, 0.2, 'sawtooth', 0.05, 0.05);
  }

  public boom(): void {
    // Punchy low sub drop + bright retro crunch chord
    this.beep(160, 42, 0.26, 'sawtooth', 0.1, 0);
    this.beep(240, 64, 0.2, 'square', 0.07, 0.02);
    this.beep(660, 990, 0.11, 'triangle', 0.06, 0.04);
  }

  public plateBreak(): void {
    this.beep(780, 1560, 0.09, 'square', 0.07, 0);
    this.beep(1040, 320, 0.18, 'sawtooth', 0.06, 0.04);
    this.beep(1320, 1760, 0.14, 'triangle', 0.07, 0.09);
  }

  public telegraph(): void {
    this.beep(240, 180, 0.14, 'sawtooth', 0.05, 0);
    this.beep(240, 180, 0.14, 'sawtooth', 0.05, 0.18);
  }

  public victory(): void {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => this.beep(n, n, 0.14, 'triangle', 0.06, idx * 0.09));
  }

  public prestige(): void {
    this.beep(660, 220, 0.28, 'sawtooth', 0.06, 0);
    this.beep(330, 990, 0.36, 'triangle', 0.07, 0.22);
  }

  public click(): void {
    this.beep(520, 420, 0.035, 'square', 0.03);
  }
}

export const sfx = new RetroSfx();
