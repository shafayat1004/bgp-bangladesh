/**
 * Network search in the header: a combobox with a list of matches (ARIA 1.2
 * combobox pattern). Accepts "AS58717", "58717", part of a company name with
 * or without its spaces and dots ("link 3"), a name people use for it ("GP"),
 * and, when nothing matches, offers close spellings ("grameenfone").
 * "/" focuses it from anywhere; on phones a button opens it as a bar along
 * the top of the screen.
 */

import { friendlyName } from './names.js';
import { CATEGORY_LABELS, aboutNumber } from './glossary.js';

const LIMIT = 8;

/**
 * Names people use for a network that its registry name doesn't contain,
 * each checked against the registry handle or name in the data.
 */
export const ALSO_CALLED = {
  '24389': ['GP'],                    // GRAMEENPHONE-AS-AP GrameenPhone Ltd.
  '24432': ['Robi', 'Robi Axiata'],   // AXIATA-ROBI-AS-AP TM International Bangladesh Ltd.
  '17806': ['Mango Teleservices'],    // MANGOTELESERVICE-AS-BD
  '7565': ['BDCOM'],                  // BDCOM-BD Rangs Nilu Square
  '10075': ['Fiber at Home'],         // FGL-AS-BD Fiber@Home Global Limited
};

/** Lower case, letters and digits only: "Link 3" and "LINK3-TECH" both give "link3...". */
const compact = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const escapeHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The networks matching `query`, best first: exact ASN, then ASNs starting
 * with the number, then names starting with or containing the words; ties go
 * to the network with more routes. Exported for testing.
 */
export function searchNetworks(nodes, query, limit = LIMIT) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const digits = q.match(/^(?:as\s*)?(\d+)$/)?.[1];
  const wordStart = new RegExp(`(^|[^a-z0-9])${escapeRe(q)}`);

  const scored = [];
  for (const n of nodes || []) {
    let score = 0;
    if (digits) {
      if (n.asn === digits) score = 100;
      else if (n.asn.startsWith(digits)) score = 80;
      else if (n.asn.includes(digits)) score = 40;
    }
    const shown = friendlyName(n).toLowerCase();
    if (shown === q) score = Math.max(score, 90);
    else if (shown.startsWith(q)) score = Math.max(score, 70);
    else if (wordStart.test(shown)) score = Math.max(score, 60);
    else if (shown.includes(q) || (n.name || '').toLowerCase().includes(q) || (n.description || '').toLowerCase().includes(q)) {
      score = Math.max(score, 30);
    }
    for (const alias of ALSO_CALLED[n.asn] || []) {
      const a = alias.toLowerCase();
      if (a === q) score = Math.max(score, 95);
      else if (q.length >= 2 && a.startsWith(q)) score = Math.max(score, 75);
    }
    // Spaces and punctuation ignored: "link 3" finds Link3, "amber it" AmberIT.
    const cq = compact(q);
    if (!score && cq.length >= 3) {
      const cs = compact(shown);
      if (cs.startsWith(cq)) score = 65;
      else if (cs.includes(cq) || compact(n.name).includes(cq)) score = 50;
    }
    if (score) scored.push({ node: n, score });
  }
  scored.sort((a, b) => b.score - a.score || (b.node.traffic || 0) - (a.node.traffic || 0));
  return scored.slice(0, limit).map(s => s.node);
}

/** Edit distance (insert, delete, change one letter, or swap two neighbours). */
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/**
 * For a query that matches nothing: networks whose name (a word of it, or its
 * start with the spaces left out) or another name is one or two letters off,
 * closest first, then most routes. Exported for testing.
 */
export function closeSpellings(nodes, query, limit = LIMIT) {
  const q = compact(query);
  if (q.length < 4) return [];
  const most = q.length >= 7 ? 2 : 1;
  const scored = [];
  for (const n of nodes || []) {
    const shown = friendlyName(n).toLowerCase();
    const words = [...shown.split(/[^a-z0-9@]+/), compact(shown).slice(0, q.length), ...(ALSO_CALLED[n.asn] || []).map(compact)]
      .map(compact).filter(w => Math.abs(w.length - q.length) <= most);
    let best = Infinity;
    for (const w of words) best = Math.min(best, distance(q, w));
    if (best <= most) scored.push({ node: n, best });
  }
  scored.sort((a, b) => a.best - b.best || (b.node.traffic || 0) - (a.node.traffic || 0));
  return scored.slice(0, limit).map(s => s.node);
}

/**
 * Wire up the header search. getData() returns the snapshot on screen;
 * onSelect(node) is called with the chosen network.
 */
export function initSearch({ getData, onSelect }) {
  const bar = document.getElementById('top-bar');
  const input = document.getElementById('site-search');
  const list = document.getElementById('site-search-list');
  const status = document.getElementById('site-search-status');
  const openBtn = document.getElementById('site-search-open');
  const closeBtn = document.getElementById('site-search-close');
  if (!input || !list) return;

  let results = [];
  let active = -1;
  const isPhoneBar = () => openBtn && getComputedStyle(openBtn).display !== 'none';

  function setActive(i) {
    active = i;
    list.querySelectorAll('[role="option"]').forEach((li, j) => li.setAttribute('aria-selected', String(j === i)));
    const li = list.querySelectorAll('[role="option"]')[i];
    if (li?.id) {
      input.setAttribute('aria-activedescendant', li.id);
      li.scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function closeList() {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    setActive(-1);
  }

  function render() {
    const q = input.value.trim();
    const nodes = getData()?.nodes;
    results = searchNetworks(nodes, q);
    const close = !results.length;
    if (close) results = closeSpellings(nodes, q);
    active = -1;
    input.removeAttribute('aria-activedescendant');
    if (!q) { list.innerHTML = ''; closeList(); status.textContent = ''; return; }
    const options = results.map((n, i) => {
      const aka = (ALSO_CALLED[n.asn] || []).join(', ');
      return `<li role="option" id="site-search-opt-${i}" aria-selected="false" data-asn="${n.asn}">
          <span class="search-opt-name">${escapeHtml(friendlyName(n))}</span>
          <span class="search-opt-meta">AS${n.asn} · ${CATEGORY_LABELS[n.type] || n.type} · ${aboutNumber(n.traffic || 0)} routes${aka ? ` · also called ${escapeHtml(aka)}` : ''}</span>
        </li>`;
    }).join('');
    list.innerHTML = !results.length
      ? `<li class="search-empty">No network matches "${escapeHtml(q)}"</li>`
      : close
        ? `<li class="search-empty" role="presentation">Nothing matches "${escapeHtml(q)}". Close spellings:</li>${options}`
        : options;
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    const found = `${results.length} ${results.length === 1 ? 'network' : 'networks'}`;
    status.textContent = !results.length
      ? 'No network found.'
      : close
        ? `Nothing matches. ${found} with a close spelling. Use the up and down arrows to choose.`
        : `${found} found. Use the up and down arrows to choose.`;
  }

  function choose(i) {
    const node = results[i];
    if (!node) return;
    input.value = friendlyName(node);
    closeList();
    status.textContent = '';
    if (isPhoneBar()) closeBar();
    onSelect(node);
  }

  function openBar() {
    bar.classList.add('search-open');
    openBtn?.setAttribute('aria-expanded', 'true');
    input.focus();
    input.select();
  }

  function closeBar() {
    closeList();
    bar.classList.remove('search-open');
    openBtn?.setAttribute('aria-expanded', 'false');
    openBtn?.focus();
  }

  input.addEventListener('input', render);
  input.addEventListener('focus', () => { if (input.value.trim()) render(); });
  input.addEventListener('keydown', (e) => {
    const open = !list.hidden && results.length > 0;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (list.hidden) render();
      if (results.length) setActive(Math.min(active + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (open) setActive(Math.max(active - 1, 0));
    } else if (e.key === 'Enter') {
      if (open) { e.preventDefault(); choose(active >= 0 ? active : 0); }
    } else if (e.key === 'Escape') {
      // Close the list, then clear the text, then (phones) close the bar.
      e.stopPropagation();
      if (!list.hidden) closeList();
      else if (input.value) { input.value = ''; status.textContent = ''; }
      else if (isPhoneBar()) closeBar();
    } else if (e.key === 'Tab') {
      closeList();
    }
  });

  // Keep focus in the box while clicking a result.
  list.addEventListener('mousedown', (e) => e.preventDefault());
  list.addEventListener('click', (e) => {
    const li = e.target.closest('[role="option"]');
    if (li) choose([...list.querySelectorAll('[role="option"]')].indexOf(li));
  });
  input.addEventListener('blur', () => closeList());

  openBtn?.addEventListener('click', openBar);
  closeBtn?.addEventListener('click', closeBar);

  // "/" jumps to search, unless the user is typing somewhere or a dialog is open.
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    const t = e.target;
    if (t.closest?.('input, textarea, select, [contenteditable="true"]') || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    if (isPhoneBar()) openBar();
    else { input.focus(); input.select(); }
  });
}
