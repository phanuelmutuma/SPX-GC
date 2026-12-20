// Songs desk: the SONGS tab next to SCRIPTURE. Songs come from
// the church library (Church Presenter's online library), copied to this PC by the server
// (utils/cloud_library.js), so it works without internet once synced.
// Pick a song (search by title or words); its slides are listed as two-line screens. A click,
// Enter or ON AIR puts a screen on air through the rundown's SONG item; ↓ ↑ (or → ←) move to
// the next / previous screen (on air too, if it is on air); Esc takes it off.
import { esc } from './bible-core.js';

const LINES_PER_SCREEN = 2;
const KEYS_HELP = 'Enter: on air · ↓ ↑ (or → ←): next / previous lines · Esc: off air';
const GROUPS = { verse: 'Verse', preChorus: 'Pre-Chorus', chorus: 'Chorus', bridge: 'Bridge', tag: 'Tag', intro: 'Intro', outro: 'Outro', ending: 'Ending', other: 'Slide' };
const SHORT = { verse: 'V', preChorus: 'PC', chorus: 'C', bridge: 'B', tag: 'T', intro: 'I', outro: 'O', ending: 'E', other: 'S' };

const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

export function SongsDesk(root) {
    const S = this;
    let pane, songs = [], byId = {}, lists = { setList: [], favorites: [] }, status = {};
    let song = null, screens = [], page = 0, listKey = '';
    let live = null;                 // { key } of the screen last sent to air
    let sugg = [], suggIdx = -1;
    let saving = Promise.resolve();
    let signStep = 'email';          // sign-in form: 'email' or 'code'

    const q = s => pane.querySelector(s);
    const toast = (msg, type) => { try { showMessageSlider(msg, type || 'info', false); } catch (e) { console.log(msg); } };
    const post = async (url, body) => {
        let r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body || {}) });
        let data = await r.json().catch(() => ({}));
        if (!r.ok) throw data.error || ('Error ' + r.status);
        return data;
    };
    const screenKey = i => song && screens[i] ? song.id + '#' + i : '';

    // ---------- the rundown's SONG item ----------
    function row() {
        return Array.from(document.querySelectorAll('.itemrow')).find(r => {
            let rp = r.querySelector('[name="RundownItem[relpath]"]');
            return rp && /\/SONG\.html?$/i.test(rp.value.replace(/\\/g, '/'));
        }) || null;
    }
    const onAir = () => { let r = row(); return !!r && r.getAttribute('data-spx-onair') === 'true'; };
    const isLive = () => onAir() && !!live && live.key === screenKey(page);

    // f18 = the song's look (white bar, dark bar, band, lyrics only). Rows made before the
    // look existed get a hidden field for it, so saving, PLAY and UPDATE all send it.
    const LOOK_KEY = 'spxSongLook';
    const currentLook = () => localStorage.getItem(LOOK_KEY) || 'auto';
    function lookField(r) {
        let f = r.querySelector('[data-update="f18"]');
        if (!f) {
            f = document.createElement('input');
            f.type = 'hidden';
            f.setAttribute('data-update', 'f18');
            f.setAttribute('data-role', 'userEditable');
            f.value = currentLook();
            r.querySelector('form').appendChild(f);
        }
        return f;
    }

    function writeRow(r, item) {
        lookField(r);
        Object.keys(item).forEach(k => { let f = r.querySelector('[data-update="' + k + '"]'); if (f) f.value = item[k]; });
        let form = r.querySelector('form');
        let DataFields = Array.from(form.elements).filter(i => i.getAttribute('data-role') === 'userEditable')
            .map(i => ({ field: i.getAttribute('data-update'), value: i.type === 'checkbox' ? (i.checked ? '1' : '0') : i.value }));
        let body = { DataFields: DataFields, rundownfile: document.getElementById('datafile').value, epoch: r.getAttribute('data-spx-epoch') };
        saving = saving.then(() => axios.post('/gc/saveItemChanges', body)).then(res => {
            if (res && res.data && res.data[1]) r.querySelector('.truncate').innerHTML = res.data[1];
        }).catch(e => toast('Could not save the Song item: ' + e, 'error'));
        return saving;
    }
    const itemOf = i => ({ f0: song.title, f1: screens[i].lines.join('\n'), f18: currentLook() });

    // ---------- actions ----------
    async function go() {
        if (!song || !screens.length) { q('#sgInput').focus(); return; }
        let r = row();
        if (!r) { render(); return; }
        if (isLive()) return;
        let wasOnAir = onAir();
        let saved = writeRow(r, itemOf(page));
        live = { key: screenKey(page) };
        if (wasOnAir) updateItem(r);
        else { await saved; playItem(r); }
        closeSuggest();
        root.focus();
        render();
    }
    function off() {
        let r = row();
        if (r && onAir()) playItem(r, 'stop');
        live = null;
        render();
    }
    function step(d) {
        if (!screens.length) return;
        let n = Math.min(Math.max(page + d, 0), screens.length - 1);
        if (n === page) return;
        let wasLive = isLive();
        page = n;
        if (wasLive) {
            let r = row();
            writeRow(r, itemOf(page));
            live = { key: screenKey(page) };
            updateItem(r);
        }
        render();
    }

    // A song's slides as screens of two lines: [{ label, short, group, lines }]
    function screensOf(s) {
        let out = [];
        s.slides.forEach(sl => {
            let lines = sl.text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
            let label = (GROUPS[sl.group] || 'Slide') + (sl.number ? ' ' + sl.number : '');
            let short = (SHORT[sl.group] || 'S') + (sl.number || '');
            let parts = Math.ceil(lines.length / LINES_PER_SCREEN);
            for (let k = 0; k < parts; k++) {
                out.push({ label: label + (parts > 1 ? ' (' + (k + 1) + '/' + parts + ')' : ''), short, group: sl.group, first: k === 0,
                    lines: lines.slice(k * LINES_PER_SCREEN, (k + 1) * LINES_PER_SCREEN) });
            }
        });
        return out;
    }
    function pick(id) {
        let s = byId[id];
        if (!s) return;
        song = s;
        screens = screensOf(s);
        page = 0;
        listKey = '';
        q('#sgInput').value = s.title;
        closeSuggest();
        render();
    }

    // ---------- search ----------
    function refreshSuggest() {
        let t = fold(q('#sgInput').value);
        sugg = [];
        if (t) {
            let title = [], words = [];
            songs.forEach(s => {
                let ft = fold(s.title);
                if (ft.startsWith(t) || ft.indexOf(' ' + t) >= 0) title.push({ s, hint: s.artist });
                else if (fold(s.artist).indexOf(t) >= 0 || s.ccli === t) title.push({ s, hint: s.artist });
                else {
                    let line = null;
                    s.slides.some(sl => sl.text.split(/\r?\n/).some(l => (fold(l).indexOf(t) >= 0 ? (line = l.trim(), true) : false)));
                    if (line) words.push({ s, hint: '“' + line + '”' });
                }
            });
            sugg = title.concat(words).slice(0, 8);
        }
        suggIdx = -1;
        renderSuggest();
    }
    function closeSuggest() { sugg = []; suggIdx = -1; renderSuggest(); }
    function renderSuggest() {
        let box = q('#sgSuggest');
        if (!sugg.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
        box.innerHTML = sugg.map((x, k) => `<div class="sd-sug${k === suggIdx ? ' on' : ''}" data-k="${k}"><b>${esc(x.s.title)}</b><span>${esc(x.hint || '')}</span></div>`).join('');
        box.style.display = 'block';
        box.querySelectorAll('.sd-sug').forEach(d => d.addEventListener('mousedown', ev => { ev.preventDefault(); pick(sugg[+d.dataset.k].s.id); }));
    }

    // ---------- library ----------
    async function loadLibrary() {
        try {
            status = await (await fetch('/songapi/status')).json();
            let lib = await (await fetch('/songapi/library')).json();
            songs = lib.songs || [];
            lists = lib.lists || { setList: [], favorites: [] };
            byId = {};
            songs.forEach(s => { byId[s.id] = s; });
            if (song && byId[song.id]) { song = byId[song.id]; screens = screensOf(song); page = Math.min(page, Math.max(screens.length - 1, 0)); listKey = ''; }
        } catch (e) { status = { lastError: 'Could not load the songs: ' + e }; }
        render();
    }

    // ---------- rendering ----------
    function render() {
        if (!pane) return;
        let signedIn = !!status.signedIn;
        q('#sgSignIn').style.display = signedIn || songs.length ? 'none' : '';
        q('#sgMain').style.display = signedIn || songs.length ? '' : 'none';
        renderSignIn();
        renderStatus();

        let r = row(), card = q('#sgCard'), list = q('#sgScreens');
        card.className = 'sd-card';
        q('#sgAdd').style.display = 'none';
        if (!r || !song || !screens.length) {
            listKey = '';
            if (!r) {
                card.classList.add('missing');
                q('#sgState').textContent = 'NO SONG ITEM';
                list.innerHTML = '<div class="sd-empty">Add a Song item to this rundown to put lyrics on air.</div>';
                q('#sgAdd').style.display = '';
            } else {
                q('#sgState').textContent = onAir() ? 'ON AIR' : '';
                if (onAir()) card.classList.add('onair');
                list.innerHTML = songs.length ? '<div class="sd-empty">Search for a song above: a title or a few words of it.</div>'
                    : '<div class="sd-empty">No songs yet. They appear once the church library has synced.</div>';
            }
            q('#sgRef').textContent = '';
        } else {
            let live_ = isLive();
            card.classList.add(live_ ? 'onair' : 'ready');
            q('#sgState').textContent = live_ ? 'ON AIR' : 'READY · Enter';
            q('#sgRef').textContent = song.title + ' · ' + screens[page].label;
            renderScreens(live_);
        }
        let multi = screens.length > 1;
        q('#sgPage').textContent = screens.length ? (page + 1) + '/' + screens.length : '';
        q('#sgPrev').disabled = !multi || page === 0;
        q('#sgNext').disabled = !multi || page >= screens.length - 1;
        q('#sgGo').disabled = !r || !screens.length || isLive();
        q('#sgOff').disabled = !onAir();
    }

    function renderScreens(live_) {
        let list = q('#sgScreens');
        let key = song.id + ':' + screens.length;
        let fresh = key !== listKey;
        if (fresh) {
            listKey = key;
            list.innerHTML = screens.map((x, i) =>
                (x.first ? `<div class="sg-group g-${esc(x.group)}">${esc(x.label.replace(/ \(\d+\/\d+\)$/, ''))}</div>` : '') +
                `<div class="sd-v sg-screen" data-i="${i}"><sup>${esc(x.short)}</sup>${x.lines.map(esc).join('<br>')}</div>`).join('');
            list.querySelectorAll('.sg-screen').forEach(d => {
                d.onclick = () => { page = +d.dataset.i; if (isLive()) render(); else go(); root.focus(); };
            });
        }
        let liveKey = onAir() && live ? live.key : '';
        let sel = null;
        list.querySelectorAll('.sg-screen').forEach(d => {
            let i = +d.dataset.i;
            d.classList.toggle('on', i === page && !live_);
            d.classList.toggle('live', screenKey(i) === liveKey);
            if (i === page) sel = d;
        });
        if (sel) {
            let top = sel.offsetTop, bottom = top + sel.offsetHeight;
            if (fresh) list.scrollTop = Math.max(top - 30, 0);
            else if (top < list.scrollTop + 24) list.scrollTop = top - 30;
            else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight + 8;
        }
    }

    function renderStatus() {
        let el = q('#sgStatus');
        let bits = [];
        if (status.signedIn) bits.push(songs.length + ' songs');
        if (status.syncing) bits.push('syncing…');
        else if (status.lastSync) bits.push('synced ' + new Date(status.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        if (!status.signedIn && songs.length) bits.push('not signed in (using the copy on this PC)');
        el.innerHTML = esc(bits.join(' · ')) + (status.lastError ? ' <span class="sg-err">' + esc(status.lastError) + '</span>' : '');
        q('#sgAccount').textContent = status.signedIn ? 'SIGN OUT' : 'SIGN IN';
    }

    function renderSignIn() {
        q('#sgHost').value = q('#sgHost').value || status.host || '';
        q('#sgEmail').value = q('#sgEmail').value || status.email || '';
        q('#sgCodeRow').style.display = signStep === 'code' ? '' : 'none';
        q('#sgEmailRow').style.display = signStep === 'code' ? 'none' : '';
    }

    async function sendCode() {
        let btn = q('#sgSend');
        btn.disabled = true;
        try {
            await post('/songapi/signin/request', { host: q('#sgHost').value, email: q('#sgEmail').value });
            signStep = 'code';
            q('#sgMsg').textContent = 'A 6-digit code was sent to ' + q('#sgEmail').value.trim() + '. Check spam too.';
            render();
            q('#sgCode').focus();
        } catch (e) { q('#sgMsg').textContent = String(e); }
        btn.disabled = false;
    }
    async function verifyCode() {
        let btn = q('#sgVerify');
        btn.disabled = true;
        try {
            await post('/songapi/signin/verify', { code: q('#sgCode').value });
            signStep = 'email';
            q('#sgMsg').textContent = '';
            q('#sgCode').value = '';
            toast('Signed in to the church library. Songs are syncing.');
            await loadLibrary();
            setTimeout(loadLibrary, 4000);
        } catch (e) { q('#sgMsg').textContent = String(e); }
        btn.disabled = false;
    }

    async function addSongItem() {
        let r = await fetch('/bibleapi/addItems', {
            method: 'POST', headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ datafile: document.getElementById('datafile').value, afterItemID: '', template: 'SONG', items: [{ f0: '', f1: '' }] })
        });
        if (!r.ok) return toast(await r.text(), 'error');
        location.reload();
    }

    // ---------- build ----------
    S.mount = (where) => {
        pane = where;
        pane.innerHTML = `
          <div id="sgMain">
            <div class="sd-search">
              <input id="sgInput" type="text" autocomplete="off" spellcheck="false" placeholder="Song title or words" title="${KEYS_HELP}" />
              <div id="sgSuggest" class="sd-suggest"></div>
            </div>
            <div id="sgCard" class="sd-card">
              <div class="sd-card-head"><span id="sgState" class="sd-state"></span><span id="sgRef" class="sd-ref"></span></div>
              <div id="sgScreens" class="sd-verses" title="Click lines to put them on air"></div>
              <button id="sgAdd" class="btn bg_blue">ADD A SONG ITEM</button>
            </div>
            <div class="sd-controls">
              <button id="sgPrev" class="btn bg_grey15" title="Previous lines (↑)">◀</button>
              <span id="sgPage" class="sd-page"></span>
              <button id="sgNext" class="btn bg_grey15" title="Next lines (↓)">▶</button>
              <button id="sgGo" class="btn bg_green" title="Put on air (Enter)">ON AIR</button>
              <button id="sgOff" class="btn bg_red" title="Take off air (Esc)">OFF</button>
            </div>
          </div>
          <div id="sgSignIn" class="sg-signin">
            <div class="sg-signin-title">Sign in to the church library</div>
            <div class="sg-signin-help">Songs and Bibles come from the church presenter's online library. Use the email you sign in to the presenter with.</div>
            <div id="sgEmailRow">
              <input id="sgHost" type="text" autocomplete="off" spellcheck="false" placeholder="Library address (https://…workers.dev)" />
              <input id="sgEmail" type="text" autocomplete="off" spellcheck="false" placeholder="Your email" />
              <button id="sgSend" class="btn bg_blue">SEND CODE</button>
            </div>
            <div id="sgCodeRow">
              <input id="sgCode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit code" />
              <button id="sgVerify" class="btn bg_green">SIGN IN</button>
              <button id="sgBack" class="btn bg_grey15">BACK</button>
            </div>
            <div id="sgMsg" class="sg-msg"></div>
          </div>
          <div class="sg-foot">
            <span id="sgStatus"></span>
            <span class="sg-foot-btns">
              <select id="sgLook" title="How the lyrics look on screen">
                <option value="auto">Look: Auto</option>
                <option value="white">Look: White bar</option>
                <option value="dark">Look: Dark bar</option>
                <option value="band">Look: Full-width band</option>
                <option value="plain">Look: Lyrics only</option>
              </select>
              <button id="sgSync" class="btn bg_grey15" title="Get the latest songs now">⟳</button>
              <button id="sgAccount" class="btn bg_grey15">SIGN IN</button>
            </span>
          </div>`;

        pane.querySelectorAll('.sd-controls button, .sg-foot button').forEach(b => { b.tabIndex = -1; b.addEventListener('mousedown', e => e.preventDefault()); });
        q('#sgGo').onclick = go;
        q('#sgOff').onclick = off;
        q('#sgPrev').onclick = () => step(-1);
        q('#sgNext').onclick = () => step(1);
        q('#sgAdd').onclick = addSongItem;
        q('#sgCard').onclick = e => { if (e.target === q('#sgCard') && song && !isLive()) go(); };
        q('#sgInput').addEventListener('input', refreshSuggest);
        q('#sgInput').addEventListener('blur', () => setTimeout(closeSuggest, 150));
        q('#sgSend').onclick = sendCode;
        q('#sgVerify').onclick = verifyCode;
        q('#sgBack').onclick = () => { signStep = 'email'; q('#sgMsg').textContent = ''; render(); };
        // the look: kept on this PC; changes the graphic straight away when it is on air
        let r0 = row();
        let saved = r0 && r0.querySelector('[data-update="f18"]');
        if (saved && saved.value && !localStorage.getItem(LOOK_KEY)) localStorage.setItem(LOOK_KEY, saved.value);
        q('#sgLook').value = currentLook();
        q('#sgLook').onchange = () => {
            localStorage.setItem(LOOK_KEY, q('#sgLook').value);
            let r = row();
            if (r) {
                writeRow(r, { f18: currentLook() });
                if (onAir()) updateItem(r);
            }
            root.focus();
        };
        q('#sgSync').onclick = async () => {
            q('#sgSync').disabled = true;
            status.syncing = true; renderStatus();
            try { await fetch('/songapi/sync', { method: 'POST' }); } catch (e) { }
            q('#sgSync').disabled = false;
            loadLibrary();
        };
        q('#sgAccount').onclick = async () => {
            if (status.signedIn) {
                if (!confirm('Sign this PC out of the church library? The songs already on this PC stay.')) return;
                await post('/songapi/signout');
                await loadLibrary();
            } else {
                q('#sgMain').style.display = 'none';
                q('#sgSignIn').style.display = '';
            }
        };

        let r = row();
        if (r) new MutationObserver(render).observe(r, { attributes: true, attributeFilter: ['data-spx-onair'] });
        loadLibrary();
        setInterval(() => { if (pane.offsetParent) loadLibrary(); }, 60 * 1000);
    };

    S.shown = () => { loadLibrary(); };

    // Keys while the SONGS tab is shown (the desk passes them on)
    S.onKey = (e) => {
        let t = e.target;
        if (t.tagName === 'SELECT') return;      // the Look list uses its own keys
        let inInput = t.id === 'sgInput';
        if (t.tagName === 'INPUT' && !inInput) {
            if (e.key === 'Enter') { e.preventDefault(); t.id === 'sgCode' ? verifyCode() : sendCode(); }
            return;
        }
        if (inInput && sugg.length) {
            switch (e.key) {
                case 'ArrowDown': e.preventDefault(); suggIdx = Math.min(suggIdx + 1, sugg.length - 1); renderSuggest(); return;
                case 'ArrowUp': e.preventDefault(); suggIdx = Math.max(suggIdx - 1, -1); renderSuggest(); return;
                case 'Enter': e.preventDefault(); pick(sugg[Math.max(suggIdx, 0)].s.id); return;
                case 'Escape': e.preventDefault(); closeSuggest(); return;
            }
        }
        switch (e.key) {
            case 'Enter': e.preventDefault(); go(); return;
            case 'Escape': e.preventDefault(); off(); return;
            case 'ArrowDown': case 'PageDown': e.preventDefault(); step(1); return;
            case 'ArrowUp': case 'PageUp': e.preventDefault(); step(-1); return;
            case 'ArrowRight': if (!inInput || !t.value) { e.preventDefault(); step(1); } return;
            case 'ArrowLeft': if (!inInput || !t.value) { e.preventDefault(); step(-1); } return;
        }
        // start typing anywhere on the desk to search for a song
        if (!inInput && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            q('#sgInput').focus();
            q('#sgInput').select();
        }
    };
}
