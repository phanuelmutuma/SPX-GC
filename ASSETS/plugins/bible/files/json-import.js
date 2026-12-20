// Convert a Bible JSON file into the panel's format (same result as importBibleXml).
// Understands the common layouts:
//   - books -> chapters -> verses  ({ books: [ { name, chapters: [ { chapter, verses: [ { verse, text } ] } ] } ] },
//     getbible.net / scrollmapper style, or chapters as arrays of strings, thiagobodruk style)
//   - a flat list of verses  ([ { book_name | book, chapter, verse, text } ], { verses: [...] },
//     or { resultset: { row: [ { field: [id, book, chapter, verse, text] } ] } })
//   - nested by name  ({ "Genesis": { "1": { "1": "In the beginning..." } } })
import { collector, bookIndex, EN_BOOKS } from './xml-import.js';

const TEXT_KEYS = ['text', 't', 'content', 'verse_text', 'scripture', 'value'];
const BOOK_NUM_KEYS = ['nr', 'number', 'book_nr', 'bookNumber', 'book_number', 'bnumber', 'book_id', 'bookid'];
const BOOK_NAME_KEYS = ['name', 'book_name', 'bookName', 'n', 'title', 'book', 'abbrev', 'abbreviation', 'b'];
const CHAPTER_KEYS = ['chapter', 'chapter_nr', 'chapterNumber', 'number', 'nr', 'c'];
const VERSE_KEYS = ['verse', 'verse_nr', 'verseNumber', 'number', 'nr', 'v'];

const num = v => { let n = parseInt(String(v === undefined || v === null ? '' : v).replace(/^.*[.:]/, ''), 10); return isNaN(n) ? 0 : n; };
// drop markup, pilcrows and bracketed cross references such as "[Heb. 11:3.]" (keeps other brackets)
const clean = s => String(s === undefined || s === null ? '' : s).replace(/<[^>]*>/g, '').replace(/¶/g, '')
    .replace(/\s*\[[^\]]*\d+\s*:\s*\d+[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
const isObj = o => o && typeof o === 'object' && !Array.isArray(o);

// keys are matched without regard to case ("Chapter", "chapter", "CHAPTER")
function get(o, k) {
    if (o[k] !== undefined) return o[k];
    let lk = k.toLowerCase(), hit = Object.keys(o).find(x => x.toLowerCase() === lk);
    return hit === undefined ? undefined : o[hit];
}
function pick(o, keys) {
    if (!isObj(o)) return undefined;
    for (const k of keys) { let v = get(o, k); if (v !== undefined && v !== null && v !== '') return v; }
    return undefined;
}
function textOf(o) {
    if (typeof o === 'string') return o;
    if (!isObj(o)) return '';
    for (const k of TEXT_KEYS) { let v = get(o, k); if (typeof v === 'string') return v; }
    return '';
}
function displayName(b, bi) {
    let n = pick(b, ['name', 'book_name', 'bookName', 'n', 'title']);
    return typeof n === 'string' && n.trim().length > 3 ? n.trim() : (typeof n === 'string' && isNaN(n) && n.trim() ? n.trim() : EN_BOOKS[bi]);
}

function eachVerse(vs, cb) {
    if (Array.isArray(vs)) {
        vs.forEach((x, k) => {
            if (typeof x === 'string') cb(k + 1, x);
            else if (isObj(x)) cb(num(pick(x, VERSE_KEYS)) || k + 1, textOf(x));
        });
    } else if (isObj(vs)) {
        Object.keys(vs).forEach(k => cb(num(k), textOf(vs[k])));
    }
}
function eachChapter(chs, cb) {
    if (Array.isArray(chs)) {
        chs.forEach((ch, k) => {
            if (Array.isArray(ch)) cb(k + 1, ch);
            else if (isObj(ch)) cb(num(pick(ch, CHAPTER_KEYS)) || k + 1, ch.verses || ch.Verses || ch.v || ch);
        });
    } else if (isObj(chs)) {
        Object.keys(chs).forEach(k => { let ch = chs[k]; cb(num(k), (isObj(ch) && (ch.verses || ch.Verses)) || ch); });
    }
}

const chaptersOf = b => isObj(b) ? pick(b, ['chapters', 'c', 'chapter_list']) : undefined;
const ROW_CHAPTER_KEYS = ['chapter', 'chapter_nr', 'chapterNumber', 'c'];
// a book that holds a flat list of verses: { name, verses: [ { Chapter, Verse, Text } ] }
const flatVersesOf = b => { let vs = isObj(b) ? pick(b, ['verses']) : undefined; return Array.isArray(vs) && vs.length && isObj(vs[0]) && pick(vs[0], ROW_CHAPTER_KEYS) !== undefined ? vs : null; };
const looksLikeBook = b => isObj(b) && (Array.isArray(chaptersOf(b)) || isObj(chaptersOf(b)) || !!flatVersesOf(b));
const looksLikeVerseRow = r => isObj(r) && (Array.isArray(r.field) || (textOf(r) && pick(r, ROW_CHAPTER_KEYS) !== undefined));

export function importBibleJson(raw, resolveName) {
    let data;
    try { data = JSON.parse(String(raw).replace(/^﻿/, '')); } catch (e) { throw 'This file is not valid JSON.'; }
    let col = collector(), meta = { name: '', abbr: '', lang: '' };

    // which of the 66 books (0-based): book count of 66 means canonical order; else number, then name
    const resolve = (numVal, nameVal, pos, total) => {
        if (total === 66) return pos;
        let bi = numVal !== undefined ? bookIndex(numVal) : -1;
        if (bi < 0 && nameVal !== undefined) bi = bookIndex(nameVal);
        if (bi < 0 && nameVal !== undefined && resolveName) bi = resolveName(String(nameVal));
        return bi;
    };

    if (isObj(data)) {
        let m = isObj(data.metadata) ? data.metadata : (isObj(data.info) ? data.info : data);
        let s = k => (typeof m[k] === 'string' ? m[k] : '');
        meta.name = s('translation') || s('name') || s('title') || s('version_name') || s('version');
        meta.abbr = s('abbreviation') || s('abbr') || s('shortname') || s('short_name') || s('code') || s('id');
        meta.lang = s('language') || s('lang');
        meta.name = meta.name.replace(/\.(xml|json)$/i, '');   // e.g. "niv.xml" -> "niv"
    }

    let books = Array.isArray(data) ? data : (isObj(data) ? (data.books || data.Books || (isObj(data.bible) && data.bible.books) || (isObj(data.data) && data.data.books)) : null);
    let rows = Array.isArray(data) ? data : (isObj(data) ? (data.verses || data.rows || data.data || (isObj(data.resultset) && data.resultset.row)) : null);

    if (Array.isArray(books) && books.length && looksLikeBook(books[0])) {
        // books -> chapters -> verses
        books.forEach((b, pos) => {
            let bi = resolve(pick(b, BOOK_NUM_KEYS), pick(b, BOOK_NAME_KEYS), pos, books.length);
            if (bi < 0) return;
            let name = displayName(b, bi);
            let flat = flatVersesOf(b);
            if (flat && !chaptersOf(b)) {
                flat.forEach(r => col.add(bi, name, num(pick(r, ROW_CHAPTER_KEYS)), num(pick(r, ['verse', 'verse_nr', 'verseNumber', 'v', 'number'])), clean(textOf(r))));
                return;
            }
            eachChapter(chaptersOf(b), (c, verses) => eachVerse(verses, (v, t) => col.add(bi, name, c, v, clean(t))));
        });
    } else if (Array.isArray(rows) && rows.length && looksLikeVerseRow(rows[0])) {
        // flat list of verses
        let parsed = rows.map(r => Array.isArray(r.field)
            ? { book: r.field[1], name: undefined, c: num(r.field[2]), v: num(r.field[3]), t: r.field[4] }
            : { book: pick(r, BOOK_NUM_KEYS), name: pick(r, BOOK_NAME_KEYS), c: num(pick(r, ['chapter', 'c', 'chapter_nr'])), v: num(pick(r, VERSE_KEYS)), t: textOf(r) });
        let order = [];
        parsed.forEach(p => { let k = String(p.book !== undefined ? p.book : p.name); if (order.indexOf(k) < 0) order.push(k); });
        let cache = {};
        parsed.forEach(p => {
            let k = String(p.book !== undefined ? p.book : p.name);
            if (cache[k] === undefined) cache[k] = resolve(p.book, p.name, order.indexOf(k), order.length);
            let bi = cache[k];
            if (bi >= 0) col.add(bi, typeof p.name === 'string' && p.name.length > 3 ? p.name : EN_BOOKS[bi], p.c, p.v, clean(p.t));
        });
    } else if (isObj(data)) {
        // nested by name: { "Genesis": { "1": { "1": "text" } } }
        let keys = Object.keys(data).filter(k => isObj(data[k]) || Array.isArray(data[k]));
        keys.forEach((k, pos) => {
            let bi = resolve(undefined, k, pos, keys.length);
            if (bi < 0) return;
            eachChapter(data[k], (c, verses) => eachVerse(verses, (v, t) => col.add(bi, k.length > 3 ? k : EN_BOOKS[bi], c, v, clean(t))));
        });
    }

    let out = col.build();
    if (!out.length) throw 'No verses found. This JSON layout is not recognised.';
    let verses = out.reduce((s, b) => s + b.c.reduce((t, ch) => t + ch.filter(Boolean).length, 0), 0);
    return { name: meta.name, abbr: meta.abbr, lang: meta.lang, books: out, verses: verses };
}
