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
  supported: ['Supported', 'Documents or several matching sources support this relationship.'],
  family: ['Family', 'The family supplied this relationship directly.'],
  probable: ['Probable', 'Several clues agree, but an independent check is still needed.'],
  published: [
    'Published',
    'A family history or published pedigree reports the relationship. Its evidence needs review.',
  ],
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
    .replace(' AND ', '–')
    .replace(/[A-Z]{3}/g, (s) => s[0] + s.slice(1).toLowerCase());
const year = (s) => +(s?.match(/\d{4}/)?.[0] || 0);
const short = (s) => pretty(s).replace(/^([0-9]+ )?([A-Z][a-z]{2}) /, '');
const initial = (p) => p.name[0] + (p.surname[0] || '');
const stamp = (p, g = p.grade) => `<span class="stamp ${g}">${safe(initial(p))}</span>`;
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
const distinct = (a, key) => [...new Map(a.map((d) => [key(d), d])).values()];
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
  return `<div class="gradeList">${all.map((g) => `<button data-grade="${g}" class="${g}" aria-pressed="${state.active.has(g)}" title="${grades[g][1]}"><b>${icon('Check', 11)}</b>${grades[g][0]} <span>${eligible.filter((p) => p.grade === g).length}</span></button>`).join('')}</div>`;
}
function toggle(g) {
  if (state.sure && state.active.has(g)) state.sure = false;
  if (state.active.has(g)) {
    if (state.active.size === 1) return toast('Keep one evidence type selected.');
    state.active.delete(g);
  } else state.active.add(g);
  if (g === 'published' || g === 'probable') state.sure = false;
}
function toolbar() {
  $('#sides').innerHTML = state.trace
    ? `<button class="leaveTrace" data-act="untrace">${icon('X', 15)} Full tree</button><span class="traceName">${safe(P[state.trace].name)}</span>`
    : ['Both sides', 'Harper', 'Foster']
        .map((s) => `<button data-side="${s}" aria-pressed="${state.side === s}">${s}</button>`)
        .join('');
  let levels = unique(
    visible.flatMap((p) => p.routes.filter((r) => !state.sure || r.valid).map((r) => r.route.length)),
  ).length;
  $('#status').innerHTML =
    `<span id="counts">${visible.length} ${visible.length === 1 ? 'person' : 'people'} <i>·</i> ${levels} generation${levels === 1 ? '' : 's'}</span>
 <button class="controls ${state.active.size < 4 || state.sure ? 'applied' : ''}" data-act="filter">${icon('SlidersHorizontal', 16)} <span>${state.sure ? 'Supported paths' : 'Filters'}</span>${state.active.size < 4 ? ' (' + state.active.size + ')' : ''}</button>`;
}
let timer;
function toast(msg) {
  clearTimeout(timer);
  $('#toast').textContent = msg;
  $('#toast').className = 'show';
  timer = setTimeout(() => ($('#toast').className = ''), 2700);
}
function routeHash(view, id) {
  return '#' + view + (id ? '/' + id : '');
}
function share() {
  const { view, id } = state;
  // Even an offline copy should give relatives a link to the public archive.
  const url = 'https://jh124.github.io/Family-Tree/' + (location.hash ? routeHash(view, id) : '');
  const target = id ? P[id].name : 'Harper & Foster · ' + links[view][0];
  modal(
    `<div class="modalHead"><h2>Share ${id ? 'profile' : 'page'}</h2>${btn('closeModal', 'X', 'Close')}</div>
    <div class="shareTarget"><strong>${safe(target)}</strong><small>Scan with your camera or copy the link.</small></div>
    <div class="shareQR"></div>
    <textarea id="shareLink" aria-label="Link to share" rows="2" readonly>${safe(url)}</textarea>
    <button class="primary" data-act="copyLink" aria-live="polite">${icon('Copy')} Copy link</button>
    <small id="copyHint" role="status"></small>`,
    'sharing',
  );
  const field = $('#shareLink');
  field.onclick = () => field.select();
  // Keep the link usable even if the QR script was blocked.
  if (typeof qrcode === 'function') {
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    $('.shareQR').innerHTML = qr.createSvgTag({ scalable: true, title: 'QR code for ' + target });
  } else {
    $('.shareTarget small').textContent = 'Copy the link to share it with your family.';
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
    `<button data-act="search" class="searchButton" aria-label="Search all people">${icon('Search', 18)}<span>Find a person</span><kbd>/</kbd></button>${btn('share', 'Share2', 'Share page')}${btn('info', 'CircleHelp', 'Archive guide', 'help')}${btn('lock', 'LockKeyhole', 'Lock and forget this browser')}`;
}
function render(reset = true) {
  recompute();
  header();
  toolbar();
  document.body.dataset.view = state.view;
  document.title = (state.id ? P[state.id].name : links[state.view][0]) + ' · Harper & Foster';
  if (state.view === 'tree') drawTree(reset);
  else {
    treeCleanup();
    renderView();
    if (reset) window.scrollTo(0, 0);
  }
}
function navigate(view, id = 0, replace = false) {
  const hash = routeHash(view, id);
  if (location.hash !== hash) history[replace ? 'replaceState' : 'pushState']({ profile: id }, '', hash);
  route();
}
function route() {
  let [view, key] = location.hash.slice(1).split('/');
  if (!Object.hasOwn(links, view)) view = 'tree';
  let id = parseInt(key, 10) || 0;
  if (!P[id]) id = 0;
  if (key && (!id || key !== String(id))) history.replaceState({ profile: id }, '', routeHash(view, id));
  let reset = state.view !== view || !$('#page').dataset.ready;
  if (state.trace && (view !== 'tree' || (id && !traced(P[id])))) {
    state.trace = 0;
    reset = true;
  }
  if (id && !allowed(P[id])) {
    clearFilters();
    reset = true;
  }
  if ($('#modal').open) $('#modal').close();
  let old = state.id;
  state.id = id;
  state.view = view;
  if (reset) {
    render();
    $('#page').dataset.ready = 1;
  }
  if (id) {
    if (view === 'tree') locate(id, true);
    showPerson(P[id], old);
  } else {
    $('#panel').close();
    $('#scrim').hidden = true;
    if (!reset && view === 'tree' && old) unfocus();
    if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
    lastFocus = null;
  }
  document.title = (id ? P[id].name : links[view][0]) + ' · Harper & Foster';
}
function modal(html, mode) {
  const d = $('#modal');
  d.className = mode;
  d.innerHTML = html;
  d.setAttribute('aria-label', d.querySelector('h2')?.textContent || 'Find a person');
  if (!d.open) d.showModal();
}
function filterPanel() {
  modal(
    `<div class="modalHead"><h2>Evidence filters</h2>${btn('closeModal', 'X', 'Close')}</div>
 <button class="switchRow" data-act="sure" role="switch" aria-checked="${state.sure}"><span><strong>Supported paths only</strong><small>Every link back to the youngest generation must have family or documentary support.</small></span><i></i></button>
 <h3>Individual relationships</h3><p>Colors describe the immediate link to a child. A well-supported link can sit on an uncertain branch.</p>
 ${all.map((g) => `<button data-grade="${g}" class="option ${g}" aria-pressed="${state.active.has(g)}"><b>${icon('Check', 13)}</b><span>${grades[g][0]} · ${eligible.filter((p) => p.grade === g).length}<small>${grades[g][1]}</small></span></button>`).join('')}
 <div class="spread"><button data-act="reset">Reset filters</button><button class="primary" data-act="closeModal">Show ${visible.length} people</button></div>`,
    'options',
  );
}
function guide() {
  modal(
    `<div class="modalHead"><h2>Our family archive</h2>${btn('closeModal', 'X', 'Close')}</div>
 <p>The Harper and Foster lines meet at the bottom of the tree. Follow the branches upward to travel back in time.</p>
 ${archive.recent?.length ? '<h3>Recent findings</h3>' + archive.recent.slice(0,5).map(([id,title]) => row(P[id],title)).join('') : ''}
 ${archive.recent?.length > 5 ? '<details><summary>Earlier findings (' + (archive.recent.length-5) + ')</summary>' + archive.recent.slice(5).map(([id,title]) => row(P[id],title)).join('') + '</details>' : ''}
 <h3>Getting around</h3><p>Drag the canvas or use the arrow keys to move. Scroll, pinch, or use + and − to zoom. Select a name to see relatives, places and sources. Use the small chevrons to follow parents.</p>
 <p>Select Trace line on a profile to isolate its paths down the tree. Use the house to return to recent generations and the frame to fit the whole tree. The search shortcut is <kbd>/</kbd>. Select Share to scan a QR code or copy a link to this page or profile. Relatives will need the family password the first time they visit. Use the lock to forget this browser.</p>
 <h3>Reading the records</h3><p>Some relatives appear on multiple branches. Each person counts once. Generation labels count from the youngest entry. The family tree records direct ancestors, so many siblings and children are absent.</p>
 <p>Colors indicate the evidence for a relationship. A dashed line bridges relatives hidden by a filter. “c.” marks an estimated date. Two years separated by a slash reflect old calendar conventions. Some personal details are withheld for living people.</p>
 <button data-act="filter" class="controls">${icon('SlidersHorizontal')} Evidence guide & filters</button>
 <h3>About the archive</h3><p>Harper &amp; Foster family research · ${safe(archive.asOf || 'December 2026')}. Sources include census schedules, wills, vital records, family recollections and published genealogies. Some external archives require an account.</p>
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
    `<div class="findInput">${icon('Search', 21)}<input id="find" type="search" placeholder="Search by name, year or place" autocomplete="off" aria-label="Search all people">${btn('closeModal', 'X', 'Close')}</div><div id="results"></div>`,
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
      `<div class="eyebrow">${q ? list.length + ' matches across both sides' : 'Explore the archive'}</div>` +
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
  if (!panel.open) {
    lastFocus = document.activeElement;
    panel.show();
    $('#scrim').hidden = false;
  }
  const people = (label, items) =>
    items.length
      ? `<h4>${label}</h4>${items.map(([i, g]) => row(P[i], P[i].years || P[i].side, g ? badge(g) : '')).join('')}`
      : '';
  const life = p.events
    .slice()
    .sort((a, b) => (year(a[1]) || 9999) - (year(b[1]) || 9999))
    .map(
      ([k, d, loc, refs]) =>
        `<div class="event"><span>${safe(k)}</span><div>${safe(pretty(d))}${loc ? `<small>${safe(loc)}</small>` : ''}${refs?.length ? citations(refs) : p.refs.length ? '<button class=general data-act=refs>Profile sources</button>' : ''}</div></div>`,
    )
    .join('');
  const sources = p.refs.map(primaryLink).join('');
  const sourceJump = sources
    ? `<button class="sourceJump" data-act="refs">${icon('BookOpen', 16)} View ${p.refs.length} sources ${icon('ChevronDown', 14)}</button>`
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
  panel.innerHTML = `<div class="panelBar">${old && old !== p.id ? `<button class="prev" data-person="${old}">${icon('ChevronLeft', 16)} ${safe(P[old].name)}</button>` : '<span class="eyebrow">Family record</span>'}<div>${btn('share', 'Share2', 'Share profile')}${btn('close', 'X', 'Close profile')}</div></div>
 <div class="profile"><div class="portrait">${stamp(p)}<div><h2 id="personName">${safe(p.name)}</h2><span>${safe([p.years, p.age != null ? 'Age ' + p.age : ''].filter(Boolean).join(' · '))}</span></div></div>
 <div class="meta">${badge(p.grade)} <span>${p.side} · ${gen(p.level)}</span></div>
 ${p.children.some(([, grade]) => grade !== p.grade) ? '<p class="caution">The evidence differs by child. See Family connections below for each relationship.</p>' : ''}
 <div class="profileActions"><button class="primary" data-act="locate">${icon('Network')} Show in tree</button>${p.id === 1 ? '' : '<button class="controls" data-act="trace">' + icon('Route', 16) + ' Trace line</button>'}</div>
 ${sourceJump}
 ${path}
 ${!p.supported ? '<p class="caution">At least one link on the way to this person needs more evidence.</p>' : ''}
 ${life ? '<h3>Life & places</h3>' + life : ''}
 ${p.notes.length ? '<h3>From the records</h3>' + p.notes.map((t) => '<p>' + safe(t) + '</p>').join('') : ''}
 ${p.grade === 'family' && p.refs.length ? '<small>Family testimony supplies the relationship. Linked records provide additional context.</small>' : ''}
 ${p.private ? '<small class="privacy">Personal dates are kept private on this profile.</small>' : ''}
 <h3>Family connections</h3>${people('Parents', p.parents)}${people(
   'Co-parents',
   p.mates.map((i) => [i]),
 )}${people('Children on this tree', p.children)}
 ${sources ? `<h3 id="profileRefs" tabindex="-1">Sources · ${p.refs.length}</h3><small>Open a record to check the details. Indexes and compiled trees are research leads.</small><div class="sources">${sources}</div>` : '<p>Family testimony is the only source for this entry. No independent public record is linked.</p>'}
 </div>`;
  panel.insertAdjacentHTML('beforeend', contactNote());
  panel.scrollTop = 0;
  panel.querySelector('[data-act=close]').focus({ preventScroll: true });
}
function closeProfile() {
  navigate(state.view, 0, true);
}
function changeFilters() {
  state.trace = 0;
  const options = $('#modal').open;
  if (state.id) closeProfile();
  render();
  if (options) filterPanel();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button,a');
  if (!b) return;
  const { act, side, grade, person } = b.dataset;
  if (side) {
    state.side = side;
    changeFilters();
    return;
  }
  if (grade) {
    toggle(grade);
    changeFilters();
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
    let v = b.hash.slice(1);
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
    case 'clear':
      sourceState.type = 'All sources';
      sourceState.q = '';
      clearFilters();
      viewState.kind = 'All events';
      viewState.era = 'All years';
      viewState.query = '';
      viewState.exact = '';
      viewState.placeKind = 'All places';
      render();
      break;
    case 'search':
      searchBox();
      break;
    case 'filter':
      if (state.trace) {
        state.trace = 0;
        render();
      }
      filterPanel();
      break;
    case 'info':
      guide();
      break;
    case 'reset':
      state.active = new Set(all);
      state.sure = false;
      changeFilters();
      break;
    case 'sure':
      state.sure = !state.sure;
      state.active = new Set(state.sure ? ['family', 'supported'] : all);
      changeFilters();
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
      navigate('tree');
      state.trace = id;
      render();
      locate(id, false);
      break;
    }
    case 'untrace': {
      let id = state.trace;
      state.trace = 0;
      render();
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
$('#scrim').onclick = closeProfile;
$('#modal').onclick = (e) => {
  if (e.target === $('#modal')) {
    let r = e.target.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      e.target.close();
  }
};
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
  if (state.id) {
    if (e.key === 'Escape') closeProfile();
    if (e.key === 'Tab') {
      const opts = $$('#panel button,#panel summary,#panel a').filter((b) => b.offsetWidth);
      if (e.shiftKey && e.target === opts[0]) {
        e.preventDefault();
        opts.at(-1).focus();
      }
      if (!e.shiftKey && e.target === opts.at(-1)) {
        e.preventDefault();
        opts[0].focus();
      }
    }
  } else if (state.view === 'tree') treeKey(e);
});
document.body.classList.remove('locked');
window.addEventListener('hashchange', route);
route();
