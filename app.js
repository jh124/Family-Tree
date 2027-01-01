'use strict';
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const safe = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const icon = (k, n = 18) =>
  `<svg width="${n}" height="${n}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${icons[k]}</svg>`;
const btn = (id, k, text, cls = '') =>
  `<button class="square ${cls}" data-act="${id}" title="${text}" aria-label="${text}">${icon(k, 19)}</button>`;
const links = {
  tree: ['Tree', 'Network'],
  people: ['People', 'UsersRound'],
  timeline: ['Timeline', 'History'],
  places: ['Places', 'MapPinned'],
  stats: ['Statistics', 'ChartNoAxesColumn'],
  sources: ['Sources', 'BookOpen'],
};
const grades = {
  supported: ['Supported', 'Records support this relationship.'],
  family: ['Family', 'A relative reported this relationship.'],
  probable: ['Probable', 'Clues agree, but the link needs confirmation.'],
  published: ['Published', 'A published genealogy reports this link. Its sources need review.'],
};
const all = Object.keys(grades),
  P = Object.fromEntries(archive.people.map((p) => [p.id, p]));
const records = archive.people,
  byName = (a, b) => a.name.localeCompare(b.name),
  unique = (list) => [...new Set(list)];
const pretty = (x) =>
  x
    .replace('ABT ', 'c. ')
    .replace('BEF ', 'before ')
    .replace('BET ', '')
    .replace(/^FROM (.+?) TO (.+)$/, '$1 – $2')
    .replace(' AND ', '–')
    .replace(/[A-Z]{3}/g, (s) => s[0] + s.slice(1).toLowerCase());
const year = (s) => +(s?.match(/\d{4}/)?.[0] || 0);
const short = (s) => pretty(s).replace(/^([0-9]+ )?([A-Z][a-z]{2}) /, '');
const initial = (p) => p.name[0] + (p.surname[0] || '');
const stamp = (p, g = p.grade) => `<span aria-hidden="true" class="stamp ${g}">${safe(initial(p))}</span>`;
const badge = (g) => `<span class="badge ${g}"><b></b>${grades[g][0]}</span>`;
const gen = (n) =>
  n === 0
    ? 'Youngest generation'
    : n === 1
      ? 'Parents'
      : n === 2
        ? 'Grandparents'
        : n === 3
          ? 'Great-grandparents'
          : n - 2 + '× great-grandparents';
const normalize = (t) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f.'’]/g, '');
const match = (p, q) =>
  normalize(q)
    .split(/\s+/)
    .every((t) => p.search.includes(t));
for (let p of records) {
  p.children = [];
  p.mates = [];
  p.routes = [];
  p.birth = p.events.find((e) => e[0] === 'Birth')?.[1] || '';
  p.death = p.events.find((e) => e[0] === 'Death')?.[1] || '';
  p.years =
    p.birth && p.death
      ? short(p.birth) + ' – ' + short(p.death)
      : p.birth
        ? 'b. ' + short(p.birth)
        : p.death
          ? 'd. ' + short(p.death)
          : '';
  p.loc = unique(p.events.map((e) => e[2]).filter(Boolean));
  p.search = normalize(
    [p.name, p.years, ...p.events.map((e) => e[1]), ...p.loc, archive.aliases[p.id] || ''].join(' '),
  );
}
for (let p of records)
  for (let [i, g, s] of p.parents) {
    P[i].children.push([p.id, g, s]);
    P[i].mates = unique([...P[i].mates, ...p.parents.filter((a) => a[0] !== i).map((a) => a[0])]);
  }
// Keep both routes to an ancestor, even when generations differ.
function visit(i, path = [], valid = true) {
  let p = P[i],
    route = [...path, i];
  p.routes.push({ route, valid });
  for (const [j, , s] of p.parents) visit(j, route, valid && s);
}
visit(1);
for (let p of records) {
  p.side = p.id === 1 ? 'Both sides' : p.routes[0].route[1] === 2 ? 'Harper' : 'Foster';
  p.level = Math.min(...p.routes.map((r) => r.route.length - 1));
}
const state = { view: 'tree', side: 'Both sides', active: new Set(all), sure: false, id: 0, trace: 0 };
let visible = records,
  eligible = records,
  lastFocus = null;
const sideMatch = (p) => state.side === 'Both sides' || p.side === state.side || p.id === 1;
const allowed = (p) => sideMatch(p) && (!state.sure || p.supported) && state.active.has(p.grade);
function clearFilters() {
  state.trace = 0;
  state.side = 'Both sides';
  state.active = new Set(all);
  state.sure = false;
}
function traced(p) {
  return (
    !state.trace || P[state.trace].routes.some((r) => (!state.sure || r.valid) && r.route.includes(p.id))
  );
}
function recompute() {
  eligible = records.filter((p) => sideMatch(p) && (!state.sure || p.supported));
  visible = eligible.filter((p) => allowed(p) && traced(p));
}
function filters() {
  return `<div class="gradeList">${all.map((g) => `<button data-grade="${g}" class="${g}" aria-pressed="${state.active.has(g)}" ${lastGrade(g)}><b>${icon('Check', 11)}</b>${grades[g][0]} <span>${eligible.filter((p) => p.grade === g).length}</span></button>`).join('')}</div>`;
}
function toggle(g) {
  if (state.active.has(g)) {
    if (state.active.size === 1) return false;
    state.active.delete(g);
  } else state.active.add(g);
  state.sure = false;
  return true;
}
function lastGrade(g) {
  return state.active.size === 1 && state.active.has(g)
    ? 'aria-disabled="true" title="Keep at least one evidence type selected"'
    : `title="${safe(grades[g][1])}"`;
}
function peopleCount(n) {
  return `${n.toLocaleString()} ${n === 1 ? 'person' : 'people'}`;
}
function toolbar() {
  $('#sides').innerHTML = state.trace
    ? `<button class="leaveTrace" data-act="untrace">${icon('X', 15)} Full tree</button><span class="traceName">${safe(P[state.trace].name)}</span>`
    : ['Both sides', 'Harper', 'Foster']
        .map((s) => `<button data-side="${s}" aria-pressed="${state.side === s}">${s}</button>`)
        .join('');
  const levels = unique(
    visible.flatMap((p) => p.routes.filter((r) => !state.sure || r.valid).map((r) => r.route.length)),
  ).length;
  const filtered = state.active.size < all.length || state.sure;
  const label = state.sure
    ? 'Supported paths only'
    : filtered
      ? `${state.active.size} evidence type${state.active.size === 1 ? '' : 's'} selected`
      : 'All evidence types';
  $('#status').innerHTML = `
    <span id="counts">${peopleCount(visible.length)} <span>${levels} generation${levels === 1 ? '' : 's'}</span></span>
    <button class="controls ${filtered ? 'applied' : ''}" data-act="filter" aria-label="${state.sure ? 'Supported paths' : 'Filters'}${filtered ? ' ' + state.active.size : ''}, ${label}" title="${label}">${icon('SlidersHorizontal', 16)}
      <span>${state.sure ? 'Supported paths' : 'Filters'}</span>${filtered ? `<b>${state.active.size}</b>` : ''}</button>`;
}
let timer;
function toast(msg) {
  clearTimeout(timer);
  $('#toast').textContent = msg;
  $('#toast').className = 'show';
  timer = setTimeout(() => ($('#toast').className = ''), 2700);
}
// Keep filters in the fragment. Never put free-text searches or names in a shared link.
function routeHash(view, id) {
  const params = new URLSearchParams();
  if (state.side !== 'Both sides') params.set('side', state.side);
  if (state.sure) params.set('paths', 'supported');
  else if (state.active.size < all.length)
    params.set('evidence', all.filter((g) => state.active.has(g)).join(','));
  if (view === 'tree' && state.trace) params.set('trace', state.trace);
  if (view === 'people') {
    if (viewState.sort !== sorts[0]) params.set('sort', viewState.sort);
    if (viewState.exact) {
      const match = records.find((p) => p.surname === viewState.exact);
      if (match) params.set('surname', match.id);
    }
  }
  if (view === 'timeline') {
    if (viewState.era !== 'All years') params.set('era', viewState.era);
    // Some event labels contain relatives’ names. Refer to the original event instead.
    if (viewState.kind !== 'All events') {
      const owner = records.find((p) => p.events.some((e) => e[0] === viewState.kind));
      if (owner) params.set('event', owner.id + '-' + owner.events.findIndex((e) => e[0] === viewState.kind));
    }
  }
  if (view === 'places') {
    if (viewState.placeKind !== placeKinds[0]) params.set('places', viewState.placeKind);
    if (Object.hasOwn(markers, viewState.region)) params.set('region', viewState.region);
    else if (viewState.region) {
      const ref = eventsList().findIndex((e) => e.area === viewState.region);
      if (ref >= 0) params.set('place', ref);
    }
  }
  if (view === 'sources') {
    if (sourceState.type !== 'All sources') params.set('type', sourceState.type);
    if (sourceState.limit > sourceBatch) params.set('limit', sourceState.limit);
  }
  return '#' + view + (id ? '/' + id : '') + (params.size ? '?' + params : '');
}
function readFilters(view, params) {
  clearFilters();
  const side = params.get('side');
  if (side === 'Harper' || side === 'Foster') state.side = side;
  const selected = (params.get('evidence') || '').split(',').filter((g) => all.includes(g));
  state.sure = params.get('paths') === 'supported';
  state.active = new Set(state.sure ? ['family', 'supported'] : selected.length ? selected : all);
  if (view === 'tree') {
    const trace = Number(params.get('trace'));
    if (P[trace] && allowed(P[trace])) state.trace = trace;
  } else if (view === 'people') {
    viewState.sort = sorts.includes(params.get('sort')) ? params.get('sort') : sorts[0];
    const exact = P[Number(params.get('surname'))]?.surname || '';
    if (exact || viewState.exact) viewState.query = exact;
    viewState.exact = exact;
  } else if (view === 'timeline') {
    const [id, i] = (params.get('event') || '').split('-').map(Number);
    viewState.kind = P[id]?.events[i]?.[0] || 'All events';
    viewState.era = params.get('era') || 'All years';
  } else if (view === 'places') {
    viewState.placeKind = placeKinds.includes(params.get('places')) ? params.get('places') : placeKinds[0];
    if (params.has('place')) {
      recompute();
      viewState.region = eventsList()[Number(params.get('place'))]?.area || '';
    } else viewState.region = params.get('region') || '';
  } else if (view === 'sources') {
    sourceState.type = params.get('type') || 'All sources';
    sourceState.limit = clamp(
      parseInt(params.get('limit'), 10) || sourceBatch,
      sourceBatch,
      Object.keys(archive.sources).length,
    );
  }
}
function syncFilters() {
  const hash = routeHash(state.view, state.id);
  if (hash !== location.hash) history.replaceState(history.state, '', hash);
}
function share() {
  const { view, id } = state;
  // Even an offline copy should give relatives a link to the public archive.
  const url = 'https://jh124.github.io/Family-Tree/' + routeHash(view, id);
  const target = id ? P[id].name : 'Harper & Foster · ' + links[view][0];
  modal(
    `<div class="modalHead"><h2>Share ${id ? 'profile' : 'page'}</h2>${btn('closeModal', 'X', 'Close')}</div>
    <div class="shareTarget"><strong>${safe(target)}</strong><small>First-time visitors need the family password.</small></div>
    <div class="shareQR"></div>
    <textarea id="shareLink" aria-label="Link to share" rows="2" readonly>${safe(url)}</textarea>
    <button class="primary" data-act="copyLink" aria-live="polite">${icon('Copy')} Copy link</button>
    <small id="copyHint" role="status"></small>`,
    'sharing',
  );
  const field = $('#shareLink');
  if ((view === 'people' && viewState.query && !viewState.exact) || (view === 'sources' && sourceState.q))
    $('.shareTarget small').textContent += ' Search text stays private.';
  field.onclick = () => field.select();
  // Keep the link usable even if the QR script was blocked.
  if (typeof qrcode === 'function') {
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    $('.shareQR').innerHTML = qr.createSvgTag({ scalable: true, title: 'QR code for ' + target });
  } else {
    $('.shareQR').remove();
  }
}
async function copyLink(button) {
  const field = $('#shareLink');
  const hint = $('#copyHint');
  hint.textContent = '';
  try {
    await navigator.clipboard.writeText(field.value);
  } catch {
    if (!field.isConnected || !$('#modal').open) return;
    field.focus();
    field.select();
    try {
      if (!document.execCommand('copy')) throw new Error();
    } catch {
      hint.textContent = 'The link is selected. Use your device’s Copy command.';
      return;
    }
  }
  button.innerHTML = icon('Check') + ' Link copied';
}
function contactNote() {
  if (!archive.contactEmail) return '';
  const email = safe(archive.contactEmail);
  return `<footer class="contactNote"><span>Spot an error or have more information?</span> <span>Email me at <a href="mailto:${email}">${email}</a>.</span></footer>`;
}
function header() {
  $('nav').innerHTML = Object.entries(links)
    .map(
      ([v, [n, i]]) =>
        `<a href="#${v}" ${v === state.view ? 'aria-current="page"' : ''}>${icon(i, 18)}${n}</a>`,
    )
    .join('');
  $('#actions').innerHTML =
    `<button data-act="search" class="searchButton" title="Search all people" aria-label="Find a person / search both sides">${icon('Search', 18)}<span>Find a person</span><kbd aria-hidden="true">/</kbd></button>${btn('share', 'Share2', 'Share page')}${btn('info', 'CircleHelp', 'Archive guide', 'help')}${btn('lock', 'LockKeyhole', 'Lock and forget this browser')}`;
}
function render() {
  recompute();
  header();
  toolbar();
  document.body.dataset.view = state.view;
  if (state.view === 'tree') drawTree();
  else {
    treeCleanup();
    renderView();
    window.scrollTo(0, 0);
  }
}
function navigate(view, id = 0, replace = false) {
  const reset = state.view !== view || (id && !allowed(P[id])) || (state.trace && id && !traced(P[id]));
  if (reset) state.trace = 0;
  if (id && !allowed(P[id])) clearFilters();
  const hash = routeHash(view, id);
  if (location.hash !== hash) {
    const previous = id && state.view === view ? state.id : 0;
    history[replace ? 'replaceState' : 'pushState']({ previous }, '', hash);
  }
  route(false, reset);
}
function route(restore = true, reset = false) {
  const [path, query] = location.hash.slice(1).split('?');
  let [view, key] = path.split('/');
  if (!Object.hasOwn(links, view)) view = 'tree';
  const id = P[Number(key)] ? Number(key) : 0;
  const old = state.id;
  const before = routeHash(state.view, 0);
  if (restore) readFilters(view, new URLSearchParams(query));
  if (id && !allowed(P[id])) clearFilters();
  if (id && !traced(P[id])) state.trace = 0;
  reset ||= state.view !== view || !$('#page').dataset.ready || before !== routeHash(view, 0);
  if ($('#modal').open) $('#modal').close();
  state.id = id;
  state.view = view;
  if (reset) {
    render();
    $('#page').dataset.ready = 1;
  }
  if (id) {
    if (view === 'tree') locate(id, true);
    showPerson(P[id], history.state?.previous);
  } else {
    $('#panel').close();
    if (!reset && view === 'tree' && old) unfocus();
    if (state.trace && view === 'tree') locate(state.trace, false);
    if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
    lastFocus = null;
  }
  if (location.hash) syncFilters();
  document.title = (id ? P[id].name : links[view][0]) + ' · Harper & Foster';
}
function modal(html, mode) {
  const d = $('#modal');
  const panel = $('#panel');
  // Temporarily switch from profile to Share or Find without stacking dialogs.
  if (panel.open) {
    const origin = document.activeElement;
    const y = panel.scrollTop;
    panel.close();
    d.onclose = () => {
      d.onclose = null;
      if (state.id && !panel.open) {
        panel.showModal();
        panel.scrollTop = y;
        origin?.focus({ preventScroll: true });
      }
    };
  }
  d.className = mode;
  d.innerHTML = html;
  d.setAttribute('aria-label', d.querySelector('h2')?.textContent || 'Find a person');
  d.scrollTop = 0;
  if (!d.open) d.showModal();
  else d.querySelector('button')?.focus({ preventScroll: true });
}
function filterPanel() {
  modal(
    `<div class="modalHead"><h2>Evidence filters</h2>${btn('closeModal', 'X', 'Close')}</div>
    <button class="switchRow" data-act="sure" role="switch" aria-checked="${state.sure}"><span><strong>Supported paths only</strong><small>Every link must have records or family testimony.</small></span><i></i></button>
    <h3>Relationship evidence</h3><p>A tag describes one link to a child. Other links on the same path may be less certain.</p>
    ${all.map((g) => `<button data-grade="${g}" class="option ${g}" aria-pressed="${state.active.has(g)}" ${lastGrade(g)}><b>${icon('Check', 13)}</b><span>${grades[g][0]}<small>${grades[g][1]}</small></span><span class="optionCount">${eligible.filter((p) => p.grade === g).length}</span></button>`).join('')}
    <div class="filterActions"><small role="status" id="filterHint"></small><div class="spread"><button data-act="reset">Reset filters</button><button class="primary" data-act="closeModal">Show ${peopleCount(visible.length)}</button></div></div>`,
    'options',
  );
}
function guide() {
  modal(
    `<div class="modalHead"><h2>Our family archive</h2>${btn('closeModal', 'X', 'Close')}</div>
 <p>Start at the bottom of the tree. Select a name to see family connections, or follow the arrows up to earlier generations.</p>
 <details><summary>${icon('Network')} Exploring the tree</summary>
 <p>Drag or use the arrow keys to move. Pinch, scroll or use + and − to zoom. The house returns to recent generations. The frame fits the whole tree.</p>
 <p>Press <kbd>/</kbd> to find a person. On a profile, choose <strong>Trace line</strong> to follow that person’s paths to the youngest generation.</p>
 <p>Share a page or profile by link or QR code. New visitors need the family password. Use the lock to forget this browser.</p></details>
 <details><summary>${icon('BookOpen')} Reading the records</summary>
 <p>Each person counts once, even on multiple branches. Generations start at the youngest entry. The tree follows direct ancestors, so some siblings and children are absent.</p>
 <p>Colors describe the evidence for each relationship. A dashed line crosses a hidden generation. “c.” means approximately. A slash between years reflects older calendars. Some dates are private.</p>
 <p>Censuses show where a person lived on a particular date. They rarely establish where someone spent most of their life.</p>
 <button data-act="filter" class="controls">${icon('SlidersHorizontal')} Evidence filters</button></details>
 ${
   archive.recent?.length
     ? '<h3>Recent findings</h3>' +
       archive.recent
         .slice(0, 5)
         .map(([id, title]) => row(P[id], title))
         .join('')
     : ''
 }
 ${
   archive.recent?.length > 5
     ? '<details><summary>Earlier findings (' +
       (archive.recent.length - 5) +
       ')</summary>' +
       archive.recent
         .slice(5)
         .map(([id, title]) => row(P[id], title))
         .join('') +
       '</details>'
     : ''
 }
 <h3>About the archive</h3><p>Research updated ${safe(archive.asOf || 'December 2026')}. Sources include censuses, wills, vital records, family recollections and published genealogies. Some archives require an account.</p>
 <small>Landscape · John Frederick Kensett, <a target="_blank" rel="noopener" href="https://www.metmuseum.org/art/collection/search/11310">Hudson River Scene</a>, The Metropolitan Museum of Art, public domain. Map data by Natural Earth. Icons by Lucide. Set in Lora and DM Sans.</small>
 ${contactNote()}`,
    'guide',
  );
}
function row(p, sub = '', extra = '') {
  return `<button class="personRow" data-person="${p.id}">${stamp(p)}<span><strong>${safe(p.name)}</strong><small>${safe(sub || [p.years, p.side, gen(p.level)].filter(Boolean).join(' · '))}</small></span>${extra}${icon('ChevronRight', 16)}</button>`;
}
function searchBox() {
  modal(
    `<div class="findInput">
      ${searchField('find', '', 'Search all people', 'Name, year or place')}
      <button data-act="closeModal">Close</button>
    </div><div id="results"></div>`,
    'finder',
  );
  const input = $('#find');
  input.oninput = () => {
    let q = input.value.trim(),
      list = q
        ? records
            .filter((p) => match(p, q))
            .sort(
              (a, b) =>
                Number(normalize(b.name).startsWith(normalize(q))) -
                  Number(normalize(a.name).startsWith(normalize(q))) || byName(a, b),
            )
        : [162, 21419, 96, 21, 171352, 39, 21424].map((i) => P[i]).filter(Boolean);
    $('#results').innerHTML =
      `<div class="resultsCount" role="status">${q ? peopleCount(list.length) + ' across both sides' : 'Suggested profiles'}</div>` +
      list.map((p) => row(p)).join('') +
      (!list.length ? '<p>Try a shorter name or a different spelling.</p>' : '');
    $('#results').scrollTop = 0;
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      $('#results button')?.click();
    }
  };
  input.oninput();
  input.focus();
}
function showPerson(p, old) {
  const panel = $('#panel');
  if (!panel.open) lastFocus ??= document.activeElement;
  const people = (label, items) =>
    items.length
      ? `<h4>${label}</h4>${items.map(([i, g]) => row(P[i], P[i].years || P[i].side, g ? badge(g) : '')).join('')}`
      : '';
  const life = p.events
    .slice()
    .sort((a, b) => (orderedDate(a[1] || '') || Infinity) - (orderedDate(b[1] || '') || Infinity))
    .map(
      ([k, d, loc, refs]) =>
        `<div class="event"><span>${safe(k)}</span><div>${safe(pretty(d))}${loc ? `<small>${safe(loc)}</small>` : ''}${refs?.length ? citations(refs) : p.refs.length ? '<button class=general data-act=refs>Profile sources</button>' : ''}</div></div>`,
    )
    .join('');
  const photo = !p.private && p.portrait;
  const portrait = photo
    ? `<figure class="archivePortrait">
        <a href="${safe(reference(photo.ref).url)}" target="_blank" rel="noopener noreferrer" aria-label="Open portrait of ${safe(p.name)} at full size">
          <img width="690" height="979" src="data:image/jpeg;base64,${safe(photo.jpeg)}" alt="Newspaper portrait of ${safe(p.name)}">
        </a>
        <figcaption><strong>${safe(photo.caption)}</strong><time>${safe(photo.date)}</time>
          <a href="${safe(reference(photo.page).url)}" target="_blank" rel="noopener noreferrer">View full page ${icon('ExternalLink',14)}</a>
        </figcaption>
      </figure>`
    : '';
  const sources = p.refs.map(primaryLink).join('');
  const sourceJump = sources
    ? `<button class="sourceJump" data-act="refs">${icon('BookOpen', 16)} View ${p.refs.length} source${p.refs.length === 1 ? '' : 's'} ${icon('ChevronDown', 14)}</button>`
    : '';
  const path = p.routes
    .map(
      ({ route, valid }, j) =>
        `<details><summary>${icon('Route')} ${p.routes.length > 1 ? 'Path ' + (j + 1) : 'Family path'} · ${valid ? 'Supported' : 'Provisional'}</summary>${route
          .slice()
          .reverse()
          .map(
            (id, k) =>
              `<button data-person="${id}" class="pathItem ${P[route.at(-k - 2)]?.parents.find(([pid]) => pid === id)?.[1] || P[id].grade}"><b></b>${safe(P[id].name)}</button>`,
          )
          .join('')}</details>`,
    )
    .join('');
  panel.innerHTML = `<div class="panelBar">${P[old] && old !== p.id ? `<button class="prev" data-act="previous">${icon('ChevronLeft', 16)} <span>${safe(P[old].name)}</span></button>` : '<span class="profileLabel">Profile</span>'}<div>${btn('share', 'Share2', 'Share profile')}${btn('close', 'X', 'Close profile')}</div></div>
 <div class="profile"><div class="portrait">${stamp(p)}<div><h2 id="personName">${safe(p.name)}</h2><span>${safe([p.years, p.age != null ? 'Age ' + p.age : ''].filter(Boolean).join(' · '))}</span></div></div>
 <div class="meta">${badge(p.grade)} <span>${p.side} · ${gen(p.level)}</span></div>
 ${p.children.some(([, grade]) => grade !== p.grade) ? '<p class="caution">The evidence differs by child. See Family connections below for each relationship.</p>' : ''}
 <div class="profileActions"><button class="primary" data-act="locate">${icon('Network')} Show in tree</button>${p.id === 1 ? '' : '<button class="controls" data-act="trace">' + icon('Route', 16) + ' Trace line</button>'}</div>
 ${portrait}
 ${sourceJump}
 ${path}
 ${!p.supported ? '<p class="caution">At least one link on the way to this person needs more evidence.</p>' : ''}
 ${life ? '<h3>Life & places</h3>' + life : ''}
 ${p.notes.length ? '<h3>From the records</h3>' + p.notes.map((t) => '<p>' + safe(t) + '</p>').join('') : ''}
 ${p.grade === 'family' && p.refs.length ? '<small>Family testimony supplies the relationship. Linked records provide additional context.</small>' : ''}
 ${p.private ? '<small class="privacy">Personal dates are private.</small>' : ''}
 <h3>Family connections</h3>${people('Parents', p.parents)}${people(
   'Co-parents',
   p.mates.map((i) => [i]),
 )}${people('Children on this tree', p.children)}
 ${sources ? `<h3 id="profileRefs" tabindex="-1">Sources · ${p.refs.length}</h3><small>Open a record to check the details. Indexes and compiled trees are research leads.</small><div class="sources">${sources}</div>` : '<p>This entry comes from family testimony. No public record is linked.</p>'}
 </div>`;
  panel.insertAdjacentHTML('beforeend', contactNote());
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
  panel.querySelector('[data-act=close]').focus({ preventScroll: true });
}
function closeProfile() {
  navigate(state.view, 0, true);
}
function changeFilters(origin) {
  state.trace = 0;
  const options = $('#modal').open;
  const scroll = $('#modal').scrollTop;
  const { grade, side, act } = origin.dataset;
  sourceState.limit = sourceBatch;
  render();
  syncFilters();
  if (options) {
    filterPanel();
    $('#modal').scrollTop = scroll;
    $('#modal').onclose = () => {
      $('#modal').onclose = null;
      $('#status [data-act=filter]').focus({ preventScroll: true });
    };
  }
  const selector = grade ? `[data-grade="${grade}"]` : side ? `[data-side="${side}"]` : `[data-act="${act}"]`;
  (options ? $('#modal') : document).querySelector(selector)?.focus({ preventScroll: true });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button,a');
  if (!b) return;
  if (b.dataset.paper) return openPaper(b);
  const { act, side, grade, person } = b.dataset;
  // Let readers copy a name or a passage without opening the profile.
  if (person && e.detail) {
    const selection = window.getSelection();
    if (
      selection &&
      !selection.isCollapsed &&
      b.contains(selection.anchorNode) &&
      b.contains(selection.focusNode)
    )
      return;
  }
  if (side) {
    state.side = side;
    changeFilters(b);
    return;
  }
  if (grade) {
    if (!toggle(grade)) {
      const message = 'Keep one evidence type selected.';
      if ($('#modal').open) $('#filterHint').textContent = message;
      else toast(message);
      return;
    }
    changeFilters(b);
    return;
  }
  if (person) {
    if ($('#modal').open) $('#modal').close();
    if (!allowed(P[person])) toast('Showing both sides and all evidence types');
    navigate(state.view, +person);
    return;
  }
  if (b.matches('nav a,.brand')) {
    e.preventDefault();
    const v = b.hash.slice(1);
    if (b.classList.contains('brand')) {
      clearFilters();
      if (state.view === 'tree') render();
    }
    if (v === 'tree' && state.view === 'tree' && !state.id) {
      if (state.trace) {
        state.trace = 0;
        render();
      } else homeTree();
    }
    navigate(v);
    return;
  }
  switch (act) {
    case 'previous':
      history.back();
      break;
    case 'lock':
      familyAccess.forget();
      break;
    case 'share':
      share();
      break;
    case 'copyLink':
      copyLink(b);
      break;
    case 'refs':
      $('#profileRefs').focus({ preventScroll: true });
      $('#profileRefs').scrollIntoView({ block: 'start' });
      break;
    case 'clearSearch': {
      const input = b.closest('.searchField').querySelector('input');
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      if (!e.detail) input.focus({ preventScroll: true });
      break;
    }
    case 'clear':
      sourceState.limit = sourceBatch;
      sourceState.type = 'All sources';
      sourceState.q = '';
      clearFilters();
      viewState.kind = 'All events';
      viewState.era = 'All years';
      viewState.query = '';
      viewState.exact = '';
      viewState.placeKind = 'All places';
      viewState.region = '';
      render();
      syncFilters();
      break;
    case 'search':
      searchBox();
      break;
    case 'filter':
      filterPanel();
      break;
    case 'info':
      guide();
      break;
    case 'reset':
      state.active = new Set(all);
      state.sure = false;
      changeFilters(b);
      break;
    case 'sure':
      state.sure = !state.sure;
      state.active = new Set(state.sure ? ['family', 'supported'] : all);
      changeFilters(b);
      break;
    case 'close':
      closeProfile();
      break;
    case 'closeModal':
      $('#modal').close();
      break;
    case 'trace': {
      const id = state.id;
      clearFilters();
      state.trace = id;
      history.pushState({}, '', routeHash('tree', 0));
      route(false, true);
      break;
    }
    case 'untrace': {
      let id = state.trace;
      state.trace = 0;
      render();
      syncFilters();
      if (id) locate(id, false);
      break;
    }
    case 'locate': {
      let id = state.id;
      if (state.trace) {
        state.trace = 0;
        render();
      }
      navigate('tree');
      locate(id, false);
      break;
    }
    default:
      if (state.view === 'tree') treeAction(act, b);
      else viewAction(act, b);
  }
});
// Keep the keyboard open while editing, without opening it for a prefilled search.
document.addEventListener('pointerdown', (e) => {
  if (e.target.closest('[data-act="clearSearch"]')) e.preventDefault();
});
$('#panel').oncancel = (e) => {
  e.preventDefault();
  closeProfile();
};
for (const dialog of $$('#panel,#modal')) {
  dialog.onclick = (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
      if (dialog.id === 'panel') closeProfile();
      else dialog.close();
    }
  };
}
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if ($('#modal').open) {
    if ($('#modal').className === 'finder' && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
      let opts = $$('#find,#results button'),
        i = opts.indexOf(document.activeElement);
      opts[Math.min(opts.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus();
      e.preventDefault();
    }
    return;
  }
  if (e.target.matches('input,select,textarea')) return;
  if (e.key === '/') {
    e.preventDefault();
    searchBox();
    return;
  }
  if (!state.id && state.view === 'tree') treeKey(e);
});
document.body.classList.remove('locked');
window.addEventListener('hashchange', () => route());
route();
