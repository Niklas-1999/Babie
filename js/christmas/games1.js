// Advent calendar minigames 1-6
// Every game is a short WarioWare-style microgame: `time` is its time limit in seconds
// (the runner draws the fuse and fails the game when it runs out; with `survive: true`
// running out of time is a win instead). Games call env.win() / env.fail() themselves.
(() => {
  'use strict';
  const XM = (window.XM = window.XM || { games: {} });
  const TAU = Math.PI * 2;

  // 1 · Snowflake Catch: catch all 6 snowflakes; one hits the ground = fail
  XM.games[1] = {
    icon: '❄️', snow: true, time: 10,
    make(env) {
      const { ctx, art, rand } = env;
      const GOAL = 6;
      let got = 0, spawned = 0, spawnT = 0.3, flakes = [], lastX = 0;
      const cat = env.walker(env.h * 0.92);
      lastX = cat.x;
      return {
        update(dt) {
          cat.y = env.h * 0.92;
          cat.update(dt);
          spawnT -= dt;
          if (spawnT <= 0 && spawned < GOAL) {
            // never too far from the last one, so every flake can be reached
            spawnT = rand(0.85, 1.05); spawned++;
            const reach = env.w * 0.55;
            lastX = Math.max(30, Math.min(env.w - 30, lastX + rand(-reach, reach)));
            flakes.push({ x: lastX, y: env.top, vy: rand(250, 320), p: rand(0, TAU), rot: 0 });
          }
          const ch = env.u * 20, cx = cat.x, cy = cat.y - ch * 0.5;
          for (const f of flakes) {
            f.y += f.vy * dt; f.x += Math.sin(env.t * 2 + f.p) * 30 * dt; f.rot += dt * 3;
            if (!f.got && Math.hypot(f.x - cx, f.y - cy) < ch * 0.6) {
              f.got = true; got++;
              env.sfx.pickup(); env.sparkle(f.x, f.y, '#cfeaff');
              if (got >= GOAL) env.win();
            }
            if (!f.got && !f.melt && f.y > env.h * 0.94) {
              f.melt = true;
              env.burst(f.x, env.h * 0.94, 10, '#cfeaff', 120, { dir: -Math.PI / 2, spread: 1.2 });
              env.fail();
            }
          }
          flakes = flakes.filter((f) => !f.got && !f.melt);
          env.progress(got, GOAL);
        },
        render() {
          art.night(ctx, env.w, env.h, env.t, 0.92);
          for (const f of flakes) {
            const r = env.u * 4.5;
            const g = ctx.createRadialGradient(f.x, f.y, 1, f.x, f.y, r * 1.8);
            g.addColorStop(0, 'rgba(200,230,255,0.6)'); g.addColorStop(1, 'rgba(200,230,255,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, r * 1.8, 0, TAU); ctx.fill();
            art.snowflake(ctx, f.x, f.y, r, f.rot);
          }
          cat.draw(env.u * 20);
        },
        down(x) { cat.target = x; },
        move(x) { cat.target = x; },
        up() { cat.target = null; },
      };
    },
  };

  // 2 · Tree Lights: tap the 8 bulbs to light up the tree
  XM.games[2] = {
    icon: '💡', time: 7,
    make(env) {
      const { ctx, art } = env;
      const SPOTS = [[0, 0.2], [-0.45, 0.36], [0.42, 0.4], [-0.1, 0.52], [-0.62, 0.64], [0.58, 0.66], [-0.28, 0.84], [0.32, 0.88]];
      const COLORS = ['#ff5d5d', '#ffd23f', '#5dd39e', '#5db4ff', '#c58bff', '#ff9a3c', '#ff7eb6', '#7de2ff'];
      const lit = SPOTS.map(() => false);     // tapped (the cat is on its way)
      const glow = SPOTS.map(() => false);    // switched on (the cat got there)
      let count = 0, shown = 0;
      const geo = () => {
        const fy = env.h * 0.86;
        const H = Math.min(env.h * 0.62, env.w * 1.05);
        const top = fy - H * 0.95, base = fy - H * 0.12;
        return { fy, H, top, base, half: H * 0.42, x: env.w / 2 };
      };
      const spot = (g, i) => {
        const [dx, yf] = SPOTS[i];
        return [g.x + dx * g.half * yf * 0.9, g.top + yf * (g.base - g.top)];
      };
      const cat = env.hopper(() => [env.w * 0.17, geo().fy + 2], { size: () => env.u * 15 });
      return {
        update(dt) { cat.update(dt); env.progress(shown, SPOTS.length); },
        render() {
          const fy = art.room(ctx, env.w, env.h, env.t, 0.86);
          const g = geo();
          art.tree(ctx, g.x, fy, g.H);
          for (let i = 0; i < SPOTS.length; i++) {
            const [x, y] = spot(g, i);
            const r = env.u * 3.2;
            if (glow[i]) {
              const gl = ctx.createRadialGradient(x, y, 1, x, y, r * 4);
              gl.addColorStop(0, COLORS[i] + 'cc'); gl.addColorStop(1, COLORS[i] + '00');
              ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r * 4, 0, TAU); ctx.fill();
              art.bauble(ctx, x, y, r, COLORS[i], true);
            } else {
              art.bauble(ctx, x, y, r, '#6b6b78', true);
              ctx.strokeStyle = `rgba(255,255,255,${0.25 + 0.25 * Math.sin(env.t * 5 + i)})`;
              ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r * 1.7, 0, TAU); ctx.stroke();
            }
          }
          const sy = g.top - env.u * 2;
          if (shown >= SPOTS.length) {
            const gl = ctx.createRadialGradient(g.x, sy, 2, g.x, sy, env.u * 16);
            gl.addColorStop(0, 'rgba(255,230,120,0.8)'); gl.addColorStop(1, 'rgba(255,230,120,0)');
            ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(g.x, sy, env.u * 16, 0, TAU); ctx.fill();
          }
          art.star(ctx, g.x, sy, env.u * 6, shown >= SPOTS.length ? '#ffe066' : '#8a7a4a', Math.sin(env.t) * 0.1);
          cat.draw();
        },
        down(x, y) {
          const g = geo();
          for (let i = 0; i < SPOTS.length; i++) {
            if (lit[i]) continue;
            const [bx, by] = spot(g, i);
            if (Math.hypot(x - bx, y - by) < Math.max(env.u * 8, 26)) {
              lit[i] = true; count++;
              cat.jumpTo(bx, by, { body: true, wait: 0.15, onLand: () => {
                glow[i] = true; shown++;
                const [lx, ly] = spot(geo(), i);
                env.sfx.note(440 * Math.pow(2, shown / 6));
                env.sparkle(lx, ly, COLORS[i]);
                if (shown >= SPOTS.length) env.win();
              } });
              return;
            }
          }
        },
      };
    },
  };

  // 3 · Gift Tower: drop the sliding gifts to stack 4 of them; one falls off = fail
  XM.games[3] = {
    icon: '🎁', time: 12,
    make(env) {
      const { ctx, art } = env;
      const GOAL = 4;
      const COLORS = [['#d62839', '#ffd23f'], ['#2f9e4f', '#ffffff'], ['#3d6fd8', '#ffd23f'], ['#9b5cf0', '#ffffff'], ['#ff8a1f', '#d62839'], ['#e85d9a', '#ffffff']];
      let stack = [];
      let cur = null;
      let falling = [];
      let n = 0;
      const giftH = () => Math.min(env.u * 11, (env.h * 0.84 - env.top - 90) / 6.2);
      const giftW = () => giftH() * 1.55;
      function next() {
        const c = COLORS[n % COLORS.length];
        cur = { w: giftW(), h: giftH(), color: c[0], ribbon: c[1], phase: Math.random() * TAU, speed: 1.6 + stack.length * 0.25 };
        n++;
      }
      next();
      const floorY = () => env.h * 0.84;
      const topY = () => floorY() - stack.reduce((a, g) => a + g.h, 0);
      return {
        update(dt) {
          if (cur) cur.x = env.w / 2 + Math.sin(env.t * cur.speed + cur.phase) * env.w * 0.3;
          for (const f of falling) {
            f.vy += 1800 * dt; f.y += f.vy * dt;
            if (!f.miss) {
              const ty = topY() - f.h / 2;
              if (f.y >= ty) {
                const below = stack.length ? stack[stack.length - 1] : { x: env.w / 2, w: env.w * 0.3 };
                const overlap = Math.min(f.x + f.w / 2, below.x + below.w / 2) - Math.max(f.x - f.w / 2, below.x - below.w / 2);
                if (overlap >= f.w * 0.35) {
                  f.y = ty; f.done = true;
                  stack.push({ x: f.x, w: f.w, h: f.h, color: f.color, ribbon: f.ribbon });
                  env.sfx.pick(); env.sparkle(f.x, f.y);
                  if (stack.length >= GOAL) env.win(); else next();
                } else {
                  f.miss = true; f.vx = Math.sign(f.x - below.x) * 220;
                  env.fail();
                }
              }
            } else {
              f.x += f.vx * dt; f.rot = (f.rot || 0) + dt * 4 * Math.sign(f.vx);
              if (f.y > env.h + 80) f.done = true;
            }
          }
          falling = falling.filter((f) => !f.done);
          env.progress(stack.length, GOAL);
        },
        render() {
          const fy = art.room(ctx, env.w, env.h, env.t, 0.84);
          ctx.fillStyle = '#4a2b17'; art.rr(ctx, env.w * 0.35, fy - 6, env.w * 0.3, 12, 5); ctx.fill();
          let y = fy;
          for (const g of stack) { art.gift(ctx, g.x, y - g.h / 2, g.w, g.h, g.color, g.ribbon); y -= g.h; }
          for (const f of falling) {
            ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot || 0);
            art.gift(ctx, 0, 0, f.w, f.h, f.color, f.ribbon); ctx.restore();
          }
          if (cur) {
            const cy = env.top + 30 + cur.h / 2;
            ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.setLineDash([6, 8]); ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(cur.x, cy + cur.h / 2); ctx.lineTo(cur.x, topY()); ctx.stroke(); ctx.setLineDash([]);
            art.gift(ctx, cur.x, cy, cur.w, cur.h, cur.color, cur.ribbon);
          }
          env.drawCat('sitting', env.w * 0.15, fy + 2, env.u * 17);
        },
        down() {
          if (!cur || falling.some((f) => !f.miss)) return;
          falling.push(Object.assign({}, cur, { y: env.top + 30 + cur.h / 2, vy: 0 }));
          cur = null;
          env.sfx.whoosh();
        },
      };
    },
  };

  // 4 · Cookie Oven: take out the 4 cookies when they're golden.
  // Tapping one too early or too late, or letting one burn = fail
  XM.games[4] = {
    icon: '🍪', time: 10,
    make(env) {
      const { ctx, art, rand } = env;
      // they get golden one after another (about every 1.1 s), in a random order on the tray
      const order = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
      const cookies = order.map((k) => ({ bake: -0.1 - k * 0.36 + rand(-0.04, 0.04), rate: 0.33, done: false, smoke: 0 }));
      let got = 0, eaten = 0;
      const pos = (i) => {
        const tw = Math.min(env.w * 0.8, env.u * 76), th = tw * 0.72;
        const x0 = env.w / 2 - tw / 2, y0 = env.h * 0.52 - th / 2;
        return [x0 + tw * (0.28 + (i % 2) * 0.44), y0 + th * (0.3 + Math.floor(i / 2) * 0.44), tw, th, x0, y0];
      };
      const cat = env.hopper(() => [env.w * 0.84, env.h * 0.9], { size: () => env.u * 15 });
      return {
        update(dt) {
          cat.update(dt);
          for (const c of cookies) {
            if (c.done) continue;
            c.bake += c.rate * dt;
            if (c.bake > 1.5 && !c.burnt) { c.burnt = true; c.smoke = 1; env.sfx.rattle(); env.fail(); }
            c.smoke = Math.max(0, c.smoke - dt * 0.5);
          }
          env.progress(eaten, cookies.length);
        },
        render() {
          art.room(ctx, env.w, env.h, env.t, 0.88);
          const [, , tw, th, x0, y0] = pos(0);
          // oven glow and tray
          const g = ctx.createRadialGradient(env.w / 2, y0 + th / 2, 10, env.w / 2, y0 + th / 2, tw * 0.8);
          g.addColorStop(0, 'rgba(255,150,60,0.35)'); g.addColorStop(1, 'rgba(255,150,60,0)');
          ctx.fillStyle = g; ctx.fillRect(0, 0, env.w, env.h);
          ctx.fillStyle = '#5b5f6a'; art.rr(ctx, x0, y0, tw, th, 14); ctx.fill();
          ctx.fillStyle = '#767b88'; art.rr(ctx, x0 + 8, y0 + 8, tw - 16, th - 16, 10); ctx.fill();
          cookies.forEach((c, i) => {
            if (c.eaten) return;
            const [x, y] = pos(i);
            const r = th * 0.18;
            if (c.bake > 0.8 && c.bake < 1.3) {
              const gl = ctx.createRadialGradient(x, y, 2, x, y, r * 1.8);
              gl.addColorStop(0, 'rgba(255,220,120,0.7)'); gl.addColorStop(1, 'rgba(255,220,120,0)');
              ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r * 1.8, 0, TAU); ctx.fill();
            }
            art.cookie(ctx, x, y + r * 0.2, r, Math.max(0, c.bake));
            if (c.smoke > 0) {
              ctx.fillStyle = `rgba(80,80,80,${c.smoke * 0.6})`;
              for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(x + (k - 1) * r * 0.5, y - r * (1 - c.smoke) * 2 - r, r * 0.5, 0, TAU); ctx.fill(); }
            }
          });
          cat.draw();
        },
        down(x, y) {
          for (let i = 0; i < cookies.length; i++) {
            const c = cookies[i];
            if (c.done) continue;
            const [cx, cy] = pos(i);
            if (Math.hypot(x - cx, y - cy) > env.u * 12) continue;
            const good = c.bake >= 0.8 && c.bake <= 1.3;
            if (good) { c.done = true; got++; }
            const r = pos(i)[3] * 0.2;
            cat.jumpTo(cx, cy + r * 1.1, { wait: good ? 0.3 : 0.2, onLand: () => {
              const [lx, ly] = pos(i);
              if (good) {
                c.eaten = true; eaten++;
                env.sfx.pick(); env.sparkle(lx, ly, '#ffd27a'); env.text(lx, ly - 20, '😋');
                if (eaten >= cookies.length) env.win();
              } else {
                env.text(lx, ly - 20, env.tr(c.bake < 0.8 ? 'xm.notYet' : 'xm.tooLate'), '#ffe0b0', 0.9);
                env.fail();
              }
            } });
            return;
          }
        },
      };
    },
  };

  // 5 · Snowball Fight: tap the snowmen peeking out from their forts
  XM.games[5] = {
    icon: '⛄', snow: true, time: 8,
    make(env) {
      const { ctx, art, rand } = env;
      const GOAL = 5;
      let hits = 0, spawnT = 0.3;
      const forts = [0, 1, 2, 3, 4, 5].map(() => ({ up: 0, t: 0, life: 0, hit: 0 }));
      const balls = [];
      const fortPos = (i) => {
        const cols = 3, row = Math.floor(i / cols), col = i % cols;
        return [env.w * (0.2 + col * 0.3), env.h * (0.42 + row * 0.22)];
      };
      return {
        update(dt) {
          spawnT -= dt;
          const active = forts.filter((f) => f.life > 0).length;
          if (spawnT <= 0 && active < 2) {
            spawnT = rand(0.35, 0.6);
            const free = forts.filter((f) => f.life <= 0 && f.hit <= 0);
            if (free.length) { const f = free[Math.floor(Math.random() * free.length)]; f.life = 1.4; f.t = 0; env.sfx.popup(); }
          }
          for (const f of forts) {
            if (f.life > 0) { f.t += dt; f.life -= dt; f.up = Math.min(1, f.t / 0.15) * Math.min(1, f.life / 0.15); }
            else f.up = 0;
            f.hit = Math.max(0, f.hit - dt);
          }
          for (const b of balls) b.t += dt / 0.2;
          for (let i = balls.length - 1; i >= 0; i--) {
            const b = balls[i];
            if (b.t < 1) continue;
            // the snowball lands: splat!
            const f = forts[b.fort], [fx, fy] = fortPos(b.fort), s = env.u * 16;
            f.life = 0; f.up = 0; f.hit = 1; f.target = false;
            env.sfx.snowHit(); env.shake(2);
            env.burst(fx, fy - s * 0.6, 18, '#ffffff', 220);
            env.text(fx, fy - s * 1.2, '+1', '#9be879');
            balls.splice(i, 1);
            if (hits >= GOAL) env.win();
          }
          env.progress(hits, GOAL);
        },
        render() {
          art.night(ctx, env.w, env.h, env.t, 0.86);
          forts.forEach((f, i) => {
            const [x, y] = fortPos(i);
            const s = env.u * 16;
            if (f.up > 0) art.snowman(ctx, x, y - s * 0.1 + (1 - f.up) * s, s * 0.9, { eyes: true, nose: true, hat: true, buttons: false });
            if (f.hit > 0) { ctx.fillStyle = `rgba(255,255,255,${f.hit})`; ctx.beginPath(); ctx.arc(x, y - s * 0.6, s * 0.5 * (1.5 - f.hit), 0, TAU); ctx.fill(); }
            // snow wall
            ctx.fillStyle = '#eef4fc';
            art.rr(ctx, x - s * 0.75, y - s * 0.2, s * 1.5, s * 0.5, s * 0.2); ctx.fill();
            ctx.strokeStyle = 'rgba(120,150,190,0.5)'; ctx.lineWidth = 2; ctx.stroke();
          });
          const cx = env.w / 2, cy = env.h * 0.97;
          for (const b of balls) {
            const x = cx + (b.x - cx) * b.t, y = cy - env.u * 12 + (b.y - cy + env.u * 12) * b.t - Math.sin(b.t * Math.PI) * 60;
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, env.u * 2.2, 0, TAU); ctx.fill();
          }
          env.drawCat(balls.length ? 'jump' : 'idle', cx, cy, env.u * 18);
        },
        down(x, y) {
          for (let i = 0; i < forts.length; i++) {
            const f = forts[i];
            if (f.up < 0.5 || f.target) continue;
            const [fx, fy] = fortPos(i);
            const s = env.u * 16;
            if (Math.hypot(x - fx, y - (fy - s * 0.75)) < s * 0.75) {
              // keep him up until the snowball arrives
              f.target = true; f.life = Math.max(f.life, 0.4); hits++;
              balls.push({ x: fx, y: fy - s * 0.7, t: 0, fort: i });
              env.sfx.throw();
              return;
            }
          }
        },
      };
    },
  };

  // 6 · Jingle Bells: repeat the 4-note melody; one wrong bell = fail
  XM.games[6] = {
    icon: '🔔', time: 9,
    make(env) {
      const { ctx, art } = env;
      const NOTES = [523, 659, 784];
      const COLORS = ['#e63946', '#ffc93c', '#2fb35a'];
      const LENGTHS = [4];
      let round = 0;
      let seq = [];
      let phase = 'wait';      // wait | show | input
      let phaseT = 0.3;
      let showI = 0, inputI = 0;
      const swing = [0, 0, 0];
      const newSeq = () => { seq = []; for (let i = 0; i < LENGTHS[round]; i++) seq.push(Math.floor(Math.random() * 3)); };
      newSeq();
      const bellPos = (i) => [env.w * (0.25 + i * 0.25), env.h * 0.45];
      function ring(i) { swing[i] = 1; env.sfx.note(NOTES[i]); }
      const cat = env.hopper(() => [env.w / 2, env.h * 0.93], { size: () => env.u * 16, silent: true });
      return {
        update(dt) {
          cat.update(dt);
          for (let i = 0; i < 3; i++) swing[i] = Math.max(0, swing[i] - dt * 1.6);
          phaseT -= dt;
          if (phase === 'wait' && phaseT <= 0) { phase = 'show'; showI = 0; phaseT = 0.2; }
          if (phase === 'show' && phaseT <= 0) {
            if (showI < seq.length) { ring(seq[showI]); showI++; phaseT = 0.5; }
            else { phase = 'input'; inputI = 0; }
          }
          env.info(phase === 'input' ? env.tr('xm.yourTurn') + ' · ' + inputI + ' / ' + seq.length : phase === 'done' ? '' : env.tr('xm.listen'));
        },
        render() {
          art.room(ctx, env.w, env.h, env.t, 0.86);
          // ribbon the bells hang from
          ctx.strokeStyle = '#d62839'; ctx.lineWidth = 6;
          ctx.beginPath(); ctx.moveTo(env.w * 0.1, env.h * 0.28); ctx.quadraticCurveTo(env.w * 0.5, env.h * 0.34, env.w * 0.9, env.h * 0.28); ctx.stroke();
          for (let i = 0; i < 3; i++) {
            const [x, y] = bellPos(i);
            const s = Math.min(env.u * 20, env.w * 0.2);
            const rot = Math.sin(env.t * 18) * 0.35 * swing[i];
            ctx.strokeStyle = '#7a5a2a'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(x, env.h * 0.3); ctx.lineTo(x, y - s * 0.5); ctx.stroke();
            if (swing[i] > 0) {
              const g = ctx.createRadialGradient(x, y, 4, x, y, s * 1.3);
              g.addColorStop(0, COLORS[i] + 'aa'); g.addColorStop(1, COLORS[i] + '00');
              ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s * 1.3, 0, TAU); ctx.fill();
            }
            art.bell(ctx, x, y, s, rot, COLORS[i]);
          }
          cat.draw();
        },
        down(x, y) {
          if (phase !== 'input') return;
          for (let i = 0; i < 3; i++) {
            const [bx, by] = bellPos(i);
            if (Math.hypot(x - bx, y - by) > Math.min(env.u * 16, env.w * 0.14)) continue;
            ring(i);
            cat.jumpTo(bx, by + Math.min(env.u * 20, env.w * 0.2) * 0.35, { body: true, wait: 0.05, dur: 0.22 });
            if (i !== seq[inputI]) { phase = 'done'; env.shake(4); env.fail(); return; }
            inputI++;
            if (inputI >= seq.length) {
              env.sparkle(env.w / 2, env.h * 0.4, '#ffe066');
              round++;
              if (round >= LENGTHS.length) env.win();
              else { newSeq(); phase = 'wait'; phaseT = 1.1; env.say(env.tr('xm.great'), '#9be879'); }
            }
            return;
          }
        },
      };
    },
  };
})();
