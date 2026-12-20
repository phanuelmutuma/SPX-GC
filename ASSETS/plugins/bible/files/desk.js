// Scripture desk: docked under the preview. Type a verse (suggestions help you pick it):
// its whole chapter is listed with that verse selected (READY). Enter, ON AIR or a click
// on a verse puts it on air through the rundown's Scripture item. ↓ ↑ (or → ←) move to the next /
// previous verse (on air too, if it is on air). Verses already shown are kept under RECENT.
import * as core from './bible-core.js';
import { SongsDesk } from './songs.js';

const TAB_KEY = 'spxDeskTab';

const KEYS_HELP = 'Enter: on air · ↓ ↑ (or → ←): next / previous verse · Esc: off air';
const RECENT_OPEN_KEY = 'spxRecentOpen';
const RECENT_KEY = 'spxRecentVerses';
const RECENT_MAX = 6;

export function ScriptureDesk(openBrowse) {
    const D = this;
    let el, bible = null, versions = [];
    let cur = null;            // chapter listed: { bi, ch }
    let pages = [], page = 0;  // its verses ({ f0, f17, f1, v }) and the selected one
    let listKey = '';          // chapter + version drawn in the list
    let live = null;           // { key } of the verse we last sent to air
    let recent = [], recentIdx = -1;
    let sugg = [], suggIdx = -1;
    let saving = Promise.resolve();
    let tab = 'scripture', songsDesk = null;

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
    const selected = () => cur && pages[page] ? { bi: cur.bi, ch: cur.ch, v1: pages[page].v, v2: pages[page].v } : null;
    const isLive = () => onAir() && !!live && live.key === keyOf(selected());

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
        if (!cur || !pages.length) { q('#sdInput').focus(); return; }
        let r = row();
        if (!r) { render(); return; }
        if (isLive()) return;
        let item = pages[page];
        let wasOnAir = onAir();
        let saved = writeRow(r, item);
        live = { key: keyOf(selected()) };
        addRecent(selected());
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
        let wasLive = isLive();
        page = n;
        if (wasLive) {
            let r = row();
            writeRow(r, pages[page]);
            live = { key: keyOf(selected()) };
            addRecent(selected());
            updateItem(r);
        }
        render();
    }

    // Show the chapter of passage p with its first verse selected.
    function setReady(p) {
        let b = p && bible ? core.bookOf(bible, p.bi) : null;
        let vs = b && b.c[p.ch - 1];
        if (!vs) { cur = null; pages = []; page = 0; render(); return; }
        cur = { bi: p.bi, ch: p.ch };
        pages = core.pagesOf(bible, { bi: p.bi, ch: p.ch, v1: 1, v2: vs.length });
        page = Math.max(pages.findIndex(x => x.v >= p.v1), 0);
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
        if (keyOf({ bi: p.bi, ch: p.ch, v1: p.v1, v2: p.v1 }) === keyOf(selected()) && !isLive()) { go(); return; }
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

    // ---------- version ----------
    async function setVersion(id, quiet) {
        if (id === '__manage') { q('#sdVersion').value = bible ? bible.id : ''; openBrowse({ manage: true }); return; }
        let b = await core.getBible(id);
        bible = b;
        core.rememberVersion(id);
        q('#sdVersion').value = id;
        let wasLive = isLive();
        setReady(selected());
        if (wasLive && pages.length && !quiet) {
            let r = row();
            writeRow(r, pages[page]);
            live = { key: keyOf(selected()) };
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
        let card = q('#sdCard'), r = row(), list = q('#sdVerses');
        card.className = 'sd-card';
        q('#sdAdd').style.display = 'none';
        if (!r || !pages.length) {
            listKey = '';
            if (!r) {
                card.classList.add('missing');
                q('#sdState').textContent = 'NO SCRIPTURE ITEM';
                list.innerHTML = '<div class="sd-empty">Add a Scripture item to this rundown.</div>';
                q('#sdAdd').style.display = '';
            } else {
                q('#sdState').textContent = onAir() ? 'ON AIR' : '';
                if (onAir()) card.classList.add('onair');
                list.innerHTML = '<div class="sd-empty">Type a verse above, e.g. John 3:16</div>';
            }
            q('#sdRef').textContent = '';
        } else {
            let live_ = isLive();
            card.classList.add(live_ ? 'onair' : 'ready');
            q('#sdState').textContent = live_ ? 'ON AIR' : 'READY · Enter';
            q('#sdRef').textContent = pages[page].f0 + ' · ' + pages[page].f17;
            renderVerses(live_);
        }
        let multi = pages.length > 1;
        q('#sdPage').textContent = pages.length ? pages[page].v + '/' + pages[pages.length - 1].v : '';
        q('#sdPrev').disabled = !multi || page === 0;
        q('#sdNext').disabled = !multi || page >= pages.length - 1;
        q('#sdGo').disabled = !r || !pages.length || isLive();
        q('#sdOff').disabled = !onAir();
        renderRecent();
    }

    // The chapter's verses; the selected one is blue, the one on air red. A click puts a verse on air.
    function renderVerses(live_) {
        let list = q('#sdVerses');
        let key = cur.bi + '.' + cur.ch + '.' + (bible && bible.id);
        let fresh = key !== listKey;
        if (fresh) {
            listKey = key;
            list.innerHTML = pages.map((x, i) => `<div class="sd-v" data-i="${i}"><sup>${x.v}</sup>${core.esc(x.f1)}</div>`).join('');
            list.querySelectorAll('.sd-v').forEach(d => {
                d.onclick = () => { page = +d.dataset.i; if (isLive()) render(); else go(); el.focus(); };
            });
        }
        let liveKey = onAir() && live ? live.key : '';
        let sel = null;
        list.querySelectorAll('.sd-v').forEach(d => {
            let i = +d.dataset.i, k = keyOf({ bi: cur.bi, ch: cur.ch, v1: pages[i].v, v2: pages[i].v });
            d.classList.toggle('on', i === page && !live_);
            d.classList.toggle('live', k === liveKey);
            if (i === page) sel = d;
        });
        // keep the selected verse in view (scrolls the list only, never the page)
        if (sel) {
            let top = sel.offsetTop, bottom = top + sel.offsetHeight;   // the list is the offset parent
            if (fresh) list.scrollTop = Math.max(top - 8, 0);
            else if (top < list.scrollTop) list.scrollTop = top - 8;
            else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight + 8;
        }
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
        let open = localStorage.getItem(RECENT_OPEN_KEY) === '1';
        q('#sdList').style.display = open ? '' : 'none';
        q('#sdRecentToggle').textContent = (open ? '▾' : '▸') + ' RECENT' + (recent.length ? ' (' + recent.length + ')' : '');
        q('#sdClear').style.visibility = open && recent.length ? 'visible' : 'hidden';
    }

    // ---------- build ----------
    D.mount = async (where) => {
        el = document.createElement('div');
        el.id = 'scriptureDesk';
        el.tabIndex = 0;
        el.title = '';
        el.innerHTML = `
          <div class="sd-head">
            <span class="sd-tabs">
              <button id="sdTabScripture" class="sd-tab" title="${KEYS_HELP}">SCRIPTURE</button>
              <button id="sdTabSongs" class="sd-tab" title="Song lyrics from the church library">SONGS</button>
            </span>
            <select id="sdVersion" title="Bible version"></select>
            <button id="sdBrowse" class="btn bg_grey15" title="Read, search words, manage Bibles">BROWSE</button>
          </div>
          <div id="sdScripturePane">
          <div class="sd-search">
            <input id="sdInput" type="text" autocomplete="off" spellcheck="false" placeholder="John 3:16" title="${KEYS_HELP}" />
            <div id="sdSuggest" class="sd-suggest"></div>
          </div>
          <div id="sdCard" class="sd-card">
            <div class="sd-card-head"><span id="sdState" class="sd-state"></span><span id="sdRef" class="sd-ref"></span></div>
            <div id="sdVerses" class="sd-verses" title="Click a verse to put it on air"></div>
            <button id="sdAdd" class="btn bg_blue">ADD A SCRIPTURE ITEM</button>
          </div>
          <div class="sd-controls">
            <button id="sdPrev" class="btn bg_grey15" title="Previous verse (↑)">◀</button>
            <span id="sdPage" class="sd-page"></span>
            <button id="sdNext" class="btn bg_grey15" title="Next verse (↓)">▶</button>
            <button id="sdGo" class="btn bg_green" title="Put on air (Enter)">ON AIR</button>
            <button id="sdOff" class="btn bg_red" title="Take off air (Esc)">OFF</button>
          </div>
          <div class="sd-list-head">
            <b id="sdRecentToggle" class="sd-toggle" title="Show / hide the recent verses">▸ RECENT</b>
            <button id="sdClear" class="btn bg_grey15" title="Clear the recent verses">CLEAR</button>
          </div>
          <div id="sdList" class="sd-list"></div>
          </div>
          <div id="sdSongsPane"></div>`;
        where.parentNode.insertBefore(el, where);

        // keep focus off the buttons so the keys keep working after a click
        el.querySelectorAll('button').forEach(b => { b.tabIndex = -1; b.addEventListener('mousedown', e => e.preventDefault()); });
        q('#sdGo').onclick = go;
        q('#sdOff').onclick = off;
        q('#sdPrev').onclick = () => step(-1);
        q('#sdNext').onclick = () => step(1);
        q('#sdBrowse').onclick = () => openBrowse({});
        q('#sdVersion').onchange = () => setVersion(q('#sdVersion').value);
        q('#sdRecentToggle').onclick = () => {
            localStorage.setItem(RECENT_OPEN_KEY, localStorage.getItem(RECENT_OPEN_KEY) === '1' ? '0' : '1');
            renderRecent();
        };
        q('#sdClear').onclick = () => { recent = []; recentIdx = -1; localStorage.removeItem(RECENT_KEY); renderRecent(); };
        q('#sdAdd').onclick = addScriptureItem;
        q('#sdInput').addEventListener('input', refreshSuggest);
        q('#sdInput').addEventListener('blur', () => setTimeout(closeSuggest, 150));

        // SONGS tab (songs.js): its own pane; keys go to whichever tab is shown
        songsDesk = new SongsDesk(el);
        songsDesk.mount(q('#sdSongsPane'));
        q('#sdTabScripture').onclick = () => showTab('scripture');
        q('#sdTabSongs').onclick = () => showTab('songs');
        showTab(localStorage.getItem(TAB_KEY) === 'songs' ? 'songs' : 'scripture', true);
        // clicking the rundown's Scripture or Song item shows its tab (the rundown keeps the keys)
        document.addEventListener('mousedown', ev => {
            let r = ev.target.closest && ev.target.closest('.itemrow');
            if (!r) return;
            let rp = r.querySelector('[name="RundownItem[relpath]"]');
            let path = rp ? rp.value.replace(/\\/g, '/') : '';
            let want = /\/SONG\.html?$/i.test(path) ? 'songs' : /\/SCRIPTURE\.html?$/i.test(path) ? 'scripture' : '';
            if (want && want !== tab) {
                showTab(want, true);
                if (want === 'songs') songsDesk.shown();
            }
        }, true);

        el.addEventListener('keydown', onKey);
        el.addEventListener('keyup', e => e.stopPropagation());

        let r = row();
        if (r) new MutationObserver(render).observe(r, { attributes: true, attributeFilter: ['data-spx-onair'] });

        loadRecent();
        await loadVersions();
        render();
    };

    function showTab(name, quiet) {
        tab = name;
        localStorage.setItem(TAB_KEY, name);
        let songs = name === 'songs';
        q('#sdScripturePane').style.display = songs ? 'none' : '';
        q('#sdSongsPane').style.display = songs ? '' : 'none';
        q('#sdVersion').style.display = songs ? 'none' : '';
        q('#sdBrowse').style.display = songs ? 'none' : '';
        q('#sdTabScripture').classList.toggle('on', !songs);
        q('#sdTabSongs').classList.toggle('on', songs);
        if (songs && !quiet) songsDesk.shown();
        if (!quiet) (songs ? q('#sgInput') : q('#sdInput')).focus();
    }

    function onKey(e) {
        e.stopPropagation();                     // controller shortcuts must not fire here
        if (tab === 'songs') { songsDesk.onKey(e); return; }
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
            case 'ArrowDown': e.preventDefault(); step(1); return;
            case 'ArrowUp': e.preventDefault(); step(-1); return;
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
