'use strict';
const sourceBatch = 40;
const sourceState = { q: '', type: 'All sources', limit: sourceBatch };
const storySources = {
  333: 'R61 R62 R47 R18 R63',
  166: 'R47 R18 R49 R51 R69 R71',
  5357: 'R26 R27 R39',
  80: 'R14 R15 R16',
  83: 'R1 L9 N2 R62 R82',
  167: 'N2 L5 L7 L13 L8',
  162: 'A12 A70',
  96: 'V4 M87',
  21419: 'N14 N15',
  56: 'T38',
  21432: 'N42 N72',
  10: 'A60 A61 A80',
  326: 'W18 W11',
  4: 'H2 H1',
  200: 'M23',
  322: 'A35 A36',
  21424: 'Y1 Y3',
  85676: 'N18 N51',
};
const childSources = { 10709: 'N14', 39: 'H41 H42 H59', 3686: 'J19', 5355: 'N45' };
function reference(id) {
  const [title, url] = archive.sources[id];
  if (!url && /^PK[0-9]+$/.test(id))
    return { title, url: '', host: 'Private collection', type: 'Family papers', access: ' · View cited photos' };
  const host = new URL(url).hostname.replace(/^www\./, '');
  let type = 'Other records';
  if (/FamilySearch (tree|profile)|Anc[e]stry member tree/i.test(title)) type = 'Research trees';
  else if (/census|ED \d|dwelling|household|roll T[0-9]/i.test(title)) type = 'Censuses';
  else if (/will\b|probate|deed|estate|[Gg]uardian|[Ii]nventory|land grant/i.test(title))
    type = 'Wills & land';
  else if (/cemetery|grave|memorial|obituary|funeral|burial|obituaries|marker|inscription/i.test(title))
    type = 'Memorials & notices';
  else if (/marri|birth|death|certificate|baptis|vital|register/i.test(title))
    type = 'Vital & church records';
  else if (/history|genealog|descendants|memoir|biography|families|account|life and letters/i.test(title))
    type = 'Family histories';
  const access =
    /ancestry\.|familysearch\.|newspapers\.com|fold3\.|american[n]?ationalbio|oxforddnb|anb\.org/.test(host)
      ? ' · Access may require an account'
      : '';
  return { title, url, host, type, access };
}
function citations(codes) {
  const ids = Array.isArray(codes) ? codes : (codes || '').split(' ').filter(Boolean);
  return ids.length
    ? `<span class="cites">${ids
        .map((id) => {
          const { title, url, host, access } = reference(id);
          if (!url) return `<button type="button" class="paperRef" data-paper="${safe(id)}" title="${safe(title)}" aria-label="${safe(id + ' · View cited photos · ' + title)}">${icon('BookOpen', 14)} ${safe(id)} · View photos</button>`;
          return `<a target="_blank" rel="noopener noreferrer" href="${safe(url)}" title="${safe(title + ' · ' + host + access)}" aria-label="${safe(id + ' · ' + title + access)}">${id} ${icon('ExternalLink', 12)}</a>`;
        })
        .join('')}</span>`
    : '';
}
function primaryLink(ref) {
  const { title, url, host, access } = reference(ref);
  if (!url) return `<button type="button" class="paperSource" data-paper="${safe(ref)}"><small>${safe(ref)}</small><span>${safe(title)}<small>${safe(host + access)}</small></span>${icon('BookOpen', 18)}</button>`;
  return `<a href="${safe(url)}" rel="noopener noreferrer" target="_blank"><small>${ref}</small><span>${safe(title)}<small>${safe(host + access)}</small></span>${icon('ExternalLink', 15)}</a>`;
}
function bibliography() {
  const refs = {};
  for (const p of visible) for (const id of p.refs) (refs[id] ??= []).push(p);
  const index = Object.keys(refs)
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .map((id) => {
      const meta = reference(id);
      return {
        ...meta,
        id,
        search: normalize([id, meta.title, meta.host, ...refs[id].map((p) => p.name)].join(' ')),
      };
    });
  const options = ['All sources', ...unique(index.map((e) => e.type)).sort()];
  if (!options.includes(sourceState.type)) sourceState.type = options[0];
  layout(
    'Sources',
    searchField(
      'sourceQ',
      sourceState.q,
      'Search by name, title, website or code',
      'Name, title, site or code',
    ) + select('sourceType', options, sourceState.type, 'Source type'),
    `<div class="listSummary"><span class="resultsCount" role="status"></span>
    <details class="method"><summary>${icon('Info', 16)} How to check a relationship</summary>
      <p>Compare both profiles. Look for a record naming both people, then check dates, places and relatives. A shared household in a census doesn’t establish parentage.</p>
      <p>A citation code opens the record for a fact. “Profile sources” lists records for the whole person. Indexes, transcriptions and family trees can help you find originals. Some archives require an account.</p>
      <p>Evidence tags describe relationships. Individual facts can still be uncertain. Choose “View cited photos” to read the pages listed for a family paper. Photos open here while the archive is unlocked.</p>
    </details></div>
    <div id="sourceList"></div>`,
  );
  function fill() {
    const q = sourceState.q.trim().toLowerCase();
    const terms = normalize(q).split(/\s+/);
    let list = index.filter(
      (a) =>
        (sourceState.type === 'All sources' || a.type === sourceState.type) &&
        terms.every((t) => a.search.includes(t)),
    );
    const exact = list.find((x) => x.id.toLowerCase() === q);
    if (exact) list = [exact];
    $('#page .resultsCount').textContent =
      `${list.length.toLocaleString()} citation${list.length === 1 ? '' : 's'}`;
    const { limit } = sourceState;
    $('#sourceList').innerHTML =
      list
        .slice(0, limit)
        .map(
          ({ id, type }) =>
            `<article class="sources">${primaryLink(id)}<div class="sourceNames"><small>${type}</small>${refs[id].map((p) => `<button data-person="${p.id}">${safe(p.name)}</button>`).join('')}</div></article>`,
        )
        .join('') +
      (limit < list.length
        ? `<button class="controls" data-act="more">Show ${Math.min(sourceBatch, list.length - limit)} more sources</button>`
        : '') +
      (!list.length ? empty('No sources match these filters.') : '');
    const more = $('[data-act=more]');
    if (more)
      more.onclick = () => {
        sourceState.limit += sourceBatch;
        syncFilters();
        fill();
        $$('#sourceList article')[limit]?.querySelector('a,button[data-paper]')?.focus({ preventScroll: true });
      };
  }
  $('#sourceQ').oninput = (e) => {
    sourceState.q = e.target.value;
    sourceState.limit = sourceBatch;
    syncFilters();
    fill();
  };
  $('#sourceType').onchange = (e) => {
    sourceState.type = e.target.value;
    sourceState.limit = sourceBatch;
    syncFilters();
    fill();
  };
  fill();
}
