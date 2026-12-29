/* ============================================================
 * Cuckoo Stroboscope — Physics, Sampling & Level Definitions
 * Models authentic wagon-wheel aliasing (forward/reverse drift,
 * fundamental 1× lock, and 0.5× / 2× harmonic double-images).
 * ============================================================ */
(function (global) {
  "use strict";

  var TWO_PI = Math.PI * 2;
  var ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

  function wrapAngle(a) {
    var r = a % TWO_PI;
    return r < 0 ? r + TWO_PI : r;
  }

  function signedAngleDiff(a, b) {
    var d = (a - b + Math.PI) % TWO_PI;
    if (d < 0) d += TWO_PI;
    return d - Math.PI;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function romanHour(h) {
    return ROMAN[clamp(h - 1, 0, 11)];
  }

  /* 12 handcrafted escalating clockwork hours */
  function getHourConfig(hour) {
    var h = clamp(hour, 1, 12);
    var table = [
      // h, rpm,  slots, timer, driftAmp, driftFreq, innerSlots, startStrobe
      { rpm: 28, slots: 6,  timer: 65, driftAmp: 0,    driftFreq: 0.0,  innerSlots: 3,  hint: "Tune strobe until the spinning disc stands still." },
      { rpm: 36, slots: 6,  timer: 60, driftAmp: 0,    driftFreq: 0.0,  innerSlots: 3,  hint: "Reverse drift means your strobe Hz is slightly too fast." },
      { rpm: 32, slots: 8,  timer: 58, driftAmp: 0,    driftFreq: 0.0,  innerSlots: 4,  hint: "More slots raise the lock frequency (RPM × Slots / 60)." },
      { rpm: 45, slots: 6,  timer: 55, driftAmp: 0,    driftFreq: 0.0,  innerSlots: 3,  hint: "Watch out for 0.5× harmonic ghosts — aim for crisp 1×!" },
      { rpm: 42, slots: 8,  timer: 54, driftAmp: 0,    driftFreq: 0.0,  innerSlots: 4,  hint: "Hold Shift for delicate 0.05 Hz fine tuning." },
      { rpm: 50, slots: 6,  timer: 52, driftAmp: 1.8,  driftFreq: 0.25, innerSlots: 3,  hint: "Gentle mainspring sway detected — track the lock!" },
      { rpm: 48, slots: 8,  timer: 50, driftAmp: 2.1,  driftFreq: 0.30, innerSlots: 4,  hint: "Use Q / E to nudge phase when the bird is nearly steady." },
      { rpm: 54, slots: 9,  timer: 48, driftAmp: 2.2,  driftFreq: 0.32, innerSlots: 3,  hint: "Nine-slot escapement: sharp resonance window ahead." },
      { rpm: 60, slots: 8,  timer: 46, driftAmp: 2.6,  driftFreq: 0.35, innerSlots: 4,  hint: "Watch the inner chime pegs for true single-image lock." },
      { rpm: 55, slots: 10, timer: 45, driftAmp: 2.9,  driftFreq: 0.38, innerSlots: 5,  hint: "Ten-slot brass wheel — master the fine dial." },
      { rpm: 64, slots: 10, timer: 44, driftAmp: 3.3,  driftFreq: 0.42, innerSlots: 5,  hint: "High tension! Sync the golden cuckoo cleanly at XII." },
      { rpm: 72, slots: 9,  timer: 42, driftAmp: 3.8,  driftFreq: 0.45, innerSlots: 3,  hint: "Midnight Grand Chime — steady the crown wheel!" }
    ];
    var cfg = table[h - 1];
    var slotHz = (cfg.rpm * cfg.slots) / 60;
    // Choose a clearly drifting initial strobe frequency
    var offset = (h % 2 === 0 ? -1 : 1) * (1.15 + (h % 3) * 0.35);
    var startStrobe = clamp(Math.round((slotHz + offset) * 20) / 20, 0.8, 11.5);
    return {
      hour: h,
      roman: romanHour(h),
      baseRpm: cfg.rpm,
      slots: cfg.slots,
      innerSlots: cfg.innerSlots,
      timer: cfg.timer,
      driftAmp: cfg.driftAmp,
      driftFreq: cfg.driftFreq,
      hint: cfg.hint,
      startStrobe: startStrobe
    };
  }

  class StrobeEngine {
    constructor() {
      this.trueAngle = 0;         // Continuous physical rotor angle (rad)
      this.strobeAngle = 0;       // Last sampled angle seen during strobe flash
      this.phaseOffset = 0;       // Player nudge offset (rad)
      this.ghosts = [];           // Recent sampled exposures [{ angle, alpha, age }]
      this.maxGhosts = 10;
      this.trailStrength = 0.65;  // 0..1 persistence intensity

      this.baseRpm = 28;
      this.currentRpm = 28;
      this.slots = 6;
      this.innerSlots = 3;
      this.driftAmp = 0;
      this.driftFreq = 0;
      this.elapsed = 0;

      this.strobeHz = 4.0;        // Player-controlled lamp frequency (Hz)
      this.flashAccum = 0;        // Accumulator for strobe sampling
      this.lampPulse = 0;         // Gentle dial-only glow pulse (0..1, PSE safe)
      this.pulseJustFired = false;

      // Derived optical readouts
      this.slotHz = (this.baseRpm * this.slots) / 60;
      this.apparentRatio = 0;
      this.apparentDegPerSec = 0;
      this.harmonicType = "none"; // "fundamental" | "sub" | "super" | "none"
      this.lockQuality = 0;       // 0..1
      this.syncLabel = "DRIFTING";
      this.gateAligned = false;
      this.gateErrorDeg = 180;
    }

    configure(opts) {
      this.baseRpm = opts.baseRpm || 30;
      this.currentRpm = this.baseRpm;
      this.slots = opts.slots || 6;
      this.innerSlots = opts.innerSlots || Math.max(2, Math.floor(this.slots / 2));
      this.driftAmp = opts.driftAmp || 0;
      this.driftFreq = opts.driftFreq || 0;
      this.strobeHz = opts.startStrobe !== undefined ? opts.startStrobe : this.strobeHz;
      this.elapsed = 0;
      this.flashAccum = 0;
      this.phaseOffset = 0;
      this.trueAngle = opts.startAngle !== undefined ? opts.startAngle : Math.PI * 0.4;
      this.strobeAngle = this.trueAngle;
      this.ghosts = [{ angle: this.trueAngle, alpha: 1, age: 0 }];
      this.lampPulse = 0.6;
      this._computeMetrics();
    }

    setStrobeHz(hz) {
      this.strobeHz = clamp(Math.round(hz * 100) / 100, 0.5, 12.0);
      this._computeMetrics();
    }

    nudgePhase(deltaRad) {
      this.phaseOffset = wrapAngle(this.phaseOffset + deltaRad);
      // Reflect nudge immediately in visible strobe frame so control feels crisp
      this.strobeAngle = wrapAngle(this.strobeAngle + deltaRad);
      for (var i = 0; i < this.ghosts.length; i++) {
        this.ghosts[i].angle = wrapAngle(this.ghosts[i].angle + deltaRad);
      }
      this._computeMetrics();
    }

    update(dt, isLab) {
      this.elapsed += dt;
      this.pulseJustFired = false;

      // Optional subtle mainspring sway in higher hours
      if (!isLab && this.driftAmp > 0) {
        this.currentRpm = this.baseRpm + Math.sin(this.elapsed * this.driftFreq * TWO_PI) * this.driftAmp;
      } else {
        this.currentRpm = this.baseRpm;
      }

      // Advance true continuous rotor angle
      var omega = (this.currentRpm / 60) * TWO_PI; // rad/s
      this.trueAngle = wrapAngle(this.trueAngle + omega * dt);

      // Decay existing phosphor-ghost afterimages smoothly
      var decayRate = 1.6 + (1 - this.trailStrength) * 5.2;
      for (var i = this.ghosts.length - 1; i >= 0; i--) {
        this.ghosts[i].age += dt;
        this.ghosts[i].alpha -= dt * decayRate * 0.45;
        if (this.ghosts[i].alpha <= 0.03) {
          this.ghosts.splice(i, 1);
        }
      }

      // Sample strobe exposures at exact strobeHz period
      var period = 1 / Math.max(0.5, this.strobeHz);
      this.flashAccum += dt;
      var maxSamples = 4; // Avoid spiral on frame hitch
      var samples = 0;
      while (this.flashAccum >= period && samples < maxSamples) {
        this.flashAccum -= period;
        samples++;
        // Interpolate true rotor angle slightly back to exact flash instant
        var overshoot = this.flashAccum;
        var sampleAngle = wrapAngle(this.trueAngle + this.phaseOffset - omega * overshoot);
        this.strobeAngle = sampleAngle;
        this.ghosts.unshift({ angle: sampleAngle, alpha: 1.0, age: 0 });
        if (this.ghosts.length > this.maxGhosts) {
          this.ghosts.pop();
        }
        this.lampPulse = 1.0;
        this.pulseJustFired = true;
      }

      // Gentle smooth fade on dial-only lamp glow
      this.lampPulse = Math.max(0, this.lampPulse - dt * 5.2);

      this._computeMetrics();
    }

    /* Fundamental slot-pass frequency and wagon-wheel aliasing math */
    _computeMetrics() {
      this.slotHz = (this.currentRpm * this.slots) / 60;
      var slotStepRad = TWO_PI / this.slots;
      var ratio = this.slotHz / Math.max(0.5, this.strobeHz);

      // Check closest integer or half-integer harmonic for apparent motion
      var nearestFund = Math.max(1, Math.round(ratio));
      // Apparent angular slip per strobe flash (in radians) relative to fundamental slot spacing
      var fracErr = ratio - Math.round(ratio); // -0.5 .. +0.5
      // Positive slip => disc moves forward between flashes (strobe too slow)
      // Negative slip => disc moves backward between flashes (strobe too fast)
      var slipRadPerSec = fracErr * slotStepRad * this.strobeHz;
      this.apparentDegPerSec = (slipRadPerSec * 180) / Math.PI;
      this.apparentRatio = ratio;

      // Classify harmonic lock type
      var fundErr = Math.abs(this.strobeHz - this.slotHz);
      var fundRel = fundErr / Math.max(0.5, this.slotHz);
      var subErr = Math.abs(this.strobeHz - this.slotHz * 0.5);
      var subRel = subErr / Math.max(0.5, this.slotHz * 0.5);
      var superErr = Math.abs(this.strobeHz - this.slotHz * 2.0);
      var superRel = superErr / Math.max(0.5, this.slotHz * 2.0);

      if (fundRel < 0.032) {
        this.harmonicType = "fundamental";
        this.lockQuality = clamp(1 - fundRel / 0.032, 0.55, 1);
        this.syncLabel = fundRel < 0.014 ? "LOCKED 1×" : "STEADY 1×";
      } else if (fundRel < 0.085) {
        this.harmonicType = "near";
        this.lockQuality = clamp(1 - fundRel / 0.14, 0.25, 0.55);
        this.syncLabel = "ALMOST";
      } else if (subRel < 0.045) {
        this.harmonicType = "sub";
        this.lockQuality = 0.35;
        this.syncLabel = "GHOST ½×";
      } else if (superRel < 0.045 && nearestFund === 1) {
        this.harmonicType = "super";
        this.lockQuality = 0.4;
        this.syncLabel = "DOUBLE 2×";
      } else {
        this.harmonicType = "none";
        this.lockQuality = 0;
        this.syncLabel = this.strobeHz < this.slotHz ? "FWD DRIFT" : "REV DRIFT";
      }

      // Check whether ANY primary golden cuckoo slot (or the #0 crown cuckoo) is aligned with top XII gate (-PI/2)
      // Since our wheel draws 1 golden cuckoo badge every slotStepRad? No: let's place 1 golden cuckoo every 1 slot
      // on the outer ring, OR 1 distinct Crown Cuckoo + slot markers so phase alignment is clear and fun!
      // Using slot symmetry: every painted slot has a small brass pointer, and the 12-o'clock arch checks
      // the closest primary marker (spaced evenly by slotStepRad so freezing cleanly always puts a bird near the arch).
      var angleInSlot = wrapAngle(this.strobeAngle);
      var mod = angleInSlot % slotStepRad;
      var distToZero = Math.min(mod, slotStepRad - mod);
      this.gateErrorDeg = (distToZero * 180) / Math.PI;
      var gateWindowDeg = Math.max(9, Math.min(18, (360 / this.slots) * 0.24));
      this.gateAligned = this.gateErrorDeg <= gateWindowDeg;
    }

    /* Normalized needle deflection (-1..+1): left = strobe too slow, right = too fast */
    getNeedleOffset() {
      var rel = (this.strobeHz - this.slotHz) / Math.max(1.0, this.slotHz * 0.45);
      return clamp(rel, -1, 1);
    }

    /* Evaluates a player's CHIME pull */
    evaluateChime() {
      var fundRel = Math.abs(this.strobeHz - this.slotHz) / Math.max(0.5, this.slotHz);
      if (this.harmonicType === "sub") {
        return { ok: false, reason: "½× Sub-harmonic ghost! Double your strobe Hz.", score: 0, tier: "harmonic" };
      }
      if (this.harmonicType === "super") {
        return { ok: false, reason: "2× Double exposure! Halve your strobe Hz.", score: 0, tier: "harmonic" };
      }
      if (fundRel > 0.085) {
        var dir = this.strobeHz < this.slotHz ? "Raise" : "Lower";
        return { ok: false, reason: "Still drifting — " + dir + " strobe Hz to freeze!", score: 0, tier: "drift" };
      }
      if (!this.gateAligned) {
        return { ok: false, reason: "Frozen, but misaligned! Nudge Q / E into the arch.", score: 0, tier: "phase" };
      }

      var isPerfect = fundRel < 0.018 && this.gateErrorDeg < 6.5;
      var syncBonus = Math.round((1 - fundRel / 0.085) * 400);
      var phaseBonus = Math.round(clamp(1 - this.gateErrorDeg / 18, 0, 1) * 250);
      return {
        ok: true,
        isPerfect: isPerfect,
        tier: isPerfect ? "perfect" : "good",
        baseScore: 300 + syncBonus + phaseBonus,
        reason: isPerfect ? "PERFECT FREEZE!" : "Clean Chime!"
      };
    }

    /* Effective ghost count for double-exposure feel at 2× harmonic */
    getVisibleExposures(lightMode) {
      if (lightMode === "steady") {
        return [{ angle: wrapAngle(this.trueAngle + this.phaseOffset), alpha: 1.0, age: 0 }];
      }
      if (this.ghosts.length === 0) {
        return [{ angle: this.strobeAngle, alpha: 1.0, age: 0 }];
      }
      // Always keep freshest sampled angle crisp at full opacity
      var out = [{ angle: this.strobeAngle, alpha: 1.0, age: 0 }];
      var strength = this.trailStrength;
      if (strength > 0.01) {
        for (var i = 1; i < this.ghosts.length; i++) {
          var g = this.ghosts[i];
          var a = clamp(g.alpha * strength * 0.58, 0, 0.58);
          if (a > 0.03) {
            out.push({ angle: g.angle, alpha: a, age: g.age });
          }
        }
      }
      // If hovering on 2× harmonic, add a faint physical half-slot ghost to teach aliasing visually
      if (this.harmonicType === "super") {
        out.push({
          angle: wrapAngle(this.strobeAngle + Math.PI / this.slots),
          alpha: 0.42,
          age: 0.05
        });
      }
      return out;
    }
  }

  global.StrobeEngine = StrobeEngine;
  global.StrobeLevels = {
    getHourConfig: getHourConfig,
    romanHour: romanHour
  };
  global.StrobeMath = {
    wrapAngle: wrapAngle,
    signedAngleDiff: signedAngleDiff,
    clamp: clamp
  };
})(window);
