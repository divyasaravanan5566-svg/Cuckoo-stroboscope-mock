/* ============================================================
 * Cuckoo Stroboscope — Main Controller & Game Loop
 * Coordinates DOM HUD, input handling, audio cues, physics
 * engine, and high-DPI 2D canvas renderer.
 * ============================================================ */
(function (global) {
  "use strict";

  var HIGH_SCORE_KEY = "cuckoo_stroboscope_best_v1";
  var PROGRESS_KEY = "cuckoo_stroboscope_progress_v1";
  var LIGHT_MODES = ["strobe", "split", "steady"];
  var LIGHT_LABELS = { strobe: "Strobe", split: "Split", steady: "Steady" };

  function safeReadProgress() {
    var fallback = { playerName: "Apprentice", bestScore: 0, maxHour: 0, bestStreak: 0, totalChimes: 0, unlockedLevel: 1, levelStars: {}, achievements: {} };
    try {
      var raw = global.localStorage.getItem(PROGRESS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        return {
          playerName: typeof parsed.playerName === "string" && parsed.playerName.trim() ? parsed.playerName.trim().slice(0, 20) : "Apprentice",
          bestScore: Number.isFinite(parsed.bestScore) ? parsed.bestScore : 0,
          maxHour: Number.isFinite(parsed.maxHour) ? parsed.maxHour : 0,
          bestStreak: Number.isFinite(parsed.bestStreak) ? parsed.bestStreak : 0,
          totalChimes: Number.isFinite(parsed.totalChimes) ? parsed.totalChimes : 0,
          unlockedLevel: Number.isFinite(parsed.unlockedLevel) ? Math.max(1, Math.min(5, parsed.unlockedLevel)) : 1,
          levelStars: parsed.levelStars && typeof parsed.levelStars === "object" ? parsed.levelStars : {},
          achievements: parsed.achievements && typeof parsed.achievements === "object" ? parsed.achievements : {}
        };
      }
      var legacy = parseInt(global.localStorage.getItem(HIGH_SCORE_KEY), 10);
      if (Number.isFinite(legacy) && legacy > 0) fallback.bestScore = legacy;
    } catch (e) {}
    return fallback;
  }

  function safeWriteProgress(prog) {
    try {
      global.localStorage.setItem(HIGH_SCORE_KEY, String(Math.floor(prog.bestScore)));
      global.localStorage.setItem(PROGRESS_KEY, JSON.stringify(prog));
    } catch (e) {
      // Ignore storage errors (private mode / file:// restrictions)
    }
  }

  class CuckooGame {
    constructor() {
      this.canvas = document.getElementById("gameCanvas");
      this.audio = new global.CuckooAudio();
      this.strobe = new global.StrobeEngine();
      this.renderer = new global.CuckooRenderer(this.canvas);
      this.player = new global.ClockmakerPlayer();
      this.player.resize(this.renderer.width, this.renderer.height);
      this.player.reset();

      // Game state
      this.state = "title"; // "title" | "playing" | "chiming" | "paused" | "gameover" | "victory" | "lab"
      this.prevPlayState = "playing";
      this.lightMode = "strobe";
      this.hour = 1;
      this.score = 0;
      this.progress = safeReadProgress();
      this.bestScore = this.progress.bestScore;
      this.streak = 0;
      this.bestStreak = 0;
      this.lives = 3;
      this.timeLeft = 65;
      this.hoursChimed = 0;

      // Chime animation sequence
      this.chimeTimer = 0;
      this.chimeDuration = 1.65;
      this.chimeAdvancePending = false;
      this.gearPuzzleScored = false;

      // Ambient tick timer
      this.tickAccum = 0;
      this.tickToggle = false;
      this.lastDetentAt = 0;

      // Continuous keyboard input tracking
      this.keys = Object.create(null);

      // Canvas drag state
      this.dragging = false;
      this.lastDragX = 0;

      // Callout timeout handle
      this.calloutTimer = null;

      // Loop timing
      this.rafId = 0;
      this.lastFrameTime = 0;

      // Cache DOM elements
      this._bindElements();
      this._bindEvents();

      // Configure attractive spinning demo behind the title screen
      this._loadHour(1, true);
      this.strobe.setStrobeHz(this.strobe.slotHz * 0.94); // gentle intriguing slow drift on title
      this._syncUI();
      this._updateOverlays();

      this.lastFrameTime = performance.now();
      this._loop(this.lastFrameTime);
    }

    _bindElements() {
      this.el = {
        modeBadge: document.getElementById("modeBadge"),
        hudStats: document.getElementById("hudStats"),
        scoreVal: document.getElementById("scoreVal"),
        streakVal: document.getElementById("streakVal"),
        livesVal: document.getElementById("livesVal"),
        timerVal: document.getElementById("timerVal"),
        timerPill: document.querySelector(".stat-pill-timer"),
        strobeBatteryFill: document.getElementById("strobeBatteryFill"),
        strobeBatteryVal: document.getElementById("strobeBatteryVal"),
        dashBatteryFill: document.getElementById("dashBatteryFill"),
        dashBatteryVal: document.getElementById("dashBatteryVal"),

        btnModeSwitch: document.getElementById("btnModeSwitch"),
        btnLightMode: document.getElementById("btnLightMode"),
        btnMute: document.getElementById("btnMute"),
        muteIcon: document.getElementById("muteIcon"),
        btnPause: document.getElementById("btnPause"),

        calloutBanner: document.getElementById("calloutBanner"),

        titleOverlay: document.getElementById("titleOverlay"),
        playerNameInput: document.getElementById("playerNameInput"),
        btnSaveProfile: document.getElementById("btnSaveProfile"),
        profileDisplay: document.getElementById("profileDisplay"),
        progPlayerName: document.getElementById("progPlayerName"),
        levelSelectRow: document.getElementById("levelSelectRow"),
        progressOverlay: document.getElementById("progressOverlay"),
        scoreboardOverlay: document.getElementById("scoreboardOverlay"),
        settingsOverlay: document.getElementById("settingsOverlay"),
        exitOverlay: document.getElementById("exitOverlay"),
        pauseOverlay: document.getElementById("pauseOverlay"),
        levelCompleteOverlay: document.getElementById("levelCompleteOverlay"),
        lcHeading: document.getElementById("lcHeading"),
        lcSubtitle: document.getElementById("lcSubtitle"),
        lcStars: document.getElementById("lcStars"),
        lcScore: document.getElementById("lcScore"),
        btnNextLevel: document.getElementById("btnNextLevel"),
        btnLevelMenu: document.getElementById("btnLevelMenu"),
        endOverlay: document.getElementById("endOverlay"),
        highScoreLine: document.getElementById("highScoreLine"),

        btnStartGame: document.getElementById("btnStartGame"),
        btnOpenProgress: document.getElementById("btnOpenProgress"),
        btnOpenScoreboard: document.getElementById("btnOpenScoreboard"),
        btnOpenSettings: document.getElementById("btnOpenSettings"),
        btnStartLab: document.getElementById("btnStartLab"),
        btnExitGame: document.getElementById("btnExitGame"),
        btnProgressBack: document.getElementById("btnProgressBack"),
        btnScoreboardBack: document.getElementById("btnScoreboardBack"),
        btnSettingsBack: document.getElementById("btnSettingsBack"),
        btnSettingMute: document.getElementById("btnSettingMute"),
        btnSettingLight: document.getElementById("btnSettingLight"),
        btnResetProgress: document.getElementById("btnResetProgress"),
        btnReturnMenu: document.getElementById("btnReturnMenu"),
        progBestScore: document.getElementById("progBestScore"),
        progMaxHour: document.getElementById("progMaxHour"),
        progBestStreak: document.getElementById("progBestStreak"),
        progTotalChimes: document.getElementById("progTotalChimes"),
        progHourBadges: document.getElementById("progHourBadges"),
        progAchievements: document.getElementById("progAchievements"),
        sbPlayerName: document.getElementById("sbPlayerName"),
        sbTotalScore: document.getElementById("sbTotalScore"),
        sbCompletedLevels: document.getElementById("sbCompletedLevels"),
        sbTotalStars: document.getElementById("sbTotalStars"),
        sbAchCount: document.getElementById("sbAchCount"),
        sbAchList: document.getElementById("sbAchList"),
        btnResume: document.getElementById("btnResume"),
        btnRestartPause: document.getElementById("btnRestartPause"),
        btnMenuPause: document.getElementById("btnMenuPause"),
        btnPlayAgain: document.getElementById("btnPlayAgain"),
        btnEndLab: document.getElementById("btnEndLab"),

        endHeading: document.getElementById("endHeading"),
        endSubtitle: document.getElementById("endSubtitle"),
        endScore: document.getElementById("endScore"),
        endHours: document.getElementById("endHours"),
        endBest: document.getElementById("endBest"),
        endStreak: document.getElementById("endStreak"),

        strobeSlider: document.getElementById("strobeSlider"),
        strobeHzReadout: document.getElementById("strobeHzReadout"),
        rpmEquivReadout: document.getElementById("rpmEquivReadout"),
        btnStepDownBig: document.getElementById("btnStepDownBig"),
        btnStepDown: document.getElementById("btnStepDown"),
        btnStepUp: document.getElementById("btnStepUp"),
        btnStepUpBig: document.getElementById("btnStepUpBig"),

        driftNeedle: document.getElementById("driftNeedle"),
        syncStatus: document.getElementById("syncStatus"),

        btnChime: document.getElementById("btnChime"),
        btnPhaseLeft: document.getElementById("btnPhaseLeft"),
        btnPhaseRight: document.getElementById("btnPhaseRight"),

        clockworkPanel: document.getElementById("clockworkPanel"),
        labPanel: document.getElementById("labPanel"),
        slotCountVal: document.getElementById("slotCountVal"),
        lightModeVal: document.getElementById("lightModeVal"),
        gateStateVal: document.getElementById("gateStateVal"),
        harmonicHint: document.getElementById("harmonicHint"),
        targetHintText: document.getElementById("targetHintText"),

        labRpmSlider: document.getElementById("labRpmSlider"),
        labRpmOut: document.getElementById("labRpmOut"),
        labSlotsSlider: document.getElementById("labSlotsSlider"),
        labSlotsOut: document.getElementById("labSlotsOut"),
        labTrailSlider: document.getElementById("labTrailSlider"),
        labTrailOut: document.getElementById("labTrailOut"),
        labMatchBadge: document.getElementById("labMatchBadge")
      };
    }

    _bindEvents() {
      var self = this;

      window.addEventListener("resize", function () {
        self.renderer.resize();
        self.player.resize(self.renderer.width, self.renderer.height);
      });

      // Overlay buttons
      this.el.btnStartGame.addEventListener("click", function () {
        self.audio.unlock();
        self.startClockwork();
      });
      this.el.btnOpenProgress.addEventListener("click", function () {
        self.audio.unlock();
        self.state = "progress";
        self._renderProgressOverlay();
        self._updateOverlays();
      });
      this.el.btnOpenScoreboard.addEventListener("click", function () {
        self.audio.unlock();
        self.state = "scoreboard";
        self._renderScoreboardOverlay();
        self._updateOverlays();
      });
      this.el.btnOpenSettings.addEventListener("click", function () {
        self.audio.unlock();
        self.state = "settings";
        self._syncSettingsOverlay();
        self._updateOverlays();
      });
      this.el.btnStartLab.addEventListener("click", function () {
        self.audio.unlock();
        self.enterLab();
      });
      this.el.btnExitGame.addEventListener("click", function () {
        self.audio.unlock();
        self.state = "exit";
        self._updateOverlays();
        try { global.close(); } catch (err) {}
      });
      this.el.btnProgressBack.addEventListener("click", function () {
        self.state = "title";
        self._updateOverlays();
      });
      this.el.btnScoreboardBack.addEventListener("click", function () {
        self.state = "title";
        self._updateOverlays();
      });
      this.el.btnSettingsBack.addEventListener("click", function () {
        self.state = "title";
        self._updateOverlays();
      });
      this.el.btnReturnMenu.addEventListener("click", function () {
        self.state = "title";
        self._updateOverlays();
      });
      this.el.btnSettingMute.addEventListener("click", function () {
        self.audio.unlock();
        var muted = self.audio.toggleMute();
        self.el.muteIcon.textContent = muted ? "✕" : "♪";
        self.el.btnMute.classList.toggle("active", muted);
        self._syncSettingsOverlay();
      });
      this.el.btnSettingLight.addEventListener("click", function () {
        self.audio.unlock();
        self.cycleLightMode();
        self._syncSettingsOverlay();
      });
      this.el.btnSaveProfile.addEventListener("click", function () {
        self.audio.unlock();
        self._savePlayerProfile();
      });
      this.el.playerNameInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          self._savePlayerProfile();
        }
      });

      this.el.btnResetProgress.addEventListener("click", function () {
        self.progress = { playerName: self.progress.playerName || "Apprentice", bestScore: 0, maxHour: 0, bestStreak: 0, totalChimes: 0, unlockedLevel: 1, levelStars: {}, achievements: {} };
        self.bestScore = 0;
        safeWriteProgress(self.progress);
        self._syncUI();
        self._updateOverlays();
        self.showCallout("Workshop records reset.", "");
      });

      // 5-Level selector buttons on Main Menu
      var lvlBtns = this.el.levelSelectRow.querySelectorAll(".level-btn");
      for (var lb = 0; lb < lvlBtns.length; lb++) {
        lvlBtns[lb].addEventListener("click", function () {
          var lvl = parseInt(this.getAttribute("data-level"), 10);
          if (lvl <= self.progress.unlockedLevel) {
            self.audio.unlock();
            self.startClockwork(lvl);
          }
        });
      }
      this.el.btnResume.addEventListener("click", function () {
        self.togglePause();
      });
      this.el.btnRestartPause.addEventListener("click", function () {
        self.audio.unlock();
        self.startClockwork();
      });
      this.el.btnMenuPause.addEventListener("click", function () {
        self.state = "title";
        self._loadHour(1, true);
        self._updateOverlays();
        self._syncUI();
      });
      this.el.btnPlayAgain.addEventListener("click", function () {
        self.audio.unlock();
        self.startClockwork();
      });
      this.el.btnNextLevel.addEventListener("click", function () {
        self.audio.unlock();
        self.advanceToNextLevel();
      });
      this.el.btnLevelMenu.addEventListener("click", function () {
        self.state = "title";
        self._loadHour(1, true);
        self._updateOverlays();
        self._syncUI();
      });
      this.el.btnEndLab.addEventListener("click", function () {
        self.audio.unlock();
        self.enterLab();
      });

      // Top bar buttons
      this.el.btnModeSwitch.addEventListener("click", function () {
        self.audio.unlock();
        if (self.state === "lab") {
          self.startClockwork();
        } else {
          self.enterLab();
        }
      });
      this.el.btnLightMode.addEventListener("click", function () {
        self.audio.unlock();
        self.cycleLightMode();
      });
      this.el.btnMute.addEventListener("click", function () {
        self.audio.unlock();
        var muted = self.audio.toggleMute();
        self.el.muteIcon.textContent = muted ? "✕" : "♪";
        self.el.btnMute.classList.toggle("active", muted);
      });
      this.el.btnPause.addEventListener("click", function () {
        self.togglePause();
      });

      // Tuner slider & quick steps
      this.el.strobeSlider.addEventListener("input", function () {
        self.audio.unlock();
        self._setStrobeWithDetent(parseFloat(self.el.strobeSlider.value));
      });
      this.el.btnStepDownBig.addEventListener("click", function () {
        self.audio.unlock();
        self._setStrobeWithDetent(self.strobe.strobeHz - 0.5);
      });
      this.el.btnStepDown.addEventListener("click", function () {
        self.audio.unlock();
        self._setStrobeWithDetent(self.strobe.strobeHz - 0.05);
      });
      this.el.btnStepUp.addEventListener("click", function () {
        self.audio.unlock();
        self._setStrobeWithDetent(self.strobe.strobeHz + 0.05);
      });
      this.el.btnStepUpBig.addEventListener("click", function () {
        self.audio.unlock();
        self._setStrobeWithDetent(self.strobe.strobeHz + 0.5);
      });

      // Chime & Phase buttons
      this.el.btnChime.addEventListener("click", function () {
        self.audio.unlock();
        self.attemptChime();
      });
      this.el.btnPhaseLeft.addEventListener("click", function () {
        self.audio.unlock();
        self.nudgePhase(-0.18);
      });
      this.el.btnPhaseRight.addEventListener("click", function () {
        self.audio.unlock();
        self.nudgePhase(0.18);
      });

      // Lab sandbox sliders
      this.el.labRpmSlider.addEventListener("input", function () {
        var rpm = parseInt(self.el.labRpmSlider.value, 10);
        self.strobe.baseRpm = rpm;
        self.strobe.currentRpm = rpm;
        self.strobe._computeMetrics();
        self.el.labRpmOut.textContent = String(rpm);
        self._syncUI();
      });
      this.el.labSlotsSlider.addEventListener("input", function () {
        var slots = parseInt(self.el.labSlotsSlider.value, 10);
        self.strobe.slots = slots;
        self.strobe.innerSlots = Math.max(2, Math.floor(slots / 2));
        self.strobe._computeMetrics();
        self.el.labSlotsOut.textContent = String(slots);
        self._syncUI();
      });
      this.el.labTrailSlider.addEventListener("input", function () {
        var pct = parseInt(self.el.labTrailSlider.value, 10);
        self.strobe.trailStrength = pct / 100;
        self.el.labTrailOut.textContent = pct + "%";
      });

      // Keyboard controls
      window.addEventListener("keydown", function (e) {
        if (document.activeElement === self.el.playerNameInput) return;
        if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].indexOf(e.code) >= 0) {
          e.preventDefault();
        }
        self.audio.unlock();
        self.keys[e.code] = true;

        if (e.repeat) return;
        if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
          if (self.state === "playing" || self.state === "lab") {
            self.player.requestJump();
          } else if (e.code === "Space" && (self.state === "title" || self.state === "gameover" || self.state === "victory")) {
            self.startClockwork();
          } else if (e.code === "Space" && self.state === "paused") {
            self.togglePause();
          }
        } else if (e.code === "KeyF" || e.code === "Enter") {
          if (self.state === "playing" || self.state === "lab") {
            self.attemptChime();
          } else if (self.state === "levelComplete") {
            self.advanceToNextLevel();
          } else if (self.state === "title" || self.state === "gameover" || self.state === "victory") {
            self.startClockwork();
          } else if (self.state === "paused") {
            self.togglePause();
          }
        } else if (e.code === "KeyP" || e.code === "Escape") {
          self.togglePause();
        } else if (e.code === "KeyL") {
          self.cycleLightMode();
        } else if (e.code === "KeyM") {
          var muted = self.audio.toggleMute();
          self.el.muteIcon.textContent = muted ? "✕" : "♪";
          self.el.btnMute.classList.toggle("active", muted);
        } else if (e.code === "KeyR" && (self.state === "playing" || self.state === "paused" || self.state === "gameover" || self.state === "victory")) {
          self.startClockwork();
        }
      });

      window.addEventListener("keyup", function (e) {
        self.keys[e.code] = false;
        if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
          self.player.cutJump();
        }
      });

      // Mouse wheel tuning over canvas
      this.canvas.addEventListener("wheel", function (e) {
        if (self.state !== "playing" && self.state !== "lab") return;
        e.preventDefault();
        self.audio.unlock();
        var step = e.shiftKey ? 0.05 : 0.15;
        var dir = e.deltaY < 0 ? 1 : -1;
        self._setStrobeWithDetent(self.strobe.strobeHz + dir * step);
      }, { passive: false });

      // Pointer drag on canvas to tune strobe smoothly, or click pull-chain to chime
      this.canvas.addEventListener("pointerdown", function (e) {
        if (self.state !== "playing" && self.state !== "lab") return;
        self.audio.unlock();
        var pt = self._canvasPoint(e);
        if (self.renderer.hitTestPullChain(pt.x, pt.y)) {
          self.attemptChime();
          return;
        }
        self.dragging = true;
        self.lastDragX = pt.x;
        try { self.canvas.setPointerCapture(e.pointerId); } catch (err) {}
      });

      this.canvas.addEventListener("pointermove", function (e) {
        if (!self.dragging) return;
        var pt = self._canvasPoint(e);
        var dx = pt.x - self.lastDragX;
        self.lastDragX = pt.x;
        var scale = e.shiftKey ? 0.004 : 0.015;
        self._setStrobeWithDetent(self.strobe.strobeHz + dx * scale);
      });

      var endDrag = function () { self.dragging = false; };
      this.canvas.addEventListener("pointerup", endDrag);
      this.canvas.addEventListener("pointercancel", endDrag);
    }

    _canvasPoint(e) {
      var rect = this.canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    _setStrobeWithDetent(hz) {
      var before = this.strobe.strobeHz;
      this.strobe.setStrobeHz(hz);
      this.el.strobeSlider.value = String(this.strobe.strobeHz);
      var now = performance.now();
      if (Math.abs(this.strobe.strobeHz - before) >= 0.04 && now - this.lastDetentAt > 55) {
        this.lastDetentAt = now;
        this.audio.playDetent(0.75 + (this.strobe.strobeHz / 12) * 0.65);
      }
      this._syncUI();
    }

    nudgePhase(rad) {
      if (this.state !== "playing" && this.state !== "lab") return;
      this.strobe.nudgePhase(rad);
      this.audio.playDetent(1.1);
      this._syncUI();
    }

    cycleLightMode() {
      var idx = LIGHT_MODES.indexOf(this.lightMode);
      this.lightMode = LIGHT_MODES[(idx + 1) % LIGHT_MODES.length];
      var label = LIGHT_LABELS[this.lightMode];
      this.el.btnLightMode.textContent = label;
      this.el.lightModeVal.textContent = label;
      this.showCallout("Light Mode: " + label, "");
    }

    togglePause() {
      if (this.state === "playing" || this.state === "chiming" || this.state === "lab") {
        this.prevPlayState = this.state;
        this.state = "paused";
        this._updateOverlays();
      } else if (this.state === "paused") {
        this.state = this.prevPlayState;
        this.lastFrameTime = performance.now();
        this._updateOverlays();
      }
    }

    startClockwork(startHour) {
      var lvl = startHour && startHour >= 1 && startHour <= 12 ? startHour : 1;
      this.state = "playing";
      this.hour = lvl;
      this.score = 0;
      this.streak = 0;
      this.bestStreak = 0;
      this.lives = 3;
      this.hoursChimed = 0;
      this.chimeTimer = 0;
      this.chimeAdvancePending = false;
      this.strobe.trailStrength = 0.65;
      this.player.reset();
      this._loadHour(lvl, false);
      this._updateOverlays();
      this._syncUI();
      this.showCallout("Hour " + global.StrobeLevels.romanHour(lvl) + " — Freeze the spinning wheel!", "");
    }

    enterLab() {
      this.state = "lab";
      this.chimeTimer = 0;
      this.chimeAdvancePending = false;
      this.player.reset();
      var rpm = parseInt(this.el.labRpmSlider.value, 10) || 45;
      var slots = parseInt(this.el.labSlotsSlider.value, 10) || 6;
      this.strobe.trailStrength = (parseInt(this.el.labTrailSlider.value, 10) || 65) / 100;
      this.strobe.configure({
        baseRpm: rpm,
        slots: slots,
        innerSlots: Math.max(2, Math.floor(slots / 2)),
        driftAmp: 0,
        driftFreq: 0,
        startStrobe: 4.5
      });
      this.el.strobeSlider.value = String(this.strobe.strobeHz);
      this._updateOverlays();
      this._syncUI();
      this.showCallout("Lab Sandbox — Experiment freely!", "");
    }

    _loadHour(h, isTitleDemo) {
      var cfg = global.StrobeLevels.getHourConfig(h);
      this.hour = cfg.hour;
      this.timeLeft = cfg.timer;
      this.gearPuzzleScored = false;
      this.strobe.configure({
        baseRpm: cfg.baseRpm,
        slots: cfg.slots,
        innerSlots: cfg.innerSlots,
        driftAmp: isTitleDemo ? 0 : cfg.driftAmp,
        driftFreq: isTitleDemo ? 0 : cfg.driftFreq,
        startStrobe: cfg.startStrobe
      });
      this.player.configureLevel(cfg.hour);
      this.el.strobeSlider.value = String(this.strobe.strobeHz);
      this.el.slotCountVal.textContent = String(cfg.slots);
      this.el.targetHintText.textContent = cfg.hour === 1
        ? "Attic Threshold: Freeze 2 gear nodes, cross to EXIT or press F!"
        : (cfg.hour === 2
          ? "Brass Gearworks: Freeze 4 gear nodes, ride shuttles & lifts to EXIT!"
          : (cfg.hour === 3
            ? "Clock Tower: Climb vertical platforms, hit Checkpoint, reach Tower EXIT!"
            : cfg.hint));
      this.el.harmonicHint.textContent = cfg.driftAmp > 0 ? "Swaying RPM" : "Lock: 1× Clean";
    }

    attemptChime() {
      if (this.state !== "playing" && this.state !== "lab") return;

      var result = this.strobe.evaluateChime();

      if (this.state === "lab") {
        // In Lab mode, always allow playful cuckoo release when locked, or gentle feedback otherwise
        if (result.ok) {
          this.renderer.triggerChimeEffect(result.isPerfect);
          this.audio.playChime(result.isPerfect);
          this.audio.playCuckoo(1);
          this.state = "chiming";
          this.chimeTimer = 0;
          this.chimeAdvancePending = false;
          this.showCallout(result.reason + " (Lab)", "good");
        } else {
          this.renderer.triggerMisfireEffect();
          this.audio.playMisfire();
          this.showCallout(result.reason, "warn");
        }
        return;
      }

      if (result.ok) {
        this.streak++;
        if (this.streak > this.bestStreak) this.bestStreak = this.streak;
        this.hoursChimed++;
        var timeBonus = Math.round(this.timeLeft * 5);
        var mult = Math.min(4, 1 + Math.floor((this.streak - 1) / 2) * 0.5);
        var gained = Math.round((result.baseScore + timeBonus) * mult);
        this.score += gained;
        if (this.score > this.bestScore) {
          this.bestScore = this.score;
          this.progress.bestScore = this.bestScore;
        }
        if (this.hour > this.progress.maxHour) this.progress.maxHour = this.hour;
        if (this.hour < 5 && this.hour + 1 > this.progress.unlockedLevel) {
          this.progress.unlockedLevel = this.hour + 1;
        }
        var stars = this._calcStars();
        this._awardLevelStarsAndAchievements(this.hour, stars, result.isPerfect);
        if (this.bestStreak > this.progress.bestStreak) this.progress.bestStreak = this.bestStreak;
        this.progress.totalChimes++;
        safeWriteProgress(this.progress);

        this.renderer.triggerChimeEffect(result.isPerfect);
        this.audio.playChime(result.isPerfect);
        this.audio.playCuckoo(this.hour >= 10 ? 2 : 1);

        this.state = "chiming";
        this.chimeTimer = 0;
        this.chimeAdvancePending = true;
        this.showCallout(result.reason + " +" + gained, "good");
        this._syncUI();
      } else {
        this.streak = 0;
        this.lives--;
        this.timeLeft = Math.max(0, this.timeLeft - 4);
        this.renderer.triggerMisfireEffect();
        this.audio.playMisfire();
        this.showCallout(result.reason, "warn");
        if (this.lives <= 0) {
          this._finishGame(false, "The escapement jammed after too many misfires.");
        }
        this._syncUI();
      }
    }

    _finishGame(isVictory, subtitle) {
      this.state = isVictory ? "victory" : "gameover";
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        this.progress.bestScore = this.bestScore;
      }
      if (this.bestStreak > this.progress.bestStreak) {
        this.progress.bestStreak = this.bestStreak;
      }
      safeWriteProgress(this.progress);
      if (isVictory) {
        this.audio.playVictory();
      }
      this.el.endHeading.textContent = isVictory ? "Grand Midnight Chime!" : "Mainspring Unwound";
      this.el.endSubtitle.textContent = subtitle;
      this.el.endScore.textContent = String(this.score);
      this.el.endHours.textContent = this.hoursChimed + " / 12";
      this.el.endBest.textContent = String(this.bestScore);
      this.el.endStreak.textContent = "×" + this.bestStreak;
      this._updateOverlays();
    }

    showCallout(text, kind) {
      var el = this.el.calloutBanner;
      el.textContent = text;
      el.className = "callout-banner show" + (kind ? " " + kind : "");
      if (this.calloutTimer) clearTimeout(this.calloutTimer);
      this.calloutTimer = setTimeout(function () {
        el.classList.remove("show");
      }, 2100);
    }

    _savePlayerProfile() {
      var raw = (this.el.playerNameInput.value || "").trim().slice(0, 20);
      var name = raw || "Apprentice";
      this.progress.playerName = name;
      safeWriteProgress(this.progress);
      this._updateOverlays();
      this.showCallout("Profile saved: " + name, "good");
    }

    _calcStars() {
      if (this.lives >= 3 && this.timeLeft >= 25) return 3;
      if (this.lives >= 2 && this.timeLeft >= 12) return 2;
      return 1;
    }

    _awardLevelStarsAndAchievements(level, stars, isPerfect) {
      var prev = this.progress.levelStars[level] || 0;
      if (stars > prev) this.progress.levelStars[level] = stars;
      if (isPerfect) this.progress.achievements.perfectChime = true;
      if (stars === 3) this.progress.achievements.speedRunner = true;
      if (this.progress.unlockedLevel >= 5) this.progress.achievements.allLevels = true;
    }

    _renderProgressOverlay() {
      this.el.progPlayerName.textContent = "Profile: " + (this.progress.playerName || "Apprentice");
      this.el.progBestScore.textContent = String(this.progress.bestScore);
      this.el.progMaxHour.textContent = this.progress.maxHour + " / 12";
      this.el.progBestStreak.textContent = "×" + this.progress.bestStreak;
      this.el.progTotalChimes.textContent = String(this.progress.totalChimes);
      var html = "";
      for (var h = 1; h <= 12; h++) {
        var cleared = h <= this.progress.maxHour;
        var st = this.progress.levelStars[h] || 0;
        var starTxt = st > 0 ? " " + "★".repeat(st) : "";
        html += '<div class="hour-badge' + (cleared ? ' cleared' : '') + '">' + global.StrobeLevels.romanHour(h) + starTxt + '</div>';
      }
      this.el.progHourBadges.innerHTML = html;

      var defs = [
        { key: "firstLock", title: "⚙ First Freeze", desc: "Freeze a gear puzzle" },
        { key: "perfectChime", title: "✦ Master Tuner", desc: "Perfect freeze chime" },
        { key: "speedRunner", title: "★ Swift Clockmaker", desc: "Earn 3★ on a level" },
        { key: "allLevels", title: "♛ Grand Horologist", desc: "Unlock all 5 levels" }
      ];
      var achHtml = "";
      for (var a = 0; a < defs.length; a++) {
        var d = defs[a];
        var ok = Boolean(this.progress.achievements[d.key]);
        achHtml += '<div class="ach-badge' + (ok ? ' unlocked' : '') + '">' + d.title + '<br><small>' + d.desc + '</small></div>';
      }
      this.el.progAchievements.innerHTML = achHtml;
    }

    _renderScoreboardOverlay() {
      var pName = this.progress.playerName || "Apprentice";
      this.el.sbPlayerName.textContent = "Clockmaker: " + pName;
      this.el.sbTotalScore.textContent = String(this.progress.bestScore);
      var completed = Math.min(5, this.progress.maxHour || 0);
      this.el.sbCompletedLevels.textContent = completed + " / 5";

      var totalStars = 0;
      for (var lv = 1; lv <= 5; lv++) {
        totalStars += (this.progress.levelStars[lv] || 0);
      }
      this.el.sbTotalStars.textContent = totalStars + " ★";

      var defs = [
        { key: "firstLock", title: "⚙ First Freeze" },
        { key: "perfectChime", title: "✦ Master Tuner" },
        { key: "speedRunner", title: "★ Swift Clockmaker" },
        { key: "allLevels", title: "♛ Grand Horologist" }
      ];
      var unlockedCount = 0;
      var html = "";
      for (var i = 0; i < defs.length; i++) {
        var ok = Boolean(this.progress.achievements[defs[i].key]);
        if (ok) unlockedCount++;
        html += '<div class="ach-badge' + (ok ? ' unlocked' : '') + '">' + defs[i].title + '</div>';
      }
      this.el.sbAchCount.textContent = unlockedCount + " / " + defs.length;
      this.el.sbAchList.innerHTML = html;
    }

    _syncSettingsOverlay() {
      this.el.btnSettingMute.textContent = this.audio.muted ? "Sound: OFF" : "Sound: ON";
      this.el.btnSettingLight.textContent = LIGHT_LABELS[this.lightMode];
    }

    advanceToNextLevel() {
      this.state = "playing";
      this._loadHour(this.hour + 1, false);
      this._updateOverlays();
      this._syncUI();
      this.showCallout("Hour " + global.StrobeLevels.romanHour(this.hour) + " — Keep tuning!", "");
    }

    _updateOverlays() {
      var isTitle = this.state === "title";
      var isProgress = this.state === "progress";
      var isScoreboard = this.state === "scoreboard";
      var isSettings = this.state === "settings";
      var isExit = this.state === "exit";
      var isPause = this.state === "paused";
      var isLevelComplete = this.state === "levelComplete";
      var isEnd = this.state === "gameover" || this.state === "victory";
      var isLab = this.state === "lab"
        || (this.state === "chiming" && !this.chimeAdvancePending)
        || (this.state === "paused" && this.prevPlayState === "lab");

      this.el.titleOverlay.classList.toggle("active", isTitle);
      this.el.progressOverlay.classList.toggle("active", isProgress);
      this.el.scoreboardOverlay.classList.toggle("active", isScoreboard);
      this.el.settingsOverlay.classList.toggle("active", isSettings);
      this.el.exitOverlay.classList.toggle("active", isExit);
      this.el.pauseOverlay.classList.toggle("active", isPause);
      this.el.levelCompleteOverlay.classList.toggle("active", isLevelComplete);
      this.el.endOverlay.classList.toggle("active", isEnd);

      this.el.clockworkPanel.classList.toggle("hidden", isLab);
      this.el.labPanel.classList.toggle("hidden", !isLab);
      this.el.hudStats.classList.toggle("hidden", isLab);
      this.el.btnModeSwitch.textContent = isLab ? "Game" : "Lab";
      this.el.btnModeSwitch.classList.toggle("active", isLab);

      this.el.highScoreLine.textContent = "Best Score: " + this.bestScore;
      var pName = this.progress.playerName || "Apprentice";
      this.el.profileDisplay.textContent = "Clockmaker: " + pName;
      if (document.activeElement !== this.el.playerNameInput) {
        this.el.playerNameInput.value = pName === "Apprentice" ? "" : pName;
      }

      // Sync 5-level unlock buttons
      var lvlBtns = this.el.levelSelectRow.querySelectorAll(".level-btn");
      for (var i = 0; i < lvlBtns.length; i++) {
        var lvl = parseInt(lvlBtns[i].getAttribute("data-level"), 10);
        lvlBtns[i].disabled = lvl > this.progress.unlockedLevel;
      }
    }

    _syncUI() {
      var isLab = this.state === "lab"
        || (this.state === "chiming" && !this.chimeAdvancePending)
        || (this.state === "paused" && this.prevPlayState === "lab");
      this.el.modeBadge.textContent = isLab
        ? "Optical Lab Sandbox"
        : (this.hour === 1
          ? "Attic Threshold · Hour I"
          : (this.hour === 2
            ? "Brass Gearworks · Hour II"
            : (this.hour === 3
              ? "Clock Tower · Hour III"
              : "Clockwork · Hour " + global.StrobeLevels.romanHour(this.hour))));

      this.el.scoreVal.textContent = String(this.score);
      var mult = Math.min(4, 1 + Math.floor(Math.max(0, this.streak - 1) / 2) * 0.5);
      this.el.streakVal.textContent = "×" + (mult % 1 === 0 ? mult : mult.toFixed(1));
      this.el.livesVal.textContent = "●".repeat(Math.max(0, this.lives)) + "○".repeat(Math.max(0, 3 - this.lives));
      this.el.livesVal.setAttribute("aria-label", this.lives + " attempts left");
      this.el.timerVal.textContent = "∞";
      this.el.timerPill.classList.remove("low");

      // Battery gauges
      var sPct = Math.round(this.player.strobeEnergy);
      var dPct = Math.round(this.player.dashEnergy);
      this.el.strobeBatteryFill.style.width = sPct + "%";
      this.el.strobeBatteryVal.textContent = sPct + "%";
      this.el.strobeBatteryFill.parentElement.parentElement.classList.toggle("low", sPct < 25);

      this.el.dashBatteryFill.style.width = dPct + "%";
      this.el.dashBatteryVal.textContent = dPct + "%";
      this.el.dashBatteryFill.parentElement.parentElement.classList.toggle("low", dPct < 25);

      // Strobe frequency readouts
      this.el.strobeHzReadout.textContent = this.strobe.strobeHz.toFixed(2) + " Hz";
      this.el.rpmEquivReadout.textContent = "(" + Math.round(this.strobe.strobeHz * 60) + " FPM)";
      this.el.strobeSlider.value = String(this.strobe.strobeHz);

      // Drift needle position (-1..+1 -> 6%..94%)
      var pct = 50 + this.strobe.getNeedleOffset() * 44;
      this.el.driftNeedle.style.left = pct.toFixed(1) + "%";

      // Sync badge styling
      var sb = this.el.syncStatus;
      sb.textContent = this.strobe.syncLabel;
      sb.className = "sync-badge";
      if (this.strobe.harmonicType === "fundamental") sb.classList.add("locked");
      else if (this.strobe.harmonicType === "sub" || this.strobe.harmonicType === "super") sb.classList.add("harmonic");
      else if (this.strobe.harmonicType === "near") sb.classList.add("steady");

      // Gate & ready glow
      var ready = this.strobe.harmonicType === "fundamental" && this.strobe.gateAligned;
      this.el.btnChime.classList.toggle("ready", ready);
      this.el.gateStateVal.textContent = this.strobe.gateAligned ? "ALIGNED" : "WAIT";
      this.el.gateStateVal.style.color = this.strobe.gateAligned ? "#5ee39a" : "";

      if (isLab) {
        this.el.labMatchBadge.textContent = "True: " + this.strobe.slotHz.toFixed(2) + " Hz";
      }
    }

    _handleHeldKeys(dt) {
      if (this.state !== "playing" && this.state !== "lab") return;
      var sprint = this.keys.ShiftLeft || this.keys.ShiftRight;
      var freqSpeed = sprint ? 0.45 : 2.1; // Hz/sec
      var changed = false;

      // Player movement (Arrows / WASD + Shift sprint + Space/W/Up jump)
      this.player.gearsFrozen = (this.strobe.harmonicType === "fundamental") && this.player.strobeEnergy > 0.5;
      if (this.state === "playing" && this.player.gearsFrozen && !this.gearPuzzleScored) {
        this.gearPuzzleScored = true;
        this.score += 150;
        this.progress.achievements.firstLock = true;
        if (this.score > this.bestScore) {
          this.bestScore = this.score;
          this.progress.bestScore = this.bestScore;
        }
        safeWriteProgress(this.progress);
        this.showCallout("Gear Puzzle Frozen! +150", "good");
      }
      var moveDir = 0;
      if (this.keys.ArrowLeft || this.keys.KeyA) moveDir -= 1;
      if (this.keys.ArrowRight || this.keys.KeyD) moveDir += 1;
      var fastFall = Boolean(this.keys.ArrowDown || this.keys.KeyS);
      var strobeActive = this.lightMode !== "steady";
      this.player.update(dt, moveDir, sprint, fastFall, strobeActive);
      if (this.state === "playing" && this.player.exitReached) {
        this.player.exitReached = false;
        this.renderer.triggerChimeEffect(true);
        this.audio.playChime(true);
        this.audio.playCuckoo(1);
        this.hoursChimed++;
        this.score += 500 + Math.round(this.timeLeft * 5);
        if (this.score > this.bestScore) {
          this.bestScore = this.score;
          this.progress.bestScore = this.bestScore;
        }
        if (this.hour > this.progress.maxHour) this.progress.maxHour = this.hour;
        if (this.hour < 5 && this.hour + 1 > this.progress.unlockedLevel) {
          this.progress.unlockedLevel = this.hour + 1;
        }
        var exitStars = this._calcStars();
        this._awardLevelStarsAndAchievements(this.hour, exitStars, true);
        this.progress.totalChimes++;
        safeWriteProgress(this.progress);
        this.state = "chiming";
        this.chimeTimer = 0;
        this.chimeAdvancePending = true;
        this.showCallout("Level " + this.hour + " Cleared! " + "★".repeat(exitStars) + " +500", "good");
      }

      // Keyboard strobe tuning ([ / ])
      if (this.keys.BracketLeft) {
        this.strobe.setStrobeHz(this.strobe.strobeHz - freqSpeed * dt);
        changed = true;
      }
      if (this.keys.BracketRight) {
        this.strobe.setStrobeHz(this.strobe.strobeHz + freqSpeed * dt);
        changed = true;
      }
      if (this.keys.KeyQ) {
        this.strobe.nudgePhase(-(sprint ? 0.85 : 2.2) * dt);
        changed = true;
      }
      if (this.keys.KeyE) {
        this.strobe.nudgePhase((sprint ? 0.85 : 2.2) * dt);
        changed = true;
      }

      if (changed) {
        this._syncUI();
      }
    }

    _loop(now) {
      var self = this;
      var dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;

      if (this.state !== "paused") {
        this._handleHeldKeys(dt);

        var isLab = this.state === "lab"
        || (this.state === "chiming" && !this.chimeAdvancePending)
        || (this.state === "paused" && this.prevPlayState === "lab");
        this.strobe.update(dt, isLab);

        // Soft pendulum tick-tock during active play
        if (this.state === "playing" || this.state === "lab") {
          this.tickAccum += dt;
          if (this.tickAccum >= 0.6) {
            this.tickAccum -= 0.6;
            this.tickToggle = !this.tickToggle;
            this.audio.playTick(this.tickToggle);
          }
          if (this.strobe.pulseJustFired && this.lightMode !== "steady" && this.strobe.strobeHz <= 6.5) {
            this.audio.playStrobePulse(this.strobe.lockQuality);
          }
        }

        // Untimed relaxed clockwork mode (no countdown)

        // Chime pop-out animation sequence
        var chimeProg = 0;
        if (this.state === "chiming") {
          this.chimeTimer += dt;
          chimeProg = Math.min(1, this.chimeTimer / this.chimeDuration);
          if (this.chimeTimer >= this.chimeDuration) {
            if (this.chimeAdvancePending) {
              this.chimeAdvancePending = false;
              if (this.hour >= 12) {
                this._finishGame(true, "Every hour chimed in golden harmony!");
              } else {
                var stars = this._calcStars();
                this.el.lcHeading.textContent = "Level " + this.hour + " Complete!";
                this.el.lcSubtitle.textContent = "Great job! Next up: Hour " + global.StrobeLevels.romanHour(this.hour + 1) + ".";
                this.el.lcStars.textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
                this.el.lcScore.textContent = String(this.score);
                this.state = "levelComplete";
                this._updateOverlays();
              }
            } else {
              this.state = "lab";
            }
          }
        }

        this.renderer.updateEffects(dt, this.state === "chiming", chimeProg);
        this._syncUI();
      }

      // Render frame
      this.renderer.render({
        strobe: this.strobe,
        player: this.player,
        lightMode: this.lightMode,
        isReady: this.strobe.harmonicType === "fundamental" && this.strobe.gateAligned
      });

      this.rafId = requestAnimationFrame(function (ts) {
        self._loop(ts);
      });
    }
  }

  function boot() {
    if (!document.getElementById("gameCanvas")) return;
    global.cuckooGame = new CuckooGame();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window);
