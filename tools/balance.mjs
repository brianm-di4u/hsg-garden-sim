#!/usr/bin/env node
// Balance check: runs the real sim in Node for a full year (or more) with three players and reports
// Garden Rating, money, goals, and real walking/commute metrics.
//   node tools/balance.mjs [--years 1] [--seed 7]
// idle: clocks in and out, does nothing.
// steady: walks the grounds to handle weddings, board orders, and seasonal installs within energy & shift time.
// keen: does everything steady does, buys a Café sandwich when open, and sweeps busy visitor zones.
// No teleporting and no infinite watering can: every trip charges BFS/tile-ground walk time using the sim's
// real walkSpeed() and D.TICKS_PER_MIN, refills the can at real water edges, fetches supplies at Greenhouse /
// Lights Storage, travels to wedding venues before start time, and clocks out by Field Radio after closing
// (or walks back to the Maintenance Barn before closing).
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const sim = await import(pathToFileURL(path.join(here, '../src/js/sim/sim.js')).href);
const D = await import(pathToFileURL(path.join(here, '../src/js/sim/data.js')).href);
const { W, H, G, isPaved, isWater } = await import(pathToFileURL(path.join(here, '../src/js/sim/world.js')).href);
const { findPath } = await import(pathToFileURL(path.join(here, '../src/js/sim/path.js')).href);

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? +args[i + 1] : d; };
const YEARS = arg('years', 1), SEED = arg('seed', 7);

// Fallbacks allow the exact same walking-aware script to benchmark pre-W1-S3-04 code as well as post-W1-S3-04.
const walkSpeed = sim.walkSpeed || ((S, g) => {
  let sp = (4.5 / 60) * (S.energy <= 15 ? 0.7 : 1);
  if (S.tier >= 2 && (g === G.PATH || g === G.ROAD || g === G.PARKING || g === G.GRAVEL || g === G.STONE)) sp *= 1.45;
  return sp;
});
const canRadioClockOut = sim.canRadioClockOut || (() => false);

const ACTION_TICKS = 18; // ~0.3s real-time aim/swing per action, converted to game-min via D.TICKS_PER_MIN
const DIRS = [[0, 1, 'up'], [0, -1, 'down'], [-1, 0, 'right'], [1, 0, 'left']];

const tiles = (obj) => Object.keys(obj).map((k) => k.split(',').map(Number));
const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
function inVisitorZone(gm, x, y) { const z = sim.zoneAt(gm, x, y); return z.visitor && z.id !== 'woods' && z.id !== 'hixson'; }

function buildWaterSpots(gm) {
  const spots = [];
  const seen = new Set();
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (!isWater(sim.ground(gm, x, y))) continue;
      for (const [dx, dy, face] of DIRS) {
        const sx = x + dx, sy = y + dy;
        const k = sx + ',' + sy;
        if (seen.has(k) || sim.blocked(gm, sx, sy)) continue;
        seen.add(k);
        spots.push({ sx, sy, wx: x, wy: y, face });
      }
    }
  }
  return spots;
}

function advanceTicks(S, bot, ticks, isWalk = false) {
  bot.tickAcc += ticks;
  const mins = Math.floor(bot.tickAcc / D.TICKS_PER_MIN);
  if (mins > 0) {
    S.time += mins;
    bot.tickAcc -= mins * D.TICKS_PER_MIN;
    if (isWalk) bot.walkMins += mins;
  }
}

function adjacentSpot(gm, bot, tx, ty) {
  let best = null, bd = 1e9;
  for (const [dx, dy, face] of DIRS) {
    const sx = tx + dx, sy = ty + dy;
    if (sim.blocked(gm, sx, sy)) continue;
    const d = manhattan(bot.x, bot.y, sx, sy);
    if (d < bd) { bd = d; best = { x: sx, y: sy, face }; }
  }
  return best;
}

function quickLocalPath(gm, sx, sy, gx, gy) {
  if (sx === gx && sy === gy) return [];
  // Try an unblocked L-path for short hops (<= 8 tiles) to avoid full-grid BFS overhead.
  const tryOrder = (xFirst) => {
    const out = [];
    let cx = sx, cy = sy;
    const stepX = () => {
      while (cx !== gx) {
        cx += Math.sign(gx - cx);
        if (sim.blocked(gm, cx, cy)) return false;
        out.push({ x: cx, y: cy });
      }
      return true;
    };
    const stepY = () => {
      while (cy !== gy) {
        cy += Math.sign(gy - cy);
        if (sim.blocked(gm, cx, cy)) return false;
        out.push({ x: cx, y: cy });
      }
      return true;
    };
    return (xFirst ? stepX() && stepY() : stepY() && stepX()) ? out : null;
  };
  return tryOrder(true) || tryOrder(false);
}

function walkTo(gm, bot, gx, gy, face = null) {
  const S = gm.S;
  if (bot.x === gx && bot.y === gy) {
    if (face) S.player.face = face;
    return true;
  }
  const dist = manhattan(bot.x, bot.y, gx, gy);
  let path = dist <= 8 ? quickLocalPath(gm, bot.x, bot.y, gx, gy) : null;
  if (!path) {
    const blk = (x, y) => sim.blocked(gm, x, y);
    path = findPath(gm.nav, gm.navVersion, W, H, blk, bot.x, bot.y, gx, gy);
  }
  if (!path) {
    // Fallback Manhattan walk if a temporary obstacle blocked the cached tile.
    const steps = dist;
    const avgSp = walkSpeed(S, G.PATH) * 0.85;
    advanceTicks(S, bot, steps / avgSp, true);
    bot.tiles += steps;
  } else {
    let ticks = 0;
    for (const step of path) {
      const g = sim.ground(gm, step.x, step.y);
      ticks += 1 / walkSpeed(S, g);
      bot.tiles++;
      if (isPaved(g)) bot.pavedTiles++;
    }
    advanceTicks(S, bot, ticks, true);
  }
  bot.x = gx;
  bot.y = gy;
  S.player.x = gx + 0.5;
  S.player.y = gy + 0.9;
  if (face) S.player.face = face;
  return S.time < D.DAY_END;
}

function walkToPlace(gm, bot, placeName) {
  const p = sim.placeOf(gm, placeName);
  return walkTo(gm, bot, p.x, p.y, 'up');
}

function refillCan(gm, bot, waterSpots) {
  const S = gm.S;
  let best = null, bd = 1e9;
  for (const sp of waterSpots) {
    const d = manhattan(bot.x, bot.y, sp.sx, sp.sy);
    if (d < bd) { bd = d; best = sp; }
  }
  if (!best) return false;
  if (!walkTo(gm, bot, best.sx, best.sy, best.face)) return false;
  const idx = S.inv.findIndex((it) => it && it.id === 'can');
  if (idx < 0) return false;
  S.sel = idx;
  sim.useItemAt(gm, best.wx, best.wy);
  advanceTicks(S, bot, ACTION_TICKS);
  gm.events.length = 0;
  bot.refills++;
  return S.can > 0;
}

function restockGreenhouse(gm, bot, needs) {
  const S = gm.S;
  const list = sim.supplyList(gm);
  const want = [];
  for (const e of list) {
    if (needs && !needs(e.id)) continue;
    const have = sim.count(S, e.id);
    if (have < e.max) want.push([e.id, e.max - have]);
  }
  if (!want.length) return false;
  if (!walkToPlace(gm, bot, 'greenhouse')) return false;
  let took = false;
  for (const [id, qty] of want) {
    if (sim.takeSupply(gm, id, qty)) took = true;
  }
  advanceTicks(S, bot, ACTION_TICKS);
  gm.events.length = 0;
  if (took) bot.supplyTrips++;
  return took;
}

function act(gm, bot, item, x, y, waterSpots, shiftLimit) {
  const S = gm.S;
  if (S.energy < 3 || S.time >= shiftLimit) return false;
  if (item === 'can' && S.can <= 0) {
    if (!refillCan(gm, bot, waterSpots) || S.time >= shiftLimit) return false;
  }
  const idx = S.inv.findIndex((it) => it && it.id === item);
  if (idx < 0) return false;
  const spot = adjacentSpot(gm, bot, x, y);
  if (!spot) return false;
  if (!walkTo(gm, bot, spot.x, spot.y, spot.face)) return false;
  if (S.time >= shiftLimit) return false;
  S.sel = idx;
  const r = sim.useItemAt(gm, x, y);
  advanceTicks(S, bot, ACTION_TICKS);
  gm.events.length = 0;
  return !!(r && r.done);
}

function nearestPop(list, bot) {
  let bi = 0, bd = 1e9;
  for (let i = 0; i < list.length; i++) {
    const [x, y] = list[i];
    const d = manhattan(bot.x, bot.y, x, y);
    if (d < bd) { bd = d; bi = i; }
  }
  return list.splice(bi, 1)[0];
}

function checkWeddingDeadline(gm) {
  const S = gm.S, w = S.wedding;
  if (w && !w.checked && S.time >= w.at) {
    w.checked = true;
    if (!w.setup) { S.ys.weddingsMissed++; S.rateBonus -= 6; }
  }
}

function work(gm, keen, waterSpots, totals) {
  const S = gm.S, d = sim.doy(S), h = sim.hours(S);
  const start = sim.placeOf(gm, 'board');
  const bot = { x: start.x, y: start.y, tickAcc: 0, tiles: 0, pavedTiles: 0, walkMins: 0, refills: 0, supplyTrips: 0 };
  const shiftLimit = h.mode === 'lights' ? 1290 : 1200; // stop starting new chores by 9:30 PM (lights) / 8:00 PM (day)

  // Determine what supplies today's board + wedding need and fetch them at Greenhouse once.
  const orderTypes = new Set(S.orders.map((o) => o.type));
  const needsSupply = (id) => {
    if (id === 'kit') return !!(S.wedding && !S.wedding.setup);
    if (id === 'cloth') return S.freezeTonight || orderTypes.has('cover');
    if (id === 'seed') return orderTypes.has('feeders');
    if (id === 'decor') return orderTypes.has('fairy');
    if (id === 'straw') return orderTypes.has('mulch');
    if (id === 'annuals') return orderTypes.has('plantAnnuals');
    if (id.startsWith('bulb:')) return orderTypes.has('plantBulbs') || D.inEvent('tulipPlanting', d);
    return false;
  };
  restockGreenhouse(gm, bot, needsSupply);

  // 1) Timed wedding setup first so we travel to the venue well before start time.
  if (S.wedding && !S.wedding.setup && sim.count(S, 'kit')) {
    const venue = gm.world.fixed.find((f) => f.t === 'venue' && f.k === S.wedding.venue);
    if (venue) {
      const spot = adjacentSpot(gm, bot, venue.x, venue.y);
      if (spot && walkTo(gm, bot, spot.x, spot.y, spot.face)) {
        checkWeddingDeadline(gm);
        sim.interactAt(gm, venue.x, venue.y);
        advanceTicks(S, bot, ACTION_TICKS);
        gm.events.length = 0;
      }
    }
  }

  // Helper to run an item across candidate tiles in nearest-neighbor order.
  const runNearest = (item, coords, limit, stopAt = shiftLimit) => {
    const pool = coords.slice();
    let done = 0;
    while (pool.length && done < limit && S.energy >= 3 && S.time < stopAt) {
      const [x, y] = nearestPop(pool, bot);
      if (act(gm, bot, item, x, y, waterSpots, stopAt)) done++;
      checkWeddingDeadline(gm);
    }
    return done;
  };

  // Helper for Holiday Lights / Fall display installation with real Lights Storage round-trips.
  const installShow = (show, maxPieces, stopAt) => {
    let placed = 0;
    while (placed < maxPieces && S.energy >= 4 && S.time < stopAt) {
      const remaining = gm.world.markers.filter((m) => m.show === show && !S.disp[m.id] && sim.canInstall(S, m.show, d));
      if (!remaining.length) break;
      const needCarry = remaining.some((m) => !m.wrap && !sim.count(S, m.item));
      if (needCarry) {
        if (!walkToPlace(gm, bot, 'storage')) break;
        const took = sim.storageTake(gm);
        advanceTicks(S, bot, ACTION_TICKS);
        gm.events.length = 0;
        if (took > 0) bot.supplyTrips++;
      }
      const workable = gm.world.markers
        .filter((m) => m.show === show && !S.disp[m.id] && sim.canInstall(S, m.show, d) && (m.wrap || sim.count(S, m.item)))
        .map((m) => [m.x, m.y, m]);
      if (!workable.length) break;
      while (workable.length && placed < maxPieces && S.energy >= 4 && S.time < stopAt) {
        let bi = 0, bd = 1e9;
        for (let i = 0; i < workable.length; i++) {
          const dist = manhattan(bot.x, bot.y, workable[i][0], workable[i][1]);
          if (dist < bd) { bd = dist; bi = i; }
        }
        const [, , m] = workable.splice(bi, 1)[0];
        const ok = m.wrap
          ? act(gm, bot, 'reel', m.x, m.y, waterSpots, stopAt)
          : act(gm, bot, m.item, m.x, m.y, waterSpots, stopAt);
        if (!ok) continue;
        placed++;
        // Test (and repair if dead strand) immediately while standing at the marker.
        if (S.disp[m.id] && S.disp[m.id].st === 'set' && S.energy >= 2 && S.time < stopAt) {
          act(gm, bot, 'reel', m.x, m.y, waterSpots, stopAt);
          if (S.disp[m.id] && S.disp[m.id].st === 'dark' && S.energy >= 2 && S.time < stopAt) {
            act(gm, bot, 'reel', m.x, m.y, waterSpots, stopAt);
          }
        }
      }
    }
    // Return leftover display pieces to storage if carrying any and time allows.
    const hasDisp = S.inv.some((it) => it && D.ITEMS[it.id] && D.ITEMS[it.id].kind === 'display');
    if (hasDisp && S.time < stopAt && walkToPlace(gm, bot, 'storage')) {
      sim.storageReturn(gm);
      advanceTicks(S, bot, ACTION_TICKS);
      gm.events.length = 0;
    }
  };

  // Prioritize urgent orders (cover, install on fa 26, plantBulbs) then remaining board orders.
  const prio = (o) => (o.type === 'cover' ? 0 : o.type === 'install' ? 1 : o.type === 'plantBulbs' ? 2 : o.type === 'repair' ? 3 : 4);
  const ordered = S.orders.slice().sort((a, b) => prio(a) - prio(b));

  for (const o of ordered) {
    if (o.done || S.energy < 3 || S.time >= shiftLimit) continue;
    let left = o.n - o.prog;
    const zoneOk = (x, y) => !o.zone || sim.zoneAt(gm, x, y).id === o.zone;
    switch (o.type) {
      case 'litter': runNearest('grabber', tiles(S.litter).filter(([x, y]) => zoneOk(x, y)), left); break;
      case 'weed': runNearest('trowel', tiles(S.weeds).filter(([x, y]) => zoneOk(x, y)), left); break;
      case 'rake': case 'koi': case 'track': {
        const list = tiles(S.leaves).filter(([x, y]) => {
          if (o.type === 'koi') return sim.ground(gm, x, y) === G.POND;
          if (o.type === 'track') return sim.ground(gm, x, y) === G.RAIL;
          return zoneOk(x, y);
        });
        runNearest('rake', list, left);
        break;
      }
      case 'mow': runNearest('mower', tiles(S.grass).filter(([x, y]) => zoneOk(x, y)), left); break;
      case 'mulch': {
        const beds = gm.bedTiles.map((k) => k.split(',').map(Number)).filter(([x, y]) => zoneOk(x, y) && S.day - (S.mulch[x + ',' + y] ?? -999) > 60);
        if (sim.count(S, 'straw') < left) restockGreenhouse(gm, bot, (id) => id === 'straw');
        runNearest('straw', beds, left);
        break;
      }
      case 'water': case 'bonsai': {
        const list = [];
        for (const [k, v] of Object.entries(S.objs)) {
          if (v.t !== 'plant' || !D.PLANTS[v.k].thirsty || S.watered[k]) continue;
          if (o.type === 'bonsai' && v.k !== 'bonsai') continue;
          if (o.type === 'water' && v.k === 'bonsai') continue;
          const [x, y] = k.split(',').map(Number);
          if (zoneOk(x, y)) list.push([x, y]);
        }
        if (o.type === 'water') {
          for (const [k, b] of Object.entries(S.beds)) {
            if (b.p !== 'annual' || S.watered[k]) continue;
            const [x, y] = k.split(',').map(Number);
            if (zoneOk(x, y)) list.push([x, y]);
          }
        }
        runNearest('can', list, left);
        break;
      }
      case 'prune': {
        const list = Object.entries(S.objs)
          .filter(([, v]) => sim.needsPrune(v, d, sim.yearNo(S)))
          .map(([k]) => k.split(',').map(Number))
          .filter(([x, y]) => zoneOk(x, y));
        runNearest('pruners', list, left);
        break;
      }
      case 'debris': case 'invasive': {
        const targets = Object.entries(S.objs)
          .filter(([, v]) => (o.type === 'debris' ? v.t === 'limb' : v.k === 'privet'))
          .map(([k]) => k.split(',').map(Number))
          .filter(([x, y]) => zoneOk(x, y));
        while (targets.length && left > 0 && S.energy >= 3 && S.time < shiftLimit) {
          const [x, y] = nearestPop(targets, bot);
          while (S.objs[x + ',' + y] && S.energy >= 3 && S.time < shiftLimit) {
            if (!act(gm, bot, 'saw', x, y, waterSpots, shiftLimit)) break;
          }
          if (!S.objs[x + ',' + y]) left--;
        }
        break;
      }
      case 'plantBulbs': {
        const empty = gm.tulipTiles.filter((k) => !S.beds[k]).map((k) => k.split(',').map(Number));
        // Plant at least the order (and extra if energy/time allow during the 9-day January window).
        const targetN = Math.min(empty.length, Math.max(left, 20));
        let planted = 0;
        while (empty.length && planted < targetN && S.energy >= 3 && S.time < shiftLimit) {
          const [x, y] = nearestPop(empty, bot);
          const k = x + ',' + y;
          const c = sim.tulipDesign(gm.bedMap[k], x, y, sim.yearNo(S));
          if (!sim.count(S, 'bulb:' + c)) restockGreenhouse(gm, bot, (id) => id.startsWith('bulb:'));
          if (!sim.count(S, 'bulb:' + c)) break;
          if (act(gm, bot, 'bulb:' + c, x, y, waterSpots, shiftLimit)) planted++;
        }
        break;
      }
      case 'pullBulbs': case 'pullAnnuals': runNearest('trowel', tiles(S.beds), left); break;
      case 'plantAnnuals': {
        const empty = gm.tulipTiles.filter((k) => !S.beds[k]).map((k) => k.split(',').map(Number));
        if (sim.count(S, 'annuals') < left) restockGreenhouse(gm, bot, (id) => id === 'annuals');
        runNearest('annuals', empty, left);
        break;
      }
      case 'cover': {
        // 1 frost cloth covers 1 entire contiguous TULIP_BEDS bed (W1-S3-02).
        const bedReps = [];
        for (const bed of gm.world.beds) {
          const t = bed.tiles.find(([x, y]) => {
            const k = x + ',' + y;
            return S.beds[k] && S.beds[k].p === 'tulip' && !S.covered[k];
          });
          if (t) bedReps.push(t);
        }
        runNearest('cloth', bedReps, left);
        break;
      }
      case 'install': {
        const show = sim.phase('fall', d) === 'install' ? 'fall' : 'hl';
        const stopAt = show === 'hl' && d === D.yd('fa', 26) ? Math.min(shiftLimit, 1015) : shiftLimit;
        const wantN = show === 'hl' && d === D.yd('fa', 26) ? 10 : Math.max(left, 3);
        installShow(show, wantN, stopAt);
        break;
      }
      case 'test': case 'repair': case 'strike': {
        const list = gm.world.markers
          .filter((m) => {
            const st = S.disp[m.id];
            if (!st) return false;
            if (o.type === 'test') return st.st === 'set';
            if (o.type === 'repair') return st.st === 'dark';
            return sim.phase(m.show, d) === 'strike';
          })
          .map((m) => [m.x, m.y]);
        runNearest('reel', list, left);
        if (o.type === 'strike') {
          const hasDisp = S.inv.some((it) => it && D.ITEMS[it.id] && D.ITEMS[it.id].kind === 'display');
          if (hasDisp && S.time < shiftLimit && walkToPlace(gm, bot, 'storage')) {
            sim.storageReturn(gm);
            advanceTicks(S, bot, ACTION_TICKS);
            gm.events.length = 0;
          }
        }
        break;
      }
      case 'feeders': {
        const list = gm.feeders
          .filter((f) => !(S.feederFilled && S.feederFilled[f.x + ',' + f.y] === S.day))
          .map((f) => [f.x, f.y]);
        while (list.length && sim.count(S, 'seed') && S.time < shiftLimit) {
          const [fx, fy] = nearestPop(list, bot);
          const spot = adjacentSpot(gm, bot, fx, fy);
          if (!spot || !walkTo(gm, bot, spot.x, spot.y, spot.face)) break;
          sim.interactAt(gm, fx, fy);
          advanceTicks(S, bot, ACTION_TICKS);
          gm.events.length = 0;
        }
        break;
      }
      case 'fairy': {
        const f = gm.world.fixed.find((x) => x.t === 'fairy');
        if (f && sim.count(S, 'decor')) {
          const spot = adjacentSpot(gm, bot, f.x, f.y);
          if (spot && walkTo(gm, bot, spot.x, spot.y, spot.face)) {
            sim.interactAt(gm, f.x, f.y);
            advanceTicks(S, bot, ACTION_TICKS);
            gm.events.length = 0;
          }
        }
        break;
      }
    }
    gm.events.length = 0;
  }

  // Repair/test any remaining Holiday Lights faults/untested pieces while on the grounds.
  const fixable = gm.world.markers
    .filter((m) => { const st = S.disp[m.id]; return st && (st.st === 'dark' || st.st === 'set'); })
    .map((m) => [m.x, m.y]);
  if (fixable.length) runNearest('reel', fixable, fixable.length);

  // On Fall 26 daytime before 17:00, finish any remaining Holiday Lights install sprint.
  if (d === D.yd('fa', 26) && S.time < 1015 && S.energy >= 4) {
    installShow('hl', 12, 1015);
  }

  if (keen) {
    // Real Chipmunk Café snack trip if open and energy is low.
    if (S.energy < 40 && S.money >= 25 && sim.shopOpen(S, 'cafe') && S.time < shiftLimit) {
      if (walkToPlace(gm, bot, 'cafeDoor')) {
        if (sim.buy(gm, 'cafe', 'sandwich', 1)) sim.eat(gm, 'sandwich');
        advanceTicks(S, bot, ACTION_TICKS);
        gm.events.length = 0;
      }
    }
    // Sweep busy visitor zones in nearest-neighbor order while energy & shift clock allow.
    runNearest('grabber', tiles(S.litter).filter(([x, y]) => inVisitorZone(gm, x, y)), 40);
    runNearest('rake', tiles(S.leaves).filter(([x, y]) => inVisitorZone(gm, x, y) && sim.ground(gm, x, y) !== G.GRASS), 40);
    runNearest('trowel', tiles(S.weeds).filter(([x, y]) => inVisitorZone(gm, x, y)), 25);
    runNearest('mower', tiles(S.grass).filter(([x, y]) => S.grass[x + ',' + y] >= 2 && inVisitorZone(gm, x, y)), 25);
  }
  // Buy Personal Grounds Gear upgrades at GardenShop when affordable (non-inventory S.gear).
  if (sim.buyGear && D.GEAR && sim.shopOpen(S, 'gift') && S.time < shiftLimit) {
    const nextGear = Object.values(D.GEAR).find((g) => !(S.gear || []).includes(g.id) && S.money >= g.price + 100);
    if (nextGear && walkToPlace(gm, bot, 'welcomeFront')) {
      sim.buyGear(gm, nextGear.id);
      advanceTicks(S, bot, ACTION_TICKS);
      gm.events.length = 0;
    }
  }

  // End of shift: clock out by Field Radio if past closing, otherwise walk back to the Maintenance Barn.
  if (canRadioClockOut(S)) {
    totals.radioClockOuts++;
  } else {
    walkToPlace(gm, bot, 'board');
    totals.barnClockOuts++;
  }
  const passOut = S.time >= D.DAY_END;
  if (passOut) totals.passOuts++;
  totals.tiles += bot.tiles;
  totals.pavedTiles += bot.pavedTiles;
  totals.walkMins += bot.walkMins;
  totals.refills += bot.refills;
  totals.supplyTrips += bot.supplyTrips;
  totals.days++;
  return { passOut, endTime: S.time };
}

function run(kind) {
  const gm = sim.newGame({ seed: SEED });
  const S = gm.S;
  const waterSpots = buildWaterSpots(gm);
  const ratings = [];
  const totals = { tiles: 0, pavedTiles: 0, walkMins: 0, refills: 0, supplyTrips: 0, radioClockOuts: 0, barnClockOuts: 0, passOuts: 0, days: 0 };
  const yearSummaries = [];

  for (let day = 0; day < D.YEAR_DAYS * YEARS; day++) {
    let shift = { passOut: false, endTime: D.DAY_START };
    if (kind !== 'idle') shift = work(gm, kind === 'keen', waterSpots, totals);
    // Visitors: run the crowd for the opening hours.
    const h = sim.hours(S);
    if (h.mode !== 'closed') {
      S.time = h.open - 1;
      S.tick = 0;
      while (S.time < h.close + 40) sim.tick(gm, {});
    }
    gm.events.length = 0;
    const sum = sim.sleep(gm, { passOut: shift.passOut });
    gm.events.length = 0;
    if (sum.rating != null) ratings.push(sum.rating);
    if (sum.yearEnd) {
      const r = sum.yearEnd;
      yearSummaries.push(r);
      console.log(`  ${kind.padEnd(6)} year ${r.year}: rating ${r.rating}, orders ${r.orders}, goals ${r.passed}/4 — ${r.goals.map((g) => (g.done ? '✓' : '✗') + ' ' + g.text).join(' · ')}`);
    }
  }
  const avg = ratings.reduce((a, b) => a + b, 0) / Math.max(1, ratings.length);
  const avgTiles = totals.days ? Math.round(totals.tiles / totals.days) : 0;
  const avgWalkMin = totals.days ? Math.round(totals.walkMins / totals.days) : 0;
  return {
    kind, avg: +avg.toFixed(2), min: Math.min(...ratings), max: Math.max(...ratings), money: S.money, tier: S.tier, gear: (S.gear || []).length,
    avgTiles, avgWalkMin, refills: totals.refills, supplyTrips: totals.supplyTrips,
    radioClockOuts: totals.radioClockOuts, barnClockOuts: totals.barnClockOuts, passOuts: totals.passOuts,
    yearSummaries,
  };
}

console.log(`Walking-aware balance, seed ${SEED}, ${YEARS} year(s), TICKS_PER_MIN=${D.TICKS_PER_MIN}`);
const out = ['idle', 'steady', 'keen'].map(run);
for (const r of out) {
  const walkInfo = r.kind === 'idle'
    ? ''
    : ` · walk ${r.avgTiles} tiles/d (${r.avgWalkMin} min/d), refills ${r.refills}, supplies ${r.supplyTrips}, radio ${r.radioClockOuts}/${r.radioClockOuts + r.barnClockOuts}, passOut ${r.passOuts}`;
  console.log(`${r.kind.padEnd(7)} rating avg ${r.avg} (min ${r.min}, max ${r.max}) · T${r.tier} · gear ${r.gear}/3 · money $${r.money}${walkInfo}`);
}
const [idle, steady, keen] = out;
const ok = idle.avg < 2.8 && idle.tier === 1 && steady.avg >= 3.0 && keen.avg >= 3.6 && keen.avg > steady.avg - 0.05 && keen.money > steady.money;
console.log(ok ? 'OK: idle stays low/T1, steady rates well, keen rates best and out-earns steady.' : 'CHECK: balance invariants failed (idle < 2.8 & T1, steady >= 3.0, keen >= 3.6 & keen.money > steady.money).');
process.exit(ok ? 0 : 1);
