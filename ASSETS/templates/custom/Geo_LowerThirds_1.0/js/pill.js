/* Shared code for the Pill / News lower thirds (PILL_STRAP.html, SCRIPTURE.html).
   Each template sets window.PILL_LAYOUT and its SPXGCTemplateDefinition, then calls buildPill() in <body>. */
var isOnAir = false;
var loopAnim = null;

// Field id -> CSS variable it controls.
var COLOR_FIELDS = {
    f2: '--pill-tab-a',
    f3: '--pill-tab-b',
    f4: '--pill-bar-a',
    f5: '--pill-bar-b',
    f6: '--pill-bar-c',
    f7: '--pill-accent',
    f8: '--pill-outline',
    f9: '--pill-text'
};

// Color presets: [tab left, tab right, bar dark, bar middle, bar bright, accent, outline, text]
var W = 'rgba(255, 255, 255, 1)', O = 'rgba(255, 255, 255, 0.92)';
var PRESETS = {
    orange:   ['rgba(255, 176, 32, 1)',  'rgba(255, 94, 0, 1)',   'rgba(46, 4, 4, 1)',   'rgba(122, 10, 6, 1)',  'rgba(255, 78, 0, 1)',   'rgba(255, 196, 140, 1)', O, W],
    blue:     ['rgba(90, 180, 255, 1)',  'rgba(0, 110, 230, 1)',  'rgba(4, 14, 48, 1)',  'rgba(10, 50, 140, 1)', 'rgba(0, 130, 255, 1)',  'rgba(150, 215, 255, 1)', O, W],
    green:    ['rgba(120, 230, 140, 1)', 'rgba(0, 160, 90, 1)',   'rgba(2, 30, 16, 1)',  'rgba(6, 90, 50, 1)',   'rgba(0, 180, 100, 1)',  'rgba(170, 255, 200, 1)', O, W],
    purple:   ['rgba(200, 140, 255, 1)', 'rgba(130, 40, 220, 1)', 'rgba(24, 4, 44, 1)',  'rgba(80, 16, 140, 1)', 'rgba(160, 60, 255, 1)', 'rgba(220, 180, 255, 1)', O, W],
    red:      ['rgba(255, 90, 90, 1)',   'rgba(200, 0, 30, 1)',   'rgba(40, 0, 6, 1)',   'rgba(120, 0, 16, 1)',  'rgba(230, 20, 40, 1)',  'rgba(255, 160, 160, 1)', O, W],
    gold:     ['rgba(235, 170, 20, 1)',  'rgba(185, 115, 0, 1)',  'rgba(40, 26, 0, 1)',  'rgba(120, 80, 0, 1)',  'rgba(230, 170, 0, 1)',  'rgba(250, 210, 110, 1)', O, W],
    teal:     ['rgba(20, 185, 185, 1)',  'rgba(0, 125, 135, 1)',  'rgba(0, 30, 34, 1)',  'rgba(0, 90, 100, 1)',  'rgba(0, 180, 180, 1)',  'rgba(120, 225, 220, 1)', O, W],
    charcoal: ['rgba(210, 210, 210, 1)', 'rgba(120, 120, 126, 1)', 'rgba(14, 14, 16, 1)', 'rgba(40, 40, 46, 1)',  'rgba(90, 90, 100, 1)',  'rgba(190, 190, 200, 1)', O, W],
    christmas:['rgba(30, 160, 70, 1)',   'rgba(0, 105, 45, 1)',   'rgba(40, 0, 4, 1)',   'rgba(140, 0, 14, 1)',  'rgba(205, 20, 30, 1)',  'rgba(255, 205, 100, 1)', 'rgba(255, 215, 120, 0.95)', W],
    tree:     ['rgba(230, 30, 40, 1)',   'rgba(160, 0, 20, 1)',   'rgba(2, 34, 18, 1)',  'rgba(8, 92, 44, 1)',   'rgba(20, 150, 70, 1)',  'rgba(255, 210, 110, 1)', 'rgba(255, 215, 120, 0.95)', W],
    cff:      ['rgba(0, 165, 80, 1)',    'rgba(0, 120, 60, 1)',   'rgba(6, 16, 60, 1)',  'rgba(14, 50, 160, 1)', 'rgba(20, 70, 200, 1)',  'rgba(235, 50, 55, 1)',   O, W]
};

var DEFAULT_LOGO = './images/cff-logo.png';

var FONTS = {
    encode: '"PILL-ENCODE", "Arial Black", Arial, sans-serif',
    montserrat: '"PILL-MONTSERRAT", "Arial Black", Arial, sans-serif'
};

// Look fields come from the SHOW LOOK card (the server copies them in at play time).
// These defaults apply when a rundown has no card.
var LOOK_DEFAULTS = { f11: 'orange', f16: 'pill', f15: 'smooth', f14: 'encode', f13: 'hide', f12: DEFAULT_LOGO, f10: '6' };
var LOOK_FIELDS = ['f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12', 'f13', 'f14', 'f15', 'f16'];

// "strap" (PILL_STRAP) or "scripture" (SCRIPTURE); set by the template before this file loads.
var PILL_LAYOUT = window.PILL_LAYOUT || 'strap';

function fieldText(id) {
    var el = e(id);
    var v = el ? el.innerText.trim() : '';
    return v || LOOK_DEFAULTS[id] || '';
}

// Build the graphic and the hidden data fields (called from the template's <body>).
function buildPill() {
    document.querySelector('.SPXWindow').innerHTML = PILL_MARKUP;
    // Song lyrics use the Scripture bar's layout, without the quote marks (see #gfx.song in pill.css)
    if (PILL_LAYOUT === 'scripture' || PILL_LAYOUT === 'song') { document.getElementById('gfx').classList.add('scripture'); }
    if (PILL_LAYOUT === 'song') { document.getElementById('gfx').classList.add('song'); }
    var hidden = document.getElementById('hiddenSpxData');
    var ids = LOOK_FIELDS.concat(['f0', 'f1']);   // f0/f1: items saved before the message list
    (window.SPXGCTemplateDefinition.DataFields || []).forEach(function (f) { if (f.field && ids.indexOf(f.field) < 0) ids.push(f.field); });
    ids.forEach(function (id) {
        if (!document.getElementById(id)) { var d = document.createElement('div'); d.id = id; hidden.appendChild(d); }
    });
}

function applyFields() {
    var root = document.documentElement;
    // f11 = preset; "custom" (or an item saved before presets existed) uses the pickers.
    var preset = PRESETS[fieldText('f11')];
    Object.keys(COLOR_FIELDS).forEach(function (id, i) {
        var v = preset ? preset[i] : fieldText(id);
        if (v) root.style.setProperty(COLOR_FIELDS[id], v);
    });
    root.style.setProperty('--pill-font', FONTS[fieldText('f14')] || FONTS.encode);
    var msg = currentMessage();
    var kicker = msg.tab;
    if (PILL_LAYOUT === 'scripture' && kicker && fieldText('f17')) { kicker += '  \u00b7  ' + fieldText('f17'); }
    e('text1').innerHTML = kicker;
    // lyrics keep their line breaks; other text is one flowing line
    e('text2').innerHTML = msg.main.replace(/\r?\n|<br\s*\/?>/gi, PILL_LAYOUT === 'song' ? '<br>' : ' ');
    e('tab').style.display = kicker === '' ? 'none' : 'block';
    // f12 = logo file, f13 = show/hide (items saved before the logo existed show it)
    var showLogo = fieldText('f13') !== 'hide';
    var logoSrc = fieldText('f12') || DEFAULT_LOGO;
    if (showLogo && e('logoImg').getAttribute('src') !== logoSrc) e('logoImg').setAttribute('src', logoSrc);
    e('gfx').classList.toggle('has-logo', showLogo);
    var style = fieldText('f16');
    ['news', 'news-glossy', 'news-white', 'news-slabs', 'sweep'].forEach(function (c) { e('gfx').classList.remove(c); });
    if (style === 'news-sweep') { e('gfx').classList.add('sweep'); }
    else if (/^news-/.test(style)) { e('gfx').classList.add('news', style); }
    var theme = fieldText('f11');
    e('gfx').classList.toggle('xmas', theme === 'christmas' || theme === 'tree');
    e('gfx').classList.toggle('xmas-tree', theme === 'tree');
    fitText();
    buildGarland();
    layoutNews();
    // Measure again once the bundled font has loaded.
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () { fitText(); buildGarland(); layoutNews(); });
    }
}

// Shrink the main text when it is wider than the bar's maximum width.
function fitText() {
    var text = e('text2');
    var bar = e('bar');
    text.style.fontSize = '';
    if (PILL_LAYOUT === 'scripture' || PILL_LAYOUT === 'song') {
        // The text always stays full size. A verse longer than four lines first makes the
        // bar wider (66% up to 92% of the screen); a longer one still wraps onto more lines
        // and the bar grows upwards.
        var gfx = e('gfx');
        gfx.style.width = ''; gfx.style.maxWidth = '';
        var size = parseFloat(getComputedStyle(text).fontSize);
        var lineH = parseFloat(getComputedStyle(text).lineHeight) / size || 1.3;
        // a song's lines should each stay on one line; a verse may use up to four
        var maxLines = PILL_LAYOUT === 'song' ? (text.innerHTML.split(/<br\s*\/?>/i).length + 0.2) : 4.2;
        for (var w = 68; w <= 92 && text.scrollHeight > size * lineH * maxLines; w += 2) {
            gfx.style.width = w + 'vw'; gfx.style.maxWidth = w + 'vw';
        }
        return;
    }
    var cs = getComputedStyle(bar);
    var room = bar.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    var need = text.scrollWidth;
    if (need > room && room > 0) {
        var base = parseFloat(getComputedStyle(text).fontSize);
        text.style.fontSize = (base * room / need * 0.98) + 'px';
    }
}

// Put the news decoration layers exactly over the bar.
function layoutNews() {
    var bar = e('bar');
    ['newsBack', 'newsFront'].forEach(function (id) {
        var d = e(id);
        d.style.left = bar.offsetLeft + 'px';
        d.style.top = bar.offsetTop + 'px';
        d.style.width = bar.offsetWidth + 'px';
        d.style.height = bar.offsetHeight + 'px';
    });
}

// Draw the garland to fit the bar's current width.
function buildGarland() {
    var host = e('garland');
    if (!e('gfx').classList.contains('xmas')) { host.innerHTML = ''; return; }
    var bar = e('bar');
    var vw = window.innerWidth / 100;
    var W = bar.offsetWidth;
    var inset = 2.2 * vw, top = 0.3 * vw, depth = 1.5 * vw;
    var n = Math.max(3, Math.round((W - 2 * inset) / (7.5 * vw)));
    var step = (W - 2 * inset) / n;
    var colors = ['#ff4040', '#ffd34d', '#4da3ff', '#ffffff', '#6dff8a'];
    var d = 'M' + inset + ' ' + top;
    var bulbs = '', baubles = '', knots = '';
    function q(p0, c, p2, t) { return (1 - t) * (1 - t) * p0 + 2 * (1 - t) * t * c + t * t * p2; }
    for (var i = 0; i < n; i++) {
        var x0 = inset + step * i, x2 = x0 + step, cx = x0 + step / 2, cy = top + depth * 2;
        d += ' Q' + cx + ' ' + cy + ' ' + x2 + ' ' + top;
        [0.18, 0.38, 0.62, 0.82].forEach(function (t, k) {
            var bx = q(x0, cx, x2, t), by = q(top, cy, top, t) + 0.25 * vw;
            var col = colors[(i * 4 + k) % colors.length];
            bulbs += '<circle class="bulb d' + ((i + k) % 4) + '" cx="' + bx + '" cy="' + by + '" r="' + (0.28 * vw) + '" fill="' + col + '"/>';
        });
        if (i % 2 === 0) {
            var hx = cx, hy = top + depth, len = 1.1 * vw, r = 0.7 * vw;
            var fill = i % 4 === 0 ? 'url(#baubleRed)' : 'url(#baubleGold)';
            baubles += '<g class="bauble" style="transform-origin:' + hx + 'px ' + hy + 'px;animation-delay:' + (-i * 0.6) + 's">' +
                '<line x1="' + hx + '" y1="' + hy + '" x2="' + hx + '" y2="' + (hy + len) + '" stroke="#e8d08a" stroke-width="' + (0.08 * vw) + '"/>' +
                '<rect x="' + (hx - 0.22 * vw) + '" y="' + (hy + len - 0.1 * vw) + '" width="' + (0.44 * vw) + '" height="' + (0.3 * vw) + '" rx="' + (0.06 * vw) + '" fill="#d9b44a"/>' +
                '<circle cx="' + hx + '" cy="' + (hy + len + r) + '" r="' + r + '" fill="' + fill + '"/>' +
                '<circle cx="' + (hx - r * 0.35) + '" cy="' + (hy + len + r * 0.6) + '" r="' + (r * 0.25) + '" fill="rgba(255,255,255,0.75)"/></g>';
        }
        knots += '<circle cx="' + x2 + '" cy="' + top + '" r="' + (0.45 * vw) + '" fill="#b3122a" stroke="#ffd56a" stroke-width="' + (0.08 * vw) + '"/>';
    }
    var H = top + depth + 3.6 * vw;
    host.style.left = bar.offsetLeft + 'px';
    // hang from the lowest part of the strap (the white strip in the Sweep style)
    var bottom = bar.offsetTop + bar.offsetHeight, tab = e('tab');
    if (e('gfx').classList.contains('sweep') && tab.style.display !== 'none') {
        bottom = Math.max(bottom, tab.offsetTop + tab.offsetHeight);
    }
    host.style.top = (bottom - (bottom > bar.offsetTop + bar.offsetHeight ? 0.15 : 0.55) * vw) + 'px';
    host.innerHTML =
        '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg">' +
        '<defs>' +
        '<radialGradient id="baubleRed" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#ff7a7a"/><stop offset="0.5" stop-color="#d0101e"/><stop offset="1" stop-color="#6a0008"/></radialGradient>' +
        '<radialGradient id="baubleGold" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#fff1b0"/><stop offset="0.5" stop-color="#e2b23a"/><stop offset="1" stop-color="#7a5600"/></radialGradient>' +
        '</defs>' +
        baubles +
        '<path d="' + d + '" fill="none" stroke="#0b4a22" stroke-width="' + (1.0 * vw) + '" stroke-linecap="round"/>' +
        '<path d="' + d + '" fill="none" stroke="#2f8f4a" stroke-width="' + (1.25 * vw) + '" stroke-linecap="round" stroke-dasharray="' + (0.12 * vw) + ' ' + (0.32 * vw) + '"/>' +
        '<path d="' + d + '" fill="none" stroke="#5cc06e" stroke-width="' + (0.8 * vw) + '" stroke-linecap="round" stroke-dasharray="' + (0.08 * vw) + ' ' + (0.45 * vw) + '" stroke-dashoffset="' + (0.2 * vw) + '"/>' +
        bulbs + knots +
        '</svg>';
}

function runTemplateUpdate() {
    applyFields();
    // An UPDATE while on air only changes text/colors; it does not replay the IN.
    if (isOnAir) {
        startLoop();
        if (!ROT.timer) scheduleRotate();   // e.g. a message was added to a one-message pill
        return;
    }
    setTimeout(runAnimationIN, 40);
}

// ---------- message list (Loop / Sermon pills) ----------
// f20 holds one message per line: "Tab text | Main text" (or just the main text).
// While on air the pill moves to the next message every f21 seconds; f22 says how:
// "fade" swaps the text, "replay" animates out and in, a number hides it that many seconds.
var ROT = { idx: 0, timer: null, token: 0, internal: false };

function messages() {
    // SPX sends text areas HTML-escaped with line breaks as <br>
    var raw = PILL_LAYOUT === 'strap' ? htmlDecode(fieldText('f20')) : '';
    var list = raw.split(/\r?\n|<br\s*\/?>/i).map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
        var k = l.indexOf('|');
        return k >= 0 ? { tab: l.slice(0, k).trim(), main: l.slice(k + 1).trim() } : { tab: '', main: l };
    });
    return list.length ? list : [{ tab: htmlDecode(fieldText('f0')), main: htmlDecode(fieldText('f1')) }];
}

function currentMessage() {
    var list = messages();
    if (ROT.idx >= list.length) ROT.idx = 0;
    return list[ROT.idx];
}

function clearRotate() {
    ROT.token++;
    if (ROT.timer) clearTimeout(ROT.timer);
    ROT.timer = null;
}

function scheduleRotate(extraMs) {
    clearRotate();
    if (messages().length < 2) return;
    var t = ROT.token, seconds = parseInt(fieldText('f21'), 10) || 10;
    ROT.timer = setTimeout(function () { if (t === ROT.token) rotateNext(t); }, seconds * 1000 + (extraMs || 0));
}

function rotateNext(t) {
    ROT.timer = null;
    var mode = fieldText('f22') || 'fade';
    ROT.idx = (ROT.idx + 1) % messages().length;
    if (mode === 'fade' && isOnAir) {
        anime.remove(['#text1', '#text2']);
        anime({
            targets: ['#text1', '#text2'], opacity: 0, translateY: '-25%', duration: 280, easing: 'easeInQuad',
            complete: function () {
                if (t !== ROT.token) return;
                applyFields();
                anime({ targets: ['#text1', '#text2'], opacity: [0, 1], translateY: ['35%', '0%'], duration: 450, easing: 'easeOutQuad' });
                sweep(900);
                scheduleRotate();
            }
        });
        return;
    }
    // animate out, optionally stay hidden, then come back with the next message
    var hideMs = mode === 'replay' || mode === 'fade' ? 0 : (parseInt(mode, 10) || 0) * 1000;
    ROT.internal = true;
    runAnimationOUT();
    ROT.internal = false;
    ROT.timer = setTimeout(function () {
        if (t !== ROT.token) return;
        ROT.timer = null;
        applyFields();
        ROT.internal = true;
        runAnimationIN();
        ROT.internal = false;
    }, 1200 + hideMs);
}

function sweep(duration) {
    return anime({
        targets: '#bar .shine',
        translateX: ['-120%', '560%'],
        skewX: [-20, -20],
        duration: duration,
        easing: 'easeInOutSine'
    });
}

function startLoop() {
    stopLoop();
    var seconds = parseInt(fieldText('f10'), 10);
    if (!isOnAir || !seconds) return;
    loopAnim = setInterval(function () { sweep(1100); }, seconds * 1000);
}

function stopLoop() {
    if (loopAnim) clearInterval(loopAnim);
    loopAnim = null;
}

// Which SPX flare suits the current colour theme.
var FLARE_FOR = {
    blue: 'bluish', teal: 'bluish', purple: 'bluish', cff: 'bluish', green: 'bluish',
    red: 'reddish'
};

var ALL_PARTS = ['#gfx', '#bar', '#tab', '#logo', '#tree', '#garland', '#bow', '#text1', '#text2',
    '#bar .shine', '#bar .slash', '#stinger .panel', '#stinger .hoop', '#stinger .ring',
    '#stinger .flare', '#stinger .dashes'];

function isStinger() {
    return fieldText('f15') === 'stinger';
}

// Size the stinger to cover the strap (plus margin) and set up its pieces.
function prepareStinger() {
    var st = e('stinger'), gfx = e('gfx'), bar = e('bar');
    var vw = window.innerWidth / 100;
    var left = gfx.offsetLeft - 3 * vw, top = gfx.offsetTop - 3.5 * vw;
    var w = gfx.offsetWidth + 6 * vw, h = gfx.offsetHeight + 7 * vw;
    st.style.left = left + 'px';
    st.style.top = top + 'px';
    st.style.width = w + 'px';
    st.style.height = h + 'px';
    st.style.display = 'block';
    // hoop/flare/dashes are positioned relative to the bar's centre line
    var barMid = gfx.offsetTop + bar.offsetTop + bar.offsetHeight / 2 - top;
    ['.hoop', '.ring', '.flare'].forEach(function (c) {
        st.querySelector(c).style.top = barMid + 'px';
    });
    var dashes = st.querySelector('.dashes');
    dashes.style.top = (gfx.offsetTop + bar.offsetTop - top - 1.4 * vw) + 'px';
    dashes.style.left = (gfx.offsetLeft + bar.offsetLeft - left + bar.offsetWidth * 0.55) + 'px';
    st.querySelector('.flare').src = './images/flares/' + (FLARE_FOR[fieldText('f11')] || 'golden') + '.png';
    return { w: w, h: h, hoopX: gfx.offsetLeft + bar.offsetLeft - left + 3 * vw };
}

function isSweep() { return fieldText('f16') === 'news-sweep'; }

// "live" on #gfx runs the decorations (snow, lights); without it they are paused (see pill.css)
var liveTimer = null;
function setLive(on) {
    clearTimeout(liveTimer);
    if (on) { e('gfx').classList.add('live'); return; }
    liveTimer = setTimeout(function () { if (!isOnAir) e('gfx').classList.remove('live'); }, 2500);  // after the OUT animation
}

function runAnimationIN() {
    setLive(true);
    if (!ROT.internal) { ROT.idx = 0; applyFields(); }
    scheduleRotate(1500);                  // count from the end of the IN animation
    if (isStinger()) { runStingerIN(); return; }
    if (isSweep()) { runSweepIN(); return; }
    runAnimationMAIN();
}

function runAnimationOUT() {
    setLive(false);
    if (!ROT.internal) clearRotate();      // STOP from SPX ends the rotation
    if (isStinger()) { runStingerOUT(); return; }
    if (isSweep()) { runSweepOUT(); return; }
    runAnimationOUTMAIN();
}

var SWEEP_PARTS = ['#gfx', '#bar', '#tab', '#logo', '#tree', '#garland', '#bow', '#text1', '#text2',
    '#bar .shine', '.s-head', '.s-accent', '.s-glint'];

// Sweep bar: head block pops, bar grows out of it, accent docks, white strip slides under.
function runSweepIN() {
    isOnAir = true;
    anime.remove(SWEEP_PARTS);
    var vw = window.innerWidth / 100;
    anime.timeline({ easing: 'easeOutExpo' })
        .add({ targets: '#gfx', opacity: [0, 1], duration: 40, easing: 'linear' }, 0)
        .add({ targets: '.s-head', scale: [0, 1], skewX: [-14, -14], opacity: [0, 1], duration: 380, easing: 'easeOutBack' }, 0)
        .add({ targets: '#bar', scaleX: [0, 1], opacity: [1, 1], duration: 650 }, 200)
        .add({ targets: '.s-accent', translateX: [40 * vw, 0], skewX: [-14, -14], opacity: [0, 0.95], duration: 700 }, 240)
        .add({ targets: '.s-glint', translateX: [-6 * vw, 0], skewX: [-14, -14], opacity: [0, 1], duration: 600 }, 420)
        .add({ targets: '#tab', scaleX: [0, 1], opacity: [1, 1], duration: 650 }, 520)
        .add({ targets: '#text2', opacity: [0, 1], translateX: [-2 * vw, 0], duration: 600 }, 480)
        .add({ targets: '#text1', opacity: [0, 1], translateX: [-1.5 * vw, 0], duration: 500 }, 720)
        .add({ targets: '#logo', scale: [0, 1], rotate: [-90, 0], opacity: [0, 1], duration: 650, easing: 'easeOutBack' }, 120)
        .add({ targets: '#garland', opacity: [0, 1], translateY: ['-1.5vw', '0vw'], duration: 700, easing: 'easeOutBounce' }, 700)
        .add({ targets: '#bow', scale: [0, 1], opacity: [0, 1], duration: 600, easing: 'easeOutBack' }, 600)
        .add({ targets: '#tree', scale: [0, 1], opacity: [0, 1], duration: 700, easing: 'easeOutBack' }, 750)
        .add({
            targets: '#bar .shine',
            translateX: ['-120%', '560%'],
            skewX: [-20, -20],
            duration: 1000,
            easing: 'easeInOutSine',
            complete: startLoop
        }, 900);
}

function runSweepOUT() {
    isOnAir = false;
    stopLoop();
    anime.remove(SWEEP_PARTS);
    var vw = window.innerWidth / 100;
    anime.timeline({ easing: 'easeInExpo' })
        .add({ targets: ['#text1', '#text2'], opacity: 0, duration: 200, easing: 'linear' }, 0)
        .add({ targets: ['#garland', '#bow', '#tree', '#logo'], opacity: 0, duration: 250, easing: 'linear' }, 0)
        .add({ targets: '#tab', scaleX: 0, duration: 380 }, 60)
        .add({ targets: '.s-accent', translateX: 40 * vw, skewX: [-14, -14], duration: 450 }, 80)
        .add({ targets: '.s-glint', opacity: 0, duration: 200, easing: 'linear' }, 80)
        .add({ targets: '#bar', scaleX: 0, duration: 450 }, 180)
        .add({ targets: '.s-head', scale: 0, skewX: [-14, -14], duration: 300, easing: 'easeInBack' }, 520)
        .add({ targets: '#gfx', opacity: 0, duration: 80, easing: 'linear' }, 820);
}

function runStingerIN() {
    isOnAir = true;
    anime.remove(ALL_PARTS);
    var g = prepareStinger();
    var st = e('stinger');
    st.querySelector('.hoop').style.left = g.hoopX + 'px';
    st.querySelector('.ring').style.left = g.hoopX + 'px';
    // reset strap parts to their resting state, revealed by a clip that follows the wipe
    anime.set(['#bar', '#tab', '#logo', '#tree', '#garland', '#bow', '#text1', '#text2'],
        { opacity: 1, scale: 1, scaleX: 1, scaleY: 1, rotate: 0, translateX: 0, translateY: 0 });
    anime.set('#bar .slash', { translateX: '0%', opacity: 0.85 });
    anime.set('#gfx', { opacity: 1, clipPath: 'inset(-60% 100% -60% -10%)' });

    anime.timeline({ easing: 'easeInOutExpo' })
        .add({
            targets: '#stinger .panel',
            translateX: [-g.w * 0.6, g.w * 1.25],
            skewX: [-22, -22],
            duration: 900,
            delay: anime.stagger(55, { from: 'last' })
        }, 0)
        .add({
            targets: '#gfx',
            clipPath: ['inset(-60% 100% -60% -10%)', 'inset(-60% -10% -60% -10%)'],
            duration: 640,
            easing: 'easeInOutQuart'
        }, 260)
        .add({
            targets: '#stinger .hoop',
            scale: [0.2, 2.4],
            opacity: [{ value: 1, duration: 120 }, { value: 0, duration: 520 }],
            rotate: [0, 70],
            duration: 640,
            easing: 'easeOutCubic'
        }, 120)
        .add({
            targets: '#stinger .ring',
            scale: [0.1, 1.8],
            opacity: [{ value: 0.9, duration: 80 }, { value: 0, duration: 420 }],
            duration: 500,
            easing: 'easeOutQuad'
        }, 200)
        .add({
            targets: '#text2',
            translateX: ['8vw', '0vw'],
            opacity: [0, 1],
            duration: 700,
            easing: 'easeOutExpo'
        }, 420)
        .add({
            targets: '#text1',
            translateX: ['5vw', '0vw'],
            opacity: [0, 1],
            duration: 600,
            easing: 'easeOutExpo'
        }, 500)
        .add({
            targets: '#stinger .flare',
            translateX: [0, g.w * 0.9],
            scaleX: [0.6, 1.4],
            opacity: [{ value: 1, duration: 200 }, { value: 1, duration: 300 }, { value: 0, duration: 300 }],
            duration: 800,
            easing: 'easeInOutSine'
        }, 380)
        .add({
            targets: '#stinger .dashes',
            translateX: ['-4vw', '0vw'],
            opacity: [{ value: 1, duration: 150 }, { value: 1, duration: 450 }, { value: 0, duration: 250 }],
            duration: 850,
            easing: 'easeOutExpo'
        }, 520)
        .add({
            targets: ['#logo', '#bow', '#tree'],
            scale: [0.6, 1],
            duration: 600,
            easing: 'easeOutBack'
        }, 480)
        .add({
            targets: '#bar .shine',
            translateX: ['-120%', '560%'],
            skewX: [-20, -20],
            duration: 900,
            easing: 'easeInOutSine',
            complete: function () {
                st.style.display = 'none';
                e('gfx').style.clipPath = '';
                startLoop();
            }
        }, 900);
}

function runStingerOUT() {
    isOnAir = false;
    stopLoop();
    anime.remove(ALL_PARTS);
    var g = prepareStinger();
    anime.timeline({ easing: 'easeInOutExpo' })
        .add({
            targets: '#stinger .panel',
            translateX: [-g.w * 0.6, g.w * 1.25],
            skewX: [-22, -22],
            duration: 820,
            delay: anime.stagger(50, { from: 'last' })
        }, 0)
        .add({
            targets: '#gfx',
            clipPath: ['inset(-60% -10% -60% -10%)', 'inset(-60% -10% -60% 100%)'],
            duration: 600,
            easing: 'easeInOutQuart'
        }, 200)
        .add({
            targets: '#stinger .flare',
            translateX: [0, g.w * 0.9],
            opacity: [{ value: 1, duration: 150 }, { value: 0, duration: 450 }],
            duration: 600,
            easing: 'easeInOutSine',
            complete: function () {
                e('stinger').style.display = 'none';
                e('gfx').style.opacity = 0;
                e('gfx').style.clipPath = '';
            }
        }, 260);
}

function runAnimationMAIN() {
    isOnAir = true;
    anime.remove(['#gfx', '#bar', '#tab', '#logo', '#tree', '#garland', '#bow', '#text1', '#text2', '#bar .shine', '#bar .slash']);
    anime.timeline({ easing: 'easeOutExpo' })
        .add({ targets: '#gfx', opacity: [0, 1], duration: 60, easing: 'linear' }, 0)
        .add({
            targets: '#bar',
            scaleX: [0.04, 1],
            opacity: [0, 1],
            duration: 700
        }, 0)
        .add({
            targets: '#logo',
            scale: [0, 1],
            rotate: [-90, 0],
            opacity: [0, 1],
            duration: 700,
            easing: 'easeOutBack'
        }, 120)
        .add({
            targets: '#bar .slash',
            translateX: ['-260%', '0%'],
            opacity: [0, 0.85],
            duration: 750,
            easing: 'easeOutQuart'
        }, 260)
        .add({
            targets: '#text2',
            opacity: [0, 1],
            translateY: ['60%', '0%'],
            duration: 600
        }, 340)
        .add({
            targets: '#tab',
            scaleY: [0, 1],
            opacity: [0, 1],
            duration: 520,
            easing: 'easeOutBack'
        }, 420)
        .add({
            targets: '#text1',
            opacity: [0, 1],
            translateY: ['40%', '0%'],
            duration: 420
        }, 600)
        .add({
            targets: '#garland',
            opacity: [0, 1],
            translateY: ['-1.5vw', '0vw'],
            duration: 700,
            easing: 'easeOutBounce'
        }, 560)
        .add({
            targets: '#bow',
            scale: [0, 1],
            rotate: [-30, 0],
            opacity: [0, 1],
            duration: 600,
            easing: 'easeOutBack'
        }, 520)
        .add({
            targets: '#tree',
            scale: [0, 1],
            opacity: [0, 1],
            duration: 700,
            easing: 'easeOutBack'
        }, 650)
        .add({
            targets: '#bar .shine',
            translateX: ['-120%', '560%'],
            skewX: [-20, -20],
            duration: 1000,
            easing: 'easeInOutSine',
            complete: startLoop
        }, 700);
}

function runAnimationOUTMAIN() {
    isOnAir = false;
    stopLoop();
    anime.remove(['#gfx', '#bar', '#tab', '#logo', '#tree', '#garland', '#bow', '#text1', '#text2', '#bar .shine', '#bar .slash']);
    anime.timeline({ easing: 'easeInCubic' })
        .add({ targets: ['#text1', '#text2'], opacity: 0, translateY: '-30%', duration: 220 }, 0)
        .add({ targets: '#tab', scaleY: 0, opacity: 0, duration: 260 }, 80)
        .add({ targets: '#logo', scale: 0, rotate: -90, opacity: 0, duration: 380 }, 120)
        .add({ targets: '#tree', scale: 0, opacity: 0, duration: 320 }, 60)
        .add({ targets: ['#garland', '#bow'], opacity: 0, duration: 260 }, 0)
        .add({ targets: '#bar', scaleX: 0.04, opacity: 0, duration: 420, easing: 'easeInExpo' }, 180)
        .add({ targets: '#gfx', opacity: 0, duration: 120, easing: 'linear' }, 560);
}


document.addEventListener('DOMContentLoaded', function () {
    if (typeof e !== 'function') return;
    var params = new URLSearchParams(window.location.search);
    var preview = params.has('preview') || params.has('still');
    if (preview) document.documentElement.classList.add('preview');
    if (preview || !e('f1').innerText.trim()) {
        window.SPXGCTemplateDefinition.DataFields.forEach(function (field) {
            if (field.field && field.value && e(field.field) && !e(field.field).innerText) {
                e(field.field).innerText = field.value;
            }
        });
    }
    if (params.has('still')) {
        applyFields();
        e('gfx').style.opacity = 1;
        return;
    }
    if (params.has('preview') || window.location.protocol === 'file:') {
        runTemplateUpdate();
    }
});

var PILL_MARKUP = `
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
    <filter id="pillMotionBlur" x="-50%" y="0" width="200%" height="100%">
        <feGaussianBlur stdDeviation="22 0" />
    </filter>
</svg>
<div id="stinger" aria-hidden="true">
    <div class="panel p3"></div>
    <div class="panel p1"></div>
    <div class="panel p2"></div>
    <div class="panel p4"></div>
    <div class="panel p5"></div>
    <img class="hoop" src="./images/flares/flare-hoop.png" alt="" />
    <div class="ring"></div>
    <img class="flare" src="./images/flares/golden.png" alt="" />
    <div class="dashes"><i></i><i></i><i></i><i></i><i></i></div>
</div>
<div id="gfx">
    <div id="logo"><img id="logoImg" alt="" /></div>
    <div id="tab"><span id="text1"></span></div>
    <div id="garland" aria-hidden="true"></div>
    <div id="bow" aria-hidden="true">
        <svg viewBox="0 0 100 72" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <linearGradient id="bowG" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#ff4b55" />
                    <stop offset="1" stop-color="#a1000f" />
                </linearGradient>
            </defs>
            <path d="M46 36 L30 70 L38 66 L42 72 L50 40 Z" fill="#b3001a" stroke="#ffd56a" stroke-width="1.5" />
            <path d="M54 36 L70 70 L62 66 L58 72 L50 40 Z" fill="#b3001a" stroke="#ffd56a" stroke-width="1.5" />
            <path d="M50 34 C30 4 4 8 8 28 C11 44 34 42 50 36 Z" fill="url(#bowG)" stroke="#ffd56a" stroke-width="2" />
            <path d="M50 34 C70 4 96 8 92 28 C89 44 66 42 50 36 Z" fill="url(#bowG)" stroke="#ffd56a" stroke-width="2" />
            <path d="M22 22 C30 18 40 24 46 32" stroke="rgba(255,255,255,0.45)" stroke-width="3" fill="none" stroke-linecap="round" />
            <ellipse cx="50" cy="35" rx="8" ry="9" fill="#d10a1f" stroke="#ffd56a" stroke-width="2" />
        </svg>
    </div>
    <div id="tree" aria-hidden="true">
        <svg viewBox="0 0 100 124" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <linearGradient id="treeG" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stop-color="#4fcf6c" />
                    <stop offset="0.55" stop-color="#1c8a3e" />
                    <stop offset="1" stop-color="#0a4f22" />
                </linearGradient>
                <radialGradient id="ornR" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#ff8a8a" /><stop offset="0.55" stop-color="#d0101e" /><stop offset="1" stop-color="#6a0008" /></radialGradient>
                <radialGradient id="ornG" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#fff3b8" /><stop offset="0.55" stop-color="#e2b23a" /><stop offset="1" stop-color="#7a5600" /></radialGradient>
                <radialGradient id="ornB" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#b8dcff" /><stop offset="0.55" stop-color="#2a7be0" /><stop offset="1" stop-color="#0b2e70" /></radialGradient>
            </defs>
            <!-- trunk and gifts -->
            <rect x="44" y="96" width="12" height="16" rx="2" fill="#6b3d1a" />
            <rect x="16" y="104" width="22" height="18" rx="2" fill="#c8102e" />
            <rect x="25.5" y="104" width="3" height="18" fill="#ffd56a" />
            <rect x="16" y="111" width="22" height="3" fill="#ffd56a" />
            <path d="M27 104 C21 97 18 103 27 104 C36 97 33 103 27 104" stroke="#ffd56a" stroke-width="2" fill="none" />
            <rect x="62" y="108" width="20" height="14" rx="2" fill="#1d6fd1" />
            <rect x="70.5" y="108" width="3" height="14" fill="#ffffff" />
            <rect x="62" y="113.5" width="20" height="3" fill="#ffffff" />
            <rect x="48" y="112" width="12" height="10" rx="1.5" fill="#1f9a4a" />
            <rect x="53" y="112" width="2" height="10" fill="#ffd56a" />
            <!-- tiers, bottom first, with zigzag branch tips -->
            <polygon points="50,48 90,98 80,94 72,100 62,95 50,101 38,95 28,100 20,94 10,98" fill="url(#treeG)" />
            <polygon points="50,30 80,72 72,68 64,73 57,69 50,74 43,69 36,73 28,68 20,72" fill="url(#treeG)" />
            <polygon points="50,14 71,48 64,45 58,49 50,46 42,49 36,45 29,48" fill="url(#treeG)" />
            <!-- snow on branch tips -->
            <g fill="#ffffff" opacity="0.92">
                <ellipse cx="10.5" cy="97" rx="4" ry="1.6" /><ellipse cx="28" cy="99" rx="3.5" ry="1.4" /><ellipse cx="50" cy="100" rx="4" ry="1.5" />
                <ellipse cx="72" cy="99" rx="3.5" ry="1.4" /><ellipse cx="89.5" cy="97" rx="4" ry="1.6" />
                <ellipse cx="20.5" cy="71" rx="3.4" ry="1.4" /><ellipse cx="36" cy="72" rx="3" ry="1.2" /><ellipse cx="50" cy="73" rx="3.4" ry="1.3" />
                <ellipse cx="64" cy="72" rx="3" ry="1.2" /><ellipse cx="79.5" cy="71" rx="3.4" ry="1.4" />
                <ellipse cx="29.5" cy="47.5" rx="3" ry="1.2" /><ellipse cx="50" cy="45.5" rx="3" ry="1.2" /><ellipse cx="70.5" cy="47.5" rx="3" ry="1.2" />
                <path d="M44 24 Q50 16 56 24 Q53 21 50 23 Q47 21 44 24 Z" />
            </g>
            <!-- tinsel -->
            <path d="M33 40 Q50 48 66 38" stroke="#ffd56a" stroke-width="2" stroke-dasharray="0.5 3" stroke-linecap="round" fill="none" />
            <path d="M25 62 Q50 74 76 60" stroke="#ffd56a" stroke-width="2.2" stroke-dasharray="0.5 3" stroke-linecap="round" fill="none" />
            <path d="M16 88 Q50 102 85 86" stroke="#ffd56a" stroke-width="2.4" stroke-dasharray="0.5 3" stroke-linecap="round" fill="none" />
            <!-- ornaments -->
            <circle cx="42" cy="36" r="3.4" fill="url(#ornR)" /><circle cx="60" cy="40" r="3" fill="url(#ornB)" />
            <circle cx="32" cy="58" r="3.8" fill="url(#ornG)" /><circle cx="56" cy="60" r="3.6" fill="url(#ornR)" /><circle cx="70" cy="64" r="3.4" fill="url(#ornB)" />
            <circle cx="24" cy="84" r="4" fill="url(#ornB)" /><circle cx="44" cy="86" r="4" fill="url(#ornG)" /><circle cx="64" cy="82" r="4" fill="url(#ornR)" /><circle cx="80" cy="88" r="3.6" fill="url(#ornG)" />
            <!-- twinkling lights -->
            <circle class="light" cx="50" cy="32" r="1.6" fill="#fff6c8" /><circle class="light" cx="36" cy="48" r="1.6" fill="#ff6b6b" />
            <circle class="light" cx="64" cy="50" r="1.6" fill="#8fd0ff" /><circle class="light" cx="44" cy="68" r="1.7" fill="#fff6c8" />
            <circle class="light" cx="74" cy="76" r="1.7" fill="#ff6b6b" /><circle class="light" cx="28" cy="76" r="1.7" fill="#8fd0ff" />
            <circle class="light" cx="54" cy="92" r="1.8" fill="#fff6c8" /><circle class="light" cx="34" cy="94" r="1.8" fill="#ff6b6b" />
            <!-- star -->
            <polygon class="star" points="50,0 54,9 64,9.5 56.5,15.5 59,25 50,19.5 41,25 43.5,15.5 36,9.5 46,9" fill="#ffd84a" stroke="#fff3b0" stroke-width="1.2" />
        </svg>
    </div>
    <div id="newsBack" class="newsdeco" aria-hidden="true">
        <i class="g-left"></i><i class="g-right"></i>
        <i class="w-a"></i><i class="w-b"></i>
        <i class="l-orange"></i><i class="l-dark"></i><i class="l-white"></i><i class="l-top"></i>
    </div>
    <div id="newsFront" class="newsdeco" aria-hidden="true">
        <i class="s-glint"></i><i class="s-head"></i><i class="s-accent"></i><i class="g-line"></i><i class="w-line"></i><i class="w-line2"></i><i class="l-stripe"></i>
    </div>
    <div id="bar">
        <div class="slash" aria-hidden="true"></div>
        <div class="shine" aria-hidden="true"></div>
        <div class="snow" aria-hidden="true"></div>
        <span id="text2"></span>
    </div>
</div>
`;
