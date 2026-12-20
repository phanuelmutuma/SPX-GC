// Shared Bible helpers for the Scripture desk and the Bible browse panel.
// A passage is { bi: 0-65 (canonical book), ch, v1, v2 } so it can be shown in any version.

const ROOT = '/plugins/bible/';
export const MAX_CHARS = 330;   // about what fits in the Scripture lower third at full size

// Extra English abbreviations (prefixes of the names already match: "gen", "rom", "1 cor"...)
const ABBR = {
    0: ['gn'], 1: ['ex'], 3: ['nm'], 4: ['dt'], 6: ['jdg'], 18: ['ps', 'psalm', 'pslm', 'psa'], 19: ['prv'],
    20: ['qoh'], 21: ['sos', 'sng', 'canticles', 'songofsongs'], 25: ['ezk'], 28: ['jl'], 32: ['mic'],
    35: ['zep'], 37: ['zec'], 39: ['mt'], 40: ['mk', 'mrk'], 41: ['lk'], 42: ['jn', 'jhn'], 44: ['rm'],
    49: ['php'], 56: ['phm'], 58: ['jas', 'jm'], 61: ['1jn', '1jo'], 62: ['2jn', '2jo'], 63: ['3jn', '3jo'], 65: ['rv']
};

export function norm(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}
export function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// ---------- versions and Bible data (cached, shared by desk and panel) ----------
let versionsPromise = null;
const bibles = {};

let otherNames = {};   // canonical book index -> normalised names from every version (so "Yohana 3:16" works in KJV)

export function getVersions(refresh) {
    if (refresh || !versionsPromise) {
        versionsPromise = fetch('/bibleapi/list').then(r => r.json()).then(list => {
            otherNames = {};
            list.forEach(v => (v.names || []).forEach(([i, n]) => {
                let k = norm(n);
                if (k) (otherNames[i] = otherNames[i] || []).push(k);
            }));
            return list;
        });
    }
    return versionsPromise;
}

export async function getBible(id) {
    if (!bibles[id]) {
        bibles[id] = (async () => {
            let v = (await getVersions()).find(x => x.id === id);
            if (!v) throw 'Unknown Bible version ' + id;
            let data = await (await fetch(ROOT + v.file)).json();
            data.abbr = v.abbr || data.abbr;      // short name can be changed in Manage Bibles
            data.books.forEach((b, k) => { if (b.i === undefined) b.i = k; });
            data.byIndex = {};
            data.books.forEach((b, k) => { data.byIndex[b.i] = k; });
            return data;
        })();
        bibles[id].catch(() => { delete bibles[id]; });
    }
    return bibles[id];
}

export function forgetBible(id) { delete bibles[id]; }

// Canonical book index (0-65) for a book name in any installed language, or -1.
export function canonicalIndex(name) {
    let n = norm(name);
    if (!n) return -1;
    let ids = Object.keys(otherNames);
    let hit = ids.find(i => otherNames[i].indexOf(n) >= 0);
    if (hit === undefined) hit = ids.find(i => otherNames[i].some(x => x.startsWith(n) && n.length >= 3));
    return hit === undefined ? -1 : +hit;
}

export function preferredVersion(list) {
    let want = localStorage.getItem('spxBibleVersion');
    return list.some(v => v.id === want) ? want : (list[0] && list[0].id);
}
export function rememberVersion(id) { localStorage.setItem('spxBibleVersion', id); }

// ---------- references ----------
export function bookOf(bible, bi) {
    let k = bible.byIndex[bi];
    return k === undefined ? null : bible.books[k];
}

// Position in bible.books of a typed book name (local name, English name or abbreviation), or -1.
export function findBook(bible, name) {
    let n = norm(name);
    if (!n) return -1;
    let keys = bible.books.map(b => [norm(b.n), norm(b.en)].concat(ABBR[b.i] || [], otherNames[b.i] || []));
    let k = keys.findIndex(ks => ks.some(x => x === n));
    if (k < 0) k = keys.findIndex(ks => ks.some(x => x.startsWith(n)));
    if (k < 0) k = keys.findIndex(ks => ks.some(x => x.indexOf(n) >= 0));
    return k;
}

// "John 3:16", "Jn 3:16-18", "Zaburi 23", "1 cor 13 4-7" -> passage, or null.
export function parseRef(bible, text) {
    let m = String(text || '').trim().match(/^(.*?[^\d\s].*?)\s*(\d+)(?:\s*[:.\s]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?\s*$/);
    if (!m) return null;
    let k = findBook(bible, m[1]);
    if (k < 0) return null;
    let b = bible.books[k];
    let ch = Math.min(Math.max(parseInt(m[2], 10), 1), b.c.length);
    let max = b.c[ch - 1].length;
    if (!m[3]) return { bi: b.i, ch: ch, v1: 1, v2: max };
    let v1 = Math.min(parseInt(m[3], 10), max), v2 = Math.min(parseInt(m[4] || m[3], 10), max);
    return { bi: b.i, ch: ch, v1: Math.min(v1, v2), v2: Math.max(v1, v2) };
}

export function refText(bible, p, v1, v2) {
    let b = bookOf(bible, p.bi);
    if (!b) return '';
    v1 = v1 || p.v1; v2 = v2 || p.v2;
    return b.n + ' ' + p.ch + ':' + v1 + (v2 > v1 ? '-' + v2 : '');
}

export function versesOf(bible, p) {
    let b = bookOf(bible, p.bi);
    if (!b || !b.c[p.ch - 1]) return [];
    let vs = b.c[p.ch - 1], out = [];
    for (let v = p.v1; v <= p.v2; v++) if (vs[v - 1]) out.push({ v: v, t: vs[v - 1] });
    return out;
}

// Split a passage into screens that fit the lower third: [{ f0: reference, f17: version, f1: text }]
// One verse per screen. A verse longer than MAX_CHARS is split into parts at a
// sentence (or word) break; each part keeps the verse's reference.
function splitLong(t) {
    let parts = [];
    while (t.length > MAX_CHARS) {
        // aim for equal parts; cut at the punctuation (else the space) nearest that point
        let target = t.length / Math.ceil(t.length / MAX_CHARS), best = -1, bestWord = -1;
        for (let k = 1; k < Math.min(t.length, MAX_CHARS); k++) {
            if (t[k] !== ' ') continue;
            if (bestWord < 0 || Math.abs(k - target) < Math.abs(bestWord - target)) bestWord = k;
            if (/[.,;:!?]/.test(t[k - 1]) && (best < 0 || Math.abs(k - target) < Math.abs(best - target))) best = k;
        }
        let cut = best > 0 && Math.abs(best - target) < MAX_CHARS * 0.25 ? best : bestWord > 0 ? bestWord : MAX_CHARS;
        parts.push(t.slice(0, cut).trim());
        t = t.slice(cut).trim();
    }
    if (t) parts.push(t);
    return parts;
}

export function pagesOf(bible, p) {
    let out = [];
    versesOf(bible, p).forEach(x => {
        splitLong(x.t).forEach(part => out.push({
            f0: refText(bible, p, x.v, x.v),
            f17: bible.abbr || '',
            f1: part
        }));
    });
    return out;
}

// ---------- suggestions while typing (like a search box) ----------
// Returns up to 8 of { label, hint, text, passage }: accepting one puts `text` in the box;
// when `passage` is set it is a complete reference ready to show.
function bookMatches(bible, part) {
    let n = norm(part);
    if (!n) return [];
    let scored = [];
    bible.books.forEach((b, k) => {
        let local = norm(b.n), en = norm(b.en), extra = (ABBR[b.i] || []).concat(otherNames[b.i] || []);
        let score = local === n || en === n ? 0 : local.startsWith(n) ? 1 : en.startsWith(n) ? 2
            : extra.some(x => x === n) ? 3 : extra.some(x => x.startsWith(n)) ? 4 : -1;
        if (score >= 0) scored.push({ k: k, score: score });
    });
    scored.sort((a, b) => a.score - b.score || a.k - b.k);
    return scored.map(x => bible.books[x.k]);
}

export function suggest(bible, text) {
    let t = String(text || '').replace(/\s+/g, ' ').replace(/^\s+/, '');
    let m = t.match(/^((?:[1-3]\s?)?[^\d:.]*?)\s*(?:(\d+)\s*(?:([:.])\s*(\d*)\s*(?:[-–]\s*(\d*))?)?)?\s*$/);
    if (!bible || !m || !/[^\s\d]/.test(m[1])) return [];
    let books = bookMatches(bible, m[1]);
    if (!books.length) return [];
    let out = [];
    if (!m[2]) {
        books.slice(0, 8).forEach(b => out.push({
            label: b.n + (norm(b.n) !== norm(b.en) ? '  ·  ' + b.en : ''),
            hint: b.c.length + (b.c.length === 1 ? ' chapter' : ' chapters'),
            text: b.n + ' ', passage: null
        }));
        return out;
    }
    let b = books[0], chTyped = m[2];
    if (!m[3]) {
        // chapters that start with the digits typed
        for (let c = 1; c <= b.c.length && out.length < 8; c++) {
            if (String(c).startsWith(chTyped)) {
                let nv = b.c[c - 1].length;
                if (String(c) === chTyped) out.push({ label: b.n + ' ' + c, hint: 'whole chapter · ' + nv + ' verses', text: b.n + ' ' + c, passage: { bi: b.i, ch: c, v1: 1, v2: nv } });
                out.push({ label: b.n + ' ' + c + ':', hint: 'pick a verse (' + nv + ')', text: b.n + ' ' + c + ':', passage: null });
            }
        }
        return out.slice(0, 8);
    }
    let ch = parseInt(chTyped, 10);
    if (ch < 1 || ch > b.c.length) return [];
    let vs = b.c[ch - 1], vTyped = m[4] || '', v2Typed = m[5] || '';
    if (vTyped && /[-–]/.test(t)) {
        let v1 = parseInt(vTyped, 10), v2 = parseInt(v2Typed || vTyped, 10);
        if (v1 >= 1 && v1 <= vs.length) {
            v2 = Math.min(Math.max(v2, v1), vs.length);
            let p = { bi: b.i, ch: ch, v1: v1, v2: v2 };
            out.push({ label: refText(bible, p), hint: vs[v1 - 1] || '', text: refText(bible, p), passage: p });
        }
        return out;
    }
    for (let v = 1; v <= vs.length && out.length < 8; v++) {
        if (!vTyped || String(v).startsWith(vTyped)) {
            let p = { bi: b.i, ch: ch, v1: v, v2: v };
            out.push({ label: refText(bible, p), hint: vs[v - 1] || '', text: refText(bible, p), passage: p });
        }
    }
    return out;
}
