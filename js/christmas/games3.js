// Advent calendar minigames 13-18
(() => {
  'use strict';
  const XM = (window.XM = window.XM || { games: {} });
  const TAU = Math.PI * 2;

  function hslHex(h, s, l) {
    s /= 100; l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, '0');
    return '#' + f(0) + f(8) + f(4);
  }

  // 13 · Ice Floe: glide around a floating ice floe and collect 8 stars without sliding into the water
  XM.games[13] = {
    icon: '⛸️', snow: true, time: 12,
    make(env) {
      const { ctx, art, rand } = env;
      const GOAL = 5;
      const floe = () => ({ x: env.w / 2, y: env.h * 0.6 + Math.sin(env.t * 1.3) * 2, rx: Math.min(env.w * 0.4, env.h * 0.5), ry: Math.min(env.h * 0.24, env.w * 0.36) });
      // wobbly outline: radius factor for each angle (same for drawing and for falling off)
      const edge = (a) => 1 + 0.05 * Math.sin(3 * a + 1) + 0.035 * Math.sin(5 * a + 2) + 0.02 * Math.sin(9 * a);
      const p0 = floe();
      const cat = { x: p0.x, y: p0.y, vx: 0, vy: 0, facing: 1, walkT: 0 };
      let target = null, got = 0, sunk = -1, sinkX = 0, sinkY = 0;
      const stars = [];
      for (let i = 0; i < GOAL; i++) {
        const a = rand(0, TAU), d = Math.sqrt(rand(0.12, 0.62));
        stars.push({ fx: Math.cos(a) * d, fy: Math.sin(a) * d, got: false, p: rand(0, TAU) });
      }
      const waves = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), l: rand(10, 26), p: rand(0, TAU) }));
      function outline(p, grow = 0, dy = 0) {
        ctx.beginPath();
        for (let i = 0; i <= 48; i++) {
          const a = i / 48 * TAU, k = edge(a);
          const x = p.x + Math.cos(a) * (p.rx * k + grow), y = p.y + dy + Math.sin(a) * (p.ry * k + grow);
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.closePath();
      }
      return {
        update(dt) {
          const p = floe();
          if (sunk >= 0) return;
          if (target) {
            const dx = target[0] - cat.x, dy = target[1] - cat.y, d = Math.hypot(dx, dy) || 1;
            if (d > 6) { cat.vx += dx / d * 440 * dt; cat.vy += dy / d * 440 * dt; }
          }
          cat.vx *= Math.exp(-1.9 * dt); cat.vy *= Math.exp(-1.9 * dt);
          const sp = Math.hypot(cat.vx, cat.vy);
          if (sp > 200) { cat.vx *= 200 / sp; cat.vy *= 200 / sp; }
          cat.x += cat.vx * dt; cat.y += cat.vy * dt;
          // slid over the edge? splash!
          const ex = (cat.x - p.x) / p.rx, ey = (cat.y - p.y) / p.ry;
          if (Math.hypot(ex, ey) > edge(Math.atan2(ey, ex))) {
            sunk = env.t; sinkX = cat.x; sinkY = cat.y;
            env.sfx.splash(); env.shake(4);
            env.burst(cat.x, cat.y, 26, '#bfe6ff', 230, { dir: -Math.PI / 2, spread: 1.1, grav: 700 });
            env.fail();
            return;
          }
          if (Math.abs(cat.vx) > 10) cat.facing = Math.sign(cat.vx);
          cat.walkT += dt * Math.min(6, sp / 50);
          for (const s of stars) {
            if (s.got) continue;
            const sx = p.x + s.fx * p.rx, sy = p.y + s.fy * p.ry;
            if (Math.hypot(sx - cat.x, sy - (cat.y - env.u * 6)) < env.u * 9) {
              s.got = true; got++;
              env.sfx.pickup(); env.sparkle(sx, sy, '#bfe9ff');
              if (got >= GOAL) env.win();
            }
          }
          if (Math.random() < sp / 900) env.burst(cat.x, cat.y, 1, 'rgba(255,255,255,0.8)', 30, { life: 0.6 });
          env.progress(got, GOAL);
        },
        render() {
          const gy = art.night(ctx, env.w, env.h, env.t, 0.34);
          // open water
          const wg = ctx.createLinearGradient(0, gy, 0, env.h);
          wg.addColorStop(0, '#1f4f7a'); wg.addColorStop(1, '#0d2a4a');
          ctx.fillStyle = wg; ctx.fillRect(0, gy, env.w, env.h - gy);
          ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(0, gy, env.w, 4);
          ctx.strokeStyle = 'rgba(170,215,255,0.35)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
          for (const w of waves) {
            const x = w.x * env.w + Math.sin(env.t * 0.8 + w.p) * 8, y = gy + 10 + w.y * (env.h - gy - 14);
            ctx.beginPath(); ctx.moveTo(x - w.l / 2, y); ctx.quadraticCurveTo(x, y - 4 - Math.sin(env.t * 2 + w.p) * 2, x + w.l / 2, y); ctx.stroke();
          }
          const p = floe();
          // ripples around the floe
          ctx.strokeStyle = `rgba(200,235,255,${0.25 + 0.1 * Math.sin(env.t * 2)})`; ctx.lineWidth = 2;
          outline(p, 10 + Math.sin(env.t * 2) * 3, 6); ctx.stroke();
          // thick side of the ice, then the top
          ctx.fillStyle = '#6fa8cf'; outline(p, 0, 9); ctx.fill();
          const g = ctx.createRadialGradient(p.x - p.rx * 0.3, p.y - p.ry * 0.3, 10, p.x, p.y, p.rx);
          g.addColorStop(0, '#f4fbff'); g.addColorStop(1, '#a9d4f0');
          ctx.fillStyle = g; outline(p); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; outline(p); ctx.stroke();
          // cracks and scratches
          ctx.strokeStyle = 'rgba(110,160,200,0.45)'; ctx.lineWidth = 1.5;
          for (const [a, b] of [[0.2, 0.9], [2.4, 3.1], [4.2, 4.9]]) { ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx * 0.55, p.ry * 0.45, 0, a, b); ctx.stroke(); }
          for (const s of stars) {
            if (s.got) continue;
            const sx = p.x + s.fx * p.rx, sy = p.y + s.fy * p.ry;
            art.star(ctx, sx, sy + Math.sin(env.t * 3 + s.p) * 3, env.u * 3.4, '#ffe066', env.t);
          }
          if (sunk >= 0) {
            // the cat sinks into the water
            const k = Math.min(1, (env.t - sunk) / 0.6), h = env.u * 17;
            ctx.save();
            ctx.beginPath(); ctx.rect(0, 0, env.w, sinkY - h * 0.15); ctx.clip();
            env.drawCat('hit', sinkX, sinkY + k * h * 0.9, h * 0.9, { rot: Math.sin(env.t * 18) * 0.2 });
            ctx.restore();
            ctx.strokeStyle = `rgba(220,240,255,${1 - k})`; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.ellipse(sinkX, sinkY - h * 0.15, h * (0.4 + k), h * (0.12 + k * 0.25), 0, 0, TAU); ctx.stroke();
          } else env.drawCat('walk', cat.x, cat.y, env.u * 17, { frame: cat.walkT, flip: cat.facing < 0 });
        },
        down(x, y) { target = [x, y]; },
        move(x, y) { target = [x, y]; },
        up() { target = null; },
      };
    },
  };

  // 14 · Chimney Delivery: drop gifts from the sleigh into 5 chimneys
  // (microgame: deliver 3; a gift that misses the chimney = fail)
  XM.games[14] = {
    icon: '🏠', snow: true, time: 13,
    make(env) {
      const { ctx, art, rand } = env;
      const GOAL = 3, SPEED = 120;
      let houses = [], gifts = [], delivered = 0, nextX = 0;
      const ground = () => env.h * 0.86;
      function addHouse() {
        const w = env.u * rand(24, 30), h = env.u * rand(16, 24);
        houses.push({ x: nextX, w, h, color: ['#b5553c', '#5b7fb5', '#7aa35b', '#c48a3c'][houses.length % 4], done: false });
        nextX += w + env.u * rand(18, 30);
      }
      nextX = env.w * 0.75;
      while (nextX < env.w * 2) addHouse();
      const chimney = (hs) => ({ x: hs.x + hs.w / 2 + hs.w * 0.22, y: ground() - hs.h - hs.h * 0.75, w: hs.w * 0.18 });
      const sleigh = () => ({ x: Math.min(env.w * 0.55, env.w - env.u * 36), y: env.top + env.u * 14 + Math.sin(env.t * 2) * 6 });
      return {
        update(dt) {
          const dx = SPEED * dt;
          for (const hs of houses) hs.x -= dx;
          nextX -= dx;
          while (nextX < env.w * 1.6) addHouse();
          houses = houses.filter((hs) => hs.x + hs.w > -80);
          for (const g of gifts) {
            g.vy += 900 * dt; g.y += g.vy * dt; g.x -= dx;
            if (g.done) continue;
            for (const hs of houses) {
              const c = chimney(hs);
              if (Math.abs(g.x - c.x) < c.w * 0.9 && g.y > c.y && g.y - g.vy * dt <= c.y) {
                g.done = true; g.gone = true; hs.done = true; delivered++;
                env.sfx.chest(); env.burst(c.x, c.y, 14, '#ffd23f', 160, { star: true, dir: -Math.PI / 2, spread: 0.8 });
                env.text(c.x, c.y - 20, '🎁', '#fff', 1.4);
                if (delivered >= GOAL) env.win();
              }
            }
            if (!g.done && g.y > ground() - env.u * 4) { g.done = true; g.gone = true; env.burst(g.x, ground(), 12, '#ffffff', 120); env.fail(); }
          }
          gifts = gifts.filter((g) => !g.gone);
          env.progress(delivered, GOAL);
        },
        render() {
          art.night(ctx, env.w, env.h, env.t, 0.86);
          for (const hs of houses) {
            const c = art.house(ctx, hs.x + hs.w / 2, ground(), hs.w, hs.h, hs.color);
            void c;
            if (hs.done) { ctx.fillStyle = 'rgba(255,220,120,0.5)'; ctx.beginPath(); ctx.arc(chimney(hs).x, chimney(hs).y - 6, env.u * 3, 0, TAU); ctx.fill(); }
          }
          for (const g of gifts) art.gift(ctx, g.x, g.y, env.u * 6, env.u * 5, '#d62839', '#ffd23f');
          const s = sleigh();
          // reindeer silhouette + sleigh
          ctx.fillStyle = '#7a4a28';
          ctx.beginPath(); ctx.ellipse(s.x + env.u * 22, s.y, env.u * 7, env.u * 3.5, 0, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.arc(s.x + env.u * 29, s.y - env.u * 3, env.u * 2.6, 0, TAU); ctx.fill();
          ctx.fillStyle = '#e63946'; ctx.beginPath(); ctx.arc(s.x + env.u * 31.5, s.y - env.u * 2.6, env.u * 1, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#7a4a28'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(s.x + env.u * 28, s.y - env.u * 5); ctx.lineTo(s.x + env.u * 26, s.y - env.u * 9); ctx.moveTo(s.x + env.u * 30, s.y - env.u * 5); ctx.lineTo(s.x + env.u * 32, s.y - env.u * 9); ctx.stroke();
          ctx.strokeStyle = '#d9b36a'; ctx.beginPath(); ctx.moveTo(s.x + env.u * 8, s.y); ctx.lineTo(s.x + env.u * 16, s.y); ctx.stroke();
          env.drawCat('idle', s.x - env.u * 1, s.y - env.u * 1, env.u * 15);
          ctx.fillStyle = '#c0302a'; art.rr(ctx, s.x - env.u * 10, s.y - env.u * 4, env.u * 19, env.u * 7, env.u * 3); ctx.fill();
          ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(s.x - env.u * 11, s.y + env.u * 4); ctx.lineTo(s.x + env.u * 9, s.y + env.u * 4); ctx.quadraticCurveTo(s.x + env.u * 13, s.y + env.u * 4, s.x + env.u * 12, s.y); ctx.stroke();
        },
        down() {
          if (gifts.length >= 2) return;
          const s = sleigh();
          gifts.push({ x: s.x, y: s.y + env.u * 4, vy: 60 });
          env.sfx.drop();
        },
      };
    },
  };

  // 15 · Memory: the cards show for a moment, then find the 3 pairs. One wrong pair = fail
  XM.games[15] = {
    icon: '🃏', time: 10,
    make(env) {
      const { ctx, art } = env;
      const KINDS = ['gift', 'bauble', 'star', 'bell'].sort(() => Math.random() - 0.5).slice(0, 3);
      const deck = [...KINDS, ...KINDS].sort(() => Math.random() - 0.5).map((k) => ({ k, open: false, done: false, flip: 1 }));
      let first = null, second = null, wait = 0, pairs = 0, peek = 1.8;
      const cat = env.hopper(() => [env.w * 0.88, env.h * 0.96], { size: () => env.u * 13 });
      // turn a card over (when the cat lands on it)
      function turn(c, i) {
        const [cx, cy] = layout().pos(i);
        c.open = true; c.pending = false; env.sfx.pick();
        if (!first) { first = c; return; }
        second = c;
        if (first.k === second.k) {
          first.done = second.done = true; first = second = null; pairs++;
          env.sfx.note(660 + pairs * 110); env.sparkle(cx, cy, '#ffe066');
          if (pairs >= KINDS.length) env.win();
        } else { env.shake(3); env.fail(); }
      }
      const layout = () => {
        const cols = 3, rows = 2;
        const cw = Math.min((env.w - 50) / cols, ((env.h - env.top - 120) / rows) * 0.72);
        const ch = cw / 0.72;
        const x0 = env.w / 2 - (cols * cw + (cols - 1) * 12) / 2, y0 = env.h * 0.55 - (rows * ch + 12) / 2;
        return { cw, ch, pos: (i) => [x0 + (i % cols) * (cw + 12) + cw / 2, y0 + Math.floor(i / cols) * (ch + 12) + ch / 2] };
      };
      function drawFace(k, x, y, s) {
        if (k === 'gift') art.gift(ctx, x, y + s * 0.08, s * 0.7, s * 0.55, '#d62839', '#ffd23f');
        else if (k === 'bauble') art.bauble(ctx, x, y + s * 0.08, s * 0.3, '#3d6fd8');
        else if (k === 'star') art.star(ctx, x, y, s * 0.38, '#ffd23f');
        else art.bell(ctx, x, y, s * 0.6, 0, '#ffc93c');
      }
      return {
        update(dt) {
          cat.update(dt);
          if (peek > 0) { peek -= dt; if (peek <= 0) env.sfx.whoosh(); }
          for (const c of deck) c.flip += ((c.open || c.done || peek > 0 ? 1 : 0) - c.flip) * Math.min(1, dt * 12);
          if (wait > 0) {
            wait -= dt;
            if (wait <= 0) { first.open = false; second.open = false; first = second = null; }
          }
          env.progress(pairs, KINDS.length);
        },
        render() {
          art.room(ctx, env.w, env.h, env.t, 0.9);
          const L = layout();
          deck.forEach((c, i) => {
            const [x, y] = L.pos(i);
            const sx = Math.abs(Math.cos(c.flip * Math.PI));
            const face = c.flip > 0.5;
            ctx.save(); ctx.translate(x, y); ctx.scale(Math.max(0.04, sx), 1);
            art.rr(ctx, -L.cw / 2, -L.ch / 2, L.cw, L.ch, 10);
            ctx.fillStyle = face ? '#fff8ec' : '#2f6b45'; ctx.fill();
            ctx.lineWidth = 3; ctx.strokeStyle = c.done ? '#ffd23f' : '#e8d8b8'; ctx.stroke();
            if (face) drawFace(c.k, 0, 0, L.cw);
            else { art.snowflake(ctx, 0, 0, L.cw * 0.25, 0, 'rgba(255,255,255,0.7)'); }
            ctx.restore();
          });
          cat.draw();
        },
        down(x, y) {
          if (wait > 0 || second || peek > 0) return;
          const L = layout();
          // only two cards at a time (one may still be waiting for the cat)
          if (deck.filter((c) => c.pending).length + (first ? 1 : 0) >= 2) return;
          for (let i = 0; i < deck.length; i++) {
            const c = deck[i];
            const [cx, cy] = L.pos(i);
            if (c.open || c.done || c.pending || Math.abs(x - cx) > L.cw / 2 || Math.abs(y - cy) > L.ch / 2) continue;
            c.pending = true;
            cat.jumpTo(cx, cy + L.ch * 0.5, { wait: 0.15, onLand: () => turn(c, i) });
            return;
          }
        },
      };
    },
  };

  // 16 · Odd Ornament: smash the bauble that looks different (3 rounds); a wrong one = fail
  XM.games[16] = {
    icon: '🔴', time: 9,
    make(env) {
      const { ctx, art, rand } = env;
      const DIFF = [60, 45, 35];
      let round = 0, odd = 0, base = 0, wobble = -1, wobbleT = 0, hue = 0, busy = false, broken = -1, brokenT = 0;
      function setup() { broken = -1; busy = false; odd = Math.floor(Math.random() * 9); base = rand(0, 360); hue = (base + DIFF[round] * (Math.random() < 0.5 ? 1 : -1) + 360) % 360; }
      setup();
      const cat = env.hopper(() => [env.w * 0.12, env.h * 0.96], { size: () => env.u * 13 });
      const pos = (i) => {
        const s = Math.min(env.w * 0.26, (env.h - env.top - 140) / 3);
        return [env.w / 2 + ((i % 3) - 1) * s, env.h * 0.52 + (Math.floor(i / 3) - 1) * s, s];
      };
      return {
        update(dt) {
          cat.update(dt);
          wobbleT = Math.max(0, wobbleT - dt);
          if (broken >= 0) { brokenT -= dt; if (brokenT <= 0 && round < DIFF.length) setup(); }
          env.progress(round, DIFF.length);
        },
        render() {
          art.room(ctx, env.w, env.h, env.t, 0.9);
          for (let i = 0; i < 9; i++) {
            const [x, y, s] = pos(i);
            const dx = i === wobble && wobbleT > 0 ? Math.sin(wobbleT * 40) * 6 : 0;
            ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + dx, y - s * 0.55); ctx.lineTo(x + dx, y - s * 0.3); ctx.stroke();
            if (i === broken) {
              // just the cap is left hanging
              ctx.fillStyle = '#c9a227'; ctx.fillRect(x - s * 0.07, y - s * 0.29, s * 0.14, s * 0.08);
              continue;
            }
            art.bauble(ctx, x + dx, y, s * 0.24, hslHex(i === odd ? hue : base, 72, 52));
          }
          cat.draw();
        },
        down(x, y) {
          if (busy) return;
          for (let i = 0; i < 9; i++) {
            const [bx, by, s] = pos(i);
            if (Math.hypot(x - bx, y - by) > s * 0.4) continue;
            busy = true;
            const color = hslHex(i === odd ? hue : base, 72, 52);
            cat.jumpTo(bx, by, { body: true, wait: 0.12, onLand: () => {
              const [lx, ly] = pos(i);
              if (i === odd) {
                // smash!
                broken = i; brokenT = 0.6;
                env.sfx.shatter(); env.shake(3);
                env.burst(lx, ly, 22, color, 260, { grav: 900, size: 1.3 });
                env.burst(lx, ly, 10, '#ffffff', 200, { grav: 700, star: true });
                round++;
                env.sfx.note(523 + round * 90);
                if (round >= DIFF.length) env.win();
              } else { wobble = i; wobbleT = 0.4; env.sfx.rattle(); env.fail(); }
            } });
            return;
          }
        },
        debug: () => ({ odd, busy, round, pos: pos(odd) }),
      };
    },
  };

  // 17 · Count the Presents: watch the gifts fall into the sack and pick the number (3 rounds)
  // (microgame: one round; a wrong number = fail)
  XM.games[17] = {
    icon: '🔢', time: 8,
    make(env) {
      const { ctx, art } = env;
      const RANGES = [[4, 7]];
      let round = 0, n = 0, dropped = 0, dropT = 0, falling = [], choices = [], phase = 'drop', bad = -1, badT = 0;
      const COLORS = ['#d62839', '#2f9e4f', '#3d6fd8', '#9b5cf0', '#ff8a1f'];
      function setup(same) {
        if (!same) { const [a, b] = RANGES[round]; n = a + Math.floor(Math.random() * (b - a + 1)); }
        dropped = 0; dropT = 0.6; falling = []; phase = 'drop';
        const opts = new Set([n]);
        while (opts.size < 3) opts.add(Math.max(1, n + Math.floor(Math.random() * 5) - 2));
        choices = [...opts].sort((a, b) => a - b);
      }
      setup();
      const sack = () => [env.w / 2, env.h * 0.62, Math.min(env.u * 34, env.w * 0.4)];
      const btn = (i) => [env.w / 2 + (i - 1) * Math.min(env.u * 26, env.w * 0.28), env.h * 0.86, Math.min(env.u * 10, env.w * 0.11)];
      return {
        update(dt) {
          badT = Math.max(0, badT - dt);
          if (phase === 'drop') {
            dropT -= dt;
            if (dropT <= 0 && dropped < n) { dropT = 0.3; dropped++; falling.push({ x: env.w / 2 + (Math.random() - 0.5) * 40, y: env.top, vy: 0, c: COLORS[dropped % COLORS.length] }); }
            for (const g of falling) { g.vy += 2400 * dt; g.y += g.vy * dt; }
            const [, sy] = sack();
            falling = falling.filter((g) => { if (g.y > sy - env.u * 4) { env.sfx.pick(); return false; } return true; });
            if (dropped >= n && !falling.length && dropT <= 0) phase = 'ask';
          }
          env.info(phase === 'ask' ? env.tr('xm.howMany') : '');
        },
        render() {
          art.room(ctx, env.w, env.h, env.t, 0.8);
          const [sx, sy, ss] = sack();
          for (const g of falling) art.gift(ctx, g.x, g.y, env.u * 9, env.u * 8, g.c, '#ffd23f');
          art.sack(ctx, sx, sy, ss);
          if (phase === 'ask') {
            choices.forEach((c, i) => {
              const [bx, by, r] = btn(i);
              const dx = i === bad && badT > 0 ? Math.sin(badT * 40) * 6 : 0;
              ctx.fillStyle = '#fff8ec'; ctx.beginPath(); ctx.arc(bx + dx, by, r, 0, TAU); ctx.fill();
              ctx.lineWidth = 4; ctx.strokeStyle = '#d62839'; ctx.stroke();
              ctx.fillStyle = '#7a1f2b'; ctx.font = `700 ${Math.round(r * 1.1)}px Fredoka, sans-serif`;
              ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(c), bx + dx, by + 2);
            });
          }
          env.drawCat('sitting', env.w * 0.14, env.h * 0.8 + 4, env.u * 14);
        },
        down(x, y) {
          if (phase !== 'ask') return;
          choices.forEach((c, i) => {
            const [bx, by, r] = btn(i);
            if (Math.hypot(x - bx, y - by) > r * 1.2) return;
            if (c === n) {
              env.sfx.note(659 + round * 100); env.sparkle(bx, by, '#ffe066');
              round++;
              if (round >= RANGES.length) { env.win(); phase = 'end'; } else { env.say(env.tr('xm.great'), '#9be879'); setup(); }
            } else { bad = i; badT = 0.4; phase = 'wait'; env.text(bx, by - r * 1.6, String(n), '#ffe066', 1.6); env.fail(); }
          });
        },
        debug: () => ({ n, phase, buttons: choices.map((c, i) => [c, ...btn(i)]) }),
      };
    },
  };

  // 18 · Snow Shovel: scrape the snow away to find the surprise
  XM.games[18] = {
    icon: '❄️', time: 7,
    make(env) {
      const { ctx, art, rand } = env;
      const GX = 10, GY = 14, GOAL = 0.75;
      let cells = new Array(GX * GY).fill(false), cleared = 0;
      let snow = null, sw = 0, sh = 0, last = null;
      // the cat digs along with your finger, then hops to its cosy spot when the snow is gone
      const catH = () => env.u * 17;
      const spot = () => [env.w * 0.72, env.h * 0.78 + 4];
      const cat = env.hopper(spot, { size: catH });
      const dig = { x: 0, y: 0, tx: null, ty: 0, walkT: 0, moving: false };
      cat.place(env.w / 2, env.h * 0.9, 'idle');
      function makeSnow() {
        sw = env.w; sh = env.h;
        snow = document.createElement('canvas');
        snow.width = Math.ceil(sw); snow.height = Math.ceil(sh);
        const g = snow.getContext('2d');
        const gr = g.createLinearGradient(0, 0, 0, sh);
        gr.addColorStop(0, '#f7fbff'); gr.addColorStop(1, '#d8e6f6');
        g.fillStyle = gr; g.fillRect(0, 0, sw, sh);
        for (let i = 0; i < 260; i++) {
          g.fillStyle = `rgba(${Math.random() < 0.5 ? '190,210,235' : '255,255,255'},${rand(0.3, 0.8)})`;
          g.beginPath(); g.arc(rand(0, sw), rand(0, sh), rand(3, 14), 0, TAU); g.fill();
        }
        cells.fill(false); cleared = 0;
      }
      makeSnow();
      function scrape(x, y) {
        const g = snow.getContext('2d');
        const r = Math.max(env.u * 12, 40);
        g.globalCompositeOperation = 'destination-out';
        g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        if (last) { g.lineWidth = r * 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(x, y); g.stroke(); }
        g.globalCompositeOperation = 'source-over';
        const top = env.top;
        for (let j = 0; j < GY; j++) {
          for (let i = 0; i < GX; i++) {
            const k = j * GX + i;
            if (cells[k]) continue;
            const cx = (i + 0.5) * sw / GX, cy = top + (j + 0.5) * (sh - top) / GY;
            if (Math.hypot(cx - x, cy - y) < r * 1.1 || (last && segDist(cx, cy, last[0], last[1], x, y) < r)) { cells[k] = true; cleared++; }
          }
        }
        if (Math.random() < 0.5) env.burst(x, y, 2, '#ffffff', 120, { grav: 400 });
        last = [x, y];
        if (cleared / cells.length >= GOAL) {
          snow = null; env.sfx.chest(); env.win();
          const [hx, hy] = spot();
          cat.jumpTo(hx, hy, { then: 'stay', stayPose: 'sitting' });
        }
      }
      function segDist(px, py, ax, ay, bx, by) {
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
        const k = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
        return Math.hypot(px - (ax + dx * k), py - (ay + dy * k));
      }
      return {
        update(dt) {
          if (snow && (Math.abs(env.w - sw) > 2 || Math.abs(env.h - sh) > 2)) makeSnow();
          if (snow && dig.tx != null) {
            // paws at the finger: feet a bit below it
            const tx = dig.tx, ty = Math.min(env.h - 4, dig.ty + catH() * 0.4);
            const dx = tx - cat.x, dy = ty - cat.y, k = Math.min(1, dt * 14);
            dig.moving = Math.hypot(dx, dy) > 4;
            if (Math.abs(dx) > 2) cat.facing = Math.sign(dx);
            cat.place(cat.x + dx * k, cat.y + dy * k, 'idle');
            dig.walkT += dt * 10;
          } else dig.moving = false;
          cat.update(dt);
          env.info(Math.min(100, Math.round(cleared / cells.length / GOAL * 100)) + '%');
        },
        render() {
          // the surprise: a cozy corner with the tree, presents and the cat
          const fy = art.room(ctx, env.w, env.h, env.t, 0.78);
          const H = Math.min(env.h * 0.55, env.w * 0.9);
          art.tree(ctx, env.w * 0.32, fy, H);
          art.star(ctx, env.w * 0.32, fy - H * 0.95 - env.u * 2, env.u * 5, '#ffe066');
          art.gift(ctx, env.w * 0.18, fy - env.u * 5, env.u * 12, env.u * 10, '#d62839', '#ffd23f');
          art.gift(ctx, env.w * 0.44, fy - env.u * 4, env.u * 10, env.u * 8, '#3d6fd8', '#ffffff');
          if (snow) ctx.drawImage(snow, 0, 0, sw, sh);
          if (snow && dig.moving) env.drawCat('walk', cat.x, cat.y, catH(), { frame: dig.walkT, flip: cat.facing < 0 });
          else cat.draw(catH());
          void fy;
        },
        down(x, y) { last = null; dig.tx = x; dig.ty = y; if (snow) scrape(x, y); },
        move(x, y) { dig.tx = x; dig.ty = y; if (snow) scrape(x, y); },
        up() { last = null; dig.tx = null; },
      };
    },
  };
})();
