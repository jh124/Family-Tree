'use strict';

// Never navigate to the private collection. Fetch ciphertext only for the open citation.
function openPaper(trigger) {
  const code = trigger.dataset.paper;
  const dialog = $('#modal');
  trigger.focus({ preventScroll: true });
  modal(
    `<div class="paperHeading">
      ${icon('BookOpen', 21)}<h2>Family papers <span>· ${safe(code)}</span></h2>
      ${btn('closeModal', 'X', 'Close photos')}
    </div>
    <div class="paperStage" tabindex="0" role="region" aria-label="Photographed page">
      <div class="paperNotice"><span role="status">Opening photos…</span>
        <button type="button" class="controls" hidden>Try again</button>
      </div>
      <img hidden alt="" draggable="false">
    </div>
    <div class="paperTools">
      ${btn('paperPrev', 'ChevronLeft', 'Previous photo')}
      <span class="paperCount" aria-live="polite" aria-atomic="true"></span>
      ${btn('paperNext', 'ChevronRight', 'Next photo')}
      <div class="paperZoom">
        ${btn('paperOut', 'ZoomOut', 'Zoom out')}
        ${btn('paperFit', 'Scan', 'Fit page')}
        ${btn('paperIn', 'ZoomIn', 'Zoom in')}
      </div>
    </div>`,
    'paperViewer',
  );
  const stage = dialog.querySelector('.paperStage');
  const img = stage.querySelector('img');
  const notice = stage.querySelector('.paperNotice');
  const retry = notice.querySelector('button');
  const counter = dialog.querySelector('.paperCount');
  const control = (action) => dialog.querySelector('[data-act="paper' + action + '"]');
  const prev = control('Prev'), next = control('Next');
  const smaller = control('Out'), larger = control('In'), fit = control('Fit');
  let index, sequence, position = 0, zoom = 1, current, objectURL;
  const session = new AbortController();
  const events = { signal: session.signal };

  function release() {
    current?.abort();
    img.hidden = true;
    img.removeAttribute('src');
    if (objectURL) URL.revokeObjectURL(objectURL);
    objectURL = null;
  }
  function close() {
    session.abort();
    release();
    index = sequence = null;
    if (dialog.contains(stage)) dialog.replaceChildren();
  }
  dialog.addEventListener('close', close, events);
  window.addEventListener('archive-lock', close, events);
  window.addEventListener('pagehide', close, events);

  function controls() {
    prev.disabled = !sequence || position === 0;
    next.disabled = !sequence || position + 1 === sequence.length;
    smaller.disabled = fit.disabled = img.hidden || zoom === 1;
    larger.disabled = img.hidden || zoom >= 4;
  }
  function resize(scale) {
    const x = (stage.scrollLeft + stage.clientWidth / 2) / stage.scrollWidth;
    const y = (stage.scrollTop + stage.clientHeight / 2) / stage.scrollHeight;
    zoom = Math.max(1, Math.min(4, scale));
    img.style.width = zoom === 1 ? '100%' : zoom * 100 + '%';
    img.style.height = zoom === 1 ? '100%' : 'auto';
    img.style.cursor = zoom === 1 ? 'zoom-in' : 'zoom-out';
    stage.scrollLeft = x * stage.scrollWidth - stage.clientWidth / 2;
    stage.scrollTop = y * stage.scrollHeight - stage.clientHeight / 2;
    controls();
  }
  const get = async (file, signal) => {
    const response = await fetch('./assets/papers/' + file, {
      signal, cache: 'no-store', credentials: 'omit', mode: 'same-origin', redirect: 'error',
    });
    if (!response.ok) throw new Error('Photo unavailable');
    return response;
  };

  async function show(n) {
    release();
    position = n;
    const request = new AbortController();
    current = request;
    const signal = request.signal;
    const timeout = setTimeout(() => request.abort(), 25000);
    const active = () => request === current && !session.signal.aborted && dialog.open;
    notice.hidden = false;
    retry.hidden = true;
    notice.firstElementChild.textContent = 'Opening photo…';
    controls();
    try {
      if (!index) {
        const envelope = await (await get('index.enc', signal)).json();
        const book = await familyAccess.openPaperIndex(envelope);
        if (!active()) return;
        const [title, photos] = book.citations[code];
        if (title !== archive.sources[code][0] || !photos.length) throw new Error('Citation changed');
        index = book;
        sequence = photos;
      }
      const number = sequence[position];
      const token = index.pages[number];
      if (!/^\d{4}$/.test(number) || !/^[a-f0-9]{32}$/.test(token)) throw new Error('Missing photo');
      counter.innerHTML = `Photo ${number}<small>${position + 1} of ${sequence.length}</small>`;
      controls();
      const bytes = new Uint8Array(await (await get(token + '.bin', signal)).arrayBuffer());
      const plain = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: new TextEncoder().encode('paper-v1/' + number) },
        index.key, bytes.subarray(12),
      );
      if (!active()) return;
      objectURL = URL.createObjectURL(new Blob([plain], { type: 'image/jpeg' }));
      img.alt = 'Photo ' + number + ' · ' + archive.sources[code][0];
      img.src = objectURL;
      await img.decode();
      if (!active()) return;
      notice.hidden = true;
      img.hidden = false;
      resize(1);
    } catch {
      if (!active()) return;
      notice.firstElementChild.textContent = 'This photo couldn’t be opened. Check your connection or refresh the archive.';
      retry.hidden = false;
    } finally {
      clearTimeout(timeout);
    }
  }

  prev.onclick = () => show(position - 1);
  next.onclick = () => show(position + 1);
  retry.onclick = () => show(position);
  smaller.onclick = () => resize(zoom - 1);
  larger.onclick = () => resize(zoom + 1);
  fit.onclick = () => resize(1);
  img.onclick = () => resize(zoom === 1 ? 2 : 1);
  dialog.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || zoom !== 1) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      (e.key === 'ArrowLeft' ? prev : next).click();
    }
  }, events);
  show(0);
}
