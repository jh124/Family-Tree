'use strict';
const viewState = {
  query: '',
  exact: '',
  sort: 'Surname',
  era: 'All years',
  kind: 'All events',
  region: '',
  placeKind: 'All places',
};
function select(id, opts, value, label) {
  return `<label class="select"><select id="${id}" aria-label="${label}">${opts.map((k) => `<option ${value === k ? 'selected' : ''}>${safe(k)}</option>`).join('')}</select>${icon('ChevronDown', 16)}</label>`;
}
function empty(msg = 'No people match these filters.') {
  return `<div class="empty">${icon('Search', 28)}<p>${msg}</p><button class="controls" data-act="clear">Clear filters</button></div>`;
}
function layout(title, desc, html) {
  $('#page').innerHTML =
    `<div class="sheet"><h1>${title}</h1><p class="intro">${desc}</p>${html}<div class="end"><button data-act="info">${icon('BookOpen', 16)} About the archive</button> <span>Harper &amp; Foster</span></div></div>`;
}
function renderView() {
  switch (state.view) {
    case 'people':
      people();
      break;
    case 'timeline':
      timeline();
      break;
    case 'places':
      places();
      break;
    case 'stats':
      statistics();
      break;
    case 'sources':
      bibliography();
      break;
  }
}
function people() {
  layout(
    'Family directory',
    'Search these branches by name, year or place. Select a person to follow their family connections.',
    `<div class="listTools"><label>${icon('Search', 18)}<input id="filterPeople" type="search" aria-label="Filter directory" placeholder="Filter people" value="${safe(viewState.query)}"></label>
 ${select('sort', ['Surname', 'First name', 'Generation', 'Earliest birth', 'Latest birth', 'Longest life'], viewState.sort, 'Sort by')}</div>
 <div id="directory"></div>`,
  );
  const fill = () => {
    let arr = visible.filter((p) =>
      viewState.exact ? p.surname === viewState.exact : match(p, viewState.query),
    );
    arr.sort((a, b) => {
      switch (viewState.sort) {
        case 'Surname':
          return (
            Number(!a.surname) - Number(!b.surname) || a.surname.localeCompare(b.surname) || byName(a, b)
          );
        case 'Generation':
          return a.level - b.level || a.id - b.id;
        case 'Earliest birth':
          return (year(a.birth) || 9999) - (year(b.birth) || 9999) || byName(a, b);
        case 'Latest birth':
          return year(b.birth) - year(a.birth) || byName(a, b);
        case 'Longest life':
          return (b.days || 0) - (a.days || 0) || byName(a, b);
        default:
          return byName(a, b);
      }
    });
    $('#directory').innerHTML = arr.length
      ? `<div class="dirRow labels"><span>Name · ${arr.length}</span><span>Life dates</span><span>Branch</span><span>Recorded place</span><span>Evidence</span><span></span></div>` +
        arr
          .map(
            (p) =>
              `<button class="dirRow" data-person="${p.id}"><span>${stamp(p)}<strong>${safe(p.name)}</strong></span><span>${safe(p.years || '—')}${p.age != null ? ' · ' + p.age + ' yrs' : ''}</span><span>${p.side}<small>${gen(p.level)}</small></span><span>${safe(p.loc[0] || '—')}</span>${badge(p.grade)}${icon('ChevronRight', 16)}</button>`,
          )
          .join('')
      : empty();
  };
  $('#filterPeople').oninput = (e) => {
    viewState.exact = '';
    viewState.query = e.target.value;
    fill();
  };
  $('#sort').onchange = (e) => {
    viewState.sort = e.target.value;
    fill();
  };
  fill();
}
const months = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
const orderedDate = (dt) =>
  year(dt) * 10000 +
  (months.findIndex((m) => dt.includes(m)) + 1) * 100 +
  Number(dt.match(/^(\d{1,2}) /)?.[1] || 0);
function eventsList() {
  return visible.flatMap((p) =>
    p.events.map(([type, date, place]) => ({
      p,
      type,
      date,
      place,
      y: year(date),
      area: place.split(', ').at(-1),
    })),
  );
}
function timeline() {
  let seen = new Set();
  const arr = eventsList()
    .filter((e) => e.y)
    .sort((a, b) => orderedDate(a.date) - orderedDate(b.date))
    .filter((e) => {
      if (e.type === 'Marriage') {
        let ids = [
          e.p.id,
          ...e.p.mates.filter(
            (i) => allowed(P[i]) && P[i].events.some((a) => a[0] === 'Marriage' && a[1] === e.date),
          ),
        ].sort();
        let k = ids.join('+') + e.date;
        if (seen.has(k)) return false;
        seen.add(k);
        e.names = ids.map((i) => P[i].name).join(' & ');
      }
      return true;
    });
  const era = (e) => Math.floor(e.y / 100) * 100 + 's';
  let eras = ['All years', ...unique(arr.map(era))];
  if (!eras.includes(viewState.era)) viewState.era = eras[0];
  let types = ['All events', ...unique(arr.map((e) => e.type)).sort()];
  if (!types.includes(viewState.kind)) viewState.kind = types[0];
  let list = arr.filter(
    (e) =>
      (viewState.era === eras[0] || era(e) === viewState.era) &&
      (viewState.kind === types[0] || e.type === viewState.kind),
  );
  let block = '',
    decade;
  for (const e of list) {
    let d = Math.floor(e.y / 10) * 10;
    if (decade !== d) {
      block += `<h2>${d}s</h2>`;
      decade = d;
    }
    block += `<button class="moment ${e.p.grade}" data-person="${e.p.id}"><time>${safe(pretty(e.date))}</time><span class="dot"></span><span><small>${safe(e.type)}${e.place ? ' · ' + safe(e.place) : ''}</small><strong>${safe(e.names || e.p.name)}</strong></span>${icon('ChevronRight', 16)}</button>`;
  }
  layout(
    'Family timeline',
    'Dated events from both family records and historical sources. “c.” means the year is approximate.',
    `<div class="listTools">${select('era', eras, viewState.era, 'Century')}${select('kind', types, viewState.kind, 'Event type')}<small>${list.length} events</small></div><div class="chronicle">${block || empty('No events match this selection.')}</div>`,
  );
  for (let key of ['era', 'kind'])
    $('#' + key).onchange = (e) => {
      viewState[key] = e.target.value;
      timeline();
    };
}
const markers = {
  Texas: [-99, 31.4],
  France: [2.3, 46.6],
  Georgia: [-83.5, 32.6],
  Tennessee: [-86, 35.9],
  Florida: [-81.8, 27.6],
  Virginia: [-78.6, 37.6],
  'North Carolina': [-77.8, 35.4],
  'South Carolina': [-80.7, 33.7],
  Massachusetts: [-71.3, 42.2],
  'New Hampshire': [-71.6, 43.9],
  England: [-1.5, 52.6],
  Scotland: [-4.2, 56.4],
  Ireland: [-6, 54.5],
  Ghana: [-1.2, 7.9],
  Sudan: [30.1, 15.8],
  Ethiopia: [39.9, 9.1],
};
const zones = [
  ['United States', -104, 49, 41, 26],
  ['Europe', -14, 60, 26, 16],
  ['Africa', -22, 32, 82, 42],
];
function zonesFor(region) {
  return ['Scotland', 'England', 'Ireland', 'France'].includes(region)
    ? 1
    : ['Ethiopia', 'Ghana', 'Sudan'].includes(region)
      ? 2
      : 0;
}
function regionMap(groups) {
  const current = zonesFor(viewState.region),
    [label, x, y, w, h] = zones[current];
  let pins = groups
    .filter(([r]) => zonesFor(r) === current && markers[r])
    .map(([r, list]) => {
      let [a, b] = markers[r],
        qty = unique(list.map((e) => e.p)).length;
      return `<button class="pin" data-region="${r}" title="${r} · ${qty} people" aria-label="${r}, ${qty} people" aria-pressed="${viewState.region === r}" style="left:${(100 * (a - x)) / w}%;top:${(100 * (y - b)) / h}%">${qty}</button>`;
    })
    .join('');
  return `<div class="atlas"><div class="zoneNav">${zones.map(([lab], j) => `<button data-zone="${j}" ${groups.some(([r]) => zonesFor(r) === j) ? '' : 'disabled'} aria-pressed="${j === current}">${lab}</button>`).join('')}</div>
 <div class="map"><svg aria-label="Map of ${label}" role="img" viewBox="${x * 100} ${-y * 100} ${w * 100} ${h * 100}" preserveAspectRatio="none"><path fill-rule="evenodd" d="${coasts[0]}"/>${!current ? '<path d="' + coasts[1] + '"/>' : ''}</svg>${pins}</div>
 <small>${icon('MapPin', 15)} Markers show regional totals. Select a region to see individual places.</small></div>`;
}
function places() {
  const events = eventsList().filter(
    (e) =>
      e.place &&
      (viewState.placeKind === 'All places' ||
        (viewState.placeKind === 'Birthplaces'
          ? e.type === 'Birth' || e.type === 'Reported birthplace'
          : /Census|Residence|School|Childhood|Settlement|work|Ministry|practice/.test(e.type))),
  );
  const areas = new Map();
  for (const e of events) {
    if (!areas.has(e.area)) areas.set(e.area, []);
    areas.get(e.area).push(e);
  }
  const count = (l) => unique(l.map((e) => e.p)).length;
  const groups = [...areas].sort((a, b) => count(b[1]) - count(a[1]) || a[0].localeCompare(b[0]));
  if (!areas.has(viewState.region)) viewState.region = groups[0]?.[0] || '';
  let region = viewState.region;
  const options = select(
    'placeKind',
    ['All places', 'Birthplaces', 'Life & work'],
    viewState.placeKind,
    'Type of place',
  );
  let content = '';
  if (region) {
    const list = areas.get(region),
      locales = unique(list.map((e) => e.place)).sort();
    content = `<div class="geo"><section>${regionMap(groups)}<div class="regions">${groups.map(([r, l]) => `<button data-region="${safe(r)}" aria-pressed="${region === r}">${safe(r)} <span>${count(l)}</span></button>`).join('')}</div></section>
  <section class="box placesList"><div class="spread"><h2>${safe(region)}</h2><small>${count(list)} ${count(list) === 1 ? 'person' : 'people'}</small></div>
  ${locales
    .map(
      (loc) =>
        `<h4>${safe(loc)}</h4>` +
        unique(list.filter((e) => e.place === loc).map((e) => e.p))
          .sort(byName)
          .map((p) =>
            row(
              p,
              list
                .filter((e) => e.p === p && e.place === loc)
                .map((e) => e.type + (e.date ? ' · ' + pretty(e.date) : ''))
                .join(' / '),
            ),
          )
          .join(''),
    )
    .join('')}</section></div>`;
  }
  layout(
    'Family places',
    'Explore birthplaces, homes, and places of work. A census shows where someone lived at a particular time. The records rarely establish where they spent most of their life.',
    `<div class="listTools">${options}<small>${count(events)} people with matching place records</small></div>` +
      (content || empty('No place records in this selection.')),
  );
  $('#placeKind').onchange = (e) => {
    viewState.placeKind = e.target.value;
    places();
  };
}
function statistics() {
  const { highlights, familyCounts } = archive;
  if (!visible.length) return layout('Family statistics', '', empty());
  const ranked = visible.filter((p) => p.days).sort((a, b) => b.days - a.days);
  const surnames = new Map();
  for (let p of visible) if (p.surname) surnames.set(p.surname, (surnames.get(p.surname) || 0) + 1);
  const top = [...surnames].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);
  const supported = visible.filter((p) => p.supported),
    oldest = supported.length ? Math.max(...supported.map((p) => p.level)) : 0;
  const facts = highlights.filter(([i]) => P[i] && allowed(P[i]));
  const largest = familyCounts.filter(([i]) => P[i] && allowed(P[i])).sort((a, b) => b[1] - a[1]);
  const cards = [
    [visible.length, 'People'],
    [surnames.size, 'Surnames'],
    [supported.length, 'On supported paths'],
    [unique(visible.flatMap((p) => p.refs)).length, 'Sources cited'],
  ];
  const bars = top
    .map(
      ([name, c]) =>
        `<button data-surname="${safe(name)}"><span>${safe(name)}</span><i><em style="width:${(c / top[0][1]) * 100}%"></em></i><b>${c}</b></button>`,
    )
    .join('');
  layout(
    'Family statistics',
    'Counts follow your branch and evidence filters. Each person counts once, even when several lines lead to them.',
    `<section class="totals">${cards.map(([num, label]) => `<div><strong>${num.toLocaleString()}</strong><span>${label}</span></div>`).join('')}</section>
 <div class="duo">
 <section class="box"><h2>Longest recorded lives</h2><small>Ranked by days lived for the ${ranked.length} people with complete birth and death dates.</small>
 ${
   ranked
     .slice(0, 5)
     .map(
       (p) =>
         `<div class="lifeStat">${row(p, p.years, `<strong class="age">${p.age} yrs</strong>`)}${citations(unique(p.events.filter((e) => ['Birth', 'Death'].includes(e[0])).flatMap((e) => e[3] || [])))}</div>`,
     )
     .join('') || '<p>No complete date pairs in this selection.</p>'
 }</section>
 <section class="box"><h2>Most common surnames</h2><small>Select a name to explore the directory.</small><div class="bars">${bars || 'No recorded surnames.'}</div></section>
 ${
   largest.length
     ? `<section class="box"><h2>Most recorded children</h2><small>Selected counts from family histories, wills and censuses. The tree follows direct ancestors, so other families may have been larger.</small>
 ${largest
   .filter((a) => a[1] === largest[0][1])
   .map(
     ([id, count, t]) =>
       `<div class="countBlock"><button data-person="${id}" class="childCount"><strong>${count}</strong><span>${safe(t)}</span>${icon('ChevronRight', 16)}</button>${citations(childSources[id])}</div>`,
   )
   .join('')}</section>`
     : ''
 }
 ${
   supported.length
     ? `<section class="box"><h2>Furthest supported generation</h2><small>${gen(oldest)} · ${oldest} generations back in this selection</small>${supported
         .filter((p) => p.level === oldest)
         .map((p) => row(p))
         .join('')}</section>`
     : ''
 }
 </div>
 ${facts.length ? '<h2 class="sectionTitle">People & stories</h2><div class="stories">' + facts.map(([i, k, title, story]) => `<article class="box story"><button data-person="${i}"><div class="spread">${icon(k, 25)}${badge(P[i].grade)}</div><h3>${title}</h3><p>${story}</p><div class="spread"><strong>${safe(P[i].name)}${P[i].supported ? '' : ' · Provisional path'}</strong>${icon('ChevronRight', 16)}</div></button>${citations(storySources[i])}</article>`).join('') + '</div>' : ''}`,
  );
}
function viewAction(act, b) {
  let { region, zone, surname } = b.dataset;
  if (region || zone) {
    const pick =
      region || $$('.regions button').find((btn) => zonesFor(btn.dataset.region) === +zone)?.dataset.region;
    if (pick) {
      viewState.region = pick;
      places();
      if (innerWidth < 800 && region) $('.placesList').scrollIntoView({ block: 'start' });
    }
  }
  if (surname) {
    viewState.exact = surname;
    viewState.query = surname;
    viewState.sort = 'Surname';
    navigate('people');
  }
}
