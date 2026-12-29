/* ============================================================
 * Cuckoo Stroboscope — High-DPI 2D Canvas Renderer
 * Draws the alpine horology workshop, carved walnut clock,
 * brass escapement gears, stroboscope wheel with amber
 * phosphor persistence, split compare mode, hinged doors,
 * spring-mounted cuckoo bird, pull-chain & particles.
 * ============================================================ */
(function (global) {
  "use strict";

  var TWO_PI = Math.PI * 2;
  var ROMAN = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];

  class CuckooRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.width = 800;
      this.height = 520;
      this.dpr = 1;

      // Cached geometry for hit-testing interactive elements
      this.geom = {
        cx: 400,
        cy: 270,
        dialR: 130,
        pullChainX: 540,
        pullChainY: 420,
        pullChainR: 28,
        lampX: 160,
        lampY: 160
      };

      // Ambient workshop dust motes
      this.motes = [];
      for (var i = 0; i < 34; i++) {
        this.motes.push({
          x: Math.random(),
          y: Math.random(),
          r: 0.9 + Math.random() * 2.0,
          vx: (Math.random() - 0.5) * 0.012,
          vy: -0.005 - Math.random() * 0.01,
          phase: Math.random() * TWO_PI
        });
      }

      // Burst particles (sparks, golden confetti, musical notes)
      this.particles = [];

      // Cuckoo pop-out & pull-chain animation state
      this.doorOpen = 0;       // 0..1
      this.birdOut = 0;        // 0..1
      this.birdBob = 0;        // chirp phase
      this.chainPull = 0;      // 0..1
      this.shakeTimer = 0;     // brief shake on misfire
      this.flashRing = 0;      // soft golden ring on chime
      this.flashRingColor = "#5ee39a";
      this.pendulumPhase = 0;

      this.resize();
    }

    resize() {
      var rect = this.canvas.getBoundingClientRect();
      var w = Math.max(280, Math.floor(rect.width));
      var h = Math.max(240, Math.floor(rect.height));
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = w;
      this.height = h;
      this.canvas.width = Math.floor(w * this.dpr);
      this.canvas.height = Math.floor(h * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Compute responsive layout so roof finial, dial, pull-chain & pendulum all fit with breathing room
      var maxByHeight = (h - 24) / 3.72;
      var maxByWidth = (w - 36) / 3.25;
      var dialR = Math.max(58, Math.min(156, Math.min(maxByHeight, maxByWidth)));
      var cx = w * 0.5;
      var cy = h * 0.50;

      this.geom.cx = cx;
      this.geom.cy = cy;
      this.geom.dialR = dialR;
      this.geom.houseW = dialR * 2.36;
      this.geom.houseH = dialR * 2.78;
      this.geom.doorY = cy - dialR * 1.18;
      this.geom.pullChainX = cx + dialR * 1.38;
      this.geom.pullChainY = cy + dialR * 0.88;
      this.geom.pullChainR = Math.max(22, dialR * 0.24);
      this.geom.lampX = Math.max(46, cx - dialR * 2.02);
      this.geom.lampY = Math.max(48, cy - dialR * 0.52);
    }

    _roundRectPath(ctx, x, y, w, h, r) {
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(x, y, w, h, r);
        return;
      }
      var rr = Math.min(r, w * 0.5, h * 0.5);
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      ctx.lineTo(x + rr, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
      ctx.lineTo(x, y + rr);
      ctx.quadraticCurveTo(x, y, x + rr, y);
      ctx.closePath();
    }

    triggerChimeEffect(isPerfect) {
      this.flashRing = 1.0;
      this.flashRingColor = isPerfect ? "#5ee39a" : "#f4d389";
      this.chainPull = 1.0;
      var cx = this.geom.cx;
      var doorY = this.geom.doorY;

      // Golden brass sparks
      var count = isPerfect ? 34 : 20;
      for (var i = 0; i < count; i++) {
        var ang = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.45;
        var spd = 70 + Math.random() * (isPerfect ? 210 : 140);
        this.particles.push({
          type: i % 5 === 0 ? "note" : "spark",
          x: cx + (Math.random() - 0.5) * 26,
          y: doorY + (Math.random() - 0.5) * 14,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 35,
          life: 1.0,
          decay: 0.55 + Math.random() * 0.55,
          size: i % 5 === 0 ? 15 + Math.random() * 7 : 2.5 + Math.random() * 3.5,
          color: isPerfect
            ? (Math.random() > 0.45 ? "#ffe396" : "#5ee39a")
            : "#f4d389",
          char: Math.random() > 0.5 ? "♪" : "♫"
        });
      }
    }

    triggerMisfireEffect() {
      this.shakeTimer = 0.28;
      this.chainPull = 0.7;
      this.flashRing = 0.85;
      this.flashRingColor = "#ff7b6b";
    }

    hitTestPullChain(x, y) {
      var dx = x - this.geom.pullChainX;
      var dy = y - (this.geom.pullChainY + this.chainPull * 24);
      return dx * dx + dy * dy <= (this.geom.pullChainR + 12) * (this.geom.pullChainR + 12);
    }

    isInsideDial(x, y) {
      var dx = x - this.geom.cx;
      var dy = y - this.geom.cy;
      var r = this.geom.dialR * 1.2;
      return dx * dx + dy * dy <= r * r;
    }

    updateEffects(dt, isChiming, chimeProgress) {
      // Pendulum continuous swing (~1 Hz natural clock feel)
      this.pendulumPhase += dt * Math.PI * 1.65;

      // Update ambient dust motes
      for (var i = 0; i < this.motes.length; i++) {
        var m = this.motes[i];
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.phase += dt * 1.1;
        if (m.y < -0.04) { m.y = 1.04; m.x = Math.random(); }
        if (m.x < -0.04) m.x = 1.04;
        if (m.x > 1.04) m.x = -0.04;
      }

      // Update burst particles
      for (var j = this.particles.length - 1; j >= 0; j--) {
        var p = this.particles[j];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.type === "spark") {
          p.vy += 260 * dt;
          p.vx *= 0.985;
        } else {
          p.vx += Math.sin(p.life * 8) * 18 * dt;
          p.vy -= 20 * dt;
        }
        p.life -= p.decay * dt;
        if (p.life <= 0) this.particles.splice(j, 1);
      }

      // Smoothly animate cuckoo doors and bird during chime sequence
      if (isChiming) {
        // Open quickly, linger bobbing beak, then retract smoothly
        var openTarget = chimeProgress < 0.8 ? 1 : 0;
        var birdTarget = (chimeProgress > 0.08 && chimeProgress < 0.78) ? 1 : 0;
        this.doorOpen += (openTarget - this.doorOpen) * Math.min(1, dt * 14);
        this.birdOut += (birdTarget - this.birdOut) * Math.min(1, dt * 12);
        this.birdBob = chimeProgress * Math.PI * 8;
      } else {
        this.doorOpen += (0 - this.doorOpen) * Math.min(1, dt * 9);
        this.birdOut += (0 - this.birdOut) * Math.min(1, dt * 10);
        this.birdBob = 0;
      }

      this.chainPull = Math.max(0, this.chainPull - dt * 3.4);
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.flashRing = Math.max(0, this.flashRing - dt * 1.9);
    }

    render(state) {
      var ctx = this.ctx;
      var w = this.width;
      var h = this.height;
      var strobe = state.strobe;
      var lightMode = state.lightMode; // "strobe" | "split" | "steady"

      ctx.save();
      ctx.clearRect(0, 0, w, h);

      // 1. Workshop wall backdrop & warm radial vignette
      this._drawWorkshopBackdrop(ctx, w, h, strobe, lightMode);

      // Apply subtle recoil shake on misfire
      if (this.shakeTimer > 0) {
        var mag = this.shakeTimer * 18;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag * 0.6);
      }

      // 2. Hanging pendulum & brass pinecone weights (behind lower case)
      this._drawPendulumAndWeights(ctx, strobe);

      // 3. Carved walnut alpine cuckoo house
      this._drawClockHouse(ctx);

      // 4. Stroboscope brass lamp on the left side & gentle light cone
      this._drawStrobeLamp(ctx, strobe, lightMode);

      // 5. Recessed dial well & meshing background gears
      this._drawDialWell(ctx, strobe);

      // 6. Stroboscope spinning wheel (Strobe / Split / Steady)
      this._drawStrobeWheel(ctx, strobe, lightMode);

      // 7. Outer brass bezel, Roman numerals & top XII Chime Gate indicator
      this._drawBezelAndGate(ctx, strobe, state.isReady);

      // 8. Soft golden accuracy ring burst on chime/misfire
      if (this.flashRing > 0) {
        ctx.save();
        var rr = this.geom.dialR * (1.02 + (1 - this.flashRing) * 0.42);
        ctx.beginPath();
        ctx.arc(this.geom.cx, this.geom.cy, rr, 0, TWO_PI);
        ctx.strokeStyle = this.flashRingColor;
        ctx.globalAlpha = this.flashRing * 0.85;
        ctx.lineWidth = 6 * this.flashRing;
        ctx.stroke();
        ctx.restore();
      }

      // 9. Hinged cuckoo doors + articulated wooden cuckoo bird
      this._drawCuckooArch(ctx);

      // 10. Interactive right-side brass chime pull-chain
      this._drawPullChain(ctx, state.isReady);

      // 11. Brass & copper workshop platforms, moving lifts, obstacles, recharge pads, exit, gears + player
      if (state.player) {
        this._drawPlatforms(ctx, state.player.platforms);
        this._drawPlatforms(ctx, state.player.lifts);
        this._drawObstacles(ctx, state.player.obstacles);
        this._drawCuckooWeights(ctx, state.player.weights);
        this._drawRechargePads(ctx, state.player.rechargePads, state.player.activePad);
        this._drawCheckpoints(ctx, state.player.checkpoints);
        this._drawExitDoor(ctx, state.player.exitDoor);
        this._drawCrossingGears(ctx, state.player.gears, state.player.gearsFrozen, state.strobe.lampPulse);
        this._drawPlayer(ctx, state.player);
      }

      // 12. Floating dust motes and chime burst particles
      this._drawParticles(ctx, w, h);

      // 13. Split-mode subtle vertical divider label
      if (lightMode === "split") {
        this._drawSplitLabel(ctx);
      }

      ctx.restore();
    }

    _drawWorkshopBackdrop(ctx, w, h, strobe, lightMode) {
      // Dark steampunk obsidian-soot & warm bronze vignette
      var bg = ctx.createRadialGradient(
        this.geom.cx, this.geom.cy - 20, this.geom.dialR * 0.35,
        this.geom.cx, this.geom.cy, Math.max(w, h) * 0.82
      );
      bg.addColorStop(0, "#231c24");
      bg.addColorStop(0.5, "#11131c");
      bg.addColorStop(1, "#06070b");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      // Riveted iron workshop wall panels
      ctx.strokeStyle = "rgba(200, 120, 64, 0.05)";
      ctx.lineWidth = 1;
      var plankW = 84;
      for (var x = plankW; x < w; x += plankW) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }

      // Silhouetted giant background clockwork gears slowly turning in the shadows
      var bgAngle = strobe.elapsed * 0.12;
      this._drawGear(ctx, w * 0.14, h * 0.24, Math.min(w, h) * 0.16, 16, bgAngle, "rgba(42, 30, 24, 0.38)");
      this._drawGear(ctx, w * 0.86, h * 0.72, Math.min(w, h) * 0.19, 18, -bgAngle * 0.8, "rgba(42, 30, 24, 0.36)");
      this._drawGear(ctx, w * 0.82, h * 0.20, Math.min(w, h) * 0.10, 12, bgAngle * 1.3, "rgba(56, 36, 24, 0.30)");

      // Copper steam pipes along the left & right workshop walls
      if (w > 540) {
        var pipeGradL = ctx.createLinearGradient(18, 0, 32, 0);
        pipeGradL.addColorStop(0, "#3b1b0e");
        pipeGradL.addColorStop(0.5, "#9c4d27");
        pipeGradL.addColorStop(1, "#2a1209");
        ctx.fillStyle = pipeGradL;
        ctx.fillRect(22, 0, 11, h);

        // Brass pipe flange rings
        ctx.fillStyle = "#b5853b";
        for (var py = 64; py < h; py += 140) {
          ctx.fillRect(19, py, 17, 7);
        }

        // Right-side copper pipe
        ctx.fillStyle = pipeGradL;
        ctx.fillRect(w - 33, 0, 11, h);
        ctx.fillStyle = "#b5853b";
        for (var py2 = 110; py2 < h; py2 += 140) {
          ctx.fillRect(w - 36, py2, 17, 7);
        }
      }

      // Soft warm amber & copper workshop glow behind the clock
      var halo = ctx.createRadialGradient(
        this.geom.cx, this.geom.cy, this.geom.dialR * 0.75,
        this.geom.cx, this.geom.cy, this.geom.dialR * 2.8
      );
      var glowAlpha = lightMode === "steady" ? 0.16 : (0.11 + strobe.lampPulse * 0.07);
      halo.addColorStop(0, "rgba(255, 168, 76, " + glowAlpha.toFixed(3) + ")");
      halo.addColorStop(0.55, "rgba(184, 92, 46, " + (glowAlpha * 0.35).toFixed(3) + ")");
      halo.addColorStop(1, "rgba(255, 168, 76, 0)");
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    _drawPendulumAndWeights(ctx, strobe) {
      var cx = this.geom.cx;
      var cy = this.geom.cy;
      var r = this.geom.dialR;
      var swing = Math.sin(this.pendulumPhase) * 0.18;

      // Brass chains & cast-iron pinecones
      var leftX = cx - r * 0.72;
      var rightX = cx + r * 0.72;
      var baseTop = cy + r * 1.05;

      var drawChain = function (x, len, coneSize) {
        ctx.save();
        ctx.strokeStyle = "#a37b3b";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(x, baseTop);
        ctx.lineTo(x, baseTop + len);
        ctx.stroke();
        ctx.setLineDash([]);

        // Carved brass pinecone weight
        ctx.translate(x, baseTop + len + coneSize * 0.65);
        var grad = ctx.createLinearGradient(-coneSize * 0.5, 0, coneSize * 0.5, 0);
        grad.addColorStop(0, "#4e3418");
        grad.addColorStop(0.45, "#a77738");
        grad.addColorStop(1, "#3d2610");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(0, 0, coneSize * 0.44, coneSize * 0.78, 0, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 224, 150, 0.25)";
        ctx.lineWidth = 1;
        for (var k = -2; k <= 2; k++) {
          ctx.beginPath();
          ctx.arc(0, k * coneSize * 0.22, coneSize * 0.34, 0.2, Math.PI - 0.2);
          ctx.stroke();
        }
        ctx.restore();
      };

      drawChain(leftX, r * 0.62, r * 0.22);
      drawChain(rightX, r * 0.44, r * 0.22);

      // Swinging oak leaf pendulum
      ctx.save();
      ctx.translate(cx, cy + r * 0.55);
      ctx.rotate(swing);
      var pLen = r * 1.06;
      ctx.strokeStyle = "#6b4827";
      ctx.lineWidth = Math.max(4, r * 0.045);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, pLen);
      ctx.stroke();

      // Golden brass bob
      var bobGrad = ctx.createRadialGradient(-r * 0.06, pLen - r * 0.06, 2, 0, pLen, r * 0.22);
      bobGrad.addColorStop(0, "#fff0bd");
      bobGrad.addColorStop(0.55, "#d8a142");
      bobGrad.addColorStop(1, "#6b4717");
      ctx.fillStyle = bobGrad;
      ctx.beginPath();
      ctx.arc(0, pLen, r * 0.18, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = "#3a2410";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Subtle green glow rim when strobe is locked
      if (strobe.harmonicType === "fundamental") {
        ctx.beginPath();
        ctx.arc(0, pLen, r * 0.20, 0, TWO_PI);
        ctx.strokeStyle = "rgba(94, 227, 154, 0.55)";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawClockHouse(ctx) {
      var cx = this.geom.cx;
      var cy = this.geom.cy;
      var r = this.geom.dialR;
      var hw = r * 1.18;
      var topY = cy - r * 1.62;
      var botY = cy + r * 1.16;

      ctx.save();

      // Drop shadow on wall
      ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
      ctx.beginPath();
      this._roundRectPath(ctx, cx - hw + 8, topY + r * 0.42 + 10, hw * 2, botY - (topY + r * 0.42), 14);
      ctx.fill();

      // Burnished copper & dark bronze clockmaker cabinet body
      var copperGrad = ctx.createLinearGradient(cx - hw, 0, cx + hw, 0);
      copperGrad.addColorStop(0, "#381c12");
      copperGrad.addColorStop(0.18, "#7d3e22");
      copperGrad.addColorStop(0.5, "#9c512d");
      copperGrad.addColorStop(0.82, "#6c331b");
      copperGrad.addColorStop(1, "#2c140c");
      ctx.fillStyle = copperGrad;
      ctx.strokeStyle = "#d49b4b";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - hw, botY - 8);
      ctx.lineTo(cx - hw, cy - r * 0.96);
      ctx.lineTo(cx, topY);
      ctx.lineTo(cx + hw, cy - r * 0.96);
      ctx.lineTo(cx + hw, botY - 8);
      ctx.quadraticCurveTo(cx + hw, botY + 8, cx + hw - 16, botY + 8);
      ctx.lineTo(cx - hw + 16, botY + 8);
      ctx.quadraticCurveTo(cx - hw, botY + 8, cx - hw, botY - 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner recessed brass-rimmed faceplate
      ctx.strokeStyle = "rgba(245, 212, 135, 0.28)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      this._roundRectPath(ctx, cx - hw + 12, cy - r * 0.85, hw * 2 - 24, botY - (cy - r * 0.85) - 4, 10);
      ctx.stroke();

      // Corner brass rivets on the copper cabinet
      ctx.fillStyle = "#f5d487";
      var rivetPts = [
        [cx - hw + 20, cy - r * 0.77],
        [cx + hw - 20, cy - r * 0.77],
        [cx - hw + 20, botY - 12],
        [cx + hw - 20, botY - 12]
      ];
      for (var rv = 0; rv < rivetPts.length; rv++) {
        ctx.beginPath();
        ctx.arc(rivetPts[rv][0], rivetPts[rv][1], 3, 0, TWO_PI);
        ctx.fill();
      }

      // Lower riveted copper-brass plinth trim
      var trimGrad = ctx.createLinearGradient(0, botY - 8, 0, botY + 12);
      trimGrad.addColorStop(0, "#b86838");
      trimGrad.addColorStop(0.5, "#6e3418");
      trimGrad.addColorStop(1, "#2a1309");
      ctx.fillStyle = trimGrad;
      ctx.beginPath();
      this._roundRectPath(ctx, cx - hw - 12, botY - 4, hw * 2 + 24, 18, 6);
      ctx.fill();
      ctx.strokeStyle = "rgba(245, 212, 135, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Hammered copper gable roof with antique brass trim
      var roofOver = hw + r * 0.28;
      var roofY = cy - r * 0.84;
      ctx.beginPath();
      ctx.moveTo(cx - roofOver, roofY);
      ctx.lineTo(cx, topY - r * 0.18);
      ctx.lineTo(cx + roofOver, roofY);
      ctx.lineTo(cx + roofOver - r * 0.12, roofY + r * 0.16);
      ctx.lineTo(cx, topY + r * 0.02);
      ctx.lineTo(cx - roofOver + r * 0.12, roofY + r * 0.16);
      ctx.closePath();

      var roofGrad = ctx.createLinearGradient(0, topY - r * 0.2, 0, roofY + r * 0.2);
      roofGrad.addColorStop(0, "#c86d3b");
      roofGrad.addColorStop(0.55, "#6e3318");
      roofGrad.addColorStop(1, "#2b1208");
      ctx.fillStyle = roofGrad;
      ctx.fill();
      ctx.strokeStyle = "#f5d487";
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Brass pressure-spire finial at apex
      ctx.fillStyle = "#f5d487";
      ctx.beginPath();
      ctx.arc(cx, topY - r * 0.19, r * 0.068, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = "#5c3910";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.restore();
    }

    _drawStrobeLamp(ctx, strobe, lightMode) {
      var lx = this.geom.lampX;
      var ly = this.geom.lampY;
      var r = this.geom.dialR;
      var cx = this.geom.cx;
      var cy = this.geom.cy;

      // Hide lamp gracefully on very narrow mobile screens
      if (this.width < r * 3.8) return;

      ctx.save();

      // Soft amber light cone directed onto the stroboscope wheel
      var intensity = lightMode === "steady"
        ? 0.11
        : (0.04 + strobe.lampPulse * 0.13);

      var coneGrad = ctx.createLinearGradient(lx, ly, cx + r * 0.9, cy + r * 0.5);
      coneGrad.addColorStop(0, "rgba(255, 208, 120, " + (intensity * 1.45).toFixed(3) + ")");
      coneGrad.addColorStop(1, "rgba(255, 184, 77, 0)");

      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(lx + 14, ly - 8);
      ctx.lineTo(cx + r * 0.65, cy - r * 0.95);
      ctx.lineTo(cx + r * 0.35, cy + r * 1.05);
      ctx.lineTo(lx + 8, ly + 16);
      ctx.closePath();
      ctx.fill();

      // Brass articulated lamp stand
      ctx.strokeStyle = "#9b7234";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(lx - 26, ly + r * 0.95);
      ctx.lineTo(lx - 14, ly + 22);
      ctx.lineTo(lx, ly);
      ctx.stroke();

      // Lamp shade aimed toward the dial center
      var aim = Math.atan2(cy - ly, cx - lx);
      ctx.translate(lx, ly);
      ctx.rotate(aim);

      var bodyGrad = ctx.createLinearGradient(-22, -16, -22, 16);
      bodyGrad.addColorStop(0, "#f4d389");
      bodyGrad.addColorStop(0.5, "#b38030");
      bodyGrad.addColorStop(1, "#5c3d14");
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(-22, -10);
      ctx.lineTo(14, -22);
      ctx.lineTo(18, 22);
      ctx.lineTo(-22, 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#2b1a0c";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Glowing amber aperture lens (gentle, PSE-safe pulse)
      var lensAlpha = lightMode === "steady" ? 0.9 : (0.48 + strobe.lampPulse * 0.52);
      ctx.fillStyle = "rgba(255, 224, 146, " + lensAlpha.toFixed(3) + ")";
      ctx.beginPath();
      ctx.ellipse(16, 0, 5, 19, 0, 0, TWO_PI);
      ctx.fill();

      ctx.restore();
    }

    _drawDialWell(ctx, strobe) {
      var cx = this.geom.cx;
      var cy = this.geom.cy;
      var r = this.geom.dialR;

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TWO_PI);
      var well = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      well.addColorStop(0, "#1c1815");
      well.addColorStop(0.75, "#121011");
      well.addColorStop(1, "#090809");
      ctx.fillStyle = well;
      ctx.fill();

      // Clip interior background gears
      ctx.clip();
      this._drawGear(ctx, cx - r * 0.42, cy - r * 0.25, r * 0.34, 12, strobe.trueAngle * 0.7, "#5e431f");
      this._drawGear(ctx, cx + r * 0.40, cy + r * 0.28, r * 0.30, 10, -strobe.trueAngle * 0.85, "#4f371a");
      ctx.restore();
    }

    _drawGear(ctx, gx, gy, radius, teeth, angle, color) {
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(angle);
      ctx.fillStyle = color;
      ctx.strokeStyle = "rgba(244, 211, 137, 0.25)";
      ctx.lineWidth = 1;
      var outer = radius * 1.1;
      var inner = radius * 0.92;
      ctx.beginPath();
      for (var i = 0; i < teeth; i++) {
        var a0 = (i / teeth) * TWO_PI;
        var a1 = a0 + (0.22 / teeth) * TWO_PI;
        var a2 = a0 + (0.5 / teeth) * TWO_PI;
        var a3 = a0 + (0.72 / teeth) * TWO_PI;
        if (i === 0) ctx.moveTo(Math.cos(a0) * inner, Math.sin(a0) * inner);
        else ctx.lineTo(Math.cos(a0) * inner, Math.sin(a0) * inner);
        ctx.lineTo(Math.cos(a1) * outer, Math.sin(a1) * outer);
        ctx.lineTo(Math.cos(a2) * outer, Math.sin(a2) * outer);
        ctx.lineTo(Math.cos(a3) * inner, Math.sin(a3) * inner);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cutout center hub
      ctx.fillStyle = "#121011";
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.38, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    _drawStrobeWheel(ctx, strobe, lightMode) {
      var cx = this.geom.cx;
      var cy = this.geom.cy;
      var r = this.geom.dialR;

      if (lightMode === "split") {
        // Left half: continuous physical blur (real-time rotation)
        ctx.save();
        ctx.beginPath();
        ctx.rect(cx - r, cy - r, r, r * 2);
        ctx.clip();
        this._drawWheelSnapshot(ctx, strobe, strobe.trueAngle + strobe.phaseOffset, 0.92, true);
        ctx.restore();

        // Right half: stroboscopic sampled view with phosphor ghosts
        ctx.save();
        ctx.beginPath();
        ctx.rect(cx, cy - r, r, r * 2);
        ctx.clip();
        var exps = strobe.getVisibleExposures("strobe");
        for (var i = exps.length - 1; i >= 0; i--) {
          this._drawWheelSnapshot(ctx, strobe, exps[i].angle, exps[i].alpha, i === 0);
        }
        ctx.restore();
      } else {
        var exposures = strobe.getVisibleExposures(lightMode);
        for (var j = exposures.length - 1; j >= 0; j--) {
          this._drawWheelSnapshot(ctx, strobe, exposures[j].angle, exposures[j].alpha, j === 0);
        }
      }

      // Center brass spindle cap (always sharp & stationary)
      var capGrad = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, r * 0.16);
      capGrad.addColorStop(0, "#fff2c6");
      capGrad.addColorStop(0.55, "#c9963e");
      capGrad.addColorStop(1, "#573913");
      ctx.fillStyle = capGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.135, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = "#261708";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Tiny screw slot
      ctx.strokeStyle = "#3a250e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.055, cy);
      ctx.lineTo(cx + r * 0.055, cy);
      ctx.stroke();
    }

    _drawWheelSnapshot(ctx, strobe, angle, alpha, isPrimary) {
      var cx = this.geom.cx;
      var cy = this.geom.cy;
      var r = this.geom.dialR;
      var slots = strobe.slots;
      var innerSlots = strobe.innerSlots;
      var step = TWO_PI / slots;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.globalAlpha = alpha;

      // Cream & amber outer stroboscope rim disc (subtle warm tint for ghost frames)
      var rimColor = isPrimary ? "#efe0bf" : "#ffcb75";
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = r * 0.17;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, TWO_PI);
      ctx.stroke();

      // Dark engraved slot ticks between brass pointers
      for (var i = 0; i < slots; i++) {
        var a = i * step - Math.PI * 0.5;
        ctx.save();
        ctx.rotate(a);

        // Dark radial stroboscope shutter bar
        ctx.fillStyle = isPrimary ? "#2c1c12" : "rgba(70, 42, 18, 0.75)";
        ctx.beginPath();
        ctx.moveTo(r * 0.19, -r * 0.055);
        ctx.lineTo(r * 0.87, -r * 0.095);
        ctx.lineTo(r * 0.87, r * 0.095);
        ctx.lineTo(r * 0.19, r * 0.055);
        ctx.closePath();
        ctx.fill();

        // Bright golden arrow / cuckoo emblem riding at outer edge of each spoke
        ctx.fillStyle = isPrimary ? "#f6c95e" : "#ffbd59";
        ctx.beginPath();
        ctx.moveTo(r * 0.90, 0);
        ctx.lineTo(r * 0.68, -r * 0.068);
        ctx.lineTo(r * 0.72, 0);
        ctx.lineTo(r * 0.68, r * 0.068);
        ctx.closePath();
        ctx.fill();

        // Tiny glowing sapphire/emerald jewel dot on the primary pointer tip
        if (isPrimary) {
          ctx.fillStyle = strobe.harmonicType === "fundamental" ? "#5ee39a" : "#fff1c7";
          ctx.beginPath();
          ctx.arc(r * 0.78, 0, Math.max(2.6, r * 0.028), 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();
      }

      // Inner chime-peg ring (helps visually expose ½× / 2× harmonic tricks!)
      var innerStep = TWO_PI / innerSlots;
      for (var k = 0; k < innerSlots; k++) {
        var ia = k * innerStep - Math.PI * 0.5;
        var px = Math.cos(ia) * r * 0.44;
        var py = Math.sin(ia) * r * 0.44;
        ctx.fillStyle = k === 0
          ? (isPrimary ? "#ff7b6b" : "rgba(255, 123, 107, 0.7)")
          : (isPrimary ? "#5ee39a" : "rgba(244, 211, 137, 0.7)");
        ctx.beginPath();
        ctx.arc(px, py, Math.max(4, r * 0.052), 0, TWO_PI);
        ctx.fill();
        if (isPrimary) {
          ctx.strokeStyle = "#20130a";
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      }

      // Thin inner brass ring connecting the chime pegs
      ctx.strokeStyle = isPrimary ? "rgba(201, 151, 70, 0.85)" : "rgba(255, 196, 102, 0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.44, 0, TWO_PI);
      ctx.stroke();

      ctx.restore();
    }

    _drawBezelAndGate(ctx, strobe, isReady) {
      var cx = this.geom.cx;
      var cy = this.geom.cy;
      var r = this.geom.dialR;

      ctx.save();

      // Heavy antique brass bezel ring
      var bezel = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      bezel.addColorStop(0, "#f5d790");
      bezel.addColorStop(0.32, "#a8762c");
      bezel.addColorStop(0.68, "#5d3e14");
      bezel.addColorStop(1, "#e5bc69");
      ctx.strokeStyle = bezel;
      ctx.lineWidth = Math.max(10, r * 0.11);
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.99, 0, TWO_PI);
      ctx.stroke();

      // Inner shadow lip
      ctx.strokeStyle = "rgba(0, 0, 0, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.935, 0, TWO_PI);
      ctx.stroke();

      // Roman numeral chapter markers around outer edge
      ctx.font = "700 " + Math.max(10, Math.round(r * 0.105)) + "px Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (var i = 0; i < 12; i++) {
        var ang = (i / 12) * TWO_PI - Math.PI * 0.5;
        var nx = cx + Math.cos(ang) * r * 1.135;
        var ny = cy + Math.sin(ang) * r * 1.135;
        ctx.fillStyle = i === 0
          ? (isReady ? "#5ee39a" : "#ffe08a")
          : "rgba(244, 211, 137, 0.62)";
        ctx.fillText(ROMAN[i], nx, ny);
      }

      // Top XII Chime Gate target notch bracket
      var gateColor = isReady
        ? "#5ee39a"
        : (strobe.harmonicType === "fundamental" ? "#ffe08a" : "#c99746");

      ctx.strokeStyle = gateColor;
      ctx.lineWidth = isReady ? 3.5 : 2.5;
      if (isReady) {
        ctx.shadowColor = "rgba(94, 227, 154, 0.85)";
        ctx.shadowBlur = 12;
      }
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.935, -Math.PI * 0.5 - 0.18, -Math.PI * 0.5 + 0.18);
      ctx.stroke();

      // Small downward pointer triangle at XII
      ctx.fillStyle = gateColor;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.855);
      ctx.lineTo(cx - 7, cy - r * 0.98);
      ctx.lineTo(cx + 7, cy - r * 0.98);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;

      // Subtle glowing lock arc hugging bottom bezel showing harmonic progress
      if (strobe.lockQuality > 0.05) {
        var span = strobe.lockQuality * Math.PI * 0.55;
        ctx.strokeStyle = strobe.harmonicType === "fundamental" ? "#5ee39a" : "#ffb84d";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 1.045, Math.PI * 0.5 - span, Math.PI * 0.5 + span);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawCuckooArch(ctx) {
      var cx = this.geom.cx;
      var dy = this.geom.doorY;
      var r = this.geom.dialR;
      var dw = r * 0.42;
      var dh = r * 0.36;

      ctx.save();

      // Dark arched alcove inside the gable
      ctx.fillStyle = "#0b0807";
      ctx.strokeStyle = "#b88739";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - dw * 0.5, dy + dh * 0.5);
      ctx.lineTo(cx - dw * 0.5, dy - dh * 0.1);
      ctx.arc(cx, dy - dh * 0.1, dw * 0.5, Math.PI, 0, false);
      ctx.lineTo(cx + dw * 0.5, dy + dh * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Articulated wooden cuckoo bird emerging on brass scissor-spring
      if (this.birdOut > 0.02) {
        ctx.save();
        var emerge = this.birdOut;
        var bScale = 0.45 + emerge * 0.65;
        var bobY = Math.sin(this.birdBob) * 3.5 * emerge;
        ctx.translate(cx, dy + dh * 0.16 + bobY);
        ctx.scale(bScale, bScale);

        // Little wooden perch sticking out
        ctx.fillStyle = "#7a4e26";
        ctx.fillRect(-16 * emerge, 12, 32 * emerge, 4);

        // Bird body (warm painted cedar & cream breast)
        ctx.fillStyle = "#c9853b";
        ctx.beginPath();
        ctx.ellipse(0, 2, 13, 10, -0.15, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = "#2f1b0d";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Cream belly
        ctx.fillStyle = "#f4e5c3";
        ctx.beginPath();
        ctx.ellipse(2, 5, 7, 5, -0.1, 0, TWO_PI);
        ctx.fill();

        // Flapping wing
        var flap = Math.sin(this.birdBob * 2.1) * 0.45;
        ctx.save();
        ctx.translate(-3, 1);
        ctx.rotate(flap);
        ctx.fillStyle = "#8a4d22";
        ctx.beginPath();
        ctx.ellipse(-4, 0, 8, 4.5, 0.25, 0, TWO_PI);
        ctx.fill();
        ctx.restore();

        // Head
        ctx.fillStyle = "#d99848";
        ctx.beginPath();
        ctx.arc(8, -7, 7.5, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = "#2f1b0d";
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Eye
        ctx.fillStyle = "#18100a";
        ctx.beginPath();
        ctx.arc(10.5, -8.5, 1.5, 0, TWO_PI);
        ctx.fill();

        // Open chirping beak
        var chirp = Math.abs(Math.sin(this.birdBob * 1.4)) * 0.45 + 0.08;
        ctx.fillStyle = "#f2c14e";
        ctx.beginPath();
        ctx.moveTo(14, -7);
        ctx.lineTo(23, -10 - chirp * 6);
        ctx.lineTo(15, -5);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(14, -5);
        ctx.lineTo(22, -3 + chirp * 6);
        ctx.lineTo(14, -3);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }

      // Left & right hinged wooden shutters
      var openAmt = this.doorOpen;
      var leafW = dw * 0.5 * (1 - openAmt * 0.78);
      ctx.fillStyle = "#6e4223";
      ctx.strokeStyle = "#c99746";
      ctx.lineWidth = 1.5;

      // Left door
      ctx.fillRect(cx - dw * 0.5 - openAmt * dw * 0.14, dy - dh * 0.1, leafW, dh * 0.6);
      ctx.strokeRect(cx - dw * 0.5 - openAmt * dw * 0.14, dy - dh * 0.1, leafW, dh * 0.6);

      // Right door
      var rx = cx + dw * 0.5 - leafW + openAmt * dw * 0.14;
      ctx.fillRect(rx, dy - dh * 0.1, leafW, dh * 0.6);
      ctx.strokeRect(rx, dy - dh * 0.1, leafW, dh * 0.6);

      // Tiny brass arch lintel plaque
      ctx.fillStyle = "#f4d389";
      ctx.beginPath();
      ctx.arc(cx, dy - dh * 0.61, 3, 0, TWO_PI);
      ctx.fill();

      ctx.restore();
    }

    _drawPullChain(ctx, isReady) {
      var x = this.geom.pullChainX;
      var topY = this.geom.cy - this.geom.dialR * 0.02;
      var ringY = this.geom.pullChainY + this.chainPull * 22;

      ctx.save();
      // Small brass wall pulley bracket connecting pull-chain cleanly to case
      ctx.strokeStyle = "#b5853b";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(this.geom.cx + this.geom.dialR * 1.18, topY);
      ctx.lineTo(x, topY);
      ctx.stroke();
      ctx.fillStyle = "#f4d389";
      ctx.beginPath();
      ctx.arc(x, topY, 4.5, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = "#c99746";
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(x, topY + 4);
      ctx.lineTo(x, ringY - 12);
      ctx.stroke();
      ctx.setLineDash([]);

      // Brass tassel pull ring
      if (isReady) {
        ctx.shadowColor = "rgba(94, 227, 154, 0.85)";
        ctx.shadowBlur = 14;
      }
      ctx.strokeStyle = isReady ? "#5ee39a" : "#f4d389";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, ringY, 12, 0, TWO_PI);
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = isReady ? "#5ee39a" : "rgba(244, 211, 137, 0.75)";
      ctx.font = "700 10px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText("PULL", x, ringY + 26);
      ctx.restore();
    }

    _drawCheckpoints(ctx, checkpoints) {
      if (!checkpoints || !checkpoints.length) return;
      ctx.save();
      for (var i = 0; i < checkpoints.length; i++) {
        var cp = checkpoints[i];
        ctx.strokeStyle = "#d89c4a";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cp.x, cp.y);
        ctx.lineTo(cp.x, cp.y - 28);
        ctx.stroke();

        ctx.fillStyle = cp.active ? "#5ee39a" : "#ffb84d";
        ctx.beginPath();
        ctx.moveTo(cp.x, cp.y - 28);
        ctx.lineTo(cp.x + 14, cp.y - 22);
        ctx.lineTo(cp.x, cp.y - 16);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawExitDoor(ctx, door) {
      if (!door) return;
      ctx.save();
      ctx.fillStyle = "#162a24";
      ctx.strokeStyle = "#5ee39a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      this._roundRectPath(ctx, door.x, door.y, door.w, door.h, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = door.isMaster ? "#f5d487" : "#5ee39a";
      ctx.font = "700 9px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText(door.isMaster ? "MASTER EXIT" : "EXIT", door.x + door.w * 0.5, door.y - 5);
      ctx.restore();
    }

    _drawCuckooWeights(ctx, weights) {
      if (!weights || !weights.length) return;
      ctx.save();
      for (var i = 0; i < weights.length; i++) {
        var w = weights[i];
        ctx.strokeStyle = "#a37b3b";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(w.x, 0);
        ctx.lineTo(w.x, w.y - w.h * 0.5);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = "#8b4724";
        ctx.strokeStyle = "#f5d487";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(w.x, w.y, w.w * 0.5, w.h * 0.5, 0, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawObstacles(ctx, obstacles) {
      if (!obstacles || !obstacles.length) return;
      ctx.save();
      for (var i = 0; i < obstacles.length; i++) {
        var o = obstacles[i];
        ctx.fillStyle = "#b85c2e";
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = "#f5d487";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = "#ff7b6b";
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r * 0.38, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawRechargePads(ctx, pads, activePad) {
      if (!pads || !pads.length) return;
      ctx.save();
      for (var i = 0; i < pads.length; i++) {
        var pad = pads[i];
        var isStrobe = pad.type === "strobe";
        var isActive = activePad === pad.type;
        var glowColor = isStrobe ? "#ffb84d" : "#5ee39a";

        ctx.fillStyle = isStrobe ? "#6e3d18" : "#1d4a3a";
        ctx.beginPath();
        this._roundRectPath(ctx, pad.x, pad.y, pad.w, pad.h, 3);
        ctx.fill();

        ctx.fillStyle = glowColor;
        ctx.globalAlpha = isActive ? 0.95 : 0.65;
        ctx.fillRect(pad.x + 4, pad.y, pad.w - 8, 2.5);

        ctx.globalAlpha = isActive ? 1 : 0.8;
        ctx.font = "700 9px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillText(pad.label, pad.x + pad.w * 0.5, pad.y - 5);
      }
      ctx.restore();
    }

    _drawCrossingGears(ctx, gears, frozen, lampPulse) {
      if (!gears || !gears.length) return;
      ctx.save();
      for (var i = 0; i < gears.length; i++) {
        var g = gears[i];
        var color = frozen
          ? "#3b7a5e"
          : (lampPulse > 0.5 ? "#c85b32" : "#7c3920");
        this._drawGear(ctx, g.x, g.y, g.r, g.teeth, g.angle, color);

        // Center hub jewel & status rim
        ctx.beginPath();
        ctx.arc(g.x, g.y, g.r * 0.24, 0, TWO_PI);
        ctx.fillStyle = frozen ? "#5ee39a" : (lampPulse > 0.5 ? "#ffb84d" : "#ff7b6b");
        ctx.fill();
        ctx.strokeStyle = "#1c120a";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Subtle safe-bridge top highlight when frozen
        if (frozen) {
          ctx.strokeStyle = "rgba(94, 227, 154, 0.75)";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(g.x - g.r * 0.85, g.y - g.r * 0.85);
          ctx.lineTo(g.x + g.r * 0.85, g.y - g.r * 0.85);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    _drawPlatforms(ctx, platforms) {
      if (!platforms || !platforms.length) return;
      ctx.save();
      for (var i = 0; i < platforms.length; i++) {
        var p = platforms[i];
        var grad = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
        if (p.solid) {
          grad.addColorStop(0, "#4a2c1a");
          grad.addColorStop(0.35, "#2b1910");
          grad.addColorStop(1, "#120c09");
        } else {
          grad.addColorStop(0, "#d89c4a");
          grad.addColorStop(0.45, "#8b4724");
          grad.addColorStop(1, "#3b1d0f");
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        this._roundRectPath(ctx, p.x, p.y, p.w, p.h, p.solid ? 0 : 4);
        ctx.fill();

        // Brass top rail highlight
        ctx.fillStyle = p.solid ? "rgba(212, 155, 75, 0.35)" : "rgba(245, 212, 135, 0.65)";
        ctx.fillRect(p.x, p.y, p.w, 2);

        // Rivets on elevated catwalks
        if (!p.solid) {
          ctx.fillStyle = "#f5d487";
          ctx.beginPath();
          ctx.arc(p.x + 7, p.y + p.h * 0.5, 1.8, 0, TWO_PI);
          ctx.arc(p.x + p.w - 7, p.y + p.h * 0.5, 1.8, 0, TWO_PI);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    _drawPlayer(ctx, player) {
      var cx = player.x + player.w * 0.5;
      var botY = player.y + player.h;
      var stride = player.onGround ? Math.sin(player.walkCycle) * 4.5 : 3;
      var bob = player.onGround ? Math.abs(Math.cos(player.walkCycle)) * 1.6 : -1.5;

      ctx.save();
      ctx.translate(cx, botY + bob);
      ctx.scale(player.facing, 1);

      // Warm dynamic lantern halo around the Clockmaker
      var aura = ctx.createRadialGradient(0, -22, 4, 0, -22, 52);
      aura.addColorStop(0, "rgba(255, 196, 102, 0.22)");
      aura.addColorStop(1, "rgba(255, 196, 102, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -22, 52, 0, TWO_PI);
      ctx.fill();

      // Soft ground shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
      ctx.beginPath();
      ctx.ellipse(0, -bob + 1, 11, 3.2, 0, 0, TWO_PI);
      ctx.fill();

      // Boots
      ctx.fillStyle = "#2a170d";
      ctx.fillRect(-7 + stride * 0.5, -7, 6, 7);
      ctx.fillRect(1 - stride * 0.5, -7, 6, 7);

      // Copper-trimmed leather coat & brass apron
      ctx.fillStyle = "#7a3b1e";
      ctx.beginPath();
      this._roundRectPath(ctx, -9, -23, 18, 17, 4);
      ctx.fill();
      ctx.strokeStyle = "#d89c4a";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Brass belt buckle
      ctx.fillStyle = "#f5d487";
      ctx.fillRect(-9, -14, 18, 3);

      // Head
      ctx.fillStyle = "#f0cba8";
      ctx.beginPath();
      ctx.arc(0, -29, 7, 0, TWO_PI);
      ctx.fill();

      // Steampunk top hat / cap with brass goggles
      ctx.fillStyle = "#2e1c14";
      ctx.fillRect(-9, -35, 18, 3);
      ctx.fillRect(-6, -42, 12, 8);
      ctx.fillStyle = "#d89c4a";
      ctx.fillRect(-6, -37, 12, 2);

      // Glowing brass goggles
      ctx.fillStyle = "#ffb84d";
      ctx.beginPath();
      ctx.arc(3.5, -29.5, 2.6, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = "#3a2210";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.restore();
    }

    _drawParticles(ctx, w, h) {
      ctx.save();
      // Ambient workshop dust motes
      for (var i = 0; i < this.motes.length; i++) {
        var m = this.motes[i];
        var a = 0.14 + Math.sin(m.phase) * 0.08;
        ctx.fillStyle = "rgba(255, 222, 154, " + a.toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(m.x * w, m.y * h, m.r, 0, TWO_PI);
        ctx.fill();
      }

      // Chime sparks & floating notes
      for (var j = 0; j < this.particles.length; j++) {
        var p = this.particles[j];
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        if (p.type === "note") {
          ctx.font = "700 " + Math.round(p.size) + "px Georgia, serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(p.char, p.x, p.y);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * p.life, 0, TWO_PI);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    _drawSplitLabel(ctx) {
      var cx = this.geom.cx;
      var cy = this.geom.cy;
      var r = this.geom.dialR;

      ctx.save();
      ctx.strokeStyle = "rgba(244, 211, 137, 0.72)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.92);
      ctx.lineTo(cx, cy + r * 0.92);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = "700 10px ui-monospace, monospace";
      ctx.fillStyle = "rgba(245, 235, 212, 0.85)";
      ctx.textAlign = "center";
      ctx.fillText("TRUE", cx - r * 0.45, cy + r * 1.32);
      ctx.fillStyle = "rgba(255, 198, 92, 0.95)";
      ctx.fillText("STROBE", cx + r * 0.45, cy + r * 1.32);
      ctx.restore();
    }
  }

  global.CuckooRenderer = CuckooRenderer;
})(window);
