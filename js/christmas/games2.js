// Advent calendar minigames 7-12
(() => {
  'use strict';
  const XM = (window.XM = window.XM || { games: {} });
  const TAU = Math.PI * 2;

  // 7 · Sled Ride: tap to jump over 6 obstacles
  // (microgame: survive until the fuse burns down; one crash = fail)
  XM.games[7] = {
    icon: '🛷', snow: true, time: 8, survive: true,
    make(env) {
      const { ctx, art, rand } = env;
      const G = 1900;
      let passed = 0, scroll = 0, spawnT = 0.9;
      const obs = [];
      const cat = { y: 0, vy: 0, air: false, hurt: 0 };
      const ground = () => env.h * 0.8;
      return {
        update(dt) {
          const speed = 250;
          scroll += speed * dt;
          spawnT -= dt;
          if (spawnT <= 0) {
            spawnT = rand(1.05, 1.5);
            const kind = ['rock', 'snowman', 'log'][Math.floor(Math.random() * 3)];
            obs.push({ x: env.w + 40, kind, w: env.u * (kind === 'log' ? 14 : 10), h: env.u * (kind === 'snowman' ? 13 : 8), done: false, hit: false });
          }
          if (cat.air) {
            cat.vy += G * dt; cat.y += cat.vy * dt;
            if (cat.y >= 0) { cat.y = 0; cat.vy = 0; cat.air = false; env.burst(env.w * 0.25, ground(), 6, '#ffffff', 90, { dir: -Math.PI / 2, spread: 1.2 }); }
          }
          cat.hurt = Math.max(0, cat.hurt - dt);
          const cx = env.w * 0.25, cw = env.u * 9;
          for (const o of obs) {
            o.x -= speed * dt;
            const bottom = ground() + cat.y;
            if (!o.hit && !o.done && o.x - o.w / 2 < cx + cw / 2 && o.x + o.w / 2 > cx - cw / 2 && bottom > ground() - o.h + 4) {
              o.hit = true; cat.hurt = 0.7; env.shake(5); env.burst(cx, ground() - env.u * 6, 12, '#ffffff', 160);
              env.fail();
            }
            if (!o.done && o.x + o.w / 2 < cx - cw / 2) {
              o.done = true;
              if (!o.hit) { passed++; env.sfx.tick(); env.text(cx, ground() - env.u * 26, '+1', '#9be879'); }
            }
          }
          while (obs.length && obs[0].x < -60) obs.shift();
          env.info('');
        },
        render() {
          art.night(ctx, env.w, env.h, env.t, 0.8);
          const gy = ground();
          // pine trees scrolling slowly behind
          for (let i = Math.floor(scroll * 0.4 / 120) - 1; i < (scroll * 0.4 + env.w) / 120 + 1; i++) {
            const x = i * 120 - scroll * 0.4;
            const th = env.u * (14 + ((i * 37) % 9));
            ctx.fillStyle = '#244d3a';
            ctx.beginPath(); ctx.moveTo(x - th * 0.35, gy - 20); ctx.lineTo(x, gy - 20 - th); ctx.lineTo(x + th * 0.35, gy - 20); ctx.fill();
          }
          for (const o of obs) {
            const x = o.x;
            if (o.kind === 'rock') { ctx.fillStyle = '#7d8696'; ctx.beginPath(); ctx.ellipse(x, gy - o.h * 0.45, o.w / 2, o.h * 0.55, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x, gy - o.h * 0.85, o.w * 0.35, o.h * 0.18, 0, 0, TAU); ctx.fill(); }
            else if (o.kind === 'log') { ctx.fillStyle = '#7a4a28'; art.rr(ctx, x - o.w / 2, gy - o.h, o.w, o.h, o.h / 2); ctx.fill(); ctx.fillStyle = '#c9925a'; ctx.beginPath(); ctx.ellipse(x + o.w / 2 - o.h / 2, gy - o.h / 2, o.h * 0.3, o.h * 0.45, 0, 0, TAU); ctx.fill(); }
            else art.snowman(ctx, x, gy, o.h * 0.9, { eyes: true, nose: true, buttons: false });
          }
          const cx = env.w * 0.25, y = gy + cat.y;
          // sled
          ctx.fillStyle = '#b5302a'; art.rr(ctx, cx - env.u * 9, y - env.u * 4, env.u * 18, env.u * 3, 4); ctx.fill();
          ctx.strokeStyle = '#d9d9e3'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(cx - env.u * 9, y); ctx.lineTo(cx + env.u * 8, y); ctx.quadraticCurveTo(cx + env.u * 12, y, cx + env.u * 11, y - env.u * 4); ctx.stroke();
          if (cat.hurt > 0) env.drawCat('hit', cx, y - env.u * 3, env.u * 15, { rot: Math.sin(env.t * 20) * 0.2 });
          else env.drawCat(cat.air ? 'jump' : 'landing', cx, y - env.u * 3, env.u * 17);
        },
        down() {
          if (cat.air) return;
          cat.air = true; cat.vy = -Math.sqrt(2 * G * env.u * 30);
          env.sfx.whoosh();
        },
        key(code) { if (code === 'Space' || code === 'ArrowUp') { this.down(); return true; } return false; },
        debug: () => ({ obs, cat, x: env.w * 0.25 }),
      };
    },
  };

  // 8 · Deck the Tree: tap a bauble (the cat hops over to it), then tap the tree to hang it up
  XM.games[8] = {
    icon: '🎄', time: 11,
    make(env) {
      const { ctx, art } = env;
      const COLORS = ['#ff5d5d', '#ffd23f', '#5db4ff', '#c58bff'];
      const balls = COLORS.map((c, i) => ({ c, i, placed: false, held: false, x: 0, y: 0 }));
      let sel = null, placed = 0, nope = 0;
      const treeGeo = () => {
        const fy = env.h * 0.74;
        const H = Math.min(env.h * 0.58, env.w * 1.05);
        return { fy, H, x: env.w / 2, top: fy - H * 0.95, base: fy - H * 0.12, half: H * 0.42 };
      };
      const home = (i) => [env.w * (0.2 + i * 0.2), env.h * 0.88];
      const catH = () => env.u * 14;
      const cat = env.hopper(() => [env.w * 0.86, treeGeo().fy + 4], { size: catH });
      // feet position so the cat's paws end up at (x, y)
      const feetFor = (x, y) => {
        const f = x < cat.x ? -1 : 1, h = catH();
        return [x - f * h * 0.42, y + h * 0.42, f];
      };
      return {
        update(dt) { cat.update(dt); nope = Math.max(0, nope - dt); env.progress(placed, balls.length); },
        render() {
          art.room(ctx, env.w, env.h, env.t, 0.8);
          const g = treeGeo();
          art.tree(ctx, g.x, g.fy, g.H);
          art.star(ctx, g.x, g.top - env.u * 2, env.u * 5, placed >= balls.length ? '#ffe066' : '#c9b46a');
          // basket
          ctx.fillStyle = '#8a5a2b'; art.rr(ctx, env.w * 0.08, env.h * 0.86, env.w * 0.84, env.u * 9, 12); ctx.fill();
          ctx.strokeStyle = '#6b4220'; ctx.lineWidth = 2;
          for (let x = env.w * 0.1; x < env.w * 0.92; x += 14) { ctx.beginPath(); ctx.moveTo(x, env.h * 0.86); ctx.lineTo(x + 6, env.h * 0.86 + env.u * 9); ctx.stroke(); }
          for (const b of balls) if (b.placed) art.bauble(ctx, b.x, b.y, env.u * 3.6, b.c);
          cat.draw();
          for (const b of balls) {
            if (b.placed || b.held) continue;
            const [x, y] = home(b.i);
            if (b === sel) {
              const gl = ctx.createRadialGradient(x, y, 2, x, y, env.u * 9);
              gl.addColorStop(0, 'rgba(255,240,170,0.85)'); gl.addColorStop(1, 'rgba(255,240,170,0)');
              ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, env.u * 9, 0, TAU); ctx.fill();
            }
            art.bauble(ctx, x, y - (b === sel ? Math.abs(Math.sin(env.t * 6)) * 4 : 0), env.u * 3.6, b.c);
          }
          for (const b of balls) if (b.held) { const [px, py] = cat.paws(); art.bauble(ctx, px, py + env.u * 3, env.u * 3.6, b.c); }
          if (nope > 0) {
            ctx.strokeStyle = `rgba(255,160,180,${nope * 2})`; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(g.x, (g.top + g.base) / 2, g.half * 0.4 * (1.6 - nope), 0, TAU); ctx.stroke();
          }
        },
        down(x, y) {
          // 1st tap: pick a bauble from the basket
          for (const b of balls) {
            if (b.placed || b.held) continue;
            const [hx, hy] = home(b.i);
            if (Math.hypot(x - hx, y - hy) < env.u * 8) {
              if (sel === b) return;
              sel = b;
              env.sfx.pick();
              const side = hx < env.w / 2 ? 1 : -1;
              cat.jumpTo(hx + side * catH() * 0.55, env.h * 0.87, { then: 'stay', stayPose: 'sitting' });
              return;
            }
          }
          // 2nd tap: hang it on the tree
          if (!sel) return;
          const g = treeGeo();
          if (!art.insideTree(g, x, y + env.u * 3)) { if (y < env.h * 0.84) { nope = 0.5; env.sfx.rattle(); } return; }
          const b = sel;
          sel = null;
          b.held = true;
          const [fx, fy, f] = feetFor(x, y - env.u * 3);
          cat.jumpTo(fx, fy, { facing: f, wait: 0.25, onLand: () => {
            b.held = false; b.placed = true; b.x = x; b.y = y; placed++;
            env.sfx.note(523 * Math.pow(2, placed / 5)); env.sparkle(x, y, b.c);
            if (placed >= balls.length) env.win();
          } });
        },
      };
    },
  };

  // 9 · Build a Snowman: tap a thing (the cat sits down next to it), then tap the snowman to put it on
  XM.games[9] = {
    icon: '⛄', snow: true, time: 11,
    make(env) {
      const { ctx, art } = env;
      const ITEMS = ['hat', 'scarf', 'nose', 'eyes'];
      const done = {};
      let sel = null, held = null, count = 0;
      const S = () => Math.min(env.w * 0.48, (base() - env.top - 20) / 2.6);
      const sx = () => env.w / 2;
      const base = () => env.h * 0.72;
      // target point for each part, from the same maths as art.snowman
      const target = (k) => {
        const s = S(), r1 = s * 0.5, r2 = s * 0.38, r3 = s * 0.28;
        const c1 = base() - r1, c2 = c1 - r1 - r2 * 0.7, c3 = c2 - r2 - r3 * 0.7;
        return { hat: [sx(), c3 - r3 * 1.1], scarf: [sx(), c2 - r2 * 0.75], nose: [sx() + r3 * 0.3, c3 + r3 * 0.08], eyes: [sx(), c3 - r3 * 0.2] }[k];
      };
      const home = (i) => [env.w * (0.17 + i * 0.22), env.h * 0.81 + env.u * 6.5];
      const catH = () => env.u * 14;
      const cat = env.hopper(() => [env.w * 0.84, base() + 4], { size: catH, homePose: 'idle', homeFacing: -1 });
      function drawItem(k, x, y, s) {
        if (k === 'hat') art.hat(ctx, x, y + s * 0.25, s);
        else if (k === 'scarf') art.scarf(ctx, x, y, s * 1.1);
        else if (k === 'nose') art.carrot(ctx, x, y, s);
        else art.coal(ctx, x, y, s);
      }
      const onSnowman = (x, y) => Math.abs(x - sx()) < S() * 0.62 && y > target('hat')[1] - env.u * 10 && y < base() + 6;
      return {
        update(dt) { cat.update(dt); env.progress(count, ITEMS.length); },
        render() {
          art.night(ctx, env.w, env.h, env.t, 0.8);
          art.snowman(ctx, sx(), base(), S(), { hat: done.hat, scarf: done.scarf, nose: done.nose, eyes: done.eyes });
          // hints where things go (brighter for the one the cat is holding)
          for (const k of ITEMS) {
            if (done[k]) continue;
            const [x, y] = target(k);
            const on = k === sel || k === held;
            ctx.strokeStyle = `rgba(255,${on ? 230 : 255},${on ? 130 : 255},${(on ? 0.6 : 0.25) + 0.2 * Math.sin(env.t * 4)})`; ctx.setLineDash([4, 5]); ctx.lineWidth = on ? 3 : 2;
            ctx.beginPath(); ctx.arc(x, y, env.u * 5, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
          }
          ctx.fillStyle = 'rgba(20,30,60,0.35)'; art.rr(ctx, env.w * 0.05, env.h * 0.81, env.w * 0.9, env.u * 13, 14); ctx.fill();
          cat.draw();
          ITEMS.forEach((k, i) => {
            if (done[k] || held === k) return;
            const [x, y] = home(i);
            if (k === sel) {
              const gl = ctx.createRadialGradient(x, y, 2, x, y, env.u * 10);
              gl.addColorStop(0, 'rgba(255,240,170,0.8)'); gl.addColorStop(1, 'rgba(255,240,170,0)');
              ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, env.u * 10, 0, TAU); ctx.fill();
            }
            drawItem(k, x, y - (k === sel ? Math.abs(Math.sin(env.t * 6)) * 4 : 0), env.u * 9);
          });
          if (held) { const [px, py] = cat.paws(); drawItem(held, px, py, env.u * 9); }
        },
        down(x, y) {
          // 1st tap: choose a thing from the tray
          for (let i = 0; i < ITEMS.length; i++) {
            const k = ITEMS[i];
            if (done[k] || held === k) continue;
            const [hx, hy] = home(i);
            if (Math.hypot(x - hx, y - hy) < env.u * 10) {
              if (sel === k) return;
              sel = k;
              env.sfx.pick();
              const side = hx < env.w / 2 ? 1 : -1;
              cat.jumpTo(hx + side * catH() * 0.6, env.h * 0.81 + env.u * 12, { then: 'stay', stayPose: 'sitting' });
              return;
            }
          }
          // 2nd tap: put it on the snowman
          if (!sel || !onSnowman(x, y)) return;
          const k = sel;
          sel = null; held = k;
          const [tx, ty] = target(k);
          const f = tx < cat.x ? -1 : 1, h = catH();
          cat.jumpTo(tx - f * h * 0.42, ty + h * 0.42, { facing: f, wait: 0.3, onLand: () => {
            held = null; done[k] = true; count++;
            const [lx, ly] = target(k);
            env.sfx.note(587 + count * 80); env.sparkle(lx, ly);
            if (count >= ITEMS.length) env.win();
          } });
        },
      };
    },
  };

  // 10 · Shooting Stars: tap 8 shooting stars before they're gone
  XM.games[10] = {
    icon: '🌠', time: 8,
    make(env) {
      const { ctx, art, rand } = env;
      const GOAL = 5;
      let got = 0, spawnT = 0.2;
      let stars = [];
      const cat = env.hopper(() => [env.w / 2, env.h * 0.93], { size: () => env.u * 17 });
      return {
        update(dt) {
          cat.update(dt);
          spawnT -= dt;
          if (spawnT <= 0) {
            spawnT = rand(0.55, 0.9);
            const left = Math.random() < 0.5;
            const sp = rand(400, 520);
            stars.push({ x: left ? -20 : env.w + 20, y: rand(env.top + 20, env.h * 0.45), vx: (left ? 1 : -1) * sp, vy: sp * rand(0.25, 0.45), trail: [] });
          }
          for (const s of stars) {
            if (!s.caught) { s.x += s.vx * dt; s.y += s.vy * dt; }
            s.trail.push(s.x, s.y); if (s.trail.length > 30) s.trail.splice(0, 2);
          }
          stars = stars.filter((s) => !s.got && s.x > -60 && s.x < env.w + 60 && s.y < env.h + 40);
          env.progress(got, GOAL);
        },
        render() {
          art.night(ctx, env.w, env.h, env.t, 0.88);
          for (const s of stars) {
            for (let i = 2; i < s.trail.length; i += 2) {
              const a = i / s.trail.length;
              ctx.strokeStyle = `rgba(255,240,180,${a * 0.6})`; ctx.lineWidth = 4 * a; ctx.lineCap = 'round';
              ctx.beginPath(); ctx.moveTo(s.trail[i - 2], s.trail[i - 1]); ctx.lineTo(s.trail[i], s.trail[i + 1]); ctx.stroke();
            }
            const g = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, env.u * 8);
            g.addColorStop(0, 'rgba(255,240,170,0.8)'); g.addColorStop(1, 'rgba(255,240,170,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, env.u * 8, 0, TAU); ctx.fill();
            art.star(ctx, s.x, s.y, env.u * (s.caught ? 4.5 : 3.5), '#fff3b0', env.t * 4);
          }
          cat.draw();
        },
        down(x, y) {
          for (const s of stars) {
            if (s.caught) continue;
            if (Math.hypot(x - s.x, y - s.y) < Math.max(env.u * 11, 34)) {
              // the star stops and the cat leaps up to grab it
              s.caught = true; got++;
              const n = got;
              cat.jumpTo(s.x, s.y, { body: true, wait: 0.06, onLand: () => {
                s.got = true;
                env.sfx.pickup(); env.burst(s.x, s.y, 18, '#fff3b0', 200, { star: true });
                if (n >= GOAL) env.win();
              } });
              return;
            }
          }
        },
      };
    },
  };

  // 11 · Hide & Seek: follow the stocking with the toy mouse (two rounds)
  XM.games[11] = {
    icon: '🧦', time: 8,
    make(env) {
      const { ctx, art } = env;
      const ROUNDS = [{ swaps: 6, time: 0.28 }];
      let round = 0;
      let socks, mouse, phase, phaseT, swaps, swap, reveal;
      function setup() {
        socks = [0, 1, 2].map((i) => ({ slot: i, from: i, to: i }));
        mouse = Math.floor(Math.random() * 3);
        phase = 'show'; phaseT = 0.9; swaps = ROUNDS[round].swaps; swap = null; reveal = -1;
      }
      setup();
      const cat = env.hopper(() => [env.w * 0.12, env.h * 0.95], { size: () => env.u * 15 });
      // every stocking looks the same: red knit with a green-white band, snowflakes and a fluffy cuff
      function sock(x, y, s) {
        const path = () => {
          ctx.beginPath(); ctx.moveTo(x - s * 0.3, y - s * 0.4); ctx.lineTo(x + s * 0.2, y - s * 0.4); ctx.lineTo(x + s * 0.2, y + s * 0.15);
          ctx.quadraticCurveTo(x + s * 0.55, y + s * 0.2, x + s * 0.5, y + s * 0.45); ctx.quadraticCurveTo(x + s * 0.2, y + s * 0.6, x - s * 0.3, y + s * 0.4); ctx.closePath();
        };
        ctx.save();
        path(); ctx.fillStyle = '#c8202f'; ctx.fill();
        ctx.clip();
        // green band with a white zig-zag
        ctx.fillStyle = '#1f7a3e'; ctx.fillRect(x - s * 0.4, y - s * 0.12, s, s * 0.2);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.5, s * 0.03); ctx.beginPath();
        for (let i = 0; i <= 10; i++) ctx.lineTo(x - s * 0.4 + i * s * 0.1, y - s * 0.02 + (i % 2 ? -s * 0.05 : s * 0.05));
        ctx.stroke();
        // heel and toe patches
        ctx.fillStyle = '#1f7a3e';
        ctx.beginPath(); ctx.ellipse(x + s * 0.5, y + s * 0.4, s * 0.17, s * 0.16, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x - s * 0.3, y + s * 0.42, s * 0.14, s * 0.12, 0, 0, TAU); ctx.fill();
        // little snowflakes
        for (const [fx, fy] of [[-0.12, -0.26], [0.08, -0.24], [-0.05, 0.22], [0.25, 0.3], [-0.2, 0.3]]) art.snowflake(ctx, x + s * fx, y + s * fy, s * 0.055, 0.3);
        ctx.restore();
        // fluffy cuff with a golden bell
        ctx.fillStyle = '#f6f1e9'; art.rr(ctx, x - s * 0.36, y - s * 0.58, s * 0.62, s * 0.22, s * 0.08); ctx.fill();
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x - s * 0.3 + i * s * 0.125, y - s * 0.37, s * 0.05, 0, TAU); ctx.fill(); }
        ctx.fillStyle = '#ffc93c'; ctx.beginPath(); ctx.arc(x + s * 0.2, y - s * 0.36, s * 0.06, 0, TAU); ctx.fill();
      }
      const slotX = (s) => env.w * (0.22 + s * 0.28);
      const sockY = () => env.h * 0.58;
      function sockPos(k) {
        const s = socks[k];
        if (swap && (swap.a === k || swap.b === k)) {
          const u = Math.min(1, swap.t / ROUNDS[round].time);
          const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
          const x = slotX(s.from) + (slotX(s.to) - slotX(s.from)) * e;
          return [x, sockY() + Math.sin(u * Math.PI) * env.u * 10 * (swap.a === k ? 1 : -1)];
        }
        return [slotX(s.slot), sockY()];
      }
      return {
        update(dt) {
          cat.update(dt);
          phaseT -= dt;
          if (phase === 'show' && phaseT <= 0) { phase = 'swap'; phaseT = 0.25; }
          if (phase === 'swap') {
            if (swap) {
              swap.t += dt;
              if (swap.t >= ROUNDS[round].time) {
                for (const k of [swap.a, swap.b]) socks[k].slot = socks[k].to;
                swap = null; swaps--;
                if (swaps <= 0) { phase = 'pick'; }
              }
            } else if (phaseT <= 0) {
              const a = Math.floor(Math.random() * 3);
              let b = Math.floor(Math.random() * 2); if (b >= a) b++;
              socks[a].from = socks[a].slot; socks[a].to = socks[b].slot;
              socks[b].from = socks[b].slot; socks[b].to = socks[a].slot;
              swap = { a, b, t: 0 };
              env.sfx.whoosh();
            }
          }
          env.info(phase === 'pick' ? env.tr('xm.whereMouse') : '');
        },
        render() {
          art.room(ctx, env.w, env.h, env.t, 0.86);
          // fireplace and mantel
          const mx = env.w * 0.06, mw = env.w * 0.88, my = env.h * 0.44;
          ctx.fillStyle = '#8c4a3a'; ctx.fillRect(mx, my + 8, mw, env.h * 0.42);
          ctx.fillStyle = '#2a1410'; art.rr(ctx, env.w * 0.3, env.h * 0.62, env.w * 0.4, env.h * 0.24, 20); ctx.fill();
          const fl = 0.6 + 0.4 * Math.sin(env.t * 12) * Math.sin(env.t * 7);
          const g = ctx.createRadialGradient(env.w / 2, env.h * 0.84, 4, env.w / 2, env.h * 0.84, env.w * 0.25);
          g.addColorStop(0, `rgba(255,170,60,${0.8 * fl})`); g.addColorStop(1, 'rgba(255,120,30,0)');
          ctx.fillStyle = g; ctx.fillRect(env.w * 0.3, env.h * 0.62, env.w * 0.4, env.h * 0.24);
          ctx.fillStyle = '#5a2f1f'; ctx.fillRect(mx - 10, my, mw + 20, 14);
          const s = Math.min(env.u * 22, env.w * 0.24);
          for (let k = 0; k < 3; k++) {
            const [x, y] = sockPos(k);
            if ((phase === 'show' || (phase === 'reveal' && (reveal === k || k === mouse))) && k === mouse) {
              art.toyMouse(ctx, x, y - s * 0.55 - Math.abs(Math.sin(env.t * 5)) * 6, s * 0.4);
            }
            sock(x, y, s);
          }
          cat.draw();
        },
        down(x, y) {
          if (phase !== 'pick') return;
          const s = Math.min(env.u * 22, env.w * 0.24);
          for (let k = 0; k < 3; k++) {
            const [sx, sy] = sockPos(k);
            if (Math.abs(x - sx) < s * 0.55 && Math.abs(y - sy) < s * 0.7) {
              // the cat pounces on the stocking, then we see what's inside
              phase = 'jump';
              cat.jumpTo(sx, sy, { body: true, wait: 0.5, onLand: () => {
                reveal = k; phase = 'reveal';
                env.shake(2);
                if (k === mouse) { env.sparkle(sx, sy - s * 0.5, '#ffe066'); env.win(); }
                else env.fail();
              } });
              return;
            }
          }
        },
        debug: () => ({ phase, pos: sockPos(mouse) }),
      };
    },
  };

  // 12 · Candy Cane Ninja: slice 6 candy canes, but never a lump of coal
  XM.games[12] = {
    icon: '🍬', snow: true, time: 9,
    make(env) {
      const { ctx, art, rand } = env;
      const GOAL = 6, G = 900;
      let thrown = 0;
      function lump(x, y, r, rot) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
        ctx.fillStyle = '#26232b';
        ctx.beginPath();
        for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, k = r * (0.8 + 0.2 * Math.sin(i * 2.7)); ctx.lineTo(Math.cos(a) * k, Math.sin(a) * k); }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.3, r * 0.25, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ff6a3d'; ctx.beginPath(); ctx.arc(r * 0.25, r * 0.2, r * 0.1, 0, TAU); ctx.fill();
        ctx.restore();
      }
      let got = 0, spawnT = 0.3, canes = [], halves = [], trail = [], last = null;
      const cat = env.hopper(() => [env.w / 2, env.h * 0.97], { size: () => env.u * 16, silent: true });
      return {
        update(dt) {
          cat.update(dt);
          spawnT -= dt;
          if (spawnT <= 0) {
            spawnT = rand(0.45, 0.7);
            const x = rand(env.w * 0.15, env.w * 0.85);
            const peak = rand(env.h * 0.25, env.h * 0.45);
            // every few throws is a lump of coal (never the first one)
            const coal = thrown > 0 && Math.random() < 0.3;
            thrown++;
            canes.push({ x, y: env.h + 30, coal, vx: (env.w / 2 - x) * rand(0.2, 0.5), vy: -Math.sqrt(2 * G * (env.h + 30 - peak)), rot: rand(0, TAU), vr: rand(-4, 4) });
          }
          for (const c of [...canes, ...halves]) { c.vy += G * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt; }
          canes = canes.filter((c) => !c.cut && c.y < env.h + 60);
          halves = halves.filter((c) => c.y < env.h + 60);
          for (const p of trail) p.t += dt;
          trail = trail.filter((p) => p.t < 0.2);
          env.progress(got, GOAL);
        },
        render() {
          art.night(ctx, env.w, env.h, env.t, 0.9);
          const L = env.u * 14;
          for (const c of canes) { if (c.coal) lump(c.x, c.y, L * 0.42, c.rot); else art.candyCane(ctx, c.x, c.y, L, c.rot); }
          for (const h of halves) {
            ctx.save(); ctx.beginPath(); ctx.rect(h.x - L, h.y - L, L * 2, L * 2); ctx.clip();
            ctx.globalAlpha = 0.85; art.candyCane(ctx, h.x, h.y, L * 0.6, h.rot); ctx.restore();
          }
          if (trail.length > 1) {
            ctx.strokeStyle = 'rgba(220,240,255,0.85)'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            ctx.lineWidth = 6; ctx.beginPath();
            trail.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
            ctx.stroke();
          }
          cat.draw();
        },
        down(x, y) { last = { x, y }; trail.push({ x, y, t: 0 }); },
        move(x, y) {
          if (!last) return;
          trail.push({ x, y, t: 0 });
          for (const c of canes) {
            if (c.cut) continue;
            // distance from the cane to the swipe segment
            const dx = x - last.x, dy = y - last.y, l2 = dx * dx + dy * dy || 1;
            const k = Math.max(0, Math.min(1, ((c.x - last.x) * dx + (c.y - last.y) * dy) / l2));
            if (Math.hypot(c.x - (last.x + dx * k), c.y - (last.y + dy * k)) < env.u * 9) {
              c.cut = true;
              if (c.coal) {
                // sliced the coal: puff of soot, game over
                env.burst(c.x, c.y, 24, '#3a3540', 220); env.shake(5);
                cat.jumpTo(c.x, c.y, { body: true, wait: 0.1, dur: 0.2 });
                env.fail();
                return;
              }
              got++;
              cat.jumpTo(c.x, c.y, { body: true, wait: 0.05, dur: 0.2 });
              env.sfx.swipe(); env.burst(c.x, c.y, 12, '#ff6b6b', 180, { star: true });
              for (const s of [-1, 1]) halves.push({ x: c.x, y: c.y, vx: c.vx + s * 120, vy: c.vy * 0.4, rot: c.rot, vr: s * 6 });
              if (got >= GOAL) env.win();
            }
          }
          last = { x, y };
        },
        up() { last = null; },
        debug: () => ({ canes: canes.map((c) => ({ x: c.x, y: c.y, coal: c.coal })) }),
      };
    },
  };
})();
