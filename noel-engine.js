/* ==========================================================================
   noel-engine.js — 3D Luminous Particle Christmas Tree & Galaxy Engine
   Pure WebGL + Custom GLSL Shaders + Multi-Pass Dual-Scale HDR Bloom
   Desktop + Mobile (iOS / Android / WeChat) Adaptive Performance & Gestures
   ========================================================================== */

(() => {
  "use strict";

  /* ------------------------------------------------------------------------
     1. Load Greeting from config.js + XSS-Safe Dynamic ?to= URL Parameter
     ------------------------------------------------------------------------ */
  const USER_CFG = window.NOEL_CONFIG || {};

  function parseThemeColor(raw, fallback) {
    if (typeof raw !== "string") return fallback.slice();
    let hex = raw.trim();
    if (/^#?[0-9a-f]{3}$/i.test(hex)) {
      hex = "#" + hex.replace("#", "").split("").map((ch) => ch + ch).join("");
    } else if (/^#?[0-9a-f]{6}$/i.test(hex)) {
      hex = "#" + hex.replace("#", "");
    } else {
      return fallback.slice();
    }
    const value = parseInt(hex.slice(1), 16);
    return [
      ((value >> 16) & 255) / 255,
      ((value >> 8) & 255) / 255,
      (value & 255) / 255,
    ];
  }

  const themeColors = {
    tree: parseThemeColor(USER_CFG.colors && USER_CFG.colors.tree, [1.0, 0.56, 0.78]),
    lights: parseThemeColor(USER_CFG.colors && USER_CFG.colors.lights, [1.0, 0.82, 0.54]),
  };

  function sanitizeParamText(raw, maxLen = 24) {
    if (typeof raw !== "string") return "";
    // Strip control chars, angle brackets (defense-in-depth alongside textContent), collapse spaces
    return raw
      .replace(/[\u0000-\u001F\u007F<>]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, maxLen);
  }

  function formatRecipientLine(rawName) {
    const clean = sanitizeParamText(rawName, 24);
    if (!clean) return "TO: 亲爱的你";
    if (/^to\s*[:：]/i.test(clean)) return clean;
    return `To：${clean}`;
  }

  // Fallback chain: ?to= URL param -> config.toName -> config.to -> "亲爱的你"
  let recipientRaw = USER_CFG.toName || USER_CFG.to || "亲爱的你";
  let titleRaw = USER_CFG.title || "Merry Christmas";
  let poemLines =
    Array.isArray(USER_CFG.poem) && USER_CFG.poem.length
      ? [...USER_CFG.poem]
      : [
          "圣诞快乐！",
          "但愿这个冬天，爱与好运同在，",
          "在无法预料的未来里，",
          "我们平安就好。",
          "祝眉目舒展，顺问冬安。",
        ];

  try {
    const params = new URLSearchParams(window.location.search);
    const urlTo = sanitizeParamText(params.get("to") || "", 24);
    if (urlTo) recipientRaw = urlTo;
    const urlTitle = sanitizeParamText(params.get("title") || "", 36);
    if (urlTitle) titleRaw = urlTitle;
    if (params.get("poem")) {
      const lines = params
        .get("poem")
        .split("\n")
        .map((l) => sanitizeParamText(l, 48))
        .filter(Boolean);
      if (lines.length) poemLines = lines;
    }
  } catch (_) {
    // ignore malformed params
  }

  const greeting = {
    title: titleRaw,
    to: formatRecipientLine(recipientRaw),
    poem: poemLines,
  };

  document.title = greeting.title || "Merry Christmas";

  const CODE_SCRIPT = [
    { num: 1, text: "// Christmas Eve", start: 0.15, end: 0.72 },
    { num: 2, text: "const tree = new Pine();", start: 0.78, end: 1.32 },
    { num: 3, text: "", start: 1.32, end: 1.35 },
    { num: 4, text: "const light = gift.open();", start: 1.38, end: 1.98 },
    { num: 5, text: "await light.spiral();", start: 2.08, end: 2.75 },
    { num: 6, text: "const dust = light.scatter();", start: 3.72, end: 4.38 },
    { num: 7, text: "await dust.gather();", start: 4.46, end: 5.05 },
    { num: 8, text: "", start: 5.05, end: 5.08 },
    { num: 9, text: "tree.formFrom(dust);", start: 5.38, end: 6.12 },
    { num: 10, text: "", start: 6.12, end: 6.15 },
    { num: 11, text: "await dust.trace(ribbon);", start: 8.65, end: 9.42 },
    { num: 12, text: "tree.tip = heart(dust);", start: 10.95, end: 11.65 },
    { num: 13, text: `write("${greeting.title}");`, start: 12.15, end: 12.95 },
  ];

  const T_WRITE_START = 12.45;

  /* ------------------------------------------------------------------------
     2. Syntax Highlighter for noel.js
     ------------------------------------------------------------------------ */
  const KEYWORDS = new Set(["const", "new", "await", "let", "var"]);

  function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function highlightLine(text) {
    if (!text) return "";
    if (text.trimStart().startsWith("//")) {
      return `<span class="tok-comment">${escapeHtml(text)}</span>`;
    }
    let out = "";
    let i = 0;
    while (i < text.length) {
      const ch = text[i];
      if (ch === '"' || ch === "'") {
        let j = i + 1;
        while (j < text.length && text[j] !== ch) j++;
        if (j < text.length) j++;
        out += `<span class="tok-string">${escapeHtml(text.slice(i, j))}</span>`;
        i = j;
      } else if (/[A-Za-z_$]/.test(ch)) {
        let j = i + 1;
        while (j < text.length && /[A-Za-z0-9_$]/.test(text[j])) j++;
        const word = text.slice(i, j);
        const cls = KEYWORDS.has(word) ? "tok-keyword" : "tok-ident";
        out += `<span class="${cls}">${escapeHtml(word)}</span>`;
        i = j;
      } else if (/\s/.test(ch)) {
        out += ch;
        i++;
      } else {
        out += `<span class="tok-punct">${escapeHtml(ch)}</span>`;
        i++;
      }
    }
    return out;
  }

  /* ------------------------------------------------------------------------
     3. Deterministic PRNG & Math Helpers
     ------------------------------------------------------------------------ */
  function createRNG(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function treeEnvelopeRadius(h) {
    return 1.72 * Math.pow(clamp(1 - h, 0, 1), 0.84) + 0.02;
  }

  /* ------------------------------------------------------------------------
     4. Adaptive Particle Budget (Mobile 60fps + Desktop Ultra-Dense)
     ------------------------------------------------------------------------ */
  const isCompactDevice =
    Math.min(window.innerWidth, window.innerHeight) < 620 ||
    /Mobi|Android|iPhone|iPad|MicroMessenger/i.test(navigator.userAgent);

  function buildSceneData() {
    const rand = createRNG(20261225);
    const k = isCompactDevice ? 0.56 : 1.0;

    const N_TREE = Math.round(56000 * k);
    const N_SPARKLE = Math.round(2800 * k);
    const N_RIBBON = Math.round(9800 * k);
    const N_HEART = Math.round(2900 * k);
    const N_GIFT = Math.round(2400 * k);
    const N_FLOOR = Math.round(7800 * k);
    const N_COMET = Math.round(2800 * k);
    const N_SNOW = Math.round(2400 * k);
    const N_EMBERS = Math.round(480 * k);

    const total =
      N_TREE + N_SPARKLE + N_RIBBON + N_HEART + N_GIFT + N_FLOOR + N_COMET + N_SNOW + N_EMBERS;

    const aTarget = new Float32Array(total * 3);
    const aNebula = new Float32Array(total * 3);
    const aColor = new Float32Array(total * 3);
    const aMeta = new Float32Array(total * 4);
    const aExtra = new Float32Array(total * 4);

    let idx = 0;

    function pushParticle(
      tx, ty, tz,
      nx, ny, nz,
      r, g, b,
      size, role, prog, seed,
      shapeType, ex1, ex2, ex3
    ) {
      const i3 = idx * 3;
      const i4 = idx * 4;
      aTarget[i3] = tx;
      aTarget[i3 + 1] = ty;
      aTarget[i3 + 2] = tz;

      aNebula[i3] = nx;
      aNebula[i3 + 1] = ny;
      aNebula[i3 + 2] = nz;

      aColor[i3] = r;
      aColor[i3 + 1] = g;
      aColor[i3 + 2] = b;

      aMeta[i4] = size;
      aMeta[i4 + 1] = role;
      aMeta[i4 + 2] = prog;
      aMeta[i4 + 3] = seed;

      aExtra[i4] = shapeType;
      aExtra[i4 + 1] = ex1;
      aExtra[i4 + 2] = ex2;
      aExtra[i4 + 3] = ex3;
      idx++;
    }

    function sampleNebulaDisc() {
      const a = rand() * Math.PI * 2;
      const rad = Math.pow(rand(), 0.65) * 1.65;
      const thickness = (1.0 - rad / 1.9) * 0.24 + 0.04;
      const ny = -0.68 + (rand() - 0.5) * thickness * 2.0 + Math.sin(a * 3.0) * 0.04;
      return [Math.cos(a) * rad, ny, Math.sin(a) * rad];
    }

    const Y_BOTTOM = -1.46;
    const Y_TOP = 2.00;
    const TREE_H = Y_TOP - Y_BOTTOM;
    const mobileBoost = isCompactDevice ? 1.18 : 1.0;

    /* ---- A. Organic Tiered Pine Foliage ---- */
    const NUM_TIERS = 12;
    for (let i = 0; i < N_TREE; i++) {
      let h = 1.0 - Math.pow(rand(), 0.54);
      h = clamp(h, 0.0, 0.996);

      const tierFloat = h * NUM_TIERS;
      const tierIdx = Math.floor(tierFloat);
      const tierLocal = tierFloat - tierIdx;
      const shelfBias = Math.pow(tierLocal, 0.7);
      const hShaped = clamp((tierIdx + shelfBias * 0.87) / NUM_TIERS, 0.0, 0.996);

      const frondCount = Math.max(5, Math.round(9.5 - hShaped * 4.5));
      const tierPhase = tierIdx * 2.3999632;
      const theta = rand() * Math.PI * 2;

      const lobe = 0.5 + 0.5 * Math.cos(theta * frondCount + tierPhase);
      const lobeFactor = 0.70 + 0.34 * Math.pow(lobe, 1.2);

      const isVolume = rand() < 0.22;
      const u = isVolume ? Math.pow(rand(), 0.68) * 0.82 : Math.pow(rand(), 0.38);
      const baseR = treeEnvelopeRadius(hShaped);
      const tierFlare = 0.85 + 0.23 * (1.0 - tierLocal);
      const r = baseR * lobeFactor * tierFlare * u;

      const skirtLift = smoothstep(0.0, 0.14, hShaped);
      const droop =
        -0.22 *
        Math.pow(u, 1.65) *
        (1.0 - 0.52 * hShaped) *
        (0.65 + 0.55 * lobe) *
        (0.35 + 0.65 * skirtLift);

      const needleSpread = (0.048 + 0.045 * (1.0 - hShaped)) * (0.35 + 0.65 * u);
      const tx = Math.cos(theta) * r + (rand() - 0.5) * needleSpread;
      const ty = Y_BOTTOM + hShaped * TREE_H + droop + (rand() - 0.5) * needleSpread * 0.8;
      const tz = Math.sin(theta) * r + (rand() - 0.5) * needleSpread;

      const tipLight =
        smoothstep(0.38, 0.96, u) *
        (0.52 + 0.48 * lobe) *
        (0.62 + 0.38 * (1.0 - tierLocal * 0.5));
      const pinkTint = rand();

      let cr, cg, cb;
      if (isVolume) {
        cr = 0.62; cg = 0.34; cb = 0.48;
      } else if (tipLight > 0.58) {
        const frost = smoothstep(0.58, 0.96, tipLight);
        cr = 1.05 + 0.38 * frost;
        cg = 0.88 + 0.44 * frost;
        cb = 0.96 + 0.40 * frost;
      } else if (pinkTint < 0.52) {
        const m = 0.42 + 0.68 * tipLight;
        cr = 1.08 * m + 0.16;
        cg = 0.58 * m + 0.09;
        cb = 0.80 * m + 0.14;
      } else {
        const m = 0.40 + 0.72 * tipLight;
        cr = 0.96 * m + 0.14;
        cg = 0.88 * m + 0.12;
        cb = 0.96 * m + 0.15;
      }

      const coreShade = isVolume ? 0.46 : 0.38 + 0.72 * smoothstep(0.15, 0.86, u);
      cr *= coreShade * mobileBoost;
      cg *= coreShade * mobileBoost;
      cb *= coreShade * mobileBoost;

      const size =
        (isVolume ? 3.2 + rand() * 3.4 : (1.55 + rand() * 2.35) * (0.8 + 0.42 * tipLight)) *
        mobileBoost;
      const [nx, ny, nz] = sampleNebulaDisc();
      const sAng = rand() * Math.PI * 2;

      pushParticle(
        tx, ty, tz,
        nx, ny, nz,
        cr, cg, cb,
        size, 0, hShaped, rand() * 6.283,
        0, Math.cos(sAng), (rand() - 0.5) * 1.4, Math.sin(sAng)
      );
    }

    /* ---- B. Crisp 4-Point Crystal Sparkles + Warm Champagne-Gold Fairy Lights ---- */
    for (let i = 0; i < N_SPARKLE; i++) {
      const h = clamp(1.0 - Math.pow(rand(), 0.62), 0.02, 0.99);
      const tierIdx = Math.floor(h * NUM_TIERS);
      const frondCount = Math.max(5, Math.round(9.5 - h * 4.5));
      const tierPhase = tierIdx * 2.3999632;
      const theta = rand() * Math.PI * 2;
      const lobe = 0.5 + 0.5 * Math.cos(theta * frondCount + tierPhase);
      const r =
        treeEnvelopeRadius(h) * (0.76 + 0.32 * Math.pow(lobe, 1.2)) * (0.84 + 0.2 * rand());
      const droop = -0.18 * (1.0 - 0.5 * h) * (0.65 + 0.5 * lobe);

      const paletteRoll = rand();
      let cr, cg, cb;
      if (paletteRoll < 0.28) {
        // Warm champagne-gold fairy lights nestled in frosted pink pine boughs
        cr = 1.62;
        cg = 1.28;
        cb = 0.76;
      } else if (paletteRoll < 0.64) {
        // Rose-pink crystal glint
        cr = 1.52;
        cg = 0.88;
        cb = 1.20;
      } else {
        // Pure frost-white diamond sparkle
        cr = 1.48;
        cg = 1.40;
        cb = 1.50;
      }

      const [nx, ny, nz] = sampleNebulaDisc();
      const sAng = rand() * Math.PI * 2;

      pushParticle(
        Math.cos(theta) * r,
        Y_BOTTOM + h * TREE_H + droop,
        Math.sin(theta) * r,
        nx, ny, nz,
        cr * mobileBoost,
        cg * mobileBoost,
        cb * mobileBoost,
        (3.8 + rand() * 4.6) * mobileBoost,
        0, h, rand() * 6.283,
        1, Math.cos(sAng), (rand() - 0.5) * 1.4, Math.sin(sAng)
      );
    }

    /* ---- C. Luminous Neon Rose-Pink Spiral Ribbon ---- */
    const RIBBON_TURNS = 4.35;
    for (let i = 0; i < N_RIBBON; i++) {
      const p = Math.pow(rand(), 0.82);
      const h = 0.015 + p * 0.97;
      const angle = p * RIBBON_TURNS * Math.PI * 2 + 2.15;
      const baseR = treeEnvelopeRadius(h) * 1.015 + 0.025;

      const isWisp = rand() < 0.26;
      const widthScale = (0.185 * (1.0 - 0.66 * p) + 0.036) * (isWisp ? 2.2 : 1.0);
      const g1 = (rand() + rand() + rand() - 1.5) * 0.66;
      const g2 = (rand() + rand() + rand() - 1.5) * 0.66;
      const r = baseR + g2 * widthScale * 0.36;

      const coreDist = Math.sqrt(g1 * g1 + g2 * g2);
      const coreHot = Math.exp(-coreDist * coreDist * 3.8);

      const cr = (isWisp ? 1.25 : 1.38 + 0.5 * coreHot) * mobileBoost;
      const cg = (isWisp ? 0.42 : 0.38 + 0.96 * coreHot) * mobileBoost;
      const cb = (isWisp ? 0.8 : 0.78 + 0.68 * coreHot) * mobileBoost;

      const size =
        (isWisp ? 1.8 + rand() * 2.5 : 2.5 + rand() * 3.3 + coreHot * 2.0) * mobileBoost;

      const tx = Math.cos(angle) * r;
      const tz = Math.sin(angle) * r;
      pushParticle(
        tx,
        Y_BOTTOM + h * TREE_H + g1 * widthScale - (isWisp ? rand() * 0.05 : 0),
        tz,
        tx * 0.35, -0.65, tz * 0.35,
        cr, cg, cb,
        size, 1, p, rand() * 6.283,
        !isWisp && rand() < 0.07 ? 1 : 0, 0, 0, 0
      );
    }

    /* ---- D. 3D Sparkling Particle Heart Topper + Crystal Jewel Core ---- */
    const HEART_Y = Y_TOP + 0.21;
    const HEART_SCALE = 0.0176;
    for (let i = 0; i < N_HEART; i++) {
      // Reserve last 24 points for radiant 4-point diamond jewel glint at heart center
      if (i >= N_HEART - 24) {
        const a = rand() * Math.PI * 2;
        const dr = rand() * 0.05;
        pushParticle(
          Math.cos(a) * dr,
          HEART_Y + 0.03 + Math.sin(a) * dr,
          (rand() - 0.5) * 0.03,
          0, HEART_Y + 0.5, 0,
          1.75 * mobileBoost, 1.42 * mobileBoost, 1.62 * mobileBoost,
          (5.5 + rand() * 5.2) * mobileBoost,
          2, rand(), rand() * 6.283,
          1, 0, 0, 0
        );
        continue;
      }

      const t = rand() * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy =
        13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);

      const onRim = rand() < 0.72;
      const fill = onRim ? 0.82 + rand() * 0.2 : 0.28 + Math.sqrt(rand()) * 0.56;
      const maxDepth = Math.sqrt(Math.max(0.02, 1.0 - fill * fill * 0.82)) * 4.4;
      const hz = (rand() - 0.5) * 2.0 * maxDepth;

      const rimBoost = onRim ? 1.08 : 0.45;
      const sparkle = rand() < 0.14;
      const cr = (1.34 + 0.4 * rimBoost) * (sparkle ? 1.15 : 1.0) * mobileBoost;
      const cg = (0.38 + 0.46 * rimBoost) * (sparkle ? 1.38 : 1.0) * mobileBoost;
      const cb = (0.78 + 0.4 * rimBoost) * (sparkle ? 1.22 : 1.0) * mobileBoost;

      pushParticle(
        hx * fill * HEART_SCALE,
        HEART_Y + (hy + 2.4) * fill * HEART_SCALE,
        hz * HEART_SCALE,
        (rand() - 0.5) * 0.85, HEART_Y + 0.55, (rand() - 0.5) * 0.85,
        cr, cg, cb,
        (sparkle ? 4.4 + rand() * 3.0 : 1.85 + rand() * 2.15) * mobileBoost,
        2, rand(), rand() * 6.283,
        sparkle ? 1 : 0, 0, 0, 0
      );
    }

    /* ---- E. Luxury 3-Box Gift Cluster at Base (Hero Silver + Gold & Blush Minis) ---- */
    const GIFT_Y = -1.86;
    const giftSpecs = [
      // Hero center silver-white gift box with neon-pink bow (opens on gift.open())
      { cx: 0.0, cz: 0.50, gw: 0.17, gh: 0.16, rot: 0.35, frac: 0.62,
        boxCol: [0.98, 0.96, 1.06], ribCol: [1.42, 0.52, 0.90], canOpen: true },
      // Left companion warm champagne-gold mini gift with rose bow
      { cx: -0.35, cz: 0.36, gw: 0.105, gh: 0.11, rot: -0.42, frac: 0.19,
        boxCol: [1.18, 0.96, 0.68], ribCol: [1.38, 0.50, 0.84], canOpen: false },
      // Right companion blush-pink mini gift with frosted white bow
      { cx: 0.35, cz: 0.30, gw: 0.115, gh: 0.095, rot: 0.62, frac: 0.19,
        boxCol: [1.16, 0.72, 0.94], ribCol: [1.28, 1.22, 1.32], canOpen: false },
    ];

    for (let i = 0; i < N_GIFT; i++) {
      const f = i / N_GIFT;
      const spec = f < 0.62 ? giftSpecs[0] : (f < 0.81 ? giftSpecs[1] : giftSpecs[2]);
      const GW = spec.gw;
      const GH = spec.gh;
      let tx = 0, ty = 0, tz = 0;
      let cr = spec.boxCol[0], cg = spec.boxCol[1], cb = spec.boxCol[2];
      let size = 1.85 + rand() * 1.4;
      let isLid = 0;

      const part = rand();
      const ribHalf = GW * 0.2;
      if (part < 0.54) {
        const face = Math.floor(rand() * 5);
        const u = (rand() - 0.5) * 2.0;
        const v = rand();
        const edgeU = rand() < 0.34 ? (u < 0 ? -0.98 : 0.98) : u;
        if (face === 0) { tx = edgeU * GW; ty = GIFT_Y + v * GH; tz = GW; }
        else if (face === 1) { tx = edgeU * GW; ty = GIFT_Y + v * GH; tz = -GW; }
        else if (face === 2) { tx = GW; ty = GIFT_Y + v * GH; tz = edgeU * GW; }
        else if (face === 3) { tx = -GW; ty = GIFT_Y + v * GH; tz = edgeU * GW; }
        else { tx = u * GW; ty = GIFT_Y; tz = (rand() - 0.5) * 2.0 * GW; }

        if (Math.abs(tx) < ribHalf || Math.abs(tz) < ribHalf) {
          cr = spec.ribCol[0]; cg = spec.ribCol[1]; cb = spec.ribCol[2]; size += 0.55;
        } else {
          const eb =
            Math.abs(Math.abs(tx) - GW) < 0.02 || Math.abs(Math.abs(tz) - GW) < 0.02
              ? 1.24
              : 0.84;
          cr *= eb; cg *= eb; cb *= eb;
        }
      } else if (part < 0.78) {
        isLid = spec.canOpen ? 1 : 0;
        const LW = GW * 1.08;
        const LH = GH * 0.27;
        if (rand() < 0.62) {
          tx = (rand() - 0.5) * 2.0 * LW;
          tz = (rand() - 0.5) * 2.0 * LW;
          ty = GIFT_Y + GH + LH;
        } else {
          const s = Math.floor(rand() * 4);
          const u = (rand() - 0.5) * 2.0 * LW;
          if (s === 0) { tx = u; tz = LW; }
          else if (s === 1) { tx = u; tz = -LW; }
          else if (s === 2) { tx = LW; tz = u; }
          else { tx = -LW; tz = u; }
          ty = GIFT_Y + GH + rand() * LH;
        }
        if (Math.abs(tx) < ribHalf * 1.1 || Math.abs(tz) < ribHalf * 1.1) {
          cr = spec.ribCol[0] * 1.05; cg = spec.ribCol[1] * 1.05; cb = spec.ribCol[2] * 1.05;
          size += 0.55;
        } else {
          cr *= 1.08; cg *= 1.08; cb *= 1.08;
        }
      } else {
        isLid = spec.canOpen ? 1 : 0;
        const a = rand() * Math.PI * 2;
        const bowR = GW * 0.62 * Math.abs(Math.sin(2.0 * a)) + 0.014;
        tx = Math.cos(a) * bowR;
        tz = Math.sin(a) * bowR * 0.58 + (rand() - 0.5) * 0.025;
        ty = GIFT_Y + GH + GH * 0.30 + Math.abs(Math.sin(a * 2.0)) * (GH * 0.44) + (rand() - 0.5) * 0.012;
        cr = spec.ribCol[0] * 1.08; cg = spec.ribCol[1] * 1.08; cb = spec.ribCol[2] * 1.08;
        size = 1.9 + rand() * 1.6;
      }

      const ca = Math.cos(spec.rot), sa = Math.sin(spec.rot);
      const rx = tx * ca - tz * sa + spec.cx;
      const rz = tx * sa + tz * ca + spec.cz;

      pushParticle(
        rx, ty, rz, rx, ty, rz,
        cr * mobileBoost, cg * mobileBoost, cb * mobileBoost,
        size * mobileBoost, 3, spec.canOpen ? 0.0 : 0.6, rand() * 6.283,
        0, 0, 0, isLid
      );
    }

    /* ---- F. Concentric Stardust Floor Rings ---- */
    const FLOOR_Y = -1.89;
    for (let i = 0; i < N_FLOOR; i++) {
      const a = rand() * Math.PI * 2;
      let rad, ringIntensity;
      if (rand() < 0.62) {
        const ringIdx = Math.floor(rand() * 7);
        const ringRadii = [0.62, 1.05, 1.48, 1.92, 2.4, 2.92, 3.5];
        rad = ringRadii[ringIdx] + (rand() + rand() - 1.0) * (0.1 + ringIdx * 0.025);
        ringIntensity = 1.15 - ringIdx * 0.1;
      } else {
        rad = 0.18 + Math.pow(rand(), 0.72) * 3.55;
        ringIntensity = 0.78 * (1.0 - smoothstep(0.5, 3.6, rad));
      }

      const tx = Math.cos(a) * rad;
      const tz = Math.sin(a) * rad;
      const fade = (1.0 - smoothstep(1.85, 3.85, rad)) * ringIntensity * mobileBoost;
      const isPink = rand() < 0.58;

      pushParticle(
        tx, FLOOR_Y + (rand() - 0.5) * 0.025, tz,
        tx * 0.2, FLOOR_Y, tz * 0.2,
        (isPink ? 1.18 : 1.02) * fade,
        (isPink ? 0.64 : 0.92) * fade,
        (isPink ? 0.92 : 1.05) * fade,
        (1.45 + rand() * 2.15) * mobileBoost,
        4, clamp(rad / 3.6, 0, 1), rand() * 6.283,
        0, 0, 0, 0
      );
    }

    /* ---- G. Comet Orb, Lens Flare & Nebula Vortex ---- */
    const cometCoreCount = Math.round(240 * k);
    const cometTrailEnd = Math.round(1950 * k);
    for (let i = 0; i < N_COMET; i++) {
      let subType = 1;
      if (i < cometCoreCount) subType = 0;
      else if (i >= cometTrailEnd) subType = 2;

      const prog =
        subType === 1
          ? (i - cometCoreCount) / Math.max(1, cometTrailEnd - cometCoreCount)
          : rand();
      const [nx, ny, nz] = sampleNebulaDisc();

      let cr = 1.45, cg = 0.78, cb = 1.12;
      let size = 2.4 + rand() * 2.4;
      let shape = 0;
      let ex1 = (rand() - 0.5) * 2.0;
      let ex2 = (rand() - 0.5) * 2.0;

      if (subType === 0) {
        if (i < cometCoreCount * 0.46) {
          const ca = rand() * Math.PI * 2;
          const crDist = Math.pow(rand(), 1.9) * 0.11;
          const coreFall = Math.exp(-crDist * crDist * 110.0);
          cr = 1.95 * (0.55 + 0.45 * coreFall);
          cg = 1.55 * (0.55 + 0.45 * coreFall);
          cb = 1.8 * (0.55 + 0.45 * coreFall);
          size = i < 16 ? 6.5 + rand() * 5.0 : 2.8 + rand() * 3.2;
          shape = i < 16 ? 1 : 0;
          ex1 = Math.cos(ca) * crDist;
          ex2 = Math.sin(ca) * crDist;
        } else {
          const sign = rand() < 0.5 ? -1 : 1;
          const dist = Math.pow(rand(), 1.85);
          const fall = Math.exp(-dist * 3.4);
          cr = 1.65 * fall;
          cg = 1.02 * fall;
          cb = 1.38 * fall;
          size = 1.8 + fall * 3.8;
          ex1 = sign * dist * 1.25;
          ex2 = (rand() - 0.5) * 0.025 * fall;
        }
      } else if (subType === 1) {
        const isSpark = rand() < 0.24;
        cr = isSpark ? 1.58 : 1.32;
        cg = isSpark ? 1.02 : 0.48;
        cb = isSpark ? 1.36 : 0.88;
        size = isSpark ? 4.2 + rand() * 3.4 : 1.8 + rand() * 2.6;
        shape = isSpark ? 1 : 0;
      } else {
        cr = 1.26; cg = 0.46; cb = 0.86;
        size = 1.8 + rand() * 2.4;
      }

      const sa = rand() * Math.PI * 2;
      const sr = 0.4 + Math.pow(rand(), 0.55) * 2.55;
      pushParticle(
        Math.cos(sa) * sr, -0.35 + (rand() - 0.5) * 2.75, Math.sin(sa) * sr,
        nx, ny, nz,
        cr * mobileBoost, cg * mobileBoost, cb * mobileBoost,
        size * mobileBoost, 5, prog, rand() * 6.283,
        shape, ex1, ex2, subType
      );
    }

    /* ---- H. Ambient Snowfall & Starfield ---- */
    for (let i = 0; i < N_SNOW; i++) {
      const isCloseFlake = rand() < 0.35;
      const lum = isCloseFlake ? 0.58 + rand() * 0.42 : 0.24 + rand() * 0.38;
      const tint = rand() < 0.22;

      pushParticle(
        (rand() - 0.5) * 14.5,
        (rand() - 0.5) * 9.5,
        (rand() - 0.5) * 9.5 - 1.2,
        0, 0, 0,
        lum * (tint ? 1.0 : 0.94),
        lum * (tint ? 0.84 : 0.95),
        lum * 1.02,
        isCloseFlake ? 1.9 + rand() * 2.4 : 1.0 + rand() * 1.4,
        6, rand(), rand() * 6.283,
        isCloseFlake && rand() < 0.14 ? 1 : 0,
        0.16 + rand() * 0.32,
        (rand() - 0.5) * 0.35,
        0
      );
    }

    /* ---- I. Dreamy Rising Wish Embers / Warm Bokeh Fireflies (role = 7) ---- */
    for (let i = 0; i < N_EMBERS; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = 1.05 + rand() * 2.35;
      const isGold = rand() < 0.45;
      pushParticle(
        Math.cos(ang) * rad,
        -1.9 + rand() * 4.6,
        Math.sin(ang) * rad,
        0, 0, 0,
        (isGold ? 1.25 : 1.20) * mobileBoost,
        (isGold ? 0.96 : 0.52) * mobileBoost,
        (isGold ? 0.56 : 0.88) * mobileBoost,
        (4.2 + rand() * 5.8) * mobileBoost,
        7, rand(), rand() * 6.283,
        2, // shapeType = 2 -> silky soft bokeh orb
        0.16 + rand() * 0.24, // upward rise speed
        rad,
        ang
      );
    }

    return { total, aTarget, aNebula, aColor, aMeta, aExtra };
  }

  /* ------------------------------------------------------------------------
     5. GLSL Shaders (Particle Choreography + Galaxy Morph + HDR Bloom)
     ------------------------------------------------------------------------ */
  const PARTICLE_VS = `
    precision highp float;

    attribute vec3 aTarget;
    attribute vec3 aNebula;
    attribute vec3 aColor;
    attribute vec4 aMeta;
    attribute vec4 aExtra;

    uniform float uTime;
    uniform float uDpr;
    uniform float uAspect;
    uniform float uRotY;
    uniform float uUserRotY;
    uniform float uPitch;
    uniform float uCamDist;
    uniform float uCamY;
    uniform float uOffsetX;
    uniform float uScatter;
    uniform float uBeat;
    uniform float uFinaleBoost;
    uniform float uWishBurst;
    uniform vec3 uTreeColor;
    uniform vec3 uLightColor;

    varying vec3 vColor;
    varying float vAlpha;
    varying float vShape;

    float clamp01(float x) { return clamp(x, 0.0, 1.0); }
    float ss(float a, float b, float x) {
      float t = clamp01((x - a) / (b - a));
      return t * t * (3.0 - 2.0 * t);
    }
    float easeOut(float t) {
      float u = 1.0 - clamp01(t);
      return 1.0 - u * u * u;
    }

    vec3 rotY(vec3 p, float a) {
      float c = cos(a);
      float s = sin(a);
      return vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
    }

    vec3 rotX(vec3 p, float a) {
      float c = cos(a);
      float s = sin(a);
      return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
    }

    vec3 cometPos(float p) {
      float h = clamp01(p);
      float ang = h * 3.15 * 6.2831853 + 1.1;
      float r = (1.18 * pow(1.0 - h, 0.72) + 0.05) * ss(0.0, 0.12, h);
      float y = -1.48 + h * 3.55;
      return vec3(cos(ang) * r, y, sin(ang) * r);
    }

    void main() {
      float size = aMeta.x;
      float role = aMeta.y;
      float prog = aMeta.z;
      float seed = aMeta.w;

      vec3 pos = aTarget;
      vec3 col = aColor;
      float alpha = 0.0;
      float shape = aExtra.x;
      float rotAngle = uRotY;

      if (role < 0.5) {
        float formT = ss(5.45, 8.75, uTime);
        float appear = ss(prog * 0.76, prog * 0.76 + 0.24, formT);
        if (appear > 0.001) {
          float settle = easeOut(appear);
          vec3 startP = rotY(aNebula, (1.0 - settle) * 3.8 + uTime * 0.45);
          startP.y += (1.0 - settle) * 0.28 * sin(seed + uTime * 3.0);
          pos = mix(startP, aTarget, settle);

          float waveFlash = exp(-pow((appear - 0.55) * 4.5, 2.0));
          col = mix(col, vec3(1.55, 0.62, 1.05), waveFlash * 0.62);

          float twinkle = 0.76 + 0.24 * sin(uTime * 2.6 + seed * 3.0);
          if (shape > 0.5) {
            twinkle = 0.45 + 0.75 * pow(0.5 + 0.5 * sin(uTime * 3.4 + seed * 5.0), 2.5);
          }
          if (uWishBurst > 0.01) {
            float wavePos = fract(uTime * 0.48);
            float sweep = exp(-pow((prog - wavePos) * 6.5, 2.0)) * uWishBurst;
            col = mix(col, vec3(1.85, 1.48, 0.92), sweep * 0.78);
            col *= (1.0 + uWishBurst * 0.35);
            size *= (1.0 + sweep * 0.45);
          }
          alpha = smoothstep(0.0, 0.25, appear) * twinkle;
          pos = rotY(pos, rotAngle);
        }
      } else if (role < 1.5) {
        float ribT = ss(8.80, 11.00, uTime);
        float appear = ss(prog * 0.90, prog * 0.90 + 0.10, ribT);
        if (appear > 0.001) {
          float headBoost = exp(-pow((ribT - prog) * 14.0, 2.0)) * (1.0 - ss(10.85, 11.35, uTime));
          pos = aTarget + vec3(0.0, (1.0 - appear) * 0.08, 0.0);
          pos = rotY(pos, rotAngle);

          float frontShade = mix(0.32, 1.12, smoothstep(-0.90, 0.55, pos.z));
          // Flowing liquid-starlight shimmer ascending smoothly along the ribbon
          float flowWave = 0.86 + 0.28 * pow(0.5 + 0.5 * sin(prog * 22.0 - uTime * 2.8), 3.0);
          float pulse = (0.92 + 0.08 * sin(uTime * 2.2 - prog * 12.0 + seed)) * flowWave;
          col *= (frontShade * pulse + headBoost * 1.15 + uBeat * 0.24);
          size *= (1.0 + headBoost * 0.65 + uBeat * 0.08);
          alpha = appear * frontShade;
        }
      } else if (role < 2.5) {
        float heartT = ss(11.00, 12.25, uTime);
        if (heartT > 0.001) {
          float settle = easeOut(heartT);
          vec3 swirl = rotY(aNebula, (1.0 - settle) * 5.0);
          pos = mix(swirl, aTarget, settle);
          float beat = 1.0 + 0.028 * sin(uTime * 2.6) + uBeat * 0.045 + uWishBurst * (0.09 + 0.06 * sin(uTime * 9.0));
          pos.xz *= beat;
          pos.y = 2.21 + (pos.y - 2.21) * beat;
          pos = rotY(pos, sin(uTime * 0.85) * 0.22 + uUserRotY);

          float ignFlash = exp(-pow((heartT - 0.72) * 5.0, 2.0));
          float burstTwinkle = uWishBurst * (1.15 + 0.75 * sin(uTime * 13.0 + seed * 8.0));
          col = mix(col, vec3(1.95, 1.55, 1.15), uWishBurst * 0.35);
          col *= (0.98 + 0.55 * ignFlash + uBeat * 0.26 + burstTwinkle);
          size *= (1.0 + uWishBurst * 0.45);
          float tw = 0.76 + 0.24 * sin(uTime * 4.2 + seed * 6.0);
          alpha = smoothstep(0.0, 0.35, heartT) * tw;
        }
      } else if (role < 3.5) {
        // Hero box appears at t=0; companion mini gifts materialize gracefully as the tree finishes
        float intro = prog < 0.3 ? ss(0.0, 0.75, uTime) : ss(7.2, 8.8, uTime);
        float lidOpen = ss(1.50, 1.95, uTime) * (1.0 - ss(3.30, 4.40, uTime));
        if (aExtra.w > 0.5) {
          pos.y += lidOpen * 0.14;
          pos.x += lidOpen * 0.03;
        }
        float openGlow = exp(-pow((uTime - 1.95) * 1.6, 2.0));
        col += vec3(0.45, 0.20, 0.35) * openGlow * (prog < 0.3 ? 1.0 : 0.25);
        pos = rotY(pos, uUserRotY);
        alpha = intro * 0.98;
      } else if (role < 4.5) {
        float initHalo = ss(0.0, 1.2, uTime) * (1.0 - ss(0.18, 0.45, prog)) * 0.42;
        float bloomT = ss(5.30, 8.90, uTime);
        float ringAppear = ss(prog * 0.72, prog * 0.72 + 0.28, bloomT);
        alpha = max(initHalo, ringAppear * 0.95);
        if (alpha > 0.001) {
          pos = rotY(aTarget, -uTime * 0.08 + uRotY * 0.35);
          // Outward expanding starlight ripple wave across concentric floor rings
          float rippleSpd = 0.13 + uWishBurst * 0.22;
          float ripple = exp(-pow(fract(prog - uTime * rippleSpd) - 0.5, 2.0) * 18.0) * (0.42 + uBeat * 0.45 + uWishBurst * 1.1);
          col *= (1.0 + ripple + uWishBurst * 0.35);
          alpha *= (0.80 + 0.20 * sin(uTime * 1.8 + seed * 4.0));
        }
      } else if (role < 5.5) {
        float subType = aExtra.w;
        float spT = (uTime - 2.05) / (3.72 - 2.05);
        float scT = (uTime - 3.72) / (4.48 - 3.72);
        float gaT = (uTime - 4.48) / (5.45 - 4.48);
        float absorb = 1.0 - ss(5.55, 7.65, uTime);

        if (uTime >= 1.55 && absorb > 0.001) {
          if (subType < 0.5) {
            float born = ss(1.55, 2.05, uTime);
            float alive = 1.0 - ss(3.65, 4.15, uTime);
            vec3 head = mix(vec3(0.0, -1.48, 0.0), cometPos(clamp01(spT)), ss(2.00, 2.15, uTime));
            head = rotY(head, rotAngle * 0.4);
            pos = head + vec3(aExtra.y, aExtra.z, 0.0) * (0.25 + 0.85 * ss(2.05, 2.55, uTime));
            alpha = born * alive;
          } else if (subType < 1.5) {
            if (uTime < 3.72) {
              float trailAge = spT - prog;
              if (trailAge >= 0.0 && trailAge < 0.52) {
                vec3 cp = cometPos(prog);
                float spread = trailAge * 0.42;
                pos = cp + vec3(aExtra.y, aExtra.z, sin(seed)) * spread;
                pos = rotY(pos, rotAngle * 0.4);
                alpha = (1.0 - trailAge / 0.52) * ss(0.0, 0.03, trailAge);
              }
            } else {
              vec3 burst = mix(cometPos(prog), aTarget, easeOut(clamp01(scT)));
              vec3 disc = rotY(aNebula, uTime * 1.15);
              pos = mix(burst, disc, easeOut(clamp01(gaT)));
              pos = rotY(pos, rotAngle * 0.5);
              alpha = absorb * (0.75 + 0.25 * sin(uTime * 5.0 + seed));
            }
          } else {
            float appear = ss(3.72, 4.35, uTime);
            vec3 burst = aTarget * 1.15;
            vec3 disc = rotY(aNebula, uTime * 1.35 + seed * 0.2);
            pos = mix(burst, disc, easeOut(clamp01(gaT)));
            pos = rotY(pos, rotAngle * 0.5);
            alpha = appear * absorb * 0.88;
          }
        }
      } else if (role < 6.5) {
        float speed = aExtra.y * (1.0 + uFinaleBoost * 0.45 + uWishBurst * 1.65);
        float sway = aExtra.z * (1.0 + uFinaleBoost * 0.35 + uWishBurst * 0.65);
        float yWrap = mod(aTarget.y - uTime * speed + 4.75, 9.5) - 4.75;
        float xSway = aTarget.x + sin(uTime * 0.55 + seed) * sway;
        pos = vec3(xSway, yWrap, aTarget.z);
        col *= (1.0 + uFinaleBoost * 0.55 + uWishBurst * 0.85);
        size *= (1.0 + uFinaleBoost * 0.25 + uWishBurst * 0.42);
        alpha = (0.55 + 0.45 * sin(uTime * 1.9 + seed * 3.0)) * (1.0 + uFinaleBoost * 0.35 + uWishBurst * 0.45);
      } else {
        // Role 7: Dreamy rising warm bokeh wish embers spiraling gently around the tree
        float appear = ss(6.2, 9.8, uTime);
        float rise = aExtra.y * (1.0 + uFinaleBoost * 0.4 + uWishBurst * 1.2);
        float rad = aExtra.z * (1.0 + uScatter * 0.65);
        float ang = aExtra.w + uTime * 0.16 + sin(uTime * 0.5 + seed) * 0.25;
        float cycle = fract(prog + uTime * rise * 0.16);
        float y = -1.9 + cycle * 4.7;
        pos = vec3(cos(ang) * rad, y, sin(ang) * rad);
        pos = rotY(pos, uUserRotY * 0.85);
        float edgeFade = sin(cycle * 3.14159265);
        float flicker = 0.55 + 0.45 * sin(uTime * 2.4 + seed * 4.0);
        col *= (1.0 + uFinaleBoost * 0.45 + uWishBurst * 0.75);
        size *= (1.0 + uFinaleBoost * 0.22 + uWishBurst * 0.35);
        alpha = appear * edgeFade * flicker * (0.48 + uBeat * 0.25 + uFinaleBoost * 0.35 + uWishBurst * 0.4);
      }

      // Smooth GPU Galaxy Scatter Morph (Double-tap: Tree <-> Starfield Photo Galaxy)
      if (uScatter > 0.001 && role < 5.5) {
        float sc = smoothstep(0.0, 1.0, uScatter);
        float swirlA = seed * 3.17 + prog * 9.42 + uTime * 0.14;
        float arm = floor(fract(seed * 7.13) * 3.0) * 2.0943951;
        float gRad = 1.45 + fract(seed * 13.71 + prog * 1.9) * 4.35;
        float gAng = arm + gRad * 0.68 + (fract(seed * 5.31) - 0.5) * 1.1 + uTime * 0.10;
        float gY = (fract(seed * 19.47) - 0.5) * (2.65 - gRad * 0.22) + sin(swirlA) * 0.24;
        vec3 galaxyPos = vec3(cos(gAng) * gRad, gY, sin(gAng) * gRad);
        galaxyPos = rotY(galaxyPos, uUserRotY * 0.9);

        vec3 midPos = rotY(pos, sc * (1.8 + fract(seed * 2.7) * 2.4));
        pos = mix(midPos, galaxyPos, sc);

        if (role > 2.5 && role < 3.5) {
          alpha *= (1.0 - sc * 0.88);
        } else if (role > 3.5 && role < 4.5) {
          alpha *= (1.0 - sc * 0.42);
        } else {
          col = mix(col, col * vec3(1.12, 1.08, 1.18), sc * 0.65);
        }
      }

      vec3 camP = pos;
      bool isTreeSpace = (role < 5.5 || role > 6.5);
      if (isTreeSpace) {
        camP = rotX(camP, uPitch);
      }
      camP.z -= uCamDist;
      camP.y -= uCamY;

      float fov = 2.08;
      float invZ = 1.0 / max(0.35, -camP.z);
      vec2 ndc = vec2(
        (camP.x * fov / uAspect) * invZ + (isTreeSpace ? uOffsetX : 0.0),
        (camP.y * fov) * invZ
      );

      gl_Position = vec4(ndc, clamp((-camP.z - 0.5) / 24.0, -1.0, 1.0), 1.0);

      float perspScale = (5.4 * invZ) * uDpr * (uCamDist / 6.25) * 0.92;
      float finalSize = size * perspScale;
      gl_PointSize = alpha <= 0.002 ? 0.0 : clamp(finalSize, 1.0, 42.0 * uDpr);

      // Visitor-customizable color theme. Preserve frost, highlights and white sparkles
      // by recoloring only chromatic particles instead of multiplying the whole scene.
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      float chroma = max(max(col.r, col.g), col.b) - min(min(col.r, col.g), col.b);
      float colorMask = smoothstep(0.055, 0.24, chroma);
      vec3 treeTint = uTreeColor * (0.52 + max(lum, 0.0) * 0.64);
      vec3 lightTint = uLightColor * (0.62 + max(lum, 0.0) * 0.68);

      if (role < 0.5) {
        if (shape > 0.5) {
          col = mix(col, lightTint, 0.58);
        } else {
          col = mix(col, treeTint, colorMask * 0.84);
        }
      } else if (role < 2.5) {
        col = mix(col, treeTint, max(0.34, colorMask) * 0.84);
      } else if (role < 4.5) {
        col = mix(col, treeTint, colorMask * 0.58);
      } else if (role < 5.5) {
        col = mix(col, treeTint, colorMask * 0.68);
      } else if (role > 6.5) {
        col = mix(col, lightTint, 0.82);
      }

      vColor = col;
      vAlpha = alpha;
      vShape = shape;
    }
  `;

  const PARTICLE_FS = `
    precision highp float;
    varying vec3 vColor;
    varying float vAlpha;
    varying float vShape;

    void main() {
      if (vAlpha <= 0.002) discard;

      vec2 p = gl_PointCoord * 2.0 - 1.0;
      float d2 = dot(p, p);
      if (d2 > 1.0) discard;

      float mask;
      if (vShape > 1.5) {
        // Silky soft depth-of-field bokeh orb (for rising wish embers)
        float soft = exp(-d2 * 2.4) * 0.68 + exp(-d2 * 7.5) * 0.32;
        mask = soft * smoothstep(1.0, 0.2, d2);
      } else if (vShape > 0.5) {
        float ax = abs(p.x);
        float ay = abs(p.y);
        float crossRay =
          exp(-ay * 10.5) * exp(-ax * 2.3) +
          exp(-ax * 10.5) * exp(-ay * 2.3);
        float core = exp(-d2 * 14.0);
        mask = clamp(core * 1.15 + crossRay * 0.68, 0.0, 1.0) * smoothstep(1.0, 0.55, d2);
      } else {
        float core = exp(-d2 * 10.5) * 0.88;
        float halo = exp(-d2 * 3.0) * 0.24;
        mask = (core + halo) * smoothstep(1.0, 0.45, d2);
      }

      float a = mask * vAlpha;
      gl_FragColor = vec4(vColor * a, a);
    }
  `;

  const QUAD_VS = `
    precision highp float;
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const BRIGHT_FS = `
    precision highp float;
    uniform sampler2D uTex;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(uTex, vUv).rgb;
      float lum = max(c.r, max(c.g, c.b));
      float soft = smoothstep(0.24, 0.92, lum);
      gl_FragColor = vec4(c * soft, 1.0);
    }
  `;

  const BLUR_FS = `
    precision highp float;
    uniform sampler2D uTex;
    uniform vec2 uDir;
    varying vec2 vUv;
    void main() {
      vec3 sum = texture2D(uTex, vUv).rgb * 0.227027;
      sum += texture2D(uTex, vUv + uDir * 1.384615).rgb * 0.316216;
      sum += texture2D(uTex, vUv - uDir * 1.384615).rgb * 0.316216;
      sum += texture2D(uTex, vUv + uDir * 3.230769).rgb * 0.070270;
      sum += texture2D(uTex, vUv - uDir * 3.230769).rgb * 0.070270;
      gl_FragColor = vec4(sum, 1.0);
    }
  `;

  const COMPOSITE_FS = `
    precision highp float;
    uniform sampler2D uScene;
    uniform sampler2D uBloomTight;
    uniform sampler2D uBloomWide;
    varying vec2 vUv;

    void main() {
      vec3 base = texture2D(uScene, vUv).rgb;
      vec3 tight = texture2D(uBloomTight, vUv).rgb;
      vec3 wide = texture2D(uBloomWide, vUv).rgb;

      vec3 hdr = base * 1.03 + tight * 0.65 + wide * 0.56;
      // Whisper-subtle midnight rose-plum atmospheric mist at base horizon (outer sky stays jet black)
      vec2 mistP = (vUv - vec2(0.45, 0.18)) * vec2(1.15, 2.35);
      float mist = exp(-dot(mistP, mistP) * 3.8);
      hdr += vec3(0.065, 0.018, 0.044) * mist;

      vec3 mapped = 1.0 - exp(-hdr * 1.18);
      mapped = pow(mapped, vec3(0.95));

      gl_FragColor = vec4(mapped, 1.0);
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error("Shader error:", gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error("Program link error:", gl.getProgramInfoLog(prog));
      return null;
    }
    return prog;
  }

  function createFBO(gl, width, height) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return ok ? { fbo, tex, width, height } : null;
  }

  /* ------------------------------------------------------------------------
     6. DOM Setup for noel.js, Greeting & Whisper Hint
     ------------------------------------------------------------------------ */
  const stage = document.getElementById("stage");
  const canvas = document.getElementById("scene-canvas");
  const codeLinesEl = document.getElementById("code-lines");
  const greetingPanelEl = document.getElementById("greeting-panel");
  const greetingTitleEl = document.getElementById("greeting-title");
  const greetingToEl = document.getElementById("greeting-to");
  const greetingPoemEl = document.getElementById("greeting-poem");
  const giftHotspot = document.getElementById("gift-hotspot");
  const whisperHint = document.getElementById("whisper-hint");

  greetingTitleEl.textContent = greeting.title;
  greetingToEl.textContent = greeting.to;
  greetingPoemEl.innerHTML = "";
  const poemLineEls = greeting.poem.map((line) => {
    const p = document.createElement("p");
    p.className = "poem-line";
    p.textContent = line;
    greetingPoemEl.appendChild(p);
    return p;
  });

  codeLinesEl.innerHTML = "";
  const codeRowEls = CODE_SCRIPT.map((item) => {
    const li = document.createElement("li");
    li.className = "code-row";
    li.innerHTML = `<span class="line-num">${item.num}</span><span class="line-content"></span>`;
    codeLinesEl.appendChild(li);
    return {
      li,
      content: li.querySelector(".line-content"),
      lastChars: -1,
      wasActive: false,
    };
  });

  let hasInteracted = false;
  let celebrationBannerUntil = 0;

  function updateWhisperHint() {
    if (!whisperHint) return;
    const now = performance.now();
    const inBanner = now < celebrationBannerUntil;
    const ready = state.time >= 14.8 || state.targetScatter > 0.5 || inBanner;
    whisperHint.classList.toggle("visible", ready);
    whisperHint.classList.toggle("soft", ready && hasInteracted && !inBanner);
    if (inBanner) {
      whisperHint.textContent = "✨ 已签收 · 2027 也要一起走 ✨";
    } else {
      whisperHint.textContent =
        state.targetScatter > 0.5
          ? "轻点照片 放大回忆 · 双击星空 返回圣诞树"
          : "双击星空 展开回忆照片墙";
    }
  }

  function updateCodeAndGreeting(timeSec) {
    let activeIdx = 0;
    for (let i = 0; i < CODE_SCRIPT.length; i++) {
      if (timeSec >= CODE_SCRIPT[i].start) activeIdx = i;
    }

    for (let i = 0; i < CODE_SCRIPT.length; i++) {
      const spec = CODE_SCRIPT[i];
      const row = codeRowEls[i];
      const visible = timeSec >= spec.start;
      row.li.classList.toggle("visible", visible);
      const isActive = visible && i === activeIdx;
      row.li.classList.toggle("active", isActive);

      if (!visible) {
        if (row.lastChars !== 0) {
          row.content.innerHTML = "";
          row.lastChars = 0;
        }
        row.wasActive = false;
        continue;
      }

      const dur = Math.max(0.01, spec.end - spec.start);
      const frac = clamp((timeSec - spec.start) / dur, 0, 1);
      const chars = Math.floor(frac * spec.text.length);
      if (chars !== row.lastChars || isActive !== row.wasActive) {
        const sliced = spec.text.slice(0, chars);
        const caret = isActive ? '<span class="caret" aria-hidden="true"></span>' : "";
        row.content.innerHTML = highlightLine(sliced) + caret;
        row.lastChars = chars;
        row.wasActive = isActive;
      }
    }

    greetingTitleEl.classList.toggle("revealed", timeSec >= T_WRITE_START);
    greetingToEl.classList.toggle("revealed", timeSec >= T_WRITE_START + 0.65);
    for (let i = 0; i < poemLineEls.length; i++) {
      poemLineEls[i].classList.toggle(
        "revealed",
        timeSec >= T_WRITE_START + 1.15 + i * 0.42
      );
    }
    updateWhisperHint();
  }

  /* ------------------------------------------------------------------------
     7. Initialize WebGL Renderer & Dual-Scale HDR Bloom
     ------------------------------------------------------------------------ */
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: true,
    powerPreference: "high-performance",
  });

  if (!gl) {
    document.body.innerHTML =
      '<div style="color:#fff;padding:40px;text-align:center;font-family:sans-serif">当前浏览器暂不支持 WebGL 3D 渲染</div>';
    return;
  }

  const particleProg = createProgram(gl, PARTICLE_VS, PARTICLE_FS);
  const brightProg = createProgram(gl, QUAD_VS, BRIGHT_FS);
  const blurProg = createProgram(gl, QUAD_VS, BLUR_FS);
  const compositeProg = createProgram(gl, QUAD_VS, COMPOSITE_FS);

  const sceneData = buildSceneData();

  function makeBuffer(data) {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buf;
  }

  const bufTarget = makeBuffer(sceneData.aTarget);
  const bufNebula = makeBuffer(sceneData.aNebula);
  const bufColor = makeBuffer(sceneData.aColor);
  const bufMeta = makeBuffer(sceneData.aMeta);
  const bufExtra = makeBuffer(sceneData.aExtra);
  const quadBuf = makeBuffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));

  const locP = {
    aTarget: gl.getAttribLocation(particleProg, "aTarget"),
    aNebula: gl.getAttribLocation(particleProg, "aNebula"),
    aColor: gl.getAttribLocation(particleProg, "aColor"),
    aMeta: gl.getAttribLocation(particleProg, "aMeta"),
    aExtra: gl.getAttribLocation(particleProg, "aExtra"),
    uTime: gl.getUniformLocation(particleProg, "uTime"),
    uDpr: gl.getUniformLocation(particleProg, "uDpr"),
    uAspect: gl.getUniformLocation(particleProg, "uAspect"),
    uRotY: gl.getUniformLocation(particleProg, "uRotY"),
    uUserRotY: gl.getUniformLocation(particleProg, "uUserRotY"),
    uPitch: gl.getUniformLocation(particleProg, "uPitch"),
    uCamDist: gl.getUniformLocation(particleProg, "uCamDist"),
    uCamY: gl.getUniformLocation(particleProg, "uCamY"),
    uOffsetX: gl.getUniformLocation(particleProg, "uOffsetX"),
    uScatter: gl.getUniformLocation(particleProg, "uScatter"),
    uBeat: gl.getUniformLocation(particleProg, "uBeat"),
    uFinaleBoost: gl.getUniformLocation(particleProg, "uFinaleBoost"),
    uWishBurst: gl.getUniformLocation(particleProg, "uWishBurst"),
    uTreeColor: gl.getUniformLocation(particleProg, "uTreeColor"),
    uLightColor: gl.getUniformLocation(particleProg, "uLightColor"),
  };

  let fboScene = null, fboBloomA = null, fboBloomB = null, fboBloomC = null, fboBloomD = null;
  let useBloom = true;
  let renderW = 1, renderH = 1, dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderW = Math.max(2, Math.floor(window.innerWidth * dpr));
    renderH = Math.max(2, Math.floor(window.innerHeight * dpr));
    canvas.width = renderW;
    canvas.height = renderH;

    const halfW = Math.max(2, renderW >> 1);
    const halfH = Math.max(2, renderH >> 1);
    const quarterW = Math.max(2, renderW >> 2);
    const quarterH = Math.max(2, renderH >> 2);

    fboScene = createFBO(gl, renderW, renderH);
    fboBloomA = createFBO(gl, halfW, halfH);
    fboBloomB = createFBO(gl, halfW, halfH);
    fboBloomC = createFBO(gl, quarterW, quarterH);
    fboBloomD = createFBO(gl, quarterW, quarterH);
    useBloom = !!(fboScene && fboBloomA && fboBloomB && fboBloomC && fboBloomD);
  }

  window.addEventListener("resize", resize);
  resize();

  function bindParticleAttribs() {
    const binds = [
      [locP.aTarget, bufTarget, 3],
      [locP.aNebula, bufNebula, 3],
      [locP.aColor, bufColor, 3],
      [locP.aMeta, bufMeta, 4],
      [locP.aExtra, bufExtra, 4],
    ];
    for (const [loc, buf, size] of binds) {
      if (loc < 0) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    }
  }

  function drawQuad(prog) {
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /* ------------------------------------------------------------------------
     8. Responsive Camera Framing & Render Loop
     ------------------------------------------------------------------------ */
  const state = {
    time: 0,
    paused: false,
    rotY: 0,
    targetUserRotY: 0,
    userRotY: 0,
    targetPitch: 0.09,
    pitch: 0.09,
    targetZoom: 1.0,
    zoom: 1.0,
    targetScatter: 0.0,
    scatter: 0.0,
    beat: 0.0,
    targetFinaleBoost: 0.0,
    finaleBoost: 0.0,
    wishBurst: 0.0,
  };

  const frameListeners = [];

  function setScatterTarget(val, immediate = false) {
    state.targetScatter = clamp(val, 0, 1);
    if (immediate) state.scatter = state.targetScatter;
    if (state.targetScatter > 0.5 && state.time < 14.4) {
      state.time = 15.0;
      greetingPanelEl.classList.add("instant-reveal");
    }
    if (state.targetScatter < 0.5 && window.NoelPhotoWall && window.NoelPhotoWall.closeSpotlight) {
      window.NoelPhotoWall.closeSpotlight();
    }
    stage.classList.toggle("galaxy-mode", state.targetScatter > 0.5);
    updateWhisperHint();
  }

  function replay() {
    greetingPanelEl.classList.remove("instant-reveal");
    state.time = 0;
    state.paused = false;
    setScatterTarget(0, true);
    updateCodeAndGreeting(0);
  }

  function computeCameraParams(aspect) {
    const isPortrait = aspect < 1.0;
    // Ensure entire spruce skirt & orbiting Polaroids fit unclipped on narrow phone screens
    const baseDistTree = isPortrait ? Math.max(7.2, 4.35 / Math.max(0.42, aspect)) : 6.25;
    const baseDistGalaxy = isPortrait ? Math.max(6.8, 3.85 / Math.max(0.42, aspect)) : 6.25;
    const baseDist = baseDistTree + (baseDistGalaxy - baseDistTree) * state.scatter;

    // On portrait phones, gently elevate tree above the bottom greeting block with breathing room below noel.js
    const camYTree = isPortrait ? -0.34 : 0.14;
    const camYGalaxy = 0.0;
    const camY = camYTree + (camYGalaxy - camYTree) * state.scatter;

    // On desktop widescreen, offset slightly left so noel.js & greeting frame symmetrically
    const baseOffsetX = aspect >= 1.15 ? -0.11 : 0.0;
    const offsetX = baseOffsetX * (1.0 - state.scatter * 0.92);

    return {
      camDist: baseDist / state.zoom,
      camY,
      offsetX,
      isPortrait,
    };
  }

  function updateGiftHotspot(cam) {
    if (!giftHotspot) return;
    const canReplay = state.time >= 14.5 && state.scatter < 0.15;
    giftHotspot.classList.toggle("active", canReplay);
    if (!canReplay) return;

    // Project base gift center (0, -1.76, 0.46) to screen coordinates
    const cosY = Math.cos(state.userRotY), sinY = Math.sin(state.userRotY);
    const cosP = Math.cos(state.pitch), sinP = Math.sin(state.pitch);
    const gx = -0.46 * sinY;
    const gz0 = 0.46 * cosY;
    const gy = -1.76 * cosP - gz0 * sinP;
    const gz = -1.76 * sinP + gz0 * cosP;
    const cz = gz - cam.camDist;
    const cy = gy - cam.camY;
    if (cz >= -0.4) return;
    const invZ = 1.0 / -cz;
    const ndcX = (gx * 2.08 / cam.aspect) * invZ + cam.offsetX;
    const ndcY = (cy * 2.08) * invZ;
    giftHotspot.style.left = `${((ndcX * 0.5 + 0.5) * cam.width).toFixed(1)}px`;
    giftHotspot.style.top = `${((0.5 - ndcY * 0.5) * cam.height).toFixed(1)}px`;
  }

  function drawFrame() {
    const aspect = renderW / renderH;
    const { camDist, camY, offsetX, isPortrait } = computeCameraParams(aspect);

    if (useBloom) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fboScene.fbo);
      gl.viewport(0, 0, fboScene.width, fboScene.height);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, renderW, renderH);
    }

    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    gl.useProgram(particleProg);
    bindParticleAttribs();

    gl.uniform1f(locP.uTime, state.time);
    gl.uniform1f(locP.uDpr, dpr);
    gl.uniform1f(locP.uAspect, aspect);
    gl.uniform1f(locP.uRotY, state.rotY + state.userRotY);
    gl.uniform1f(locP.uUserRotY, state.userRotY);
    gl.uniform1f(locP.uPitch, state.pitch);
    gl.uniform1f(locP.uCamDist, camDist);
    gl.uniform1f(locP.uCamY, camY);
    gl.uniform1f(locP.uOffsetX, offsetX);
    gl.uniform1f(locP.uScatter, state.scatter);
    gl.uniform1f(locP.uBeat, state.beat);
    gl.uniform1f(locP.uFinaleBoost, state.finaleBoost);
    gl.uniform1f(locP.uWishBurst, state.wishBurst);
    gl.uniform3fv(locP.uTreeColor, themeColors.tree);
    gl.uniform3fv(locP.uLightColor, themeColors.lights);

    gl.drawArrays(gl.POINTS, 0, sceneData.total);

    const camSnap = {
      time: state.time,
      rotY: state.rotY + state.userRotY,
      userRotY: state.userRotY,
      pitch: state.pitch,
      zoom: state.zoom,
      camDist,
      camY,
      offsetX,
      aspect,
      isPortrait,
      scatter: state.scatter,
      width: window.innerWidth,
      height: window.innerHeight,
    };

    updateGiftHotspot(camSnap);
    for (const cb of frameListeners) cb(camSnap);

    if (!useBloom) return;

    gl.disable(gl.BLEND);

    // Bright-pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, fboBloomA.fbo);
    gl.viewport(0, 0, fboBloomA.width, fboBloomA.height);
    gl.useProgram(brightProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fboScene.tex);
    gl.uniform1i(gl.getUniformLocation(brightProg, "uTex"), 0);
    drawQuad(brightProg);

    // Tight Gaussian Blur
    gl.useProgram(blurProg);
    const uBlurTex = gl.getUniformLocation(blurProg, "uTex");
    const uBlurDir = gl.getUniformLocation(blurProg, "uDir");
    gl.uniform1i(uBlurTex, 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fboBloomB.fbo);
    gl.viewport(0, 0, fboBloomB.width, fboBloomB.height);
    gl.bindTexture(gl.TEXTURE_2D, fboBloomA.tex);
    gl.uniform2f(uBlurDir, 1.4 / fboBloomA.width, 0.0);
    drawQuad(blurProg);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fboBloomA.fbo);
    gl.viewport(0, 0, fboBloomA.width, fboBloomA.height);
    gl.bindTexture(gl.TEXTURE_2D, fboBloomB.tex);
    gl.uniform2f(uBlurDir, 0.0, 1.4 / fboBloomA.height);
    drawQuad(blurProg);

    // Wide Gaussian Blur
    gl.bindFramebuffer(gl.FRAMEBUFFER, fboBloomC.fbo);
    gl.viewport(0, 0, fboBloomC.width, fboBloomC.height);
    gl.bindTexture(gl.TEXTURE_2D, fboBloomA.tex);
    gl.uniform2f(uBlurDir, 1.8 / fboBloomC.width, 0.0);
    drawQuad(blurProg);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fboBloomD.fbo);
    gl.viewport(0, 0, fboBloomD.width, fboBloomD.height);
    gl.bindTexture(gl.TEXTURE_2D, fboBloomC.tex);
    gl.uniform2f(uBlurDir, 0.0, 1.8 / fboBloomD.height);
    drawQuad(blurProg);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fboBloomC.fbo);
    gl.bindTexture(gl.TEXTURE_2D, fboBloomD.tex);
    gl.uniform2f(uBlurDir, 2.6 / fboBloomC.width, 0.0);
    drawQuad(blurProg);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fboBloomD.fbo);
    gl.bindTexture(gl.TEXTURE_2D, fboBloomC.tex);
    gl.uniform2f(uBlurDir, 0.0, 2.6 / fboBloomD.height);
    drawQuad(blurProg);

    // Final Filmic Composite
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, renderW, renderH);
    gl.useProgram(compositeProg);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fboScene.tex);
    gl.uniform1i(gl.getUniformLocation(compositeProg, "uScene"), 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, fboBloomA.tex);
    gl.uniform1i(gl.getUniformLocation(compositeProg, "uBloomTight"), 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, fboBloomD.tex);
    gl.uniform1i(gl.getUniformLocation(compositeProg, "uBloomWide"), 2);

    drawQuad(compositeProg);
  }

  let lastFrameMs = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, (now - lastFrameMs) / 1000);
    lastFrameMs = now;

    if (!state.paused) {
      state.time += dt;
      state.rotY += dt * 0.24;
    }

    state.userRotY += (state.targetUserRotY - state.userRotY) * 0.1;
    state.pitch += (state.targetPitch - state.pitch) * 0.1;
    state.zoom += (state.targetZoom - state.zoom) * 0.1;
    state.scatter += (state.targetScatter - state.scatter) * 0.075;
    state.finaleBoost += (state.targetFinaleBoost - state.finaleBoost) * 0.055;
    // Linger luxuriously (~10s) during the grand tree celebration finale
    state.wishBurst *= Math.pow(0.84, dt);
    if (state.wishBurst < 0.002) state.wishBurst = 0;

    updateCodeAndGreeting(state.time);
    drawFrame();
    requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------------------
     9. Seamless Desktop & Mobile Touch Gestures (Zero Buttons Needed)
        - Single drag: Orbit 3D view
        - Two-finger pinch / mouse wheel: Zoom
        - Double-tap / double-click sky: Toggle Tree <-> Starfield Photo Galaxy
        - Tap base gift box: Replay opening choreography
     ------------------------------------------------------------------------ */
  const pointers = new Map();
  let lastTapTime = 0;
  let lastTapX = 0;
  let lastTapY = 0;
  let downX = 0;
  let downY = 0;
  let movedDist = 0;
  let lastPinchDist = 0;

  function toggleGalaxy(tapX, tapY) {
    hasInteracted = true;
    setScatterTarget(state.targetScatter > 0.5 ? 0 : 1);
    window.dispatchEvent(
      new CustomEvent("noel:galaxy-toggle", { detail: { x: tapX, y: tapY } })
    );
  }

  let lastPointerDragAt = 0;

  stage.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".photo-spotlight, .polaroid-card, .gift-hotspot, .top-orbs")) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      downX = e.clientX;
      downY = e.clientY;
      movedDist = 0;
    } else if (pointers.size === 2) {
      const [a, b] = Array.from(pointers.values());
      lastPinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });

  window.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 1) {
      movedDist += Math.hypot(dx, dy);
      if (movedDist > 3) lastPointerDragAt = performance.now();
      state.targetUserRotY += dx * 0.0075;
      state.targetPitch = clamp(state.targetPitch + dy * 0.0042, -0.35, 0.55);
    } else if (pointers.size === 2) {
      const [a, b] = Array.from(pointers.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (lastPinchDist > 0) {
        state.targetZoom = clamp(state.targetZoom * (dist / lastPinchDist), 0.72, 1.55);
      }
      lastPinchDist = dist;
      movedDist = 999;
    }
  });

  window.addEventListener("pointerup", (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinchDist = 0;

    // Detect clean double-tap / double-click on the sky
    if (pointers.size === 0 && movedDist < 12) {
      const now = performance.now();
      const dt = now - lastTapTime;
      const tapDist = Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY);
      if (dt < 340 && tapDist < 38) {
        lastTapTime = 0;
        toggleGalaxy(e.clientX, e.clientY);
      } else {
        lastTapTime = now;
        lastTapX = e.clientX;
        lastTapY = e.clientY;
      }
    }
  });

  window.addEventListener("pointercancel", (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinchDist = 0;
  });

  stage.addEventListener(
    "wheel",
    (e) => {
      if (e.target.closest(".photo-spotlight")) return;
      e.preventDefault();
      state.targetZoom = clamp(state.targetZoom - e.deltaY * 0.0008, 0.72, 1.55);
    },
    { passive: false }
  );

  if (giftHotspot) {
    giftHotspot.addEventListener("click", (e) => {
      e.stopPropagation();
      replay();
    });
  }

  // Subtle keyboard conveniences on desktop
  window.addEventListener("keydown", (e) => {
    const target = e.target;
    const isTyping =
      target instanceof HTMLElement &&
      (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName));
    if (isTyping || (target instanceof HTMLElement && target.closest("dialog[open]"))) return;
    if (document.querySelector("dialog.customize-dialog[open]")) return;
    const envelope = document.getElementById("envelope-overlay");
    if (envelope && !envelope.hidden) return;

    if (e.key === "r" || e.key === "R") replay();
    else if (e.key === " ") {
      e.preventDefault();
      toggleGalaxy();
    }
  });

  window.NoelApp = {
    onFrame(cb) {
      frameListeners.push(cb);
    },
    isGalaxy() {
      return state.targetScatter > 0.5 && state.scatter > 0.55;
    },
    setScatter(val, immediate = false) {
      const prev = state.targetScatter;
      setScatterTarget(val, immediate);
      if (!immediate && Math.abs(state.targetScatter - prev) > 0.4) {
        window.dispatchEvent(new CustomEvent("noel:galaxy-toggle", { detail: {} }));
      }
    },
    setTargetOrbit(yaw, pitch) {
      // Yield politely while mouse/touch drag is active so both controls feel silky & conflict-free
      if (pointers.size > 0 || performance.now() - lastPointerDragAt < 1100) return;
      state.targetUserRotY = yaw;
      state.targetPitch = clamp(pitch, -0.35, 0.55);
    },
    nudgeOrbit(deltaYaw) {
      state.targetUserRotY += deltaYaw;
    },
    setMusicEnergy(val) {
      state.beat = clamp(val, 0, 1);
    },
    setFinaleBoost(val) {
      state.targetFinaleBoost = clamp(val, 0, 1);
    },
    setColors(colors = {}) {
      if (typeof colors === "string") {
        themeColors.tree = parseThemeColor(colors, themeColors.tree);
      } else {
        if (colors.tree) themeColors.tree = parseThemeColor(colors.tree, themeColors.tree);
        if (colors.lights) themeColors.lights = parseThemeColor(colors.lights, themeColors.lights);
      }
    },
    getColors() {
      const toHex = (rgb) =>
        "#" + rgb.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, "0")).join("");
      return { tree: toHex(themeColors.tree), lights: toHex(themeColors.lights) };
    },
    triggerWishBurst() {
      state.wishBurst = 1.0;
      celebrationBannerUntil = performance.now() + 10500;
      updateWhisperHint();
    },
    getRecipient() {
      return greeting.to;
    },
    startExperience() {
      state.time = 0;
      state.paused = false;
      updateCodeAndGreeting(0);
    },
    toggleGalaxy,
    replay,
    redraw: drawFrame,
  };

  window.__noelSeek = (sec, opts = {}) => {
    state.time = sec;
    state.rotY = sec * 0.24;
    if (typeof opts.paused === "boolean") state.paused = opts.paused;
    if (typeof opts.scatter === "number") setScatterTarget(opts.scatter, true);
    greetingPanelEl.classList.add("instant-reveal");
    updateCodeAndGreeting(state.time);
    drawFrame();
  };

  const initParams = new URLSearchParams(window.location.search);
  const hasSplashEl = !!document.getElementById("intro-splash");
  if (initParams.has("t")) {
    const tVal = parseFloat(initParams.get("t"));
    if (!Number.isNaN(tVal)) {
      state.time = tVal;
      state.rotY = tVal * 0.24;
      state.paused = initParams.get("pause") === "1";
      greetingPanelEl.classList.add("instant-reveal");
    }
  } else if (hasSplashEl && initParams.get("skipSplash") !== "1") {
    // Wait cleanly at t=0 until visitor clicks the opening splash screen
    state.paused = true;
  }
  if (initParams.has("scatter")) {
    const sVal = parseFloat(initParams.get("scatter"));
    if (!Number.isNaN(sVal)) setScatterTarget(sVal, true);
  }

  updateCodeAndGreeting(state.time);
  requestAnimationFrame(tick);
})();
