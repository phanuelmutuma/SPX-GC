// Scripture desk: docked under the preview. Type a verse, Enter shows it as READY,
// Enter again puts it on air through the rundown's Scripture item (so the Show Look
// and the loop pause/resume keep working). Long passages page with the arrow keys,
// and a prepared list of sermon verses goes on air with one click or the down arrow.
import * as core from './bible-core.js';

const KEYS_HELP = 'Enter = on air · → ← next / previous lines · ↓ ↑ next / previous verse in the list · Esc = off air';

export function ScriptureDesk(openBrowse) {
    const D = this;
    let el, bible = null, versions = [];
    let ready = null;          // passage shown on the card
    let pages = [], page = 0;
    let live = null;           // { key, page } of what we last sent to air
    let list = [], listIdx = -1;
    let saving = Promise.resolve();

    const q = s => el.querySelector(s);
    const keyOf = p => p ? [p.bi, p.ch, p.v1, p.v2].join('.') : '';
    const toast = (msg, type) => { try { showMessageSlider(msg, type || 'info', false); } catch (e) { console.log(msg); } };
    const listKey = () => 'spxSermonVerses:' + (document.getElementById('datafile') || {}).value;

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
        if (wasOnAir) {
            updateItem(r);                       // swap the text on air
        } else {
            await saved;                         // playout reads the saved rundown
            playItem(r);
        }
        q('#sdInput').value = '';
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
        if (!text) { go(); return; }
        if (!bible) return;
        let p = core.parseRef(bible, text);
        if (!p) {
            // not a reference: search the words in the browse panel
            openBrowse({ search: text });
            return;
        }
        if (keyOf(p) === keyOf(ready) && !isLive()) { go(); return; }
        listIdx = -1;
        setReady(p);
    }

    // ---------- sermon verses ----------
    function loadList() {
        let text = localStorage.getItem(listKey()) || '';
        q('#sdListText').value = text;
        parseList(text);
    }
    function parseList(text) {
        list = String(text).split(/[;\n]+/).map(s => s.trim()).filter(Boolean)
            .map(s => ({ text: s, p: bible ? core.parseRef(bible, s) : null }));
        if (listIdx >= list.length) listIdx = -1;
        renderList();
    }
    function saveList() {
        let text = q('#sdListText').value;
        localStorage.setItem(listKey(), text);
        parseList(text);
        q('#sdListEdit').style.display = list.length ? 'none' : 'block';
        q('#sdEdit').textContent = 'EDIT';
    }
    function listGo(k) {
        if (k < 0 || k >= list.length) return;
        listIdx = k;
        if (!list[k].p) { renderList(); toast('“' + list[k].text + '” is not a reference I can find.', 'warn'); return; }
        setReady(list[k].p);
        go();                                   // prepared verses go straight on air
    }
    function listStep(d) {
        if (!list.length) return;
        let k = listIdx < 0 ? (d > 0 ? 0 : list.length - 1) : listIdx + d;
        if (k >= 0 && k < list.length) listGo(k);
    }

    // ---------- version ----------
    async function setVersion(id, quiet) {
        let b = await core.getBible(id);
        bible = b;
        core.rememberVersion(id);
        q('#sdVersion').value = id;
        parseList(q('#sdListText').value);
        let wasLive = onAir() && live && live.key === keyOf(ready);
        setReady(ready, true);
        if (wasLive && pages.length && !quiet) {
            let r = row();
            writeRow(r, pages[page]);
            live = { key: keyOf(ready), page: page };
            updateItem(r);
            render();
        }
    }
    async function loadVersions(selectId) {
        versions = await core.getVersions(true);
        q('#sdVersion').innerHTML = versions.map(v => `<option value="${core.esc(v.id)}">${core.esc(v.abbr)}</option>`).join('');
        let id = selectId && versions.some(v => v.id === selectId) ? selectId : core.preferredVersion(versions);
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
            q('#sdText').textContent = 'This rundown has no Scripture item, so there is nothing to put on air.';
            q('#sdAdd').style.display = '';
        } else if (!ready || !pages.length) {
            q('#sdState').textContent = onAir() ? 'ON AIR' : 'READY';
            if (onAir()) card.classList.add('onair');
            q('#sdRef').textContent = '';
            q('#sdText').textContent = 'Type a verse above and press Enter, e.g. John 3:16, Zaburi 23, Romans 8:28-30.';
        } else {
            let item = pages[page];
            let live_ = isLive();
            card.classList.add(live_ ? 'onair' : 'ready');
            q('#sdState').textContent = live_ ? 'ON AIR' : (onAir() ? 'READY — Enter to switch to this' : 'READY — press Enter to put on air');
            q('#sdRef').textContent = item.f0 + ' · ' + item.f17;
            q('#sdText').textContent = item.f1;
        }
        let multi = pages.length > 1;
        q('#sdPage').textContent = pages.length ? (page + 1) + ' / ' + pages.length : '–';
        q('#sdPrev').disabled = !multi || page === 0;
        q('#sdNext').disabled = !multi || page >= pages.length - 1;
        q('#sdGo').disabled = !r || !pages.length || isLive();
        q('#sdOff').disabled = !onAir();
        renderList();
    }

    function renderList() {
        let liveKey = onAir() && live ? live.key : '';
        q('#sdList').innerHTML = list.map((x, k) => {
            let label = x.p && bible ? core.refText(bible, x.p) : x.text;
            let cls = 'sd-item' + (k === listIdx ? ' on' : '') + (!x.p ? ' bad' : '') + (x.p && keyOf(x.p) === liveKey ? ' live' : '');
            return `<div class="${cls}" data-k="${k}"><span class="sd-n">${k + 1}</span>${core.esc(label)}${!x.p ? ' <i>(not found)</i>' : ''}</div>`;
        }).join('');
        q('#sdList').querySelectorAll('.sd-item').forEach(d => d.onclick = () => { listGo(+d.dataset.k); el.focus(); });
        q('#sdListHint').style.display = list.length ? '' : 'none';
    }

    // ---------- build ----------
    D.mount = async (where) => {
        el = document.createElement('div');
        el.id = 'scriptureDesk';
        el.tabIndex = 0;
        el.innerHTML = `
          <div class="sd-head">
            <b>SCRIPTURE</b>
            <select id="sdVersion" title="Bible version (changing it also changes the verse on air)"></select>
            <button id="sdBrowse" class="btn bg_grey15" title="Browse books and chapters, search words, install a Bible">BROWSE</button>
          </div>
          <input id="sdInput" type="text" autocomplete="off" placeholder="Type a verse and press Enter: John 3:16, Zaburi 23" />
          <div id="sdCard" class="sd-card">
            <div id="sdState" class="sd-state"></div>
            <div id="sdRef" class="sd-ref"></div>
            <div id="sdText" class="sd-text"></div>
            <button id="sdAdd" class="btn bg_blue">ADD A SCRIPTURE ITEM</button>
          </div>
          <div class="sd-controls">
            <button id="sdPrev" class="btn bg_grey15" title="Previous lines (←)">◀</button>
            <span id="sdPage" class="sd-page">–</span>
            <button id="sdNext" class="btn bg_grey15" title="Next lines (→)">▶</button>
            <button id="sdGo" class="btn bg_green" title="Put on air (Enter)">ON AIR</button>
            <button id="sdOff" class="btn bg_red" title="Take off air (Esc)">OFF</button>
          </div>
          <div class="sd-keys">${KEYS_HELP}</div>
          <div class="sd-list-head">
            <b>SERMON VERSES</b>
            <button id="sdEdit" class="btn bg_grey15">EDIT</button>
          </div>
          <div id="sdListEdit" class="sd-list-edit">
            <textarea id="sdListText" rows="4" placeholder="Paste the sermon verses, separated by ; or new lines:&#10;John 3:16; Romans 8:28; Isaiah 1:18; Psalm 23"></textarea>
            <button id="sdListDone" class="btn bg_green">DONE</button>
          </div>
          <div id="sdList" class="sd-list"></div>
          <div id="sdListHint" class="sd-keys">Click a verse (or press ↓) to put it straight on air.</div>`;
        where.parentNode.insertBefore(el, where);

        // keep focus off the buttons so the keys keep working after a click
        el.querySelectorAll('button').forEach(b => { b.tabIndex = -1; b.addEventListener('mousedown', e => e.preventDefault()); });
        q('#sdGo').onclick = go;
        q('#sdOff').onclick = off;
        q('#sdPrev').onclick = () => step(-1);
        q('#sdNext').onclick = () => step(1);
        q('#sdBrowse').onclick = () => openBrowse({});
        q('#sdVersion').onchange = () => setVersion(q('#sdVersion').value);
        q('#sdEdit').onclick = () => {
            let box = q('#sdListEdit'), open = box.style.display !== 'none';
            if (open) { saveList(); } else { box.style.display = 'block'; q('#sdEdit').textContent = 'DONE'; q('#sdListText').focus(); }
        };
        q('#sdListDone').onclick = saveList;
        q('#sdAdd').onclick = addScriptureItem;

        el.addEventListener('keydown', onKey);
        el.addEventListener('keyup', e => e.stopPropagation());

        let r = row();
        if (r) new MutationObserver(render).observe(r, { attributes: true, attributeFilter: ['data-spx-onair'] });

        await loadVersions();
        loadList();
        q('#sdListEdit').style.display = list.length ? 'none' : 'block';
        render();
    };

    function onKey(e) {
        e.stopPropagation();                     // controller shortcuts must not fire here
        let t = e.target;
        if (t.id === 'sdListText') { if (e.key === 'Escape') saveList(); return; }
        if (t.tagName === 'SELECT') return;
        let inInput = t.id === 'sdInput';
        switch (e.key) {
            case 'Enter': e.preventDefault(); inInput ? submitInput() : go(); return;
            case 'Escape': e.preventDefault(); off(); return;
            case 'ArrowDown': e.preventDefault(); listStep(1); return;
            case 'ArrowUp': e.preventDefault(); listStep(-1); return;
            case 'PageDown': e.preventDefault(); step(1); return;
            case 'PageUp': e.preventDefault(); step(-1); return;
            case 'ArrowRight': if (!inInput || !t.value) { e.preventDefault(); step(1); } return;
            case 'ArrowLeft': if (!inInput || !t.value) { e.preventDefault(); step(-1); } return;
        }
        // start typing anywhere on the desk to enter a new verse
        if (!inInput && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            q('#sdInput').value = '';
            q('#sdInput').focus();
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
        listIdx = -1;
        setReady(p);
        el.focus();
        el.scrollIntoView({ block: 'nearest' });
    };
    D.versionsChanged = (selectId) => loadVersions(selectId);
}
