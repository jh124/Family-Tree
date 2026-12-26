'use strict';
const sorts = ['Surname', 'First name', 'Generation', 'Earliest birth', 'Latest birth', 'Longest life'];
const placeKinds = ['All places', 'Birthplaces', 'Life & work'];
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
function layout(title, tools, html) {
  $('#page').innerHTML = `<div class="sheet">
    <div class="pageHead"><h1>${title}</h1>${tools ? `<div class="listTools">${tools}</div>` : ''}</div>
    ${html}
    <div class="end"><button data-act="info">${icon('BookOpen', 16)} Archive guide</button></div></div>`;
}
function searchField(id, value, label, placeholder) {
  return `<div class="searchField">
    <label>${icon('Search', 18)}<input id="${id}" type="search" aria-label="${label}" placeholder="${placeholder}" value="${safe(value)}"${id === 'find' ? ' autocomplete="off"' : ''}></label>
    ${btn('clearSearch', 'X', 'Clear search')}
  </div>`;
}
function refreshView(draw, control) {
  draw();
  syncFilters();
  document.getElementById(control)?.focus({ preventScroll: true });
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
    searchField(
      'filterPeople',
      viewState.query,
      'Filter people by name, year or place',
      'Name, year or place',
    ) + select('sort', sorts, viewState.sort, 'Sort by'),
    '<div id="directory"></div>',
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
      ? `<div class="dirRow labels"><span>Name <span class="resultTotal" role="status">${arr.length.toLocaleString()}</span></span><span>Life dates</span><span>Branch</span><span>Recorded place</span><span>Evidence</span><span></span></div>` +
        arr
          .map(
            (p) =>
              `<button class="dirRow" data-person="${p.id}"><span>${stamp(p)}<strong>${safe(p.name)}</strong></span><span>${safe(p.years || (p.private ? 'Dates private' : '—'))}${p.age != null ? `<small>Age ${p.age}</small>` : ''}</span><span>${p.side}<small>${gen(p.level)}</small></span><span>${safe(p.loc[0] || '—')}</span>${badge(p.grade)}${icon('ChevronRight', 16)}</button>`,
          )
          .join('')
      : empty();
  };
  $('#filterPeople').oninput = (e) => {
    viewState.exact = '';
    viewState.query = e.target.value;
    syncFilters();
    fill();
  };
  $('#sort').onchange = (e) => {
    viewState.sort = e.target.value;
    syncFilters();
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
  const seen = new Set();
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
    const d = Math.floor(e.y / 10) * 10;
    if (decade !== d) {
      if (decade != null) block += '</div></section>';
      block += `<section class="decade"><h2>${d}s</h2><div>`;
      decade = d;
    }
    block += `<button class="moment ${e.p.grade}" data-person="${e.p.id}">
      <time>${safe(pretty(e.date))}</time><span class="dot"></span>
      <span><strong>${safe(e.names || e.p.name)}</strong>
      <small>${safe(e.type)}${e.place ? ' · ' + safe(e.place) : ''}</small></span>
      ${badge(e.p.grade)}${icon('ChevronRight', 16)}</button>`;
  }
  if (block) block += '</div></section>';
  layout(
    'Timeline',
    select('era', eras, viewState.era, 'Century') + select('kind', types, viewState.kind, 'Event type'),
    `<div class="listSummary"><span role="status">${list.length.toLocaleString()} event${list.length === 1 ? '' : 's'}</span><span>“c.” means approximately</span></div>
    <div class="chronicle">${block || empty('No events match these filters.')}</div>`,
  );
  for (const key of ['era', 'kind'])
    $('#' + key).onchange = (e) => {
      viewState[key] = e.target.value;
      refreshView(timeline, key);
    };
}
// Regional centers, with optional label positions to separate neighboring pins.
// The short leaders run from the region to the count, never to an individual address.
const markers = {
  Washington: [-120.6, 47.4],
  Texas: [-99, 31.4],
  Arkansas: [-92.5, 34.9, -94.5, 35.6],
  Georgia: [-83.5, 32.6, -85.5, 31.4],
  Tennessee: [-86, 35.9, -88.1, 36],
  Florida: [-81.8, 27.6, -81.4, 26.8],
  Virginia: [-78.6, 37.6, -78.3, 38.4],
  'West Virginia': [-80.6, 38.6, -84.1, 40.1],
  'North Carolina': [-79.4, 35.4, -72.4, 34.6],
  'South Carolina': [-80.7, 33.7, -78.6, 33.5],
  Pennsylvania: [-77.7, 40.9, -78, 43.1],
  Maryland: [-76.7, 39, -71, 39],
  Massachusetts: [-71.7, 42.2, -67.6, 42.9],
  'New Hampshire': [-71.6, 43.9, -72.3, 46.7],
  France: [2.3, 46.6],
  England: [-1.5, 52.6],
  Scotland: [-4.2, 56.4],
  Ireland: [-7, 53.6],
  Ghana: [-1.2, 7.9],
  Sudan: [30.1, 15.8],
  Ethiopia: [39.9, 9.1],
};
const zones = [
  ['United States', -126, 51, 62, 28],
  ['Europe', -14, 60, 26, 16],
  ['Africa', -22, 32, 82, 42],
];
function zonesFor(region) {
  if (!Object.hasOwn(markers, region)) return -1;
  return ['Scotland', 'England', 'Ireland', 'France'].includes(region)
    ? 1
    : ['Ethiopia', 'Ghana', 'Sudan'].includes(region)
      ? 2
      : 0;
}
function regionMap(groups) {
  const current = zonesFor(viewState.region);
  const tabs = zones
    .map(([lab], j) => {
      const entry = groups.find(([r]) => zonesFor(r) === j);
      return `<button ${entry ? `data-zone="${safe(entry[0])}"` : 'disabled'} aria-pressed="${j === current}">${lab}</button>`;
    })
    .join('');
  let map = '<p class="unmapped">The record gives no region for this place.</p>';
  if (current >= 0) {
    const [label, x, y, w, h] = zones[current];
    let pins = '',
      leaders = '';
    for (const [r, list] of groups) {
      if (zonesFor(r) !== current) continue;
      const [a, b, u = a, v = b] = markers[r];
      const qty = unique(list.map((e) => e.p)).length;
      const [wideX, wideY] = [a + (u - a) * 0.55, b + (v - b) * 0.55];
      if (a !== u || b !== v) {
        const leader = (toX, toY, cls) =>
          `<line class="${cls}" x1="${a * 100}" y1="${-b * 100}" x2="${toX * 100}" y2="${-toY * 100}"/>`;
        leaders +=
          leader(u, v, 'smallLeader') +
          leader(wideX, wideY, 'wideLeader') +
          `<circle class="origin" cx="${a * 100}" cy="${-b * 100}" r="21"/>`;
      }
      const desc = safe(r + ', ' + peopleCount(qty));
      pins += `<button class="pin" data-region="${safe(r)}" title="${desc}" aria-label="${desc}" aria-pressed="${viewState.region === r}" style="--pinX:${(100 * (u - x)) / w}%;--pinY:${(100 * (y - v)) / h}%;--wideX:${(100 * (wideX - x)) / w}%;--wideY:${(100 * (y - wideY)) / h}%">${qty}</button>`;
    }
    map = `<div class="map"><svg aria-label="Map of ${label}" role="img" viewBox="${x * 100} ${-y * 100} ${w * 100} ${h * 100}" preserveAspectRatio="none"><path fill-rule="evenodd" d="${coasts[0]}"/>${!current ? '<path d="' + coasts[1] + '"/>' : ''}${leaders}</svg>${pins}</div>`;
  }
  const choices = groups
    .map(([r, list]) => {
      const qty = unique(list.map((e) => e.p)).length;
      return `<option value="${safe(r)}" ${r === viewState.region ? 'selected' : ''}>${safe(r)} (${qty})</option>`;
    })
    .join('');
  return `<div class="atlas"><div class="zoneNav">${tabs}</div>${map}
    <div class="regionPicker"><label for="region">Region</label>
    <div class="select"><select id="region">${choices}</select>${icon('ChevronDown', 16)}</div></div></div>`;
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
  const options = select('placeKind', placeKinds, viewState.placeKind, 'Type of place');
  let content = '';
  if (region) {
    const list = areas.get(region),
      locales = unique(list.map((e) => e.place)).sort();
    content = `<div class="geo"><section>${regionMap(groups)}</section>
  <section class="box placesList"><div class="spread"><h2 tabindex="-1">${safe(region)}</h2><small>${peopleCount(count(list))}</small></div>
  ${locales
    .map(
      (loc) =>
        `<h3>${safe(loc)}</h3>` +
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
    'Places',
    options,
    `<div class="listSummary"><span>${peopleCount(count(events))} with place records</span><span>Map counts show people per region</span></div>` +
      (content || empty('No places match these filters.')),
  );
  $('#placeKind').onchange = (e) => {
    viewState.placeKind = e.target.value;
    refreshView(places, 'placeKind');
  };
  if ($('#region')) $('#region').onchange = (e) => chooseRegion(e.target.value, 'region');
}
function chooseRegion(region, action) {
  viewState.region = region;
  places();
  syncFilters();
  if (innerWidth < 800 && action !== 'zone') {
    $('.placesList h2').focus({ preventScroll: true });
    $('.placesList').scrollIntoView({ block: 'start' });
  } else {
    const selector = {
      region: '#region',
      zone: '[data-zone][aria-pressed=true]',
      pin: '.pin[aria-pressed=true]',
    };
    $(selector[action])?.focus({ preventScroll: true });
  }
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
        `<button data-surname="${safe(name)}"><span>${safe(name)}</span><i><em style="width:${(c / top[0][1]) * 100}%"></em></i><b>${c}</b>${icon('ChevronRight', 15)}</button>`,
    )
    .join('');
  layout(
    'Statistics',
    '<small>Each person counts once, even on multiple branches.</small>',
    `<section class="totals">${cards.map(([num, label]) => `<div><strong>${num.toLocaleString()}</strong><span>${label}</span></div>`).join('')}</section>
 <div class="duo">
 <section class="box"><h2>Longest recorded lives</h2><small>Ranked by days lived for ${peopleCount(ranked.length)} with full dates.</small>
 ${
   ranked
     .slice(0, 5)
     .map(
       (p) =>
         `<div class="lifeStat">${row(p, p.years, `<strong class="age">${p.age} yrs</strong>`)}${citations(unique(p.events.filter((e) => ['Birth', 'Death'].includes(e[0])).flatMap((e) => e[3] || [])))}</div>`,
     )
     .join('') || '<p>No complete date pairs in this selection.</p>'
 }</section>
 <section class="box"><h2>Most common surnames</h2><small>Select a surname to see who shares it.</small><div class="bars">${bars || 'No recorded surnames.'}</div></section>
 ${
   largest.length
     ? `<section class="box"><h2>Most recorded children</h2><small>Counts come from family histories, wills and censuses. Some families may have been larger.</small>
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
     ? `<section class="box"><h2>Earliest supported generation</h2><small>${gen(oldest)}</small>${supported
         .filter((p) => p.level === oldest)
         .map((p) => row(p))
         .join('')}</section>`
     : ''
 }
 </div>
 ${facts.length ? '<h2 class="sectionTitle">People & stories</h2><div class="stories">' + facts.map(([i, k, title, story, refs]) => `<article class="box story"><button data-person="${i}"><div class="spread">${icon(k, 25)}${badge(P[i].grade)}</div><h3>${title}</h3><p>${story}</p><div class="spread"><strong>${safe(P[i].name)}${P[i].supported ? '' : ' · Provisional path'}</strong>${icon('ChevronRight', 16)}</div></button>${citations(refs || storySources[i])}</article>`).join('') + '</div>' : ''}`,
  );
}
function viewAction(act, b) {
  let { region, zone, surname } = b.dataset;
  if (region || zone) chooseRegion(region || zone, region ? 'pin' : 'zone');
  if (surname) {
    viewState.exact = surname;
    viewState.query = surname;
    viewState.sort = 'Surname';
    navigate('people');
  }
}
