const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const express = require("express");
const { Server } = require("socket.io");
const QRCode = require("qrcode");

const PORT = Number(process.env.PORT) || 3000;
const MAX_PLAYERS_PER_ROOM = 100;
const DEFAULT_TIME_LIMIT = 15;
const DEFAULT_VIDEO_DURATION = 10;

const PLAYER_COLORS = [
  "#e21b3c", // Kahoot Red
  "#1368ce", // Kahoot Blue
  "#d89e00", // Kahoot Gold/Yellow
  "#26890c", // Kahoot Green
  "#864cbf", // Kahoot Purple
  "#0097a7", // Teal
  "#eb670f", // Orange
  "#c2185b", // Magenta
];

const PLAYER_AVATARS = {
  robot: { id: "robot", emoji: "🤖", label: "Robot" },
  astronaut: { id: "astronaut", emoji: "👨‍🚀", label: "Astronavt" },
  cat: { id: "cat", emoji: "🐱", label: "Pişik" },
  dragon: { id: "dragon", emoji: "🐉", label: "Əjdaha" },
  ninja: { id: "ninja", emoji: "🥷", label: "Ninja" },
  fox: { id: "fox", emoji: "🦊", label: "Tülkü" },
  alien: { id: "alien", emoji: "👾", label: "Yadplanetli" },
  unicorn: { id: "unicorn", emoji: "🦄", label: "Təkbuynuz" },
};
const AVATAR_LIST = Object.values(PLAYER_AVATARS);
const ALLOWED_REACTIONS = new Set(["🔥", "😱", "😂", "👏", "❤️"]);

const app = express();
const server = http.createServer(app);

// Keep HTTP keep-alive stable for concurrent mobile polling/upgrades
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

// Socket.io konfiqurasiyası: 50-60+ eyni vaxtda oyunçu üçün optimallaşdırılıb
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
  pingInterval: 25000,
  pingTimeout: 60000,
  connectTimeout: 45000,
  transports: ["websocket", "polling"],
  allowUpgrades: true,
  perMessageDeflate: false,
  maxHttpBufferSize: 1e5,
});

app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type");
  next();
});

const PUBLIC_DIR = path.join(__dirname, "public");
const VIDEOS_DIR = path.join(PUBLIC_DIR, "videos");
const QUESTIONS_PATH = path.join(VIDEOS_DIR, "questions.json");
const THREE_BUILD_DIR = path.join(__dirname, "node_modules", "three", "build");
const VIDEO_CHUNK_BYTES = 2 * 1024 * 1024; // 2 MB chunk — deploy proxy/payload limitlərini aşmamaq üçün

const VIDEO_MIME_TYPES = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".ogg": "video/ogg",
  ".mov": "video/quicktime",
};

// Optimallaşdırılmış HTTP 206 Range video axını (böyük fayllarda timeout və payload limitinin qarşısını alır)
app.get("/videos/:filename", (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return next();
  }

  const rawName = typeof req.params.filename === "string" ? req.params.filename : "";
  const safeName = path.basename(rawName);
  const ext = path.extname(safeName).toLowerCase();
  const mimeType = VIDEO_MIME_TYPES[ext];

  // Video olmayan faylları (məs: questions.json) standart static middleware-ə ötür
  if (!mimeType || safeName !== rawName || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
    return next();
  }

  const filePath = path.join(VIDEOS_DIR, safeName);
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      return res.status(404).end();
    }

    const fileSize = stat.size;
    if (fileSize === 0) {
      return res.status(404).end();
    }

    const etag = `W/"${fileSize}-${Math.floor(stat.mtimeMs)}"`;
    res.setHeader("Content-Type", mimeType);
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.setHeader("ETag", etag);

    if (req.headers["if-none-match"] === etag && !req.headers.range) {
      return res.status(304).end();
    }

    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (!match) {
        res.setHeader("Content-Range", `bytes */${fileSize}`);
        return res.status(416).end();
      }

      const startStr = match[1];
      const endStr = match[2];
      let start = startStr ? parseInt(startStr, 10) : 0;
      let end;

      if (!startStr && endStr) {
        // Suffix range: bytes=-500
        const suffixLen = parseInt(endStr, 10);
        start = Math.max(0, fileSize - suffixLen);
        end = fileSize - 1;
      } else if (endStr) {
        const requestedEnd = parseInt(endStr, 10);
        end = Math.min(requestedEnd, start + VIDEO_CHUNK_BYTES - 1, fileSize - 1);
      } else {
        end = Math.min(start + VIDEO_CHUNK_BYTES - 1, fileSize - 1);
      }

      if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start >= fileSize || end < start) {
        res.setHeader("Content-Range", `bytes */${fileSize}`);
        return res.status(416).end();
      }

      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader("Content-Range", `bytes ${start}-${end}/${fileSize}`);
      res.setHeader("Content-Length", String(chunkSize));

      if (req.method === "HEAD") {
        return res.end();
      }

      const stream = fs.createReadStream(filePath, { start, end });
      req.on("close", () => stream.destroy());
      stream.on("error", () => {
        if (!res.headersSent) res.status(500);
        res.end();
      });
      return stream.pipe(res);
    }

    res.status(200);
    res.setHeader("Content-Length", String(fileSize));
    if (req.method === "HEAD") {
      return res.end();
    }

    const stream = fs.createReadStream(filePath);
    req.on("close", () => stream.destroy());
    stream.on("error", () => {
      if (!res.headersSent) res.status(500);
      res.end();
    });
    return stream.pipe(res);
  });
});

app.use(express.static(PUBLIC_DIR));
app.use("/vendor/three", express.static(THREE_BUILD_DIR));

app.get("/", (req, res) => {
  res.sendFile("index.html", { root: PUBLIC_DIR });
});

app.get("/host", (req, res) => {
  res.sendFile("host.html", { root: PUBLIC_DIR });
});

/**
 * Lokal şəbəkə (LAN) IPv4 ünvanını tapır ki, proyektor localhost-da açılsa belə
 * telefonlar QR kodla qoşula bilsin.
 */
function getLanIp() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, list] of Object.entries(interfaces)) {
    if (!list) continue;
    const lowerName = name.toLowerCase();
    const isVirtual =
      lowerName.includes("virtual") ||
      lowerName.includes("vmware") ||
      lowerName.includes("vbox") ||
      lowerName.includes("docker") ||
      lowerName.includes("wsl") ||
      lowerName.includes("hyper-v") ||
      lowerName.includes("vethernet");

    for (const iface of list) {
      if (iface.family === "IPv4" && !iface.internal) {
        candidates.push({ address: iface.address, isVirtual });
      }
    }
  }

  const physical = candidates.find((c) => !c.isVirtual);
  return (physical || candidates[0] || { address: "localhost" }).address;
}

app.get("/api/server-info", (req, res) => {
  const lanIp = getLanIp();
  const protocol = req.protocol || "http";
  res.json({
    port: PORT,
    lanIp,
    lanOrigin: `${protocol}://${lanIp}:${PORT}`,
  });
});

app.get("/api/qr", async (req, res) => {
  const targetUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
  if (!targetUrl || targetUrl.length > 500) {
    return res.status(400).json({ error: "Etibarlı URL tələb olunur." });
  }

  try {
    const svg = await QRCode.toString(targetUrl, {
      type: "svg",
      width: 320,
      margin: 2,
      color: {
        dark: "#1f0954",
        light: "#ffffff",
      },
      errorCorrectionLevel: "M",
    });
    res.type("image/svg+xml").send(svg);
  } catch (err) {
    res.status(500).json({ error: "QR kod yaradıla bilmədi." });
  }
});

function normalizeRelativeVideoPath(rawUrl, fallbackId) {
  const fallbackFile = `q${fallbackId}.mp4`;
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return fallbackFile;
  }
  const cleaned = rawUrl.trim().replace(/\\/g, "/").split("?")[0].split("#")[0];
  const base = path.posix.basename(cleaned).toLowerCase();
  return /^[a-z0-9._-]+\.(mp4|webm|ogg|mov)$/.test(base) ? base : fallbackFile;
}

const DEFAULT_QUESTION_TEXT = "Verilən fraqment hansı film və ya kitabdandır?";

function loadQuestions() {
  const raw = fs.readFileSync(QUESTIONS_PATH, "utf8");
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("questions.json faylında sual tapılmadı.");
  }

  return parsed.slice(0, 50).map((item, idx) => {
    const id =
      Number.isInteger(Number(item?.id)) && Number(item.id) > 0 ? Number(item.id) : idx + 1;
    const fileName = normalizeRelativeVideoPath(item?.videoUrl, id);
    return {
      ...item,
      id,
      question: DEFAULT_QUESTION_TEXT,
      videoUrl: `/videos/${fileName}`,
    };
  });
}

app.get("/api/videos-health", (req, res) => {
  try {
    const questions = loadQuestions();
    const report = questions.map((q, idx) => {
      const meta = resolveQuestionVideo(q, idx);
      const absPath = path.join(VIDEOS_DIR, meta.videoFileName);
      const sizeBytes = meta.hasVideo ? fs.statSync(absPath).size : 0;
      return {
        index: idx,
        id: q.id,
        videoUrl: meta.videoUrl,
        videoFileName: meta.videoFileName,
        hasVideo: meta.hasVideo,
        sizeBytes,
      };
    });
    res.json({
      ok: true,
      totalQuestions: report.length,
      availableVideos: report.filter((r) => r.hasVideo).length,
      videos: report,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/**
 * Aktiv otaqlar: Map<pin, Room>
 */
const rooms = new Map();

function generateUniquePin() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const pin = String(Math.floor(100000 + Math.random() * 900000));
    if (!rooms.has(pin)) {
      return pin;
    }
  }
  throw new Error("Unikal PIN kodu yaradıla bilmədi.");
}

function serializePlayers(room) {
  return Array.from(room.players.values());
}

function emitLobbyStateToHost(room) {
  if (!room.hostSocketId) return;
  io.to(room.hostSocketId).emit("host:lobby-update", {
    pin: room.pin,
    status: room.status,
    players: serializePlayers(room),
    totalPlayers: room.players.size,
  });
}

function clearRoomTimers(room) {
  if (room.countdownTimer) {
    clearTimeout(room.countdownTimer);
    room.countdownTimer = null;
  }
  if (room.countdownInterval) {
    clearInterval(room.countdownInterval);
    room.countdownInterval = null;
  }
  if (room.questionTimer) {
    clearTimeout(room.questionTimer);
    room.questionTimer = null;
  }
  if (room.questionTickInterval) {
    clearInterval(room.questionTickInterval);
    room.questionTickInterval = null;
  }
}

function countActiveAnswers(room) {
  let count = 0;
  for (const player of room.players.values()) {
    if (room.answers.has(player.token)) {
      count += 1;
    }
  }
  return count;
}

function buildRankedPlayers(room) {
  return Array.from(room.players.values())
    .map((p) => {
      const ans = room.answers ? room.answers.get(p.token) : null;
      return {
        id: p.id,
        token: p.token,
        name: p.name,
        color: p.color,
        icon: p.icon,
        avatarId: p.avatarId,
        score: p.score || 0,
        streak: p.streak || 0,
        lastPoints: ans ? ans.points : 0,
        lastBonus: ans ? ans.streakBonus || 0 : 0,
        joinedAt: p.joinedAt || 0,
      };
    })
    .sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt)
    .map((p, idx) => ({
      id: p.id,
      token: p.token,
      name: p.name,
      color: p.color,
      icon: p.icon,
      avatarId: p.avatarId,
      score: p.score,
      streak: p.streak,
      lastPoints: p.lastPoints,
      lastBonus: p.lastBonus,
      rank: idx + 1,
    }));
}

function buildPlayerResultPayload(room, player, rank, reason = "timeout") {
  const q = room.questions[room.currentQuestionIndex];
  const ans = room.answers ? room.answers.get(player.token) : null;
  const isLastQuestion = room.currentQuestionIndex >= room.questions.length - 1;
  return {
    reason,
    didAnswer: Boolean(ans),
    isCorrect: ans ? ans.isCorrect : false,
    points: ans ? ans.points : 0,
    basePoints: ans ? ans.basePoints : 0,
    streakBonus: ans ? ans.streakBonus : 0,
    streak: player.streak || 0,
    totalScore: player.score || 0,
    rank: rank || room.players.size || 1,
    totalPlayers: room.players.size,
    correctIndex: q ? q.correctIndex : 0,
    isLastQuestion,
  };
}

function buildLeaderboard(room, limit = 10) {
  return buildRankedPlayers(room).slice(0, limit);
}

function resolveQuestionVideo(question, index) {
  const questionId =
    Number.isInteger(Number(question?.id)) && Number(question.id) > 0
      ? Number(question.id)
      : index + 1;
  const safeFileName = normalizeRelativeVideoPath(question?.videoUrl, questionId);
  const absPath = path.join(VIDEOS_DIR, safeFileName);
  let hasVideo = false;
  try {
    const st = fs.statSync(absPath);
    hasVideo = st.isFile() && st.size > 0;
  } catch (_) {
    hasVideo = false;
  }

  return {
    questionId,
    videoUrl: `/videos/${safeFileName}`,
    videoFileName: safeFileName,
    hasVideo,
  };
}

function resolveNextQuestionVideoUrl(room, currentIndex) {
  const nextIndex = currentIndex + 1;
  if (!room.questions || nextIndex >= room.questions.length) {
    return null;
  }
  const nextMeta = resolveQuestionVideo(room.questions[nextIndex], nextIndex);
  return nextMeta.hasVideo ? nextMeta.videoUrl : null;
}

function endQuestion(room, reason = "timeout") {
  if (!rooms.has(room.pin) || room.status !== "question") return;

  clearRoomTimers(room);
  room.status = "reveal";

  const q = room.questions[room.currentQuestionIndex];
  const distribution = [0, 0, 0, 0];

  for (const answer of room.answers.values()) {
    if (answer.choiceIndex >= 0 && answer.choiceIndex <= 3) {
      distribution[answer.choiceIndex] += 1;
    }
  }

  // Cavab verməyən oyunçuların ardıcıl seriyasını sıfırla
  for (const player of room.players.values()) {
    if (!room.answers.has(player.token)) {
      player.streak = 0;
    }
  }

  const isLastQuestion = room.currentQuestionIndex >= room.questions.length - 1;
  const ranked = buildRankedPlayers(room);
  const rankMap = new Map(ranked.map((p) => [p.id, p.rank]));
  const leaderboard = ranked.slice(0, 5);
  const nextVideoUrl = resolveNextQuestionVideoUrl(room, room.currentQuestionIndex);
  room.lastEndReason = reason;

  io.to(room.hostSocketId).emit("host:question-end", {
    reason,
    questionIndex: room.currentQuestionIndex,
    totalQuestions: room.questions.length,
    correctIndex: q.correctIndex,
    distribution,
    answeredCount: countActiveAnswers(room),
    totalPlayers: room.players.size,
    isLastQuestion,
    nextVideoUrl,
    leaderboard,
  });

  // Hər oyunçuya fərdi nəticə və cari yerini göndər
  for (const [playerId, player] of room.players.entries()) {
    io.to(playerId).emit(
      "player:question-result",
      buildPlayerResultPayload(room, player, rankMap.get(playerId), reason)
    );
  }
}

function startQuestion(room) {
  if (!rooms.has(room.pin)) return;
  if (room.currentQuestionIndex >= room.questions.length) {
    finishGame(room);
    return;
  }

  clearRoomTimers(room);
  room.status = "question";
  room.answers = new Map();
  room.questionStartedAt = Date.now();

  const q = room.questions[room.currentQuestionIndex];
  const timeLimit = Number(q.timeLimit) || DEFAULT_TIME_LIMIT;
  const videoDuration = Number(q.videoDuration) || DEFAULT_VIDEO_DURATION;
  const videoMeta = resolveQuestionVideo(q, room.currentQuestionIndex);
  const nextVideoUrl = resolveNextQuestionVideoUrl(room, room.currentQuestionIndex);

  io.to(room.hostSocketId).emit("host:question-start", {
    questionId: videoMeta.questionId,
    questionIndex: room.currentQuestionIndex,
    totalQuestions: room.questions.length,
    question: q.question,
    options: q.options,
    timeLimit,
    videoDuration,
    videoUrl: videoMeta.videoUrl,
    videoFileName: videoMeta.videoFileName,
    hasVideo: videoMeta.hasVideo,
    nextVideoUrl,
    totalPlayers: room.players.size,
    answeredCount: 0,
  });

  io.to(room.pin).emit("player:question-start", {
    questionIndex: room.currentQuestionIndex,
    totalQuestions: room.questions.length,
    timeLimit,
  });

  let remainingSeconds = timeLimit;
  room.questionTickInterval = setInterval(() => {
    if (!rooms.has(room.pin) || room.status !== "question") {
      clearRoomTimers(room);
      return;
    }
    remainingSeconds -= 1;
    if (remainingSeconds >= 0) {
      io.to(room.hostSocketId).emit("question:tick", {
        remainingSeconds,
        timeLimit,
      });
    }
    if (remainingSeconds <= 0) {
      endQuestion(room, "timeout");
    }
  }, 1000);
}

function finishGame(room) {
  clearRoomTimers(room);
  room.status = "finished";
  const ranked = buildRankedPlayers(room);
  const leaderboard = ranked.slice(0, 10);

  io.to(room.hostSocketId).emit("game:finished", {
    pin: room.pin,
    leaderboard,
    podium: ranked.slice(0, 3),
    totalPlayers: room.players.size,
  });

  for (const entry of ranked) {
    io.to(entry.id).emit("player:game-finished", {
      rank: entry.rank,
      totalScore: entry.score,
      totalPlayers: room.players.size,
    });
  }
}

function startCountdownAndGame(room) {
  clearRoomTimers(room);
  room.status = "countdown";

  // 3-2-1 geri sayım zamanı yalnız 1-ci sualın video metadatasını arxa planda hazırla
  if (room.questions.length > 0 && room.hostSocketId) {
    const firstMeta = resolveQuestionVideo(room.questions[0], 0);
    if (firstMeta.hasVideo) {
      io.to(room.hostSocketId).emit("host:preload-video", {
        videoUrl: firstMeta.videoUrl,
      });
    }
  }

  let count = 3;
  room.currentCountdown = count;
  io.to(room.pin).emit("game:countdown", {
    count,
    totalQuestions: room.questions.length,
  });

  room.countdownInterval = setInterval(() => {
    if (!rooms.has(room.pin) || room.status !== "countdown") {
      clearRoomTimers(room);
      return;
    }
    count -= 1;
    room.currentCountdown = count;
    if (count > 0) {
      io.to(room.pin).emit("game:countdown", {
        count,
        totalQuestions: room.questions.length,
      });
    } else {
      clearRoomTimers(room);
      startQuestion(room);
    }
  }, 1000);
}

io.on("connection", (socket) => {
  socket.data.role = null;
  socket.data.pin = null;

  // Host yeni otaq yaradır
  socket.on("host:create-room", (callback) => {
    try {
      if (socket.data.role === "host" && socket.data.pin) {
        const oldRoom = rooms.get(socket.data.pin);
        if (oldRoom && oldRoom.hostSocketId === socket.id) {
          clearRoomTimers(oldRoom);
          io.to(oldRoom.pin).emit("room:closed", {
            message: "Aparıcı yeni otaq yaratdı.",
          });
          rooms.delete(oldRoom.pin);
        }
      }

      const pin = generateUniquePin();
      const room = {
        pin,
        hostSocketId: socket.id,
        status: "lobby",
        createdAt: Date.now(),
        joinCounter: 0,
        players: new Map(),
        disconnectedPlayers: new Map(),
        questions: [],
        currentQuestionIndex: 0,
        currentCountdown: 3,
        lastEndReason: "timeout",
        answers: new Map(),
        questionStartedAt: 0,
        countdownTimer: null,
        countdownInterval: null,
        questionTimer: null,
        questionTickInterval: null,
      };

      rooms.set(pin, room);
      socket.data.role = "host";
      socket.data.pin = pin;
      socket.join(pin);

      if (typeof callback === "function") {
        callback({
          ok: true,
          pin,
          totalPlayers: 0,
          players: [],
        });
      }
    } catch (err) {
      if (typeof callback === "function") {
        callback({ ok: false, error: "Otaq yaradılarkən xəta baş verdi." });
      }
    }
  });

  // Host oyunçunu lobidən çıxarır
  socket.on("host:kick-player", ({ playerId }) => {
    const pin = socket.data.pin;
    if (socket.data.role !== "host" || !pin) return;
    const room = rooms.get(pin);
    if (!room || room.hostSocketId !== socket.id) return;

    const target = room.players.get(playerId);
    if (!target) return;

    room.players.delete(playerId);
    room.disconnectedPlayers.delete(target.name.toLowerCase());
    io.to(playerId).emit("player:kicked", {
      message: "Aparıcı sizi otaqdan çıxardı.",
    });

    const targetSocket = io.sockets.sockets.get(playerId);
    if (targetSocket) {
      targetSocket.leave(pin);
      targetSocket.data.pin = null;
      targetSocket.data.role = null;
    }

    emitLobbyStateToHost(room);
  });

  // Host "Oyunu Başlat" düyməsinə basır -> 3-2-1 geri sayım -> 1-ci sual
  socket.on("host:start-game", (callback) => {
    const respond = typeof callback === "function" ? callback : () => {};
    const pin = socket.data.pin;
    if (socket.data.role !== "host" || !pin) {
      return respond({ ok: false, error: "Aktiv otaq tapılmadı." });
    }

    const room = rooms.get(pin);
    if (!room || room.hostSocketId !== socket.id) {
      return respond({ ok: false, error: "Otağa icazə yoxdur." });
    }

    if (room.status !== "lobby") {
      return respond({ ok: false, error: "Oyun artıq aktivdir." });
    }

    if (room.players.size === 0) {
      return respond({
        ok: false,
        error: "Oyunu başlatmaq üçün ən azı 1 oyunçu qoşulmalıdır.",
      });
    }

    try {
      room.questions = loadQuestions();
    } catch (err) {
      return respond({ ok: false, error: "Suallar yüklənə bilmədi (questions.json)." });
    }

    room.currentQuestionIndex = 0;
    room.disconnectedPlayers.clear();
    for (const player of room.players.values()) {
      player.score = 0;
      player.streak = 0;
    }

    respond({
      ok: true,
      totalPlayers: room.players.size,
      totalQuestions: room.questions.length,
    });

    startCountdownAndGame(room);
  });

  // Host "Növbəti" düyməsini basır: reveal -> Top 5 Liderlər Cədvəli -> növbəti sual (10-cu sualdan sonra Final Podiumu)
  socket.on("host:next-question", (callback) => {
    const respond = typeof callback === "function" ? callback : () => {};
    const pin = socket.data.pin;
    if (socket.data.role !== "host" || !pin) {
      return respond({ ok: false, error: "Aktiv otaq tapılmadı." });
    }

    const room = rooms.get(pin);
    if (!room || room.hostSocketId !== socket.id) {
      return respond({ ok: false, error: "Otağa icazə yoxdur." });
    }

    if (room.status === "reveal") {
      const isLastQuestion = room.currentQuestionIndex >= room.questions.length - 1;
      if (isLastQuestion) {
        finishGame(room);
        return respond({ ok: true, stage: "finished", finished: true });
      }

      room.status = "leaderboard";
      const top5 = buildRankedPlayers(room).slice(0, 5);
      io.to(room.hostSocketId).emit("host:leaderboard", {
        top5,
        questionIndex: room.currentQuestionIndex,
        totalQuestions: room.questions.length,
        totalPlayers: room.players.size,
      });
      io.to(room.pin).emit("player:leaderboard-view", {
        questionIndex: room.currentQuestionIndex,
        totalQuestions: room.questions.length,
      });
      return respond({ ok: true, stage: "leaderboard", finished: false });
    }

    if (room.status === "leaderboard") {
      room.currentQuestionIndex += 1;
      if (room.currentQuestionIndex >= room.questions.length) {
        finishGame(room);
        return respond({ ok: true, stage: "finished", finished: true });
      }
      startQuestion(room);
      return respond({
        ok: true,
        stage: "question",
        finished: false,
        questionIndex: room.currentQuestionIndex,
      });
    }

    return respond({ ok: false, error: "Hazırda növbəti mərhələyə keçmək mümkün deyil." });
  });

  // Host lobini yenidən gözləmə rejiminə qaytarır
  socket.on("host:reset-lobby", () => {
    const pin = socket.data.pin;
    if (socket.data.role !== "host" || !pin) return;
    const room = rooms.get(pin);
    if (!room || room.hostSocketId !== socket.id) return;

    clearRoomTimers(room);
    room.status = "lobby";
    room.currentQuestionIndex = 0;
    room.answers = new Map();
    room.disconnectedPlayers.clear();
    for (const player of room.players.values()) {
      player.score = 0;
      player.streak = 0;
    }

    io.to(pin).emit("game:back-to-lobby", { pin });
    emitLobbyStateToHost(room);
  });

  // Oyunçu PIN və adla qoşulur (qısa bağlantı qopmasından sonra eyni adla qaldığı yerdən davam edə bilir)
  socket.on("player:join", (payload, callback) => {
    const respond = typeof callback === "function" ? callback : () => {};
    const rawPin = typeof payload?.pin === "string" ? payload.pin : String(payload?.pin || "");
    const pin = rawPin.replace(/\D/g, "").slice(0, 6);
    const rawName = typeof payload?.name === "string" ? payload.name : "";
    const cleanName = rawName.trim().replace(/\s+/g, " ").slice(0, 20);
    const providedToken = typeof payload?.playerToken === "string" ? payload.playerToken.trim() : "";

    if (pin.length !== 6) {
      return respond({ ok: false, error: "6 rəqəmli otaq PIN kodunu daxil edin." });
    }

    if (cleanName.length < 2) {
      return respond({ ok: false, error: "Adınız ən azı 2 simvoldan ibarət olmalıdır." });
    }

    const room = rooms.get(pin);
    if (!room) {
      return respond({ ok: false, error: "Bu PIN koduna uyğun aktiv otaq tapılmadı." });
    }

    const lowerName = cleanName.toLowerCase();

    // Aktiv qoşulmuş başqa oyunçuda bu ad varmı?
    for (const existing of room.players.values()) {
      if (existing.id !== socket.id && existing.name.toLowerCase() === lowerName) {
        return respond({
          ok: false,
          error: "Bu ad artıq bu otaqda istifadə olunur. Başqa ad seçin.",
        });
      }
    }

    // Qopmuş oyunçu eyni ad (və ya token) ilə qaldığı yerdən bərpa olunur
    const savedPlayer = room.disconnectedPlayers.get(lowerName);
    const canRestore =
      savedPlayer && (!providedToken || savedPlayer.token === providedToken || room.status !== "lobby");

    if (canRestore) {
      room.disconnectedPlayers.delete(lowerName);
      const restoredPlayer = {
        ...savedPlayer,
        id: socket.id,
      };
      delete restoredPlayer.disconnectedAt;

      room.players.set(socket.id, restoredPlayer);
      socket.data.role = "player";
      socket.data.pin = pin;
      socket.join(pin);

      respond({
        ok: true,
        reconnected: true,
        pin,
        player: restoredPlayer,
        playerToken: restoredPlayer.token,
        gameState: room.status,
        totalPlayers: room.players.size,
      });

      if (room.status === "lobby") {
        emitLobbyStateToHost(room);
      } else if (room.status === "countdown") {
        socket.emit("game:countdown", {
          count: room.currentCountdown || 1,
          totalQuestions: room.questions.length,
        });
      } else if (room.status === "question") {
        const q = room.questions[room.currentQuestionIndex];
        io.to(room.hostSocketId).emit("host:answer-progress", {
          answeredCount: countActiveAnswers(room),
          totalPlayers: room.players.size,
        });
        if (room.answers.has(restoredPlayer.token)) {
          socket.emit("player:resume-locked", {
            questionIndex: room.currentQuestionIndex,
            totalQuestions: room.questions.length,
          });
        } else {
          socket.emit("player:question-start", {
            questionIndex: room.currentQuestionIndex,
            totalQuestions: room.questions.length,
            timeLimit: Number(q?.timeLimit) || DEFAULT_TIME_LIMIT,
          });
        }
      } else if (room.status === "reveal") {
        const ranked = buildRankedPlayers(room);
        const found = ranked.find((p) => p.id === socket.id);
        socket.emit(
          "player:question-result",
          buildPlayerResultPayload(room, restoredPlayer, found?.rank, room.lastEndReason)
        );
      } else if (room.status === "leaderboard") {
        const ranked = buildRankedPlayers(room);
        const found = ranked.find((p) => p.id === socket.id);
        socket.emit("player:leaderboard-view", {
          questionIndex: room.currentQuestionIndex,
          totalQuestions: room.questions.length,
          rank: found?.rank || room.players.size,
          totalScore: restoredPlayer.score || 0,
          totalPlayers: room.players.size,
        });
      } else if (room.status === "finished") {
        const ranked = buildRankedPlayers(room);
        const found = ranked.find((p) => p.id === socket.id);
        socket.emit("player:game-finished", {
          rank: found?.rank || room.players.size,
          totalScore: restoredPlayer.score || 0,
          totalPlayers: room.players.size,
        });
      }
      return;
    }

    if (room.status !== "lobby") {
      return respond({ ok: false, error: "Oyun artıq başlayıb. Yeni qoşulma bağlıdır." });
    }

    if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
      return respond({ ok: false, error: "Otaq doludur. Maksimum oyunçu limitinə çatılıb." });
    }

    if (socket.data.role === "player" && socket.data.pin && socket.data.pin !== pin) {
      const prevRoom = rooms.get(socket.data.pin);
      if (prevRoom && prevRoom.players.has(socket.id)) {
        prevRoom.players.delete(socket.id);
        socket.leave(socket.data.pin);
        emitLobbyStateToHost(prevRoom);
      }
    }

    const index = room.joinCounter++;
    const requestedAvatar =
      typeof payload?.avatarId === "string" ? PLAYER_AVATARS[payload.avatarId.trim()] : null;
    const avatar = requestedAvatar || AVATAR_LIST[index % AVATAR_LIST.length];

    const player = {
      id: socket.id,
      token: crypto.randomUUID(),
      name: cleanName,
      color: PLAYER_COLORS[index % PLAYER_COLORS.length],
      avatarId: avatar.id,
      icon: avatar.emoji,
      avatarLabel: avatar.label,
      score: 0,
      streak: 0,
      joinedAt: Date.now(),
    };

    room.players.set(socket.id, player);
    socket.data.role = "player";
    socket.data.pin = pin;
    socket.join(pin);

    respond({
      ok: true,
      reconnected: false,
      pin,
      player,
      playerToken: player.token,
      totalPlayers: room.players.size,
    });

    emitLobbyStateToHost(room);
  });

  // Oyunçu cavab göndərir (0: A/Qırmızı, 1: B/Göy, 2: C/Sarı, 3: D/Yaşıl)
  socket.on("player:answer", (payload, callback) => {
    const respond = typeof callback === "function" ? callback : () => {};
    const { role, pin } = socket.data;
    if (role !== "player" || !pin) {
      return respond({ ok: false, error: "Aktiv otaqda deyilsiniz." });
    }

    const room = rooms.get(pin);
    if (!room || room.status !== "question") {
      return respond({ ok: false, error: "Hazırda cavab qəbul edilmir." });
    }

    const player = room.players.get(socket.id);
    if (!player) {
      return respond({ ok: false, error: "Oyunçu otaqda tapılmadı." });
    }

    if (room.answers.has(player.token)) {
      return respond({ ok: false, error: "Cavabınız artıq qəbul edilib." });
    }

    const choiceIndex = Number(payload?.choiceIndex);
    if (!Number.isInteger(choiceIndex) || choiceIndex < 0 || choiceIndex > 3) {
      return respond({ ok: false, error: "Yanlış cavab seçimi." });
    }

    const q = room.questions[room.currentQuestionIndex];
    const timeLimitMs = (Number(q.timeLimit) || DEFAULT_TIME_LIMIT) * 1000;
    const elapsedMs = Math.max(0, Date.now() - room.questionStartedAt);
    const speedRatio = Math.max(0, Math.min(1, 1 - elapsedMs / timeLimitMs));
    const isCorrect = choiceIndex === q.correctIndex;

    let basePoints = 0;
    let streakBonus = 0;
    if (isCorrect) {
      player.streak = (player.streak || 0) + 1;
      // Sürətə görə 500–1000 arası baza xalı + ardıcıl doğru cavab (Streak) bonusu
      basePoints = Math.round(500 + 500 * speedRatio);
      streakBonus = player.streak >= 2 ? Math.min(400, (player.streak - 1) * 100) : 0;
    } else {
      player.streak = 0;
    }

    const points = basePoints + streakBonus;
    player.score = (player.score || 0) + points;
    room.answers.set(player.token, {
      choiceIndex,
      isCorrect,
      points,
      basePoints,
      streakBonus,
      streak: player.streak,
      answeredAt: Date.now(),
    });

    respond({
      ok: true,
      choiceIndex,
    });

    const answeredCount = countActiveAnswers(room);
    io.to(room.hostSocketId).emit("host:answer-progress", {
      answeredCount,
      totalPlayers: room.players.size,
    });

    // Bütün aktiv oyunçular cavab veribsə taymeri dərhal dayandır
    if (room.players.size > 0 && answeredCount >= room.players.size) {
      endQuestion(room, "all_answered");
    }
  });

  // Oyunçu canlı emoji reaksiyası göndərir (🔥, 😱, 😂, 👏, ❤️)
  socket.on("player:reaction", (payload) => {
    const { role, pin } = socket.data;
    if (role !== "player" || !pin) return;

    const now = Date.now();
    if (socket.data.lastReactionAt && now - socket.data.lastReactionAt < 180) {
      return;
    }
    socket.data.lastReactionAt = now;

    const emoji = typeof payload?.emoji === "string" ? payload.emoji.trim() : "";
    if (!ALLOWED_REACTIONS.has(emoji)) return;

    const room = rooms.get(pin);
    if (!room || !room.hostSocketId) return;
    const player = room.players.get(socket.id);

    io.to(room.hostSocketId).emit("host:reaction", {
      emoji,
      name: player ? player.name : "",
    });
  });

  // Bağlantı kəsildikdə təmizləmə (oyunçunun məlumatı reconnect üçün qorunur)
  socket.on("disconnect", () => {
    const { role, pin } = socket.data;
    if (!pin) return;

    const room = rooms.get(pin);
    if (!room) return;

    if (role === "player") {
      const leavingPlayer = room.players.get(socket.id);
      if (leavingPlayer) {
        room.players.delete(socket.id);
        room.disconnectedPlayers.set(leavingPlayer.name.toLowerCase(), {
          ...leavingPlayer,
          disconnectedAt: Date.now(),
        });

        if (room.status === "lobby") {
          emitLobbyStateToHost(room);
        } else if (room.status === "question") {
          const answeredCount = countActiveAnswers(room);
          io.to(room.hostSocketId).emit("host:answer-progress", {
            answeredCount,
            totalPlayers: room.players.size,
          });
          if (room.players.size > 0 && answeredCount >= room.players.size) {
            endQuestion(room, "all_answered");
          }
        }
      }
    } else if (role === "host" && room.hostSocketId === socket.id) {
      clearRoomTimers(room);
      io.to(pin).emit("room:closed", {
        message: "Aparıcı bağlantını bağladı. Otaq dayandırıldı.",
      });
      rooms.delete(pin);
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  const lanIp = getLanIp();
  console.log(`\n🚀 Video Viktorina (Kahoot Lobi + Oyun) işə düşdü!`);
  console.log(`   Host (Proyektor): http://localhost:${PORT}/host`);
  console.log(`   Oyunçu (Lokal):   http://localhost:${PORT}/`);
  console.log(`   Oyunçu (Wi-Fi):   http://${lanIp}:${PORT}/\n`);
});
