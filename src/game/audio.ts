/**
 * Zero-dependency Web Audio API procedural sound engine for pressurized water spray,
 * tap bursts, unlock chime, and 3-star victory fanfare.
 */

export class WasherAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sprayGain: GainNode | null = null;
  private hissFilter: BiquadFilterNode | null = null;
  private splatterGain: GainNode | null = null;
  private splatterFilter: BiquadFilterNode | null = null;
  private rumbleGain: GainNode | null = null;
  private rumbleOsc: OscillatorNode | null = null;
  private muted = false;
  private unlocked = false;
  private volume = 0.5;
  private active = false;
  private dirtRate = 0;
  private toolMode: 'foam' | 'rinse' = 'rinse';

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => undefined);
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // 2-second white/pink hybrid noise buffer for pressurized water hiss
      const length = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const out = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99 * b0 + white * 0.08;
        b1 = 0.94 * b1 + white * 0.14;
        out[i] = (white * 0.55 + b0 * 0.25 + b1 * 0.2) * 0.85;
      }
      this.noiseBuffer = buffer;

      // Continuous loop source (silenced via sprayGain until spraying)
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = buffer;
      noiseSrc.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 1850;
      bandpass.Q.value = 0.65;

      const highShelf = ctx.createBiquadFilter();
      highShelf.type = 'highshelf';
      highShelf.frequency.value = 3400;
      highShelf.gain.value = 3.5;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      noiseSrc.connect(bandpass);
      bandpass.connect(highShelf);
      highShelf.connect(gain);
      gain.connect(ctx.destination);
      noiseSrc.start();

      // Secondary crisp high-frequency splatter layer that kicks in when peeling dirt!
      const splatSrc = ctx.createBufferSource();
      splatSrc.buffer = buffer;
      splatSrc.loop = true;

      const splatFilter = ctx.createBiquadFilter();
      splatFilter.type = 'highpass';
      splatFilter.frequency.value = 2600;
      splatFilter.Q.value = 1.1;

      const splatGain = ctx.createGain();
      splatGain.gain.value = 0;

      splatSrc.connect(splatFilter);
      splatFilter.connect(splatGain);
      splatGain.connect(ctx.destination);
      splatSrc.start(ctx.currentTime + 0.35);

      // Subtle hydrodynamic motor/pressure rumble
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 68;
      const rGain = ctx.createGain();
      rGain.gain.value = 0;
      osc.connect(rGain);
      rGain.connect(ctx.destination);
      osc.start();

      this.sprayGain = gain;
      this.hissFilter = bandpass;
      this.splatterGain = splatGain;
      this.splatterFilter = splatFilter;
      this.rumbleGain = rGain;
      this.rumbleOsc = osc;
      this.unlocked = true;
    } catch {
      // Ignore audio failures in restricted browsers
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncContinuousGain();
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.syncContinuousGain();
  }

  public setToolMode(mode: 'foam' | 'rinse'): void {
    this.toolMode = mode;
    this.syncContinuousGain();
  }

  /** Crisp nozzle switch sound (bubbly pop for foam, metallic click for rinse) */
  public playToolSwitch(mode: 'foam' | 'rinse'): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = mode === 'foam' ? 'sine' : 'triangle';
    if (mode === 'foam') {
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.085);
    } else {
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.06);
    }
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.min(0.14, this.volume * 0.2), now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public setSpraying(isSpraying: boolean, intensity = 1, dirtRate = 0): void {
    this.active = isSpraying;
    this.dirtRate = Math.max(0, Math.min(1, dirtRate));
    if (this.hissFilter && this.ctx) {
      const targetFreq =
        this.toolMode === 'foam'
          ? 760 + Math.min(1.8, Math.max(0.4, intensity)) * 420
          : 1350 + Math.min(1.8, Math.max(0.4, intensity)) * 1050;
      this.hissFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.05);
      this.hissFilter.Q.setTargetAtTime(this.toolMode === 'foam' ? 1.05 : 0.65, this.ctx.currentTime, 0.05);
    }
    if (this.splatterFilter && this.ctx) {
      const splatFreq = this.toolMode === 'foam' ? 3800 + this.dirtRate * 900 : 2200 + this.dirtRate * 1600;
      this.splatterFilter.frequency.setTargetAtTime(splatFreq, this.ctx.currentTime, 0.04);
    }
    this.syncContinuousGain();
  }

  private syncContinuousGain(): void {
    if (!this.ctx || !this.sprayGain || !this.rumbleGain || !this.splatterGain) return;
    const now = this.ctx.currentTime;
    const isFoam = this.toolMode === 'foam';
    const target = this.muted || !this.active ? 0 : this.volume * (isFoam ? 0.25 : 0.36);
    const splatTarget = this.muted || !this.active ? 0 : this.volume * (isFoam ? 0.18 : 0.28 * this.dirtRate);
    const rumbleTarget = this.muted || !this.active ? 0 : this.volume * (isFoam ? 0.025 : 0.055);
    this.sprayGain.gain.setTargetAtTime(target, now, this.active ? 0.025 : 0.06);
    this.splatterGain.gain.setTargetAtTime(splatTarget, now, 0.03);
    this.rumbleGain.gain.setTargetAtTime(rumbleTarget, now, this.active ? 0.04 : 0.07);
    if (this.rumbleOsc) {
      this.rumbleOsc.frequency.setTargetAtTime(62 + this.volume * 26, now, 0.05);
    }
  }

  /** Crisp high-pressure blast transient for Feed single taps */
  public playBurst(flowRatio = 1): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900 + flowRatio * 650, now);
    filter.frequency.exponentialRampToValueAtTime(3200, now + 0.055);
    filter.frequency.exponentialRampToValueAtTime(1150, now + 0.32);
    filter.Q.value = 0.85;

    const gain = this.ctx.createGain();
    const peak = Math.min(0.68, this.volume * 0.66);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.016);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.34);
  }

  /** Bright metallic ding when reaching 100% cleanliness */
  public playFinishDing(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1318.5, now);
    osc.frequency.exponentialRampToValueAtTime(1567.98, now + 0.14);

    const overtone = this.ctx.createOscillator();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(2637.0, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.min(0.18, this.volume * 0.25), now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);

    osc.connect(gain);
    overtone.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.78);
    overtone.stop(now + 0.78);
  }

  /** Subtle warm chime when Feed unlocks the Detail CTA after 3 taps */
  public playUnlockChime(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.075);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + i * 0.075);
      gain.gain.linearRampToValueAtTime(Math.min(0.18, this.volume * 0.22), now + i * 0.075 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.075 + 0.42);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.075);
      osc.stop(now + i * 0.075 + 0.44);
    });
  }

  /** Warm celebratory arpeggio when cleanliness finishes */
  public playVictoryFanfare(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const start = now + i * 0.09;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(Math.min(0.22, this.volume * 0.3), start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.7);
    });
  }

  public dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // Ignore
    }
    this.ctx = null;
  }
}
