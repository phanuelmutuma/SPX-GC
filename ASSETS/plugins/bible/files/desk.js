// Scripture desk: docked under the preview. Type a verse (suggestions help you pick it),
// it shows as READY; Enter (or double-click) puts it on air through the rundown's
// Scripture item, so the Show Look and the loop pause/resume keep working.
// Long passages page with the arrow keys; verses already shown are kept under RECENT.
import * as core from './bible-core.js';

const KEYS_HELP = 'Enter: on air · → ←: next / previous lines · ↓ ↑: recent verses · Esc: off air';
const RECENT_KEY = 'spxRecentVerses';
const RECENT_MAX = 6;

export function ScriptureDesk(openBrowse) {
    const D = this;
    let el, bible = null, versions = [];
    let ready = null;          // passage shown on the card
    let pages = [], page = 0;
    let live = null;           // { key, page } of what we last sent to air
    let recent = [], recentIdx = -1;
    let sugg = [], suggIdx = -1;
    let saving = Promise.resolve();

    const q = s => el.querySelector(s);
    const keyOf = p => p ? [p.bi, p.ch, p.v1, p.v2].join('.') : '';
    const toast = (msg, type) => { try { showMessageSlider(msg, type || 'info', false); } catch (e) { console.log(msg); } };

    // ---------- the rundown's Scripture item ----------
    function row() {
        return Array.from(document.querySelectorAll('.itemrow')).find(r => {
            let rp = r.querySelector('[name="RundownItem[relpath]"]');
            return rp && /SCRIPTURE\.html?$/i.test(rp.value);
        }) || null;
    }
    const onAir = () => { let r = row(); return !!r && r.getAttribute('data-spx-onair') === 'true'; };
    const isLive = () => onAir() && live && live.key === keyOf(ready) && live.page === page;

    function writeRow(r, item) {
        Object.keys(item).forEach(k => { let f = r.querySelector('[data-update="' + k + '"]'); if (f) f.value = item[k]; });
        let form = r.querySelector('form');
        let DataFields = Array.from(form.elements).filter(i => i.getAttribute('data-role') === 'userEditable')
            .map(i => ({ field: i.getAttribute('data-update'), value: i.type === 'checkbox' ? (i.checked ? '1' : '0') : i.value }));
        let body = { DataFields: DataFields, rundownfile: document.getElementById('datafile').value, epoch: r.getAttribute('data-spx-epoch') };
        saving = saving.then(() => axios.post('/gc/saveItemChanges', body)).then(res => {
            if (res && res.data && res.data[1]) r.querySelector('.truncate').innerHTML = res.data[1];
        }).catch(e => toast('Could not save the Scripture item: ' + e, 'error'));
        return saving;
    }

    // ---------- actions ----------
    async function go() {
        if (!ready || !pages.length) { q('#sdInput').focus(); return; }
        let r = row();
        if (!r) { render(); return; }
        if (isLive()) return;
        let item = pages[page];
        let wasOnAir = onAir();
        let saved = writeRow(r, item);
        live = { key: keyOf(ready), page: page };
        addRecent(ready);
        if (wasOnAir) {
            updateItem(r);                       // swap the text on air
        } else {
            await saved;                         // playout reads the saved rundown
            playItem(r);
        }
        closeSuggest();                          // the search text stays, ready to edit
        el.focus();
        render();
    }

    function off() {
        let r = row();
        if (r && onAir()) playItem(r, 'stop');
        live = null;
        render();
    }

    function step(d) {
        if (!pages.length) return;
        let n = Math.min(Math.max(page + d, 0), pages.length - 1);
        if (n === page) return;
        let wasLive = onAir() && live && live.key === keyOf(ready);
        page = n;
        if (wasLive) {
            let r = row();
            writeRow(r, pages[page]);
            live = { key: keyOf(ready), page: page };
            updateItem(r);
        }
        render();
    }

    function setReady(p, keepPage) {
        ready = p;
        pages = p && bible ? core.pagesOf(bible, p) : [];
        page = keepPage ? Math.min(page, Math.max(pages.length - 1, 0)) : 0;
        render();
    }

    function submitInput() {
        let text = q('#sdInput').value.trim();
        if (suggIdx >= 0 && sugg[suggIdx]) { accept(sugg[suggIdx]); return; }
        if (!text) { go(); return; }
        if (!bible) return;
        let p = core.parseRef(bible, text);
        if (!p) {
            if (sugg.length) { accept(sugg[0]); return; }   // e.g. "joh" -> John
            openBrowse({ search: text });                   // words: search the Bible
            return;
        }
        if (keyOf(p) === keyOf(ready) && !isLive()) { go(); return; }
        recentIdx = -1;
        closeSuggest();
        setReady(p);
    }

    // ---------- suggestions ----------
    function refreshSuggest() {
        sugg = bible ? core.suggest(bible, q('#sdInput').value) : [];
        suggIdx = -1;
        renderSuggest();
    }
    function closeSuggest() { sugg = []; suggIdx = -1; renderSuggest(); }
    function accept(s) {
        q('#sdInput').value = s.text;
        if (s.passage) {
            recentIdx = -1;
            closeSuggest();
            setReady(s.passage);
        } else {
            refreshSuggest();
        }
        q('#sdInput').focus();
    }
    function renderSuggest() {
        let box = q('#sdSuggest');
        if (!sugg.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
        box.innerHTML = sugg.map((s, k) => `<div class="sd-sug${k === suggIdx ? ' on' : ''}" data-k="${k}"><b>${core.esc(s.label)}</b><span>${core.esc(s.hint)}</span></div>`).join('');
        box.style.display = 'block';
        box.querySelectorAll('.sd-sug').forEach(d => d.addEventListener('mousedown', ev => { ev.preventDefault(); accept(sugg[+d.dataset.k]); }));
    }

    // ---------- recent verses (this PC) ----------
    function loadRecent() {
        try { recent = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').filter(p => p && p.ch).slice(0, RECENT_MAX); } catch (e) { recent = []; }
    }
    function addRecent(p) {
        let k = keyOf(p);
        recent = [{ bi: p.bi, ch: p.ch, v1: p.v1, v2: p.v2 }].concat(recent.filter(x => keyOf(x) !== k)).slice(0, RECENT_MAX);
        recentIdx = 0;
        localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
    }
    function recentPick(k, toAir) {
        if (k < 0 || k >= recent.length) return;
        recentIdx = k;
        setReady(recent[k]);
        if (toAir) go();
    }
    function recentStep(d) {
        if (!recent.length) return;
        let k = recentIdx < 0 ? 0 : Math.min(Math.max(recentIdx + d, 0), recent.length - 1);
        recentPick(k, false);                   // preview only; Enter puts it on air
    }

    // ---------- version ----------
    async function setVersion(id, quiet) {
        if (id === '__manage') { q('#sdVersion').value = bible ? bible.id : ''; openBrowse({ manage: true }); return; }
        let b = await core.getBible(id);
        bible = b;
        core.rememberVersion(id);
        q('#sdVersion').value = id;
        let wasLive = onAir() && live && live.key === keyOf(ready);
        setReady(ready, true);
        if (wasLive && pages.length && !quiet) {
            let r = row();
            writeRow(r, pages[page]);
            live = { key: keyOf(ready), page: page };
            updateItem(r);
            render();
        }
        if (q('#sdInput').value.trim()) refreshSuggest();
    }
    async function loadVersions(selectId) {
        versions = (await core.getVersions(true)).filter(v => !v.hidden);
        q('#sdVersion').innerHTML = versions.map(v => `<option value="${core.esc(v.id)}" title="${core.esc(v.name)}">${core.esc(v.abbr)}</option>`).join('')
            + '<option value="__manage">Manage Bibles…</option>';
        let want = selectId || (bible && bible.id);
        let id = want && versions.some(v => v.id === want) ? want : core.preferredVersion(versions);
        if (id) await setVersion(id, true);
    }

    // ---------- rendering ----------
    function render() {
        let card = q('#sdCard'), r = row();
        card.className = 'sd-card';
        q('#sdAdd').style.display = 'none';
        if (!r) {
            card.classList.add('missing');
            q('#sdState').textContent = 'NO SCRIPTURE ITEM';
            q('#sdRef').textContent = '';
            q('#sdText').textContent = 'Add a Scripture item to this rundown.';
            q('#sdAdd').style.display = '';
        } else if (!ready || !pages.length) {
            q('#sdState').textContent = onAir() ? 'ON AIR' : '';
            if (onAir()) card.classList.add('onair');
            q('#sdRef').textContent = '';
            q('#sdText').textContent = '';
        } else {
            let item = pages[page];
            let live_ = isLive();
            card.classList.add(live_ ? 'onair' : 'ready');
            q('#sdState').textContent = live_ ? 'ON AIR' : 'READY · Enter';
            q('#sdRef').textContent = item.f0 + ' · ' + item.f17;
            q('#sdText').textContent = item.f1;
        }
        let multi = pages.length > 1;
        q('#sdPage').textContent = pages.length ? (page + 1) + '/' + pages.length : '';
        q('#sdPrev').disabled = !multi || page === 0;
        q('#sdNext').disabled = !multi || page >= pages.length - 1;
        q('#sdGo').disabled = !r || !pages.length || isLive();
        q('#sdOff').disabled = !onAir();
        renderRecent();
    }

    function renderRecent() {
        let liveKey = onAir() && live ? live.key : '';
        q('#sdList').innerHTML = recent.map((p, k) => {
            let b = bible && core.bookOf(bible, p.bi);
            let label = b ? core.refText(bible, p) : '?';
            let cls = 'sd-item' + (k === recentIdx ? ' on' : '') + (keyOf(p) === liveKey ? ' live' : '');
            return `<div class="${cls}" data-k="${k}" title="Click to put on air">${core.esc(label)}</div>`;
        }).join('') || '<div class="sd-empty">Verses you show appear here.</div>';
        q('#sdList').querySelectorAll('.sd-item').forEach(d => {
            d.onclick = () => { recentPick(+d.dataset.k, true); el.focus(); };
        });
        q('#sdClear').style.visibility = recent.length ? 'visible' : 'hidden';
    }

    // ---------- build ----------
    D.mount = async (where) => {
        el = document.createElement('div');
        el.id = 'scriptureDesk';
        el.tabIndex = 0;
        el.title = '';
        el.innerHTML = `
          <div class="sd-head">
            <b title="${KEYS_HELP}">SCRIPTURE</b>
            <select id="sdVersion" title="Bible version"></select>
            <button id="sdBrowse" class="btn bg_grey15" title="Read, search words, manage Bibles">BROWSE</button>
          </div>
          <div class="sd-search">
            <input id="sdInput" type="text" autocomplete="off" spellcheck="false" placeholder="John 3:16" title="${KEYS_HELP}" />
            <div id="sdSuggest" class="sd-suggest"></div>
          </div>
          <div id="sdCard" class="sd-card" title="Click (or Enter) to put on air">
            <div id="sdState" class="sd-state"></div>
            <div id="sdRef" class="sd-ref"></div>
            <div id="sdText" class="sd-text"></div>
            <button id="sdAdd" class="btn bg_blue">ADD A SCRIPTURE ITEM</button>
          </div>
          <div class="sd-controls">
            <button id="sdPrev" class="btn bg_grey15" title="Previous lines (←)">◀</button>
            <span id="sdPage" class="sd-page"></span>
            <button id="sdNext" class="btn bg_grey15" title="Next lines (→)">▶</button>
            <button id="sdGo" class="btn bg_green" title="Put on air (Enter)">ON AIR</button>
            <button id="sdOff" class="btn bg_red" title="Take off air (Esc)">OFF</button>
          </div>
          <div class="sd-list-head">
            <b>RECENT</b>
            <button id="sdClear" class="btn bg_grey15" title="Clear the recent verses">CLEAR</button>
          </div>
          <div id="sdList" class="sd-list"></div>`;
        where.parentNode.insertBefore(el, where);

        // keep focus off the buttons so the keys keep working after a click
        el.querySelectorAll('button').forEach(b => { b.tabIndex = -1; b.addEventListener('mousedown', e => e.preventDefault()); });
        q('#sdGo').onclick = go;
        q('#sdOff').onclick = off;
        q('#sdPrev').onclick = () => step(-1);
        q('#sdNext').onclick = () => step(1);
        q('#sdBrowse').onclick = () => openBrowse({});
        q('#sdVersion').onchange = () => setVersion(q('#sdVersion').value);
        q('#sdCard').onclick = () => { if (ready && !isLive()) go(); };
        q('#sdClear').onclick = () => { recent = []; recentIdx = -1; localStorage.removeItem(RECENT_KEY); renderRecent(); };
        q('#sdAdd').onclick = addScriptureItem;
        q('#sdInput').addEventListener('input', refreshSuggest);
        q('#sdInput').addEventListener('blur', () => setTimeout(closeSuggest, 150));

        el.addEventListener('keydown', onKey);
        el.addEventListener('keyup', e => e.stopPropagation());

        let r = row();
        if (r) new MutationObserver(render).observe(r, { attributes: true, attributeFilter: ['data-spx-onair'] });

        loadRecent();
        await loadVersions();
        render();
    };

    function onKey(e) {
        e.stopPropagation();                     // controller shortcuts must not fire here
        let t = e.target;
        if (t.tagName === 'SELECT') return;
        let inInput = t.id === 'sdInput';
        if (inInput && sugg.length) {
            switch (e.key) {
                case 'ArrowDown': e.preventDefault(); suggIdx = Math.min(suggIdx + 1, sugg.length - 1); renderSuggest(); return;
                case 'ArrowUp': e.preventDefault(); suggIdx = Math.max(suggIdx - 1, -1); renderSuggest(); return;
                case 'Tab': e.preventDefault(); accept(sugg[Math.max(suggIdx, 0)]); return;
                case 'Escape': e.preventDefault(); closeSuggest(); return;
            }
        }
        switch (e.key) {
            case 'Enter': e.preventDefault(); inInput ? submitInput() : go(); return;
            case 'Escape': e.preventDefault(); off(); return;
            case 'ArrowDown': e.preventDefault(); recentStep(1); return;
            case 'ArrowUp': e.preventDefault(); recentStep(-1); return;
            case 'PageDown': e.preventDefault(); step(1); return;
            case 'PageUp': e.preventDefault(); step(-1); return;
            case 'ArrowRight': if (!inInput || !t.value) { e.preventDefault(); step(1); } return;
            case 'ArrowLeft': if (!inInput || !t.value) { e.preventDefault(); step(-1); } return;
        }
        // start typing anywhere on the desk to enter a new verse: the old text is
        // selected so typing replaces it (click in the box to edit it instead)
        if (!inInput && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            q('#sdInput').focus();
            q('#sdInput').select();
        }
    }

    async function addScriptureItem() {
        let item = pages[page] || { f0: 'John 3:16', f17: bible ? bible.abbr : 'KJV', f1: '' };
        let r = await fetch('/bibleapi/addItems', {
            method: 'POST', headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ datafile: document.getElementById('datafile').value, afterItemID: '', items: [item] })
        });
        if (!r.ok) return toast(await r.text(), 'error');
        location.reload();
    }

    // ---------- used by the browse panel ----------
    D.use = async (versionId, p) => {
        if (versionId && (!bible || bible.id !== versionId)) await setVersion(versionId, true);
        recentIdx = -1;
        setReady(p);
        el.focus();
        el.scrollIntoView({ block: 'nearest' });
    };
    D.versionsChanged = (selectId) => loadVersions(selectId);
}
