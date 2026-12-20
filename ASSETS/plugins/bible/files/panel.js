// Bible panel for the SPX controller: find a passage, then fill the selected
// Scripture item or add new Scripture items to the rundown.
import { importBibleXml, EN_BOOKS } from './xml-import.js';
import * as core from './bible-core.js';
import { importBibleJson } from './json-import.js';

const ROOT = '/plugins/bible/';
const MAX_CHARS = 330;          // about what fits in the Scripture lower third at full size

// Extra English abbreviations (prefixes of the book names already match: "gen", "rom", "1 cor"...)
const ABBR = {
    0: ['gn'], 1: ['ex'], 3: ['nm'], 4: ['dt'], 6: ['jdg'], 18: ['ps', 'psalm', 'pslm', 'psa'], 19: ['prv'],
    20: ['qoh'], 21: ['sos', 'sng', 'canticles', 'songofsongs'], 25: ['ezk'], 28: ['jl'], 32: ['mic'],
    35: ['zep'], 37: ['zec'], 39: ['mt'], 40: ['mk', 'mrk'], 41: ['lk'], 42: ['jn', 'jhn'], 44: ['rm'],
    49: ['php'], 56: ['phm'], 58: ['jas', 'jm'], 61: ['1jn', '1jo'], 62: ['2jn', '2jo'], 63: ['3jn', '3jo'], 65: ['rv']
};

function norm(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}
function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

export function BiblePanel(onUse, onVersionsChanged) {
    const P = this;
    let allVersions = [], versions = [], bible = null, bookIdx = 0, chapter = 1, sel = null, anchor = null;
    let el = null;

    // ---------- open / close ----------
    P.open = async (opts) => {
        opts = opts || {};
        if (!el) build();
        el.style.display = 'flex';
        let want = core.preferredVersion(versions.length ? versions : await core.getVersions());
        if (!versions.length || (bible && bible.id !== want)) await loadVersions(want);
        if (opts.search) { q('#bpSearch').value = opts.search; find(); }
        if (opts.manage) { openManage(); return; }
        el.querySelector('#bpSearch').focus();
    };
    P.close = () => { if (el) el.style.display = 'none'; };

    function build() {
        el = document.createElement('div');
        el.id = 'biblePanel';
        el.innerHTML = `
        <div class="bp-box">
          <div class="bp-head">
            <b>BIBLE</b>
            <select id="bpVersion" title="Bible version"></select>
            <input id="bpSearch" type="text" placeholder="Reference (John 3:16-18, Yohana 3:16, Zaburi 23) or words to search" />
            <button id="bpGo" class="btn bg_blue">FIND</button>
            <button id="bpInstall" class="btn bg_grey15" title="Add, remove, hide or rename Bibles">BIBLES</button>
            <button id="bpClose" class="btn bg_grey15" title="Close (Esc)">✕</button>
          </div>
          <div class="bp-main">
            <div class="bp-left">
              <div id="bpBooks" class="bp-books"></div>
              <div id="bpChapters" class="bp-chapters"></div>
            </div>
            <div class="bp-right">
              <div id="bpTitle" class="bp-title"></div>
              <div id="bpVerses" class="bp-verses"></div>
            </div>
          </div>
          <div class="bp-foot">
            <div id="bpSummary" class="bp-summary">Click a verse; Shift+click another to select a range, then USE ON DESK.</div>
            <button id="bpUse" class="btn bg_green" title="Send the selection to the Scripture desk, ready to go on air">USE ON DESK</button>
            <button id="bpAdd" class="btn bg_blue" title="Add the selection to the rundown as new Scripture item(s), after the selected item">ADD AS NEW ITEM(S)</button>
          </div>
          <div id="bpLicense" class="bp-license"></div>
          <div id="bpInstallBox" class="bp-install">
            <div class="bp-install-card bp-manage">
              <div class="bp-manage-head"><b>BIBLES ON THIS PC</b><button id="bpCancel" class="btn bg_grey15" title="Close">✕</button></div>
              <div class="bp-mhint">Tick = shown in the version list · the short name is what shows on air</div>
              <div id="bpManageList" class="bp-manage-list"></div>
              <div class="bp-add">
                <b>ADD A BIBLE</b> <span class="bp-mhint">JSON or XML file · stays on this PC</span>
                <input id="bpFile" type="file" accept=".json,.xml,application/json,text/xml" />
                <div class="bp-add-row">
                  <input id="bpName" type="text" placeholder="Full name" />
                  <input id="bpAbbr" type="text" placeholder="Short name" maxlength="24" />
                  <button id="bpDoInstall" class="btn bg_green" disabled>ADD</button>
                </div>
                <div id="bpInstallMsg" class="bp-msg"></div>
              </div>
            </div>
          </div>
        </div>`;
        document.body.appendChild(el);
        el.addEventListener('mousedown', ev => { if (ev.target === el) P.close(); });
        el.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.stopPropagation(); P.close(); } }, true);
        // keep controller keyboard shortcuts from firing while typing here
        el.addEventListener('keydown', ev => ev.stopPropagation());
        el.addEventListener('keyup', ev => ev.stopPropagation());
        q('#bpClose').onclick = P.close;
        q('#bpVersion').onchange = () => loadBible(q('#bpVersion').value);
        q('#bpGo').onclick = find;
        q('#bpSearch').addEventListener('keydown', ev => { if (ev.key === 'Enter') find(); });
        q('#bpUse').onclick = useOnDesk;
        q('#bpAdd').onclick = addItems;
        q('#bpInstall').onclick = openManage;
        q('#bpCancel').onclick = () => { q('#bpInstallBox').style.display = 'none'; };
        q('#bpFile').onchange = readXml;
        q('#bpDoInstall').onclick = install;
    }
    const q = s => el.querySelector(s);
    const toast = (msg, type) => { try { showMessageSlider(msg, type || 'info', false); } catch (e) { alert(msg); } };

    // ---------- versions ----------
    async function loadVersions(selectId) {
        allVersions = await core.getVersions(true);
        versions = allVersions.filter(v => !v.hidden);
        let s = q('#bpVersion');
        s.innerHTML = versions.map(v => `<option value="${esc(v.id)}">${esc(v.abbr)} – ${esc(v.name)}${v.builtin ? '' : ' (installed)'}</option>`).join('');
        let want = selectId || localStorage.getItem('spxBibleVersion') || (versions[0] && versions[0].id);
        if (!versions.some(v => v.id === want)) want = versions[0] && versions[0].id;
        s.value = want;
        if (want) await loadBible(want);
    }

    async function loadBible(id) {
        let v = versions.find(x => x.id === id);
        if (!v) return;
        q('#bpVerses').innerHTML = '<div class="bp-note">Loading ' + esc(v.name) + '…</div>';
        bible = await core.getBible(id);
        localStorage.setItem('spxBibleVersion', id);
        q('#bpLicense').textContent = data.license || '';
        let keep = bible.books.findIndex(b => b.i === (bible && bookIdx !== null && bible.books[bookIdx] ? bible.books[bookIdx].i : 42));
        showBook(keep >= 0 ? keep : 0, chapter);
    }

    // ---------- browsing ----------
    function showBook(bi, ch) {
        bookIdx = bi;
        let b = bible.books[bi];
        chapter = Math.min(Math.max(ch || 1, 1), b.c.length);
        q('#bpBooks').innerHTML = bible.books.map((x, i) =>
            (x.i === 39 && i > 0 ? '<div class="bp-sep"></div>' : '') +
            `<div class="bp-book${i === bi ? ' on' : ''}" data-i="${i}">${esc(x.n)}</div>`).join('');
        q('#bpBooks').querySelectorAll('.bp-book').forEach(d => d.onclick = () => { sel = null; showBook(+d.dataset.i, 1); });
        let on = q('#bpBooks .on'); if (on) on.scrollIntoView({ block: 'nearest' });
        q('#bpChapters').innerHTML = b.c.map((_, i) => `<div class="bp-ch${i + 1 === chapter ? ' on' : ''}" data-c="${i + 1}">${i + 1}</div>`).join('');
        q('#bpChapters').querySelectorAll('.bp-ch').forEach(d => d.onclick = () => { sel = null; showBook(bookIdx, +d.dataset.c); });
        renderChapter();
    }

    function renderChapter() {
        let b = bible.books[bookIdx], vs = b.c[chapter - 1] || [];
        q('#bpTitle').textContent = b.n + ' ' + chapter + (b.n !== b.en ? '   (' + b.en + ')' : '');
        q('#bpVerses').innerHTML = vs.map((t, i) => t ?
            `<div class="bp-v${inSel(i + 1) ? ' on' : ''}" data-v="${i + 1}"><sup>${i + 1}</sup>${esc(t)}</div>` : '').join('');
        q('#bpVerses').querySelectorAll('.bp-v').forEach(d => d.onclick = ev => clickVerse(+d.dataset.v, ev.shiftKey));
        let first = q('#bpVerses .on');
        if (first) first.scrollIntoView({ block: 'center' }); else q('#bpVerses').scrollTop = 0;
        summary();
    }

    const inSel = v => sel && sel.book === bookIdx && sel.ch === chapter && v >= sel.v1 && v <= sel.v2;

    function clickVerse(v, shift) {
        if (shift && anchor && anchor.book === bookIdx && anchor.ch === chapter) {
            sel = { book: bookIdx, ch: chapter, v1: Math.min(anchor.v, v), v2: Math.max(anchor.v, v) };
        } else {
            sel = { book: bookIdx, ch: chapter, v1: v, v2: v };
            anchor = { book: bookIdx, ch: chapter, v: v };
        }
        q('#bpVerses').querySelectorAll('.bp-v').forEach(d => d.classList.toggle('on', inSel(+d.dataset.v)));
        summary();
    }

    // ---------- selection -> text ----------
    function selection() {
        if (!sel) return null;
        let b = bible.books[sel.book], vs = b.c[sel.ch - 1];
        let verses = [];
        for (let v = sel.v1; v <= sel.v2; v++) if (vs[v - 1]) verses.push({ v: v, t: vs[v - 1] });
        return { book: b, ch: sel.ch, verses: verses };
    }
    function refOf(book, ch, v1, v2) { return book.n + ' ' + ch + ':' + v1 + (v2 > v1 ? '-' + v2 : ''); }

    // Split into chunks that fit the lower third.
    function chunks(s) {
        let out = [], cur = [];
        s.verses.forEach(x => {
            let len = cur.reduce((n, y) => n + y.t.length + 1, 0);
            if (cur.length && len + x.t.length > MAX_CHARS) { out.push(cur); cur = []; }
            cur.push(x);
        });
        if (cur.length) out.push(cur);
        return out.map(c => ({
            f0: refOf(s.book, s.ch, c[0].v, c[c.length - 1].v),
            f17: bible.abbr || '',
            f1: c.map(x => x.t).join(' ')
        }));
    }

    function summary() {
        let s = selection();
        if (!s || !s.verses.length) { q('#bpSummary').textContent = 'Click a verse; Shift+click another to select a range, then USE ON DESK.'; return; }
        let text = s.verses.map(x => x.t).join(' '), n = chunks(s).length;
        q('#bpSummary').innerHTML = '<b>' + esc(refOf(s.book, s.ch, s.verses[0].v, s.verses[s.verses.length - 1].v)) + ' · ' + esc(bible.abbr) + '</b> — ' +
            text.length + ' characters' + (n > 1 ? ' · <span class="bp-warn">too long for one lower third: ADD AS NEW ITEMS makes ' + n + ' items</span>' : '');
    }

    // ---------- find: reference or words ----------
    function findBook(name) {
        let n = norm(name);
        if (!n) return -1;
        let keys = bible.books.map(b => [norm(b.n), norm(b.en)].concat(ABBR[b.i] || []));
        let i = keys.findIndex(k => k.indexOf(n) >= 0);
        if (i >= 0) return i;
        return keys.findIndex(k => k.some(x => x.startsWith(n)));
    }

    function find() {
        let text = q('#bpSearch').value.trim();
        if (!text || !bible) return;
        let m = text.match(/^(.*?[^\d\s].*?)\s*(\d+)(?:\s*[:.\s]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?\s*$/);
        if (m) {
            let bi = findBook(m[1]);
            if (bi >= 0) {
                let b = bible.books[bi], ch = Math.min(parseInt(m[2], 10), b.c.length);
                sel = null;
                if (m[3]) {
                    let max = b.c[ch - 1].length, v1 = Math.min(parseInt(m[3], 10), max), v2 = Math.min(parseInt(m[4] || m[3], 10), max);
                    sel = { book: bi, ch: ch, v1: Math.min(v1, v2), v2: Math.max(v1, v2) };
                    anchor = { book: bi, ch: ch, v: sel.v1 };
                } else if (b.c[ch - 1].length <= 12) {
                    sel = { book: bi, ch: ch, v1: 1, v2: b.c[ch - 1].length };
                }
                showBook(bi, ch);
                return;
            }
        }
        searchWords(text);
    }

    function searchWords(text) {
        let terms = text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/\s+/).filter(Boolean);
        let hits = [];
        outer: for (let bi = 0; bi < bible.books.length; bi++) {
            let b = bible.books[bi];
            for (let ci = 0; ci < b.c.length; ci++) {
                let vs = b.c[ci];
                for (let vi = 0; vi < vs.length; vi++) {
                    let t = vs[vi]; if (!t) continue;
                    let low = t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
                    if (terms.every(w => low.indexOf(w) >= 0)) {
                        hits.push({ bi: bi, ch: ci + 1, v: vi + 1, t: t });
                        if (hits.length >= 150) break outer;
                    }
                }
            }
        }
        q('#bpTitle').textContent = hits.length ? 'Search: “' + text + '” — ' + (hits.length >= 150 ? '150+' : hits.length) + ' verses (click one to open it)' : 'No verses found for “' + text + '”';
        q('#bpVerses').innerHTML = hits.map((h, k) => `<div class="bp-v bp-hit" data-k="${k}"><sup>${esc(refOf(bible.books[h.bi], h.ch, h.v, h.v))}</sup>${esc(h.t)}</div>`).join('');
        q('#bpVerses').querySelectorAll('.bp-hit').forEach(d => d.onclick = () => {
            let h = hits[+d.dataset.k];
            sel = { book: h.bi, ch: h.ch, v1: h.v, v2: h.v }; anchor = { book: h.bi, ch: h.ch, v: h.v };
            showBook(h.bi, h.ch);
        });
        q('#bpVerses').scrollTop = 0;
    }

    // ---------- rundown ----------
    function isScriptureRow(row) { return row && /SCRIPTURE\.html/i.test(row.innerHTML); }

    function useOnDesk() {
        if (!sel) return toast('Select one or more verses first.', 'warn');
        let b = bible.books[sel.book];
        onUse(bible.id, { bi: b.i, ch: sel.ch, v1: sel.v1, v2: sel.v2 });
        P.close();
    }

    async function addItems() {
        let s = selection();
        if (!s || !s.verses.length) return toast('Select one or more verses first.', 'warn');
        let row = typeof getFocusedRow === 'function' ? getFocusedRow() : null;
        let body = { datafile: document.getElementById('datafile').value, afterItemID: row ? row.getAttribute('data-spx-epoch') : '', items: chunks(s) };
        let r = await fetch('/bibleapi/addItems', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) });
        if (!r.ok) return toast(await r.text(), 'error');
        toast(body.items.length + ' Scripture item(s) added. Reloading the rundown…', 'info');
        setTimeout(() => location.reload(), 600);
    }

    // ---------- install your own XML ----------
    let pending = null;
    function readXml() {
        let file = q('#bpFile').files[0];
        pending = null; q('#bpDoInstall').disabled = true;
        if (!file) return;
        q('#bpInstallMsg').textContent = 'Reading ' + file.name + '…';
        let reader = new FileReader();
        reader.onload = () => {
            try {
                let text = String(reader.result || '');
                let isJson = /\.json$/i.test(file.name) || /^\s*[\[{]/.test(text.replace(/^\uFEFF/, ''));
                pending = isJson ? importBibleJson(text, core.canonicalIndex) : importBibleXml(text);
                if (!q('#bpName').value) q('#bpName').value = pending.name || file.name.replace(/\.(xml|json)$/i, '');
                if (!q('#bpAbbr').value) q('#bpAbbr').value = (pending.abbr || file.name.replace(/\.(xml|json)$/i, '').toUpperCase()).slice(0, 24);
                q('#bpInstallMsg').textContent = 'Found ' + pending.books.length + ' books, ' + pending.verses.toLocaleString() + ' verses. Check the names, then INSTALL.';
                q('#bpDoInstall').disabled = false;
            } catch (e) {
                q('#bpInstallMsg').textContent = String(e);
            }
        };
        reader.readAsText(file);
    }

    async function install() {
        if (!pending) return;
        let abbr = q('#bpAbbr').value.trim(), name = q('#bpName').value.trim();
        if (!abbr) { q('#bpInstallMsg').textContent = 'Please enter a short name, e.g. NKJV.'; return; }
        q('#bpInstallMsg').textContent = 'Installing…';
        let body = JSON.stringify({ name: name || abbr, abbr: abbr, lang: pending.lang, books: pending.books });
        let r = await fetch('/bibleapi/install', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: body });
        if (!r.ok) { q('#bpInstallMsg').textContent = await r.text(); return; }
        let entry = await r.json();
        q('#bpInstallMsg').textContent = entry.name + ' installed.';
        pending = null; q('#bpFile').value = ''; q('#bpName').value = ''; q('#bpAbbr').value = ''; q('#bpDoInstall').disabled = true;
        await refreshAll(entry.id);
    }

    // ---------- manage Bibles ----------
    function openManage() {
        q('#bpInstallBox').style.display = 'flex';
        q('#bpInstallMsg').textContent = '';
        renderManage();
    }

    async function refreshAll(selectId) {
        await loadVersions(selectId);
        if (onVersionsChanged) onVersionsChanged(selectId);
        renderManage();
    }

    async function manage(id, change) {
        let r = await fetch('/bibleapi/manage', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(Object.assign({ id: id }, change)) });
        if (!r.ok) { q('#bpInstallMsg').textContent = await r.text(); return; }
        core.forgetBible(id);
        await refreshAll(bible && bible.id);
    }

    function renderManage() {
        let list = q('#bpManageList');
        list.innerHTML = allVersions.map(v => `
            <div class="bp-mrow${v.hidden ? ' off' : ''}" data-id="${esc(v.id)}">
              <input type="checkbox" class="bp-show" ${v.hidden ? '' : 'checked'} title="Show in the version list" />
              <input type="text" class="bp-abbr" value="${esc(v.abbr)}" maxlength="24" title="Short name (shown on air)" />
              <span class="bp-mname" title="${esc(v.license || '')}">${esc(v.name)}</span>
              <span class="bp-tag">${v.builtin ? 'built-in' : 'added'}</span>
              ${v.builtin ? '<span class="bp-noremove"></span>' : '<button class="btn bg_red bp-del" title="Remove from this PC">REMOVE</button>'}
            </div>`).join('');
        list.querySelectorAll('.bp-mrow').forEach(rowEl => {
            let id = rowEl.dataset.id, v = allVersions.find(x => x.id === id);
            rowEl.querySelector('.bp-show').onchange = ev => {
                if (!ev.target.checked && allVersions.filter(x => !x.hidden).length <= 1) {
                    ev.target.checked = true; q('#bpInstallMsg').textContent = 'Keep at least one Bible shown.'; return;
                }
                manage(id, { hidden: !ev.target.checked });
            };
            let abbr = rowEl.querySelector('.bp-abbr');
            let saveAbbr = () => { let val = abbr.value.trim(); if (val && val !== v.abbr) manage(id, { abbr: val }); else abbr.value = v.abbr; };
            abbr.onchange = saveAbbr;
            abbr.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); abbr.blur(); } };
            let del = rowEl.querySelector('.bp-del');
            if (del) del.onclick = async () => {
                if (!confirm('Remove ' + v.name + ' from this PC?')) return;
                await fetch('/bibleapi/remove', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ id: id }) });
                q('#bpInstallMsg').textContent = v.name + ' removed.';
                if (localStorage.getItem('spxBibleVersion') === id) localStorage.removeItem('spxBibleVersion');
                core.forgetBible(id);
                await refreshAll();
            };
        });
    }
}

export { EN_BOOKS };
