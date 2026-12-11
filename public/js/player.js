(() => {
  const STORAGE_KEY = "kahoot_video_player_session";

  const reconnectBannerEl = document.getElementById("reconnectBanner");
  const lobbyShell = document.getElementById("lobbyShell");
  const playerCountdownView = document.getElementById("playerCountdownView");
  const playerAnswerView = document.getElementById("playerAnswerView");
  const playerLockedView = document.getElementById("playerLockedView");
  const playerResultView = document.getElementById("playerResultView");
  const playerLeaderboardView = document.getElementById("playerLeaderboardView");
  const playerFinalView = document.getElementById("playerFinalView");

  const joinCardEl = document.getElementById("joinCard");
  const waitingCardEl = document.getElementById("waitingCard");
  const joinForm = document.getElementById("joinForm");
  const pinInput = document.getElementById("pinInput");
  const pinAutofillTag = document.getElementById("pinAutofillTag");
  const nameInput = document.getElementById("nameInput");
  const avatarGridEl = document.getElementById("avatarGrid");
  const joinBtn = document.getElementById("joinBtn");
  const formErrorEl = document.getElementById("formError");

  const waitingPlayerPill = document.getElementById("waitingPlayerPill");
  const waitingPlayerIcon = document.getElementById("waitingPlayerIcon");
  const waitingPlayerName = document.getElementById("waitingPlayerName");
  const waitingTitle = document.getElementById("waitingTitle");
  const waitingSubtitle = document.getElementById("waitingSubtitle");
  const roomMetaChip = document.getElementById("roomMetaChip");

  const playerCountdownNumberEl = document.getElementById("playerCountdownNumber");
  const padButtons = playerAnswerView.querySelectorAll(".pad-btn");

  const resultEmojiEl = document.getElementById("resultEmoji");
  const resultTitleEl = document.getElementById("resultTitle");
  const streakBadgeEl = document.getElementById("streakBadge");
  const resultSubtitleEl = document.getElementById("resultSubtitle");
  const resultRankPillEl = document.getElementById("resultRankPill");
  const resultScoreChipEl = document.getElementById("resultScoreChip");
  const leaderboardRankPillEl = document.getElementById("leaderboardRankPill");
  const finalMedalEmojiEl = document.getElementById("finalMedalEmoji");
  const finalRankTitleEl = document.getElementById("finalRankTitle");
  const finalScoreChipEl = document.getElementById("finalScoreChip");
  const reactionBarEl = document.getElementById("reactionBar");

  const QuizSound = window.QuizSound;

  let joinedSession = null;
  let hasAnsweredCurrent = false;
  let selectedAvatarId = "robot";
  let totalScore = 0;
  let lastReactionSentAt = 0;

  if (avatarGridEl) {
    avatarGridEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".avatar-option");
      if (!btn) return;
      selectedAvatarId = btn.dataset.avatar || "robot";
      avatarGridEl.querySelectorAll(".avatar-option").forEach((el) => {
        const active = el === btn;
        el.classList.toggle("selected", active);
        el.setAttribute("aria-checked", String(active));
      });
    });
  }
  let currentRank = 1;
  let currentTotalPlayers = 1;

  const socket = io({
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800,
    reconnectionDelayMax: 4000,
  });

  function saveSession(pin, player, playerToken) {
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ pin, name: player.name, playerToken })
      );
    } catch (_) {}
  }

  function loadStoredSession() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function clearStoredSession() {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
  }

  function vibratePhone(pattern) {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(pattern);
      } catch (_) {}
    }
  }

  function updateReactionBarVisibility(activeScreen) {
    if (!reactionBarEl) return;
    const canReact =
      Boolean(joinedSession) &&
      activeScreen !== playerCountdownView &&
      activeScreen !== playerAnswerView &&
      !(activeScreen === lobbyShell && waitingCardEl.classList.contains("hidden"));
    reactionBarEl.classList.toggle("hidden", !canReact);
  }

  function showScreen(activeScreen) {
    [
      lobbyShell,
      playerCountdownView,
      playerAnswerView,
      playerLockedView,
      playerResultView,
      playerLeaderboardView,
      playerFinalView,
    ].forEach((screen) => {
      screen.classList.toggle("hidden", screen !== activeScreen);
    });
    updateReactionBarVisibility(activeScreen);
  }

  function showError(message) {
    formErrorEl.textContent = message;
    formErrorEl.classList.remove("hidden");
  }

  function clearError() {
    formErrorEl.textContent = "";
    formErrorEl.classList.add("hidden");
  }

  function readPinFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const urlPin = (params.get("pin") || "").replace(/\D/g, "").slice(0, 6);
    if (urlPin.length === 6) {
      pinInput.value = urlPin;
      pinAutofillTag.classList.remove("hidden");
      nameInput.focus();
      return urlPin;
    }
    pinInput.focus();
    return "";
  }

  pinInput.addEventListener("input", () => {
    pinInput.value = pinInput.value.replace(/\D/g, "").slice(0, 6);
    pinAutofillTag.classList.add("hidden");
    clearError();
  });

  nameInput.addEventListener("input", () => {
    clearError();
  });

  function showWaitingScreen(pin, player, playerToken) {
    joinedSession = { pin, player, playerToken: playerToken || player.token };
    totalScore = player.score || 0;
    currentRank = 1;
    saveSession(pin, player, joinedSession.playerToken);

    showScreen(lobbyShell);
    joinCardEl.classList.add("hidden");
    waitingCardEl.classList.remove("hidden");
    updateReactionBarVisibility(lobbyShell);

    waitingPlayerPill.style.backgroundColor = player.color || "#26890c";
    waitingPlayerIcon.textContent = player.icon || "⚡";
    waitingPlayerName.textContent = player.name;
    waitingTitle.textContent = "Ekrana bax, oyun başlayır!";
    waitingSubtitle.textContent =
      "Lobiyə uğurla qoşuldun. Böyük ekranda öz adını görə bilərsən.";
    roomMetaChip.textContent = `Otaq PIN: ${pin}`;
  }

  function backToJoinForm(message) {
    joinedSession = null;
    hasAnsweredCurrent = false;
    clearStoredSession();
    showScreen(lobbyShell);
    waitingCardEl.classList.add("hidden");
    joinCardEl.classList.remove("hidden");
    joinBtn.disabled = false;
    joinBtn.textContent = "Qoşul";
    if (message) {
      showError(message);
    }
  }

  joinForm.addEventListener("submit", (event) => {
    event.preventDefault();
    clearError();
    QuizSound?.unlock();

    const pin = pinInput.value.replace(/\D/g, "").slice(0, 6);
    const name = nameInput.value.trim();

    if (pin.length !== 6) {
      showError("Zəhmət olmasa 6 rəqəmli otaq PIN kodunu daxil edin.");
      pinInput.focus();
      return;
    }

    if (name.length < 2) {
      showError("Adınız ən azı 2 simvoldan ibarət olmalıdır.");
      nameInput.focus();
      return;
    }

    if (!socket.connected) {
      showError("Serverlə bağlantı qurulur, bir neçə saniyə sonra yenidən cəhd edin.");
      return;
    }

    joinBtn.disabled = true;
    joinBtn.textContent = "Qoşulur...";

    const stored = loadStoredSession();
    const matchingToken =
      stored && stored.pin === pin && stored.name.toLowerCase() === name.toLowerCase()
        ? stored.playerToken
        : undefined;

    socket.emit(
      "player:join",
      { pin, name, avatarId: selectedAvatarId, playerToken: matchingToken },
      (response) => {
      joinBtn.disabled = false;
      joinBtn.textContent = "Qoşul";

      if (!response || !response.ok) {
        showError(response?.error || "Otağa qoşulmaq mümkün olmadı.");
        return;
      }

      showWaitingScreen(response.pin, response.player, response.playerToken);
    });
  });

  padButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!joinedSession || hasAnsweredCurrent) return;
      QuizSound?.unlock();
      vibratePhone(45);
      const choiceIndex = Number(btn.dataset.choice);
      hasAnsweredCurrent = true;
      padButtons.forEach((b) => {
        b.disabled = true;
      });
      btn.classList.add("is-pressed");

      socket.emit("player:answer", { choiceIndex }, () => {});

      setTimeout(() => {
        btn.classList.remove("is-pressed");
        if (hasAnsweredCurrent && !playerAnswerView.classList.contains("hidden")) {
          showScreen(playerLockedView);
        }
      }, 150);
    });
  });

  if (reactionBarEl) {
    reactionBarEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".reaction-btn");
      if (!btn || !joinedSession) return;
      const now = Date.now();
      if (now - lastReactionSentAt < 200) return;
      lastReactionSentAt = now;

      vibratePhone(18);
      btn.classList.remove("pop");
      void btn.offsetWidth;
      btn.classList.add("pop");

      const emoji = btn.dataset.emoji;
      socket.emit("player:reaction", { emoji });
    });
  }

  socket.on("game:countdown", (data) => {
    if (!joinedSession) return;
    showScreen(playerCountdownView);
    playerCountdownNumberEl.textContent = String(data.count);
    playerCountdownNumberEl.style.animation = "none";
    void playerCountdownNumberEl.offsetWidth;
    playerCountdownNumberEl.style.animation = "";
  });

  socket.on("player:question-start", () => {
    if (!joinedSession) return;
    hasAnsweredCurrent = false;
    padButtons.forEach((b) => {
      b.disabled = false;
      b.classList.remove("is-pressed");
    });
    showScreen(playerAnswerView);
  });

  socket.on("player:resume-locked", () => {
    if (!joinedSession) return;
    hasAnsweredCurrent = true;
    showScreen(playerLockedView);
  });

  socket.on("player:question-result", (data) => {
    if (!joinedSession) return;
    totalScore = data.totalScore ?? totalScore;
    currentRank = data.rank ?? currentRank;
    currentTotalPlayers = data.totalPlayers ?? currentTotalPlayers;

    showScreen(playerResultView);
    playerResultView.classList.remove("is-correct", "is-wrong");

    if (data.isCorrect) {
      playerResultView.classList.add("is-correct");
      resultEmojiEl.textContent = data.streak >= 2 ? "🔥" : "✅";
      resultTitleEl.textContent = `Doğru! +${data.points} xal`;
      resultSubtitleEl.textContent = data.isLastQuestion
        ? "Final podiumu hazırlanır..."
        : "Əla nəticə! Ekranda statistikaya bax.";

      if (streakBadgeEl) {
        if (data.streak >= 2) {
          streakBadgeEl.textContent =
            data.streakBonus > 0
              ? `🔥 ${data.streak}x Streak! (+${data.streakBonus} bonus xal)`
              : `🔥 ${data.streak}x Streak!`;
          streakBadgeEl.classList.remove("hidden");
          vibratePhone([40, 40, 80]);
        } else {
          streakBadgeEl.classList.add("hidden");
        }
      }
    } else {
      playerResultView.classList.add("is-wrong");
      resultEmojiEl.textContent = data.didAnswer ? "❌" : "⏰";
      resultTitleEl.textContent = data.didAnswer ? "Səhv cavab!" : "Səhv cavab! (Vaxt bitdi)";
      resultSubtitleEl.textContent = data.isLastQuestion
        ? "Final podiumu hazırlanır..."
        : "Növbəti sualda daha sürətli ol!";
      if (streakBadgeEl) streakBadgeEl.classList.add("hidden");
    }

    QuizSound?.playPlayerResult(Boolean(data.isCorrect));

    resultRankPillEl.textContent = `🏅 Cari yerin: #${currentRank} / ${currentTotalPlayers}`;
    resultScoreChipEl.textContent = `Ümumi xal: ${totalScore}`;
  });

  socket.on("player:leaderboard-view", (data) => {
    if (!joinedSession) return;
    if (data?.rank) currentRank = data.rank;
    if (data?.totalScore !== undefined) totalScore = data.totalScore;
    if (data?.totalPlayers) currentTotalPlayers = data.totalPlayers;

    showScreen(playerLeaderboardView);
    leaderboardRankPillEl.textContent = `Cari yerin: #${currentRank} / ${currentTotalPlayers} • ${totalScore} xal`;
  });

  socket.on("player:game-finished", (data) => {
    if (!joinedSession) return;
    totalScore = data.totalScore ?? totalScore;
    const rank = data.rank || currentRank;
    const total = data.totalPlayers || currentTotalPlayers;

    showScreen(playerFinalView);
    finalMedalEmojiEl.textContent =
      rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : "🏆";
    finalRankTitleEl.textContent = `Final yerin: ${rank}-ci yer! (${total} oyunçu)`;
    finalScoreChipEl.textContent = `Ümumi xal: ${totalScore}`;
  });

  socket.on("game:back-to-lobby", () => {
    if (!joinedSession) return;
    joinedSession.player.score = 0;
    showWaitingScreen(joinedSession.pin, joinedSession.player, joinedSession.playerToken);
  });

  socket.on("player:kicked", (data) => {
    backToJoinForm(data?.message || "Aparıcı sizi otaqdan çıxardı.");
  });

  socket.on("room:closed", (data) => {
    if (joinedSession) {
      backToJoinForm(data?.message || "Otaq bağlandı.");
    }
  });

  socket.on("disconnect", () => {
    if (joinedSession) {
      reconnectBannerEl.classList.remove("hidden");
    }
  });

  socket.on("connect", () => {
    reconnectBannerEl.classList.add("hidden");

    const sessionToRestore =
      joinedSession && {
        pin: joinedSession.pin,
        name: joinedSession.player.name,
        playerToken: joinedSession.playerToken,
      };

    const stored = !sessionToRestore ? loadStoredSession() : null;
    const urlPin = new URLSearchParams(window.location.search).get("pin");

    const target =
      sessionToRestore ||
      (stored && (!urlPin || urlPin === stored.pin) ? stored : null);

    if (target) {
      socket.emit(
        "player:join",
        {
          pin: target.pin,
          name: target.name,
          playerToken: target.playerToken,
        },
        (response) => {
          if (response && response.ok) {
            joinedSession = {
              pin: response.pin,
              player: response.player,
              playerToken: response.playerToken,
            };
            totalScore = response.player.score || 0;
            if (response.gameState === "lobby") {
              showWaitingScreen(response.pin, response.player, response.playerToken);
            }
          } else if (sessionToRestore) {
            backToJoinForm(
              response?.error || "Bağlantı yeniləndi. Zəhmət olmasa yenidən qoşulun."
            );
          } else {
            clearStoredSession();
          }
        }
      );
    }
  });

  readPinFromUrl();
})();
