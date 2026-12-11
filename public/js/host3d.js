import * as THREE from "/vendor/three/three.module.js";

const AVATAR_PALETTES = {
  robot: { primary: 0x38bdf8, secondary: 0x1e293b, accent: 0x22d3ee },
  astronaut: { primary: 0xf8fafc, secondary: 0x3b82f6, accent: 0x93c5fd },
  cat: { primary: 0xfb923c, secondary: 0xfef3c7, accent: 0xf472b6 },
  dragon: { primary: 0x22c55e, secondary: 0x14532d, accent: 0xfacc15 },
  ninja: { primary: 0x1e293b, secondary: 0xe21b3c, accent: 0xfef08a },
  fox: { primary: 0xea580c, secondary: 0xffffff, accent: 0x1e293b },
  alien: { primary: 0x14b8a6, secondary: 0x0f172a, accent: 0xa3e635 },
  unicorn: { primary: 0xf472b6, secondary: 0xffffff, accent: 0xfbbf24 },
};

const SHARED_GEO = {
  body: new THREE.CylinderGeometry(0.28, 0.34, 0.56, 12),
  headSphere: new THREE.SphereGeometry(0.32, 16, 14),
  headBox: new THREE.BoxGeometry(0.56, 0.5, 0.52),
  eye: new THREE.SphereGeometry(0.055, 8, 8),
  earCone: new THREE.ConeGeometry(0.11, 0.28, 8),
  hornCone: new THREE.ConeGeometry(0.08, 0.36, 10),
  platform: new THREE.CylinderGeometry(0.92, 0.72, 0.22, 6),
  platformRing: new THREE.TorusGeometry(0.9, 0.035, 8, 24),
  antennaStem: new THREE.CylinderGeometry(0.025, 0.025, 0.26, 6),
  antennaTip: new THREE.SphereGeometry(0.065, 8, 8),
  visor: new THREE.BoxGeometry(0.42, 0.16, 0.12),
  backpack: new THREE.BoxGeometry(0.38, 0.42, 0.22),
  band: new THREE.TorusGeometry(0.33, 0.04, 6, 16),
};

function makeNameSprite(text, borderColor = "#7c3aed") {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Pill fonu
  const pad = 16;
  const w = canvas.width - pad * 2;
  const h = 84;
  const y = 22;
  const r = 36;

  ctx.fillStyle = "rgba(18, 7, 48, 0.88)";
  ctx.beginPath();
  ctx.moveTo(pad + r, y);
  ctx.lineTo(pad + w - r, y);
  ctx.quadraticCurveTo(pad + w, y, pad + w, y + r);
  ctx.lineTo(pad + w, y + h - r);
  ctx.quadraticCurveTo(pad + w, y + h, pad + w - r, y + h);
  ctx.lineTo(pad + r, y + h);
  ctx.quadraticCurveTo(pad, y + h, pad, y + h - r);
  ctx.lineTo(pad, y + r);
  ctx.quadraticCurveTo(pad, y, pad + r, y);
  ctx.closePath();
  ctx.fill();

  ctx.lineWidth = 6;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 40px 'Rubik', 'Noto Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const clipped = text.length > 22 ? `${text.slice(0, 20)}…` : text;
  ctx.fillText(clipped, canvas.width / 2, y + h / 2 + 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.3, 0.58, 1);
  return { sprite, texture, mat };
}

function build3DAvatarMesh(avatarId = "robot") {
  const palette = AVATAR_PALETTES[avatarId] || AVATAR_PALETTES.robot;
  const group = new THREE.Group();

  const primaryMat = new THREE.MeshStandardMaterial({
    color: palette.primary,
    roughness: 0.35,
    metalness: avatarId === "robot" ? 0.55 : 0.15,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: palette.secondary,
    roughness: 0.45,
    metalness: 0.2,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: palette.accent,
    emissive: palette.accent,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });

  const body = new THREE.Mesh(SHARED_GEO.body, primaryMat);
  body.position.y = 0.28;
  group.add(body);

  const headGeo = avatarId === "robot" ? SHARED_GEO.headBox : SHARED_GEO.headSphere;
  const head = new THREE.Mesh(headGeo, primaryMat);
  head.position.y = 0.78;
  group.add(head);

  if (avatarId === "robot") {
    const visor = new THREE.Mesh(SHARED_GEO.visor, accentMat);
    visor.position.set(0, 0.8, 0.24);
    const stem = new THREE.Mesh(SHARED_GEO.antennaStem, secondaryMat);
    stem.position.set(0, 1.14, 0);
    const tip = new THREE.Mesh(SHARED_GEO.antennaTip, accentMat);
    tip.position.set(0, 1.29, 0);
    group.add(visor, stem, tip);
  } else if (avatarId === "astronaut") {
    const visor = new THREE.Mesh(SHARED_GEO.visor, accentMat);
    visor.position.set(0, 0.8, 0.27);
    const pack = new THREE.Mesh(SHARED_GEO.backpack, secondaryMat);
    pack.position.set(0, 0.34, -0.28);
    group.add(visor, pack);
  } else {
    const leftEye = new THREE.Mesh(SHARED_GEO.eye, eyeMat);
    const rightEye = new THREE.Mesh(SHARED_GEO.eye, eyeMat);
    leftEye.position.set(-0.11, 0.82, 0.28);
    rightEye.position.set(0.11, 0.82, 0.28);
    group.add(leftEye, rightEye);

    if (avatarId === "cat" || avatarId === "fox") {
      const earMat = avatarId === "fox" ? primaryMat : secondaryMat;
      const earL = new THREE.Mesh(SHARED_GEO.earCone, earMat);
      const earR = new THREE.Mesh(SHARED_GEO.earCone, earMat);
      earL.position.set(-0.19, 1.09, 0);
      earL.rotation.z = 0.25;
      earR.position.set(0.19, 1.09, 0);
      earR.rotation.z = -0.25;
      group.add(earL, earR);
    } else if (avatarId === "dragon") {
      const hornL = new THREE.Mesh(SHARED_GEO.hornCone, accentMat);
      const hornR = new THREE.Mesh(SHARED_GEO.hornCone, accentMat);
      hornL.position.set(-0.15, 1.12, -0.02);
      hornL.rotation.z = 0.28;
      hornR.position.set(0.15, 1.12, -0.02);
      hornR.rotation.z = -0.28;
      group.add(hornL, hornR);
    } else if (avatarId === "unicorn") {
      const horn = new THREE.Mesh(SHARED_GEO.hornCone, accentMat);
      horn.position.set(0, 1.18, 0.08);
      horn.rotation.x = 0.25;
      group.add(horn);
    } else if (avatarId === "ninja") {
      const band = new THREE.Mesh(SHARED_GEO.band, secondaryMat);
      band.position.y = 0.88;
      band.rotation.x = Math.PI / 2;
      group.add(band);
    } else if (avatarId === "alien") {
      const antL = new THREE.Mesh(SHARED_GEO.antennaStem, primaryMat);
      const antR = new THREE.Mesh(SHARED_GEO.antennaStem, primaryMat);
      const tipL = new THREE.Mesh(SHARED_GEO.antennaTip, accentMat);
      const tipR = new THREE.Mesh(SHARED_GEO.antennaTip, accentMat);
      antL.position.set(-0.14, 1.1, 0);
      antL.rotation.z = 0.25;
      antR.position.set(0.14, 1.1, 0);
      antR.rotation.z = -0.25;
      tipL.position.set(-0.18, 1.24, 0);
      tipR.position.set(0.18, 1.24, 0);
      group.add(antL, antR, tipL, tipR);
    }
  }

  return group;
}

function build3DTrophy(colorHex) {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.22,
    metalness: 0.85,
    roughness: 0.18,
  });

  // Kubok profili (LatheGeometry)
  const points = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.42, 0.0),
    new THREE.Vector2(0.38, 0.14),
    new THREE.Vector2(0.14, 0.24),
    new THREE.Vector2(0.12, 0.52),
    new THREE.Vector2(0.48, 0.86),
    new THREE.Vector2(0.54, 1.22),
    new THREE.Vector2(0.45, 1.22),
    new THREE.Vector2(0.36, 0.86),
    new THREE.Vector2(0.0, 0.72),
  ];
  const cupGeo = new THREE.LatheGeometry(points, 22);
  const cup = new THREE.Mesh(cupGeo, metalMat);
  group.add(cup);

  const handleGeo = new THREE.TorusGeometry(0.18, 0.04, 8, 16, Math.PI);
  const leftHandle = new THREE.Mesh(handleGeo, metalMat);
  leftHandle.position.set(-0.46, 0.98, 0);
  leftHandle.rotation.z = Math.PI / 2;

  const rightHandle = new THREE.Mesh(handleGeo, metalMat);
  rightHandle.position.set(0.46, 0.98, 0);
  rightHandle.rotation.z = -Math.PI / 2;

  group.add(leftHandle, rightHandle);
  return group;
}

class Host3DManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.supported = false;
    this.mode = "lobby"; // 'lobby' | 'countdown' | 'question' | 'reveal' | 'leaderboard' | 'podium'
    this.speedMultiplier = 1.0;
    this.targetSpeed = 1.0;
    this.lobbyEntries = new Map(); // id -> { group, player, dispose }
    this.podiumDisposable = [];
    this.confettiMesh = null;
    this.confettiData = [];
    this.confettiDummy = new THREE.Object3D();
    this.targetCamPos = new THREE.Vector3(0, 3.2, 13);
    this.targetLookAt = new THREE.Vector3(0, 0.4, 0);
    this.currentLookAt = new THREE.Vector3(0, 0.4, 0);
    this.clock = new THREE.Clock();

    try {
      this.initScene();
      this.supported = true;
      this.animate();
    } catch (_) {
      this.supported = false;
    }
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x1b0747, 0.024);

    this.camera = new THREE.PerspectiveCamera(
      52,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );
    this.camera.position.copy(this.targetCamPos);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    // İşıqlandırma
    const ambient = new THREE.AmbientLight(0xd8b4fe, 0.95);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(6, 12, 10);

    const pinkLight = new THREE.PointLight(0xff2a6d, 2.2, 35);
    pinkLight.position.set(-8, 4, 4);

    const cyanLight = new THREE.PointLight(0x00d2ff, 2.2, 35);
    cyanLight.position.set(8, 3, 5);

    this.scene.add(ambient, keyLight, pinkLight, cyanLight);

    // 1. Arxa Plan Neon Kahoot Fiqurları
    this.bgGroup = new THREE.Group();
    this.bgShapes = [];
    this.scene.add(this.bgGroup);
    this.buildNeonBackgroundShapes();

    // 2. Lobi Üzən Platformalar qrupu
    this.lobbyGroup = new THREE.Group();
    this.scene.add(this.lobbyGroup);

    // 3. Final Podium qrupu
    this.podiumGroup = new THREE.Group();
    this.podiumGroup.visible = false;
    this.scene.add(this.podiumGroup);

    // 4. 3D Konfeti InstancedMesh
    this.buildConfettiSystem();

    window.addEventListener("resize", () => {
      if (!this.supported) return;
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  buildNeonBackgroundShapes() {
    const shapeDefs = [
      { geo: new THREE.ConeGeometry(0.9, 1.4, 3), color: 0xe21b3c }, // Üçbucaq
      { geo: new THREE.OctahedronGeometry(0.85, 0), color: 0x1368ce }, // Romb
      { geo: new THREE.TorusGeometry(0.7, 0.2, 10, 24), color: 0xffc800 }, // Dairə
      { geo: new THREE.BoxGeometry(1.15, 1.15, 1.15), color: 0x26890c }, // Kvadrat
    ];

    const materials = shapeDefs.map(
      (d) =>
        new THREE.MeshStandardMaterial({
          color: d.color,
          emissive: d.color,
          emissiveIntensity: 0.65,
          roughness: 0.25,
          metalness: 0.35,
          transparent: true,
          opacity: 0.85,
        })
    );

    for (let i = 0; i < 20; i += 1) {
      const defIdx = i % shapeDefs.length;
      const mesh = new THREE.Mesh(shapeDefs[defIdx].geo, materials[defIdx]);

      const x = (Math.random() - 0.5) * 34;
      const y = (Math.random() - 0.5) * 18;
      const z = -6 - Math.random() * 16;

      mesh.position.set(x, y, z);
      const scale = 0.55 + Math.random() * 0.75;
      mesh.scale.setScalar(scale);

      this.bgGroup.add(mesh);
      this.bgShapes.push({
        mesh,
        baseX: x,
        baseY: y,
        rotSpeedX: (Math.random() - 0.5) * 0.9,
        rotSpeedY: (Math.random() - 0.5) * 1.1,
        floatPhase: Math.random() * Math.PI * 2,
        floatAmp: 0.4 + Math.random() * 0.6,
      });
    }
  }

  buildConfettiSystem() {
    const count = 260;
    const geo = new THREE.PlaneGeometry(0.2, 0.32);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    this.confettiMesh = new THREE.InstancedMesh(geo, mat, count);
    this.confettiMesh.visible = false;

    const colors = [
      new THREE.Color(0xe21b3c),
      new THREE.Color(0x1368ce),
      new THREE.Color(0xffc800),
      new THREE.Color(0x26890c),
      new THREE.Color(0xc084fc),
      new THREE.Color(0x00d2ff),
    ];

    for (let i = 0; i < count; i += 1) {
      this.confettiMesh.setColorAt(i, colors[i % colors.length]);
      this.confettiData.push({
        x: (Math.random() - 0.5) * 18,
        y: 3 + Math.random() * 14,
        z: (Math.random() - 0.5) * 14,
        vy: 2.2 + Math.random() * 2.8,
        rx: Math.random() * Math.PI * 2,
        ry: Math.random() * Math.PI * 2,
        vrx: (Math.random() - 0.5) * 5,
        vry: (Math.random() - 0.5) * 5,
      });
    }
    this.confettiMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.confettiMesh);
  }

  setMode(nextMode) {
    if (!this.supported) return;
    this.mode = nextMode;

    if (nextMode === "question") {
      this.targetSpeed = 3.6;
    } else if (nextMode === "countdown") {
      this.targetSpeed = 2.2;
    } else if (nextMode === "podium") {
      this.targetSpeed = 1.6;
    } else {
      this.targetSpeed = 1.0;
    }

    this.lobbyGroup.visible = nextMode === "lobby";
    this.podiumGroup.visible = nextMode === "podium";
    this.confettiMesh.visible = nextMode === "podium";

    if (nextMode !== "podium") {
      const count = this.lobbyEntries.size;
      const camZ = count > 24 ? 17.5 : count > 10 ? 15 : 13;
      this.targetCamPos.set(0, 2.8, camZ);
      this.targetLookAt.set(0, 0.2, 0);
    }
  }

  setLobbyPlayers(players) {
    if (!this.supported) return;

    const incomingIds = new Set(players.map((p) => p.id));

    for (const [id, entry] of this.lobbyEntries.entries()) {
      if (!incomingIds.has(id)) {
        this.lobbyGroup.remove(entry.group);
        entry.spriteRes.texture.dispose();
        entry.spriteRes.mat.dispose();
        this.lobbyEntries.delete(id);
      }
    }

    players.forEach((player, idx) => {
      let entry = this.lobbyEntries.get(player.id);
      if (!entry) {
        const group = new THREE.Group();

        const platMat = new THREE.MeshStandardMaterial({
          color: 0x31107a,
          emissive: 0x4c1d95,
          emissiveIntensity: 0.45,
          roughness: 0.3,
          metalness: 0.6,
        });
        const platform = new THREE.Mesh(SHARED_GEO.platform, platMat);

        const ringColor = new THREE.Color(player.color || "#ffc800");
        const ringMat = new THREE.MeshStandardMaterial({
          color: ringColor,
          emissive: ringColor,
          emissiveIntensity: 0.8,
        });
        const ring = new THREE.Mesh(SHARED_GEO.platformRing, ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.08;

        const avatar = build3DAvatarMesh(player.avatarId || "robot");
        avatar.position.y = 0.11;

        const spriteRes = makeNameSprite(`${player.icon || ""} ${player.name}`, player.color);
        spriteRes.sprite.position.set(0, 1.72, 0);

        group.add(platform, ring, avatar, spriteRes.sprite);
        this.lobbyGroup.add(group);

        entry = {
          group,
          avatar,
          spriteRes,
          phase: idx * 0.65,
          basePos: new THREE.Vector3(),
        };
        this.lobbyEntries.set(player.id, entry);
      }

      // Üzən platformaların səhnədə paylanması (50+ oyunçu üçün)
      const total = players.length;
      const cols = Math.min(8, Math.max(3, Math.ceil(Math.sqrt(total * 1.8))));
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const totalRows = Math.ceil(total / cols);

      const spacingX = total > 24 ? 2.45 : 2.8;
      const spacingZ = 2.6;
      const x = (col - (cols - 1) / 2) * spacingX;
      const z = (row - (totalRows - 1) / 2) * spacingZ * 0.85;
      const y = -0.8 + Math.sin(col * 0.7) * 0.35 + (totalRows - row) * 0.22;

      entry.basePos.set(x, y, z);
    });

    if (this.mode === "lobby") {
      const count = players.length;
      const camZ = count > 24 ? 18 : count > 10 ? 15.5 : 13;
      this.targetCamPos.set(0, 3.0, camZ);
    }
  }

  clearPodium() {
    while (this.podiumGroup.children.length > 0) {
      this.podiumGroup.remove(this.podiumGroup.children[0]);
    }
    for (const res of this.podiumDisposable) {
      res.texture?.dispose();
      res.mat?.dispose();
    }
    this.podiumDisposable = [];
  }

  setPodium(podiumPlayers) {
    if (!this.supported) return;
    this.clearPodium();

    const slots = [
      { player: podiumPlayers[1] || null, x: -3.2, h: 2.2, color: 0xcbd5e1, medal: "🥈", border: "#cbd5e1" },
      { player: podiumPlayers[0] || null, x: 0.0, h: 3.3, color: 0xfbbf24, medal: "🥇", border: "#fbbf24" },
      { player: podiumPlayers[2] || null, x: 3.2, h: 1.55, color: 0xd97706, medal: "🥉", border: "#fb923c" },
    ];

    // Döşəmə halqası
    const floorGeo = new THREE.CylinderGeometry(6.8, 7.2, 0.25, 36);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x250a63,
      emissive: 0x3b0f82,
      emissiveIntensity: 0.35,
      metalness: 0.5,
      roughness: 0.3,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.15;
    this.podiumGroup.add(floor);

    slots.forEach((slot) => {
      const pedGeo = new THREE.BoxGeometry(2.3, slot.h, 2.3);
      const pedMat = new THREE.MeshStandardMaterial({
        color: slot.color,
        emissive: slot.color,
        emissiveIntensity: 0.2,
        metalness: 0.6,
        roughness: 0.25,
      });
      const ped = new THREE.Mesh(pedGeo, pedMat);
      ped.position.set(slot.x, slot.h / 2, 0);
      this.podiumGroup.add(ped);

      // 3D Kubok
      const trophy = build3DTrophy(slot.color);
      trophy.scale.setScalar(0.85);
      trophy.position.set(slot.x + 0.52, slot.h, 0.2);
      trophy.userData.isTrophy = true;
      this.podiumGroup.add(trophy);

      if (slot.player) {
        const avatar = build3DAvatarMesh(slot.player.avatarId || "robot");
        avatar.scale.setScalar(1.15);
        avatar.position.set(slot.x - 0.45, slot.h, 0.15);
        avatar.userData.isPodiumAvatar = true;
        this.podiumGroup.add(avatar);

        const label = `${slot.medal} ${slot.player.name} • ${slot.player.score} xal`;
        const spriteRes = makeNameSprite(label, slot.border);
        spriteRes.sprite.scale.set(3.1, 0.78, 1);
        spriteRes.sprite.position.set(slot.x, slot.h + 1.95, 0);
        this.podiumGroup.add(spriteRes.sprite);
        this.podiumDisposable.push(spriteRes);
      }
    });

    this.setMode("podium");
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    this.speedMultiplier += (this.targetSpeed - this.speedMultiplier) * Math.min(1, dt * 4);

    // 1. Arxa Plan Neon Fiqurların fırlanması
    for (const item of this.bgShapes) {
      item.mesh.rotation.x += item.rotSpeedX * dt * this.speedMultiplier;
      item.mesh.rotation.y += item.rotSpeedY * dt * this.speedMultiplier;
      item.mesh.position.y =
        item.baseY + Math.sin(elapsed * this.speedMultiplier + item.floatPhase) * item.floatAmp;
    }

    // 2. Lobidəki üzən platformalar və avatarlar
    if (this.lobbyGroup.visible) {
      for (const entry of this.lobbyEntries.values()) {
        entry.group.position.x += (entry.basePos.x - entry.group.position.x) * Math.min(1, dt * 6);
        entry.group.position.z += (entry.basePos.z - entry.group.position.z) * Math.min(1, dt * 6);
        const bob = Math.sin(elapsed * 2.1 + entry.phase) * 0.18;
        entry.group.position.y +=
          (entry.basePos.y + bob - entry.group.position.y) * Math.min(1, dt * 6);
        entry.avatar.rotation.y = Math.sin(elapsed * 1.2 + entry.phase) * 0.35;
      }
    }

    // 3. Final Podium kamera orbiti + kubok fırlanması + 3D konfeti yağışı
    if (this.mode === "podium") {
      const orbitAngle = elapsed * 0.42;
      const radius = 10.2;
      this.camera.position.set(
        Math.sin(orbitAngle) * radius,
        3.8 + Math.sin(elapsed * 0.8) * 0.6,
        Math.cos(orbitAngle) * radius
      );
      this.camera.lookAt(0, 2.0, 0);

      for (const child of this.podiumGroup.children) {
        if (child.userData.isTrophy) {
          child.rotation.y += dt * 1.4;
        } else if (child.userData.isPodiumAvatar) {
          child.rotation.y = Math.sin(elapsed * 2.2) * 0.4;
        }
      }

      if (this.confettiMesh && this.confettiMesh.visible) {
        const dummy = this.confettiDummy;
        for (let i = 0; i < this.confettiData.length; i += 1) {
          const c = this.confettiData[i];
          c.y -= c.vy * dt;
          c.rx += c.vrx * dt;
          c.ry += c.vry * dt;
          if (c.y < -1) {
            c.y = 12 + Math.random() * 4;
            c.x = (Math.random() - 0.5) * 16;
            c.z = (Math.random() - 0.5) * 14;
          }
          dummy.position.set(c.x, c.y, c.z);
          dummy.rotation.set(c.rx, c.ry, 0);
          dummy.updateMatrix();
          this.confettiMesh.setMatrixAt(i, dummy.matrix);
        }
        this.confettiMesh.instanceMatrix.needsUpdate = true;
      }
    } else {
      this.camera.position.lerp(this.targetCamPos, Math.min(1, dt * 4));
      this.currentLookAt.lerp(this.targetLookAt, Math.min(1, dt * 4));
      this.camera.lookAt(this.currentLookAt);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

const canvas = document.getElementById("host3dCanvas");
window.Host3D = canvas ? new Host3DManager(canvas) : null;
