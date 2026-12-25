'use strict';
const sourceState = { q: '', type: 'All sources' };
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
          return `<a target="_blank" rel="noopener noreferrer" href="${safe(url)}" title="${safe(title + ' · ' + host + access)}" aria-label="${safe(id + ' · ' + title + access)}">${id} ${icon('ExternalLink', 12)}</a>`;
        })
        .join('')}</span>`
    : '';
}
function primaryLink(ref) {
  const { title, url, host, access } = reference(ref);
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
    'Look up a record by person, title, website or citation code. Open the record to check it, or select a name to see the relationship it helps explain.',
    `<div class="listTools"><label>${icon('Search')}<input type="search" aria-label="Search sources" id="sourceQ" placeholder="Name, title or code" value="${safe(sourceState.q)}"></label>${select('sourceType', options, sourceState.type, 'Source type')}</div>
 <details class="method"><summary>${icon('Info')} How to verify a family link</summary>
 <p>Start with the two profiles on either end of a relationship. Look for records naming both people and check dates, places and other relatives. A census can establish a shared household without proving parentage.</p>
 <p>A code beside a fact opens a related record. “Profile sources” opens the broader reading list when the research does not identify a source for that single fact. Some links lead to transcriptions, indexes, search forms or published trees. Use these to locate the original record when available. Some archives require a login or subscription.</p>
 <p>Family testimony is identified separately on profiles. It has no public record link. Names can recur and sources can disagree. The evidence rating is for the relationship, not every biographical detail.</p></details>
 <div id="sourceList"></div>`,
  );
  let limit = 40;
  function fill() {
    let list = index.filter(
      (a) =>
        (sourceState.type === 'All sources' || a.type === sourceState.type) &&
        (a.id.toLowerCase() === sourceState.q.trim().toLowerCase() ||
          normalize(sourceState.q)
            .split(/\s+/)
            .every((t) => a.search.includes(t))),
    );
    let exact = list.find((x) => x.id.toLowerCase() === sourceState.q.trim().toLowerCase());
    if (exact) list = [exact];
    $('#sourceList').innerHTML =
      `<div class="eyebrow">${list.length.toLocaleString()} citation${list.length === 1 ? '' : 's'}</div>` +
      list
        .slice(0, limit)
        .map(
          ({ id, type }) =>
            `<article class="sources">${primaryLink(id)}<div class="sourceNames"><small>${type}</small>${refs[id].map((p) => `<button data-person="${p.id}">${safe(p.name)}</button>`).join('')}</div></article>`,
        )
        .join('') +
      (limit < list.length ? '<button class="controls" data-act="more">Show more sources</button>' : '') +
      (!list.length ? empty('No source citations match. Try another name or record type.') : '');
    const more = $('[data-act=more]');
    if (more)
      more.onclick = () => {
        limit += 60;
        fill();
      };
  }
  $('#sourceQ').oninput = (e) => {
    sourceState.q = e.target.value;
    limit = 40;
    fill();
  };
  $('#sourceType').onchange = (e) => {
    sourceState.type = e.target.value;
    limit = 40;
    fill();
  };
  fill();
}
