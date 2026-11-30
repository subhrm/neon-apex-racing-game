export class WebAudioSynth {
  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.06, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  public startEngine(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.engineOsc) return;

      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.value = 55;

      filter.type = 'lowpass';
      filter.frequency.value = 320;

      gain.gain.value = this.muted ? 0 : 0.055;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();

      this.engineOsc = osc;
      this.engineGain = gain;
    } catch {
      // Ignore audio errors if blocked by browser autoplay policy
    }
  }

  public updateEngine(speedMs: number, maxSpeedMs: number, boosting: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain) return;
    if (this.muted) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      return;
    }
    const ratio = Math.min(1.2, speedMs / Math.max(1, maxSpeedMs));
    const freq = 52 + ratio * 135 + (boosting ? 35 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.06);
    this.engineGain.gain.setTargetAtTime(0.045 + ratio * 0.04, this.ctx.currentTime, 0.06);
  }

  public stopEngine(): void {
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  public playTone(freq: number, duration = 0.14, type: OscillatorType = 'sine', volume = 0.12): void {
    if (this.muted || !this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    } catch {
      // Ignore
    }
  }

  public playCountdownBeep(isGo: boolean): void {
    this.playTone(isGo ? 880 : 440, isGo ? 0.35 : 0.16, 'triangle', 0.14);
  }

  public playLapChime(): void {
    this.playTone(587.33, 0.12, 'sine', 0.12);
    setTimeout(() => this.playTone(880, 0.22, 'sine', 0.12), 110);
  }

  public playCollision(): void {
    this.playTone(95, 0.12, 'square', 0.09);
  }
}
