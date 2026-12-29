/* ============================================================
 * Cuckoo Stroboscope — Steampunk Clockmaker Player & Platforms
 * Smooth horizontal acceleration/friction, gravity, coyote time,
 * jump buffering, and swept AABB platform landing.
 * ============================================================ */
(function (global) {
  "use strict";

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  class ClockmakerPlayer {
    constructor() {
      this.w = 26;
      this.h = 38;
      this.x = 200;
      this.y = 300;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1; // 1 right, -1 left
      this.onGround = false;
      this.coyoteTimer = 0;
      this.jumpBuffer = 0;
      this.walkCycle = 0;

      // Responsive platformer physics
      this.accel = 2400;
      this.airAccel = 1750;
      this.maxSpeed = 270;
      this.sprintMult = 1.45;
      this.friction = 1950;
      this.gravity = 1180;
      this.maxFall = 780;
      this.jumpSpeed = 505;

      this.worldW = 960;
      this.worldH = 520;
      this.platforms = [];
      this.gears = [];
      this.gearsFrozen = false;
      this.gearHitCooldown = 0;

      // Energy & Recharge Pads
      this.dashEnergy = 100;
      this.strobeEnergy = 100;
      this.rechargePads = [];
      this.activePad = null; // "strobe" | "dash" | null
    }

    resize(w, h) {
      var prevH = this.worldH || h;
      this.worldW = Math.max(280, w);
      this.worldH = Math.max(240, h);
      var floorY = this.worldH - 18;

      // Build brass & copper workshop platforms
      this.platforms = [
        // Main workshop floor (solid)
        { x: 0, y: floorY, w: this.worldW, h: 24, solid: true },
        // Left copper catwalk
        { x: Math.max(16, this.worldW * 0.06), y: floorY - 92, w: Math.min(165, this.worldW * 0.22), h: 12, solid: false },
        // Right copper catwalk
        { x: this.worldW - Math.max(16, this.worldW * 0.06) - Math.min(165, this.worldW * 0.22), y: floorY - 92, w: Math.min(165, this.worldW * 0.22), h: 12, solid: false },
        // Upper brass observation ledge (left)
        { x: Math.max(24, this.worldW * 0.14), y: floorY - 178, w: Math.min(130, this.worldW * 0.18), h: 12, solid: false },
        // Upper brass observation ledge (right)
        { x: this.worldW - Math.max(24, this.worldW * 0.14) - Math.min(130, this.worldW * 0.18), y: floorY - 178, w: Math.min(130, this.worldW * 0.18), h: 12, solid: false }
      ];

      // Flashing stroboscope gears along the workshop crossing
      var gearR = Math.max(22, Math.min(34, this.worldW * 0.036));
      this.gears = [
        { x: this.worldW * 0.38, y: floorY - gearR + 2, r: gearR, teeth: 10, angle: 0, speed: 3.4 },
        { x: this.worldW * 0.50, y: floorY - gearR * 1.15 + 2, r: gearR * 1.1, teeth: 12, angle: 0.4, speed: -3.8 },
        { x: this.worldW * 0.62, y: floorY - gearR + 2, r: gearR, teeth: 10, angle: 0.8, speed: 3.4 }
      ];

      // Brass & copper recharge pads on the workshop floor
      var padW = Math.max(54, Math.min(78, this.worldW * 0.08));
      this.rechargePads = [
        { type: "strobe", x: Math.max(16, this.worldW * 0.08), y: floorY - 7, w: padW, h: 7, label: "STROBE" },
        { type: "dash", x: this.worldW - Math.max(16, this.worldW * 0.08) - padW, y: floorY - 7, w: padW, h: 7, label: "DASH" }
      ];

      // Keep player inside new bounds without falling through floor
      this.x = clamp(this.x, 8, this.worldW - this.w - 8);
      if (this.y + this.h > floorY || Math.abs(this.worldH - prevH) > 1) {
        this.y = Math.min(this.y, floorY - this.h);
      }
    }

    reset() {
      var floorY = this.worldH - 18;
      this.x = clamp(this.worldW * 0.22, 16, this.worldW - this.w - 16);
      this.y = floorY - this.h;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1;
      this.onGround = true;
      this.coyoteTimer = 0;
      this.jumpBuffer = 0;
      this.walkCycle = 0;
    }

    requestJump() {
      this.jumpBuffer = 0.12;
    }

    cutJump() {
      if (this.vy < -160) {
        this.vy *= 0.58;
      }
    }

    update(dt, moveDir, isSprinting, isFastFall, strobeActive) {
      var dir = clamp(moveDir || 0, -1, 1);
      var canSprint = Boolean(isSprinting && dir !== 0 && this.dashEnergy > 0.5);
      var mult = canSprint ? this.sprintMult : 1;

      if (canSprint) {
        this.dashEnergy = Math.max(0, this.dashEnergy - 28 * dt);
      } else {
        this.dashEnergy = Math.min(100, this.dashEnergy + 4 * dt);
      }

      if (strobeActive) {
        this.strobeEnergy = Math.max(0, this.strobeEnergy - 5.5 * dt);
      } else {
        this.strobeEnergy = Math.min(100, this.strobeEnergy + 4 * dt);
      }

      // Smooth horizontal acceleration & deceleration
      if (dir !== 0) {
        this.facing = dir > 0 ? 1 : -1;
        var a = (this.onGround ? this.accel : this.airAccel) * mult;
        this.vx += dir * a * dt;
        this.vx = clamp(this.vx, -this.maxSpeed * mult, this.maxSpeed * mult);
      } else {
        var decel = (this.onGround ? this.friction : this.friction * 0.5) * dt;
        if (Math.abs(this.vx) <= decel) {
          this.vx = 0;
        } else {
          this.vx -= Math.sign(this.vx) * decel;
        }
      }

      // Coyote time & jump buffer
      if (this.onGround) {
        this.coyoteTimer = 0.14;
      } else {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }
      if (this.jumpBuffer > 0) {
        this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
      }

      if (this.jumpBuffer > 0 && this.coyoteTimer > 0) {
        this.vy = -this.jumpSpeed;
        this.onGround = false;
        this.coyoteTimer = 0;
        this.jumpBuffer = 0;
      }

      // Gravity (with optional fast-fall)
      var g = isFastFall && !this.onGround && this.vy > -60 ? this.gravity * 1.45 : this.gravity;
      this.vy = Math.min(this.maxFall, this.vy + g * dt);

      // Horizontal move & world bounds
      this.x += this.vx * dt;
      if (this.x < 8) {
        this.x = 8;
        if (this.vx < 0) this.vx = 0;
      } else if (this.x + this.w > this.worldW - 8) {
        this.x = this.worldW - this.w - 8;
        if (this.vx > 0) this.vx = 0;
      }

      if (this.gearHitCooldown > 0) {
        this.gearHitCooldown = Math.max(0, this.gearHitCooldown - dt);
      }

      // Update flashing gears (freeze when strobe is locked!)
      for (var gIdx = 0; gIdx < this.gears.length; gIdx++) {
        var gObj = this.gears[gIdx];
        if (!this.gearsFrozen) {
          gObj.angle += gObj.speed * dt;
        }
      }

      // Swept vertical move & proper platform landing (prevents tunneling)
      var prevBottom = this.y + this.h;
      this.y += this.vy * dt;
      var nextBottom = this.y + this.h;

      this.onGround = false;
      if (this.vy >= 0) {
        for (var i = 0; i < this.platforms.length; i++) {
          var p = this.platforms[i];
          var overlapX = (this.x + this.w - 4) > p.x && (this.x + 4) < (p.x + p.w);
          if (overlapX && prevBottom <= p.y + 4 && nextBottom >= p.y) {
            this.y = p.y - this.h;
            this.vy = 0;
            this.onGround = true;
            break;
          }
        }
        // When gears are frozen, they act as safe solid stepping bridges!
        if (!this.onGround && this.gearsFrozen) {
          for (var gi = 0; gi < this.gears.length; gi++) {
            var gr = this.gears[gi];
            var topY = gr.y - gr.r * 0.85;
            var overlapG = (this.x + this.w - 4) > (gr.x - gr.r * 0.85) && (this.x + 4) < (gr.x + gr.r * 0.85);
            if (overlapG && prevBottom <= topY + 6 && nextBottom >= topY) {
              this.y = topY - this.h;
              this.vy = 0;
              this.onGround = true;
              break;
            }
          }
        }
      }

      // If gears are spinning (not frozen), touching one knocks player back safely
      if (!this.gearsFrozen && this.gearHitCooldown <= 0) {
        var pcx = this.x + this.w * 0.5;
        var pcy = this.y + this.h * 0.55;
        for (var hi = 0; hi < this.gears.length; hi++) {
          var hg = this.gears[hi];
          var dx = pcx - hg.x;
          var dy = pcy - hg.y;
          var hitR = hg.r * 0.85 + 10;
          if (dx * dx + dy * dy < hitR * hitR) {
            this.gearHitCooldown = 0.55;
            this.vx = (dx >= 0 ? 1 : -1) * 260;
            this.vy = -280;
            this.onGround = false;
            break;
          }
        }
      }

      // Check recharge pads on floor
      this.activePad = null;
      var footY = this.y + this.h;
      var centerX = this.x + this.w * 0.5;
      for (var pi = 0; pi < this.rechargePads.length; pi++) {
        var pad = this.rechargePads[pi];
        if (centerX >= pad.x && centerX <= pad.x + pad.w && Math.abs(footY - (pad.y + 7)) <= 10) {
          this.activePad = pad.type;
          if (pad.type === "strobe") {
            this.strobeEnergy = Math.min(100, this.strobeEnergy + 38 * dt);
          } else if (pad.type === "dash") {
            this.dashEnergy = Math.min(100, this.dashEnergy + 42 * dt);
          }
          break;
        }
      }

      // Walk animation phase
      if (this.onGround && Math.abs(this.vx) > 8) {
        this.walkCycle += Math.abs(this.vx) * dt * 0.09;
      } else if (this.onGround) {
        this.walkCycle = 0;
      }
    }
  }

  global.ClockmakerPlayer = ClockmakerPlayer;
})(window);
