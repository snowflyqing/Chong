/**
 * Offline 44.1kHz MP3 audio engine using local bundled MP3 files via HTMLAudioElement.
 * Zero runtime audio synthesis (Douyin Mini-Site compliant).
 */

import waterSprayUrl from '../assets/audio/water-spray.mp3';
import foamSprayUrl from '../assets/audio/foam-spray.mp3';
import waterBurstUrl from '../assets/audio/water-burst.mp3';
import toolSwitchUrl from '../assets/audio/tool-switch.mp3';
import unlockChimeUrl from '../assets/audio/unlock-chime.mp3';
import victoryFanfareUrl from '../assets/audio/victory-fanfare.mp3';

function createAudioElement(src: string, loop = false): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  try {
    const audio = new Audio(src);
    audio.loop = loop;
    audio.preload = 'auto';
    audio.setAttribute('playsinline', 'true');
    return audio;
  } catch {
    return null;
  }
}

export class WasherAudioEngine {
  private waterLoop: HTMLAudioElement | null = null;
  private foamLoop: HTMLAudioElement | null = null;
  private burstPool: HTMLAudioElement[] = [];
  private burstCursor = 0;
  private switchAudio: HTMLAudioElement | null = null;
  private chimePool: HTMLAudioElement[] = [];
  private chimeCursor = 0;
  private victoryAudio: HTMLAudioElement | null = null;

  private muted = false;
  private unlocked = false;
  private volume = 0.5;
  private active = false;
  private dirtRate = 0;
  private toolMode: 'foam' | 'rinse' = 'rinse';

  constructor() {
    this.waterLoop = createAudioElement(waterSprayUrl, true);
    this.foamLoop = createAudioElement(foamSprayUrl, true);

    for (let i = 0; i < 3; i++) {
      const b = createAudioElement(waterBurstUrl, false);
      if (b) this.burstPool.push(b);
    }
    for (let i = 0; i < 2; i++) {
      const c = createAudioElement(unlockChimeUrl, false);
      if (c) this.chimePool.push(c);
    }
    this.switchAudio = createAudioElement(toolSwitchUrl, false);
    this.victoryAudio = createAudioElement(victoryFanfareUrl, false);
  }

  private safePlay(el: HTMLAudioElement | null, vol: number): void {
    if (!el || this.muted) return;
    try {
      el.volume = Math.max(0, Math.min(1, vol));
      el.currentTime = 0;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => undefined);
      }
    } catch {
      // Ignore autoplay blocks in restricted browsers
    }
  }

  public unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;

    // Prime loop elements silently on first user gesture so continuous spray starts lag-free
    for (const el of [this.waterLoop, this.foamLoop]) {
      if (!el) continue;
      try {
        el.muted = true;
        const p = el.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (!this.active) {
              el.pause();
              el.currentTime = 0;
            }
            el.muted = this.muted;
          }).catch(() => {
            el.muted = this.muted;
          });
        } else {
          el.pause();
          el.currentTime = 0;
          el.muted = this.muted;
        }
      } catch {
        el.muted = this.muted;
      }
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.waterLoop) this.waterLoop.muted = muted;
    if (this.foamLoop) this.foamLoop.muted = muted;
    this.syncLoops();
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.syncLoops();
  }

  public setToolMode(mode: 'foam' | 'rinse'): void {
    this.toolMode = mode;
    this.syncLoops();
  }

  public playToolSwitch(_mode: 'foam' | 'rinse'): void {
    if (this.muted) return;
    this.unlock();
    this.safePlay(this.switchAudio, Math.min(0.65, 0.25 + this.volume * 0.4));
  }

  public setSpraying(isSpraying: boolean, intensity = 1, dirtRate = 0): void {
    this.active = isSpraying;
    this.dirtRate = Math.max(0, Math.min(1, dirtRate));
    const speedFactor = Math.max(0.88, Math.min(1.16, 0.92 + intensity * 0.12));
    if (this.waterLoop) this.waterLoop.playbackRate = speedFactor;
    if (this.foamLoop) this.foamLoop.playbackRate = 0.96 + (speedFactor - 1) * 0.5;
    this.syncLoops();
  }

  private syncLoops(): void {
    const isFoam = this.toolMode === 'foam';
    const waterVol = Math.min(
      1,
      this.volume * (0.58 + this.dirtRate * 0.24)
    );
    const foamVol = Math.min(1, this.volume * 0.52);

    const activeLoop = isFoam ? this.foamLoop : this.waterLoop;
    const idleLoop = isFoam ? this.waterLoop : this.foamLoop;

    if (idleLoop && !idleLoop.paused) {
      try {
        idleLoop.pause();
      } catch {
        // Ignore
      }
    }

    if (!activeLoop) return;
    if (this.muted || !this.active) {
      if (!activeLoop.paused) {
        try {
          activeLoop.pause();
        } catch {
          // Ignore
        }
      }
      return;
    }

    try {
      activeLoop.muted = false;
      activeLoop.volume = Math.max(0, Math.min(1, isFoam ? foamVol : waterVol));
      if (activeLoop.paused) {
        const p = activeLoop.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => undefined);
        }
      }
    } catch {
      // Ignore playback errors in restricted contexts
    }
  }

  public playBurst(flowRatio = 1): void {
    if (this.muted || this.burstPool.length === 0) return;
    this.unlock();
    const el = this.burstPool[this.burstCursor % this.burstPool.length];
    this.burstCursor += 1;
    el.playbackRate = Math.max(0.88, Math.min(1.15, 0.92 + flowRatio * 0.12));
    this.safePlay(el, Math.min(0.9, 0.42 + this.volume * 0.48));
  }

  public playFinishDing(): void {
    // Included inside victory-fanfare.mp3 opening sparkle chime
  }

  public playUnlockChime(): void {
    if (this.muted || this.chimePool.length === 0) return;
    this.unlock();
    const el = this.chimePool[this.chimeCursor % this.chimePool.length];
    this.chimeCursor += 1;
    this.safePlay(el, Math.min(0.85, 0.35 + this.volume * 0.45));
  }

  public playVictoryFanfare(): void {
    if (this.muted) return;
    this.unlock();
    this.safePlay(this.victoryAudio, Math.min(0.92, 0.42 + this.volume * 0.5));
  }

  public dispose(): void {
    const all: Array<HTMLAudioElement | null> = [
      this.waterLoop,
      this.foamLoop,
      this.switchAudio,
      this.victoryAudio,
      ...this.burstPool,
      ...this.chimePool,
    ];
    for (const el of all) {
      if (!el) continue;
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {
        // Ignore cleanup failures
      }
    }
    this.burstPool = [];
    this.chimePool = [];
  }
}
