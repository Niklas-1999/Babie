// Advent calendar minigames 19-24
(() => {
  'use strict';
  const XM = (window.XM = window.XM || { games: {} });
  const TAU = Math.PI * 2;

  // 19 · Bell Rhythm: tap when the swinging bell passes the glowing middle (6 times)
  // (microgame: 4 good taps; a tap at the wrong moment = fail)
  XM.games[19] = {
    icon: '🎵', time: 8,
    make(env) {
      const { ctx, art } = env;
      const GOAL = 4, AMP = 0.85;
      let hits = 0, phase = 0, lastPass = -1, flash = 0;
      const speed = () => 2.0 + hits * 0.4;
      const pivot = () => [env.w / 2, env.top + 30];
      const len = () => Math.min(env.h * 0.42, env.w * 0.75);
      const cat = env.hopper(() => [env.w * 0.16, env.h * 0.95], { size: () => env.u * 15, silent: true });
      const bellAt = () => { const [px, py] = pivot(), a = Math.sin(phase) * AMP, L = len(); return [px + Math.sin(a) * L, py + Math.cos(a) * L + env.u * 6]; };
      return {
        update(dt) { cat.update(dt); phase += speed() * dt; flash = Math.max(0, flash - dt * 2); env.progress(hits, GOAL); },
        render() {
          art.room(ctx, env.w, env.h, env.t, 0.88);
          const [px, py] = pivot(), L = len();
          const a = Math.sin(phase) * AMP;
          // target zone at the bottom of the swing
          const zone = 0.2;
          ctx.strokeStyle = `rgba(255,230,120,${0.35 + flash * 0.5})`; ctx.lineWidth = env.u * 7; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(px, py, L, Math.PI / 2 - zone, Math.PI / 2 + zone); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(px, py, L, Math.PI / 2 - AMP, Math.PI / 2 + AMP); ctx.stroke();
          const bx = px + Math.sin(a) * L, by = py + Math.cos(a) * L;
          ctx.strokeStyle = '#7a5a2a'; ctx.lineWidth = 4; ctx.lineCap = 'butt';
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(bx, by); ctx.stroke();
          ctx.fillStyle = '#c9a227'; ctx.beginPath(); ctx.arc(px, py, 7, 0, TAU); ctx.fill();
          art.bell(ctx, bx, by + env.u * 6, env.u * 15, -a, '#ffc93c');
          cat.draw();
        },
        down() {
          const [bx, by] = bellAt();
          cat.jumpTo(bx, by, { body: true, wait: 0.05, dur: 0.2 });
          const a = Math.sin(phase) * AMP;
          const pass = Math.round(phase / Math.PI);
          if (Math.abs(a) < 0.2 && pass !== lastPass) {
            lastPass = pass; hits++; flash = 1;
            env.sfx.note(784 + hits * 60);
            const [px, py] = pivot();
            env.sparkle(px, py + len() + env.u * 6, '#ffe066');
            if (hits >= GOAL) env.win();
          } else { env.sfx.rattle(); env.shake(3); env.fail(); }
        },
        key(code) { if (code === 'Space') { this.down(); return true; } return false; },
      };
    },
  };

  // 20 · Icicle Dodge: dodge the falling icicles for 15 seconds
  // (microgame: survive until the fuse burns down; one icicle = fail)
  XM.games[20] = {
    icon: '🧊', snow: true, time: 7, survive: true,
    make(env) {
      const { ctx, art, rand } = env;
      let inv = 0, spawnT = 0.5, ices = [];
      const cat = env.walker(env.h * 0.92);
      const eave = () => env.top + 34;
      return {
        update(dt) {
          cat.y = env.h * 0.92;
          cat.update(dt);
          inv = Math.max(0, inv - dt);
          spawnT -= dt;
          if (spawnT <= 0) {
            spawnT = rand(0.13, 0.24);
            const near = Math.random() < 0.3;
            ices.push({ x: near ? cat.x + rand(-40, 40) : rand(20, env.w - 20), y: eave(), vy: 120, warn: 0.55, len: env.u * rand(8, 12) });
          }
          const ch = env.u * 18;
          for (const ic of ices) {
            if (ic.warn > 0) { ic.warn -= dt; continue; }
            ic.vy += 2300 * dt; ic.y += ic.vy * dt;
            if (!ic.hit && inv <= 0 && Math.abs(ic.x - cat.x) < ch * 0.4 && ic.y + ic.len > cat.y - ch * 0.8 && ic.y < cat.y) {
              ic.hit = true; inv = 1.1; env.shake(6);
              env.burst(ic.x, ic.y + ic.len, 10, '#bfe9ff', 160);
              env.fail(); return;
            }
          }
          ices = ices.filter((ic) => !ic.hit && ic.y < env.h + 20);
          env.info('');
        },
        render() {
          art.night(ctx, env.w, env.h, env.t, 0.92);
          // roof edge with snow
          const ey = eave();
          ctx.fillStyle = '#4a2b3a'; ctx.fillRect(0, ey - 26, env.w, 26);
          ctx.fillStyle = '#f4f7fb'; ctx.fillRect(0, ey - 30, env.w, 8);
          for (let x = 12; x < env.w; x += 28) art.icicle(ctx, x, ey, env.u * 3);
          for (const ic of ices) {
            const dx = ic.warn > 0 ? Math.sin(env.t * 50) * 2 : 0;
            art.icicle(ctx, ic.x + dx, ic.y, ic.len);
          }
          const blink = inv > 0 && Math.floor(inv * 12) % 2 === 0;
          if (!blink) cat.draw(env.u * 18);
        },
        down(x) { cat.target = x; },
        move(x) { cat.target = x; },
        up() { cat.target = null; },
        debug: () => ({ ices, cat: { x: cat.x, y: cat.y }, ch: env.u * 18 }),
      };
    },
  };

  // 21 · Cocoa Pour: hold to let the cat tip the pot, let go when the cocoa is in the green band (3 mugs)
  // (microgame: 2 mugs; spilling or stopping below the green band = fail)
  XM.games[21] = {
    icon: '☕', time: 10,
    make(env) {
      const { ctx, art } = env;
      const GOAL = 2, LOW = 0.7, HIGH = 0.88;
      let mugs = 0, fill = 0, pouring = false, spill = 0, done = 0, tilt = 0, push = 0, pressFill = 0;
      const mug = () => { const ms = Math.min(env.u * 34, env.w * 0.42); return [env.w / 2, env.h * 0.8 - ms * 0.52, ms]; };
      // the pot sits on a shelf, top left of the mug; it tips over its bottom right corner
      const pot = () => { const [mx, , ms] = mug(); return { x: mx - ms * 0.6, y: env.top + ms * 0.45, s: ms }; };
      const catH = () => env.u * 15;
      const spoutTip = () => {
        const P = pot(), s = P.s;
        const px = P.x + s * 0.25, py = P.y + s * 0.25;          // pivot
        const dx = s * 0.25, dy = -s * 0.5;                     // tip relative to pivot
        const c = Math.cos(tilt), sn = Math.sin(tilt);
        return [px + dx * c - dy * sn, py + dx * sn + dy * c];
      };
      const flowing = () => pouring && done <= 0 && tilt > 0.45;
      return {
        update(dt) {
          spill = Math.max(0, spill - dt);
          done = Math.max(0, done - dt);
          const want = pouring && done <= 0 ? 0.8 : 0;
          tilt += (want - tilt) * Math.min(1, dt * 12);
          push += ((pouring && done <= 0 ? 1 : 0) - push) * Math.min(1, dt * 16);
          if (flowing()) {
            fill += (0.38 + mugs * 0.06) * dt;
            if (fill > 1.02) { pouring = false; spill = 0.8; env.sfx.splash(); env.fail(); }
          }
          env.progress(mugs, GOAL);
        },
        render() {
          const fy = art.room(ctx, env.w, env.h, env.t, 0.8);
          ctx.fillStyle = '#8a5a2b'; ctx.fillRect(0, fy - 4, env.w, 10);
          const [mx, my, ms] = mug();
          const P = pot(), shelfY = P.y + ms * 0.25;
          // shelf with brackets
          const shelfR = P.x + ms * 0.32;
          ctx.fillStyle = '#5a3418';
          for (const bx of [shelfR * 0.25, shelfR * 0.75]) { ctx.beginPath(); ctx.moveTo(bx - 4, shelfY); ctx.lineTo(bx + 4, shelfY); ctx.lineTo(bx - 4, shelfY + ms * 0.18); ctx.closePath(); ctx.fill(); }
          ctx.fillStyle = '#8a5a2b'; art.rr(ctx, -10, shelfY, shelfR + 10, 9, 3); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(0, shelfY, shelfR, 2);
          // the cat pushes the pot over
          const h = catH();
          const cx = P.x - ms * 0.35 - h * 0.62 + push * h * 0.22;
          if (push > 0.3) env.drawCat('jump', cx, shelfY + 1, h, { rot: 0.18 * push });
          else env.drawCat('idle', cx, shelfY + 1, h);
          // pot
          ctx.save(); ctx.translate(P.x + ms * 0.25, P.y + ms * 0.25); ctx.rotate(tilt); ctx.translate(-ms * 0.25, -ms * 0.25);
          ctx.fillStyle = '#b8bcc6'; art.rr(ctx, -ms * 0.35, -ms * 0.25, ms * 0.6, ms * 0.5, 10); ctx.fill();
          ctx.fillStyle = '#8f949f'; ctx.beginPath(); ctx.moveTo(ms * 0.25, -ms * 0.15); ctx.lineTo(ms * 0.5, -ms * 0.25); ctx.lineTo(ms * 0.25, 0); ctx.fill();
          ctx.strokeStyle = '#8f949f'; ctx.lineWidth = ms * 0.05;
          ctx.beginPath(); ctx.arc(-ms * 0.35, 0, ms * 0.12, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-ms * 0.28, -ms * 0.2, ms * 0.08, ms * 0.36);
          ctx.restore();
          if (flowing()) {
            const [tx, ty] = spoutTip();
            ctx.strokeStyle = '#5a321e'; ctx.lineWidth = env.u * 2.2; ctx.lineCap = 'round';
            const ex = Math.max(mx - ms * 0.3, Math.min(mx + ms * 0.3, tx + ms * 0.04)), ey = my - ms * 0.3;
            ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx + ms * 0.06, ty + (ey - ty) * 0.25, ex, ey); ctx.stroke();
          }
          art.mug(ctx, mx, my, ms, fill);
          // gauge on the left of the mug (the handle is on the right)
          const top = my - ms * 0.38, bottom = my + ms * 0.42;
          const y1 = bottom - (bottom - top) * HIGH, y2 = bottom - (bottom - top) * LOW;
          const gx = mx - ms * 0.62 - 14, gw = 14;
          ctx.fillStyle = 'rgba(20,10,10,0.35)'; art.rr(ctx, gx - 3, top - 3, gw + 6, bottom - top + 6, 7); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.55)'; art.rr(ctx, gx, top, gw, bottom - top, 5); ctx.fill();
          ctx.fillStyle = 'rgba(90,210,120,0.95)'; ctx.fillRect(gx, y1, gw, y2 - y1);
          // arrow at the current level
          const ly = bottom - (bottom - top) * Math.min(1.05, fill);
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(gx - 3, ly); ctx.lineTo(gx - 13, ly - 7); ctx.lineTo(gx - 13, ly + 7); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = '#5a321e'; ctx.lineWidth = 2; ctx.stroke();
          if (done > 0) for (let i = 0; i < 4; i++) { ctx.fillStyle = '#fff'; art.rr(ctx, mx - ms * 0.25 + i * ms * 0.14, top - 4 - (i % 2) * 6, ms * 0.12, ms * 0.1, 4); ctx.fill(); }
          if (spill > 0) { ctx.fillStyle = `rgba(90,50,30,${spill})`; ctx.beginPath(); ctx.ellipse(mx, fy + 4, ms * 0.8, 8, 0, 0, TAU); ctx.fill(); }
        },
        down() { if (done <= 0) { pouring = true; pressFill = fill; env.sfx.hop(); setTimeout(() => { if (pouring) env.sfx.splash(); }, 120); } },
        up() {
          if (!pouring) return;
          pouring = false;
          if (fill - pressFill < 0.03) return;    // let go before anything came out: no harm done
          if (fill >= LOW && fill <= HIGH) {
            mugs++; done = 1; env.sfx.note(659 + mugs * 110);
            const [mx, my, ms] = mug();
            env.sparkle(mx, my - ms * 0.4, '#ffe0b0');
            if (mugs >= GOAL) env.win(); else setTimeout(() => { fill = 0; }, 700);
          } else if (fill < LOW) { env.text(env.w / 2, env.h * 0.4, env.tr('xm.tooLittle'), '#ffe0b0'); env.fail(); }
          else { env.text(env.w / 2, env.h * 0.4, env.tr('xm.tooMuch'), '#ffe0b0'); env.fail(); }
        },
      };
    },
  };

  // 22 · Star Connect: tap the dots 1 to 10 in order to draw a star
  XM.games[22] = {
    icon: '⭐', time: 8,
    make(env) {
      const { ctx, art } = env;
      let next = 0, reached = 0, bad = -1, badT = 0, glow = 0, winT = -1;
      const pts = () => {
        const cx = env.w / 2, cy = env.h * 0.52, R = Math.min(env.w * 0.4, (env.h - env.top - 80) * 0.42);
        const out = [];
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + i * Math.PI / 5;
          const r = i % 2 ? R * 0.42 : R;
          out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
        }
        return out;
      };
      const cat = env.hopper(() => [env.w * 0.85, env.h * 0.97], { size: () => env.u * 12 });
      return {
        update(dt) { cat.update(dt); if (winT > 0) { winT -= dt; if (winT <= 0) env.win(); } badT = Math.max(0, badT - dt); if (reached >= 10) glow = Math.min(1, glow + dt * 2); env.progress(reached, 10); },
        render() {
          art.night(ctx, env.w, env.h, env.t, 0.95);
          const P = pts();
          if (reached >= 10) {
            ctx.beginPath(); P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
            ctx.fillStyle = `rgba(255,224,102,${glow})`; ctx.fill();
          }
          ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.beginPath();
          for (let i = 0; i < reached; i++) (i ? ctx.lineTo(P[i][0], P[i][1]) : ctx.moveTo(P[i][0], P[i][1]));
          // the cat draws the line while it hops to the next dot
          if (reached > 0 && reached < 10 && cat.busy) {
            const a = P[reached - 1], b = P[reached], u = cat.u;
            ctx.lineTo(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u);
          }
          if (reached >= 10) ctx.closePath();
          ctx.stroke();
          cat.draw();
          P.forEach(([x, y], i) => {
            const isNext = i === next;
            const dx = i === bad && badT > 0 ? Math.sin(badT * 40) * 5 : 0;
            const r = env.u * (isNext ? 5.5 + Math.sin(env.t * 6) * 0.8 : 4.5);
            ctx.fillStyle = i < next ? '#ffe066' : isNext ? '#ffffff' : 'rgba(255,255,255,0.7)';
            ctx.beginPath(); ctx.arc(x + dx, y, r, 0, TAU); ctx.fill();
            ctx.fillStyle = '#1d3561'; ctx.font = `700 ${Math.round(r * 1.1)}px Fredoka, sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1), x + dx, y + 1);
          });
        },
        down(x, y) {
          if (next >= 10) return;
          const P = pts();
          for (let i = 0; i < 10; i++) {
            if (Math.hypot(x - P[i][0], y - P[i][1]) > Math.max(env.u * 8, 26)) continue;
            if (i === next) {
              next++;
              cat.jumpTo(P[i][0], P[i][1] + env.u * 3, { then: 'stay', onLand: () => {
                reached = i + 1;
                const Q = pts();
                env.sfx.note(440 * Math.pow(2, reached / 8)); env.sparkle(Q[i][0], Q[i][1], '#ffe066');
                if (reached >= 10) winT = 0.5;
              } });
            } else if (i > next) { bad = i; badT = 0.4; env.sfx.rattle(); env.fail(); }
            return;
          }
        },
      };
    },
  };

  // 23 · Gift Sorting: red gifts into the left sack, green gifts into the right one (8). Wrong sack = fail.
  // The cat waits in the middle, the gift lands on its back and it hops over to the sack with it.
  XM.games[23] = {
    icon: '🎀', time: 8,
    make(env) {
      const { ctx, art } = env;
      const GOAL = 8;
      let sorted = 0, gift = null, held = null, flying = [], wrongT = 0;
      const floor = () => env.h * 0.86;
      const catH = () => Math.min(env.u * 18, env.h * 0.16);
      const gs = () => Math.min(env.u * 14, env.w * 0.2);
      const cat = env.hopper(() => [env.w / 2, floor() + 2], { size: catH, homePose: 'idle', speed: 0.8 });
      const restY = () => floor() - catH() * 0.95 - gs() * 0.4;
      // where a carried gift rides: on the cat's back
      const onBack = () => [cat.x - cat.facing * catH() * 0.08, cat.y - catH() * 0.95 - gs() * 0.4];
      function next() { gift = { red: Math.random() < 0.5, y: env.top - 30 }; }
      next();
      const sackPos = (side) => { const s = Math.min(env.u * 26, env.w * 0.3); return [side < 0 ? env.w * 0.17 : env.w * 0.83, floor() - s * 0.5, s]; };
      function send(side) {
        if (!gift || gift.y < restY() - 2 || wrongT > 0) return;
        const ok = (side < 0) === gift.red;
        if (!ok) { wrongT = 0.35; env.shake(3); env.fail(); return; }
        const g = gift;
        gift = null; held = g;
        sorted++;
        const n = sorted;
        const [sx, sy, ss] = sackPos(side);
        cat.jumpTo(sx, sy - ss * 0.3, { wait: 0.04, onLand: () => {
          held = null;
          const [bx, by] = onBack();
          const [tx, ty] = sackPos(side);
          flying.push({ red: g.red, x: bx, y: by, tx, ty: ty - ss * 0.1, t: 0 });
          env.sfx.pick();
          if (n >= GOAL) env.win();
        } });
        if (sorted < GOAL) next();
      }
      let swipe = null;
      return {
        update(dt) {
          cat.update(dt);
          wrongT = Math.max(0, wrongT - dt);
          if (gift) gift.y = Math.min(restY(), gift.y + 2600 * dt);
          for (const f of flying) f.t += dt / 0.14;
          flying = flying.filter((f) => { if (f.t >= 1) { env.sparkle(f.tx, f.ty, f.red ? '#ff6b6b' : '#7ee07e'); return false; } return true; });
          env.progress(sorted, GOAL);
        },
        render() {
          art.room(ctx, env.w, env.h, env.t, 0.86);
          for (const side of [-1, 1]) {
            const [x, y, s] = sackPos(side);
            art.sack(ctx, x, y, s);
            ctx.fillStyle = side < 0 ? '#d62839' : '#2f9e4f';
            ctx.beginPath(); ctx.arc(x, y + s * 0.1, s * 0.16, 0, TAU); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.round(s * 0.2)}px Fredoka, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(side < 0 ? '←' : '→', x, y + s * 0.11);
          }
          const G = gs();
          for (const f of flying) {
            const x = f.x + (f.tx - f.x) * f.t, y = f.y + (f.ty - f.y) * f.t;
            art.gift(ctx, x, y, G * (1 - f.t * 0.5), G * 0.85 * (1 - f.t * 0.5), f.red ? '#d62839' : '#2f9e4f', '#ffd23f');
          }
          cat.draw();
          if (held) { const [x, y] = onBack(); art.gift(ctx, x, y, G, G * 0.85, held.red ? '#d62839' : '#2f9e4f', '#ffd23f'); }
          if (gift) {
            const dx = wrongT > 0 ? Math.sin(wrongT * 40) * 8 : 0;
            art.gift(ctx, env.w / 2 + dx, gift.y, G, G * 0.85, gift.red ? '#d62839' : '#2f9e4f', '#ffd23f');
          }
        },
        down(x) { swipe = x; },
        up(x) {
          if (swipe == null) return;
          const dx = x - swipe;
          swipe = null;
          if (Math.abs(dx) > 30) send(Math.sign(dx));
          else send(x < env.w / 2 ? -1 : 1);
        },
        key(code) {
          if (code === 'ArrowLeft' || code === 'KeyA') { send(-1); return true; }
          if (code === 'ArrowRight' || code === 'KeyD') { send(1); return true; }
          return false;
        },
      };
    },
  };

  // 24 · Christmas Eve: catch the presents from Santa's sleigh; each one lights up the big tree
  // (microgame: catch all 6 presents; one hits the ground = fail)
  XM.games[24] = {
    icon: '🎄', snow: true, time: 15,
    make(env) {
      const { ctx, art, rand } = env;
      const GOAL = 6;
      const COLORS = ['#ff5d5d', '#ffd23f', '#5dd39e', '#5db4ff', '#c58bff', '#ff9a3c', '#ff7eb6', '#7de2ff', '#ffffff', '#ffe066'];
      const SPOTS = [[0, 0.22], [-0.45, 0.36], [0.42, 0.4], [-0.1, 0.5], [-0.6, 0.62], [0.55, 0.64], [-0.3, 0.76], [0.25, 0.8], [-0.7, 0.92], [0.7, 0.92]];
      let got = 0, dropped = 0, gifts = [], dropT = 0.6, sleighX = -60, finale = 0;
      const cat = env.walker(env.h * 0.92);
      return {
        update(dt) {
          cat.y = env.h * 0.93;
          cat.update(dt);
          sleighX += 190 * dt;
          if (sleighX > env.w + 80) sleighX = -80;
          dropT -= dt;
          if (dropT <= 0 && dropped < GOAL && sleighX > 20 && sleighX < env.w - 20) {
            dropT = rand(0.6, 0.85); dropped++;
            gifts.push({ x: sleighX, y: env.top + env.u * 10, vy: 40, c: COLORS[gifts.length % COLORS.length] });
          }
          const ch = env.u * 18;
          for (const g of gifts) {
            g.vy += 380 * dt; g.y += g.vy * dt;
            if (!g.got && Math.abs(g.x - cat.x) < ch * 0.6 && g.y > cat.y - ch * 0.9 && g.y < cat.y) {
              g.got = true; got++;
              env.sfx.note(523 * Math.pow(2, got / GOAL)); env.sparkle(g.x, g.y, g.c);
            }
            if (!g.got && !g.lost && g.y > env.h * 0.97) {
              g.lost = true; env.burst(g.x, env.h * 0.97, 12, '#ffffff', 140, { dir: -Math.PI / 2, spread: 1.2 }); env.fail();
            }
          }
          gifts = gifts.filter((g) => !g.got && !g.lost);
          if (got >= GOAL) {
            finale += dt;
            if (Math.random() < dt * 6) {
              const fx = rand(env.w * 0.1, env.w * 0.9), fy = rand(env.top + 20, env.h * 0.4);
              env.burst(fx, fy, 26, COLORS[Math.floor(Math.random() * COLORS.length)], 240, { star: true, grav: 80, life: 1.4 });
              env.sfx.boom();
            }
            if (finale > 1.2) env.win();
          }
          env.progress(got, GOAL);
        },
        render() {
          const gy = art.night(ctx, env.w, env.h, env.t, 0.93);
          const H = Math.min(env.h * 0.6, env.w * 1.1);
          art.tree(ctx, env.w / 2, gy, H);
          const top = gy - H * 0.95, base = gy - H * 0.12, half = H * 0.42;
          SPOTS.forEach(([dx, yf], i) => {
            const x = env.w / 2 + dx * half * yf * 0.9, y = top + yf * (base - top);
            const on = i < got * SPOTS.length / GOAL;
            if (on) {
              const g = ctx.createRadialGradient(x, y, 1, x, y, env.u * 7);
              g.addColorStop(0, COLORS[i] + 'cc'); g.addColorStop(1, COLORS[i] + '00');
              ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, env.u * 7, 0, TAU); ctx.fill();
            }
            art.bauble(ctx, x, y, env.u * 2.4, on ? COLORS[i] : '#5a5f6e', true);
          });
          if (got >= GOAL) {
            const g = ctx.createRadialGradient(env.w / 2, top, 2, env.w / 2, top, env.u * 22);
            g.addColorStop(0, 'rgba(255,230,120,0.9)'); g.addColorStop(1, 'rgba(255,230,120,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(env.w / 2, top, env.u * 22, 0, TAU); ctx.fill();
          }
          art.star(ctx, env.w / 2, top - env.u * 2, env.u * 6, got >= GOAL ? '#ffe066' : '#8a7a4a', Math.sin(env.t) * 0.1);
          // Santa's sleigh crossing the sky
          const sy = env.top + env.u * 8 + Math.sin(env.t * 2) * 5;
          ctx.fillStyle = '#c0302a'; art.rr(ctx, sleighX - env.u * 9, sy - env.u * 3, env.u * 16, env.u * 6, env.u * 2.5); ctx.fill();
          ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sleighX - env.u * 10, sy + env.u * 4); ctx.lineTo(sleighX + env.u * 8, sy + env.u * 4); ctx.stroke();
          ctx.fillStyle = '#7a4a28';
          for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.ellipse(sleighX + env.u * (16 + k * 12), sy, env.u * 5, env.u * 2.5, 0, 0, TAU); ctx.fill(); }
          art.gift(ctx, sleighX - env.u * 2, sy - env.u * 5, env.u * 7, env.u * 5, '#2f9e4f', '#ffd23f');
          for (const g of gifts) art.gift(ctx, g.x, g.y, env.u * 7, env.u * 6, g.c === '#ffffff' ? '#e6e6f0' : g.c, '#d62839');
          cat.draw(env.u * 18);
        },
        down(x) { cat.target = x; },
        move(x) { cat.target = x; },
        up() { cat.target = null; },
      };
    },
  };
})();
