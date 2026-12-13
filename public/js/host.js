(() => {
  const lobbyView = document.getElementById("lobbyView");
  const countdownView = document.getElementById("countdownView");
  const questionView = document.getElementById("questionView");
  const leaderboardView = document.getElementById("leaderboardView");
  const finalView = document.getElementById("finalView");

  const pinCodeEl = document.getElementById("pinCode");
  const joinUrlTextEl = document.getElementById("joinUrlText");
  const copyLinkBtn = document.getElementById("copyLinkBtn");
  const qrFrameEl = document.getElementById("qrFrame");
  const playerCountEl = document.getElementById("playerCount");
  const playersGridEl = document.getElementById("playersGrid");
  const emptyLobbyEl = document.getElementById("emptyLobby");
  const startGameBtn = document.getElementById("startGameBtn");
  const connectionDotEl = document.getElementById("connectionDot");
  const connectionTextEl = document.getElementById("connectionText");
  const toastEl = document.getElementById("toast");

  const countdownNumberEl = document.getElementById("countdownNumber");
  const questionProgressPillEl = document.getElementById("questionProgressPill");
  const gamePinPillEl = document.getElementById("gamePinPill");
  const revealStatusPillEl = document.getElementById("revealStatusPill");
  const nextQuestionBtn = document.getElementById("nextQuestionBtn");

  const videoStageEl = document.getElementById("videoStage");
  const videoMountPointEl = document.getElementById("videoMountPoint");
  const videoLoadingOverlayEl = document.getElementById("videoLoadingOverlay");
  const videoErrorOverlayEl = document.getElementById("videoErrorOverlay");
  const videoErrorTitleEl = document.getElementById("videoErrorTitle");
  const videoErrorPathEl = document.getElementById("videoErrorPath");
  const unmuteBtn = document.getElementById("unmuteBtn");
  const videoPlaceholderEl = document.getElementById("videoPlaceholder");
  const placeholderTitleEl = document.getElementById("placeholderTitle");
  const placeholderTimerTextEl = document.getElementById("placeholderTimerText");
  const videoProgressFillEl = document.getElementById("videoProgressFill");

  const barChartPanelEl = document.getElementById("barChartPanel");
  const timerProgressCircle = document.getElementById("timerProgressCircle");
  const timerValueEl = document.getElementById("timerValue");
  const questionTextEl = document.getElementById("questionText");
  const answeredCountEl = document.getElementById("answeredCount");
  const optionsGridEl = document.getElementById("optionsGrid");

  const leaderboardStepPillEl = document.getElementById("leaderboardStepPill");
  const top5ListEl = document.getElementById("top5List");
  const leaderboardNextBtn = document.getElementById("leaderboardNextBtn");

  const confettiCanvas = document.getElementById("confettiCanvas");
  const podiumStageEl = document.getElementById("podiumStage");
  const podiumSummaryStripEl = document.getElementById("podiumSummaryStrip");
  const lobby3dSpacerEl = document.getElementById("lobby3dSpacer");
  const replayMusicBtn = document.getElementById("replayMusicBtn");
  const backToLobbyBtn = document.getElementById("backToLobbyBtn");
  const soundToggleBtn = document.getElementById("soundToggleBtn");
  const reactionLayerEl = document.getElementById("reactionLayer");

  const QuizSound = window.QuizSound;
  const Host3D = window.Host3D;

  const TIMER_RADIUS = 44;
  const TIMER_CIRCUMFERENCE = 2 * Math.PI * TIMER_RADIUS;
  timerProgressCircle.style.strokeDasharray = String(TIMER_CIRCUMFERENCE);
  timerProgressCircle.style.strokeDashoffset = "0";

  let currentPin = "";
  let currentJoinUrl = "";
  let toastTimer = null;
  let placeholderInterval = null;
  let videoStallTimeout = null;
  let activeVideoLoadToken = 0;
  let activeVideoEl = null;
  let prefetchAbortController = null;
  let warmedVideoUrl = "";
  let currentQuestionTotalTime = 15;
  let confettiRaf = null;
  const renderedPlayerIds = new Set();

  const socket = io({
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, 2600);
  }

  function showView(activeView) {
    [lobbyView, countdownView, questionView, leaderboardView, finalView].forEach((view) => {
      view.classList.toggle("hidden", view !== activeView);
    });
    if (activeView !== finalView) {
      stopConfetti();
    }
  }

  function formatPin(pin) {
    if (!pin || pin.length !== 6) return "--- ---";
    return `${pin.slice(0, 3)} ${pin.slice(3)}`;
  }

  function updateSoundButtonUI() {
    if (!soundToggleBtn || !QuizSound) return;
    soundToggleBtn.textContent = QuizSound.muted ? "🔇 Səs Bağlı" : "🔊 Səs Açıq";
    soundToggleBtn.classList.toggle("is-muted", QuizSound.muted);
  }

  function unlockAudioOnFirstGesture() {
    if (!QuizSound) return;
    QuizSound.unlock();
    if (!lobbyView.classList.contains("hidden") && !QuizSound.muted) {
      QuizSound.startBackgroundMusic("lobby");
    }
  }

  document.addEventListener("pointerdown", unlockAudioOnFirstGesture, { once: true });

  function startConfetti() {
    stopConfetti();
    const ctx = confettiCanvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      confettiCanvas.width = window.innerWidth;
      confettiCanvas.height = window.innerHeight;
    };
    resize();

    const colors = ["#e21b3c", "#1368ce", "#ffc800", "#26890c", "#c084fc", "#00d2ff", "#ffffff"];
    const pieces = Array.from({ length: 140 }, () => ({
      x: Math.random() * confettiCanvas.width,
      y: Math.random() * confettiCanvas.height - confettiCanvas.height,
      w: 8 + Math.random() * 8,
      h: 6 + Math.random() * 10,
      vx: (Math.random() - 0.5) * 3.2,
      vy: 2.5 + Math.random() * 4.2,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.16,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    function draw() {
      if (confettiCanvas.width !== window.innerWidth) resize();
      ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);

      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;

        if (p.y > confettiCanvas.height + 20) {
          p.y = -20;
          p.x = Math.random() * confettiCanvas.width;
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }

      confettiRaf = requestAnimationFrame(draw);
    }

    confettiRaf = requestAnimationFrame(draw);
  }

  function stopConfetti() {
    if (confettiRaf) {
      cancelAnimationFrame(confettiRaf);
      confettiRaf = null;
    }
    const ctx = confettiCanvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    }
  }

  async function resolveBaseJoinOrigin() {
    const hostname = window.location.hostname;
    const isLocalHost = hostname === "localhost" || hostname === "127.0.0.1";

    if (!isLocalHost) {
      return window.location.origin;
    }

    try {
      const res = await fetch("/api/server-info");
      if (res.ok) {
        const data = await res.json();
        if (data.lanOrigin && !data.lanOrigin.includes("localhost")) {
          return data.lanOrigin;
        }
      }
    } catch (_) {
      // Fallback
    }
    return window.location.origin;
  }

  async function updateJoinArtifacts(pin) {
    const baseOrigin = await resolveBaseJoinOrigin();
    currentJoinUrl = `${baseOrigin}/?pin=${pin}`;
    joinUrlTextEl.textContent = currentJoinUrl;

    try {
      const qrResponse = await fetch(`/api/qr?url=${encodeURIComponent(currentJoinUrl)}`);
      if (qrResponse.ok) {
        qrFrameEl.innerHTML = await qrResponse.text();
      } else {
        qrFrameEl.textContent = "QR xətası";
      }
    } catch (_) {
      qrFrameEl.textContent = "QR xətası";
    }
  }

  function createPlayerBadge(player) {
    const badge = document.createElement("div");
    badge.className = "player-badge compact";
    badge.dataset.playerId = player.id;
    badge.style.backgroundColor = player.color;

    const iconSpan = document.createElement("span");
    iconSpan.className = "player-badge-icon";
    iconSpan.textContent = player.icon || "⚡";

    const nameSpan = document.createElement("span");
    nameSpan.className = "player-badge-name";
    nameSpan.textContent = player.name;

    const kickBtn = document.createElement("button");
    kickBtn.className = "player-kick-btn";
    kickBtn.type = "button";
    kickBtn.title = `${player.name} oyunçusunu çıxar`;
    kickBtn.setAttribute("aria-label", `${player.name} oyunçusunu çıxar`);
    kickBtn.textContent = "×";
    kickBtn.addEventListener("click", () => {
      socket.emit("host:kick-player", { playerId: player.id });
    });

    badge.append(iconSpan, nameSpan, kickBtn);
    return badge;
  }

  function renderPlayers(players) {
    const incomingIds = new Set(players.map((p) => p.id));

    for (const existingId of Array.from(renderedPlayerIds)) {
      if (!incomingIds.has(existingId)) {
        const el = playersGridEl.querySelector(`[data-player-id="${CSS.escape(existingId)}"]`);
        if (el) el.remove();
        renderedPlayerIds.delete(existingId);
      }
    }

    for (const player of players) {
      if (!renderedPlayerIds.has(player.id)) {
        playersGridEl.appendChild(createPlayerBadge(player));
        renderedPlayerIds.add(player.id);
      }
    }

    const total = players.length;
    playerCountEl.textContent = String(total);
    startGameBtn.disabled = total === 0;

    if (total === 0) {
      emptyLobbyEl.classList.remove("hidden");
      playersGridEl.classList.add("hidden");
      if (lobby3dSpacerEl) lobby3dSpacerEl.classList.add("hidden");
    } else {
      emptyLobbyEl.classList.add("hidden");
      playersGridEl.classList.remove("hidden");
      if (lobby3dSpacerEl) lobby3dSpacerEl.classList.remove("hidden");
    }

    Host3D?.setLobbyPlayers(players);
  }

  function setVideoLoading(isLoading) {
    if (!videoLoadingOverlayEl) return;
    videoLoadingOverlayEl.classList.toggle("hidden", !isLoading);
  }

  function showVideoError(videoUrl, reasonText) {
    setVideoLoading(false);
    unmuteBtn.classList.add("hidden");
    if (videoErrorOverlayEl) {
      videoErrorOverlayEl.classList.remove("hidden");
    }
    if (videoErrorTitleEl) {
      videoErrorTitleEl.textContent = reasonText || "Video yüklənə bilmədi";
    }
    if (videoErrorPathEl) {
      videoErrorPathEl.textContent = `Tapılmayan / açılmayan yol: ${videoUrl}`;
    }
  }

  function hideVideoError() {
    if (videoErrorOverlayEl) {
      videoErrorOverlayEl.classList.add("hidden");
    }
  }

  function releaseVideoMemory(videoEl) {
    if (!videoEl) return;
    videoEl.onloadedmetadata = null;
    videoEl.onloadeddata = null;
    videoEl.oncanplay = null;
    videoEl.onplaying = null;
    videoEl.onwaiting = null;
    videoEl.ontimeupdate = null;
    videoEl.onended = null;
    videoEl.onerror = null;

    try {
      videoEl.pause();
    } catch (_) {}

    videoEl.preload = "none";
    videoEl.removeAttribute("src");
    while (videoEl.firstChild) {
      videoEl.removeChild(videoEl.firstChild);
    }
    try {
      videoEl.load();
    } catch (_) {}
  }

  function cancelWarmVideoCache() {
    if (prefetchAbortController) {
      try {
        prefetchAbortController.abort();
      } catch (_) {}
      prefetchAbortController = null;
    }
  }

  // DOM-a ikinci <video> əlavə etmədən yalnız növbəti sualın videosunu brauzer keşində hazırla
  function warmVideoCache(nextUrl) {
    if (typeof nextUrl !== "string" || !nextUrl.trim()) return;
    const cleanUrl = nextUrl.trim();
    if (warmedVideoUrl === cleanUrl) return;

    cancelWarmVideoCache();
    warmedVideoUrl = cleanUrl;
    prefetchAbortController = typeof AbortController !== "undefined" ? new AbortController() : null;

    fetch(cleanUrl, {
      signal: prefetchAbortController ? prefetchAbortController.signal : undefined,
      cache: "force-cache",
    })
      .then((res) => {
        if (res.ok && res.body) {
          return res.arrayBuffer();
        }
        return null;
      })
      .catch(() => {});
  }

  function cleanupActiveVideo() {
    activeVideoLoadToken += 1;
    clearTimeout(videoStallTimeout);
    videoStallTimeout = null;
    setVideoLoading(false);
    hideVideoError();
    if (activeVideoEl) {
      releaseVideoMemory(activeVideoEl);
      activeVideoEl.remove();
      activeVideoEl = null;
    }
    if (videoMountPointEl) {
      videoMountPointEl.innerHTML = "";
    }
    unmuteBtn.classList.add("hidden");
  }

  function stopMediaPlayback() {
    clearInterval(placeholderInterval);
    placeholderInterval = null;
    cancelWarmVideoCache();
    warmedVideoUrl = "";
    cleanupActiveVideo();
    videoPlaceholderEl.classList.add("hidden");
    videoProgressFillEl.style.width = "0%";
  }

  function startPlaceholderAnimation(fileName, durationSec = 10) {
    clearInterval(placeholderInterval);
    cleanupActiveVideo();
    videoPlaceholderEl.classList.remove("hidden");

    placeholderTitleEl.textContent = `🎬 Video Placeholder (${fileName})`;
    const totalMs = durationSec * 1000;
    const startedAt = Date.now();

    placeholderTimerTextEl.textContent = `${durationSec} saniyəlik video animasiyası • ${durationSec}s qaldı`;
    videoProgressFillEl.style.width = "0%";

    placeholderInterval = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(100, (elapsed / totalMs) * 100);
      const remaining = Math.max(0, Math.ceil((totalMs - elapsed) / 1000));

      videoProgressFillEl.style.width = `${pct}%`;
      if (remaining > 0) {
        placeholderTimerTextEl.textContent = `${durationSec} saniyəlik video animasiyası • ${remaining}s qaldı`;
      } else {
        placeholderTimerTextEl.textContent = `Video Placeholder (${fileName}) tamamlandı ✓`;
        clearInterval(placeholderInterval);
        placeholderInterval = null;
      }
    }, 150);
  }

  function startRealVideo(videoUrl, questionIndex, durationSec = 10, nextVideoUrl = null) {
    clearInterval(placeholderInterval);
    placeholderInterval = null;

    // Köhnə <video> elementini yaddaşdan və DOM-dan tam sil, hər sual üçün yenisini yarat (remount)
    cleanupActiveVideo();
    const loadToken = ++activeVideoLoadToken;
    let retriedOnce = false;
    let playTriggered = false;
    let warmedNext = false;

    videoPlaceholderEl.classList.add("hidden");
    unmuteBtn.classList.add("hidden");
    videoProgressFillEl.style.width = "0%";
    setVideoLoading(true);

    const videoEl = document.createElement("video");
    videoEl.className = "video-player";
    videoEl.dataset.questionKey = String(questionIndex);
    videoEl.playsInline = true;
    videoEl.setAttribute("playsinline", "");
    videoEl.setAttribute("webkit-playsinline", "");
    videoEl.preload = "auto";
    videoEl.muted = Boolean(QuizSound?.muted);

    activeVideoEl = videoEl;
    if (videoMountPointEl) {
      videoMountPointEl.appendChild(videoEl);
    }

    const attemptPlay = () => {
      if (loadToken !== activeVideoLoadToken || activeVideoEl !== videoEl) return;
      const playPromise = videoEl.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch((err) => {
          if (loadToken !== activeVideoLoadToken || activeVideoEl !== videoEl) return;
          if (err && err.name === "AbortError") return;
          // Brauzer səsli autoplay-a icazə vermədikdə səssiz başlat və "Səsi aç" düyməsini göstər
          videoEl.muted = true;
          if (!QuizSound?.muted) {
            unmuteBtn.classList.remove("hidden");
          }
          const mutedPlay = videoEl.play();
          if (mutedPlay && typeof mutedPlay.catch === "function") {
            mutedPlay.catch((err2) => {
              if (loadToken !== activeVideoLoadToken || activeVideoEl !== videoEl) return;
              if (err2 && err2.name === "AbortError") return;
              showVideoError(videoUrl, "Brauzer videonu oynada bilmədi");
            });
          }
        });
      }
    };

    // Video tam hazır olanda (onCanPlay) avtomatik başlat
    videoEl.oncanplay = () => {
      if (loadToken !== activeVideoLoadToken || activeVideoEl !== videoEl) return;
      clearTimeout(videoStallTimeout);
      setVideoLoading(false);
      if (!playTriggered) {
        playTriggered = true;
        attemptPlay();
      }
    };

    videoEl.onplaying = () => {
      if (loadToken !== activeVideoLoadToken || activeVideoEl !== videoEl) return;
      clearTimeout(videoStallTimeout);
      setVideoLoading(false);
      hideVideoError();
      if (!warmedNext && nextVideoUrl) {
        warmedNext = true;
        warmVideoCache(nextVideoUrl);
      }
    };

    videoEl.onwaiting = () => {
      if (loadToken !== activeVideoLoadToken || activeVideoEl !== videoEl) return;
      setVideoLoading(true);
    };

    videoEl.onended = () => {
      if (loadToken !== activeVideoLoadToken || activeVideoEl !== videoEl) return;
      setVideoLoading(false);
      videoProgressFillEl.style.width = "100%";
    };

    videoEl.ontimeupdate = () => {
      if (loadToken !== activeVideoLoadToken || activeVideoEl !== videoEl) return;
      const targetDuration =
        Number.isFinite(videoEl.duration) && videoEl.duration > 0
          ? videoEl.duration
          : durationSec;
      const pct = Math.min(100, (videoEl.currentTime / targetDuration) * 100);
      videoProgressFillEl.style.width = `${pct}%`;
    };

    videoEl.onerror = () => {
      if (loadToken !== activeVideoLoadToken || activeVideoEl !== videoEl) return;
      if (!videoEl.getAttribute("src")) return;

      if (!retriedOnce) {
        retriedOnce = true;
        playTriggered = false;
        const sep = videoUrl.includes("?") ? "&" : "?";
        videoEl.src = `${videoUrl}${sep}retry=${Date.now()}`;
        videoEl.load();
        return;
      }
      showVideoError(videoUrl, "Video faylı tapılmadı və ya yüklənə bilmədi");
    };

    videoStallTimeout = setTimeout(() => {
      if (loadToken !== activeVideoLoadToken || activeVideoEl !== videoEl) return;
      // Yalnız heç bir məlumat gəlməyibsə (readyState === 0) və ya mənbə yoxdursa xəta göstər
      if (videoEl.readyState === 0 || videoEl.networkState === 3) {
        showVideoError(videoUrl, "Video yüklənməsi vaxt aşımına düşdü");
      }
    }, 14000);

    videoEl.src = videoUrl;
    videoEl.load();
  }

  function updateTimerDisplay(remaining, total) {
    const safeRemaining = Math.max(0, remaining);
    const ratio = total > 0 ? safeRemaining / total : 0;
    const offset = TIMER_CIRCUMFERENCE * (1 - ratio);

    timerValueEl.textContent = String(safeRemaining);
    timerProgressCircle.style.strokeDashoffset = String(offset);

    timerProgressCircle.classList.remove("warning", "danger");
    if (safeRemaining <= 3) {
      timerProgressCircle.classList.add("danger");
    } else if (safeRemaining <= 6) {
      timerProgressCircle.classList.add("warning");
    }
  }

  function renderBarChart(distribution, correctIndex) {
    const maxCount = Math.max(1, ...distribution);
    for (let idx = 0; idx < 4; idx += 1) {
      const count = distribution[idx] ?? 0;
      const pct = count === 0 ? 8 : Math.max(14, Math.round((count / maxCount) * 100));
      const col = barChartPanelEl.querySelector(`[data-bar="${idx}"]`);
      const valEl = document.getElementById(`barValue${idx}`);
      const fillEl = document.getElementById(`barFill${idx}`);

      if (valEl) {
        valEl.textContent = idx === correctIndex ? `✓ ${count}` : String(count);
      }
      if (fillEl) {
        fillEl.style.height = "8%";
        requestAnimationFrame(() => {
          fillEl.style.height = `${pct}%`;
        });
      }
      if (col) {
        col.classList.toggle("correct-winner", idx === correctIndex);
        col.classList.toggle("dimmed", idx !== correctIndex);
      }
    }
  }

  function buildPodiumSlot(player, place, blockClass, medal, label) {
    const slot = document.createElement("div");
    slot.className = `podium-slot place-${place}`;

    if (place === 1) {
      const crown = document.createElement("div");
      crown.className = "podium-crown";
      crown.textContent = "👑";
      slot.appendChild(crown);
    }

    const card = document.createElement("div");
    card.className = "podium-player-card";

    const nameEl = document.createElement("div");
    nameEl.className = "podium-player-name";
    nameEl.textContent = player ? `${player.icon || ""} ${player.name}` : "—";

    const scoreEl = document.createElement("div");
    scoreEl.className = "podium-player-score";
    scoreEl.textContent = player ? `${player.score} xal` : "0 xal";

    card.append(nameEl, scoreEl);

    const block = document.createElement("div");
    block.className = `podium-block ${blockClass}`;

    const medalEl = document.createElement("div");
    medalEl.className = "podium-medal";
    medalEl.textContent = medal;

    const rankText = document.createElement("div");
    rankText.className = "podium-rank-text";
    rankText.textContent = label;

    block.append(medalEl, rankText);
    slot.append(card, block);
    return slot;
  }

  function createRoom() {
    socket.emit("host:create-room", (response) => {
      if (!response || !response.ok) {
        showToast(response?.error || "Otaq yaradıla bilmədi.");
        return;
      }

      stopMediaPlayback();
      showView(lobbyView);
      Host3D?.setMode("lobby");
      currentPin = response.pin;
      pinCodeEl.textContent = formatPin(currentPin);
      gamePinPillEl.textContent = `PIN: ${currentPin}`;
      renderedPlayerIds.clear();
      playersGridEl.innerHTML = "";
      renderPlayers(response.players || []);
      updateJoinArtifacts(currentPin);
    });
  }

  socket.on("connect", () => {
    connectionDotEl.classList.remove("offline");
    connectionTextEl.textContent = "Canlı bağlantı aktivdir";
    createRoom();
  });

  socket.on("disconnect", () => {
    connectionDotEl.classList.add("offline");
    connectionTextEl.textContent = "Bağlantı kəsildi, yenidən qoşulur...";
  });

  socket.on("host:lobby-update", (data) => {
    if (!data || data.pin !== currentPin) return;
    if (data.status === "lobby") {
      stopMediaPlayback();
      showView(lobbyView);
      Host3D?.setMode("lobby");
      QuizSound?.startBackgroundMusic("lobby");
    }
    renderPlayers(data.players || []);
  });

  socket.on("game:countdown", (data) => {
    QuizSound?.stopBackgroundMusic();
    QuizSound?.playCountdownTick(data.count);
    showView(countdownView);
    Host3D?.setMode("countdown");
    countdownNumberEl.textContent = String(data.count);
    countdownNumberEl.style.animation = "none";
    void countdownNumberEl.offsetWidth;
    countdownNumberEl.style.animation = "";
  });

  socket.on("host:question-start", (data) => {
    showView(questionView);
    Host3D?.setMode("question");
    currentQuestionTotalTime = data.timeLimit || 15;
    QuizSound?.playQuestionStart();

    videoStageEl.classList.remove("hidden");
    barChartPanelEl.classList.add("hidden");

    questionProgressPillEl.textContent = `Sual ${data.questionIndex + 1} / ${data.totalQuestions}`;
    gamePinPillEl.textContent = `PIN: ${currentPin}`;
    questionTextEl.textContent = data.question;
    answeredCountEl.textContent = `${data.answeredCount} / ${data.totalPlayers}`;

    revealStatusPillEl.classList.add("hidden");
    nextQuestionBtn.classList.add("hidden");

    updateTimerDisplay(currentQuestionTotalTime, currentQuestionTotalTime);

    const cards = optionsGridEl.querySelectorAll(".option-card");
    cards.forEach((card, idx) => {
      card.classList.remove("dimmed", "correct-winner");
      const textEl = document.getElementById(`optionText${idx}`);
      const countEl = document.getElementById(`optionCount${idx}`);
      if (textEl) textEl.textContent = data.options[idx] ?? "";
      if (countEl) {
        countEl.textContent = "0";
        countEl.classList.add("hidden");
      }
    });

    if (data.hasVideo) {
      QuizSound?.stopBackgroundMusic();
      startRealVideo(
        data.videoUrl,
        data.questionIndex,
        data.videoDuration || 10,
        data.nextVideoUrl || null
      );
    } else {
      QuizSound?.startBackgroundMusic("question");
      startPlaceholderAnimation(data.videoFileName, data.videoDuration || 10);
      if (data.nextVideoUrl) {
        warmVideoCache(data.nextVideoUrl);
      }
    }
  });

  socket.on("question:tick", (data) => {
    updateTimerDisplay(data.remainingSeconds, data.timeLimit || currentQuestionTotalTime);
    QuizSound?.playTimerTick(data.remainingSeconds);
  });

  socket.on("host:answer-progress", (data) => {
    answeredCountEl.textContent = `${data.answeredCount} / ${data.totalPlayers}`;
    QuizSound?.playAnswerPop();
  });

  socket.on("host:question-end", (data) => {
    QuizSound?.stopBackgroundMusic();
    Host3D?.setMode("reveal");
    clearInterval(placeholderInterval);
    placeholderInterval = null;

    // Bitmiş sualın <video> elementini yaddaşdan və DOM-dan dərhal təmizlə, növbətini arxa planda hazırla
    cleanupActiveVideo();
    if (data.nextVideoUrl) {
      warmVideoCache(data.nextVideoUrl);
    }

    const correctVotes = (data.distribution && data.distribution[data.correctIndex]) || 0;
    QuizSound?.playRevealSound(correctVotes > 0);

    videoStageEl.classList.add("hidden");
    barChartPanelEl.classList.remove("hidden");
    renderBarChart(data.distribution || [0, 0, 0, 0], data.correctIndex);

    revealStatusPillEl.textContent =
      data.reason === "all_answered" ? "✓ Hamı cavab verdi!" : "⏰ Vaxt bitdi!";
    revealStatusPillEl.classList.remove("hidden");

    nextQuestionBtn.textContent = data.isLastQuestion
      ? "🏆 Final Podiumu ➔"
      : "Növbəti ➔";
    nextQuestionBtn.classList.remove("hidden");

    const cards = optionsGridEl.querySelectorAll(".option-card");
    cards.forEach((card, idx) => {
      const countEl = document.getElementById(`optionCount${idx}`);
      if (countEl) {
        countEl.textContent = `${data.distribution[idx] ?? 0} nəfər`;
        countEl.classList.remove("hidden");
      }
      if (idx === data.correctIndex) {
        card.classList.add("correct-winner");
      } else {
        card.classList.add("dimmed");
      }
    });
  });

  socket.on("host:leaderboard", (data) => {
    showView(leaderboardView);
    Host3D?.setMode("leaderboard");
    QuizSound?.playLeaderboardChime();
    leaderboardStepPillEl.textContent = `Sual ${data.questionIndex + 1} / ${data.totalQuestions} sonrası`;
    top5ListEl.innerHTML = "";

    const top5 = data.top5 || [];
    top5.forEach((player, idx) => {
      const row = document.createElement("div");
      row.className = `top5-row${idx === 0 ? " rank-1" : ""}`;
      row.style.animationDelay = `${idx * 0.09}s`;

      const rankEl = document.createElement("div");
      rankEl.className = "top5-rank";
      rankEl.textContent = String(player.rank || idx + 1);

      const playerEl = document.createElement("div");
      playerEl.className = "top5-player";

      const iconEl = document.createElement("span");
      iconEl.textContent = player.icon || "⚡";

      const nameEl = document.createElement("span");
      nameEl.className = "top5-player-name";
      nameEl.textContent = player.name;

      playerEl.append(iconEl, nameEl);

      if (player.streak >= 2) {
        const streakEl = document.createElement("span");
        streakEl.className = "top5-streak-pill";
        streakEl.textContent = `🔥 ${player.streak}x Streak`;
        playerEl.appendChild(streakEl);
      }

      const scoreWrap = document.createElement("div");
      scoreWrap.className = "top5-score-wrap";

      if (player.lastPoints > 0) {
        const deltaEl = document.createElement("span");
        deltaEl.className = "top5-delta";
        deltaEl.textContent = `+${player.lastPoints}`;
        scoreWrap.appendChild(deltaEl);
      }

      const scoreEl = document.createElement("span");
      scoreEl.className = "top5-score";
      scoreEl.textContent = `${player.score} xal`;

      scoreWrap.appendChild(scoreEl);
      row.append(rankEl, playerEl, scoreWrap);
      top5ListEl.appendChild(row);
    });
  });

  socket.on("game:finished", (data) => {
    stopMediaPlayback();
    showView(finalView);
    podiumStageEl.innerHTML = "";
    if (podiumSummaryStripEl) podiumSummaryStripEl.innerHTML = "";

    const podium = data.podium || data.leaderboard || [];
    const first = podium[0] || null;
    const second = podium[1] || null;
    const third = podium[2] || null;

    if (Host3D?.supported) {
      confettiCanvas.classList.add("hidden");
      podiumStageEl.classList.add("hidden");
      Host3D.setPodium(podium);

      const summaryItems = [
        { medal: "🥇", player: first },
        { medal: "🥈", player: second },
        { medal: "🥉", player: third },
      ];
      if (podiumSummaryStripEl) {
        summaryItems.forEach(({ medal, player }) => {
          if (!player) return;
          const pill = document.createElement("div");
          pill.className = "podium-mini-pill";
          pill.textContent = `${medal} ${player.icon || ""} ${player.name} — ${player.score} xal`;
          podiumSummaryStripEl.appendChild(pill);
        });
      }
    } else {
      confettiCanvas.classList.remove("hidden");
      podiumStageEl.classList.remove("hidden");
      // 2D fallback: Sol 2-ci, Orta 1-ci, Sağ 3-cü
      podiumStageEl.append(
        buildPodiumSlot(second, 2, "silver", "🥈", "2-ci yer"),
        buildPodiumSlot(first, 1, "gold", "🥇", "1-ci yer"),
        buildPodiumSlot(third, 3, "bronze", "🥉", "3-cü yer")
      );
      startConfetti();
    }

    QuizSound?.playPodiumFanfare();
  });

  socket.on("game:back-to-lobby", () => {
    stopMediaPlayback();
    showView(lobbyView);
    Host3D?.setMode("lobby");
    QuizSound?.startBackgroundMusic("lobby");
  });

  // Oyunçulardan gələn canlı emojilər ekranın kənarından yuxarı uçur
  socket.on("host:reaction", (data) => {
    if (!reactionLayerEl || !data?.emoji) return;
    if (reactionLayerEl.childElementCount >= 45) {
      reactionLayerEl.firstElementChild?.remove();
    }

    const el = document.createElement("div");
    el.className = "floating-reaction";
    el.textContent = data.emoji;

    const fromRightSide = Math.random() > 0.3;
    const offsetPct = fromRightSide ? 82 + Math.random() * 14 : 3 + Math.random() * 12;
    el.style.left = `${offsetPct}%`;
    el.style.setProperty("--dur", `${(2.3 + Math.random() * 1.1).toFixed(2)}s`);
    el.style.setProperty("--sway1", `${Math.round((Math.random() - 0.5) * 44)}px`);
    el.style.setProperty("--sway2", `${Math.round((Math.random() - 0.5) * 60)}px`);
    el.style.setProperty("--sway3", `${Math.round((Math.random() - 0.5) * 48)}px`);

    el.addEventListener("animationend", () => el.remove(), { once: true });
    reactionLayerEl.appendChild(el);
  });

  if (soundToggleBtn) {
    soundToggleBtn.addEventListener("click", () => {
      QuizSound?.unlock();
      const muted = QuizSound?.toggleMute();
      if (activeVideoEl) {
        activeVideoEl.muted = Boolean(muted);
      }
      updateSoundButtonUI();
      if (!muted && !lobbyView.classList.contains("hidden")) {
        QuizSound?.startBackgroundMusic("lobby");
      }
    });
  }

  unmuteBtn.addEventListener("click", () => {
    if (activeVideoEl) {
      activeVideoEl.muted = false;
    }
    unmuteBtn.classList.add("hidden");
  });

  pinCodeEl.addEventListener("click", async () => {
    if (!currentPin) return;
    try {
      await navigator.clipboard.writeText(currentPin);
      showToast(`PIN kopyalandı: ${currentPin}`);
    } catch (_) {
      showToast(`Otaq PIN kodu: ${currentPin}`);
    }
  });

  copyLinkBtn.addEventListener("click", async () => {
    if (!currentJoinUrl) return;
    try {
      await navigator.clipboard.writeText(currentJoinUrl);
      showToast("Qoşulma linki kopyalandı!");
    } catch (_) {
      showToast(currentJoinUrl);
    }
  });

  startGameBtn.addEventListener("click", () => {
    QuizSound?.unlock();
    startGameBtn.disabled = true;
    socket.emit("host:start-game", (response) => {
      if (!response || !response.ok) {
        startGameBtn.disabled = false;
        showToast(response?.error || "Oyunu başlatmaq mümkün olmadı.");
      }
    });
  });

  nextQuestionBtn.addEventListener("click", () => {
    QuizSound?.unlock();
    nextQuestionBtn.disabled = true;
    socket.emit("host:next-question", (response) => {
      nextQuestionBtn.disabled = false;
      if (!response || !response.ok) {
        showToast(response?.error || "Növbəti mərhələyə keçmək mümkün olmadı.");
      }
    });
  });

  leaderboardNextBtn.addEventListener("click", () => {
    QuizSound?.unlock();
    leaderboardNextBtn.disabled = true;
    socket.emit("host:next-question", (response) => {
      leaderboardNextBtn.disabled = false;
      if (!response || !response.ok) {
        showToast(response?.error || "Növbəti suala keçmək mümkün olmadı.");
      }
    });
  });

  replayMusicBtn.addEventListener("click", () => {
    QuizSound?.unlock();
    QuizSound?.setMuted(false);
    updateSoundButtonUI();
    QuizSound?.playPodiumFanfare();
  });

  backToLobbyBtn.addEventListener("click", () => {
    stopConfetti();
    QuizSound?.stopBackgroundMusic();
    socket.emit("host:reset-lobby");
  });

  updateSoundButtonUI();
})();
