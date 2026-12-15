/**
 * Tiny procedural engine synth: two oscillators, filtered noise wind and a
 * boost layer. Nothing is created until the user turns sound on.
 */
export class EngineAudio {
  constructor() {
    this.ctx = null;
    this.nodes = null;
    this.on = false;
  }

  async toggle() {
    try {
      if (!this.ctx) this._build();
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      this.on = !this.on;
      this._applyGain();
      return this.on;
    } catch (err) {
      console.warn('Audio unavailable', err);
      return false;
    }
  }

  _build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('WebAudio unsupported');
    const ctx = new AC();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // engine drone
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 46;
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 69;

    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 200;
    engineFilter.Q.value = 1.2;

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.18;

    osc1.connect(engineFilter);
    osc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);

    // wind noise
    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.4;
    }

    const wind = ctx.createBufferSource();
    wind.buffer = noiseBuf;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 520;
    windFilter.Q.value = 0.55;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.05;
    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);

    // boost hiss
    const boostNoise = ctx.createBufferSource();
    boostNoise.buffer = noiseBuf;
    boostNoise.loop = true;
    const boostFilter = ctx.createBiquadFilter();
    boostFilter.type = 'bandpass';
    boostFilter.frequency.value = 1900;
    boostFilter.Q.value = 1.1;
    const boostGain = ctx.createGain();
    boostGain.gain.value = 0;
    boostNoise.connect(boostFilter);
    boostFilter.connect(boostGain);
    boostGain.connect(master);

    // low sub thump for boost
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 54;
    const subGain = ctx.createGain();
    subGain.gain.value = 0;
    sub.connect(subGain);
    subGain.connect(master);

    osc1.start();
    osc2.start();
    wind.start();
    boostNoise.start();
    sub.start();

    this.nodes = {
      master,
      osc1,
      osc2,
      engineFilter,
      engineGain,
      windFilter,
      windGain,
      boostFilter,
      boostGain,
      sub,
      subGain,
    };
  }

  _applyGain() {
    if (!this.nodes) return;
    const t = this.ctx.currentTime;
    this.nodes.master.gain.setTargetAtTime(this.on ? 0.62 : 0, t, 0.09);
  }

  update(speed, boost, paused) {
    if (!this.ctx || !this.nodes || !this.on) return;
    const t = this.ctx.currentTime;
    const s = paused ? 0.12 : speed;
    const b = paused ? 0 : boost;
    const { osc1, osc2, engineFilter, engineGain, windFilter, windGain, boostFilter, boostGain, sub, subGain, master } = this.nodes;
    const f = 43 + s * 30 + b * 62;
    osc1.frequency.setTargetAtTime(f, t, 0.08);
    osc2.frequency.setTargetAtTime(f * 1.5 + 2.5, t, 0.08);
    engineFilter.frequency.setTargetAtTime(170 + s * 260 + b * 760, t, 0.09);
    engineGain.gain.setTargetAtTime(0.16 + b * 0.06, t, 0.1);
    windFilter.frequency.setTargetAtTime(430 + s * 520 + b * 950, t, 0.1);
    windGain.gain.setTargetAtTime(0.035 + s * 0.085 + b * 0.12, t, 0.12);
    boostFilter.frequency.setTargetAtTime(1500 + b * 1400, t, 0.12);
    boostGain.gain.setTargetAtTime(b * 0.19, t, 0.08);
    sub.frequency.setTargetAtTime(48 + b * 26, t, 0.1);
    subGain.gain.setTargetAtTime(b * 0.11, t, 0.08);
    master.gain.setTargetAtTime(this.on ? (paused ? 0.34 : 0.62) : 0, t, 0.1);
  }
}
