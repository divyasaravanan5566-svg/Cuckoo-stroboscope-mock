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
      this.exitReached = false;
      this.activeCheckpoint = null;
      this.coyoteTimer = 0;
      this.jumpBuffer = 0;
      this.walkCycle = 0;

      // Responsive platformer physics
      this.accel = 2650;
      this.airAccel = 2000;
      this.maxSpeed = 280;
      this.sprintMult = 1.48;
      this.friction = 2150;
      this.gravity = 1180;
      this.maxFall = 780;
      this.jumpSpeed = 520;

      this.worldW = 960;
      this.worldH = 520;
      this.platforms = [];
      this.lifts = [];
      this.obstacles = [];
      this.weights = [];
      this.gears = [];
      this.gearsFrozen = false;
      this.gearHitCooldown = 0;
      this.checkpoints = [];
      this.activeCheckpoint = null;
      this.exitDoor = null;
      this.exitReached = false;
      this.activeCheckpoint = null;
      this.currentLevel = 1;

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

      // Build solid floor sections with a friendly central gap + elevated catwalks
      var gapW = Math.max(84, this.worldW * 0.12);
      var leftFloorW = (this.worldW - gapW) * 0.5;
      var rightFloorX = leftFloorW + gapW;

      this.platforms = [
        // Left solid workshop floor
        { x: 0, y: floorY, w: leftFloorW, h: 24, solid: true },
        // Right solid workshop floor
        { x: rightFloorX, y: floorY, w: this.worldW - rightFloorX, h: 24, solid: true },
        // Left copper catwalk
        { x: Math.max(16, this.worldW * 0.06), y: floorY - 88, w: Math.min(165, this.worldW * 0.22), h: 12, solid: false },
        // Right copper catwalk
        { x: this.worldW - Math.max(16, this.worldW * 0.06) - Math.min(165, this.worldW * 0.22), y: floorY - 88, w: Math.min(165, this.worldW * 0.22), h: 12, solid: false },
        // Upper brass observation ledge (left)
        { x: Math.max(24, this.worldW * 0.14), y: floorY - 170, w: Math.min(130, this.worldW * 0.18), h: 12, solid: false },
        // Upper brass observation ledge (right)
        { x: this.worldW - Math.max(24, this.worldW * 0.14) - Math.min(130, this.worldW * 0.18), y: floorY - 170, w: Math.min(130, this.worldW * 0.18), h: 12, solid: false }
      ];

      // Moving brass lifts & horizontal shuttles for easy climbing & gap crossing
      this.lifts = [
        { baseX: leftFloorW - 48, baseY: floorY - 64, x: leftFloorW - 48, y: floorY - 64, w: 84, h: 11, dx: 0, dy: 0, ampX: 0, ampY: 52, speed: 1.35, phase: 0 },
        { baseX: rightFloorX - 36, baseY: floorY - 64, x: rightFloorX - 36, y: floorY - 64, w: 84, h: 11, dx: 0, dy: 0, ampX: 0, ampY: 52, speed: 1.35, phase: Math.PI }
      ];
      if (this.currentLevel >= 2) {
        this.lifts.push(
          { baseX: this.worldW * 0.50 - 42, baseY: floorY - 122, x: this.worldW * 0.50 - 42, y: floorY - 122, w: 84, h: 11, dx: 0, dy: 0, ampX: Math.min(72, this.worldW * 0.08), ampY: 0, speed: 1.25, phase: 0 }
        );
      }

      // Clockwork obstacles (bobbing brass steam-pistons)
      this.obstacles = [
        { baseX: this.worldW * 0.28, baseY: floorY - 46, x: this.worldW * 0.28, y: floorY - 46, r: 12, ampY: 22, speed: 2.2, phase: 0 },
        { baseX: this.worldW * 0.72, baseY: floorY - 46, x: this.worldW * 0.72, y: floorY - 46, r: 12, ampY: 22, speed: 2.2, phase: Math.PI }
      ];

      // Flashing stroboscope gears along the workshop crossing (2 on Level 1, 4 on Level 2)
      var gearR = Math.max(22, Math.min(34, this.worldW * 0.036));
      if (this.currentLevel === 1) {
        this.gears = [
          { x: this.worldW * 0.44, y: floorY - gearR + 2, r: gearR, teeth: 10, angle: 0, speed: 3.0 },
          { x: this.worldW * 0.56, y: floorY - gearR + 2, r: gearR, teeth: 10, angle: 0.5, speed: -3.0 }
        ];
      } else if (this.currentLevel === 2) {
        this.gears = [
          { x: this.worldW * 0.36, y: floorY - gearR + 2, r: gearR, teeth: 10, angle: 0, speed: 3.2 },
          { x: this.worldW * 0.45, y: floorY - gearR * 1.12 + 2, r: gearR * 1.05, teeth: 12, angle: 0.4, speed: -3.5 },
          { x: this.worldW * 0.55, y: floorY - gearR * 1.12 + 2, r: gearR * 1.05, teeth: 12, angle: 0.8, speed: 3.5 },
          { x: this.worldW * 0.64, y: floorY - gearR + 2, r: gearR, teeth: 10, angle: 1.2, speed: -3.2 }
        ];
      } else if (this.currentLevel >= 5) {
        this.gears = [
          { x: this.worldW * 0.33, y: floorY - gearR + 2, r: gearR, teeth: 10, angle: 0, speed: 3.6 },
          { x: this.worldW * 0.415, y: floorY - gearR * 1.12 + 2, r: gearR * 1.05, teeth: 12, angle: 0.3, speed: -3.9 },
          { x: this.worldW * 0.50, y: floorY - gearR * 1.2 + 2, r: gearR * 1.1, teeth: 12, angle: 0.6, speed: 4.1 },
          { x: this.worldW * 0.585, y: floorY - gearR * 1.12 + 2, r: gearR * 1.05, teeth: 12, angle: 0.9, speed: -3.9 },
          { x: this.worldW * 0.67, y: floorY - gearR + 2, r: gearR, teeth: 10, angle: 1.2, speed: 3.6 }
        ];
      } else {
        this.gears = [
          { x: this.worldW * 0.38, y: floorY - gearR + 2, r: gearR, teeth: 10, angle: 0, speed: 3.4 },
          { x: this.worldW * 0.50, y: floorY - gearR * 1.15 + 2, r: gearR * 1.1, teeth: 12, angle: 0.4, speed: -3.8 },
          { x: this.worldW * 0.62, y: floorY - gearR + 2, r: gearR, teeth: 10, angle: 0.8, speed: 3.4 }
        ];
      }

      // Moving cuckoo weights on Level 4+
      if (this.currentLevel >= 4) {
        this.weights = [
          { baseX: this.worldW * 0.34, baseY: floorY - 110, x: this.worldW * 0.34, y: floorY - 110, w: 18, h: 28, ampY: 48, speed: 2.1, phase: 0 },
          { baseX: this.worldW * 0.66, baseY: floorY - 110, x: this.worldW * 0.66, y: floorY - 110, w: 18, h: 28, ampY: 48, speed: 2.1, phase: Math.PI }
        ];
      } else {
        this.weights = [];
      }
      // Clean Attic Exit Arch (top of tower on Level 3+, right platform on Levels 1-2)
      if (this.currentLevel >= 3) {
        var towerTopY = Math.max(82, floorY - 236);
        this.platforms.push(
          { x: this.worldW * 0.68, y: towerTopY, w: Math.min(130, this.worldW * 0.18), h: 12, solid: false }
        );
        this.checkpoints = [
          { x: Math.max(32, this.worldW * 0.16), y: floorY - 170, active: false }
        ];
        this.exitDoor = {
          x: this.worldW * 0.68 + 40,
          y: towerTopY - 54,
          w: 36,
          h: 54,
          isMaster: this.currentLevel >= 5
        };
      } else {
        this.checkpoints = [];
        this.exitDoor = {
          x: this.worldW - 64,
          y: floorY - 54,
          w: 36,
          h: 54
        };
      }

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

    configureLevel(levelNum) {
      this.currentLevel = levelNum || 1;
      this.resize(this.worldW, this.worldH);
      this.reset();
    }

    reset() {
      var floorY = this.worldH - 18;
      this.x = clamp(this.worldW * 0.22, 16, this.worldW - this.w - 16);
      this.y = floorY - this.h;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1;
      this.onGround = true;
      this.exitReached = false;
      this.activeCheckpoint = null;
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
        this.exitReached = false;
      this.activeCheckpoint = null;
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

      // Update moving lifts & clockwork obstacles
      for (var li = 0; li < this.lifts.length; li++) {
        var lf = this.lifts[li];
        lf.phase += lf.speed * dt;
        var nextX = lf.baseX + Math.sin(lf.phase) * lf.ampX;
        var nextY = lf.baseY + Math.sin(lf.phase) * lf.ampY;
        lf.dx = nextX - lf.x;
        lf.dy = nextY - lf.y;
        lf.x = nextX;
        lf.y = nextY;
      }
      for (var oi = 0; oi < this.obstacles.length; oi++) {
        var ob = this.obstacles[oi];
        ob.phase += ob.speed * dt;
        ob.y = ob.baseY + Math.sin(ob.phase) * ob.ampY;
      }
      for (var wi = 0; wi < this.weights.length; wi++) {
        var wt = this.weights[wi];
        wt.phase += wt.speed * dt;
        wt.y = wt.baseY + Math.sin(wt.phase) * wt.ampY;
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
        // Moving lift landing & carry
        if (!this.onGround) {
          for (var lfi = 0; lfi < this.lifts.length; lfi++) {
            var lft = this.lifts[lfi];
            var overlapL = (this.x + this.w - 4) > lft.x && (this.x + 4) < (lft.x + lft.w);
            if (overlapL && prevBottom <= lft.y + 8 && nextBottom >= lft.y - 2) {
              this.y = lft.y - this.h;
              this.x = clamp(this.x + lft.dx, 8, this.worldW - this.w - 8);
              this.vy = 0;
              this.onGround = true;
              break;
            }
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

      // Clockwork obstacle collision (gentle knockback)
      if (this.gearHitCooldown <= 0) {
        var ocx = this.x + this.w * 0.5;
        var ocy = this.y + this.h * 0.55;
        for (var obi = 0; obi < this.obstacles.length; obi++) {
          var obs = this.obstacles[obi];
          var odx = ocx - obs.x;
          var ody = ocy - obs.y;
          var orad = obs.r + 10;
          if (odx * odx + ody * ody < orad * orad) {
            this.gearHitCooldown = 0.55;
            this.vx = (odx >= 0 ? 1 : -1) * 240;
            this.vy = -260;
            this.onGround = false;
            break;
          }
        }
      }

      // Moving cuckoo weight collision (gentle knockback)
      if (this.gearHitCooldown <= 0 && this.weights.length) {
        var wcx = this.x + this.w * 0.5;
        var wcy = this.y + this.h * 0.5;
        for (var wci = 0; wci < this.weights.length; wci++) {
          var cwt = this.weights[wci];
          if (Math.abs(wcx - cwt.x) < (cwt.w * 0.5 + 11) && Math.abs(wcy - cwt.y) < (cwt.h * 0.5 + 14)) {
            this.gearHitCooldown = 0.55;
            this.vx = (wcx >= cwt.x ? 1 : -1) * 240;
            this.vy = -250;
            this.onGround = false;
            break;
          }
        }
      }

      // Checkpoints activation
      for (var cpi = 0; cpi < this.checkpoints.length; cpi++) {
        var cp = this.checkpoints[cpi];
        if (!cp.active && Math.abs((this.x + this.w * 0.5) - cp.x) < 28 && Math.abs((this.y + this.h) - cp.y) < 32) {
          cp.active = true;
          this.activeCheckpoint = cp;
        }
      }

      // Safe respawn if player falls through the central gap (uses checkpoint if active)
      if (this.y > this.worldH + 24) {
        if (this.activeCheckpoint) {
          this.x = this.activeCheckpoint.x - this.w * 0.5;
          this.y = this.activeCheckpoint.y - this.h;
          this.vx = 0;
          this.vy = 0;
          this.onGround = true;
        } else {
          this.reset();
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

      // Check clean Exit Arch
      if (this.exitDoor && !this.exitReached) {
        var ex = this.exitDoor;
        var px = this.x + this.w * 0.5;
        var py = this.y + this.h * 0.5;
        if (px >= ex.x && px <= ex.x + ex.w && py >= ex.y && py <= ex.y + ex.h) {
          this.exitReached = true;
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
