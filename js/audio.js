/* ============================================================
 * Cuckoo Stroboscope — Synthesized Web Audio Engine
 * Zero external audio assets; unlocks safely on user gesture.
 * ============================================================ */
(function (global) {
  "use strict";

  class CuckooAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.initialized = false;
    }

    unlock() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === "suspended") {
          this.ctx.resume().catch(function () {});
        }
        return;
      }
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.42;
        this.master.connect(this.ctx.destination);
        this.initialized = true;
      } catch (e) {
        this.ctx = null;
      }
    }

    setMuted(flag) {
      this.muted = Boolean(flag);
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.02);
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    _ready() {
      return this.initialized && this.ctx && this.master && !this.muted && this.ctx.state === "running";
    }

    /* Crisp wooden clock pendulum tick or tock */
    playTick(isTock) {
      if (!this._ready()) return;
      var t = this.ctx.currentTime;
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      var filter = this.ctx.createBiquadFilter();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(isTock ? 690 : 860, t);
      osc.frequency.exponentialRampToValueAtTime(isTock ? 180 : 230, t + 0.032);

      filter.type = "bandpass";
      filter.frequency.value = isTock ? 980 : 1280;
      filter.Q.value = 3.2;

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.045);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.055);
    }

    /* Very soft mechanical detent click when turning brass dial */
    playDetent(pitchScale) {
      if (!this._ready()) return;
      var t = this.ctx.currentTime;
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = "sine";
      var base = 1100 * Math.max(0.6, Math.min(1.6, pitchScale || 1));
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 0.45, t + 0.018);
      gain.gain.setValueAtTime(0.045, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.022);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.026);
    }

    /* Subtle warm stroboscope shutter click (low volume so never grating) */
    playStrobePulse(syncQuality) {
      if (!this._ready()) return;
      var t = this.ctx.currentTime;
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(syncQuality > 0.85 ? 520 : 280, t);
      osc.frequency.exponentialRampToValueAtTime(120, t + 0.016);
      gain.gain.setValueAtTime(syncQuality > 0.85 ? 0.032 : 0.014, t);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.022);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.025);
    }

    /* Classic carved wooden flute "Cuck-oo!" two-tone bellows call */
    playCuckoo(reps) {
      if (!this._ready()) return;
      var count = Math.max(1, Math.min(3, reps || 1));
      var now = this.ctx.currentTime;

      for (var i = 0; i < count; i++) {
        var baseTime = now + i * 0.56;
        // First note: "Cuck" (E5 ~ 659 Hz)
        this._flutePipe(baseTime, 659.25, 645, 0.17, 0.42);
        // Second note: "oo!" (C5 ~ 523 Hz, slightly fuller)
        this._flutePipe(baseTime + 0.19, 523.25, 514, 0.28, 0.48);
      }
    }

    _flutePipe(startTime, freqStart, freqEnd, dur, peak) {
      var osc = this.ctx.createOscillator();
      var overtone = this.ctx.createOscillator();
      var overGain = this.ctx.createGain();
      var gain = this.ctx.createGain();
      var lpf = this.ctx.createBiquadFilter();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freqStart * 1.015, startTime);
      osc.frequency.exponentialRampToValueAtTime(freqStart, startTime + 0.025);
      osc.frequency.linearRampToValueAtTime(freqEnd, startTime + dur);

      overtone.type = "triangle";
      overtone.frequency.setValueAtTime(freqStart * 2.0, startTime);
      overGain.gain.value = 0.09;

      lpf.type = "lowpass";
      lpf.frequency.value = 1850;

      gain.gain.setValueAtTime(0.0005, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + 0.018);
      gain.gain.setValueAtTime(peak * 0.88, startTime + dur * 0.65);
      gain.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);

      osc.connect(lpf);
      overtone.connect(overGain);
      overGain.connect(lpf);
      lpf.connect(gain);
      gain.connect(this.master);

      osc.start(startTime);
      overtone.start(startTime);
      osc.stop(startTime + dur + 0.03);
      overtone.stop(startTime + dur + 0.03);
    }

    /* Warm tubular brass clock chime for a clean lock */
    playChime(isPerfect) {
      if (!this._ready()) return;
      var t = this.ctx.currentTime;
      var partials = isPerfect ? [523.25, 1046.5, 1567.98, 2093] : [440, 880, 1320];
      partials.forEach(function (freq, idx) {
        var osc = this.ctx.createOscillator();
        var gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        var amp = (isPerfect ? 0.24 : 0.16) / (idx + 1);
        var decay = (isPerfect ? 1.4 : 0.9) / (1 + idx * 0.35);
        gain.gain.setValueAtTime(0.0005, t);
        gain.gain.linearRampToValueAtTime(amp, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0005, t + decay);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(t);
        osc.stop(t + decay + 0.05);
      }, this);
    }

    /* Dull spring clunk when player pulls chime while drifting/misaligned */
    playMisfire() {
      if (!this._ready()) return;
      var t = this.ctx.currentTime;
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(165, t);
      osc.frequency.exponentialRampToValueAtTime(68, t + 0.22);

      var filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 340;

      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.24);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.26);
    }

    /* Short triumphant arpeggio on Hour XII victory */
    playVictory() {
      if (!this._ready()) return;
      var notes = [523.25, 659.25, 783.99, 1046.5];
      var now = this.ctx.currentTime;
      notes.forEach(function (freq, i) {
        this._flutePipe(now + i * 0.14, freq, freq, 0.42, 0.28);
      }, this);
      this.playChime(true);
    }
  }

  global.CuckooAudio = CuckooAudio;
})(window);
