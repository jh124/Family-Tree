'use strict';

// No password or plaintext records are written to browser storage.
let archive;
const familyAccess = (() => {
  const gate = document.getElementById('gate');
  const form = document.getElementById('unlock');
  const input = document.getElementById('password');
  const submit = document.getElementById('enter');
  const message = document.getElementById('unlockStatus');
  const reveal = document.getElementById('reveal');
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('family-tree-lock') : null;
  const bytes = (data) => Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  const utf8 = new TextEncoder();

  function stored(action, value) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('harper-foster-access', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('device');
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Storage is blocked.'));
      req.onsuccess = () => {
        const db = req.result;
        try {
          const tx = db.transaction('device', action === 'read' ? 'readonly' : 'readwrite');
          const store = tx.objectStore('device');
          const result =
            action === 'read'
              ? store.get('key')
              : action === 'save'
                ? store.put(value, 'key')
                : store.clear();
          tx.oncomplete = () => resolve(result.result);
          tx.onabort = () => reject(tx.error);
        } catch (error) {
          reject(error);
        } finally {
          db.close();
        }
      };
    });
  }

  async function derive(password) {
    const seed = await crypto.subtle.importKey('raw', utf8.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: bytes(familyVault.salt),
        iterations: familyVault.iterations,
        hash: 'SHA-256',
      },
      seed,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt'],
    );
  }

  async function decrypt(key) {
    const result = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes(familyVault.iv), additionalData: utf8.encode('family-v1') },
      key,
      bytes(familyVault.body),
    );
    return JSON.parse(new TextDecoder().decode(result));
  }

  // Hold the same non-exportable key even when IndexedDB is unavailable.
  let activeKey;
  async function openPaperIndex(envelope) {
    if (!archive || !activeKey) throw new Error('Archive locked');
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes(envelope.iv), additionalData: utf8.encode('paper-index-v1') },
      activeKey, bytes(envelope.body),
    );
    const index = JSON.parse(new TextDecoder().decode(plain));
    index.key = await crypto.subtle.importKey('raw', bytes(index.key), 'AES-GCM', false, ['decrypt']);
    return index;
  }

  function openSite(data, saved, key) {
    activeKey = key;
    input.value = '';
    remembered = saved;
    archive = data;
    const app = document.createElement('script');
    app.src = './app.js?access=11';
    app.onload = () => {
      gate.remove();
      if (!saved) toast('Browser storage unavailable. Enter the password again next visit.');
    };
    app.onerror = () => {
      message.textContent = 'The tree couldn’t load. Refresh the page to try again.';
      submit.textContent = 'Refresh page';
      submit.disabled = false;
      form.onsubmit = (event) => {
        event.preventDefault();
        location.reload();
      };
    };
    document.head.append(app);
  }

  function ready(text = '') {
    message.textContent = text;
    input.disabled = reveal.disabled = submit.disabled = false;
    submit.textContent = 'Open family tree';
  }

  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled || !input.value) return;
    submit.disabled = input.disabled = reveal.disabled = true;
    submit.textContent = 'Opening…';
    message.textContent = '';
    const password = input.value;
    showPassword(false);
    input.value = '';
    let key, data;
    try {
      key = await derive(password);
      data = await decrypt(key);
    } catch (err) {
      ready(
        err.name === 'OperationError'
          ? 'Incorrect password. Try again.'
          : 'Unable to open the archive. Please reload this page.',
      );
      input.focus();
      return;
    }
    const saved = await stored('save', key).then(
      () => true,
      () => false,
    );
    openSite(data, saved, key);
  };

  function showPassword(hidden) {
    input.type = hidden ? 'text' : 'password';
    reveal.setAttribute('aria-label', hidden ? 'Hide password' : 'Show password');
    reveal.innerHTML =
      '<svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      icons[hidden ? 'EyeOff' : 'Eye'] +
      '</svg>';
  }

  function lock() {
    activeKey = null;
    window.dispatchEvent(new Event('archive-lock'));
    document.body.hidden = true;
    history.replaceState(null, '', location.pathname);
    location.reload();
  }
  if (channel)
    channel.onmessage = () => {
      if (archive) lock();
    };
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) location.reload();
  });

  async function forget() {
    try {
      await stored('clear');
    } catch {
      if (remembered) {
        toast('Could not forget this browser. Clear site data in browser settings.');
        return;
      }
    }
    channel?.postMessage('lock');
    lock();
  }

  let remembered = false;
  async function start() {
    if (!window.crypto?.subtle || typeof familyVault === 'undefined') {
      message.textContent =
        typeof familyVault === 'undefined'
          ? 'The family records couldn’t load. Refresh the page to try again.'
          : 'Open the site over HTTPS to view the tree.';
      submit.textContent = 'Tree unavailable';
      return;
    }
    reveal.onclick = () => showPassword(input.type === 'password');
    showPassword(false);
    const key = await stored('read').catch(() => null);
    if (key) {
      try {
        const data = await decrypt(key);
        openSite(data, true, key);
        return;
      } catch {
        await stored('clear').catch(() => {});
      }
    }
    ready();
  }
  start();
  return { forget, openPaperIndex };
})();
