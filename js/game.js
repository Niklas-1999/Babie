(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // Tuning
  // ---------------------------------------------------------------------------
  const W = 360;              // width of the door level, in world units
  const MIN_VIEW_H = 600;     // portrait levels always show at least this much world height
  const G = 2400;             // gravity (units/s^2)
  const MAX_FALL = 1900;      // terminal velocity
  const VMAX = 1150;          // launch speed at full power
  const MIN_POWER = 0.12;     // below this a release cancels the jump
  const MIN_ANGLE = 12 * Math.PI / 180;   // flattest allowed launch angle
  const WALL_BOUNCE = 0.45;   // horizontal velocity kept after hitting the door frame
  const LAND_TIME = 0.22;     // seconds the landing pose is shown
  const WAIT_TO_IDLE = 4;     // seconds of waiting before the cat sits down
  const BIG_FALL = 320;       // landing this far below takeoff counts as a "big fall"
  const MAX_LIVES = 7;
  const CP_FALL_MARGIN = 90;  // how far below a checkpoint you must fall to lose a life
  const BLINK_TIME = 2.5;     // seconds the cat blinks after respawning
  const JET_TIME = 3.2;       // seconds the jetpack flight to the goal takes
  const BREAK_DELAY = 1.1;    // seconds a cracker platform holds after being landed on
  const BREAK_RESPAWN = 3.5;  // seconds until a broken platform comes back
  const TRAMP_SKIP = 3;       // trampolines launch you this many platforms ahead
  const HIT_W = 74;           // on-screen width of the knocked-over sprite
  const STEP = 1 / 120;       // fixed physics step

  const HW = 18;              // player hitbox half-width
  const PH = 38;              // player hitbox height
  const FOOT = 13;            // half-width of the "feet" used for landing checks
  const SPRITE_H = 50;        // on-screen height of the standing pose

  const CATS = {
    mallow:  { name: 'Mallow',  dir: 'assets/cats/mallow/',  prefix: 'mallow_' },
    mischko: { name: 'Mischko', dir: 'assets/cats/mischko/', prefix: 'mischko_' },
  };
  const POSE_FILES = ['idle', 'jump', 'falling', 'landing', 'sitting', 'hit',
    'walking_1', 'walking_2', 'walking_3', 'walking_4'];
  // game state -> sprite file
  const POSE_FOR_STATE = {
    waiting: 'idle',      // standing side view
    idle: 'sitting',      // after waiting a while, the cat sits down
    aim: 'landing',       // crouched, ready to jump
    land: 'landing',
    jump: 'jump',
    fall: 'falling',
    won: 'sitting',
    hit: 'hit',           // knocked over by a car
  };

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------
  const $ = (id) => document.getElementById(id);
  const tr = window.I18N.t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem('otd.' + key); return v == null ? fallback : JSON.parse(v); }
      catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem('otd.' + key, JSON.stringify(value)); } catch (e) { /* ignore */ }
    },
    del(key) {
      try { localStorage.removeItem('otd.' + key); } catch (e) { /* ignore */ }
    },
  };

  function formatTime(t, tenths = true) {
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    const base = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    return tenths ? base + '.' + Math.floor((t * 10) % 10) : base;
  }

  // ---------------------------------------------------------------------------
  // Levels
  // ---------------------------------------------------------------------------
  const SECTIONS = 5;
  const PER_SECTION = 11;

  // Level 1: climb the door to the handle.
  function buildDoorLevel() {
    const rnd = mulberry32(20260929);
    const R = (a, b) => a + (b - a) * rnd();
    const plats = [];
    plats.push({ kind: 'floor', x: -600, y: 0, w: W + 1200, h: 800 });

    const total = SECTIONS * PER_SECTION;
    let cx = W / 2;
    let y = 0;
    let n = 0;

    for (let s = 0; s < SECTIONS; s++) {
      for (let i = 0; i < PER_SECTION; i++, n++) {
        const t = n / total;
        const w = Math.round(lerp(104, 58, t) * R(0.9, 1.1));
        y -= Math.round(lerp(118, 170, t) + R(-14, 14));
        const dir = rnd() < 0.5 ? -1 : 1;
        const dx = R(lerp(50, 90, t), lerp(130, 185, t)) * dir;
        const minC = w / 2 + 12;
        const maxC = W - w / 2 - 12;
        let nx = cx + dx;
        if (nx < minC || nx > maxC) nx = cx - dx;
        nx = clamp(nx, minC, maxC);

        const p = { kind: 'normal', x: nx - w / 2, y, w, h: 16 };
        if (s >= 2 && rnd() < 0.12 + 0.08 * s) makeMoving(p, R, W);
        if (p.kind === 'moving') nx = p.baseX + w / 2;
        plats.push(p);
        cx = nx;
      }

      if (s < SECTIONS - 1) {
        // Wide shelf attached to the door frame: a checkpoint.
        y -= 150;
        const sw = 210;
        const left = cx < W / 2;
        plats.push({ kind: 'shelf', x: left ? 0 : W - sw, y, w: sw, h: 22, label: (s + 2) + ' / ' + SECTIONS });
        cx = left ? sw / 2 : W - sw / 2;
      }
    }

    // The goal: the door handle.
    y -= 165;
    const pivotX = W - 34;
    const barW = 140;
    const handle = { kind: 'handle', x: pivotX - barW, y, w: barW, h: 14, pivotX, pivotY: y + 7 };
    handle.jetX = handle.x + handle.w * 0.35;
    handle.jetY = handle.y - 70;
    plats.push(handle);

    return {
      id: 1, theme: 'door', width: W, plats, goal: handle, topY: y - 320, spawnX: W / 2, jetX: W / 2 + 110, decor: [],
      views: { portrait: { viewW: W, viewH: MIN_VIEW_H }, landscape: { viewW: W, viewH: 520 } },
    };
  }

  // Level 2 (landscape): hop across the kitchen, bottom left to top right, to the cat food.
  function buildKitchenLevel() {
    const rnd = mulberry32(20261001);
    const R = (a, b) => a + (b - a) * rnd();
    const plats = [];
    const floor = { kind: 'floor', x: -600, y: 0, w: 0, h: 800 };
    plats.push(floor);

    const total = SECTIONS * PER_SECTION;
    let cx = 90;
    let y = 0;
    let n = 0;

    for (let s = 0; s < SECTIONS; s++) {
      for (let i = 0; i < PER_SECTION; i++, n++) {
        const t = n / total;
        const w = Math.round(lerp(110, 66, t) * R(0.9, 1.1));
        y -= Math.round(lerp(72, 104, t) + R(-12, 12));
        // mostly to the right, sometimes a step back
        const back = i > 0 && rnd() < 0.15;
        const dx = back ? -R(60, 110) : R(lerp(110, 140, t), lerp(165, 210, t));
        let nx = Math.max(cx + dx, w / 2 + 12);

        const p = { kind: 'normal', x: nx - w / 2, y, w, h: 16 };
        const prev = plats[plats.length - 1];
        const plain = prev.kind === 'normal' || prev.kind === 'shelf' || prev.kind === 'floor';
        const roll = rnd();
        const trampSlot = s >= 1 && i === 1 + (s * 2) % 5;   // at least one trampoline per section
        if (s >= 1 && i <= PER_SECTION - 1 - TRAMP_SKIP && (trampSlot || (plain && roll < 0.08))) {
          p.kind = 'trampoline';
          p.h = 18;
        } else if (s >= 1 && plain && roll >= 0.08 && roll < 0.38) {
          p.kind = 'breakable';
        } else if (s >= 2 && roll > 0.88 - 0.03 * s) {
          makeMoving(p, R, Infinity);
          nx = p.baseX + w / 2;
        }
        plats.push(p);
        cx = nx;
      }

      if (s < SECTIONS - 1) {
        // Countertop: a checkpoint.
        y -= 90;
        const sw = 240;
        const sx = cx + R(40, 90) - sw / 2;
        plats.push({ kind: 'shelf', x: sx, y, w: sw, h: 22, label: (s + 2) + ' / ' + SECTIONS });
        cx = sx + sw / 2;
      }
    }

    // The goal: a can of cat food on the top shelf.
    y -= 110;
    const goalShelf = { kind: 'normal', x: cx + 40, y, w: 230, h: 18 };
    plats.push(goalShelf);
    const can = { kind: 'can', x: goalShelf.x + goalShelf.w - 84, y: y - 62, w: 58, h: 62, shelfY: y };
    can.jetX = can.x + can.w / 2;
    can.jetY = can.y - 70;
    plats.push(can);

    const width = Math.round(goalShelf.x + goalShelf.w + 16);
    floor.w = width + 1200;
    const level = {
      id: 2, theme: 'kitchen', width, plats, goal: can, topY: y - 260,
      spawnX: 90, jetX: 220, landscape: true,
      views: { landscape: { viewW: 640, viewH: 400 }, portrait: { viewW: 400, viewH: 520 } },
    };

    // Trampolines launch to the platform TRAMP_SKIP ahead; keep only the ones that really land there.
    for (let k = 0; k < plats.length; k++) {
      const p = plats[k];
      if (p.kind !== 'trampoline') continue;
      const target = plats[k + TRAMP_SKIP];
      if (!target || (target.kind !== 'normal' && target.kind !== 'moving')) { p.kind = 'normal'; p.h = 16; continue; }
      if (target.kind === 'moving') { target.kind = 'normal'; target.x = target.baseX; }  // landing spot must hold still
      const x0 = p.x + p.w / 2;
      const x1 = target.x + target.w / 2;
      const dy = target.y - p.y;
      const apex = Math.max(-dy, 0) + 110;
      p.launchVy = -Math.sqrt(2 * G * apex);
      const tUp = -p.launchVy / G;
      const tDown = Math.sqrt(2 * (dy + apex) / G);
      p.launchVx = (x1 - x0) / (tUp + tDown);
      if (simulateFlight(level, x0, p.y, p.launchVx, p.launchVy) !== target) { p.kind = 'normal'; p.h = 16; }
    }

    // Background decoration along the diagonal
    level.decor = [];
    const N = Math.round(width / 260);
    const kinds = ['cabinet', 'window', 'cabinet', 'clock', 'frame'];
    for (let k = 0; k < N; k++) {
      const t = k / (N - 1);
      level.decor.push({
        kind: kinds[Math.floor(rnd() * kinds.length)],
        x: clamp(lerp(40, width - 300, t) + R(-80, 80), 20, width - 280),
        y: lerp(-230, level.topY + 380, t) + R(-140, 60),
        w: R(150, 240), h: R(110, 170),
      });
    }
    return level;
  }

  // Level 3 (landscape): a sunny street. Cars drive by; jump over them to reach the forest.
  function buildStreetLevel() {
    const rnd = mulberry32(20261002);
    const R = (a, b) => a + (b - a) * rnd();
    const width = 8000;
    const forestX = width - 520;
    const plats = [{ kind: 'floor', x: -600, y: 0, w: width + 1200, h: 800 }];

    // Things to stand on. Anything taller than a car is a safe spot.
    const PROPS = [
      { type: 'hydrant', w: 26, h: 38 }, { type: 'trash', w: 44, h: 64 },
      { type: 'mailbox', w: 42, h: 84 }, { type: 'crates', w: 60, h: 56 },
      { type: 'crates2', w: 60, h: 112 }, { type: 'bench', w: 110, h: 42 },
      { type: 'busstop', w: 170, h: 150 }, { type: 'wall', w: 150, h: 74 },
      { type: 'umbrella', w: 100, h: 128 }, { type: 'umbrella', w: 100, h: 128 },
      { type: 'kiosk', w: 180, h: 168 }, { type: 'shop', w: 270, h: 200 }, { type: 'shop', w: 270, h: 200 },
    ];
    const SHOP_NAMES = tr('world.shops');
    let x = 460;
    while (x < forestX - 360) {
      const t = PROPS[Math.floor(rnd() * PROPS.length)];
      const p = { kind: 'prop', type: t.type, x, y: -t.h, w: t.w, h: t.h };
      if (t.type === 'shop') {
        // flat roof up top, plus a striped awning halfway up to hop onto first
        p.name = SHOP_NAMES[Math.floor(rnd() * SHOP_NAMES.length)];
        p.hue = Math.floor(rnd() * 360);
        plats.push(p);
        plats.push({ kind: 'prop', type: 'awning', x: x - 14, y: -112, w: 150, h: 12, hue: p.hue });
      } else {
        if (t.type === 'umbrella' || t.type === 'kiosk') p.hue = Math.floor(rnd() * 360);
        plats.push(p);
      }
      x += t.w + R(170, 420);
    }

    const goal = { kind: 'forest', x: forestX, y: -120, w: width - forestX, h: 120, jetX: forestX + 90, jetY: -170 };

    // Background: houses (parallax), clouds and the forest at the end
    const houses = [];
    const HOUSE_COLORS = ['#f6c8a8', '#bfe0d6', '#f3e1a6', '#d8c8f0', '#f4b6b6', '#c9dff2'];
    for (let hx = -300; hx < width * 0.5 + 1800;) {
      const w = R(170, 280);
      const r = rnd();
      houses.push({
        x: hx, w, h: R(160, 300), color: HOUSE_COLORS[Math.floor(rnd() * HOUSE_COLORS.length)],
        style: r < 0.35 ? 'house' : r < 0.7 ? 'shop' : 'tower',
        name: SHOP_NAMES[Math.floor(rnd() * SHOP_NAMES.length)], hue: Math.floor(rnd() * 360),
      });
      hx += w + R(16, 70);
    }
    const clouds = [];
    for (let k = 0; k < 40; k++) clouds.push({ x: k * R(220, 320), y: R(-470, -330), s: R(0.7, 1.3) });
    const trees = [];
    for (let tx = forestX - 30; tx < width + 500; tx += R(45, 85)) trees.push({ x: tx, h: R(260, 420), r: R(50, 80), shade: rnd() });

    return {
      id: 3, theme: 'street', width, plats, goal, topY: -480, spawnX: 140, jetX: 290,
      landscape: true, cars: true, houses, clouds, trees,
      views: { landscape: { viewW: 640, viewH: 400 }, portrait: { viewW: 420, viewH: 400 } },
    };
  }

  // Level 4 (landscape): on the vet's exam table. Survive 2 minutes of falling syringes.
  const SURVIVE_TIME = 120;

  // The table is narrower in portrait so the cat stays big enough.
  function buildVetLevel() {
    const portrait = orientation === 'portrait';
    const width = portrait ? 420 : 640;
    const plats = [
      { kind: 'floor', x: -600, y: 0, w: width + 1200, h: 800 },
      { kind: 'prop', type: 'towels', x: portrait ? 50 : 118, y: -46, w: 88, h: 46 },
      { kind: 'prop', type: 'scale', x: portrait ? 270 : 420, y: -30, w: 112, h: 30 },
    ];
    const view = { viewW: width, viewH: 400 };
    return {
      id: 4, theme: 'vet', width, plats, topY: -330, spawnX: width / 2, jetX: null,
      goal: { kind: 'survive', x: width / 2 - 20, y: -100, w: 40, h: 0 },
      landscape: true, staticCam: true, ceilY: -300, builtFor: orientation,
      views: { portrait: view, landscape: view },
      survive: SURVIVE_TIME, needles: true,
    };
  }

  function makeMoving(p, R, width) {
    p.kind = 'moving';
    p.amp = R(30, 60);
    p.speed = R(0.8, 1.4);
    p.phase = R(0, Math.PI * 2);
    p.baseX = clamp(p.x, p.amp + 4, width - p.w - p.amp - 4);
    p.x = p.baseX + Math.sin(p.phase) * p.amp;
  }

  // Ballistic flight with the same rules as the game; returns the platform it lands on.
  function simulateFlight(lvl, x, y, vx, vy) {
    for (let i = 0; i < 1200; i++) {
      const prev = y;
      vy = Math.min(vy + G * STEP, MAX_FALL);
      x += vx * STEP;
      y += vy * STEP;
      if (x - HW < 0) { x = HW; vx = Math.abs(vx) * WALL_BOUNCE; }
      if (x + HW > lvl.width) { x = lvl.width - HW; vx = -Math.abs(vx) * WALL_BOUNCE; }
      if (vy >= 0) {
        let hit = null;
        for (const pl of lvl.plats) {
          if (prev <= pl.y + 0.5 && y >= pl.y && x + FOOT > pl.x && x - FOOT < pl.x + pl.w) {
            if (!hit || pl.y < hit.y) hit = pl;
          }
        }
        if (hit) return hit;
      }
    }
    return null;
  }

  // Texts come from js/i18n.js: level.<id>.name / .win / .lose / .intro
  const LEVELS = {
    1: { build: buildDoorLevel, music: ['music/bouncing_two_step_1.mp3', 'music/bouncing_two_step_2.mp3'] },
    2: { build: buildKitchenLevel, music: ['music/bouncy_banjo_run_1.mp3', 'music/bouncy_banjo_run_2.mp3'] },
    3: { build: buildStreetLevel, music: ['music/jaunty_guitar_motif_1.mp3', 'music/jaunty_guitar_motif_2.mp3'], intro: true },
    // TODO: own music and hit sound once they're in assets/music and assets/sfx
    4: { build: buildVetLevel, music: ['music/bouncing_two_step_1.mp3', 'music/bouncing_two_step_2.mp3'], intro: true, survival: true },
  };
  const STORY_LEVELS = [1, 2, 3, 4];
  // Menu music per event theme
  const THEME_MUSIC = { normal: LEVELS[1].music, halloween: ['music/halloween_1.mp3'], christmas: window.XM.MUSIC };
  const THEME_ART = {
    normal: { bg: 'assets/menu/bg.jpg', logo: 'assets/menu/logo.png' },
    halloween: { bg: 'assets/menu/bg_halloween.jpg', logo: 'assets/menu/logo_halloween.png' },
    christmas: { bg: 'assets/menu/bg_christmas.jpg', logo: 'assets/menu/logo_christmas.png' },
  };
  // Screens that belong to the normal game; the Halloween event doesn't show them
  const NORMAL_SCREENS = ['levels', 'cats', 'story', 'leaderboard'];   // switching event from these goes back to the hub

  // Device settings
  let orientation = store.get('orient', 'portrait');   // every game is played in this orientation
  // The current event's theme is the default. A saved choice only counts if it was made during
  // this event (EVENT_TAG), so everyone is moved to the new event once when it starts.
  const EVENT_TAG = window.XM.EVENT_TAG;
  const DEFAULT_THEME = 'christmas';
  let theme = store.get('themeTag', '') === EVENT_TAG ? store.get('theme', DEFAULT_THEME) : DEFAULT_THEME;
  if (!THEME_MUSIC[theme]) theme = DEFAULT_THEME;
  const menuMusic = () => THEME_MUSIC[theme];

  function applyView() {
    const v = level.views[orientation] || level.views.portrait;
    level.viewW = v.viewW;
    level.viewH = v.viewH;
  }

  let level = buildDoorLevel();
  applyView();
  level.coins = [];

  // ---------------------------------------------------------------------------
  // Canvas / view
  // ---------------------------------------------------------------------------
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const view = { cssW: 0, cssH: 0, dpr: 1, scale: 1, viewW: 0, viewH: 0 };
  const cam = { x: 0, y: 0 };

  function resize() {
    view.cssW = window.innerWidth;
    view.cssH = window.innerHeight;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(view.cssW * view.dpr);
    canvas.height = Math.round(view.cssH * view.dpr);
    view.scale = Math.min(view.cssW / level.viewW, view.cssH / level.viewH);
    view.viewW = view.cssW / view.scale;
    view.viewH = view.cssH / view.scale;
    checkOrientation();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));

  // ---------------------------------------------------------------------------
  // Orientation: level 1 is played in portrait, level 2 in landscape
  // ---------------------------------------------------------------------------
  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  let wrongOrientation = false;

  function checkOrientation() {
    const portrait = window.innerHeight >= window.innerWidth;
    const want = orientation;
    const playing = (game.running && !game.wonAt && !game.over) || (survivor && survivor.running) || (hw && hw.running) || (xm && xm.running);
    wrongOrientation = isTouch && playing && portrait !== (want === 'portrait');
    const el = $('rotate');
    el.classList.toggle('hidden', !wrongOrientation);
    $('rotate-text').textContent = tr(want === 'landscape' ? 'rotate.landscape' : 'rotate.portrait');
    el.classList.toggle('to-landscape', want === 'landscape');
    if (wrongOrientation) aim.active = false;
  }

  // ---------------------------------------------------------------------------
  // Fullscreen (hides the browser bars; iPhone Safari doesn't support it)
  // ---------------------------------------------------------------------------
  const docEl = document.documentElement;
  const fsSupported = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  let autoFullscreen = false;   // true when the game (not the player) entered fullscreen

  function isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function enterFullscreen() {
    const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
    if (!req) return Promise.reject();
    const r = req.call(docEl);
    return r && r.then ? r : Promise.resolve();
  }

  function exitFullscreen() {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) { const r = exit.call(document); if (r && r.catch) r.catch(() => {}); }
  }

  function toggleFullscreen() {
    if (isFullscreen()) { exitFullscreen(); return; }
    autoFullscreen = false;
    enterFullscreen().then(() => {
      if (game.running || (survivor && survivor.active)) lockOrientation(orientation);
    }).catch(() => {});
  }

  function updateFullscreenButtons() {
    const on = isFullscreen();
    document.querySelectorAll('.fs-btn').forEach((b) => {
      b.classList.toggle('hidden', !fsSupported);
      b.classList.toggle('active', on);
      b.setAttribute('aria-label', on ? 'Exit fullscreen' : 'Fullscreen');
    });
  }

  // Android can lock orientation (only in fullscreen); iOS just gets the rotate prompt.
  function lockOrientation(want) {
    if (!isTouch) return;
    const so = screen.orientation;
    const lock = () => { if (so && so.lock) so.lock(want).catch(() => {}); };
    if (isFullscreen()) { lock(); return; }
    if (want === 'landscape' && fsSupported && !isFullscreen()) {
      enterFullscreen().then(() => { autoFullscreen = true; lock(); }).catch(() => {});
    }
  }

  function releaseOrientation() {
    const so = screen.orientation;
    if (autoFullscreen && isFullscreen()) exitFullscreen();
    else if (so && so.unlock && isFullscreen()) { try { so.unlock(); } catch (e) { /* ignore */ } }
    autoFullscreen = false;
  }

  // ---------------------------------------------------------------------------
  // Sprites
  // ---------------------------------------------------------------------------
  const sprites = {};

  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => { console.warn('Could not load', src); resolve(null); };
      img.src = src;
    });
  }

  // ---------------------------------------------------------------------------
  // Audio
  // ---------------------------------------------------------------------------
  // Sound paths are relative to assets/: 'music/…' for songs, 'sfx/…' for effects
  const SOUND_DIR = 'assets/';
  const SFX = {
    jump: ['sfx/spring_1.mp3', 'sfx/spring_2.mp3', 'sfx/spring_3.mp3'],
    land: ['sfx/bloop_1.mp3', 'sfx/bloop_2.mp3', 'sfx/bloop_3.mp3'],
    crash: ['sfx/car_crash.mp3'],
    drive: ['sfx/car_driving_1.mp3', 'sfx/car_driving_2.mp3'],
  };
  const MUSIC_VOLUME = 0.35;
  const SFX_VOLUME = 0.8;

  const audio = {
    muted: !!store.get('muted', false),
    ctx: null,
    gain: null,
    buffers: { jump: [], land: [], crash: [], drive: [] },
    music: null,
    playlist: null,   // tracks of the current level, played one after the other
    track: 0,
    unlocked: false,
  };

  function soundUrl(file) { return SOUND_DIR + file.split('/').map(encodeURIComponent).join('/'); }

  function initAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      audio.ctx = new AC();
      audio.gain = audio.ctx.createGain();
      audio.gain.gain.value = SFX_VOLUME;
      audio.gain.connect(audio.ctx.destination);
      for (const [kind, files] of Object.entries(SFX)) {
        files.forEach((file, i) => {
          fetch(soundUrl(file))
            .then((r) => r.arrayBuffer())
            .then((data) => new Promise((res, rej) => audio.ctx.decodeAudioData(data, res, rej)))
            .then((buf) => { audio.buffers[kind][i] = buf; })
            .catch(() => console.warn('Could not load sound', file));
        });
      }
    }

    audio.music = new Audio();
    audio.music.preload = 'auto';
    audio.music.volume = MUSIC_VOLUME;
    setPlaylist(LEVELS[1].music);
    audio.music.addEventListener('ended', () => {
      audio.track = (audio.track + 1) % audio.playlist.length;
      audio.music.src = soundUrl(audio.playlist[audio.track]);
      playMusic();
    });
  }

  function setPlaylist(list) {
    if (audio.playlist === list) return;
    audio.playlist = list;
    audio.track = 0;
    audio.music.src = soundUrl(list[0]);
    playMusic();
  }

  function playMusic() {
    if (audio.muted || !audio.unlocked || document.hidden) return;
    const p = audio.music.play();
    if (p && p.catch) p.catch(() => { /* blocked until next gesture */ });
  }

  // Browsers only allow audio after a user gesture.
  function unlockAudio() {
    audio.unlocked = true;
    if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
    if (audio.music.paused) playMusic();
  }

  function playSfx(kind) {
    if (audio.muted || !audio.ctx) return;
    const loaded = audio.buffers[kind].filter(Boolean);
    if (!loaded.length) return;
    const src = audio.ctx.createBufferSource();
    src.buffer = loaded[Math.floor(Math.random() * loaded.length)];
    src.connect(audio.gain);
    src.start();
  }

  // Engine sound that follows one car: louder as it gets close, panned to its side.
  function startCarSound(car) {
    if (audio.muted || !audio.ctx) return;
    const bufs = audio.buffers.drive.filter(Boolean);
    if (!bufs.length) return;
    const ac = audio.ctx;
    const src = ac.createBufferSource();
    src.buffer = bufs[Math.floor(Math.random() * bufs.length)];
    src.loop = true;
    const gain = ac.createGain();
    gain.gain.value = 0;
    const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
    src.connect(gain);
    if (pan) { gain.connect(pan); pan.connect(audio.gain); } else gain.connect(audio.gain);
    src.start();
    car.sound = { src, gain, pan };
    updateCarSound(car);
  }

  function updateCarSound(car) {
    const snd = car.sound;
    if (!snd) return;
    const d = car.x + car.w / 2 - player.x;
    const near = Math.pow(clamp(1 - Math.abs(d) / 1800, 0, 1), 1.4);
    const now = audio.ctx.currentTime;
    snd.gain.gain.setTargetAtTime(lerp(0.12, 0.9, near), now, 0.08);
    if (snd.pan) snd.pan.pan.setTargetAtTime(clamp(d / 700, -1, 1), now, 0.08);
  }

  function stopCarSound(car) {
    const snd = car.sound;
    if (!snd) return;
    car.sound = null;
    const now = audio.ctx.currentTime;
    snd.gain.gain.setTargetAtTime(0, now, 0.15);
    try { snd.src.stop(now + 0.8); } catch (e) { /* ignore */ }
  }

  function stopAllCarSounds() {
    for (const c of game.cars) stopCarSound(c);
  }

  // Freeze sound effects (engines) while the game is paused or waiting for rotation.
  function syncAudioPause() {
    if (!audio.ctx || !audio.unlocked) return;
    const hold = game.running && (game.paused || wrongOrientation);
    if (hold && audio.ctx.state === 'running') audio.ctx.suspend();
    else if (!hold && audio.ctx.state === 'suspended') audio.ctx.resume();
  }

  function setMuted(m) {
    audio.muted = m;
    store.set('muted', m);
    if (m) stopAllCarSounds();
    if (m) audio.music.pause(); else playMusic();
    $('btn-sound').classList.toggle('muted', m);
    $('btn-sound').setAttribute('aria-label', m ? 'Unmute' : 'Mute');
  }

  // ---------------------------------------------------------------------------
  // Game state
  // ---------------------------------------------------------------------------
  const game = {
    running: false,
    paused: false,
    catKey: store.get('cat', null),
    time: 0,
    clock: 0,      // drives moving platforms, always advancing while running
    jumps: 0,
    falls: 0,
    wonAt: 0,
    goalAnim: 0,
    lives: MAX_LIVES,
    checkpoint: null,  // the shelf platform the cat respawns on
    blink: 0,
    over: false,
    cars: [],
    carTimer: 0,
    needles: [],
    needleTimer: 0,
    hits: 0,
    coins: 0,        // coins picked up this run
    mode: 'mini',    // 'mini' (any level) or 'story'
  };

  const player = {
    x: 0, y: 0, vx: 0, vy: 0,
    grounded: true, on: null,
    state: 'waiting', stateTime: 0,
    facing: 1, squash: 1,
    takeoffY: 0,
    spin: 0, spinRate: 0,   // rotation while flying after a car hit
  };

  const aim = { active: false, id: null, sx: 0, sy: 0, cx: 0, cy: 0, power: 0, angle: 0 };
  const particles = [];
  const floaters = [];   // "+1" coin popups
  let accumulator = 0;
  let survivor = null;   // Backyard Survivors, created at boot
  let hw = null;         // Halloween minigames, created at boot
  let xm = null;         // Christmas Advent calendar, created at boot
  // Halloween costume sprites: Mischko has 3 walking frames, Mallow 2; walking 1 doubles as idle
  const HW_WALK = { mallow: 2, mischko: 3 };
  const HW_POSES = ['sitting', 'jump', 'falling', 'landing', 'hit'];
  const hwSprites = {};
  const hwPath = (key, pose) => CATS[key].dir + 'halloween/' + CATS[key].prefix + pose + '_halloween.png';
  // Christmas costumes: 2 walking frames each, plus a real idle pose
  const XM_POSES = ['idle', 'sitting', 'jump', 'falling', 'landing', 'hit'];
  const xmSprites = {};
  const xmPath = (key, pose) => CATS[key].dir + 'christmas/' + CATS[key].prefix + pose + '_christmas.png';
  const costumes = { halloween: null, christmas: null };   // load promises, so each set loads once
  function loadCostumes(kind) {
    if (costumes[kind]) return costumes[kind];
    const jobs = [];
    for (const k of Object.keys(CATS)) {
      if (kind === 'halloween') {
        const set = (hwSprites[k] = hwSprites[k] || { walk: [] });
        for (let i = 1; i <= HW_WALK[k]; i++) {
          const idx = i - 1;
          jobs.push(loadImage(hwPath(k, 'walking_' + i)).then((im) => { set.walk[idx] = im; if (idx === 0) set.idle = im; }));
        }
        for (const pose of HW_POSES) jobs.push(loadImage(hwPath(k, pose)).then((im) => { set[pose] = im; }));
      } else {
        const set = (xmSprites[k] = xmSprites[k] || { walk: [] });
        for (let i = 1; i <= 2; i++) {
          const idx = i - 1;
          jobs.push(loadImage(xmPath(k, 'walking_' + i)).then((im) => { set.walk[idx] = im; }));
        }
        for (const pose of XM_POSES) jobs.push(loadImage(xmPath(k, pose)).then((im) => { set[pose] = im; }));
      }
    }
    costumes[kind] = Promise.all(jobs);
    return costumes[kind];
  }
  let directAim = !!store.get('directAim', false);
  let gfMode = !!store.get('gfMode', false); // infinite lives

  function setState(s) {
    if (player.state !== s) { player.state = s; player.stateTime = 0; }
  }

  function resetPlayer() {
    player.x = level.spawnX; player.y = 0; player.vx = 0; player.vy = 0;
    player.grounded = true; player.on = level.plats[0];
    player.facing = 1; player.squash = 1; player.takeoffY = 0;
    setState('waiting');
  }

  function startGame(catKey, levelId, fromSave, mode) {
    game.catKey = catKey;
    store.set('cat', catKey);
    level = LEVELS[levelId].build();
    applyView();
    level.coins = makeCoins(level);
    game.levelId = levelId;
    game.mode = mode || (fromSave && fromSave.mode) || 'mini';
    game.coins = 0;
    game.coinTimer = 4;
    game.running = true;
    game.paused = false;
    game.wonAt = 0;
    game.goalAnim = 0;
    game.lives = MAX_LIVES;
    game.checkpoint = null;
    game.blink = 0;
    game.over = false;
    game.jetpackTaken = false;
    game.jet = null;
    stopAllCarSounds();
    game.cars = [];
    game.carTimer = 1;
    game.needles = [];
    game.needleTimer = 1.5;
    game.hits = 0;
    player.spin = 0;
    particles.length = 0;
    aim.active = false;
    resetPlayer();

    if (fromSave) {
      game.time = fromSave.time || 0;
      game.jumps = fromSave.jumps || 0;
      game.falls = fromSave.falls || 0;
      game.lives = fromSave.lives || MAX_LIVES;
      game.coins = fromSave.coins || 0;
      for (const i of fromSave.taken || []) if (level.coins[i]) level.coins[i].taken = true;
      const cp = level.plats[fromSave.checkpoint];
      if (cp && cp.kind === 'shelf') game.checkpoint = cp;
      const pl = level.plats[fromSave.plat];
      if (pl && pl !== level.goal) {
        player.on = pl;
        player.x = clamp(pl.x + (fromSave.rel != null ? fromSave.rel : pl.w / 2), pl.x + 4, pl.x + pl.w - 4);
        player.y = pl.y;
        player.x = clamp(player.x, HW, level.width - HW);
      }
    } else {
      game.time = 0; game.jumps = 0; game.falls = 0;
      Profile.set('save', null);
    }

    setMenuChrome(null);
    resize();
    lockOrientation(orientation);
    cam.x = player.x - view.viewW * 0.35;
    cam.y = player.y - view.viewH * 0.62;
    clampCamera();
    showScreen(null);
    checkOrientation();
    setPlaylist(LEVELS[levelId].music);
    if (LEVELS[levelId].intro && !fromSave) showToast(tr('level.' + levelId + '.intro'));
    $('hud').classList.remove('hidden');
    $('hint').classList.toggle('hidden', game.jumps >= 2);
    $('hint').classList.remove('fade');
    updateHud(true);
  }

  function saveProgress() {
    if (!game.running || game.wonAt || !player.grounded || !player.on) return;
    if (level.survive) return;   // survival rounds always start fresh
    const idx = level.plats.indexOf(player.on);
    const taken = [];
    level.coins.forEach((c, i) => { if (c.taken) taken.push(i); });
    Profile.set('save', {
      cat: game.catKey, level: game.levelId, plat: idx, rel: player.x - player.on.x,
      time: game.time, jumps: game.jumps, falls: game.falls,
      lives: game.lives, checkpoint: game.checkpoint ? level.plats.indexOf(game.checkpoint) : -1,
      progress: progress(), mode: game.mode, coins: game.coins, taken,
    });
  }

  function progress() {
    if (level.survive) return clamp(game.time / level.survive, 0, 1);
    if (level.landscape) return clamp((player.x - level.spawnX) / (level.goal.x - level.spawnX), 0, 1);
    return clamp(-player.y / -level.goal.y, 0, 1);
  }

  // ---------------------------------------------------------------------------
  // Input (slingshot)
  // ---------------------------------------------------------------------------
  function canAim() {
    return game.running && !game.paused && !game.wonAt && !game.over && !wrongOrientation && player.grounded;
  }

  function maxDrag() {
    return clamp(Math.min(view.cssW, view.cssH) * 0.38, 110, 240);
  }

  function updateAim() {
    let dx = aim.sx - aim.cx;
    let dy = aim.sy - aim.cy; // screen-space launch vector (pull back)
    if (directAim) { dx = -dx; dy = -dy; }
    const dist = Math.hypot(dx, dy);
    aim.power = clamp(dist / maxDrag(), 0, 1);
    // angle measured from +x, counter-clockwise, "up" positive
    let a = Math.atan2(-dy, dx);
    if (a < MIN_ANGLE) a = (a > -Math.PI / 2) ? MIN_ANGLE : Math.PI - MIN_ANGLE;
    if (a > Math.PI - MIN_ANGLE) a = Math.PI - MIN_ANGLE;
    aim.angle = a;
    if (aim.power >= MIN_POWER) player.facing = Math.cos(a) >= 0 ? 1 : -1;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (aim.active || !canAim()) return;
    e.preventDefault();
    aim.active = true;
    aim.id = e.pointerId;
    aim.sx = aim.cx = e.clientX;
    aim.sy = aim.cy = e.clientY;
    aim.power = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    setState('aim');
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!aim.active || e.pointerId !== aim.id) return;
    aim.cx = e.clientX;
    aim.cy = e.clientY;
    updateAim();
  });

  function endAim(e, cancel) {
    if (!aim.active || e.pointerId !== aim.id) return;
    aim.active = false;
    if (!player.grounded || game.paused || game.wonAt) return;
    updateAim();
    if (cancel || aim.power < MIN_POWER) {
      setState('waiting');
      return;
    }
    jump(aim.angle, aim.power);
  }
  canvas.addEventListener('pointerup', (e) => endAim(e, false));
  canvas.addEventListener('pointercancel', (e) => endAim(e, true));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function jump(angle, power) {
    const v = VMAX * power;
    player.vx = Math.cos(angle) * v;
    player.vy = -Math.sin(angle) * v;
    player.facing = player.vx >= 0 ? 1 : -1;
    player.grounded = false;
    player.on = null;
    player.takeoffY = player.y;
    player.squash = 0.78;
    game.jumps++;
    setState('jump');
    playSfx('jump');
    spawnDust(player.x, player.y, 6, 0.6);
    if (game.jumps >= 2) $('hint').classList.add('fade');
  }

  // ---------------------------------------------------------------------------
  // Physics
  // ---------------------------------------------------------------------------
  function updatePlatforms(dt) {
    for (const p of level.plats) {
      if (p.kind === 'moving') {
        const nx = p.baseX + Math.sin(game.clock * p.speed + p.phase) * p.amp;
        p.dx = nx - p.x;
        p.x = nx;
      } else if (p.kind === 'breakable') {
        if (p.broken) {
          p.respawnT += dt;
          if (p.respawnT >= BREAK_RESPAWN) { p.broken = false; p.cracking = false; }
        } else if (p.cracking) {
          p.crackT += dt;
          if (p.crackT >= BREAK_DELAY) breakPlatform(p);
        }
      } else if (p.kind === 'trampoline' && p.boing > 0) {
        p.boing = Math.max(0, p.boing - dt * 3);
      }
    }
  }

  function breakPlatform(p) {
    p.broken = true;
    p.cracking = false;
    p.respawnT = 0;
    for (let i = 0; i < 14; i++) {
      particles.push({
        x: p.x + Math.random() * p.w, y: p.y + Math.random() * p.h,
        vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 150,
        life: 0.7 + Math.random() * 0.4, t: 0, r: 2 + Math.random() * 4,
        color: 'rgba(214,160,70,', grav: 1400,
      });
    }
  }

  function restoreBreakables() {
    for (const p of level.plats) {
      if (p.kind === 'breakable') { p.broken = false; p.cracking = false; }
    }
  }

  function step(dt) {
    game.clock += dt;
    updatePlatforms(dt);
    updateCars(dt);
    updateNeedles(dt);

    const p = player;
    if (game.wonAt || game.over) return;
    updateCoins(dt);
    if (level.survive && game.time >= level.survive && p.grounded && p.state !== 'hit') { surviveWin(); return; }
    if (game.jet) { updateJet(dt); return; }
    if (touchesJetpack()) { startJet(); return; }
    if (level.cars && game.blink <= 0 && p.state !== 'hit') {
      const car = carTouching();
      if (car) hitByCar(car);
    }
    if (level.needles && game.blink <= 0 && p.state !== 'hit') {
      const n = needleTouching();
      if (n) { n.spent = true; hurt(p.x >= n.x ? 1 : -1, 380); }
    }
    if (p.state === 'hit') p.spin += p.spinRate * dt;

    if (p.grounded) {
      const pl = p.on;
      if (pl && pl.dx) p.x += pl.dx;
      p.x = clamp(p.x, HW, level.width - HW);
      if (!pl || pl.broken || p.x + FOOT < pl.x || p.x - FOOT > pl.x + pl.w) {
        // walked (or got carried) off the edge
        p.grounded = false;
        p.on = null;
        p.takeoffY = p.y;
        aim.active = false;
        setState('fall');
      }
      return;
    }

    const prevBottom = p.y;
    p.vy = Math.min(p.vy + G * dt, MAX_FALL);
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Side walls
    if (p.x - HW < 0) { p.x = HW; p.vx = Math.abs(p.vx) * WALL_BOUNCE; p.facing = 1; }
    if (p.x + HW > level.width) { p.x = level.width - HW; p.vx = -Math.abs(p.vx) * WALL_BOUNCE; p.facing = -1; }
    if (level.ceilY != null && p.y - PH < level.ceilY) { p.y = level.ceilY + PH; p.vy = Math.max(p.vy, 0); }

    if (level.goal.kind === 'can' && touchesCan()) { reachCan(); return; }

    if (p.vy >= 0) {
      let hit = null;
      for (const pl of level.plats) {
        if (pl.broken) continue;
        if (prevBottom <= pl.y + 0.5 && p.y >= pl.y &&
            p.x + FOOT > pl.x && p.x - FOOT < pl.x + pl.w) {
          if (!hit || pl.y < hit.y) hit = pl;
        }
      }
      if (hit) { land(hit); return; }
    }

    const cp = game.checkpoint;
    if (cp && p.y > cp.y + CP_FALL_MARGIN) { fellBelowCheckpoint(); return; }

    if (p.state !== 'hit') setState(p.vy < 0 ? 'jump' : 'fall');
  }

  // ---------------------------------------------------------------------------
  // Cars (level 3)
  // ---------------------------------------------------------------------------
  const CAR_TYPES = [
    { type: 'car', w: 186, h: 66 },
    { type: 'car', w: 172, h: 62 },
    { type: 'van', w: 220, h: 82 },
    { type: 'mini', w: 140, h: 56 },
  ];
  const CAR_COLORS = ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#b197fc', '#ff922b', '#f8f9fa'];

  function updateCars(dt) {
    if (!level.cars) return;
    game.carTimer -= dt;
    if (game.carTimer <= 0 && !game.wonAt && !game.over) {
      spawnCar();
      // traffic gets busier the further you get
      game.carTimer = lerp(4.0, 2.3, progress()) * (0.75 + Math.random() * 0.5);
    }
    for (let i = game.cars.length - 1; i >= 0; i--) {
      const c = game.cars[i];
      c.x += c.vx * dt;
      c.wheel += c.vx * dt / 11;
      updateCarSound(c);
      if ((c.vx < 0 && c.x + c.w < cam.x - 700) || (c.vx > 0 && c.x > cam.x + view.viewW + 700)) {
        stopCarSound(c);
        game.cars.splice(i, 1);
      }
    }
  }

  function spawnCar() {
    const t = CAR_TYPES[Math.floor(Math.random() * CAR_TYPES.length)];
    const dir = Math.random() < 0.75 ? -1 : 1;   // mostly oncoming, sometimes from behind
    const speed = lerp(430, 640, progress()) * (0.9 + Math.random() * 0.25);
    const lead = speed * 2;   // spawn ~2 s before it drives into view, so the engine sound warns first
    const car = {
      ...t, vx: dir * speed, wheel: 0,
      x: dir < 0 ? cam.x + view.viewW + lead : cam.x - lead - t.w,
      color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)],
    };
    game.cars.push(car);
    startCarSound(car);
  }

  function carTouching() {
    const p = player;
    for (const c of game.cars) {
      if (p.x + HW - 5 > c.x && p.x - HW + 5 < c.x + c.w && p.y > -c.h + 6 && p.y - PH < 0) return c;
    }
    return null;
  }

  function hitByCar(car) {
    hurt(Math.sign(car.vx), 520);
  }

  // Cartoon knock-back shared by cars and needles: lose a heart, fly away spinning.
  function hurt(dir, speed) {
    const p = player;
    game.hits++;
    if (!gfMode) game.lives--;
    updateHud(true);
    const hearts = $('hud-hearts');
    hearts.classList.remove('hurt');
    void hearts.offsetWidth;
    hearts.classList.add('hurt');
    playSfx('crash');
    if (navigator.vibrate) { try { navigator.vibrate([60, 30, 60]); } catch (e) { /* ignore */ } }
    p.grounded = false;
    p.on = null;
    p.vx = dir * speed;
    p.vy = -800;
    p.spin = 0;
    p.spinRate = dir * 13;
    p.takeoffY = p.y;
    aim.active = false;
    setState('hit');
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      particles.push({
        x: p.x, y: p.y - PH / 2, vx: Math.cos(a) * 220, vy: Math.sin(a) * 220,
        life: 0.5, t: 0, r: 3 + Math.random() * 3, color: 'rgba(255,230,90,', grav: 0,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Syringes (level 4)
  // ---------------------------------------------------------------------------
  const NEEDLE_HIT = 50;      // length of the dangerous part above the tip

  function surfaceBelow(x) {
    let y = 0;
    for (const pl of level.plats) {
      if (pl.kind !== 'floor' && x > pl.x && x < pl.x + pl.w && pl.y < y) y = pl.y;
    }
    return y;
  }

  function spawnNeedle(x, t, extraDelay) {
    x = clamp(x, 26, level.width - 26);
    const startY = Math.max(cam.y + 178, level.ceilY);   // tip position while it hangs at the top (below the HUD)
    const impactY = surfaceBelow(x);
    const speed = lerp(330, 560, t);
    const delay = lerp(1.15, 0.62, t) + extraDelay;
    game.needles.push({
      x, y: startY, impactY, speed, delay, age: 0,
      total: delay + (impactY - startY) / speed,
      stuck: false, stuckT: 0, spent: false,
      hue: [190, 140, 330, 45][Math.floor(Math.random() * 4)],
    });
  }

  // A row of syringes with one gap to slip through
  function spawnNeedleWave(t) {
    const count = 6;
    const step = (level.width - 60) / (count - 1);
    const gap = Math.floor(Math.random() * count);
    for (let k = 0; k < count; k++) {
      if (k === gap) continue;
      spawnNeedle(30 + k * step + (Math.random() - 0.5) * 16, t, k * 0.07);
    }
  }

  function updateNeedles(dt) {
    if (!level.needles) return;
    const t = progress();
    if (!game.wonAt && !game.over && game.time < level.survive) {
      game.needleTimer -= dt;
      if (game.needleTimer <= 0) {
        if (game.time > 12 && Math.random() < lerp(0.08, 0.2, t)) {
          spawnNeedleWave(t);
          game.needleTimer = 1.6;
        } else {
          const aimed = Math.random() < 0.45;
          spawnNeedle(aimed ? player.x + (Math.random() - 0.5) * 50 : 30 + Math.random() * (level.width - 60), t, 0);
          game.needleTimer = lerp(1.25, 0.42, t) * (0.8 + Math.random() * 0.4);
        }
      }
    }
    for (let i = game.needles.length - 1; i >= 0; i--) {
      const n = game.needles[i];
      n.age += dt;
      if (n.stuck) {
        n.stuckT += dt;
        if (n.stuckT > 0.8) game.needles.splice(i, 1);
      } else if (n.delay > 0) {
        n.delay -= dt;
      } else {
        n.y += n.speed * dt;
        if (n.y >= n.impactY) {
          n.y = n.impactY;
          n.stuck = true;
          for (let k = 0; k < 5; k++) {
            particles.push({
              x: n.x, y: n.y - 2, vx: (Math.random() - 0.5) * 140, vy: -Math.random() * 120,
              life: 0.35, t: 0, r: 1.5 + Math.random() * 2, color: 'rgba(230,240,250,', grav: 600,
            });
          }
        }
      }
    }
  }

  function needleTouching() {
    const p = player;
    for (const n of game.needles) {
      if (n.stuck || n.spent || n.delay > 0) continue;
      if (Math.abs(n.x - p.x) < HW + 3 && n.y > p.y - PH && n.y - NEEDLE_HIT < p.y) return n;
    }
    return null;
  }

  function surviveWin() {
    for (const n of game.needles) {
      for (let k = 0; k < 4; k++) {
        particles.push({
          x: n.x, y: n.y - 40, vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120,
          life: 0.4, t: 0, r: 3, color: 'rgba(255,255,255,', grav: 0,
        });
      }
    }
    game.needles = [];
    setState('won');
    win();
  }

  // ---------------------------------------------------------------------------
  // Collectible coins (saved to the player's account, for the casino later)
  // ---------------------------------------------------------------------------
  const COIN_R = 9;

  // Coins sit above some platforms; the layout is seeded so it's the same every time.
  function makeCoins(lvl) {
    const coins = [];
    if (lvl.needles) return coins;   // the vet level spawns them over time instead
    const rnd = mulberry32(777 + lvl.id * 31);
    const chance = lvl.theme === 'street' ? 0.55 : 0.32;
    for (const p of lvl.plats) {
      if (p === lvl.goal || p.kind === 'floor' || p.kind === 'can' || p.kind === 'handle') continue;
      if (p.kind === 'prop' && p.type === 'awning') continue;
      if (rnd() > chance) continue;
      const off = p.w * (0.3 + rnd() * 0.4);
      const c = { x: p.x + off, y: p.y - 24, taken: false, phase: rnd() * 6 };
      if (p.kind === 'moving') { c.plat = p; c.off = off; }
      coins.push(c);
      // a little trail of coins on wide surfaces
      if (p.w > 160 && rnd() < 0.5) {
        for (const dx of [-26, 26]) {
          const cx = c.x + dx;
          if (cx > p.x + 8 && cx < p.x + p.w - 8) coins.push({ x: cx, y: c.y, taken: false, phase: c.phase + dx / 20 });
        }
      }
    }
    if (lvl.theme === 'street') {
      // some floating ones above the road, to grab mid-jump
      for (let x = 700; x < lvl.goal.x - 300; x += 500 + rnd() * 500) coins.push({ x, y: -110 - rnd() * 60, taken: false, phase: rnd() * 6 });
    }
    return coins;
  }

  function coinPos(c) {
    return c.plat ? c.plat.x + c.off : c.x;
  }

  function updateCoins(dt) {
    const p = player;
    if (level.needles && !game.wonAt && game.time < level.survive) {
      game.coinTimer -= dt;
      if (game.coinTimer <= 0) {
        game.coinTimer = 6 + Math.random() * 5;
        const x = 30 + Math.random() * (level.width - 60);
        level.coins.push({ x, y: surfaceBelow(x) - 24, taken: false, phase: 0, life: 7 });
      }
      for (const c of level.coins) if (c.life != null && !c.taken) { c.life -= dt; if (c.life <= 0) c.taken = true; }
    }
    for (const c of level.coins) {
      if (c.taken) continue;
      const cx = coinPos(c);
      if (Math.abs(cx - p.x) < HW + COIN_R && c.y > p.y - PH - COIN_R && c.y < p.y + COIN_R) collectCoin(c, cx);
    }
  }

  function collectCoin(c, cx) {
    c.taken = true;
    game.coins++;
    if (!gfMode) Profile.addCoins(1);   // Girlfriend Mode is just for fun: nothing is kept
    if (uiSfx) uiSfx.coin();
    floaters.push({ x: cx, y: c.y - 10, t: 0, text: '+1' });
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      particles.push({
        x: cx, y: c.y, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110,
        life: 0.4, t: 0, r: 2 + Math.random() * 2, color: 'rgba(255,215,80,', grav: 0,
      });
    }
  }

  function drawCoins() {
    const top = cam.y - 30, bottom = cam.y + view.viewH + 30;
    const left = cam.x - 30, right = cam.x + view.viewW + 30;
    for (const c of level.coins) {
      if (c.taken) continue;
      const x = coinPos(c);
      const y = c.y + Math.sin(game.clock * 3 + c.phase) * 3;
      if (x < left || x > right || y < top || y > bottom) continue;
      if (c.life != null && c.life < 2 && Math.floor(c.life * 8) % 2 === 0) continue;
      const spin = Math.cos(game.clock * 3.2 + c.phase);
      const w = Math.max(0.12, Math.abs(spin));
      const g = ctx.createRadialGradient(x, y, 2, x, y, 20);
      g.addColorStop(0, 'rgba(255, 220, 100, 0.45)');
      g.addColorStop(1, 'rgba(255, 220, 100, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, 20, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(w, 1);
      ctx.fillStyle = '#b8860b';
      ctx.beginPath(); ctx.arc(0, 0, COIN_R, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = spin > 0 ? '#ffd34d' : '#f2b929';
      ctx.beginPath(); ctx.arc(0, 0, COIN_R - 1.6, 0, Math.PI * 2); ctx.fill();
      if (w > 0.45) {
        // paw print
        ctx.fillStyle = 'rgba(160, 100, 0, 0.75)';
        ctx.beginPath(); ctx.ellipse(0, 2, 3, 2.4, 0, 0, Math.PI * 2); ctx.fill();
        for (const [dx, dy] of [[-3.4, -2], [-1.2, -4], [1.2, -4], [3.4, -2]]) {
          ctx.beginPath(); ctx.arc(dx, dy, 1.1, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(-COIN_R * 0.45, -COIN_R * 0.55, 2, 3);
      ctx.restore();
    }
    // "+1" popups
    ctx.font = '700 12px Fredoka, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of floaters) {
      ctx.globalAlpha = Math.max(0, 1 - f.t / 0.8);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(60, 35, 0, 0.7)';
      ctx.strokeText(f.text, f.x, f.y - f.t * 30);
      ctx.fillStyle = '#ffe28a';
      ctx.fillText(f.text, f.x, f.y - f.t * 30);
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------------------
  // Jetpack (Girlfriend Mode only): flies the cat straight to the door handle
  // ---------------------------------------------------------------------------
  function jetpackAvailable() {
    return gfMode && !game.jetpackTaken && level.jetX != null;
  }

  function touchesJetpack() {
    const p = player;
    return jetpackAvailable() && Math.abs(p.x - level.jetX) < HW + 14 && p.y > -34 && p.y - PH < 0;
  }

  function startJet() {
    const p = player;
    const goal = level.goal;
    game.jetpackTaken = true;
    game.jet = { t: 0, x0: p.x, y0: p.y, x1: goal.jetX, y1: goal.jetY };
    p.grounded = false;
    p.on = null;
    p.vx = 0; p.vy = 0;
    p.facing = game.jet.x1 >= p.x ? 1 : -1;
    aim.active = false;
    $('hint').classList.add('fade');
    setState('jump');
    playSfx('jump');
    showToast(tr('hud.jetpack'));
  }

  function updateJet(dt) {
    const p = player;
    const j = game.jet;
    j.t += dt;
    const u = clamp(j.t / JET_TIME, 0, 1);
    const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    p.x = lerp(j.x0, j.x1, e);
    p.y = lerp(j.y0, j.y1, e);
    if (Math.random() < 0.6) {
      particles.push({
        x: p.x - p.facing * 12 + (Math.random() - 0.5) * 8, y: p.y - 4,
        vx: (Math.random() - 0.5) * 60, vy: 150 + Math.random() * 200,
        life: 0.25 + Math.random() * 0.2, t: 0, r: 3 + Math.random() * 3,
        color: Math.random() < 0.5 ? 'rgba(255,170,60,' : 'rgba(255,230,120,', grav: 0,
      });
    }
    if (u >= 1) {
      // switch the engine off above the goal and drop onto it
      game.jet = null;
      p.takeoffY = p.y;
      setState('fall');
    }
  }

  function drawJetpackShape(cx, cy, flame) {
    // flames
    if (flame) {
      const f = 10 + Math.random() * 8;
      for (const nx of [cx - 6, cx + 6]) {
        ctx.fillStyle = '#ffb347';
        ctx.beginPath(); ctx.moveTo(nx - 4, cy + 12); ctx.lineTo(nx + 4, cy + 12); ctx.lineTo(nx, cy + 12 + f); ctx.fill();
        ctx.fillStyle = '#fff3a0';
        ctx.beginPath(); ctx.moveTo(nx - 2, cy + 12); ctx.lineTo(nx + 2, cy + 12); ctx.lineTo(nx, cy + 12 + f * 0.55); ctx.fill();
      }
    }
    // nozzles
    ctx.fillStyle = '#6b6f7a';
    ctx.fillRect(cx - 9, cy + 8, 6, 5);
    ctx.fillRect(cx + 3, cy + 8, 6, 5);
    // tanks
    for (const tx of [cx - 11, cx + 1]) {
      roundRect(tx, cy - 12, 10, 22, 5);
      ctx.fillStyle = '#e0524f';
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(tx + 2, cy - 8, 2, 13);
      roundRect(tx + 1, cy - 14, 8, 5, 2);
      ctx.fillStyle = '#9aa0ab';
      ctx.fill();
    }
    // strap
    ctx.fillStyle = '#3d3f47';
    ctx.fillRect(cx - 11, cy - 3, 22, 3);
  }

  function drawJetpackItem() {
    if (!jetpackAvailable() || game.jet) return;
    const JET_X = level.jetX;
    const bob = Math.sin(game.clock * 3) * 3;
    const cy = -22 + bob;
    // glow
    const g = ctx.createRadialGradient(JET_X, cy, 2, JET_X, cy, 34);
    g.addColorStop(0, 'rgba(255, 200, 120, 0.55)');
    g.addColorStop(1, 'rgba(255, 200, 120, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(JET_X, cy, 34, 0, Math.PI * 2); ctx.fill();
    drawJetpackShape(JET_X, cy, false);
    // up arrow + label
    const ay = cy - 30 + Math.sin(game.clock * 5) * 3;
    ctx.fillStyle = '#ff5d73';
    ctx.beginPath();
    ctx.moveTo(JET_X, ay - 10); ctx.lineTo(JET_X + 9, ay); ctx.lineTo(JET_X + 3, ay);
    ctx.lineTo(JET_X + 3, ay + 8); ctx.lineTo(JET_X - 3, ay + 8); ctx.lineTo(JET_X - 3, ay);
    ctx.lineTo(JET_X - 9, ay); ctx.closePath(); ctx.fill();
    ctx.font = '700 10px Fredoka, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(20, 10, 30, 0.6)';
    ctx.strokeText('JETPACK', JET_X, ay - 18);
    ctx.fillStyle = '#fff';
    ctx.fillText('JETPACK', JET_X, ay - 18);
  }

  function fellBelowCheckpoint() {
    if (!gfMode) game.lives--;
    updateHud(true);
    const hearts = $('hud-hearts');
    hearts.classList.remove('hurt');
    void hearts.offsetWidth; // restart the shake animation
    hearts.classList.add('hurt');
    if (navigator.vibrate) { try { navigator.vibrate([40, 40, 40]); } catch (e) { /* ignore */ } }
    if (game.lives <= 0) { gameOver(); return; }
    respawnAtCheckpoint();
    saveProgress();
  }

  function respawnAtCheckpoint() {
    const p = player;
    const cp = game.checkpoint;
    p.x = clamp(cp.x + cp.w / 2, HW, level.width - HW);
    restoreBreakables();
    p.y = cp.y;
    p.vx = 0; p.vy = 0;
    p.grounded = true;
    p.on = cp;
    p.squash = 1;
    aim.active = false;
    game.blink = BLINK_TIME;
    setState('waiting');
    spawnDust(p.x, p.y, 10, 0.8);
  }

  function gameOver() {
    game.over = true;
    aim.active = false;
    Profile.set('save', null);
    setTimeout(() => {
      $('over-progress').textContent = Math.round(progress() * 100) + '%';
      $('over-time').textContent = formatTime(game.time, false);
      $('over-coins').textContent = game.coins;
      $('over-sub').textContent = tr('level.' + game.levelId + '.lose');
      $('hud').classList.add('hidden');
      showScreen('over');
    }, 700);
  }

  function showToast(text) {
    const t = $('toast');
    t.textContent = text;
    t.classList.remove('show');
    void t.offsetWidth;
    t.classList.add('show');
  }

  function land(pl) {
    if (pl.kind === 'trampoline') { bounce(pl); return; }
    const p = player;
    const impact = p.vy;
    const wasHit = p.state === 'hit';
    p.y = pl.y;
    p.vx = 0;
    p.vy = 0;
    p.grounded = true;
    p.on = pl;
    p.squash = 1 + clamp(impact / 2600, 0.08, 0.3);
    setState('land');
    playSfx('land');
    spawnDust(p.x, p.y, 8 + Math.round(impact / 200), 1);
    if (pl.y - p.takeoffY > BIG_FALL) game.falls++;
    if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* ignore */ } }
    if (pl.kind === 'shelf' && (!game.checkpoint || pl.y < game.checkpoint.y)) {
      game.checkpoint = pl;
      showToast(tr('hud.checkpoint', { n: pl.label.replace(/ /g, '') }));
    }
    if (pl.kind === 'breakable' && !pl.cracking) { pl.cracking = true; pl.crackT = 0; }
    if (wasHit) {
      // back on its feet, blinking (and safe from cars) for a moment
      p.spin = 0;
      game.blink = BLINK_TIME;
      if (game.lives <= 0) { gameOver(); return; }
    }
    const reachedForest = level.goal.kind === 'forest' && p.x >= level.goal.x;
    if (pl === level.goal || reachedForest) win();
    else saveProgress();
  }

  function bounce(pl) {
    const p = player;
    p.x = pl.x + pl.w / 2;
    p.y = pl.y;
    p.vx = pl.launchVx;
    p.vy = pl.launchVy;
    p.grounded = false;
    p.on = null;
    p.takeoffY = p.y;
    p.facing = p.vx >= 0 ? 1 : -1;
    p.squash = 0.72;
    pl.boing = 1;
    setState('jump');
    playSfx('jump');
    spawnDust(p.x, p.y, 8, 0.8);
    if (navigator.vibrate) { try { navigator.vibrate(20); } catch (e) { /* ignore */ } }
  }

  function touchesCan() {
    const c = level.goal;
    const p = player;
    return p.x + HW > c.x && p.x - HW < c.x + c.w && p.y > c.y && p.y - PH < c.y + c.h;
  }

  // Touching the can from any side wins; put the cat somewhere sensible to sit.
  function reachCan() {
    const c = level.goal;
    const p = player;
    if (p.y <= c.y + 14) {
      p.y = c.y;
      p.x = clamp(p.x, c.x + 6, c.x + c.w - 6);
    } else {
      p.y = c.shelfY;
      p.x = p.x < c.x + c.w / 2 ? c.x - HW + 4 : c.x + c.w + HW - 4;
    }
    p.vx = 0; p.vy = 0;
    p.grounded = true;
    p.on = c;
    playSfx('land');
    win();
  }

  function updatePlayerAnim(dt) {
    const p = player;
    p.stateTime += dt;
    if (game.blink > 0) game.blink = Math.max(0, game.blink - dt);
    p.squash += (1 - p.squash) * Math.min(1, dt * 12);
    if (p.state === 'land' && p.stateTime >= LAND_TIME) setState('waiting');
    if (p.state === 'waiting' && p.stateTime >= WAIT_TO_IDLE) setState('idle');
  }

  // ---------------------------------------------------------------------------
  // Particles
  // ---------------------------------------------------------------------------
  function spawnDust(x, y, count, strength) {
    for (let i = 0; i < count; i++) {
      const a = Math.PI + Math.random() * Math.PI;
      const s = (40 + Math.random() * 120) * strength;
      particles.push({
        x: x + (Math.random() - 0.5) * 24, y: y - 2,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.5,
        life: 0.4 + Math.random() * 0.3, t: 0, r: 2 + Math.random() * 3,
        color: 'rgba(255,245,230,', grav: 150,
      });
    }
  }

  function spawnConfetti(x, y) {
    const colors = ['#ffb454', '#ff7a8a', '#7ee0a8', '#8ec5ff', '#f7e27a', '#d59bff'];
    for (let i = 0; i < 90; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const s = 250 + Math.random() * 450;
      particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 1.6 + Math.random() * 1.2, t: 0, r: 3 + Math.random() * 3,
        color: colors[i % colors.length], grav: 700, confetti: true, rot: Math.random() * 6,
      });
    }
  }

  function updateParticles(dt) {
    for (let i = floaters.length - 1; i >= 0; i--) {
      floaters[i].t += dt;
      if (floaters[i].t > 0.8) floaters.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const q = particles[i];
      q.t += dt;
      if (q.t >= q.life) { particles.splice(i, 1); continue; }
      q.vy += q.grav * dt;
      q.vx *= 1 - dt * 2;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      if (q.confetti) q.rot += dt * 8;
    }
  }

  // ---------------------------------------------------------------------------
  // Win
  // ---------------------------------------------------------------------------
  function bestKey(id) { return 'best' + id; }
  function hitsText(n) { return n === 1 ? tr('hud.hit') : tr('hud.hits', { n }); }

  function win() {
    game.wonAt = game.clock;
    setState('won');
    aim.active = false;
    Profile.set('save', null);
    $('hint').classList.add('fade');
    if (level.survive) spawnConfetti(player.x, player.y - 60);
    else spawnConfetti(level.goal.x + level.goal.w / 2, level.goal.y);
    if (navigator.vibrate) { try { navigator.vibrate([30, 60, 30]); } catch (e) { /* ignore */ } }

    const key = bestKey(game.levelId);
    const best = Profile.get(key, null);
    // survival rounds are ranked by fewest hits (then time), the others by time
    const rec = { time: Math.round(game.time * 100) / 100, cat: game.catKey, jumps: game.jumps, hits: game.hits, at: Date.now() };
    if (level.survive) rec.score = Profile.scoreVet(rec);
    // Girlfriend Mode runs don't count: no records, no story progress
    const counts = !gfMode;
    const isBest = counts && (!best || (level.survive ? rec.score < (best.score != null ? best.score : Profile.scoreVet(best)) : game.time < best.time));
    if (isBest) Profile.set(key, rec);

    // story: beating the next level unlocks the one after it
    let unlocked = false;
    if (counts && game.mode === 'story') {
      const story = Object.assign({ mallow: 0, mischko: 0 }, Profile.get('story', {}));
      if ((story[game.catKey] || 0) < game.levelId) {
        story[game.catKey] = game.levelId;
        Profile.set('story', story);
        unlocked = game.levelId < STORY_LEVELS.length;
      }
    }

    setTimeout(() => {
      $('win-img').src = CATS[game.catKey].dir + CATS[game.catKey].prefix + 'sitting.png';
      $('win-img').alt = CATS[game.catKey].name;
      $('win-time').textContent = formatTime(game.time, false);
      $('win-jumps').textContent = game.jumps;
      const showHits = level.cars || level.needles;
      $('win-falls').textContent = showHits ? game.hits : game.falls;
      $('win-falls-label').textContent = tr(showHits ? 'win.hits' : 'win.falls');
      $('win-coins').textContent = game.coins;
      const b = Profile.get(key, null);
      $('win-title').textContent = tr('level.' + game.levelId + '.win');
      if (level.survive) $('win-best').textContent = isBest ? tr('win.newRecord') : (b ? tr('level.best', { v: hitsText(b.hits) }) : '');
      else $('win-best').textContent = isBest ? tr('win.newBest') : (b ? tr('level.best', { v: formatTime(b.time) }) : '');
      if (!counts) $('win-best').textContent = tr('gf.notSaved');
      const story = game.mode === 'story';
      $('win-unlock').classList.toggle('hidden', !unlocked);
      $('btn-next').classList.toggle('hidden', !story || game.levelId >= STORY_LEVELS.length);
      $('btn-win-menu').textContent = tr(story ? 'story.title' : 'pause.levels');
      $('hud').classList.add('hidden');
      checkOrientation();
      showScreen('win');
    }, 1800);
  }

  // ---------------------------------------------------------------------------
  // Camera
  // ---------------------------------------------------------------------------
  function clampCamera() {
    if (level.staticCam) {
      // one fixed shot: the whole table, table top near the bottom
      cam.x = (level.width - view.viewW) / 2;
      cam.y = -view.viewH * (view.viewH > 520 ? 0.66 : 0.8);
      return;
    }
    const maxY = 90 - view.viewH;          // don't show much below the floor
    const minY = level.topY;               // don't go past the top of the level
    cam.y = clamp(cam.y, minY, Math.max(minY, maxY));
    if (level.width <= view.viewW) cam.x = (level.width - view.viewW) / 2;   // center narrow levels
    else cam.x = clamp(cam.x, -40, level.width - view.viewW + 40);
  }

  function updateCamera(dt) {
    let tx = player.x - view.viewW * (level.landscape ? 0.35 : 0.5);
    let ty = player.y - view.viewH * (level.landscape ? 0.55 : 0.62);
    if (game.wonAt) {
      tx = level.goal.x + level.goal.w / 2 - view.viewW * 0.5;
      ty = level.goal.y - view.viewH * 0.5;
    }
    // lock onto the cat while flying so it never leaves the screen
    // speed up when the cat is fast (trampolines) so it stays on screen
    const rate = game.jet ? 30 : 5 + Math.hypot(player.vx, player.vy) / 180;
    if (game.jet) { tx = player.x - view.viewW * 0.5; ty = player.y - view.viewH * 0.5; }
    cam.x += (tx - cam.x) * Math.min(1, dt * rate);
    cam.y += (ty - cam.y) * Math.min(1, dt * rate);
    clampCamera();
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBackground() {
    // Screen-space wall behind the door (visible on wide screens)
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    const g = ctx.createLinearGradient(0, 0, 0, view.cssH);
    if (level.theme === 'street') {
      g.addColorStop(0, '#6ec3ff');
      g.addColorStop(1, '#d9f1ff');
    } else if (level.theme === 'vet') {
      g.addColorStop(0, '#d7efe9');
      g.addColorStop(1, '#bfe3da');
    } else {
      g.addColorStop(0, '#2a2038');
      g.addColorStop(1, '#1b1526');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, view.cssW, view.cssH);
    if (level.theme === 'street') {
      // sun
      const sx = view.cssW - 90, sy = 80;
      const sg = ctx.createRadialGradient(sx, sy, 10, sx, sy, 90);
      sg.addColorStop(0, 'rgba(255, 245, 180, 0.9)');
      sg.addColorStop(1, 'rgba(255, 245, 180, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(sx, sy, 90, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe066';
      ctx.beginPath(); ctx.arc(sx, sy, 34, 0, Math.PI * 2); ctx.fill();
    }
  }

  function worldTransform() {
    const s = view.scale * view.dpr;
    ctx.setTransform(s, 0, 0, s, -cam.x * s, -cam.y * s);
  }

  function drawDoor() {
    const top = cam.y - 10;
    const bottom = cam.y + view.viewH + 10;
    const doorTop = level.topY + 120;

    // door slab
    const y0 = Math.max(top, doorTop);
    const y1 = Math.min(bottom, 0);
    if (y1 > y0) {
      ctx.fillStyle = '#b77b4f';
      ctx.fillRect(0, y0, W, y1 - y0);

      // subtle wood grain stripes
      ctx.fillStyle = 'rgba(90, 50, 25, 0.08)';
      for (let x = 18; x < W; x += 36) ctx.fillRect(x, y0, 3, y1 - y0);

      // raised panels
      const PANEL = 1100;
      const first = Math.floor(y0 / PANEL) * PANEL;
      for (let py = first; py < y1; py += PANEL) {
        const px = 34, pw = W - 68, ph = PANEL - 120, pyy = py + 60;
        if (pyy > 0 || pyy + ph < doorTop) continue;
        roundRect(px, pyy, pw, ph, 14);
        ctx.fillStyle = 'rgba(80, 40, 20, 0.14)';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(255, 220, 180, 0.12)';
        ctx.stroke();
      }

      // frame edges
      ctx.fillStyle = '#8a5634';
      ctx.fillRect(0, y0, 8, y1 - y0);
      ctx.fillRect(W - 8, y0, 8, y1 - y0);
    }

    // top frame
    if (doorTop > top && doorTop < bottom + 40) {
      ctx.fillStyle = '#8a5634';
      ctx.fillRect(-20, doorTop - 30, W + 40, 30);
    }

    // height marks every section on the left edge
    ctx.fillStyle = 'rgba(255, 240, 220, 0.25)';
    for (let h = 500; h < -level.goal.y; h += 500) {
      const yy = -h;
      if (yy < top || yy > bottom) continue;
      ctx.fillRect(8, yy, 10, 2);
    }
  }

  function drawFloor() {
    if (cam.y + view.viewH < 0) return;
    // Wide floor across the whole screen, even outside the level
    const left = cam.x - 10;
    const right = cam.x + view.viewW + 10;
    if (level.theme === 'vet') {
      // room floor, then the steel exam table filling the view
      ctx.fillStyle = '#9ec9c0';
      ctx.fillRect(left, 60, right - left, 740);
      ctx.fillStyle = '#7a8a90';
      ctx.fillRect(40, 16, 14, 60);
      ctx.fillRect(level.width - 54, 16, 14, 60);
      const tg = ctx.createLinearGradient(0, 0, 0, 18);
      tg.addColorStop(0, '#f1f3f5');
      tg.addColorStop(1, '#adb5bd');
      ctx.fillStyle = tg;
      roundRect(0, 0, level.width, 18, 6); ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.fillRect(8, 2, level.width - 16, 2);
      return;
    }
    if (level.theme === 'street') {
      ctx.fillStyle = '#495057';
      ctx.fillRect(left, 0, right - left, 120);
      ctx.fillStyle = '#adb5bd';
      ctx.fillRect(left, 0, right - left, 5);          // curb edge
      ctx.fillStyle = '#f8f9fa';
      for (let x = Math.floor(left / 120) * 120; x < right; x += 120) ctx.fillRect(x, 52, 64, 6);  // lane markings
      ctx.fillStyle = '#69a85f';
      ctx.fillRect(left, 120, right - left, 680);
      return;
    }
    if (level.theme === 'kitchen') {
      // checkered tiles
      const T = 40;
      for (let x = Math.floor(left / T) * T; x < right; x += T) {
        for (let r = 0; r < 4; r++) {
          ctx.fillStyle = ((x / T + r) & 1) ? '#4b4458' : '#625a72';
          ctx.fillRect(x, r * T, T, T);
        }
      }
      ctx.fillStyle = '#3a3346';
      ctx.fillRect(left, 160, right - left, 640);
      ctx.fillStyle = '#8a7a66';
      ctx.fillRect(left, -6, right - left, 8);   // baseboard
      roundRect(level.spawnX - 60, -4, 120, 10, 5);
      ctx.fillStyle = '#6aa3c9';
      ctx.fill();
      return;
    }
    ctx.fillStyle = '#4a3a5a';
    ctx.fillRect(left, 0, right - left, 800);
    ctx.fillStyle = '#5c4870';
    ctx.fillRect(left, 0, right - left, 6);
    // doormat
    roundRect(W / 2 - 90, -4, 180, 10, 5);
    ctx.fillStyle = '#c96a5a';
    ctx.fill();
  }

  function drawKitchen() {
    const top = cam.y - 10;
    const bottom = cam.y + view.viewH + 10;
    const left = cam.x - 10;
    const right = cam.x + view.viewW + 10;
    const y0 = Math.max(top, level.topY + 120);
    const y1 = Math.min(bottom, 0);
    const x0 = Math.max(left, 0);
    const x1 = Math.min(right, level.width);
    if (y1 <= y0 || x1 <= x0) return;

    // tiled wall
    ctx.fillStyle = '#efe2c8';
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    const T = 48;
    ctx.fillStyle = 'rgba(150, 120, 80, 0.13)';
    for (let x = Math.ceil(x0 / T) * T; x < x1; x += T) ctx.fillRect(x, y0, 2, y1 - y0);
    for (let y = Math.ceil(y0 / T) * T; y < y1; y += T) ctx.fillRect(x0, y, x1 - x0, 2);

    for (const d of level.decor) {
      if (d.y > bottom || d.y + d.h < top || d.x > right || d.x + d.w < left) continue;
      drawDecor(d);
    }

    // side walls and ceiling
    ctx.fillStyle = '#b89c74';
    ctx.fillRect(0, y0, 8, y1 - y0);
    ctx.fillRect(level.width - 8, y0, 8, y1 - y0);
    const ceil = level.topY + 120;
    if (ceil > top && ceil < bottom + 40) ctx.fillRect(-20, ceil - 30, level.width + 40, 30);
  }

  // Sunny street: parallax clouds and buildings, then the forest at the end.
  function drawStreet() {
    const left = cam.x - 20;
    const right = cam.x + view.viewW + 20;

    // clouds (slow parallax)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (const c of level.clouds) {
      const x = c.x + cam.x * 0.85;
      if (x + 160 < left || x - 60 > right) continue;
      const r = 26 * c.s;
      ctx.beginPath();
      ctx.arc(x, c.y, r, 0, Math.PI * 2);
      ctx.arc(x + r * 1.1, c.y - r * 0.5, r * 1.2, 0, Math.PI * 2);
      ctx.arc(x + r * 2.3, c.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x, c.y, r * 2.3, r);
    }

    // buildings and shops (half-speed parallax)
    for (const h of level.houses) {
      const x = h.x + cam.x * 0.5;
      if (x + h.w < left || x > right) continue;
      drawBuilding(h, x);
    }
    // haze, so the background reads as far away
    ctx.fillStyle = 'rgba(215, 238, 255, 0.4)';
    ctx.fillRect(left, cam.y - 20, right - left, -26 - cam.y + 20);

    // sidewalk behind the road
    ctx.fillStyle = '#d5d0c8';
    ctx.fillRect(left, -26, right - left, 26);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.07)';
    for (let x = Math.floor(left / 60) * 60; x < right; x += 60) ctx.fillRect(x, -26, 2, 26);

    // forest at the end
    const fx = level.goal.x;
    if (right > fx - 200) {
      ctx.fillStyle = '#5d9c59';
      ctx.fillRect(fx - 40, -60, level.width - fx + 600, 60);
      for (const t of level.trees) {
        if (t.x + t.r < left || t.x - t.r > right) continue;
        ctx.fillStyle = '#7a5230';
        ctx.fillRect(t.x - 7, -t.h * 0.55, 14, t.h * 0.55);
        const greens = t.shade < 0.5 ? ['#2f7d4f', '#3f9a5f'] : ['#2a6b45', '#4caf6d'];
        ctx.fillStyle = greens[0];
        ctx.beginPath(); ctx.arc(t.x, -t.h * 0.6, t.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = greens[1];
        ctx.beginPath(); ctx.arc(t.x - t.r * 0.3, -t.h * 0.75, t.r * 0.75, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(t.x + t.r * 0.35, -t.h * 0.9, t.r * 0.6, 0, Math.PI * 2); ctx.fill();
      }
      // signpost at the forest edge
      ctx.fillStyle = '#8a5a32';
      ctx.fillRect(fx - 4, -110, 8, 110);
      roundRect(fx - 46, -128, 92, 30, 6);
      ctx.fillStyle = '#a8703f';
      ctx.fill();
      ctx.fillStyle = '#fff6e0';
      ctx.font = '700 14px Fredoka, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tr('world.forest'), fx, -113);
    }
  }

  function drawBuilding(h, x) {
    const y = -26 - h.h;
    ctx.fillStyle = h.color;
    ctx.fillRect(x, y, h.w, h.h);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
    ctx.fillRect(x + h.w - 10, y, 10, h.h);
    if (h.style === 'house') {
      ctx.fillStyle = '#b5523b';
      ctx.beginPath(); ctx.moveTo(x - 10, y); ctx.lineTo(x + h.w / 2, y - 60); ctx.lineTo(x + h.w + 10, y); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
      ctx.fillRect(x - 4, y, h.w + 8, 10);
    }
    // windows
    ctx.fillStyle = 'rgba(120, 170, 210, 0.75)';
    const shopFloor = h.style === 'shop' ? 80 : 0;
    for (let wy = y + 22; wy < -26 - 40 - shopFloor; wy += 50) {
      for (let wx = x + 18; wx < x + h.w - 34; wx += 44) ctx.fillRect(wx, wy, 24, 30);
    }
    if (h.style === 'shop') {
      // shop front with a striped awning and a sign
      const by = -26 - 80;
      ctx.fillStyle = 'rgba(150, 200, 230, 0.85)';
      ctx.fillRect(x + 14, by + 26, h.w - 60, 54);
      ctx.fillStyle = 'rgba(90, 60, 40, 0.8)';
      ctx.fillRect(x + h.w - 40, by + 26, 26, 54);
      for (let k = 0; k < h.w; k += 20) {
        ctx.fillStyle = (k / 20) % 2 ? '#fff' : `hsl(${h.hue}, 70%, 60%)`;
        ctx.fillRect(x + k, by + 6, Math.min(20, h.w - k), 16);
      }
      ctx.fillStyle = `hsl(${h.hue}, 50%, 30%)`;
      ctx.font = '700 13px Fredoka, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(h.name, x + h.w / 2, by - 8);
    }
  }

  function drawProp(p) {
    const { x, y, w, h } = p;
    const shadow = () => {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.beginPath(); ctx.ellipse(x + w / 2, 0, w * 0.55, 5, 0, 0, Math.PI * 2); ctx.fill();
    };
    switch (p.type) {
      case 'hydrant':
        shadow();
        ctx.fillStyle = '#e03131';
        roundRect(x + 4, y + 8, w - 8, h - 8, 5); ctx.fill();
        roundRect(x, y + 14, w, 8, 3); ctx.fill();
        ctx.beginPath(); ctx.arc(x + w / 2, y + 8, w / 2 - 3, Math.PI, 0); ctx.fill();
        break;
      case 'trash':
        shadow();
        ctx.fillStyle = '#5c7cfa';
        roundRect(x + 3, y + 6, w - 6, h - 6, 4); ctx.fill();
        ctx.fillStyle = '#4263eb';
        roundRect(x, y, w, 9, 4); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        for (let k = x + 10; k < x + w - 6; k += 9) ctx.fillRect(k, y + 16, 3, h - 26);
        break;
      case 'mailbox':
        shadow();
        ctx.fillStyle = '#495057';
        ctx.fillRect(x + w / 2 - 4, y + 30, 8, h - 30);
        ctx.fillStyle = '#1c7ed6';
        roundRect(x, y, w, 34, 12); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillRect(x + 8, y + 12, w - 16, 4);
        break;
      case 'crates':
      case 'crates2':
        shadow();
        for (let cy = 0; cy < h; cy += 56) {
          const by = -cy - 56;
          ctx.fillStyle = '#c08a4f';
          ctx.fillRect(x, by, w, 56);
          ctx.strokeStyle = '#8a5a2b';
          ctx.lineWidth = 3;
          ctx.strokeRect(x + 1.5, by + 1.5, w - 3, 53);
          ctx.beginPath(); ctx.moveTo(x + 3, by + 3); ctx.lineTo(x + w - 3, by + 53); ctx.stroke();
        }
        break;
      case 'bench':
        shadow();
        ctx.fillStyle = '#495057';
        ctx.fillRect(x + 8, y + 8, 6, h - 8);
        ctx.fillRect(x + w - 14, y + 8, 6, h - 8);
        ctx.fillStyle = '#b5793f';
        roundRect(x, y, w, 9, 3); ctx.fill();
        ctx.fillRect(x + 4, y - 26, w - 8, 7);
        ctx.fillRect(x + 4, y - 14, w - 8, 7);
        break;
      case 'wall':
        shadow();
        ctx.fillStyle = '#c9a27e';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(120, 70, 40, 0.25)';
        for (let r = 0; r * 18 < h; r++) {
          ctx.fillRect(x, y + r * 18, w, 2);
          for (let k = (r % 2) * 18; k < w; k += 36) ctx.fillRect(x + k, y + r * 18, 2, 18);
        }
        ctx.fillStyle = '#b08766';
        ctx.fillRect(x - 4, y, w + 8, 8);
        break;
      case 'busstop':
        shadow();
        ctx.fillStyle = '#868e96';
        ctx.fillRect(x + 6, y + 8, 6, h - 8);
        ctx.fillRect(x + w - 12, y + 8, 6, h - 8);
        ctx.fillStyle = 'rgba(180, 220, 240, 0.45)';
        ctx.fillRect(x + 12, y + 14, w - 24, h - 50);
        ctx.fillStyle = '#b5793f';
        ctx.fillRect(x + 20, -34, w - 40, 7);
        ctx.fillStyle = '#2b8a3e';
        roundRect(x - 6, y, w + 12, 12, 4); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '700 11px Fredoka, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('BUS', x + w / 2, y + 30);
        break;
      case 'umbrella': {
        shadow();
        // café table + umbrella; the canopy is the platform
        ctx.fillStyle = '#868e96';
        ctx.fillRect(x + w / 2 - 2, y, 4, h);
        ctx.fillStyle = '#e9ecef';
        roundRect(x + w / 2 - 26, -36, 52, 6, 3); ctx.fill();
        ctx.fillRect(x + w / 2 - 2, -36, 4, 36);
        const segs = 6;
        for (let k = 0; k < segs; k++) {
          ctx.fillStyle = k % 2 ? '#fff' : `hsl(${p.hue}, 75%, 58%)`;
          ctx.beginPath();
          ctx.moveTo(x + w / 2, y - 14);
          ctx.lineTo(x + (k / segs) * w, y + 6);
          ctx.lineTo(x + ((k + 1) / segs) * w, y + 6);
          ctx.closePath();
          ctx.fill();
        }
        break;
      }
      case 'kiosk':
        shadow();
        ctx.fillStyle = `hsl(${p.hue}, 45%, 72%)`;
        ctx.fillRect(x + 6, y + 10, w - 12, h - 10);
        ctx.fillStyle = 'rgba(150, 200, 230, 0.9)';
        ctx.fillRect(x + 20, y + 40, w - 40, 50);
        ctx.fillStyle = `hsl(${p.hue}, 45%, 45%)`;
        ctx.fillRect(x + 14, y + 96, w - 28, 10);
        ctx.fillStyle = '#5f4b3a';
        roundRect(x, y, w, 12, 4); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '700 12px Fredoka, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('KIOSK', x + w / 2, y + 26);
        break;
      case 'shop':
        shadow();
        ctx.fillStyle = `hsl(${p.hue}, 35%, 80%)`;
        ctx.fillRect(x, y + 10, w, h - 10);
        ctx.fillStyle = 'rgba(150, 200, 230, 0.9)';
        ctx.fillRect(x + 20, -90, w - 90, 80);
        ctx.fillStyle = '#6b4b35';
        ctx.fillRect(x + w - 56, -96, 36, 96);
        ctx.fillStyle = 'rgba(150, 200, 230, 0.8)';
        ctx.fillRect(x + 24, y + 26, 50, 34);
        ctx.fillRect(x + w - 74, y + 26, 50, 34);
        ctx.fillStyle = `hsl(${p.hue}, 50%, 30%)`;
        ctx.font = '700 15px Fredoka, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.name, x + w / 2, y + 44);
        ctx.fillStyle = '#7a6a5a';
        roundRect(x - 6, y, w + 12, 12, 4); ctx.fill();
        break;
      case 'towels': {
        const cols = ['#a5d8ff', '#ffc9c9', '#b2f2bb'];
        for (let k = 0; k < 3; k++) {
          roundRect(x + (k % 2) * 4, y + k * 15, w - 4, 15, 6);
          ctx.fillStyle = cols[k];
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.5)';
          ctx.fillRect(x + 8, y + k * 15 + 3, w - 20, 2);
        }
        break;
      }
      case 'scale':
        ctx.fillStyle = '#dee2e6';
        roundRect(x, y, w, h, 6); ctx.fill();
        ctx.fillStyle = '#adb5bd';
        ctx.fillRect(x, y, w, 5);
        roundRect(x + w / 2 - 22, y + 10, 44, 14, 3);
        ctx.fillStyle = '#2b3a42';
        ctx.fill();
        ctx.fillStyle = '#69db7c';
        ctx.font = '700 10px Fredoka, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('4.2 kg', x + w / 2, y + 17);
        break;
      case 'awning':
        for (let k = 0; k < w; k += 15) {
          ctx.fillStyle = (k / 15) % 2 ? '#fff' : `hsl(${p.hue}, 70%, 58%)`;
          ctx.beginPath();
          ctx.moveTo(x + k, y); ctx.lineTo(x + Math.min(w, k + 15), y);
          ctx.lineTo(x + Math.min(w, k + 15), y + h + 6); ctx.lineTo(x + k, y + h);
          ctx.fill();
        }
        break;
    }
  }

  // Vet's office: a fixed view of the wall behind the exam table.
  function drawVetRoom() {
    const left = cam.x - 20;
    const right = cam.x + view.viewW + 20;
    // wall tiles (lower half) and a rail
    ctx.fillStyle = '#e8f6f2';
    ctx.fillRect(left, -150, right - left, 150);
    ctx.fillStyle = 'rgba(80, 140, 130, 0.12)';
    for (let x = Math.floor(left / 40) * 40; x < right; x += 40) ctx.fillRect(x, -150, 2, 150);
    for (let y = -150; y < 0; y += 40) ctx.fillRect(left, y, right - left, 2);
    ctx.fillStyle = '#8cc9bb';
    ctx.fillRect(left, -156, right - left, 8);

    // window with blinds
    roundRect(30, -300, 150, 120, 6);
    ctx.fillStyle = '#bfe6ff';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    for (let y = -296; y < -230; y += 10) ctx.fillRect(34, y, 142, 5);

    // poster with a paw and a cross
    roundRect(250, -310, 140, 120, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.fillStyle = '#ff8fa3';
    ctx.beginPath(); ctx.arc(320, -240, 20, 0, Math.PI * 2); ctx.fill();
    for (const [dx, dy] of [[-22, -28], [-8, -38], [8, -38], [22, -28]]) {
      ctx.beginPath(); ctx.arc(320 + dx, -240 + dy, 8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#2f9e88';
    ctx.font = '700 14px Fredoka, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HAPPY PETS', 320, -205);
    ctx.fillStyle = '#e03131';
    ctx.fillRect(366, -302, 6, 18);
    ctx.fillRect(360, -296, 18, 6);

    // cabinet with jars (only on the wide landscape table)
    if (level.width < 600) return;
    roundRect(450, -320, 160, 150, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#9fd4c8';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#9fd4c8';
    ctx.fillRect(452, -248, 156, 4);
    const jars = ['#ffc9c9', '#a5d8ff', '#b2f2bb', '#ffec99', '#d0bfff'];
    for (let k = 0; k < 5; k++) {
      ctx.fillStyle = jars[k];
      roundRect(462 + k * 29, -290, 22, 38, 5); ctx.fill();
      roundRect(462 + k * 29, -236, 22, 52, 5); ctx.fill();
    }
  }

  function drawNeedle(n) {
    let alpha = 1;
    if (n.stuck) alpha = 1 - n.stuckT / 0.8;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(n.x, n.y);
    if (n.delay > 0) ctx.rotate(Math.sin(game.clock * 16 + n.x) * 0.06);   // wobble before dropping
    // needle
    ctx.strokeStyle = '#adb5bd';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -30); ctx.stroke();
    // hub
    ctx.fillStyle = '#868e96';
    ctx.fillRect(-4, -36, 8, 6);
    // barrel with liquid
    ctx.fillStyle = 'rgba(235, 248, 255, 0.85)';
    ctx.strokeStyle = '#74a9c4';
    ctx.lineWidth = 2;
    roundRect(-8, -92, 16, 56, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = `hsla(${n.hue}, 70%, 55%, 0.8)`;
    ctx.fillRect(-6, -72, 12, 34);
    ctx.fillStyle = 'rgba(60, 100, 120, 0.6)';
    for (let k = 0; k < 5; k++) ctx.fillRect(-7, -86 + k * 10, 5, 1.5);
    // flange, plunger rod and thumb rest
    ctx.fillStyle = '#74a9c4';
    ctx.fillRect(-14, -96, 28, 5);
    ctx.fillStyle = '#ced4da';
    ctx.fillRect(-2, -118, 4, 24);
    ctx.fillStyle = '#74a9c4';
    ctx.fillRect(-10, -122, 20, 5);
    ctx.restore();
  }

  // Red target where a syringe will land, shown from the moment it appears.
  function drawImpact(n) {
    if (n.stuck) return;
    const k = clamp(n.age / n.total, 0, 1);       // 0 = just spawned, 1 = about to hit
    const pulse = 0.5 + 0.3 * Math.sin(game.clock * 14);
    ctx.save();
    ctx.fillStyle = `rgba(240, 40, 60, ${0.18 + 0.25 * k})`;
    ctx.beginPath(); ctx.ellipse(n.x, n.impactY, 24, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(220, 20, 40, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(n.x, n.impactY, 24, 7, 0, 0, Math.PI * 2); ctx.stroke();
    // shrinking ring counts down to the hit
    const r = lerp(24, 3, k);
    ctx.strokeStyle = 'rgba(200, 0, 30, 0.9)';
    ctx.beginPath(); ctx.ellipse(n.x, n.impactY, r, r * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
    // faint drop line
    ctx.strokeStyle = 'rgba(220, 20, 40, 0.18)';
    ctx.setLineDash([4, 6]);
    ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(n.x, n.impactY); ctx.stroke();
    ctx.restore();
  }

  function drawCar(c) {
    const { x, w, h, color } = c;
    const front = c.vx < 0 ? 0 : 1;   // which end is the front
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath(); ctx.ellipse(x + w / 2, 2, w * 0.52, 6, 0, 0, Math.PI * 2); ctx.fill();
    // cabin
    const vanLike = c.type === 'van';
    const cabX = vanLike ? (front ? x + 6 : x + w * 0.28) : x + w * 0.22;
    const cabW = vanLike ? w * 0.66 : w * 0.56;
    roundRect(cabX, -h, cabW, h * 0.6, vanLike ? 8 : 16);
    ctx.fillStyle = color;
    ctx.fill();
    // windows
    ctx.fillStyle = 'rgba(190, 230, 255, 0.95)';
    const wy = -h + 7;
    const wh = h * 0.6 - 14;
    ctx.fillRect(cabX + 9, wy, cabW / 2 - 13, wh);
    ctx.fillRect(cabX + cabW / 2 + 4, wy, cabW / 2 - 13, wh);
    // body
    roundRect(x, -h * 0.5, w, h * 0.5 - 6, 10);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    ctx.fillRect(x + 6, -12, w - 12, 4);
    // lights
    ctx.fillStyle = '#fff3bf';
    ctx.fillRect(front ? x + w - 8 : x, -h * 0.42, 8, 8);
    ctx.fillStyle = '#ff6b6b';
    ctx.fillRect(front ? x : x + w - 6, -h * 0.42, 6, 8);
    // wheels
    for (const wx of [x + w * 0.2, x + w * 0.8]) {
      ctx.fillStyle = '#212529';
      ctx.beginPath(); ctx.arc(wx, -13, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#adb5bd';
      ctx.beginPath(); ctx.arc(wx, -13, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#495057';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx + Math.cos(c.wheel) * 11, -13 + Math.sin(c.wheel) * 11);
      ctx.lineTo(wx - Math.cos(c.wheel) * 11, -13 - Math.sin(c.wheel) * 11);
      ctx.stroke();
    }
  }

  // Off-screen cars about to arrive get a warning sign at the screen edge.
  function drawCarWarnings() {
    if (!level.cars || game.wonAt) return;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    const groundY = (-40 - cam.y) * view.scale;
    for (const c of game.cars) {
      const sx = (c.x - cam.x) * view.scale;
      const sw = c.w * view.scale;
      let edge = null;
      let dist = 0;
      if (c.vx < 0 && sx > view.cssW) { edge = 'right'; dist = sx - view.cssW; }
      if (c.vx > 0 && sx + sw < 0) { edge = 'left'; dist = -(sx + sw); }
      if (!edge) continue;
      const eta = dist / view.scale / Math.abs(c.vx);
      if (eta > 1.4) continue;
      const pulse = 0.6 + 0.4 * Math.sin(game.clock * 18);
      const cx = edge === 'right' ? view.cssW - 34 : 34;
      ctx.globalAlpha = pulse;
      ctx.fillStyle = '#ffd43b';
      ctx.strokeStyle = '#212529';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, groundY - 22); ctx.lineTo(cx + 22, groundY + 16); ctx.lineTo(cx - 22, groundY + 16);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#212529';
      ctx.font = '800 22px Fredoka, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', cx, groundY + 4);
      ctx.globalAlpha = 1;
    }
  }

  function drawDecor(d) {
    const { x, y, w, h } = d;
    if (d.kind === 'cabinet') {
      roundRect(x, y, w, h, 8);
      ctx.fillStyle = 'rgba(160, 110, 70, 0.32)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(120, 80, 45, 0.35)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 10, y + 10, w / 2 - 15, h - 20);
      ctx.strokeRect(x + w / 2 + 5, y + 10, w / 2 - 15, h - 20);
      ctx.fillStyle = 'rgba(120, 80, 45, 0.45)';
      ctx.fillRect(x + w / 2 - 12, y + h / 2 - 8, 4, 16);
      ctx.fillRect(x + w / 2 + 8, y + h / 2 - 8, 4, 16);
    } else if (d.kind === 'window') {
      roundRect(x, y, w, h, 6);
      ctx.fillStyle = 'rgba(150, 200, 235, 0.45)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h);
      ctx.moveTo(x, y + h / 2); ctx.lineTo(x + w, y + h / 2);
      ctx.stroke();
    } else if (d.kind === 'clock') {
      const r = Math.min(w, h) * 0.28;
      const cx = x + w / 2, cy = y + h / 2;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(120, 90, 60, 0.5)';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - r * 0.7);
      ctx.moveTo(cx, cy); ctx.lineTo(cx + r * 0.5, cy + r * 0.2);
      ctx.stroke();
    } else {
      roundRect(x + w * 0.2, y + h * 0.15, w * 0.6, h * 0.7, 4);
      ctx.fillStyle = 'rgba(255, 180, 120, 0.3)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(140, 95, 55, 0.4)';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
  }

  function drawPlatform(p) {
    if (p.kind === 'floor') return;
    if (p.kind === 'handle') { drawHandle(p); return; }
    if (p.kind === 'can') { drawCan(p); return; }
    if (p.kind === 'prop') { drawProp(p); return; }
    if (p.kind === 'trampoline') { drawTrampoline(p); return; }
    if (p.kind === 'breakable') { drawBreakable(p); return; }

    const kitchen = level.theme === 'kitchen';
    const colors = {
      normal: kitchen ? ['#e2b07a', '#a8703f'] : ['#fff3dd', '#e8cfa6'],
      moving: ['#bfe3ff', '#7fb5e6'],
      shelf: kitchen ? ['#f4f5f7', '#b5bac4'] : ['#e3a86e', '#b87a47'],
      checkpoint: ['#b6f0c8', '#5fbf85'],
    }[p === game.checkpoint ? 'checkpoint' : p.kind];

    // shadow
    roundRect(p.x + 3, p.y + 5, p.w, p.h, 6);
    ctx.fillStyle = 'rgba(40, 20, 10, 0.25)';
    ctx.fill();

    roundRect(p.x, p.y, p.w, p.h, 6);
    ctx.fillStyle = colors[1];
    ctx.fill();
    roundRect(p.x, p.y, p.w, Math.min(8, p.h * 0.5), 6);
    ctx.fillStyle = colors[0];
    ctx.fill();

    if (p.kind === 'moving') {
      ctx.fillStyle = 'rgba(40, 80, 130, 0.5)';
      const cy = p.y + p.h * 0.62;
      ctx.beginPath();
      ctx.moveTo(p.x + 8, cy); ctx.lineTo(p.x + 14, cy - 4); ctx.lineTo(p.x + 14, cy + 4); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(p.x + p.w - 8, cy); ctx.lineTo(p.x + p.w - 14, cy - 4); ctx.lineTo(p.x + p.w - 14, cy + 4); ctx.fill();
    }

    if (p.kind === 'shelf' && p.label) {
      ctx.fillStyle = 'rgba(70, 35, 15, 0.55)';
      ctx.font = '600 11px Fredoka, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p === game.checkpoint ? 'CHECKPOINT ' + p.label.replace(/ /g, '') : p.label,
        p.x + p.w / 2, p.y + p.h * 0.65);
    }
  }

  function drawTrampoline(p) {
    const sq = Math.sin(p.boing * Math.PI) * 6;   // mat dips when bounced on
    const cx = p.x + p.w / 2;
    // springs
    ctx.strokeStyle = '#6b6f7a';
    ctx.lineWidth = 2.5;
    for (const sx of [p.x + 10, p.x + p.w - 10]) {
      ctx.beginPath();
      ctx.moveTo(sx, p.y + 4 + sq);
      for (let k = 1; k <= 4; k++) ctx.lineTo(sx + (k % 2 ? 4 : -4), p.y + 4 + sq + k * (14 - sq) / 4);
      ctx.stroke();
    }
    // base
    roundRect(p.x + 2, p.y + 16, p.w - 4, 6, 3);
    ctx.fillStyle = '#3d3f47';
    ctx.fill();
    // mat
    roundRect(p.x, p.y + sq, p.w, 8, 4);
    ctx.fillStyle = '#ff5d73';
    ctx.fill();
    roundRect(p.x + 4, p.y + sq + 1, p.w - 8, 3, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fill();
    // launch direction chevrons
    const a = Math.atan2(p.launchVy, p.launchVx);
    const bob = (game.clock * 1.5) % 1;
    ctx.save();
    ctx.translate(cx, p.y - 14);
    ctx.rotate(a);
    for (let k = 0; k < 2; k++) {
      const o = (k + bob) * 9;
      ctx.strokeStyle = `rgba(255, 93, 115, ${0.9 - (k + bob) * 0.35})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(o - 4, -6); ctx.lineTo(o + 3, 0); ctx.lineTo(o - 4, 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBreakable(p) {
    let alpha = 1;
    if (p.broken) {
      const fadeIn = p.respawnT - (BREAK_RESPAWN - 0.5);
      if (fadeIn <= 0) return;
      alpha = fadeIn / 0.5;
    }
    const crack = p.cracking ? p.crackT / BREAK_DELAY : 0;
    const shake = crack ? Math.sin(game.clock * 70) * 1.5 * crack : 0;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(shake, 0);
    roundRect(p.x + 3, p.y + 5, p.w, p.h, 5);
    ctx.fillStyle = 'rgba(40, 20, 10, 0.2)';
    ctx.fill();
    roundRect(p.x, p.y, p.w, p.h, 5);
    ctx.fillStyle = '#e8b85c';
    ctx.fill();
    roundRect(p.x, p.y, p.w, 7, 5);
    ctx.fillStyle = '#f6d58e';
    ctx.fill();
    // cracker holes
    ctx.fillStyle = 'rgba(150, 95, 30, 0.55)';
    for (let x = p.x + 9; x < p.x + p.w - 4; x += 13) {
      ctx.beginPath(); ctx.arc(x, p.y + 10, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    // cracks grow while it's about to break
    if (crack > 0) {
      ctx.strokeStyle = 'rgba(90, 50, 15, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const mx = p.x + p.w / 2;
      ctx.moveTo(mx, p.y);
      ctx.lineTo(mx - 4, p.y + 6 * Math.min(1, crack * 2));
      ctx.lineTo(mx + 3, p.y + p.h * Math.min(1, crack * 1.5));
      if (crack > 0.5) {
        ctx.moveTo(mx - 4, p.y + 6);
        ctx.lineTo(mx - 4 - p.w * 0.25 * (crack - 0.5) * 2, p.y + 10);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCan(c) {
    const { x, y, w, h } = c;
    const open = game.goalAnim;
    // glow to attract attention
    if (!game.wonAt) {
      const pulse = 0.35 + 0.25 * Math.sin(game.clock * 3);
      ctx.strokeStyle = `rgba(255, 210, 120, ${pulse})`;
      ctx.lineWidth = 3;
      roundRect(x - 8, y - 12, w + 16, h + 16, 14);
      ctx.stroke();
    }
    // body
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#8d96a1');
    g.addColorStop(0.35, '#eef2f5');
    g.addColorStop(1, '#7f8893');
    ctx.fillStyle = g;
    ctx.fillRect(x, y + 5, w, h - 8);
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + h - 3, w / 2, 5, 0, 0, Math.PI); ctx.fill();
    // label with a fish
    ctx.fillStyle = '#ff8a3d';
    ctx.fillRect(x, y + 15, w, h - 30);
    ctx.fillStyle = '#fff3e0';
    const fy = y + 15 + (h - 30) / 2;
    ctx.beginPath(); ctx.ellipse(x + w / 2 - 4, fy, 12, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + w / 2 + 6, fy); ctx.lineTo(x + w / 2 + 16, fy - 7); ctx.lineTo(x + w / 2 + 16, fy + 7); ctx.fill();
    ctx.fillStyle = '#ff8a3d';
    ctx.beginPath(); ctx.arc(x + w / 2 - 11, fy - 1, 1.6, 0, Math.PI * 2); ctx.fill();
    // food inside, visible once the lid opens
    ctx.fillStyle = open > 0.05 ? '#9a5b3a' : '#cfd6dc';
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + 5, w / 2, 6, 0, 0, Math.PI * 2); ctx.fill();
    // lid, hinged on the left
    ctx.save();
    ctx.translate(x, y + 5);
    ctx.rotate(-open * 2.6);
    ctx.fillStyle = '#e3e8ec';
    ctx.strokeStyle = '#9aa3ad';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(w / 2, 0, w / 2, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(w * 0.7, -1, 6, 3, 0, 0, Math.PI * 2); ctx.stroke(); // pull tab
    ctx.restore();
  }

  function drawHandle(h) {
    const t = game.goalAnim;
    // rosette
    ctx.fillStyle = 'rgba(40, 20, 10, 0.3)';
    ctx.beginPath(); ctx.arc(h.pivotX + 3, h.pivotY + 5, 22, 0, Math.PI * 2); ctx.fill();
    const rg = ctx.createRadialGradient(h.pivotX - 6, h.pivotY - 6, 2, h.pivotX, h.pivotY, 22);
    rg.addColorStop(0, '#fff2b0');
    rg.addColorStop(1, '#c9951e');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(h.pivotX, h.pivotY, 22, 0, Math.PI * 2); ctx.fill();

    // bar (rotates down on win)
    ctx.save();
    ctx.translate(h.pivotX, h.pivotY);
    ctx.rotate(-t);
    roundRect(-h.w, -h.h / 2, h.w + 10, h.h, 7);
    const bg = ctx.createLinearGradient(0, -h.h / 2, 0, h.h / 2);
    bg.addColorStop(0, '#ffe58a');
    bg.addColorStop(1, '#c48a12');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.restore();

    // keyhole plate below
    roundRect(h.pivotX - 9, h.pivotY + 40, 18, 44, 8);
    ctx.fillStyle = '#d9a82a';
    ctx.fill();
    ctx.fillStyle = '#4a2d10';
    ctx.beginPath(); ctx.arc(h.pivotX, h.pivotY + 56, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(h.pivotX - 2, h.pivotY + 56, 4, 12);

    // glow to attract attention
    if (!game.wonAt) {
      const pulse = 0.35 + 0.25 * Math.sin(game.clock * 3);
      ctx.strokeStyle = `rgba(255, 230, 140, ${pulse})`;
      ctx.lineWidth = 3;
      roundRect(h.x - 6, h.y - 8, h.w + 12, h.h + 14, 12);
      ctx.stroke();
    }
  }

  function drawPlayer() {
    const set = sprites[game.catKey];
    if (!set) return;
    const p = player;
    const pose = POSE_FOR_STATE[p.state] || 'idle';
    const img = set[pose];
    const k = pose === 'hit' ? set.hitScale : set.scale;

    let x = p.x, y = p.y;
    // ride the handle down during the win animation
    if (game.wonAt && level.goal.kind === 'handle') {
      const h = level.goal;
      const dxp = p.x - h.pivotX;
      x = h.pivotX + dxp * Math.cos(game.goalAnim);
      y = h.y - dxp * Math.sin(game.goalAnim);
    }

    // soft shadow when grounded
    if (p.grounded) {
      ctx.fillStyle = 'rgba(30, 15, 5, 0.22)';
      ctx.beginPath();
      ctx.ellipse(x, y + 1, 20, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!img) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - HW, y - PH, HW * 2, PH);
      return;
    }

    const w = img.width * k;
    const h = img.height * k;
    const air = pose === 'jump' || pose === 'falling' || pose === 'hit';
    const sx = p.squash;
    const sy = 1 / p.squash;

    if (game.jet) drawJetpackShape(x - p.facing * 14, y - PH / 2, true);

    ctx.save();
    if (game.blink > 0 && Math.floor(game.blink * 10) % 2 === 0) ctx.globalAlpha = 0.25;
    if (air) {
      ctx.translate(x, y - PH / 2);
      ctx.scale(sx, sy);
      if (pose === 'hit') ctx.rotate(p.spin);
      else if (p.facing < 0) ctx.scale(-1, 1);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
    } else {
      ctx.translate(x, y + 2);
      ctx.scale(sx, sy);
      if (p.facing < 0 && pose !== 'sitting') ctx.scale(-1, 1);
      ctx.drawImage(img, -w / 2, -h, w, h);
    }
    ctx.restore();
  }

  function drawAimArrow() {
    if (!aim.active) return;
    const p = player;
    const ok = aim.power >= MIN_POWER;
    const len = 28 + aim.power * 120;
    const ox = p.x;
    const oy = p.y - PH / 2;
    const dx = Math.cos(aim.angle);
    const dy = -Math.sin(aim.angle);
    const ex = ox + dx * len;
    const ey = oy + dy * len;

    const hue = 120 - 120 * aim.power; // green -> red
    const color = ok ? `hsl(${hue}, 90%, 60%)` : 'rgba(255,255,255,0.45)';

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // outline for contrast
    ctx.strokeStyle = 'rgba(20, 10, 30, 0.55)';
    ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(ox + dx * 16, oy + dy * 16); ctx.lineTo(ex - dx * 8, ey - dy * 8); ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(ox + dx * 16, oy + dy * 16); ctx.lineTo(ex - dx * 8, ey - dy * 8); ctx.stroke();

    // head
    const hx = ex + dx * 8, hy = ey + dy * 8;
    const nx = -dy, ny = dx;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(ex - dx * 8 + nx * 11, ey - dy * 8 + ny * 11);
    ctx.lineTo(ex - dx * 8 - nx * 11, ey - dy * 8 - ny * 11);
    ctx.closePath();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20, 10, 30, 0.55)';
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fill();

    // power readout
    ctx.font = '700 13px Fredoka, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tx = ex + dx * 26, ty = ey + dy * 26;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20, 10, 30, 0.6)';
    const label = ok ? Math.round(aim.power * 100) + '%' : tr('hud.cancel');
    ctx.strokeText(label, tx, ty);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, tx, ty);
    ctx.restore();
  }

  function drawDragGuide() {
    if (!aim.active) return;
    // screen-space: where the finger started and where it is now
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 6]);
    ctx.beginPath(); ctx.moveTo(aim.sx, aim.sy); ctx.lineTo(aim.cx, aim.cy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(aim.sx, aim.sy, 14, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath(); ctx.arc(aim.cx, aim.cy, 8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawParticles() {
    for (const q of particles) {
      const a = 1 - q.t / q.life;
      if (q.confetti) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, a * 2);
        ctx.translate(q.x, q.y);
        ctx.rotate(q.rot);
        ctx.fillStyle = q.color;
        ctx.fillRect(-q.r, -q.r / 2, q.r * 2, q.r);
        ctx.restore();
      } else {
        ctx.fillStyle = q.color + (a * 0.7).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function drawWinGlow() {
    if (!game.wonAt) return;
    const t = clamp((game.clock - game.wonAt) / 1.6, 0, 1);
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.fillStyle = `rgba(255, 230, 170, ${t * 0.35})`;
    ctx.fillRect(0, 0, view.cssW, view.cssH);
  }

  function render() {
    drawBackground();
    worldTransform();
    if (level.theme === 'kitchen') drawKitchen();
    else if (level.theme === 'street') drawStreet();
    else if (level.theme === 'vet') drawVetRoom();
    else drawDoor();
    drawFloor();

    const top = cam.y - 40;
    const bottom = cam.y + view.viewH + 40;
    const left = cam.x - 60;
    const right = cam.x + view.viewW + 60;
    for (const p of level.plats) {
      if (p.y + p.h < top || p.y - 40 > bottom || p.x > right || p.x + p.w < left) continue;
      drawPlatform(p);
    }
    drawCoins();
    if (level.cars) for (const c of game.cars) drawCar(c);
    if (level.needles) for (const n of game.needles) drawImpact(n);
    if (game.running) {
      drawJetpackItem();
      drawPlayer();
      if (level.needles) for (const n of game.needles) drawNeedle(n);
      drawParticles();
      drawAimArrow();
      drawDragGuide();
      drawCarWarnings();
    }
    drawWinGlow();
  }

  // ---------------------------------------------------------------------------
  // HUD
  // ---------------------------------------------------------------------------
  const hudCache = {};
  function setText(id, text) {
    if (hudCache[id] !== text) { hudCache[id] = text; $(id).textContent = text; }
  }

  const HEART_SVG = '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.2 0 3.6 1.2 4.3 2.4h2c.7-1.2 2.1-2.4 4.3-2.4 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z"/></svg>';

  function updateHud(force) {
    if (force) for (const k in hudCache) delete hudCache[k];
    const livesKey = gfMode ? 'inf' : game.lives;
    if (hudCache.lives !== livesKey) {
      hudCache.lives = livesKey;
      let html = '';
      if (gfMode) html = '<span class="heart">' + HEART_SVG + '</span><span class="infinite">&infin;</span>';
      else for (let i = 0; i < MAX_LIVES; i++) html += '<span class="heart' + (i < game.lives ? '' : ' lost') + '">' + HEART_SVG + '</span>';
      $('hud-hearts').innerHTML = html;
    }
    setText('hud-time', formatTime(level.survive ? Math.max(0, level.survive - game.time) : game.time));
    const pct = Math.round(progress() * 100);
    setText('hud-progress-text', pct + '%');
    const w = pct + '%';
    if (hudCache.bar !== w) { hudCache.bar = w; $('hud-progress').style.width = w; }
    setText('hud-coins', String(game.coins));
    setText('hud-jumps', (game.jumps === 1 ? tr('hud.jump') : tr('hud.jumps', { n: game.jumps })) +
      (game.hits ? ' · ' + hitsText(game.hits) : game.falls ? ' · ' + (game.falls === 1 ? tr('hud.fall') : tr('hud.falls', { n: game.falls })) : ''));
  }

  // ---------------------------------------------------------------------------
  // Main loop
  // ---------------------------------------------------------------------------
  let last = performance.now();
  let menuOpen = false;   // the menu backdrop covers the canvas, no need to draw it
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    syncAudioPause();
    updateGear();
    if (survivor && survivor.active) {
      survivor.frame(dt);
      requestAnimationFrame(frame);
      return;
    }
    if (hw && hw.active) {
      hw.frame(dt);
      requestAnimationFrame(frame);
      return;
    }
    if (xm && xm.active) {
      xm.frame(dt);
      requestAnimationFrame(frame);
      return;
    }
    if (game.running && !game.paused && !wrongOrientation) {
      accumulator += dt;
      while (accumulator >= STEP) {
        step(STEP);
        accumulator -= STEP;
      }
      if (!game.wonAt && !game.over) game.time = level.survive ? Math.min(level.survive, game.time + dt) : game.time + dt;
      else game.goalAnim = lerp(game.goalAnim, 0.5, Math.min(1, dt * 4));
      updatePlayerAnim(dt);
      updateParticles(dt);
      updateCamera(dt);
      updateHud(false);
    } else if (!game.running) {
      if (menuOpen) { requestAnimationFrame(frame); return; }
      // backdrop behind panels: slowly pan through the level
      game.clock += dt;
      updatePlatforms(dt);
      const f = ((game.clock * 40) % (-level.topY)) / -level.topY;
      cam.y = 90 - view.viewH + f * level.topY;
      cam.x = f * (level.width - view.viewW);
      clampCamera();
    }

    render();
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------------------
  // Screens
  // ---------------------------------------------------------------------------
  const screens = ['title', 'hub', 'levels', 'cats', 'story', 'leaderboard', 'pause', 'win', 'over'];
  const MENU_SCREENS = ['title', 'hub', 'levels', 'cats', 'story', 'leaderboard'];
  let currentScreen = null;

  function showScreen(name) {
    currentScreen = name;
    for (const s of screens) $(s).classList.toggle('hidden', s !== name);
    setMenuChrome(MENU_SCREENS.includes(name) ? name : null);
  }

  // Background picture and logo behind the menu screens
  function setMenuChrome(name) {
    menuOpen = !!name;
    $('menu-bg').classList.toggle('hidden', !name);
    const logo = $('logo');
    if (name === 'title' || name === 'hub') {
      logo.classList.remove('hidden');
      if (!logo.classList.contains('drop')) logo.className = name;
    } else {
      logo.className = 'hidden';
    }
  }

  // The floating settings button shows whenever no in-game HUD (which has its own) is visible.
  let gearShown = null;
  function updateGear() {
    const show = $('loading').classList.contains('hidden') && (wrongOrientation ||
      ($('hud').classList.contains('hidden') && $('sv-hud').classList.contains('hidden') && $('hw-hud').classList.contains('hidden') && $('xm-hud').classList.contains('hidden')));
    if (show !== gearShown) { gearShown = show; $('btn-settings').classList.toggle('hidden', !show); }
  }

  function floatText(el, text) {
    const r = el.getBoundingClientRect();
    const d = document.createElement('div');
    d.className = 'floaty';
    d.textContent = text;
    d.style.left = (r.left + r.width / 2) + 'px';
    d.style.top = (r.top + r.height / 2) + 'px';
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 1700);
  }

  function plop(el) {
    if (uiSfx) uiSfx.plop();
    if (el) { el.classList.remove('boing'); void el.offsetWidth; el.classList.add('boing'); }
  }

  // ---------------------------------------------------------------------------
  // In-game screens
  // ---------------------------------------------------------------------------
  function pause() {
    if (!game.running || game.paused || game.wonAt || game.over) return;
    game.paused = true;
    aim.active = false;
    if (player.grounded && player.state === 'aim') setState('waiting');
    saveProgress();
    showScreen('pause');
  }

  function resume() {
    game.paused = false;
    last = performance.now();
    showScreen(null);
  }

  function stopRun() {
    if (game.running) saveProgress();
    stopAllCarSounds();
    game.cars = [];
    game.needles = [];
    game.running = false;
    game.paused = false;
    $('hud').classList.add('hidden');
    checkOrientation();
    releaseOrientation();
    setPlaylist(menuMusic());
  }

  // Back from a level to where it was started from
  function backToMenu() {
    stopRun();
    if (theme === 'halloween') goHub();
    else if (game.mode === 'story') openStory();
    else showLevels();
  }

  function setDirectAim(v) {
    directAim = v;
    store.set('directAim', v);
    $('opt-invert').checked = v;
    $('opt-invert-2').checked = v;
  }

  // ---------------------------------------------------------------------------
  // Title: the logo drops in, a flash, then the name field
  // ---------------------------------------------------------------------------
  function playIntro() {
    showScreen('title');
    $('login-name').value = Profile.lastName();
    $('login-msg').textContent = '';
    const logo = $('logo');
    const menu = $('title-menu');
    menu.classList.remove('show');
    logo.className = 'drop';
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      logo.className = 'title';
      const fl = $('flash');
      fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
      setTimeout(() => menu.classList.add('show'), 140);
    };
    logo.addEventListener('animationend', finish, { once: true });
    setTimeout(finish, 2200);
    $('title').addEventListener('pointerdown', finish, { once: true });
  }

  function showTitle() {
    showScreen('title');
    $('logo').className = 'title';
    $('title-menu').classList.add('show');
    $('login-name').value = Profile.lastName();
    $('login-msg').textContent = '';
  }

  function loginMsg(text, kind) {
    const el = $('login-msg');
    el.textContent = text;
    el.className = 'login-msg' + (kind ? ' ' + kind : '');
  }

  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('login-name').value;
    if (!Profile.validName(name)) { loginMsg(tr('login.invalid'), 'err'); return; }
    plop($('login-play'));
    $('login-play').disabled = true;
    loginMsg(tr('login.checking'));
    const r = await Profile.login(name);
    $('login-play').disabled = false;
    if (!r.ok) { loginMsg(tr(r.error === 'invalid' ? 'login.invalid' : 'login.failed'), 'err'); return; }
    $('login-name').blur();
    if (r.offline) loginMsg(tr('login.offline'), 'warn');
    else loginMsg(tr(r.isNew ? 'login.welcomeNew' : 'login.welcomeBack', { name: r.name }), 'ok');
    loadAccountSettings();
    setTimeout(goHub, r.offline ? 1400 : 800);
  });

  $('login-guest').addEventListener('click', () => {
    plop();
    Profile.playAsGuest();
    loadAccountSettings();
    goHub();
  });

  // ---------------------------------------------------------------------------
  // Hub: Minigames / Story / Casino / Leaderboards
  // ---------------------------------------------------------------------------
  // Settings travel with the account, so they follow the player to other devices.
  function saveSettings() {
    if (!Profile.current) return;
    Profile.set('settings', { lang: I18N.lang, orient: orientation, gf: gfMode, directAim, muted: audio.muted, theme, themeTag: EVENT_TAG });
  }

  function loadAccountSettings() {
    const st = Profile.get('settings', null);
    if (!st) { saveSettings(); return; }
    if (st.lang) I18N.setLang(st.lang);
    if (st.orient) setOrientation(st.orient);
    if (st.gf != null) { gfMode = !!st.gf; store.set('gfMode', gfMode); }
    if (st.directAim != null) setDirectAim(!!st.directAim);
    if (st.muted != null && st.muted !== audio.muted) setMuted(!!st.muted);
    // a theme saved before this event started doesn't count: the event theme wins once
    setTheme(st.theme && st.themeTag === EVENT_TAG ? st.theme : DEFAULT_THEME);
  }

  function goHub() {
    if (survivor && survivor.active) survivor.quit();
    if (hw && hw.active) hw.quit();
    if (xm && xm.active) xm.quit();
    refreshHub();
    showScreen('hub');
    setPlaylist(menuMusic());
  }

  function refreshHub() {
    $('player-name').textContent = Profile.guest ? tr('hub.guest') : Profile.name;
    $('player-coins').textContent = Profile.get('coins', 0);
    $('player-fish').textContent = Profile.get('svCoins', 0);
    $('player-chip').classList.toggle('guest', Profile.guest);
    refreshSecret();
    if (xm) xm.refresh();
    const save = Profile.get('save', null);
    const cont = $('btn-continue');
    if (save && CATS[save.cat] && LEVELS[save.level]) {
      cont.classList.remove('hidden');
      cont.textContent = '▶ ' + tr('hub.continue', { level: tr('level.' + save.level + '.name'), pct: Math.round((save.progress || 0) * 100) });
    } else {
      cont.classList.add('hidden');
    }
  }

  Profile.onChange(() => {
    if (currentScreen !== 'hub') return;
    $('player-coins').textContent = Profile.get('coins', 0);
    $('player-fish').textContent = Profile.get('svCoins', 0);
    refreshSecret();
  });

  // Secret picture: unlocked by collecting candy corn in the Halloween games
  function refreshSecret() {
    const total = Profile.get('hwCorn', 0) || 0;
    const cost = window.HW.SECRET_COST;
    $('player-corn').textContent = total;
    $('secret-count').textContent = Math.min(total, cost) + ' / ' + cost;
    $('secret-fill').style.width = (Math.min(1, total / cost) * 100).toFixed(1) + '%';
    const open = total >= cost;
    $('btn-secret').classList.toggle('unlocked', open);
    $('secret-lock').textContent = open ? '\uD83D\uDDBC\uFE0F' : '\uD83D\uDD12';
  }

  const SECRET_SONG = ['music/secret_ending.mp3'];   // plays while the secret picture is open
  $('btn-secret').addEventListener('click', () => {
    const b = $('btn-secret');
    const total = Profile.get('hwCorn', 0) || 0;
    const cost = window.HW.SECRET_COST;
    plop(b);
    if (total < cost) {
      b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope');
      floatText(b, tr('hw.secretLocked', { n: cost - total }));
      return;
    }
    $('secret-img').src = 'assets/secret/halloween_ending.jpg';
    stopLetter();
    $('secret-tap').classList.toggle('hidden', !letterFor());
    $('secret').classList.remove('hidden');
    setPlaylist(SECRET_SONG);
    if (uiSfx) uiSfx.chest();
  });
  function closeSecret() {
    stopLetter();
    $('secret').classList.add('hidden');
    if (audio.playlist === SECRET_SONG) setPlaylist(menuMusic());
  }
  $('btn-secret-close').addEventListener('click', () => { plop(); closeSecret(); });
  $('secret').addEventListener('click', (e) => { if (e.target === $('secret')) closeSecret(); });

  // A letter that rolls up over the dimmed picture, only for these two accounts
  const LETTER_KEYS = ['mimaro', 'niklas'];
  const LETTER = [
    ['hello', 'Hallo mein Babiebärchen,'],
    ['p', 'herzlichen Glückwunsch, 200 Süßigkeiten zu sammeln war bestimmt anstrengend.'],
    ['p', 'Vor genau 2 jahren haben wir uns das aller erste mal unterhalten.'],
    ['p', 'Ich weis noch ganz genau, wie unser erstes Gespräch darüber ging, dass ich eine gewichtete Decke haben wollte, und dass du mir empfohlen hast eine ADHS Diagnose zu bekommen.'],
    ['p', 'Und nichtmal 2 monate später hast du mir dann eine gewichtete Decke geschenkt.'],
    ['p', 'Das ist glaube ich ein sehr gutes beispiel dafür was für eine Aufmerksame und liebevolle Person du bist.'],
    ['p', 'Du merkst dir alles, du bedenkst alles, jemand muss nur ein mal etwas erwähnen und du behälst es im kopf.'],
    ['p', 'Du bist eine so mitfühlende und empathievolle Person, bitte verliere dass nie.'],
    ['sep', '🎃'],
    ['p', 'Diese letzten 2 Jahre waren eine wirkliche Achterbahn der Gefühle.'],
    ['p', 'Es gab viele streitigkeiten zwischen uns, viel Wut, aber auch sehr viele Liebe und Zuneigung, und ich schätze die Zeit mit dir extrem.'],
    ['p', 'Deine Liebevolle und Positive art hat mein Leben sehr beeinflusst, und ich glaube ich bin durch dich zu einem besseren menschen geworden.'],
    ['p', 'Was ich im Endeffekt damit sagen will, du bist so eine wundervolle Person, und ich hoffe dass, egal was das Leben dir bringt, du nie diese Positive Energie und dein Strahlen verlieren wirst.'],
    ['p', 'Die Letzten 2 Jahre bedeuten mir so viel, und ich hoffe es kommen noch viele weitere dazu.'],
    ['love', 'Ich liebe dich mein Schatz. ❤️'],
    ['boo', 'Happy Halloween'],
    ['sign', 'deine Ameise :*'],
  ];
  const LETTER_SPEED = 26;   // px per second
  let letterOn = false;

  const letterFor = () => !Profile.guest && Profile.current && LETTER_KEYS.includes(Profile.current.key);

  function startLetter() {
    const roll = $('letter-roll');
    roll.innerHTML = '';
    for (const [cls, text] of LETTER) {
      const el = document.createElement('p');
      el.className = 'l-' + cls;
      el.textContent = text;
      roll.appendChild(el);
    }
    letterOn = true;
    $('secret').classList.add('letter');
    $('secret-letter').classList.remove('hidden');
    // start just below the screen, end just above it
    const box = $('secret-letter').clientHeight;
    const dist = box + roll.offsetHeight;
    roll.style.animation = 'none';
    roll.style.setProperty('--from', box + 'px');
    roll.style.setProperty('--to', -roll.offsetHeight + 'px');
    void roll.offsetWidth;
    roll.style.animation = `letter-roll ${(dist / LETTER_SPEED).toFixed(1)}s linear 1.2s both`;
  }

  function stopLetter() {
    if (!letterOn) return;
    letterOn = false;
    $('secret').classList.remove('letter');
    $('secret-letter').classList.add('hidden');
    $('letter-roll').style.animation = 'none';
  }

  $('secret-img').addEventListener('click', () => {
    if (!letterFor()) return;
    $('secret-tap').classList.add('hidden');
    startLetter();
  });
  $('secret-letter').addEventListener('click', stopLetter);
  $('letter-roll').addEventListener('animationend', stopLetter);
  $('btn-hw-lb').addEventListener('click', () => { plop($('btn-hw-lb')); setTimeout(openLeaderboard, 200); });

  document.querySelectorAll('.hub-btn').forEach((b) => {
    b.addEventListener('click', () => {
      if (b.classList.contains('busy')) return;
      plop(b);
      const go = b.dataset.go;
      if (go === 'casino') { floatText(b, tr('hub.dev')); return; }
      if (go.startsWith('hw-')) { b.classList.add('busy'); setTimeout(() => { b.classList.remove('busy'); pickCat({ mode: 'hw', game: go.slice(3) }); }, 240); return; }
      b.classList.add('busy');
      setTimeout(() => {
        b.classList.remove('busy');
        if (go === 'minigames') showLevels();
        else if (go === 'story') pickCat({ mode: 'story' });
        else if (go === 'leaderboards') openLeaderboard();
      }, 240);
    });
  });

  $('btn-continue').addEventListener('click', () => {
    const save = Profile.get('save', null);
    if (save && CATS[save.cat] && LEVELS[save.level]) startGame(save.cat, save.level, save, save.mode || 'mini');
  });

  // ---------------------------------------------------------------------------
  // Minigames (every level) and the cat picker
  // ---------------------------------------------------------------------------
  function showLevels() {
    refreshLevels();
    showScreen('levels');
  }

  function refreshLevels() {
    for (const id of Object.keys(LEVELS)) {
      const b = Profile.get(bestKey(Number(id)), null);
      $('best-' + id).textContent = !b ? tr('level.notCleared')
        : tr('level.best', { v: LEVELS[id].survival ? hitsText(b.hits || 0) : formatTime(b.time) });
    }
    if (survivor) survivor.refreshCard();
  }

  let pending = null;   // what to start once a cat is picked
  // only the cat picker's own cards: the Advent door card reuses .cat-card for its buttons (data-xmcat)
  const CAT_CARDS = '#cats .cat-card[data-cat]';
  function pickCat(p) {
    pending = p;
    $('cats-eyebrow').textContent = p.mode === 'story' ? tr('story.title')
      : p.mode === 'hw' ? tr('hw.' + p.game)
      : tr(p.level === 'sv' ? 'level.sv.name' : 'level.' + p.level + '.name');
    document.querySelectorAll(CAT_CARDS).forEach((el) => {
      el.querySelector('img').src = catImage(el.dataset.cat, 'sitting', p.mode === 'hw');
    });
    const story = Profile.get('story', {});
    for (const key of Object.keys(CATS)) {
      $('cat-progress-' + key).textContent = p.mode === 'story' ? Math.min(story[key] || 0, STORY_LEVELS.length) + ' / ' + STORY_LEVELS.length : '';
    }
    document.querySelectorAll(CAT_CARDS).forEach((el) => el.classList.toggle('selected', el.dataset.cat === game.catKey));
    showScreen('cats');
  }

  document.querySelectorAll('.level-card[data-level]').forEach((el) => {
    el.addEventListener('click', () => { plop(); pickCat({ mode: 'mini', level: Number(el.dataset.level) }); });
  });
  $('sv-card').addEventListener('click', () => { plop(); pickCat({ mode: 'mini', level: 'sv' }); });
  $('btn-levels-back').addEventListener('click', goHub);

  document.querySelectorAll(CAT_CARDS).forEach((el) => {
    el.addEventListener('click', () => {
      if (!pending) return;
      plop(el);
      game.catKey = el.dataset.cat;
      store.set('cat', game.catKey);
      const p = pending;
      setTimeout(() => {
        if (p.mode === 'story') openStory();
        else if (p.mode === 'hw') { if (hw) hw.start(p.game, game.catKey); }
        else if (p.level === 'sv') { if (survivor) { showScreen(null); survivor.openLobby(); } }
        else startGame(game.catKey, p.level, null, 'mini');
      }, 200);
    });
  });
  $('btn-cats-back').addEventListener('click', () => {
    if (pending && (pending.mode === 'story' || pending.mode === 'hw')) goHub(); else showLevels();
  });

  function catImage(key, pose, costume) {
    if (costume) return hwPath(key, pose);
    return CATS[key].dir + CATS[key].prefix + pose + '.png';
  }

  // ---------------------------------------------------------------------------
  // Story: levels 1-4 in order, each cat has its own progress
  // ---------------------------------------------------------------------------
  function openStory() {
    const cat = game.catKey || 'mallow';
    const cleared = Math.min(Profile.get('story', {})[cat] || 0, STORY_LEVELS.length);
    $('story-eyebrow').textContent = tr('story.eyebrow', { cat: CATS[cat].name });
    const path = $('story-path');
    path.innerHTML = '';
    STORY_LEVELS.forEach((id, i) => {
      const state = id <= cleared ? 'cleared' : id === cleared + 1 ? 'next' : 'locked';
      const b = document.createElement('button');
      b.className = 'story-step ' + state;
      b.disabled = state === 'locked';
      b.style.animationDelay = (i * 0.07) + 's';
      const best = Profile.get(bestKey(id), null);
      let status;
      if (state === 'cleared') status = '✓ ' + tr('story.cleared') + (best ? ' · ' + (LEVELS[id].survival ? hitsText(best.hits || 0) : formatTime(best.time, false)) : '');
      else if (state === 'next') status = '▶ ' + tr('story.next');
      else status = '🔒 ' + tr('story.locked');
      b.innerHTML = '<span class="story-num"></span><span class="story-info"><span class="story-name"></span><span class="story-status"></span></span>';
      b.querySelector('.story-num').textContent = id;
      b.querySelector('.story-name').textContent = tr('level.' + id + '.name');
      b.querySelector('.story-status').textContent = status;
      b.addEventListener('click', () => { plop(b); setTimeout(() => startGame(cat, id, null, 'story'), 180); });
      path.appendChild(b);
    });
    $('story-done').classList.toggle('hidden', cleared < STORY_LEVELS.length);
    showScreen('story');
  }
  $('btn-story-back').addEventListener('click', goHub);

  // ---------------------------------------------------------------------------
  // Leaderboards (read from Firestore)
  // ---------------------------------------------------------------------------
  const LB = {
    1: { field: 'best1.time', dir: 'asc', rec: 'best1' },
    2: { field: 'best2.time', dir: 'asc', rec: 'best2' },
    3: { field: 'best3.time', dir: 'asc', rec: 'best3' },
    4: { field: 'best4.score', dir: 'asc', rec: 'best4' },
    sv: { field: 'svBest.time', dir: 'desc', rec: 'svBest' },
    coins: { field: 'coins', dir: 'desc' },
    'hw-broom': { field: 'hwBroom.score', dir: 'desc', rec: 'hwBroom' },
    'hw-haunted': { field: 'hwHaunted.score', dir: 'desc', rec: 'hwHaunted' },
    'hw-pumpkin': { field: 'hwPumpkin.score', dir: 'desc', rec: 'hwPumpkin' },
    'hw-corn': { field: 'hwCorn', dir: 'desc' },
  };
  let lbHw = 'hw-broom';
  let lbTab = 'levels';
  let lbLevel = '1';
  const lbCache = {};
  let lbReq = 0;

  function openLeaderboard() {
    showScreen('leaderboard');
    renderLbTabs();
    loadLb();
  }

  function renderLbTabs() {
    document.querySelectorAll('#lb-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === lbTab));
    document.querySelectorAll('#lb-level-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.lb === lbLevel));
    $('lb-level-tabs').classList.toggle('hidden', lbTab !== 'levels' || theme === 'halloween');
    document.querySelectorAll('#lb-hw-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.hw === lbHw));
  }

  function lbValue(id, row) {
    if (id === 'coins') return '<i class="coin-ico"></i>' + (row.coins || 0).toLocaleString();
    if (id === 'hw-corn') return '<i class="corn-ico"></i>' + (row.hwCorn || 0).toLocaleString();
    if (id.startsWith('hw-')) return ((row[LB[id].rec] || {}).score || 0).toLocaleString();
    const r = row[LB[id].rec] || {};
    if (id === 'sv') return formatTime(r.time || 0, false);
    if (id === '4') return hitsText(r.hits || 0) + ' · ' + formatTime(r.time || 0, false);
    return formatTime(r.time || 0);
  }

  async function loadLb() {
    const id = theme === 'halloween' ? lbHw : lbTab === 'coins' ? 'coins' : lbLevel;
    const cfg = LB[id];
    $('lb-caption').textContent = id === 'hw-corn' ? tr('hw.lb.corn') : id.startsWith('hw-') ? tr('hw.' + id.slice(3))
      : id === 'coins' ? tr('lb.coins') : tr(id === 'sv' ? 'level.sv.name' : 'level.' + id + '.name');
    $('lb-note').textContent = Profile.guest ? tr('lb.guestNote') : '';
    const list = $('lb-list');
    const req = ++lbReq;
    const cached = lbCache[id];
    let rows;
    if (cached && Date.now() - cached.at < 20000) rows = cached.rows;
    else {
      list.innerHTML = '<li class="lb-msg"><div class="spinner small"></div></li>';
      try {
        rows = await Profile.leaderboard(cfg.field, cfg.dir, 10);
        lbCache[id] = { rows, at: Date.now() };
      } catch (e) {
        console.warn('Leaderboard failed', e && e.message);
        if (req === lbReq) list.innerHTML = '<li class="lb-msg">' + tr('lb.offline') + '</li>';
        return;
      }
    }
    if (req !== lbReq) return;
    if (!rows.length) { list.innerHTML = '<li class="lb-msg">' + tr('lb.empty') + '</li>'; return; }
    const me = Profile.current && !Profile.guest ? Profile.current.key : null;
    list.innerHTML = '';
    rows.forEach((row, i) => {
      const li = document.createElement('li');
      li.className = 'lb-row' + (row.key === me ? ' me' : '') + (i < 3 ? ' top' + (i + 1) : '');
      const rec = cfg.rec ? row[cfg.rec] : null;
      const cat = rec && CATS[rec.cat] ? CATS[rec.cat] : null;
      li.innerHTML = '<span class="lb-rank">' + (i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1) + '</span>' +
        (cat ? '<img class="lb-cat" src="' + cat.dir + cat.prefix + 'sitting.png" alt="">' : '<span class="lb-cat"></span>') +
        '<span class="lb-name"></span><span class="lb-val">' + lbValue(id, row) + '</span>';
      li.querySelector('.lb-name').textContent = row.name || '?';
      li.style.animationDelay = (i * 0.04) + 's';
      list.appendChild(li);
    });
  }

  document.querySelectorAll('#lb-tabs button').forEach((b) => b.addEventListener('click', () => {
    plop(); lbTab = b.dataset.tab; renderLbTabs(); loadLb();
  }));
  document.querySelectorAll('#lb-hw-tabs button').forEach((b) => b.addEventListener('click', () => {
    plop(); lbHw = b.dataset.hw; renderLbTabs(); loadLb();
  }));
  document.querySelectorAll('#lb-level-tabs button').forEach((b) => b.addEventListener('click', () => {
    plop(); lbLevel = b.dataset.lb; renderLbTabs(); loadLb();
  }));
  $('btn-lb-back').addEventListener('click', goHub);

  // ---------------------------------------------------------------------------
  // Settings
  // ---------------------------------------------------------------------------
  function openSettings() {
    if (game.running && !game.paused && !game.wonAt && !game.over) pause();
    if (survivor) survivor.pause();
    if (hw) hw.pause();
    if (xm) xm.pause();
    syncSettings();
    $('settings').classList.remove('hidden');
  }

  function closeSettings() {
    $('settings').classList.add('hidden');
  }

  function syncSettings() {
    document.querySelectorAll('#set-lang button').forEach((b) => b.classList.toggle('active', b.dataset.lang === I18N.lang));
    document.querySelectorAll('#set-orient button').forEach((b) => b.classList.toggle('active', b.dataset.orient === orientation));
    document.querySelectorAll('#set-theme button').forEach((b) => b.classList.toggle('active', b.dataset.themeBtn === theme));
    $('opt-sound').checked = !audio.muted;
    $('opt-invert').checked = directAim;
    $('opt-gf').checked = gfMode;
    const p = Profile.current;
    $('settings-player').textContent = !p ? '' : p.guest ? tr('settings.guest') : tr('settings.player', { name: p.name });
    $('btn-switch').classList.toggle('hidden', !p);
  }

  // ---------------------------------------------------------------------------
  // Event theme (Halloween / normal)
  // ---------------------------------------------------------------------------
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', theme);
    $('logo').src = THEME_ART[theme].logo;
    document.querySelector('meta[name="theme-color"]').setAttribute('content', { halloween: '#1a0d26', christmas: '#0f2347' }[theme] || '#5b3a29');
    if (theme === 'halloween' || theme === 'christmas') loadCostumes(theme);
  }

  function setTheme(t) {
    if (t === theme || !THEME_MUSIC[t]) return;
    theme = t;
    store.set('theme', t);
    store.set('themeTag', EVENT_TAG);
    if (xm) xm.closeModal();
    applyTheme();
    const inGame = game.running || (survivor && survivor.active);
    if (!inGame) setPlaylist(menuMusic());
    if (NORMAL_SCREENS.includes(currentScreen)) goHub();
    else if (currentScreen === 'hub') refreshHub();
  }

  function setOrientation(o) {
    if (o === orientation) return;
    orientation = o;
    store.set('orient', o);
    if (game.running && !(level.needles && level.builtFor !== o)) {
      applyView();
      resize();
      clampCamera();
    }
    if (game.running || (survivor && survivor.running)) lockOrientation(o);
    checkOrientation();
  }

  document.querySelectorAll('.gear-btn').forEach((b) => b.addEventListener('click', () => { plop(); openSettings(); }));
  document.querySelectorAll('#set-lang button').forEach((b) => b.addEventListener('click', () => {
    plop(); I18N.setLang(b.dataset.lang); syncSettings(); saveSettings();
  }));
  document.querySelectorAll('#set-orient button').forEach((b) => b.addEventListener('click', () => {
    plop(); setOrientation(b.dataset.orient); syncSettings(); saveSettings();
  }));
  document.querySelectorAll('#set-theme button').forEach((b) => b.addEventListener('click', () => {
    plop(); setTheme(b.dataset.themeBtn); syncSettings(); saveSettings();
  }));
  $('opt-sound').addEventListener('change', (e) => { setMuted(!e.target.checked); if (survivor) survivor.syncSound(); if (hw) hw.syncSound(); if (xm) xm.syncSound(); saveSettings(); });
  $('opt-invert').addEventListener('change', (e) => { setDirectAim(e.target.checked); saveSettings(); });
  $('opt-invert-2').addEventListener('change', (e) => { setDirectAim(e.target.checked); saveSettings(); });
  $('opt-gf').addEventListener('change', (e) => { gfMode = e.target.checked; store.set('gfMode', gfMode); updateHud(true); saveSettings(); });
  $('btn-settings-close').addEventListener('click', () => { plop(); closeSettings(); });
  $('settings').addEventListener('click', (e) => { if (e.target === $('settings')) closeSettings(); });
  $('btn-switch').addEventListener('click', () => {
    closeSettings();
    if (game.running) stopRun();
    if (survivor && survivor.active) survivor.quit();
    if (hw && hw.active) hw.quit();
    if (xm && xm.active) xm.quit();
    Profile.logout();
    setPlaylist(menuMusic());
    showTitle();
  });

  I18N.onChange(() => {
    syncSettings();
    if (currentScreen === 'hub') refreshHub();
    if (currentScreen === 'levels') refreshLevels();
    if (currentScreen === 'story') openStory();
    if (currentScreen === 'cats' && pending) pickCat(pending);
    if (currentScreen === 'leaderboard') loadLb();
    if (game.running) updateHud(true);
    checkOrientation();
    if (survivor) survivor.onLanguage();
    if (hw) hw.onLanguage();
    if (xm) xm.onLanguage();
    if (currentScreen === 'hub') refreshSecret();
  });

  // ---------------------------------------------------------------------------
  // In-game buttons
  // ---------------------------------------------------------------------------
  const restart = () => startGame(game.catKey, game.levelId, null, game.mode);
  $('btn-pause').addEventListener('click', pause);
  $('btn-resume').addEventListener('click', resume);
  $('btn-restart').addEventListener('click', restart);
  $('btn-menu').addEventListener('click', backToMenu);
  $('btn-again').addEventListener('click', restart);
  $('btn-win-menu').addEventListener('click', backToMenu);
  $('btn-next').addEventListener('click', () => { plop(); startGame(game.catKey, game.levelId + 1, null, 'story'); });
  $('btn-over-again').addEventListener('click', restart);
  $('btn-over-menu').addEventListener('click', backToMenu);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pause(); audio.music.pause(); } else playMusic();
  });
  window.addEventListener('pointerdown', unlockAudio, true);
  window.addEventListener('keydown', unlockAudio, true);
  $('btn-sound').addEventListener('click', () => setMuted(!audio.muted));
  document.querySelectorAll('.fs-btn').forEach((b) => b.addEventListener('click', toggleFullscreen));
  document.addEventListener('fullscreenchange', updateFullscreenButtons);
  document.addEventListener('webkitfullscreenchange', updateFullscreenButtons);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('settings').classList.contains('hidden')) { closeSettings(); return; }
    if (e.target && e.target.tagName === 'INPUT') return;
    if (e.key === 'Escape' || e.key === 'p') {
      if (game.paused) resume(); else pause();
    }
  });
  // stop iOS from scrolling/zooming the page
  document.addEventListener('touchmove', (e) => { if (e.target === canvas) e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  // ---------------------------------------------------------------------------
  // Backyard Survivors (endless mode, js/survivor/)
  // ---------------------------------------------------------------------------
  let uiSfx = null;
  try { uiSfx = window.SV.createSfx(audio); } catch (e) { /* no menu sounds */ }
  try {
    survivor = window.SV && window.SV.create({
      canvas, ctx, view, sprites, CATS, audio, formatTime,
      store: Profile,   // fish coins, Cat Tree and records belong to the player's account
      setPlaylist, showScreen, setMuted,
      toLevels: () => { stopRun(); if (theme === 'halloween') goHub(); else showLevels(); },
      blocked: () => wrongOrientation,
      gfMode: () => gfMode,
      onRunChange: checkOrientation,
      getCat: () => game.catKey || 'mallow',
    });
  } catch (e) {
    console.error('Backyard Survivors failed to start', e);
    $('sv-card').classList.add('hidden');
  }

  try {
    hw = window.HW && window.HW.create({
      canvas, ctx, view, audio, store: Profile, sfx: uiSfx, hwSprites,
      setPlaylist, showScreen, setMuted,
      toHub: () => goHub(),
      blocked: () => wrongOrientation,
      gfMode: () => gfMode,
      onRunChange: checkOrientation,
      catImage: (key, pose) => catImage(key, pose, true),
    });
  } catch (e) {
    console.error('Halloween games failed to start', e);
  }

  try {
    xm = window.XM && window.XM.create({
      canvas, ctx, view, audio, store: Profile, sfx: uiSfx, sprites: xmSprites,
      showScreen, setMuted, plop, floatText,
      toHub: () => goHub(),
      blocked: () => wrongOrientation,
      onRunChange: checkOrientation,
      catImage: (key, pose) => xmPath(key, pose),
    });
  } catch (e) {
    console.error('Christmas calendar failed to start', e);
  }

  // ---------------------------------------------------------------------------
  // Loading: a cat walks along the bar while everything loads
  // ---------------------------------------------------------------------------
  function setLoadProgress(f) {
    const pct = (clamp(f, 0, 1) * 100).toFixed(1) + '%';
    $('load-fill').style.width = pct;
    $('load-cat').style.left = pct;
  }

  async function loadAll() {
    const t0 = performance.now();
    const key = Math.random() < 0.5 ? 'mallow' : 'mischko';
    const cat = CATS[key];
    // the walking frames come first so the loading cat can walk
    const walk = await Promise.all([1, 2, 3, 4].map((i) => loadImage(cat.dir + cat.prefix + 'walking_' + i + '.png')));
    const img = $('load-cat');
    let f = 0;
    let anim = 0;
    if (walk[0]) {
      img.src = walk[0].src;
      img.classList.add('show');
      anim = setInterval(() => { f = (f + 1) % 4; if (walk[f]) img.src = walk[f].src; }, 120);
    }
    const jobs = [];
    for (const [k, c] of Object.entries(CATS)) {
      sprites[k] = sprites[k] || {};
      for (const pose of POSE_FILES) jobs.push(() => loadImage(c.dir + c.prefix + pose + '.png').then((im) => { sprites[k][pose] = im; }));
    }
    if (theme === 'halloween' || theme === 'christmas') jobs.push(() => loadCostumes(theme));
    jobs.push(() => loadImage(THEME_ART[theme].bg));
    jobs.push(() => loadImage(THEME_ART[theme].logo));
    if (document.fonts && document.fonts.ready) jobs.push(() => document.fonts.ready);
    let done = 0;
    await Promise.all(jobs.map((j) => j().then(() => { done++; setLoadProgress(done / jobs.length * 0.95); })));
    for (const k of Object.keys(CATS)) {
      const ref = sprites[k].idle;
      sprites[k].scale = ref ? SPRITE_H / ref.height : 0.25;
      const hit = sprites[k].hit;
      sprites[k].hitScale = hit ? HIT_W / hit.width : sprites[k].scale;
    }
    // keep the walk visible for a moment even on fast connections
    const wait = Math.max(0, 1300 - (performance.now() - t0));
    await new Promise((r) => setTimeout(r, wait));
    setLoadProgress(1);
    await new Promise((r) => setTimeout(r, 350));
    clearInterval(anim);
    $('loading').classList.add('done');
    setTimeout(() => $('loading').classList.add('hidden'), 500);
  }

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------
  I18N.applyI18n();
  resize();
  updateFullscreenButtons();
  // iPhone can't do fullscreen from a web page, but a home screen app opens fullscreen
  const isIOS = /iPhone|iPod/.test(navigator.userAgent) && !navigator.standalone;
  $('ios-tip').classList.toggle('hidden', !isIOS || fsSupported);
  setDirectAim(directAim);
  $('opt-gf').checked = gfMode;
  applyTheme();
  initAudio();
  setPlaylist(menuMusic());
  setMuted(audio.muted);
  loadAll().then(playIntro);
  requestAnimationFrame(frame);

  // debug hook for testing in the console
  window.__game = { game, player, audio, get level() { return level; }, LEVELS, jump, startGame, simulateFlight, survivor, hw, xm, Profile };
})();
