(() => {
  class QuizSoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.bgInterval = null;
      this.bgStep = 0;
      this.bgMode = null;
    }

    ensureContext() {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      if (!this.ctx) {
        this.ctx = new AudioContextClass();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    unlock() {
      return this.ensureContext();
    }

    setMuted(nextMuted) {
      this.muted = Boolean(nextMuted);
      if (this.muted) {
        this.stopBackgroundMusic();
      }
      return this.muted;
    }

    toggleMute() {
      return this.setMuted(!this.muted);
    }

    playTone({ freq, startOffset = 0, duration = 0.14, type = "triangle", volume = 0.12, endFreq = null }) {
      if (this.muted) return;
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== "running") return;

      const t0 = ctx.currentTime + startOffset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
      }

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    }

    // Yüngül Kahoot üslublu fon musiqisi (lobi / gözləmə / sual)
    startBackgroundMusic(mode = "lobby") {
      if (this.muted) return;
      if (this.bgInterval && this.bgMode === mode) return;

      this.stopBackgroundMusic();
      this.bgMode = mode;
      this.bgStep = 0;

      const lobbyBass = [130.81, 0, 164.81, 196.0, 146.83, 0, 174.61, 196.0];
      const lobbyLead = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 783.99, 880.0];

      const questionBass = [146.83, 146.83, 174.61, 196.0, 164.81, 164.81, 196.0, 220.0];
      const questionPulse = [440, 0, 523.25, 0, 587.33, 0, 659.25, 523.25];

      const tempoMs = mode === "question" ? 240 : 320;

      this.bgInterval = setInterval(() => {
        if (this.muted) {
          this.stopBackgroundMusic();
          return;
        }
        const ctx = this.ensureContext();
        if (!ctx || ctx.state !== "running") return;

        const idx = this.bgStep % 8;
        this.bgStep += 1;

        const bassFreq = mode === "question" ? questionBass[idx] : lobbyBass[idx];
        const leadFreq = mode === "question" ? questionPulse[idx] : lobbyLead[idx];

        if (bassFreq > 0) {
          this.playTone({
            freq: bassFreq,
            duration: 0.18,
            type: "triangle",
            volume: 0.045,
          });
        }
        if (leadFreq > 0) {
          this.playTone({
            freq: leadFreq,
            duration: 0.11,
            type: "sine",
            volume: 0.025,
          });
        }
      }, tempoMs);
    }

    stopBackgroundMusic() {
      if (this.bgInterval) {
        clearInterval(this.bgInterval);
        this.bgInterval = null;
      }
      this.bgMode = null;
    }

    // 3-2-1 geri sayım tıqqıltısı
    playCountdownTick(count) {
      const freq = count === 1 ? 880 : 660;
      this.playTone({ freq, duration: 0.13, type: "triangle", volume: 0.16 });
    }

    // Sual başlayanda qısa enerji akordu
    playQuestionStart() {
      this.playTone({ freq: 523.25, startOffset: 0, duration: 0.12, type: "triangle", volume: 0.13 });
      this.playTone({ freq: 659.25, startOffset: 0.08, duration: 0.12, type: "triangle", volume: 0.13 });
      this.playTone({ freq: 783.99, startOffset: 0.16, duration: 0.22, type: "triangle", volume: 0.15 });
    }

    // 15 saniyəlik taymer tıqqıltısı
    playTimerTick(remaining) {
      if (remaining <= 0) return;
      const isUrgent = remaining <= 5;
      this.playTone({
        freq: isUrgent ? 987.77 : 740,
        duration: isUrgent ? 0.08 : 0.05,
        type: isUrgent ? "square" : "sine",
        volume: isUrgent ? 0.07 : 0.035,
      });
    }

    // Oyunçu cavab göndərəndə yüngül klik
    playAnswerPop() {
      this.playTone({
        freq: 587.33,
        endFreq: 783.99,
        duration: 0.06,
        type: "sine",
        volume: 0.05,
      });
    }

    // Sual bitəndə doğru/səhv nəticə səsi
    playRevealSound(hasCorrectAnswers = true) {
      if (hasCorrectAnswers) {
        this.playTone({ freq: 523.25, startOffset: 0, duration: 0.14, type: "triangle", volume: 0.14 });
        this.playTone({ freq: 659.25, startOffset: 0.09, duration: 0.14, type: "triangle", volume: 0.14 });
        this.playTone({ freq: 783.99, startOffset: 0.18, duration: 0.18, type: "triangle", volume: 0.15 });
        this.playTone({ freq: 1046.5, startOffset: 0.28, duration: 0.3, type: "triangle", volume: 0.16 });
      } else {
        this.playTone({ freq: 311.13, startOffset: 0, duration: 0.18, type: "sawtooth", volume: 0.09 });
        this.playTone({ freq: 233.08, startOffset: 0.16, duration: 0.3, type: "sawtooth", volume: 0.09 });
      }
    }

    // Top 5 Liderlər Cədvəli səsi
    playLeaderboardChime() {
      [440, 554.37, 659.25, 880].forEach((freq, idx) => {
        this.playTone({
          freq,
          startOffset: idx * 0.08,
          duration: 0.2,
          type: "triangle",
          volume: 0.12,
        });
      });
    }

    // Final Podiumu fanfarı
    playPodiumFanfare() {
      const notes = [
        { freq: 523.25, time: 0.0, dur: 0.16, type: "triangle" },
        { freq: 659.25, time: 0.14, dur: 0.16, type: "triangle" },
        { freq: 783.99, time: 0.28, dur: 0.18, type: "triangle" },
        { freq: 1046.5, time: 0.44, dur: 0.38, type: "triangle" },
        { freq: 783.99, time: 0.84, dur: 0.15, type: "triangle" },
        { freq: 1046.5, time: 1.0, dur: 0.75, type: "sawtooth" },
        { freq: 523.25, time: 1.0, dur: 0.75, type: "triangle" },
        { freq: 659.25, time: 1.0, dur: 0.75, type: "triangle" },
      ];
      notes.forEach((n) => {
        this.playTone({
          freq: n.freq,
          startOffset: n.time,
          duration: n.dur,
          type: n.type,
          volume: 0.13,
        });
      });
    }

    // Oyunçu telefonunda doğru/səhv səs effekti
    playPlayerResult(isCorrect) {
      if (isCorrect) {
        this.playTone({ freq: 587.33, startOffset: 0, duration: 0.12, type: "triangle", volume: 0.13 });
        this.playTone({ freq: 880, startOffset: 0.1, duration: 0.24, type: "triangle", volume: 0.15 });
      } else {
        this.playTone({ freq: 277.18, startOffset: 0, duration: 0.16, type: "sawtooth", volume: 0.08 });
        this.playTone({ freq: 207.65, startOffset: 0.14, duration: 0.26, type: "sawtooth", volume: 0.08 });
      }
    }
  }

  window.QuizSound = new QuizSoundEngine();
})();
