// Church library (Church Presenter's online library) for CFF SPX: songs, the set list and
// Bibles, read-only.
//
// The presenter keeps its library on a Cloudflare Worker (church-worship-presenter/cloud).
// This PC signs in with a member's email and a one-time code; the session token stays here on
// the server, in cloud-library-config.json beside SPX's own config (git-ignored, not served).
// The server then copies what changed into ASSETS/plugins/bible/cloud/ (git-ignored) when it
// starts and every minute, so a service runs without internet. SPX never uploads anything.
//
//   cloud/songs.json        every song: [{ id, title, artist, ccli, slides: [{ group, number, text }] }]
//   cloud/lists.json        { setList: [ids], favorites: [ids] }
//   cloud/bibles.json       Bible versions for the Scripture desk (same shape as installed/index.json)
//   cloud/bibles/<id>.json  each Bible in the desk's format
//   cloud/raw/...           the library files as downloaded, with cloud/state.json (their etags)

const path = require('path');
const fs = require('fs');

const SYNC_EVERY_MS = 60 * 1000;
const EN_BOOKS = ['Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy', 'Joshua', 'Judges', 'Ruth',
    '1 Samuel', '2 Samuel', '1 Kings', '2 Kings', '1 Chronicles', '2 Chronicles', 'Ezra', 'Nehemiah', 'Esther',
    'Job', 'Psalms', 'Proverbs', 'Ecclesiastes', 'Song of Solomon', 'Isaiah', 'Jeremiah', 'Lamentations',
    'Ezekiel', 'Daniel', 'Hosea', 'Joel', 'Amos', 'Obadiah', 'Jonah', 'Micah', 'Nahum', 'Habakkuk', 'Zephaniah',
    'Haggai', 'Zechariah', 'Malachi', 'Matthew', 'Mark', 'Luke', 'John', 'Acts', 'Romans', '1 Corinthians',
    '2 Corinthians', 'Galatians', 'Ephesians', 'Philippians', 'Colossians', '1 Thessalonians', '2 Thessalonians',
    '1 Timothy', '2 Timothy', 'Titus', 'Philemon', 'Hebrews', 'James', '1 Peter', '2 Peter', '1 John', '2 John',
    '3 John', 'Jude', 'Revelation'];

module.exports = function registerCloudLibrary(router, opts) {
    const { spxAuth, logger, startFolder, bodyParser } = opts;
    const ACCOUNT_FILE = path.join(startFolder, 'cloud-library-config.json');
    const DIR = path.join(startFolder, 'ASSETS', 'plugins', 'bible', 'cloud');
    const dir = (...p) => path.join(DIR, ...p);

    const status = { syncing: false, lastSync: null, lastError: '', songs: 0, bibles: 0 };
    let running = null;

    function readJson(file, fallback) {
        try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
    }
    function writeJson(file, data) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        let tmp = file + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(data));
        fs.renameSync(tmp, file);
    }
    function account() { return readJson(ACCOUNT_FILE, {}); }
    function saveAccount(a) {
        fs.writeFileSync(ACCOUNT_FILE, JSON.stringify(a, null, 1));
    }
    // The church's library (the same address Church Presenter uses); the sign-in box starts with it
const DEFAULT_HOST = 'https://church-presenter-library.cff-thika-kisii-estate.workers.dev';

function cleanHost(h) {
        h = String(h || '').trim().replace(/\/+$/, '');
        if (!/^https?:\/\//i.test(h)) h = 'https://' + h;
        let u;
        try { u = new URL(h); } catch (e) { throw 'That library address is not valid.'; }
        let local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname);
        if (u.protocol !== 'https:' && !local) throw 'The library address must start with https://';
        return u.origin;
    }

    async function api(a, method, route, body, raw) {
        let headers = {};
        if (a.token) headers.Authorization = 'Bearer ' + a.token;
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        let res = await fetch(a.host + route, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30000) });
        if (raw && res.ok) return res;
        let data = await res.json().catch(() => ({}));
        if (!res.ok) {
            let err = new Error(data.message || ('The church library answered ' + res.status));
            err.status = res.status;
            err.code = data.error;
            throw err;
        }
        return data;
    }

    // ---------- sync ----------
    function sync() {
        if (!running) running = runSync().finally(() => { running = null; });
        return running;
    }

    async function runSync() {
        let a = account();
        if (!a.host || !a.token) { status.lastError = ''; return; }
        status.syncing = true;
        try {
            // check in; renews the 30-day session once it is a day old
            let ping = await api(a, 'GET', '/v1/ping');
            if (ping.token) { a.token = ping.token; a.expiresAt = ping.expiresAt; saveAccount(a); }

            let objects = [], cursor = null;
            do {
                let page = await api(a, 'GET', '/v1/list' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''));
                objects = objects.concat(page.objects || []);
                cursor = page.cursor;
            } while (cursor);

            const wanted = k => /^songs\/[^/]+\.json$/.test(k) || /^settings\/song-lists\/[^/]+\.json$/.test(k)
                || /^bibles\/items\/[^/]+\.json$/.test(k) || /^bibles\/files\/[^/]+$/.test(k);
            let remote = {};
            objects.forEach(o => { if (wanted(o.key)) remote[o.key] = o.etag; });

            let state = readJson(dir('state.json'), { etags: {} });
            let changed = 0;
            async function fetchAll(keys) {
                for (let i = 0; i < keys.length; i += 6) {
                    await Promise.all(keys.slice(i, i + 6).map(async k => {
                        if (state.etags[k] === remote[k] && fs.existsSync(dir('raw', k))) return;
                        let res = await api(a, 'GET', '/v1/files/' + encodeURIComponent(k), undefined, true);
                        let buf = Buffer.from(await res.arrayBuffer());
                        fs.mkdirSync(path.dirname(dir('raw', k)), { recursive: true });
                        fs.writeFileSync(dir('raw', k), buf);
                        state.etags[k] = remote[k];
                        changed++;
                    }));
                }
            }
            // records first; then only the Bible texts that a Bible record names
            let all = Object.keys(remote);
            await fetchAll(all.filter(k => !k.startsWith('bibles/files/')));
            let inUse = bibleFilesInUse();
            await fetchAll(all.filter(k => k.startsWith('bibles/files/') && inUse.has(k.slice('bibles/files/'.length))));
            // files removed from the library
            Object.keys(state.etags).forEach(k => {
                if (remote[k] === undefined) { fs.rmSync(dir('raw', k), { force: true }); delete state.etags[k]; changed++; }
            });
            writeJson(dir('state.json'), state);
            if (changed || !fs.existsSync(dir('songs.json'))) rebuild();
            status.lastSync = new Date().toISOString();
            status.lastError = '';
            if (changed) logger.info('Church library: ' + changed + ' file(s) updated');
        } catch (e) {
            if (e.status === 401) {
                let cur = account();
                delete cur.token;
                saveAccount(cur);
                status.lastError = 'Signed out by the church library. Sign in again.';
            } else {
                status.lastError = 'Could not reach the church library (' + (e.message || e) + '). Using the copy on this PC.';
            }
            logger.warn('Church library sync: ' + status.lastError);
        } finally {
            status.syncing = false;
        }
    }

    function records(folder) {
        let d = dir('raw', folder), out = [];
        if (!fs.existsSync(d)) return out;
        fs.readdirSync(d).forEach(f => {
            if (!f.endsWith('.json')) return;
            let env = readJson(path.join(d, f), null);
            if (env && !env.deleted && env.record) out.push(env.record);
        });
        return out;
    }

    function bibleFilesInUse() {
        return new Set(records('bibles/items').map(b => String(b.storedFileName || (b.id + '.json'))));
    }

    // Turn the raw library into the files the desk reads.
    function rebuild() {
        let songs = records('songs').map(s => ({
            id: String(s.id),
            title: String(s.title || '').trim() || 'Untitled',
            artist: String(s.artist || ''),
            ccli: String(s.ccli || ''),
            slides: (Array.isArray(s.slides) ? s.slides : []).map(x => ({
                group: String(x.group || 'verse'),
                number: typeof x.number === 'number' ? x.number : null,
                text: String(x.text || '')
            })).filter(x => x.text.trim())
        })).sort((x, y) => x.title.localeCompare(y.title));
        writeJson(dir('songs.json'), songs);
        status.songs = songs.length;

        let lists = records('settings/song-lists')[0] || {};
        writeJson(dir('lists.json'), {
            setList: (lists.setList || []).map(String),
            favorites: (lists.favoriteIds || []).map(String)
        });

        let index = [];
        records('bibles/items').forEach(item => {
            let file = String(item.storedFileName || (item.id + '.json'));
            let text = readJson(dir('raw', 'bibles', 'files', file), null);
            if (!text || !Array.isArray(text.books)) return;
            let id = 'cloud-' + String(item.id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
            let books = text.books.filter(b => b && b.number >= 1 && b.number <= 66 && Array.isArray(b.chapters)).map(b => ({
                n: String(b.name || EN_BOOKS[b.number - 1]),
                en: EN_BOOKS[b.number - 1],
                i: b.number - 1,
                c: b.chapters.map(ch => (Array.isArray(ch) ? ch : []).map(v => String(v || '')))
            }));
            if (!books.length) return;
            let abbr = String(item.code || text.code || item.displayName || text.name || 'Bible').trim().slice(0, 24);
            let name = String(item.displayName || text.name || abbr).slice(0, 120);
            writeJson(dir('bibles', id + '.json'), { id, name, abbr, lang: '', license: 'From the church library (synced).', books });
            index.push({ id, name, abbr, lang: '', license: 'From the church library (synced).', file: 'cloud/bibles/' + id + '.json', cloud: true, names: books.map(b => [b.i, b.n]) });
        });
        // drop converted Bibles that left the library
        if (fs.existsSync(dir('bibles'))) {
            let keep = new Set(index.map(b => b.id + '.json'));
            fs.readdirSync(dir('bibles')).forEach(f => { if (!keep.has(f)) fs.rmSync(dir('bibles', f), { force: true }); });
        }
        writeJson(dir('bibles.json'), index);
        status.bibles = index.length;
    }

    // ---------- routes ----------
    const parse = req => { try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; } };
    const fail = (res, e) => res.status(400).json({ error: String(e && e.message || e) });

    router.get('/songapi/status', spxAuth.CheckLogin, (req, res) => {
        let a = account();
        res.json(Object.assign({ host: a.host || DEFAULT_HOST, email: a.email || '', signedIn: !!a.token, expiresAt: a.expiresAt || null }, status));
    });

    router.post('/songapi/signin/request', spxAuth.CheckLogin, bodyParser, async (req, res) => {
        try {
            let body = parse(req);
            let a = account();
            a.host = cleanHost(body.host || a.host);
            a.email = String(body.email || '').trim().toLowerCase();
            if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.email)) throw 'Enter a valid email address.';
            await api({ host: a.host }, 'POST', '/v1/auth/request', { email: a.email });
            delete a.token;
            saveAccount(a);
            res.json({ ok: true });
        } catch (e) { fail(res, e); }
    });

    router.post('/songapi/signin/verify', spxAuth.CheckLogin, bodyParser, async (req, res) => {
        try {
            let a = account();
            if (!a.host || !a.email) throw 'Ask for a code first.';
            let r = await api({ host: a.host }, 'POST', '/v1/auth/verify', { email: a.email, code: String(parse(req).code || '') });
            a.token = r.token;
            a.expiresAt = r.expiresAt;
            saveAccount(a);
            logger.info('Church library: signed in as ' + a.email);
            sync();
            res.json({ ok: true, email: a.email });
        } catch (e) { fail(res, e); }
    });

    router.post('/songapi/signout', spxAuth.CheckLogin, (req, res) => {
        let a = account();
        delete a.token;
        delete a.expiresAt;
        saveAccount(a);
        res.json({ ok: true });
    });

    router.post('/songapi/sync', spxAuth.CheckLogin, async (req, res) => {
        await sync();
        res.json(status);
    });

    router.get('/songapi/library', spxAuth.CheckLogin, (req, res) => {
        res.json({
            songs: readJson(dir('songs.json'), []),
            lists: readJson(dir('lists.json'), { setList: [], favorites: [] }),
            lastSync: status.lastSync
        });
    });

    // Bibles from the church library, for /bibleapi/list
    function cloudBibles() { return readJson(dir('bibles.json'), []); }

    status.songs = readJson(dir('songs.json'), []).length;
    status.bibles = cloudBibles().length;

    // first sync shortly after start, then every minute
    setTimeout(() => { sync(); setInterval(sync, SYNC_EVERY_MS); }, 5000);

    return { cloudBibles };
};
