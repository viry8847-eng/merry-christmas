/* ==========================================================================
   hand-gesture.js — Balanced, Ergonomic 4-Gesture MediaPipe Controller
   Sweet spot between effortless triggering and rock-solid anti-misfire:
     - 🖐 Five fingers open: expand Photo Wall (in Tree) / open focused photo
     - 👌→👆👍 Thumb + Index spread (pinch-to-spread OR steady L-shape aim):
       aim the golden starlight dot at any specific Polaroid in Galaxy Photo Wall
       and spread thumb + index to open that exact photo!
     - ☝️ One-finger left/right swipe: switch photos or spin Galaxy Photo Wall
     - ✊ Closed fist: close photo / gather back into Christmas Tree
     - Draggable camera PiP with mirrored live video and hand-landmark overlay.
   ========================================================================== */

(() => {
  "use strict";

  const app = window.NoelApp;
  const wall = window.NoelPhotoWall;
  const orb = document.getElementById("gesture-orb");
  const video = document.getElementById("gesture-video");
  const toastEl = document.getElementById("gesture-toast");
  const cursorEl = document.getElementById("gesture-cursor");
  const pip = document.getElementById("gesture-pip");
  const pipDrag = document.getElementById("gesture-pip-drag");
  const pipClose = document.getElementById("gesture-pip-close");
  const pipStatus = document.getElementById("gesture-pip-status");
  const landmarkCanvas = document.getElementById("gesture-landmarks");
  const landmarkCtx = landmarkCanvas ? landmarkCanvas.getContext("2d") : null;

  if (!app || !orb || !video) return;

  const PREVIEW_W = 320;
  const PREVIEW_H = 240;
  const HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20],
    [0, 17],
  ];
  const POSE_LABELS = {
    OPEN: "张开手掌",
    CLOSED: "握拳",
    ONE_FINGER: "单指滑动",
    PINCH: "捏合",
    THUMB_INDEX_OPEN: "拇指食指展开",
  };

  if (landmarkCanvas) {
    landmarkCanvas.width = PREVIEW_W;
    landmarkCanvas.height = PREVIEW_H;
  }

  let active = false;
  let starting = false;
  let startGeneration = 0;
  let stream = null;
  let landmarker = null;
  let rafId = 0;
  let lastVideoTime = -1;
  let toastTimer = null;
  let bloomTimer = null;

  // Rolling 5-frame majority vote for OPEN / CLOSED (fast ~160ms + flicker immune)
  const VOTE_WINDOW = 5;
  const VOTE_NEEDED = 4;
  let poseHistory = [];
  let latchedPose = "NEUTRAL";
  let actionCooldownUntil = 0;

  // Forgiving one-finger swipe tracker
  let swipeCooldownUntil = 0;
  let indexTrack = [];
  let missedPointFrames = 0;

  // Smooth starlight aim + thumb-index spread tracker (Galaxy Photo Wall only)
  let smoothAimX = 0.5;
  let smoothAimY = 0.5;
  let hasAimInit = false;

  // Way A: Dynamic Pinch -> Spread (🤏 -> 👆👍)
  let pinchSeenAt = 0;
  let minPinchDist = 99;
  let pinchLockUntil = 0;
  let spreadConfirm = 0;

  // Way B: Steady L-shape Thumb+Index Open hold (👆👍)
  let spreadHoldStart = 0;
  let spreadHoldFrames = 0;
  let spreadHoldOriginX = 0;
  let spreadHoldOriginY = 0;

  const ACTION_COOLDOWN_MS = 820;
  const SWIPE_COOLDOWN_MS = 620;
  const SWIPE_WINDOW_MS = 480;
  const SWIPE_MIN_DX = 0.105; // Comfortable wrist flick across ~11% of frame

  const PINCH_SPREAD_WINDOW_MS = 850;
  const STATIC_SPREAD_HOLD_MS = 360;
  const STATIC_SPREAD_MAX_DRIFT = 0.075;

  function showToast(msg, ms = 1800) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, ms);
  }

  function setPreviewStatus(text, hasHand = false) {
    if (pipStatus && pipStatus.textContent !== text) pipStatus.textContent = text;
    if (pip) pip.classList.toggle("has-hand", hasHand);
  }

  function clearHandPreview() {
    if (landmarkCtx) landmarkCtx.clearRect(0, 0, PREVIEW_W, PREVIEW_H);
  }

  function drawHandPreview(lm, info) {
    if (!landmarkCtx || !Array.isArray(lm) || lm.length < 21) return;
    const ctx = landmarkCtx;
    const vw = video.videoWidth || 4;
    const vh = video.videoHeight || 3;
    const scale = Math.max(PREVIEW_W / vw, PREVIEW_H / vh);
    const drawW = vw * scale;
    const drawH = vh * scale;
    const offsetX = (PREVIEW_W - drawW) * 0.5;
    const offsetY = (PREVIEW_H - drawH) * 0.5;

    // The <video> is mirrored with CSS, so mirror landmark X to match it.
    const points = lm.map((point) => ({
      x: PREVIEW_W - (offsetX + point.x * drawW),
      y: offsetY + point.y * drawH,
    }));

    const color =
      info.pose === "OPEN" ? "#a8f0c6" :
      info.pose === "CLOSED" ? "#ff9fb8" :
      info.pose === "PINCH" || info.pose === "THUMB_INDEX_OPEN" ? "#ffd58f" :
      "#ffe7c4";

    ctx.clearRect(0, 0, PREVIEW_W, PREVIEW_H);
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    ctx.globalAlpha = 0.9;

    for (const [from, to] of HAND_CONNECTIONS) {
      const a = points[from];
      const b = points[to];
      if (!a || !b) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    ctx.shadowBlur = 8;
    ctx.fillStyle = "#fff8ec";
    for (const point of points) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 2.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    setPreviewStatus(POSE_LABELS[info.pose] || "已检测到手", true);
  }

  function showPreview() {
    if (!pip) return;
    pip.hidden = false;
    clampPipPosition();
  }

  function hidePreview() {
    if (pip) pip.hidden = true;
    clearHandPreview();
  }

  function clampPipPosition() {
    if (!pip || pip.hidden || pip.style.left === "") return;
    const rect = pip.getBoundingClientRect();
    const width = pip.offsetWidth || 178;
    const height = pip.offsetHeight || 160;
    const x = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const y = Math.max(8, Math.min(rect.top, window.innerHeight - 42));
    pip.style.left = `${x}px`;
    pip.style.top = `${y}px`;
  }

  if (pipClose) {
    pipClose.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      stop(false);
    });
  }

  if (pipDrag && pip) {
    let drag = null;
    pipDrag.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || event.target.closest("button")) return;
      const rect = pip.getBoundingClientRect();
      pip.style.right = "auto";
      pip.style.left = `${rect.left}px`;
      pip.style.top = `${rect.top}px`;
      drag = {
        pointerId: event.pointerId,
        offsetX: event.clientX - rect.left,
        offsetY: event.clientY - rect.top,
      };
      pipDrag.setPointerCapture(event.pointerId);
      event.preventDefault();
    });

    pipDrag.addEventListener("pointermove", (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const width = pip.offsetWidth;
      const height = pip.offsetHeight;
      const x = Math.max(8, Math.min(event.clientX - drag.offsetX, window.innerWidth - width - 8));
      const y = Math.max(8, Math.min(event.clientY - drag.offsetY, window.innerHeight - 42));
      pip.style.left = `${x}px`;
      pip.style.top = `${y}px`;
    });

    const endDrag = (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      if (pipDrag.hasPointerCapture(event.pointerId)) pipDrag.releasePointerCapture(event.pointerId);
      drag = null;
    };
    pipDrag.addEventListener("pointerup", endDrag);
    pipDrag.addEventListener("pointercancel", endDrag);
    window.addEventListener("resize", clampPipPosition);
  }

  function dist2D(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function mapCamToScreen(rawVal, margin = 0.14) {
    const span = 1 - margin * 2;
    const mapped = (rawVal - margin) / span;
    return Math.max(0.02, Math.min(0.98, mapped));
  }

  function hideCursor() {
    if (cursorEl) {
      cursorEl.classList.remove("visible", "pinching", "spreading");
    }
    if (wall && typeof wall.clearAim === "function") {
      wall.clearAim();
    }
    hasAimInit = false;
  }

  function resetSpreadState() {
    pinchSeenAt = 0;
    minPinchDist = 99;
    pinchLockUntil = 0;
    spreadConfirm = 0;
    spreadHoldStart = 0;
    spreadHoldFrames = 0;
  }

  function analyzeHand(lm) {
    const wrist = lm[0];
    const palm = Math.max(0.035, dist2D(wrist, lm[9]));

    const rIdx = dist2D(lm[8], wrist) / Math.max(0.02, dist2D(lm[6], wrist));
    const rMid = dist2D(lm[12], wrist) / Math.max(0.02, dist2D(lm[10], wrist));
    const rRing = dist2D(lm[16], wrist) / Math.max(0.02, dist2D(lm[14], wrist));
    const rPink = dist2D(lm[20], wrist) / Math.max(0.02, dist2D(lm[18], wrist));

    const thumbIdxDist = dist2D(lm[4], lm[8]) / palm;
    const thumbAbduct = dist2D(lm[4], lm[5]) / palm;
    const thumbMidSep = dist2D(lm[4], lm[9]) / palm;
    const idxToMcp = dist2D(lm[8], lm[5]) / palm;

    const ratios = [rIdx, rMid, rRing, rPink];
    let extCount = 0;
    let strongExt = 0;
    for (const r of ratios) {
      if (r > 1.11) extCount++;
      if (r > 1.17) strongExt++;
    }
    const avg = (rIdx + rMid + rRing + rPink) * 0.25;

    // Pinch (🤏 or 👌): thumb tip & index tip brought together with index reaching forward (not a tight fist)
    const isPinch = thumbIdxDist < 0.50 && rIdx > 1.02 && idxToMcp > 0.42;

    // Thumb + Index spread open (👆👍 L-shape): index + thumb wide apart, other 3 fingers curled
    const isThumbIndexOpen =
      rIdx > 1.13 &&
      rMid < 1.16 &&
      rRing < 1.14 &&
      rPink < 1.17 &&
      thumbIdxDist >= 0.88 &&
      thumbAbduct >= 0.54 &&
      thumbMidSep >= 0.62;

    let pose = "NEUTRAL";
    if (isPinch) {
      pose = "PINCH";
    } else if (isThumbIndexOpen) {
      pose = "THUMB_INDEX_OPEN";
    } else if (
      rIdx > 1.14 &&
      rIdx - rMid > 0.13 &&
      rIdx - rRing > 0.14 &&
      rMid < 1.16 &&
      rRing < 1.14
    ) {
      pose = "ONE_FINGER";
    } else if (extCount >= 3 && strongExt >= 2) {
      pose = "OPEN";
    } else if (extCount === 0 || (extCount <= 1 && avg < 1.07 && rIdx < 1.10)) {
      pose = "CLOSED";
    }

    return {
      pose,
      isPinch,
      isThumbIndexOpen,
      thumbIdxDist,
      extCount,
    };
  }

  function majorityPose() {
    if (poseHistory.length < VOTE_WINDOW) return null;
    const counts = { OPEN: 0, CLOSED: 0, NEUTRAL: 0 };
    for (const p of poseHistory) {
      if (counts[p] !== undefined) counts[p]++;
    }
    if (counts.OPEN >= VOTE_NEEDED) return "OPEN";
    if (counts.CLOSED >= VOTE_NEEDED) return "CLOSED";
    if (counts.NEUTRAL >= 3) return "NEUTRAL";
    return null;
  }

  function openSpecificPhoto(now) {
    if (!wall || typeof wall.openTargeted !== "function") return false;
    const openedIdx = wall.openTargeted();
    if (openedIdx < 0) return false;

    actionCooldownUntil = now + 920;
    swipeCooldownUntil = now + 680;
    latchedPose = "OPEN";
    poseHistory = [];
    resetSpreadState();

    if (cursorEl) {
      cursorEl.classList.remove("pinching");
      cursorEl.classList.add("spreading");
      clearTimeout(bloomTimer);
      bloomTimer = setTimeout(() => {
        cursorEl.classList.remove("visible", "spreading");
      }, 260);
    }

    showToast(`✨ 打开第 ${openedIdx + 1} 张照片`, 1500);
    return true;
  }

  function handleIndexSwipe(lm, now) {
    if (now < swipeCooldownUntil) return false;
    const tipX = lm[8].x;
    indexTrack.push({ x: tipX, t: now });
    while (indexTrack.length && now - indexTrack[0].t > SWIPE_WINDOW_MS) {
      indexTrack.shift();
    }
    if (indexTrack.length < 3) return false;

    const dx = tipX - indexTrack[0].x;
    if (Math.abs(dx) < SWIPE_MIN_DX) return false;

    // Raw front camera X is unmirrored: swiping real hand LEFT increases raw X (+dx)
    const swipedLeft = dx > 0;
    indexTrack = [];
    swipeCooldownUntil = now + SWIPE_COOLDOWN_MS;
    actionCooldownUntil = now + 480;
    resetSpreadState();

    if (wall && wall.isSpotlightOpen()) {
      if (wall.isFinaleOpen && wall.isFinaleOpen()) return true;
      if (swipedLeft) {
        wall.nextPhoto();
        showToast("☝️ 下一张", 1200);
      } else {
        wall.prevPhoto();
        showToast("☝️ 上一张", 1200);
      }
      return true;
    } else if (app.isGalaxy && app.isGalaxy()) {
      if (typeof app.nudgeOrbit === "function") {
        app.nudgeOrbit(swipedLeft ? -0.82 : 0.82);
      }
      showToast(swipedLeft ? "☝️ 切换下一张" : "☝️ 切换上一张", 1200);
      return true;
    }
    return false;
  }

  function handleGalaxyAimAndSpread(lm, info, now) {
    const inGalaxy = !!(app.isGalaxy && app.isGalaxy());
    const spotlightOpen = !!(wall && wall.isSpotlightOpen());

    if (!inGalaxy || spotlightOpen) {
      hideCursor();
      resetSpreadState();
      return false;
    }

    // Hide aim cursor when deliberately making a fist to gather back the tree
    if (info.pose === "CLOSED") {
      hideCursor();
      resetSpreadState();
      return false;
    }

    // Midpoint of thumb tip & index tip feels natural for both pinch-spread and L-shape aim
    const rawMidX = (lm[4].x + lm[8].x) * 0.5;
    const rawMidY = (lm[4].y + lm[8].y) * 0.5;
    const targetX = mapCamToScreen(1 - rawMidX, 0.14);
    const targetY = mapCamToScreen(rawMidY, 0.14);

    if (!hasAimInit) {
      smoothAimX = targetX;
      smoothAimY = targetY;
      hasAimInit = true;
    } else {
      smoothAimX += (targetX - smoothAimX) * 0.32;
      smoothAimY += (targetY - smoothAimY) * 0.32;
    }

    const lockingPinch = now < pinchLockUntil || spreadHoldFrames >= 3;
    const aimRes =
      wall && typeof wall.aimAt === "function"
        ? wall.aimAt(smoothAimX, smoothAimY, lockingPinch)
        : { idx: -1, sx: smoothAimX * window.innerWidth, sy: smoothAimY * window.innerHeight };

    if (cursorEl) {
      cursorEl.style.transform = `translate3d(${aimRes.sx.toFixed(1)}px, ${aimRes.sy.toFixed(1)}px, 0)`;
      cursorEl.classList.add("visible");
      cursorEl.classList.toggle("pinching", info.isPinch);
    }

    if (now < actionCooldownUntil) return false;

    // Way A: Dynamic Pinch -> Spread (食指拇指捏合后张开，最自然且防误触)
    if (info.isPinch) {
      if (!pinchSeenAt || now - pinchSeenAt > PINCH_SPREAD_WINDOW_MS) {
        minPinchDist = info.thumbIdxDist;
      } else {
        minPinchDist = Math.min(minPinchDist, info.thumbIdxDist);
      }
      pinchSeenAt = now;
      pinchLockUntil = now + 460;
      spreadConfirm = 0;
      spreadHoldStart = 0;
      spreadHoldFrames = 0;
      return true;
    }

    if (pinchSeenAt && now - pinchSeenAt <= PINCH_SPREAD_WINDOW_MS) {
      const delta = info.thumbIdxDist - minPinchDist;
      if (delta >= 0.25 && info.thumbIdxDist >= 0.72) {
        spreadConfirm++;
        if (spreadConfirm >= 2) {
          return openSpecificPhoto(now);
        }
        return true;
      }
    } else if (pinchSeenAt) {
      pinchSeenAt = 0;
      minPinchDist = 99;
      spreadConfirm = 0;
    }

    // Way B: Static Thumb + Index Open (食指拇指张开成 L 形，悬停对准某张照片 ~0.36s 打开)
    if (info.isThumbIndexOpen && aimRes.idx !== -1) {
      if (!spreadHoldStart) {
        spreadHoldStart = now;
        spreadHoldFrames = 1;
        spreadHoldOriginX = smoothAimX;
        spreadHoldOriginY = smoothAimY;
      } else {
        const drift = Math.hypot(smoothAimX - spreadHoldOriginX, smoothAimY - spreadHoldOriginY);
        if (drift > STATIC_SPREAD_MAX_DRIFT) {
          // Still moving to aim at another photo — reset steady timer cleanly
          spreadHoldStart = now;
          spreadHoldFrames = 1;
          spreadHoldOriginX = smoothAimX;
          spreadHoldOriginY = smoothAimY;
        } else {
          spreadHoldFrames++;
          if (now - spreadHoldStart >= STATIC_SPREAD_HOLD_MS && spreadHoldFrames >= 4) {
            return openSpecificPhoto(now);
          }
        }
      }
    } else {
      spreadHoldStart = 0;
      spreadHoldFrames = 0;
    }

    return false;
  }

  function handleSteadyPose(pose, now) {
    if (pose === "NEUTRAL") {
      latchedPose = "NEUTRAL";
      return;
    }
    if (pose === latchedPose || now < actionCooldownUntil) return;

    const inGalaxy = !!(app.isGalaxy && app.isGalaxy());
    const spotlightOpen = !!(wall && wall.isSpotlightOpen());

    if (pose === "OPEN") {
      latchedPose = "OPEN";
      actionCooldownUntil = now + ACTION_COOLDOWN_MS;
      if (!inGalaxy) {
        app.setScatter(1);
        showToast("🖐 展开回忆照片墙");
      } else if (!spotlightOpen && wall) {
        const opened = typeof wall.openTargeted === "function" ? wall.openTargeted() : -1;
        if (opened >= 0) {
          hideCursor();
          showToast(`🖐 打开第 ${opened + 1} 张照片`);
        }
      }
    } else if (pose === "CLOSED") {
      latchedPose = "CLOSED";
      actionCooldownUntil = now + ACTION_COOLDOWN_MS;
      if (spotlightOpen && wall) {
        wall.closeSpotlight();
        showToast("✊ 收回照片");
      } else if (inGalaxy) {
        hideCursor();
        app.setScatter(0);
        showToast("✊ 聚拢圣诞树");
      }
    }
  }

  function loop() {
    if (!active) return;
    if (landmarker && video.readyState >= 2) {
      if (video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const now = performance.now();
        try {
          const res = landmarker.detectForVideo(video, now);
          if (res && res.landmarks && res.landmarks.length > 0) {
            orb.classList.add("hand-seen");
            const lm = res.landmarks[0];
            const info = analyzeHand(lm);
            drawHandPreview(lm, info);

            // Track Galaxy aim & thumb-index spread before generic 5-finger OPEN
            const consumedBySpread = handleGalaxyAimAndSpread(lm, info, now);

            if (consumedBySpread) {
              poseHistory = [];
            } else if (info.pose === "ONE_FINGER" || info.pose === "THUMB_INDEX_OPEN") {
              missedPointFrames = 0;
              poseHistory = [];
              latchedPose = info.pose;
              handleIndexSwipe(lm, now);
            } else if (info.pose === "PINCH") {
              indexTrack = [];
              missedPointFrames = 0;
              poseHistory = [];
              latchedPose = "PINCH";
            } else {
              // Tolerate up to 2 blurry frames mid-swipe before clearing index trajectory
              if (indexTrack.length > 0 && missedPointFrames < 2) {
                missedPointFrames++;
                handleIndexSwipe(lm, now);
              } else {
                indexTrack = [];
                missedPointFrames = 0;
              }

              poseHistory.push(info.pose);
              if (poseHistory.length > VOTE_WINDOW) poseHistory.shift();
              const voted = majorityPose();
              if (voted) handleSteadyPose(voted, now);
            }
          } else {
            orb.classList.remove("hand-seen");
            clearHandPreview();
            setPreviewStatus("未检测到手，请放入画面");
            hideCursor();
            resetSpreadState();
            indexTrack = [];
            missedPointFrames = 0;
            poseHistory = [];
            latchedPose = "NEUTRAL";
          }
        } catch (_) {
          // ignore transient inference frame error
        }
      }
    }
    rafId = requestAnimationFrame(loop);
  }

  async function initLandmarker() {
    if (landmarker) return landmarker;
    const vision = await import(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs"
    );
    const fileset = await vision.FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm"
    );
    const modelUrl =
      "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
    try {
      landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: modelUrl, delegate: "GPU" },
        runningMode: "VIDEO",
        numHands: 1,
      });
    } catch (_) {
      landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: modelUrl, delegate: "CPU" },
        runningMode: "VIDEO",
        numHands: 1,
      });
    }
    return landmarker;
  }

  async function start(silent = false) {
    if (active || starting) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (!silent) showToast("当前浏览器不支持摄像头手势，可用鼠标或触屏操控");
      return;
    }

    starting = true;
    const generation = ++startGeneration;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: "user" },
        audio: false,
      });
      if (generation !== startGeneration) {
        stream.getTracks().forEach((track) => track.stop());
        stream = null;
        return;
      }
      video.srcObject = stream;
      await video.play();
      if (generation !== startGeneration) return;
      showPreview();
      setPreviewStatus("正在加载手势模型…");
    } catch (_) {
      if (generation !== startGeneration) return;
      starting = false;
      if (!silent) showToast("未开启摄像头权限，可继续使用鼠标或触屏操控");
      return;
    }

    try {
      await initLandmarker();
      if (generation !== startGeneration) return;
      active = true;
      starting = false;
      orb.classList.add("active");
      orb.setAttribute("aria-pressed", "true");
      setPreviewStatus("请把手放入画面");
      showToast("✨ 手势已就绪：🖐张开照片墙 · 👌食指拇指张开选图 · ✊收回 · ☝️划动", 2800);
      loop();
    } catch (_) {
      if (generation !== startGeneration) return;
      starting = false;
      stop(true);
      if (!silent) showToast("手势模型加载受限，可继续使用鼠标或触屏操控");
    }
  }

  function stop(silent = false) {
    startGeneration++;
    active = false;
    starting = false;
    cancelAnimationFrame(rafId);
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    video.srcObject = null;
    orb.classList.remove("active", "hand-seen");
    orb.setAttribute("aria-pressed", "false");
    hidePreview();
    hideCursor();
    resetSpreadState();
    indexTrack = [];
    missedPointFrames = 0;
    poseHistory = [];
    latchedPose = "NEUTRAL";
    if (!silent) showToast("AI 手势已关闭");
  }

  orb.addEventListener("click", (e) => {
    e.stopPropagation();
    if (active || starting) stop(false);
    else start(false);
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && active) stop(true);
  });

  window.NoelGesture = {
    start,
    stop,
    isActive: () => active,
  };
})();
