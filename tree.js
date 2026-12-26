'use strict';
let treeCleanup = () => {},
  camera,
  chart,
  world,
  nodes,
  edges,
  bounds,
  observer,
  highlight = 0;
const STEP = 186,
  WIDTH = 168,
  HEIGHT = 108,
  DY = 175;
// Frame the opening rows independently of the wider generations above them.
function layoutBand() {
  if (innerWidth < 600) return 'phone';
  if (innerWidth < 1200 || innerHeight < 715) return 'tablet';
  return 'wide';
}
let band;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const box = (x, y, w, h) => ({ x, y, w, h });
function buildNodes() {
  // Lay out occurrences, not people. Shared ancestors appear along each of their paths.
  nodes = [];
  edges = [];
  band = layoutBand();
  const rows = [];
  function walk(i, depth, child, skips, g, order) {
    const p = P[i];
    if (!sideMatch(p) || !traced(p)) return;
    const show = (!state.sure || p.supported) && state.active.has(p.grade);
    let node = child;
    if (show) {
      node = { p, depth, child, skips, g, order, x: 0, y: -depth * DY, up: [], index: nodes.length };
      nodes.push(node);
      (rows[depth] ??= []).push(node);
      child?.up.push(node);
    }
    for (const [j, grade, sure] of p.parents) {
      if (state.sure && !sure) continue;
      if (
        state.trace &&
        !P[state.trace].routes.some((r) => r.route.some((id, pos) => id === i && r.route[pos + 1] === j))
      )
        continue;
      walk(j, depth + 1, node, show ? 0 : skips + 1, grade, order * 2 + (j % 2));
    }
  }
  walk(1, 0, null, 0, P[1].grade, 1);
  for (const row of rows) {
    if (!row) continue;
    // Project preferred parent positions onto nonoverlapping slots in pedigree order.
    const blocks = [];
    let offset = 0;
    for (const [j, n] of row.entries()) {
      const group = n.child?.up || row;
      if (j) offset += STEP + (row[j - 1].child === n.child ? 0 : 18);
      n.offset = offset;
      const aim = (n.child?.x || 0) + (group.indexOf(n) - (group.length - 1) / 2) * STEP;
      blocks.push({ sum: aim - offset, count: 1 });
      while (
        blocks.length > 1 &&
        blocks.at(-1).sum / blocks.at(-1).count < blocks.at(-2).sum / blocks.at(-2).count
      ) {
        const z = blocks.pop();
        blocks.at(-1).sum += z.sum;
        blocks.at(-1).count += z.count;
      }
    }
    let j = 0;
    for (const b of blocks)
      for (let k = 0; k < b.count; k++) {
        const n = row[j++];
        n.x = n.offset + b.sum / b.count;
      }
  }
  // Center the newest rows below the visible parent pairs.
  if (state.active.size === all.length || state.sure) {
    for (let d = 2; d >= 0; d--)
      for (const n of rows[d] || []) {
        if (n.up.length) n.x = (n.up[0].x + n.up.at(-1).x) / 2;
      }
  }
  if (!nodes.length) return;
  // Give the four grandparents equal space. Only phones need narrow cards.
  if (
    band !== 'wide' &&
    state.side === 'Both sides' &&
    rows[2]?.length === 4 &&
    rows[1]?.length === 2 &&
    rows[0]?.length === 1
  ) {
    const step = band === 'phone' ? 99 : STEP;
    rows[2].forEach((n, j) => {
      n.x = (j - 1.5) * step;
      n.narrow = band === 'phone';
    });
    rows[1].forEach((n, j) => (n.x = (j - 0.5) * 2 * step));
    rows[0][0].x = 0;
  }
  if (
    band === 'phone' &&
    state.side !== 'Both sides' &&
    rows[2]?.length === 2 &&
    rows[1]?.length === 1 &&
    rows[0]?.length === 1
  ) {
    rows[2].forEach((n, j) => (n.x = (j - 0.5) * STEP));
    rows[1][0].x = rows[0][0].x = 0;
  }
  bounds = extent(nodes);
  for (const n of nodes) {
    if (!n.up.length) continue;
    const y = n.y - HEIGHT / 2;
    const pair = n.up.filter((p) => !p.skips);
    let paths = '';
    if (pair.length) {
      const y0 = y - DY + HEIGHT,
        x = (pair[0].x + pair.at(-1).x) / 2;
      if (pair.length === 2) {
        const mid = y0 + 22;
        paths += `<path d="M${pair[0].x} ${y0}v12q0 10 10 10H${pair[1].x - 10}q10 0 10 -10v-12"/>`;
        paths += wire(x, mid, n.x, y) + `<circle cx="${x}" cy="${mid}" r="3.2"/>`;
      } else paths += wire(x, y0, n.x, y);
    }
    for (const p of n.up.filter((p) => p.skips)) paths += wire(p.x, p.y + HEIGHT / 2, n.x, y, true);
    edges.push({ n, paths });
  }
}
function wire(x, y, X, Y, skip = false) {
  const m = (Y - y) * 0.45;
  return `<path ${skip ? 'stroke-dasharray="5 5"' : ''} d="M${x},${y}C${x},${y + m} ${X},${Y - m} ${X},${Y}"/>`;
}
function extent(list) {
  const xs = list.map((n) => n.x),
    ys = list.map((n) => n.y),
    x = Math.min(...xs) - WIDTH / 2,
    y = Math.min(...ys) - HEIGHT / 2;
  return box(x, y, Math.max(...xs) + WIDTH / 2 - x, Math.max(...ys) + HEIGHT / 2 - y);
}
function drawTree() {
  treeCleanup();
  buildNodes();
  highlight = 0;
  $('#page').innerHTML =
    `<div id="chart" role="group" tabindex="-1" aria-label="Family tree. Drag to pan, pinch or scroll to zoom, select a name for details.">
 <div class="landscape"></div><div id="world"></div></div>
 <div class="treeFoot">
 <div class="legend glass" role="group" aria-label="Relationship evidence"><button data-act="filter" title="How evidence works">Evidence ${icon('Info', 15)}</button>${filters()}</div>
 <div class="zoom glass" role="group" aria-label="Tree controls">${btn('home', 'House', 'Recent generations (Home)')}${btn('fit', 'Scan', 'Fit entire tree (F)')}<em></em>${btn('minus', 'Minus', 'Zoom out (−)')}<button data-act="actual" title="Zoom to 100%" id="scale">100%</button>${btn('plus', 'Plus', 'Zoom in (+)')}</div></div>
 <div id="guidepost"></div>`;
  chart = $('#chart');
  world = $('#world');
  if (!nodes.length) {
    world.innerHTML = empty();
    $('.zoom').hidden = true;
    return;
  }
  world.innerHTML =
    `<svg id="wires" width="1" height="1" aria-hidden="true">${edges.map((e) => `<g>${e.paths}</g>`).join('')}</svg>` +
    nodes
      .map((n) => {
        const p = n.p;
        const dates = p.years || (p.private ? 'Dates private' : 'Dates unknown');
        return `<div class="node ${n.g}${n.narrow ? ' narrow' : ''}" style="left:${n.x}px;top:${n.y}px">
  <button tabindex="-1" class="card" data-person="${p.id}" title="${safe(p.name)} · ${grades[n.g][0]}${p.routes.length > 1 ? ' · Multiple paths' : ''}">
  ${stamp(p, n.g)}<strong>${safe(p.name)}</strong><span class="years">${safe(dates)}</span><span class="visuallyHidden">${grades[n.g][0]}</span>
  ${p.routes.length > 1 ? '<i>' + icon('GitFork', 13) + '</i>' : ''}</button>
  ${n.up.length ? `<button tabindex="-1" data-up="${n.index}" class="climb" title="Follow the parents of ${safe(p.name)}" aria-label="See parents of ${safe(p.name)}">${icon('ChevronUp', 17)}</button>` : ''}</div>`;
      })
      .join('');
  $$('.node').forEach((el, i) => {
    Object.assign(nodes[i], { el, card: el.querySelector('.card'), climbButton: el.querySelector('.climb') });
  });
  $$('#wires g').forEach((el, i) => (edges[i].el = el));
  camera = { x: 0, y: 0, z: 1 };
  homeTree();
  const detach = gestures();
  let rebuild;
  observer = new ResizeObserver(() => {
    if (layoutBand() !== band) {
      // Rebuild outside the resize callback and keep the open profile in view on rotation.
      cancelAnimationFrame(rebuild);
      rebuild = requestAnimationFrame(() => {
        const target = state.id || state.trace || highlight;
        const fit = camera.fit;
        drawTree();
        if (target) locate(target, !!state.id);
        else if (fit) fitTree();
      });
      return;
    }
    if (camera.home) homeTree();
    else if (camera.fit) fitTree();
    else paint();
  });
  observer.observe(chart);
  treeCleanup = () => {
    detach();
    cancelAnimationFrame(rebuild);
    observer.disconnect();
    treeCleanup = () => {};
  };
}
function frame(list, full = false) {
  const b = extent(list),
    w = chart.clientWidth,
    h = chart.clientHeight;
  const top = full ? 82 : h < 390 ? 96 : 126,
    bottom = $('.treeFoot').offsetHeight + (h < 390 ? 8 : w <= 860 ? 26 : 38);
  const z = Math.max(0.025, Math.min((w - (w < 600 ? 18 : 44)) / b.w, (h - top - bottom) / b.h, 1.13));
  camera = { x: w / 2 - (b.x + b.w / 2) * z, y: (h + top - bottom) / 2 - (b.y + b.h / 2) * z, z };
  paint();
}
function homeTree() {
  if (!nodes.length) return;
  highlight = 0;
  const w = chart.clientWidth,
    h = chart.clientHeight,
    first = Math.min(...nodes.map((n) => n.depth));
  const depth =
    first +
    (h < 470 ? 1 : band === 'wide' ? 3 : 2) +
    (state.side !== 'Both sides' && first === 0 && h > 740 && w >= 600 ? 1 : 0);
  const list = nodes.filter((n) => n.depth <= depth);
  // Allow room for both floating toolbars on narrow screens.
  if (w < 600 && list.some((n) => n.narrow)) {
    const bottom = $('.treeFoot').offsetHeight + 22;
    const top = 114;
    const z = clamp(Math.min((w - 14) / 387, (h - top - bottom) / 458), 0.55, 1.13);
    camera = { x: w / 2, y: (h + top - bottom) / 2 + DY * z, z };
  } else if (extent(list).w > w * 1.35) {
    // A grade filter can leave widely separated matches with no shared visible child.
    // Frame the fullest readable group instead of centering a gap or half a card.
    const ordered = [...list].sort((a, b) => a.x - b.x);
    const span = (w - (w < 600 ? 18 : 44)) / 0.82 - WIDTH;
    let best = [],
      end = 0;
    for (const [start, n] of ordered.entries()) {
      while (end < ordered.length && ordered[end].x - n.x <= span) end++;
      if (end - start > best.length) best = ordered.slice(start, end);
    }
    frame(best);
  } else frame(list);
  camera.home = true;
  camera.depth = depth;
  paint();
}
function fitTree() {
  if (nodes.length) {
    highlight = 0;
    frame(nodes, true);
    camera.fit = true;
  }
}
function locate(id, panel) {
  if (!chart || !nodes.length) return;
  const a = nodes.filter((n) => n.p.id === id);
  if (!a.length) return;
  const n = a.sort(
    (u, v) =>
      Math.abs(u.x * camera.z + camera.x - chart.clientWidth / 2) -
      Math.abs(v.x * camera.z + camera.x - chart.clientWidth / 2),
  )[0];
  highlight = id;
  const w = chart.clientWidth,
    h = chart.clientHeight;
  let z = Math.max(0.86, Math.min(camera.z, 1.35));
  camera = {
    x: (w - (panel && w > 730 ? Math.min(w * 0.46, 440) : 0)) / 2 - n.x * z,
    y: (state.trace && id === state.trace ? Math.min(170, h / 2) : h / 2) - n.y * z,
    z,
  };
  paint();
}
function unfocus() {
  if (highlight) locate(highlight, false);
}
function paint() {
  if (!nodes.length) return;
  let { x, y, z } = camera;
  world.style.transform = `translate3d(${x}px,${y}px,0) scale(${z})`;
  const w = chart.clientWidth,
    h = chart.clientHeight;
  const top = $('#toolbar').offsetHeight;
  const bottom = $('.treeFoot').offsetTop;
  world.className = z < 0.245 ? 'micro' : z < 0.57 ? 'compact' : '';
  for (const n of nodes) {
    const X = x + z * n.x,
      Y = y + z * n.y;
    const shown =
      (!camera.home || n.depth <= camera.depth) &&
      X > -120 * z &&
      X < w + 120 * z &&
      Y > -100 * z &&
      Y < h + 110 * z;
    n.el.hidden = !shown;
    n.climb =
      n.up.length &&
      z > 0.38 &&
      (camera.home
        ? n.up.every((u) => u.depth > camera.depth)
        : n.up.every((u) => u.y * z + y < top || Math.abs(u.x * z + x - w / 2) > w / 2 + 70 * z));
    if (shown) {
      n.el.classList.toggle('featured', n.p.id === highlight);
      n.el.classList.toggle('earlier', !!n.climb);
      // Tab through readable cards only. Fitting the full tree can show hundreds of dots.
      const inView =
        z >= 0.55 &&
        X >= (n.narrow ? 45 : WIDTH / 2) * z &&
        X <= w - (n.narrow ? 45 : WIDTH / 2) * z &&
        Y >= top + (HEIGHT * z) / 2 &&
        Y <= bottom - (HEIGHT * z) / 2;
      n.card.tabIndex = inView ? 0 : -1;
      if (n.climbButton) n.climbButton.tabIndex = inView && n.climb ? 0 : -1;
    }
  }
  for (const e of edges)
    e.el.style.display = (
      camera.home
        ? e.n.up.every((u) => u.depth > camera.depth)
        : e.n.climb && !e.n.el.hidden && e.n.up.every((u) => u.y * z + y + (HEIGHT * z) / 2 <= top)
    )
      ? 'none'
      : '';
  const scale = $('#scale');
  scale.textContent = Math.round(z * 100) + '%';
  scale.setAttribute('aria-label', scale.textContent + ', reset zoom to 100%');
  let showMini = !state.trace && !camera.home && z > 0.2 && !camera.fit && w > 840 && h > 540;
  const guide = $('#guidepost');
  if (showMini) {
    if (!guide.firstChild) {
      guide.innerHTML =
        '<button aria-label="Move across the family tree" title="Select a region to move there" class="mini glass"><canvas width="360" height="160"></canvas></button>';
      guide.firstChild.onclick = (e) => {
        if (!e.detail) return fitTree();
        let r = guide.firstChild.getBoundingClientRect();
        camera.x = w / 2 - (bounds.x + (bounds.w * (e.clientX - r.left)) / r.width) * z;
        camera.y = h / 2 - (bounds.y + (bounds.h * (e.clientY - r.top)) / r.height) * z;
        paint();
      };
    }
    const ctx = guide.querySelector('canvas').getContext('2d');
    let a = 360 / bounds.w,
      b = 160 / bounds.h;
    ctx.clearRect(0, 0, 360, 160);
    ctx.fillStyle = '#82a193';
    for (let n of nodes) ctx.fillRect((n.x - bounds.x) * a - 2, (n.y - bounds.y) * b - 2, 4, 4);
    ctx.strokeStyle = '#174a3c';
    ctx.lineWidth = 3;
    ctx.strokeRect((-x / z - bounds.x) * a, (-y / z - bounds.y) * b, (w / z) * a, (h / z) * b);
  } else guide.innerHTML = '';
}
function zoom(f, cx = chart.clientWidth / 2, cy = chart.clientHeight / 2) {
  if (!nodes.length) return;
  let { x, y, z } = camera;
  let next = clamp(z * f, 0.025, 2.6);
  camera = { x: cx + ((x - cx) * next) / z, y: cy + ((y - cy) * next) / z, z: next };
  paint();
}
function pan(dx, dy) {
  const { x, y, z } = camera;
  camera = {
    x: clamp(x + dx, 55 - (bounds.x + bounds.w) * z, chart.clientWidth - 55 - bounds.x * z),
    y: clamp(y + dy, 100 - (bounds.y + bounds.h) * z, chart.clientHeight - 90 - bounds.y * z),
    z,
  };
  paint();
}
function gestures() {
  let pts = new Map(),
    drag = false,
    start;
  const rel = (e) => [e.clientX, e.clientY - chart.getBoundingClientRect().top];
  const avg = () => {
    let [[x, y], [a, b] = [x, y]] = [...pts.values()];
    return [(x + a) / 2, (y + b) / 2, Math.hypot(a - x, b - y)];
  };
  chart.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (e.shiftKey) pan(-e.deltaY, -e.deltaX);
      else zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 18 : 1), -170, 170) * 0.002), ...rel(e));
    },
    { passive: false },
  );
  chart.onpointerdown = (e) => {
    if (e.button !== 0) return;
    if (!pts.size) {
      drag = false;
      start = rel(e);
    }
    if (!e.target.closest('button')) chart.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, rel(e));
    if (pts.size > 1) drag = true;
  };
  chart.onpointermove = (e) => {
    if (!pts.has(e.pointerId)) return;
    let [x, y, d] = avg(),
      [u, v] = rel(e);
    if (!drag && Math.hypot(u - start[0], v - start[1]) < 5) return;
    drag = true;
    chart.setPointerCapture(e.pointerId);
    chart.classList.add('dragging');
    pts.set(e.pointerId, [u, v]);
    let [X, Y, D] = avg();
    if (d && D) zoom(D / d, x, y);
    pan(X - x, Y - y);
  };
  const finish = (e) => {
    pts.delete(e.pointerId);
    if (!pts.size) chart.classList.remove('dragging');
  };
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);
  chart.addEventListener(
    'click',
    (e) => {
      if (drag && e.detail) {
        e.preventDefault();
        e.stopPropagation();
        drag = false;
      } else if (e.target.closest('[data-up]')) {
        let n = nodes[+e.target.closest('[data-up]').dataset.up];
        highlight = n.p.id;
        frame([n, ...n.up]);
        if (camera.z < 0.64) {
          let parent = n.up[0];
          camera = {
            x: chart.clientWidth / 2 - 0.83 * parent.x,
            y: chart.clientHeight / 2 - 0.83 * parent.y,
            z: 0.83,
          };
        }
        paint();
        if (!e.detail) n.card.focus({ preventScroll: true });
      } else if (!e.target.closest('button')) {
        highlight = 0;
        paint();
      }
    },
    true,
  );
  chart.ondblclick = (e) => {
    if (!e.target.closest('button')) zoom(1.5, ...rel(e));
  };
  return () => {
    window.removeEventListener('pointerup', finish);
    window.removeEventListener('pointercancel', finish);
  };
}
function treeAction(act) {
  if (!nodes.length) return;
  switch (act) {
    case 'home':
      homeTree();
      break;
    case 'fit':
      fitTree();
      break;
    case 'plus':
      zoom(1.28);
      break;
    case 'minus':
      zoom(1 / 1.28);
      break;
    case 'actual':
      zoom(1 / camera.z);
      break;
  }
}
function treeKey(e) {
  if (!nodes.length) return;
  let controls = { ArrowDown: [0, -80], ArrowUp: [0, 80], ArrowRight: [-80, 0], ArrowLeft: [80, 0] };
  if (controls[e.key]) {
    e.preventDefault();
    pan(...controls[e.key]);
  } else treeAction({ Home: 'home', f: 'fit', '+': 'plus', '=': 'plus', '-': 'minus', 0: 'home' }[e.key]);
}
