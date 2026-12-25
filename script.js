(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const W = 1200;
  const H = 720;
  const TAU = Math.PI * 2;
  const ui = [];
  const particles = [];
  const geysers = [{ x: 405, height: 0, cooldown: 4.5 }, { x: 1060, height: 0, cooldown: 8 }];
  const bestKey = "geyserChronographBest";
  const soundKey = "geyserChronographSound";
  let state = "menu";
  let level = 1;
  let score = 0;
  let levelStartScore = 0;
  let best = readBestScore();
  let relays = [];
  let selected = 0;
  let selectedHand = 0;
  let splitArmed = false;
  let elapsed = 0;
  let remaining = 120;
  let masterAngle = 0;
  let phaseClock = 0;
  let phase = "EXPANSION";
  let shake = 0;
  let flash = 0;
  let transition = 0;
  let notice = "";
  let noticeTimer = 0;
  let lastTime = 0;
  let totalTime = 0;
  let completedLevel = 0;
  let soundOn = readSoundSetting();
  let audioContext = null;
  let pointer = { x: 0, y: 0 };

  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const wrapAngle = (n) => ((n % TAU) + TAU) % TAU;
  const angleDistance = (a, b) => Math.abs(((a - b + Math.PI) % TAU + TAU) % TAU - Math.PI);
  const rand = (min, max) => min + Math.random() * (max - min);
  const formatScore = (value) => String(Math.max(0, Math.floor(value))).padStart(5, "0");

  function readBestScore() {
    try {
      const saved = Number(localStorage.getItem(bestKey));
      return Number.isSafeInteger(saved) && saved > 0 ? saved : 0;
    } catch (error) {
      console.warn("Best-score storage is unavailable; the score will be kept for this session only.", error);
      return 0;
    }
  }

  function readSoundSetting() {
    try {
      return localStorage.getItem(soundKey) === "on";
    } catch (error) {
      console.warn("Sound preference storage is unavailable.", error);
      return false;
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.width * (H / W) * dpr);
    ctx.setTransform(canvas.width / W, 0, 0, canvas.width / W, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === "playing") state = "paused";
  });

  function roundedRect(x, y, w, h, r, fill, stroke, lineWidth = 1) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = lineWidth; ctx.strokeStyle = stroke; ctx.stroke(); }
  }

  function text(str, x, y, size, color, align = "left", weight = 500, font = "Outfit, Segoe UI, sans-serif") {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillText(str, x, y);
  }

  function button(label, x, y, w, h, action, primary = false, hint = "") {
    const hovered = pointer.x >= x && pointer.x <= x + w && pointer.y >= y && pointer.y <= y + h;
    const fill = primary ? (hovered ? "#c0ffcf" : "#a4f5c2") : (hovered ? "rgba(172,236,198,.16)" : "rgba(172,236,198,.08)");
    roundedRect(x, y, w, h, 11, fill, primary ? null : "rgba(194,242,208,.26)");
    text(label, x + w / 2, y + h / 2 - (hint ? 6 : 0), 15, primary ? "#15352b" : "#dbf4e2", "center", 700);
    if (hint) text(hint, x + w / 2, y + h / 2 + 11, 9, primary ? "#37634d" : "#96b6a3", "center", 500, "DM Mono, Consolas, monospace");
    ui.push({ x, y, w, h, action });
  }

  function machine(cx, cy, radius, angle, opts = {}) {
    const { selected: active = false, synced = false, master = false, label = "" } = opts;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.shadowColor = synced ? "rgba(122,255,173,.65)" : active ? "rgba(255,201,111,.35)" : "rgba(0,0,0,.35)";
    ctx.shadowBlur = synced ? 25 : active ? 17 : 10;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 8, 0, TAU);
    ctx.fillStyle = synced ? "#4ac784" : "#263e3c";
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 4, 0, TAU);
    ctx.strokeStyle = active ? "#ffd27d" : synced ? "#a4f5c2" : "#607c70";
    ctx.lineWidth = active ? 3 : 2;
    ctx.stroke();
    const face = ctx.createRadialGradient(-radius * .3, -radius * .35, 2, 0, 0, radius);
    face.addColorStop(0, "#385953");
    face.addColorStop(1, "#1a302f");
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.fillStyle = face;
    ctx.fill();
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (radius - 7), Math.sin(a) * (radius - 7));
      ctx.lineTo(Math.cos(a) * (radius - 13), Math.sin(a) * (radius - 13));
      ctx.strokeStyle = i % 3 === 0 ? "#b3d5ba" : "#78978a";
      ctx.lineWidth = i % 3 === 0 ? 2 : 1;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, TAU);
    ctx.fillStyle = "#d1e8cd";
    ctx.fill();
    const handAngle = angle - Math.PI / 2;
    ctx.save();
    ctx.rotate(handAngle);
    ctx.beginPath();
    ctx.moveTo(-2, 5);
    ctx.lineTo(-2, -radius * .73);
    ctx.lineTo(0, -radius * .88);
    ctx.lineTo(2, -radius * .73);
    ctx.lineTo(2, 5);
    ctx.closePath();
    ctx.fillStyle = master ? "#ffd278" : synced || (active && opts.split && opts.activeHand === 0) ? "#a4f5c2" : "#f4b886";
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 11;
    ctx.fill();
    ctx.restore();
    if (opts.split && Number.isFinite(opts.splitAngle) && !synced) {
      ctx.save();
      ctx.rotate(opts.splitAngle - Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, 4); ctx.lineTo(0, -radius * .78);
      ctx.strokeStyle = opts.activeHand === 1 ? "#a4f5c2" : "rgba(164,245,194,.55)";
      ctx.lineWidth = opts.activeHand === 1 ? 3 : 2;
      ctx.shadowColor = "#a4f5c2";
      ctx.shadowBlur = opts.activeHand === 1 ? 10 : 0;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.restore();
    }
    if (synced) {
      ctx.beginPath(); ctx.arc(0, 0, radius + 13, -Math.PI / 2, -Math.PI / 2 + (totalTime % 1) * TAU);
      ctx.strokeStyle = "#9effba"; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
    if (label) {
      text(label, cx, cy + radius + 25, 12, active ? "#ffe0a2" : "#c8d9c8", "center", 700, "DM Mono, Consolas, monospace");
      if (synced) text("LOCKED", cx, cy + radius + 41, 9, "#a4f5c2", "center", 500, "DM Mono, Consolas, monospace");
      else if (active) text("← TUNE →", cx, cy + radius + 41, 9, "#e5bf84", "center", 500, "DM Mono, Consolas, monospace");
    }
  }

  function drawBackground() {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#243f41"); sky.addColorStop(.52, "#446b61"); sky.addColorStop(1, "#8c8061");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const sun = ctx.createRadialGradient(810, 150, 8, 810, 150, 240);
    sun.addColorStop(0, "rgba(255,219,146,.37)"); sun.addColorStop(1, "rgba(255,219,146,0)");
    ctx.fillStyle = sun; ctx.fillRect(540, 0, 540, 400);
    ctx.fillStyle = "#334f4d";
    ctx.beginPath(); ctx.moveTo(0, 280); ctx.lineTo(95, 160); ctx.lineTo(191, 260); ctx.lineTo(300, 124); ctx.lineTo(439, 280); ctx.lineTo(565, 170); ctx.lineTo(726, 297); ctx.lineTo(882, 134); ctx.lineTo(1040, 286); ctx.lineTo(1144, 167); ctx.lineTo(1200, 226); ctx.lineTo(1200, 440); ctx.lineTo(0, 440); ctx.fill();
    ctx.fillStyle = "rgba(143,169,134,.38)";
    ctx.beginPath(); ctx.moveTo(0, 330); ctx.lineTo(145, 245); ctx.lineTo(269, 342); ctx.lineTo(431, 225); ctx.lineTo(577, 342); ctx.lineTo(740, 238); ctx.lineTo(889, 357); ctx.lineTo(1030, 241); ctx.lineTo(1200, 340); ctx.lineTo(1200, 490); ctx.lineTo(0, 490); ctx.fill();
    ctx.fillStyle = "#4d6658"; ctx.fillRect(0, 405, W, 315);
    ctx.fillStyle = "#273f39";
    ctx.beginPath(); ctx.moveTo(0, 475); ctx.quadraticCurveTo(180, 445, 320, 497); ctx.quadraticCurveTo(515, 535, 690, 474); ctx.quadraticCurveTo(900, 420, 1200, 490); ctx.lineTo(1200, 720); ctx.lineTo(0, 720); ctx.fill();
    const pool = ctx.createLinearGradient(0, 475, 0, 690);
    pool.addColorStop(0, "rgba(60,147,133,.77)"); pool.addColorStop(1, "rgba(32,95,94,.96)");
    ctx.fillStyle = pool;
    ctx.beginPath(); ctx.moveTo(0, 515); ctx.quadraticCurveTo(170, 492, 327, 534); ctx.quadraticCurveTo(520, 577, 690, 516); ctx.quadraticCurveTo(930, 455, 1200, 526); ctx.lineTo(1200, 688); ctx.quadraticCurveTo(948, 655, 754, 690); ctx.quadraticCurveTo(480, 727, 245, 679); ctx.quadraticCurveTo(96, 645, 0, 683); ctx.fill();
    ctx.globalAlpha = .3;
    for (let i = 0; i < 8; i++) {
      const x = (i * 181 + totalTime * 14) % 1260 - 20;
      ctx.beginPath(); ctx.ellipse(x, 563 + Math.sin(totalTime + i) * 9, 36, 3, 0, 0, TAU);
      ctx.strokeStyle = "#a3f4d6"; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const g of geysers) drawGeyser(g);
    for (const p of particles) {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.life / p.max), 0, TAU);
      ctx.fillStyle = `rgba(227,255,240,${clamp(p.life / p.max, 0, .48)})`; ctx.fill();
    }
    ctx.fillStyle = "rgba(15,35,32,.56)"; ctx.fillRect(0, 0, W, 92);
    const bottomFade = ctx.createLinearGradient(0, 605, 0, H);
    bottomFade.addColorStop(0, "rgba(10,26,27,0)"); bottomFade.addColorStop(1, "rgba(9,24,25,.75)");
    ctx.fillStyle = bottomFade; ctx.fillRect(0, 600, W, 120);
  }

  function drawGeyser(g) {
    const h = g.height;
    ctx.save();
    ctx.fillStyle = "#243a35";
    ctx.beginPath(); ctx.ellipse(g.x, 513, 44, 13, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(g.x, 511, 24, 6, 0, 0, TAU); ctx.fillStyle = "#85dec4"; ctx.fill();
    if (level === 2 && state === "playing" && g.cooldown <= 2 && h < 20) {
      const warning = .5 + .5 * Math.sin(totalTime * 12);
      ctx.beginPath(); ctx.ellipse(g.x, 511, 34 + warning * 7, 10 + warning * 3, 0, 0, TAU);
      ctx.strokeStyle = `rgba(255,195,112,${.35 + warning * .5})`; ctx.lineWidth = 2; ctx.stroke();
      text("!", g.x, 479, 15, `rgba(255,212,137,${.65 + warning * .35})`, "center", 800);
    }
    if (h > 2) {
      const plume = ctx.createLinearGradient(g.x, 510 - h, g.x, 515);
      plume.addColorStop(0, "rgba(255,255,255,.03)"); plume.addColorStop(.45, "rgba(231,255,239,.67)"); plume.addColorStop(1, "rgba(163,239,210,.25)");
      ctx.fillStyle = plume;
      ctx.beginPath();
      ctx.moveTo(g.x - 12, 513);
      ctx.bezierCurveTo(g.x - 24, 513 - h * .25, g.x - 4, 513 - h * .72, g.x - 14, 513 - h);
      ctx.quadraticCurveTo(g.x, 503 - h, g.x + 14, 513 - h);
      ctx.bezierCurveTo(g.x + 2, 513 - h * .55, g.x + 24, 513 - h * .27, g.x + 12, 513);
      ctx.closePath(); ctx.fill();
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.arc(g.x + Math.sin(totalTime * 3 + i) * (15 + i * 5), 497 - h * .8 - i * 11, 12 + i * 3, 0, TAU);
        ctx.fillStyle = `rgba(237,255,244,${.11 + i * .025})`; ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawHUD() {
    text("FIELD STATION 07", 28, 29, 10, "#9cb9a6", "left", 500, "DM Mono, Consolas, monospace");
    text(`LEVEL 0${level}  /  ${level === 1 ? "TRAINING GROUNDS" : "FUMAROLE RIDGE"}`, 28, 58, 18, "#ecf4dc", "left", 700);
    text("SCORE", 470, 26, 9, "#a7bdb0", "center", 500, "DM Mono, Consolas, monospace");
    text(formatScore(score), 470, 53, 22, "#f5d58b", "center", 700, "DM Mono, Consolas, monospace");
    text("MASTER BEAT", 625, 26, 9, "#a7bdb0", "center", 500, "DM Mono, Consolas, monospace");
    text(`${Math.round(wrapAngle(masterAngle) / TAU * 360)}°`, 625, 53, 20, "#ffd278", "center", 700, "DM Mono, Consolas, monospace");
    const urgent = remaining < 20;
    const urgency = .55 + .45 * Math.sin(totalTime * 8);
    text(level === 2 ? `PRESSURE ${Math.ceil(remaining)}s` : `TIME ${Math.ceil(remaining)}s`, 1010, 28, 11, urgent ? `rgba(255,116,94,${urgency})` : "#e4ece0", "center", 600, "DM Mono, Consolas, monospace");
    roundedRect(905, 42, 212, 7, 4, "rgba(8,24,23,.7)");
    roundedRect(905, 42, 212 * clamp(remaining / (level === 1 ? 120 : 90), 0, 1), 7, 4, urgent ? `rgba(255,116,94,${urgency})` : "#9bedb7");
    text(phase, 1012, 66, 10, phase === "EXPANSION" ? "#ffcc7c" : "#91dcf1", "center", 700, "DM Mono, Consolas, monospace");
    const phaseDuration = level === 1 ? 8 : 5;
    const phaseProgress = clamp(phaseClock / phaseDuration, 0, 1);
    roundedRect(962, 78, 100, 4, 2, "rgba(8,24,23,.7)");
    roundedRect(962, 78, 100 * phaseProgress, 2, 1, phase === "EXPANSION" ? "#ffcc7c" : "#91dcf1");
    text(`BEST ${formatScore(best)}`, 1154, 28, 9, "#9cb9a6", "right", 500, "DM Mono, Consolas, monospace");
    text(`${relays.filter(r => r.synced).length} / ${relays.length} RELAYS LOCKED`, 1154, 58, 10, "#c8e5ce", "right", 600, "DM Mono, Consolas, monospace");
    button("Ⅱ", 1141, 71, 37, 27, "pause", false);
  }

  function drawGame() {
    drawBackground();
    drawHUD();
    if (level === 2) {
      roundedRect(488, 194, 499, 137, 20, "rgba(181,226,188,.045)", "rgba(205,241,207,.18)");
      roundedRect(488, 388, 499, 137, 20, "rgba(150,205,202,.045)", "rgba(164,224,225,.18)");
      text("NORTH LANE", 965, 207, 9, "#c2d8be", "right", 500, "DM Mono, Consolas, monospace");
      text("SOUTH LANE", 965, 401, 9, "#b4d7d2", "right", 500, "DM Mono, Consolas, monospace");
    }
    const masterPos = { x: 205, y: 354 };
    machine(masterPos.x, masterPos.y, 72, masterAngle, { master: true });
    text("MASTER", masterPos.x, 447, 12, "#ffd989", "center", 700, "DM Mono, Consolas, monospace");
    text("GEYSER HEARTBEAT", masterPos.x, 465, 9, "#d5d9bb", "center", 500, "DM Mono, Consolas, monospace");
    ctx.strokeStyle = "rgba(255,214,129,.2)";
    ctx.setLineDash([6, 8]); ctx.lineWidth = 1;
    for (const relay of relays) {
      ctx.beginPath(); ctx.moveTo(masterPos.x + 78, masterPos.y); ctx.lineTo(relay.x - 73, relay.y); ctx.stroke();
      ctx.beginPath(); ctx.arc((masterPos.x + relay.x) / 2, (masterPos.y + relay.y) / 2, 3, 0, TAU);
      ctx.fillStyle = "#f3ce88"; ctx.fill();
    }
    ctx.setLineDash([]);
    relays.forEach((relay, i) => {
      const relAngle = wrapAngle(relay.angle);
      const primaryDelta = angleDistance(relAngle, masterAngle);
      const splitDelta = relay.splitAngle === null ? 0 : angleDistance(relay.splitAngle, masterAngle);
      const delta = Math.max(primaryDelta, splitDelta);
      const near = !relay.synced && delta < (level === 1 ? .55 : .4);
      machine(relay.x, relay.y, level === 1 ? 55 : 49, relAngle, {
        selected: i === selected, synced: relay.synced, label: relay.label,
        split: i === selected && splitArmed,
        splitAngle: relay.splitAngle,
        activeHand: selectedHand
      });
      if (i === selected && !relay.synced) {
        roundedRect(relay.x - 54, relay.y - 91, 108, 6, 3, "rgba(13,31,29,.7)");
        roundedRect(relay.x - 54, relay.y - 91, 108 * clamp(1 - primaryDelta / Math.PI, 0, 1), 6, 3, primaryDelta < .4 ? "#a4f5c2" : "#f3b77f");
        if (splitArmed) {
          roundedRect(relay.x - 54, relay.y - 82, 108, 4, 2, "rgba(13,31,29,.7)");
          roundedRect(relay.x - 54, relay.y - 82, 108 * clamp(1 - splitDelta / Math.PI, 0, 1), 4, 2, splitDelta < .4 ? "#a4f5c2" : "#97d9e8");
        }
      }
    });
    const active = relays[selected];
    if (active) {
      roundedRect(26, 508, 310, 83, 13, "rgba(10,30,29,.75)", "rgba(190,229,199,.16)");
      text("SELECTED RELAY", 43, 528, 9, "#9fbaaa", "left", 500, "DM Mono, Consolas, monospace");
      text(active.label, 43, 552, 16, active.synced ? "#a4f5c2" : "#f4e8d0", "left", 700);
      text(active.synced ? "SIGNAL STABLE — NICE WORK!" : splitArmed ? `HAND ${selectedHand + 1} ACTIVE • TAB SWITCH • SPACE LOCK` : "TUNE PHASE, THEN SPLIT & LOCK", 43, 575, 9, active.synced ? "#a4f5c2" : "#c7d1b8", "left", 500, "DM Mono, Consolas, monospace");
    }
    roundedRect(388, 624, 419, 58, 13, "rgba(9,27,27,.82)", "rgba(190,229,199,.13)");
    text("↑ / CLICK SELECT", 489, 643, 9, "#a9c5b2", "center", 500, "DM Mono, Consolas, monospace");
    text("TUNE", 489, 662, 11, "#e7eee0", "center", 600, "DM Mono, Consolas, monospace");
    button("←", 402, 643, 35, 29, "tune-left", false);
    button("→", 541, 643, 35, 29, "tune-right", false);
    text(splitArmed ? "TAB / SPACE" : "SPACE", 684, 643, 9, "#a9c5b2", "center", 500, "DM Mono, Consolas, monospace");
    button("TAB", 590, 643, 47, 29, "switch-hand", false);
    text(splitArmed ? "LOCK IT!" : "SPLIT HAND", 684, 662, 11, splitArmed ? "#a4f5c2" : "#f6d58e", "center", 700, "DM Mono, Consolas, monospace");
    button(splitArmed ? "LOCK RELAY" : "SPLIT HAND", 841, 628, 145, 47, "activate", true);
    button("PAUSE  [ESC]", 1001, 628, 177, 47, "pause", false);
    text(notice, W / 2, 609, 13, notice.includes("PERFECT") || notice.includes("LOCKED") ? "#a4f5c2" : "#ffc58a", "center", 700);
  }

  function drawMenu() {
    drawBackground();
    ctx.fillStyle = "rgba(8,24,24,.55)"; ctx.fillRect(0, 0, W, H);
    roundedRect(240, 122, 720, 456, 24, "rgba(12,31,30,.83)", "rgba(198,240,208,.2)");
    text("FIELD NOTE  •  BASIN 07", 600, 174, 11, "#a7c7b1", "center", 500, "DM Mono, Consolas, monospace");
    text("GEYSER", 600, 235, 60, "#eff5dc", "center", 800);
    text("CHRONOGRAPH", 600, 294, 51, "#a4f5c2", "center", 800);
    text("Tune the relays. Catch the beat. Keep the basin calm.", 600, 343, 16, "#c6d9c7", "center", 400);
    text(`BEST SCORE  ${formatScore(best)}`, 600, 378, 10, "#edcf91", "center", 500, "DM Mono, Consolas, monospace");
    button("START TRAINING", 365, 416, 215, 58, "level1", true, "LEVEL 01 • EASY");
    button("ADVANCED RUN", 620, 416, 215, 58, "level2", false, "LEVEL 02 • HARD");
    button("HOW TO PLAY", 443, 493, 150, 43, "how", false);
    button(soundOn ? "SOUND: ON" : "SOUND: OFF", 607, 493, 150, 43, "sound", false);
    text("← / → TUNE     SPACE SPLIT + LOCK     ↑ SELECT     ESC PAUSE", 600, 557, 9, "#a8bcae", "center", 500, "DM Mono, Consolas, monospace");
  }

  function drawHow() {
    drawBackground();
    ctx.fillStyle = "rgba(8,24,24,.64)"; ctx.fillRect(0, 0, W, H);
    roundedRect(255, 108, 690, 500, 22, "rgba(12,31,30,.92)", "rgba(198,240,208,.2)");
    text("FIELD MANUAL", 600, 151, 11, "#a4f5c2", "center", 500, "DM Mono, Consolas, monospace");
    text("READ THE BEAT", 600, 194, 31, "#eff5dc", "center", 800);
    const lines = [
      ["01", "SELECT A RELAY", "↑ cycles targets; click a dial to select it."],
      ["02", "TUNE THE PHASE", "Use ← / → or the on-screen arrows to match the master."],
      ["03", "SPLIT, THEN LOCK", "Split with SPACE; tune both hands, switch with TAB, then lock."],
      ["04", "WATCH THE BASIN", "Expansion speeds the beat. Level 2 pressure is a countdown."]
    ];
    lines.forEach((line, i) => {
      const y = 247 + i * 69;
      roundedRect(311, y - 17, 43, 36, 10, "rgba(164,245,194,.1)", "rgba(164,245,194,.22)");
      text(line[0], 333, y + 1, 12, "#a4f5c2", "center", 700, "DM Mono, Consolas, monospace");
      text(line[1], 374, y - 7, 12, "#f5db9d", "left", 700);
      text(line[2], 374, y + 14, 12, "#bfd0c2", "left", 400);
    });
    text("Correct lock: +100   •   Perfect: +200 bonus   •   Miss: −25", 600, 534, 11, "#d5ddc8", "center", 500);
    button("BACK TO MENU", 485, 557, 230, 40, "menu", true);
  }

  function drawOverlay(title, subtitle, actions) {
    ctx.fillStyle = "rgba(5,17,18,.75)"; ctx.fillRect(0, 0, W, H);
    roundedRect(350, 190, 500, 340, 23, "rgba(17,41,38,.96)", "rgba(192,239,205,.24)");
    text(title, 600, 252, 34, "#eff5dc", "center", 800);
    text(subtitle, 600, 300, 13, "#b8cebd", "center", 400);
    if (state === "complete") {
      text(`FINAL SCORE  ${formatScore(score)}`, 600, 348, 18, "#f5d58b", "center", 700, "DM Mono, Consolas, monospace");
      text("ALL RELAYS IN PERFECT HARMONY", 600, 379, 10, "#a4f5c2", "center", 500, "DM Mono, Consolas, monospace");
    }
    actions.forEach((a, i) => button(a.label, 391 + i * (actions.length === 1 ? 0 : 213), 426, actions.length === 1 ? 418 : 195, 56, a.action, i === 0));
  }

  function render() {
    ui.length = 0;
    ctx.setTransform(canvas.width / W, 0, 0, canvas.width / W, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (shake > 0) ctx.translate(rand(-shake, shake), rand(-shake * .4, shake * .4));
    if (state === "menu") drawMenu();
    else if (state === "how") drawHow();
    else if (["playing", "paused", "complete", "gameover"].includes(state)) {
      drawGame();
      if (flash > 0) {
        ctx.fillStyle = `rgba(190,255,209,${flash * .34})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (state === "paused") drawOverlay("PAUSED", "Take a breath. The geysers can wait.", [{ label: "RESUME", action: "resume" }, { label: "RESTART", action: "restart" }]);
      if (state === "complete") drawOverlay("BASIN STABLE!", completedLevel === 1 ? "Training complete. Ready for the ridge?" : "You synchronized every relay!", completedLevel === 1
        ? [{ label: "NEXT: ADVANCED", action: "next-level" }, { label: "REPLAY", action: "restart" }]
        : [{ label: "PLAY AGAIN", action: "restart" }, { label: "MAIN MENU", action: "menu" }]);
      if (state === "gameover") drawOverlay("PRESSURE CRITICAL", `The eruption won this round. Final score: ${score}`, [{ label: "RETRY LEVEL", action: "restart" }, { label: "MAIN MENU", action: "menu" }]);
    }
    if (transition > 0) {
      ctx.fillStyle = `rgba(6,18,19,${transition})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  function initializeLevel(which, restarting = false) {
    if (restarting) score = levelStartScore;
    else levelStartScore = score;
    level = which;
    state = "playing";
    transition = 1;
    elapsed = 0;
    remaining = which === 1 ? 120 : 90;
    masterAngle = 0;
    phaseClock = 0;
    phase = "EXPANSION";
    selected = 0;
    selectedHand = 0;
    splitArmed = false;
    notice = which === 1
      ? "TRAINING 1/2: TUNE RELAY A, THEN SPLIT AND MATCH BOTH HANDS."
      : "CHALLENGE: FOUR RELAYS, TEMPERATURE SHIFTS, 90-SECOND PRESSURE.";
    noticeTimer = 5;
    geysers.forEach((g, i) => { g.height = 0; g.cooldown = 5 + i * 4 + Math.random() * 4; });
    relays = which === 1
      ? [
          { label: "RELAY A", x: 630, y: 350, angle: rand(0, TAU), splitAngle: null, speed: 1.35, synced: false },
          { label: "RELAY B", x: 930, y: 350, angle: rand(0, TAU), splitAngle: null, speed: 1.68, synced: false }
        ]
      : [
          { label: "NORTH A", x: 570, y: 264, angle: rand(0, TAU), splitAngle: null, speed: 2.36, synced: false },
          { label: "NORTH B", x: 910, y: 264, angle: rand(0, TAU), splitAngle: null, speed: 2.69, synced: false },
          { label: "SOUTH A", x: 570, y: 457, angle: rand(0, TAU), splitAngle: null, speed: 2.12, synced: false },
          { label: "SOUTH B", x: 910, y: 457, angle: rand(0, TAU), splitAngle: null, speed: 2.52, synced: false }
        ];
    masterSpeed = which === 1 ? 1.62 : 2.55;
    playTone(480, .1);
  }

  let masterSpeed = 1.62;

  function activate() {
    if (state !== "playing") return;
    const relay = relays[selected];
    if (!relay || relay.synced) { showNotice("THAT RELAY IS ALREADY LOCKED."); splitArmed = false; return; }
    if (!splitArmed) {
      relay.splitAngle = wrapAngle(relay.angle + .18);
      splitArmed = true;
      selectedHand = 1;
      showNotice("HAND SPLIT — TAB TO SWITCH HANDS, SPACE TO LOCK.");
      return;
    }
    const primaryError = angleDistance(relay.angle, masterAngle);
    const splitError = angleDistance(relay.splitAngle, masterAngle);
    const error = Math.max(primaryError, splitError);
    const tolerance = level === 1 ? .38 : .27;
    if (error <= tolerance) {
      relay.synced = true;
      relay.splitAngle = null;
      splitArmed = false;
      selectedHand = 0;
      score += 100;
      if (error <= tolerance * .38) {
        score += 200;
        showNotice("PERFECT SYNCHRONIZATION! +300");
        playTone(880, .22);
      } else {
        showNotice("RELAY LOCKED! +100");
        playTone(680, .18);
      }
      flash = .23;
      const next = relays.findIndex(r => !r.synced);
      if (next < 0) {
        score += 500;
        completedLevel = level;
        state = "complete";
        updateBest();
      } else selected = next;
    } else {
      score = Math.max(0, score - 25);
      showNotice(`OFF BEAT — ${Math.round(error * 180 / Math.PI)}° OUT. −25`);
      shake = Math.max(shake, 5);
      playTone(180, .12);
      spawnSteam(300 + Math.random() * 500, 450, 13);
    }
  }

  function updateBest() {
    if (score > best) {
      best = score;
      try {
        localStorage.setItem(bestKey, String(best));
      } catch (error) {
        console.warn("Could not save the best score to local storage.", error);
      }
    }
  }

  function showNotice(message) { notice = message; noticeTimer = 2.2; }

  function cancelSplit() {
    if (relays[selected] && !relays[selected].synced) relays[selected].splitAngle = null;
    splitArmed = false;
    selectedHand = 0;
  }

  function playTone(frequency, duration) {
    if (!soundOn) return;
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioContext.createOscillator();
      const gain = audioContext.createGain();
      osc.frequency.value = frequency;
      osc.type = "sine";
      gain.gain.setValueAtTime(.035, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration);
      osc.connect(gain); gain.connect(audioContext.destination);
      osc.start(); osc.stop(audioContext.currentTime + duration);
    } catch (error) {
      console.warn("Audio feedback could not be started.", error);
    }
  }

  function spawnSteam(x, y, count) {
    if (particles.length > 160) particles.splice(0, particles.length - 160);
    for (let i = 0; i < count; i++) particles.push({ x, y, vx: rand(-34, 34), vy: rand(-70, -18), life: rand(.65, 1.5), max: 1.5, size: rand(4, 12) });
  }

  function update(dt) {
    totalTime += dt;
    if (state === "playing") {
      elapsed += dt;
      remaining -= dt;
      phaseClock += dt;
      if (phaseClock > (level === 1 ? 8 : 5)) {
        phaseClock = 0;
        phase = phase === "EXPANSION" ? "CONTRACTION" : "EXPANSION";
        showNotice(phase === "EXPANSION" ? "EXPANSION — MASTER BEAT SPEEDING UP." : "CONTRACTION — MASTER BEAT SLOWING DOWN.");
      }
      const speedFactor = phase === "EXPANSION" ? 1.27 : .76;
      masterAngle = wrapAngle(masterAngle + masterSpeed * speedFactor * dt);
      relays.forEach(r => {
        if (r.synced) return;
        const rotation = r.speed * speedFactor * dt;
        r.angle = wrapAngle(r.angle + rotation);
        if (r.splitAngle !== null) r.splitAngle = wrapAngle(r.splitAngle + rotation * 1.035);
      });
      if (level === 2) geysers.forEach(g => {
        g.cooldown -= dt;
        if (g.cooldown <= 0) {
          g.height = 164;
          g.cooldown = rand(7, 13);
          shake = 7;
          spawnSteam(g.x, 505, 26);
          if (Math.abs(g.x - relays[selected].x) < 150 && Math.abs(505 - relays[selected].y) < 150) {
            showNotice("STEAM BLAST! TIMING WINDOW DISRUPTED.");
            relays[selected].angle = wrapAngle(relays[selected].angle + rand(-.22, .22));
          }
        }
      });
      else geysers.forEach(g => {
        g.cooldown -= dt;
        if (g.cooldown <= 0) { g.height = 110; g.cooldown = rand(11, 17); spawnSteam(g.x, 510, 15); }
      });
      if (remaining <= 0) { remaining = 0; state = "gameover"; updateBest(); }
    }
    geysers.forEach(g => { g.height = Math.max(0, g.height - dt * (g.height > 100 ? 19 : 26)); });
    particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 7 * dt; p.life -= dt; });
    for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);
    if (noticeTimer > 0) noticeTimer -= dt;
    else notice = "";
    shake = Math.max(0, shake - dt * 18);
    flash = Math.max(0, flash - dt);
    transition = Math.max(0, transition - dt * 1.8);
  }

  function frame(timestamp) {
    const dt = Math.min((timestamp - (lastTime || timestamp)) / 1000, .04);
    lastTime = timestamp;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * W / rect.width, y: (event.clientY - rect.top) * W / rect.width };
  }

  canvas.addEventListener("pointermove", e => { pointer = canvasPoint(e); });
  canvas.addEventListener("pointerdown", e => {
    const p = canvasPoint(e); pointer = p;
    for (let i = ui.length - 1; i >= 0; i--) {
      const b = ui[i];
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { perform(b.action); return; }
    }
    if (state === "playing") {
      const clickedRelay = relays.findIndex(r => Math.hypot(p.x - r.x, p.y - r.y) < 65);
      if (clickedRelay >= 0) {
        cancelSplit();
        selected = clickedRelay;
        return;
      }
      if (p.x > 825 && p.y > 595 && p.y < 700) activate();
    }
  });

  function perform(action) {
    switch (action) {
      case "level1": score = 0; initializeLevel(1); break;
      case "level2": score = 0; initializeLevel(2); break;
      case "next-level": initializeLevel(2); break;
      case "how": state = "how"; break;
      case "menu": state = "menu"; splitArmed = false; break;
      case "pause": if (state === "playing") state = "paused"; break;
      case "resume": state = "playing"; break;
      case "restart": initializeLevel(level, true); break;
      case "activate": activate(); break;
      case "tune-left": tuneSelected(-1); break;
      case "tune-right": tuneSelected(1); break;
      case "switch-hand": switchHand(); break;
      case "sound":
        soundOn = !soundOn;
        try {
          localStorage.setItem(soundKey, soundOn ? "on" : "off");
        } catch (error) {
          console.warn("Could not save the sound preference.", error);
        }
        if (soundOn && audioContext && audioContext.state === "suspended") {
          audioContext.resume().catch(error => console.warn("Audio context could not resume.", error));
        }
        break;
    }
  }

  function tuneSelected(direction) {
    if (state !== "playing") return;
    const relay = relays[selected];
    if (!relay || relay.synced) { showNotice("SELECT AN UNSYNCHRONIZED RELAY FIRST."); return; }
    if (splitArmed && selectedHand === 1) relay.splitAngle = wrapAngle(relay.splitAngle + direction * .105);
    else relay.angle = wrapAngle(relay.angle + direction * .105);
  }

  function switchHand() {
    if (state !== "playing" || !splitArmed) {
      showNotice("SPLIT A HAND BEFORE SWITCHING TARGETS.");
      return;
    }
    selectedHand = (selectedHand + 1) % 2;
    showNotice(`TUNING HAND ${selectedHand + 1}.`);
  }

  window.addEventListener("keydown", event => {
    if (["ArrowUp", "ArrowLeft", "ArrowRight", " "].includes(event.key)) event.preventDefault();
    if (event.repeat && [" ", "ArrowUp"].includes(event.key)) return;
    if (event.key === "Escape") {
      if (state === "playing") state = "paused";
      else if (state === "paused") state = "playing";
      return;
    }
    if (event.key === "Tab" && state === "playing" && splitArmed) {
      event.preventDefault();
      switchHand();
      return;
    }
    if (event.key.toLowerCase() === "r" && ["playing", "paused", "gameover", "complete"].includes(state)) { initializeLevel(level, true); return; }
    if (event.key === "Enter") {
      if (state === "menu") { score = 0; initializeLevel(1); }
      else if (state === "paused") state = "playing";
      else if (state === "complete" && completedLevel === 1) initializeLevel(2);
      return;
    }
    if (state !== "playing") return;
    if (event.key === "ArrowUp") {
      cancelSplit();
      for (let i = 1; i <= relays.length; i++) {
        const index = (selected + i) % relays.length;
        if (!relays[index].synced) { selected = index; break; }
      }
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      tuneSelected(event.key === "ArrowRight" ? 1 : -1);
    } else if (event.code === "Space") activate();
  });
})();
