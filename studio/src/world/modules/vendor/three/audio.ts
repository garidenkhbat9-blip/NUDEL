class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /** Plays a warm Mongolian fifth-interval harmonic chord (Morin Khuur inspired) */
  public playHarmonicPulse() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Open fifths: F2 (87.31 Hz), C3 (130.81 Hz), G3 (196.00 Hz), D4 (293.66 Hz)
    const freqs = [130.81, 196.0, 293.66, 392.0];

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      // Subtle expressive pitch glide
      osc.frequency.exponentialRampToValueAtTime(freq * 1.004, now + 0.35);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 1.4);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(850, now);
      filter.frequency.exponentialRampToValueAtTime(320, now + 1.6);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.032 / (idx + 1), now + 0.08 + idx * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.03);
      osc.stop(now + 1.85);
    });
  }

  /** Plays a soft chime when placing a custom 3D pin or triggering an action */
  public playPinChime(pitchMultiplier = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25 * pitchMultiplier, now);
    osc.frequency.exponentialRampToValueAtTime(783.99 * pitchMultiplier, now + 0.14);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.55);
  }

  /** Plays a colossal mecha seismic stomp impact + low guardian horn resonance */
  public playMechaStomp() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1. Sub-bass seismic footstep impact drop (95Hz -> 28Hz)
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(95, now);
    subOsc.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.14, now + 0.025);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    subOsc.connect(subGain);
    subGain.connect(ctx.destination);
    subOsc.start(now);
    subOsc.stop(now + 0.7);

    // 2. Filtered metallic hydraulic guardian horn fifth
    [73.42, 110.0].forEach((freq, i) => {
      const hornOsc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      hornOsc.type = 'sawtooth';
      hornOsc.frequency.setValueAtTime(freq, now + 0.04);
      hornOsc.frequency.exponentialRampToValueAtTime(freq * 0.985, now + 1.1);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(480, now);
      filter.frequency.exponentialRampToValueAtTime(160, now + 1.1);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.042 / (i + 1), now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);

      hornOsc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      hornOsc.start(now + 0.04);
      hornOsc.stop(now + 1.25);
    });
  }

  /** Plays an eerie shimmering alien tractor beam pulse */
  public playUfoBeam() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const carrier = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const mainGain = ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(220, now);
    carrier.frequency.exponentialRampToValueAtTime(340, now + 0.7);
    carrier.frequency.exponentialRampToValueAtTime(195, now + 1.4);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(9.5, now);
    lfoGain.gain.setValueAtTime(22, now);

    mainGain.gain.setValueAtTime(0.0001, now);
    mainGain.gain.linearRampToValueAtTime(0.055, now + 0.18);
    mainGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

    lfo.connect(lfoGain);
    lfoGain.connect(carrier.frequency);
    carrier.connect(mainGain);
    mainGain.connect(ctx.destination);

    lfo.start(now);
    carrier.start(now);
    lfo.stop(now + 1.5);
    carrier.stop(now + 1.5);
  }

  /** Plays an ascending warp-charge whine followed by a crisp hyperspace launch boom */
  public playUfoWarp() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1. Ascending warp turbine charge (0 -> 1.45s)
    const chargeOsc = ctx.createOscillator();
    const chargeGain = ctx.createGain();
    chargeOsc.type = 'triangle';
    chargeOsc.frequency.setValueAtTime(110, now);
    chargeOsc.frequency.exponentialRampToValueAtTime(1320, now + 1.45);

    chargeGain.gain.setValueAtTime(0.001, now);
    chargeGain.gain.linearRampToValueAtTime(0.048, now + 1.15);
    chargeGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);

    chargeOsc.connect(chargeGain);
    chargeGain.connect(ctx.destination);
    chargeOsc.start(now);
    chargeOsc.stop(now + 1.6);

    // 2. Lightspeed sub-bass snap boom at launch (~1.45s)
    const boomOsc = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boomOsc.type = 'sine';
    boomOsc.frequency.setValueAtTime(180, now + 1.44);
    boomOsc.frequency.exponentialRampToValueAtTime(30, now + 1.92);

    boomGain.gain.setValueAtTime(0.0001, now + 1.44);
    boomGain.gain.linearRampToValueAtTime(0.14, now + 1.47);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.05);

    boomOsc.connect(boomGain);
    boomGain.connect(ctx.destination);
    boomOsc.start(now + 1.44);
    boomOsc.stop(now + 2.1);
  }
}

export const soundFX = new ProceduralAudioEngine();
