// Convert a Bible XML file into the panel's format:
//   { name, abbr, lang, books: [ { n: localName, en: englishName, c: [ [verse1, verse2, ...], ... ] } ] }
// Understands Zefania, OSIS, OpenSong, "Holy Bible XML" (bible/testament/book/chapter/verse),
// eBible verse-per-line XML (<v b c v>) and USFX.

export const EN_BOOKS = ["Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges", "Ruth", "1 Samuel", "2 Samuel", "1 Kings", "2 Kings", "1 Chronicles", "2 Chronicles", "Ezra", "Nehemiah", "Esther", "Job", "Psalms", "Proverbs", "Ecclesiastes", "Song of Solomon", "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel", "Amos", "Obadiah", "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi", "Matthew", "Mark", "Luke", "John", "Acts", "Romans", "1 Corinthians", "2 Corinthians", "Galatians", "Ephesians", "Philippians", "Colossians", "1 Thessalonians", "2 Thessalonians", "1 Timothy", "2 Timothy", "Titus", "Philemon", "Hebrews", "James", "1 Peter", "2 Peter", "1 John", "2 John", "3 John", "Jude", "Revelation"];

const OSIS = ["Gen", "Exod", "Lev", "Num", "Deut", "Josh", "Judg", "Ruth", "1Sam", "2Sam", "1Kgs", "2Kgs", "1Chr", "2Chr", "Ezra", "Neh", "Esth", "Job", "Ps", "Prov", "Eccl", "Song", "Isa", "Jer", "Lam", "Ezek", "Dan", "Hos", "Joel", "Amos", "Obad", "Jonah", "Mic", "Nah", "Hab", "Zeph", "Hag", "Zech", "Mal", "Matt", "Mark", "Luke", "John", "Acts", "Rom", "1Cor", "2Cor", "Gal", "Eph", "Phil", "Col", "1Thess", "2Thess", "1Tim", "2Tim", "Titus", "Phlm", "Heb", "Jas", "1Pet", "2Pet", "1John", "2John", "3John", "Jude", "Rev"];

const SIL = ["GEN", "EXO", "LEV", "NUM", "DEU", "JOS", "JDG", "RUT", "1SA", "2SA", "1KI", "2KI", "1CH", "2CH", "EZR", "NEH", "EST", "JOB", "PSA", "PRO", "ECC", "SNG", "ISA", "JER", "LAM", "EZK", "DAN", "HOS", "JOL", "AMO", "OBA", "JON", "MIC", "NAM", "HAB", "ZEP", "HAG", "ZEC", "MAL", "MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH", "PHP", "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "JAS", "1PE", "2PE", "1JN", "2JN", "3JN", "JUD", "REV"];

function norm(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Which of the 66 books (0-based) an attribute value names, or -1.
export function bookIndex(value) {
    if (value === null || value === undefined || value === '') return -1;
    let v = String(value).trim();
    if (/^\d+$/.test(v)) { let n = parseInt(v, 10); return n >= 1 && n <= 66 ? n - 1 : -1; }
    let i = OSIS.findIndex(o => o.toLowerCase() === v.toLowerCase());
    if (i >= 0) return i;
    i = SIL.indexOf(v.toUpperCase());
    if (i >= 0) return i;
    let n = norm(v);
    i = EN_BOOKS.findIndex(b => norm(b) === n);
    if (i >= 0) return i;
    return EN_BOOKS.findIndex(b => norm(b).startsWith(n) && n.length >= 3);
}

// Text of an element without footnotes/cross references.
function cleanText(el) {
    let c = el.cloneNode(true);
    c.querySelectorAll('note, NOTE, rf, RF, f, x, fn, FN, ref[type="x"], title, TITLE').forEach(n => n.remove());
    return c.textContent.replace(/\s+/g, ' ').trim();
}

function attr(el, names) {
    for (let n of names) { let v = el.getAttribute(n); if (v !== null && v !== '') return v; }
    return null;
}

function kids(el, names) {
    let set = names.map(n => n.toLowerCase());
    return Array.from(el.children).filter(k => set.indexOf(k.localName.toLowerCase()) >= 0);
}

// Collector: book index -> { name, chapters: Map(c -> Map(v -> text)) }
export function collector() {
    let books = new Map(), order = 0;
    return {
        add(bi, name, c, v, text) {
            if (bi < 0 || !c || !v || !text) return;
            if (!books.has(bi)) books.set(bi, { name: name || EN_BOOKS[bi], chapters: new Map(), order: order++ });
            let b = books.get(bi);
            if (!b.chapters.has(c)) b.chapters.set(c, new Map());
            let ch = b.chapters.get(c);
            ch.set(v, ch.has(v) ? ch.get(v) + ' ' + text : text);
        },
        build() {
            let out = [];
            Array.from(books.keys()).sort((a, b) => a - b).forEach(bi => {
                let b = books.get(bi), maxC = Math.max(...b.chapters.keys()), c = [];
                for (let ci = 1; ci <= maxC; ci++) {
                    let ch = b.chapters.get(ci) || new Map(), maxV = ch.size ? Math.max(...ch.keys()) : 0, vs = [];
                    for (let vi = 1; vi <= maxV; vi++) vs.push(ch.get(vi) || '');
                    c.push(vs);
                }
                out.push({ n: b.name, en: EN_BOOKS[bi], i: bi, c: c });
            });
            return out;
        }
    };
}

function num(v) { let n = parseInt(String(v || '').replace(/^.*[.:]/, ''), 10); return isNaN(n) ? 0 : n; }

export function importBibleXml(xmlText) {
    let doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    if (doc.querySelector('parsererror')) throw 'This file is not valid XML.';
    let root = doc.documentElement, rn = root.localName.toLowerCase();
    let col = collector(), meta = { name: '', abbr: '', lang: '' };
    let all = sel => Array.from(doc.getElementsByTagName('*')).filter(e => sel.indexOf(e.localName.toLowerCase()) >= 0);

    if (rn === 'xmlbible' || all(['biblebook']).length) {
        // Zefania
        let info = doc.getElementsByTagName('INFORMATION')[0];
        if (info) {
            let get = t => { let e = info.getElementsByTagName(t)[0]; return e ? e.textContent.trim() : ''; };
            meta.name = get('title'); meta.abbr = get('identifier'); meta.lang = get('language');
        }
        meta.name = meta.name || root.getAttribute('biblename') || '';
        all(['biblebook']).forEach((b, k) => {
            let bi = bookIndex(attr(b, ['bnumber'])); if (bi < 0) bi = bookIndex(attr(b, ['bname', 'bsname']));
            let name = attr(b, ['bname']) || '';
            kids(b, ['chapter']).forEach(ch => {
                let c = num(attr(ch, ['cnumber']));
                kids(ch, ['vers']).forEach(v => col.add(bi, name, c, num(attr(v, ['vnumber'])), cleanText(v)));
            });
        });
    } else if (rn === 'osis' || all(['osistext']).length) {
        // OSIS: container verses or milestone verses (sID ... eID)
        let work = doc.getElementsByTagName('work')[0];
        if (work) {
            let t = work.getElementsByTagName('title')[0]; meta.name = t ? t.textContent.trim() : '';
            let a = work.getElementsByTagName('identifier')[0]; meta.abbr = a ? a.textContent.trim() : '';
        }
        let osisText = all(['osistext'])[0];
        if (osisText) meta.abbr = meta.abbr || osisText.getAttribute('osisIDWork') || '';
        let skip = new Set(['note', 'title', 'reference']);
        let current = null, buf = [];
        let flush = () => {
            if (current) {
                let p = current.split('.'); col.add(bookIndex(p[0]), '', num(p[1]), num(p[2]), buf.join('').replace(/\s+/g, ' ').trim());
            }
            current = null; buf = [];
        };
        let walk = node => {
            if (node.nodeType === 3) { if (current) buf.push(node.nodeValue); return; }
            if (node.nodeType !== 1) return;
            let ln = node.localName.toLowerCase();
            if (skip.has(ln)) return;
            if (ln === 'verse') {
                let sid = node.getAttribute('sID'), eid = node.getAttribute('eID'), id = node.getAttribute('osisID');
                if (eid) { flush(); return; }
                if (sid || (id && !node.childNodes.length)) { flush(); current = (id || '').split(' ')[0]; return; }
                if (id) { flush(); current = id.split(' ')[0]; Array.from(node.childNodes).forEach(walk); flush(); return; }
            }
            Array.from(node.childNodes).forEach(walk);
        };
        walk(root); flush();
    } else if (all(['v']).length && all(['v'])[0].hasAttribute('b')) {
        // eBible verse-per-line XML: <v b="GEN" c="1" v="1">text</v>
        all(['v']).forEach(v => col.add(bookIndex(v.getAttribute('b')), '', num(v.getAttribute('c')), num(v.getAttribute('v')), cleanText(v)));
    } else if (rn === 'usfx') {
        // USFX: <book id="GEN"> ... <c id="1"/> ... <v id="1"/>text<ve/>
        let skip = new Set(['f', 'x', 'note', 'h', 'toc', 'id', 's', 'd', 'rem', 'ide']);
        Array.from(root.getElementsByTagName('book')).forEach(book => {
            let bi = bookIndex(book.getAttribute('id')), c = 0, v = 0, buf = [];
            let flush = () => { if (v) col.add(bi, '', c, v, buf.join('').replace(/\s+/g, ' ').trim()); v = 0; buf = []; };
            let walk = node => {
                if (node.nodeType === 3) { if (v) buf.push(node.nodeValue); return; }
                if (node.nodeType !== 1) return;
                let ln = node.localName.toLowerCase();
                if (skip.has(ln)) return;
                if (ln === 'c') { flush(); c = num(node.getAttribute('id')); return; }
                if (ln === 'v') { flush(); v = num(node.getAttribute('id')); return; }
                if (ln === 've') { flush(); return; }
                Array.from(node.childNodes).forEach(walk);
            };
            Array.from(book.childNodes).forEach(walk); flush();
        });
    } else {
        // OpenSong (<bible><b n><c n><v n>) and "Holy Bible XML" (<bible><testament><book number><chapter number><verse number>)
        meta.name = root.getAttribute('translation') || root.getAttribute('name') || root.getAttribute('n') || '';
        meta.abbr = root.getAttribute('abbreviation') || root.getAttribute('abbr') || '';
        let bookEls = all(['b', 'book']).filter(b => kids(b, ['c', 'chapter']).length);
        bookEls.forEach((b, k) => {
            let label = attr(b, ['n', 'name', 'bname']);
            let bi = bookIndex(attr(b, ['number', 'bnumber', 'id']));
            if (bi < 0) bi = bookIndex(label);
            if (bi < 0 && bookEls.length === 66) bi = k;
            let name = label && !/^\d+$/.test(label) ? label : '';
            kids(b, ['c', 'chapter']).forEach(ch => {
                let c = num(attr(ch, ['n', 'number', 'cnumber', 'id']));
                kids(ch, ['v', 'verse', 'vers']).forEach(v => col.add(bi, name, c, num(attr(v, ['n', 'number', 'vnumber', 'id'])), cleanText(v)));
            });
        });
    }

    let books = col.build();
    if (!books.length) throw 'No verses found. This XML format is not recognised.';
    let verses = books.reduce((s, b) => s + b.c.reduce((t, ch) => t + ch.filter(Boolean).length, 0), 0);
    return { name: meta.name, abbr: meta.abbr, lang: meta.lang, books: books, verses: verses };
}
