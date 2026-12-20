/* Song lyrics (SONG.html). f0 = song title, f1 = the lines (one per line break).
   The card animates in once; while it is on air, new lines cross-fade inside it and the
   card resizes smoothly, so stepping through a song never flashes the graphic.
   The SHOW LOOK card's colour theme (f11) and font (f14) style the title tab and the bar. */
var isOnAir = false;
var shownKey = '';

// colour theme -> [tab left, tab right, bar dark, bar middle, outline]: the Pill presets (pill.js)
var O = 'rgba(255, 255, 255, 0.92)', GOLD = 'rgba(255, 215, 120, 0.95)';
var SONG_THEMES = {
    orange:    ['rgb(255, 176, 32)', 'rgb(255, 94, 0)',   'rgb(46, 4, 4)',  'rgb(122, 10, 6)', O],
    blue:      ['rgb(90, 180, 255)', 'rgb(0, 110, 230)',  'rgb(4, 14, 48)', 'rgb(10, 50, 140)', O],
    green:     ['rgb(120, 230, 140)', 'rgb(0, 160, 90)',  'rgb(2, 30, 16)', 'rgb(6, 90, 50)', O],
    purple:    ['rgb(200, 140, 255)', 'rgb(130, 40, 220)', 'rgb(24, 4, 44)', 'rgb(80, 16, 140)', O],
    red:       ['rgb(255, 90, 90)',  'rgb(200, 0, 30)',   'rgb(40, 0, 6)',  'rgb(120, 0, 16)', O],
    gold:      ['rgb(235, 170, 20)', 'rgb(185, 115, 0)',  'rgb(40, 26, 0)', 'rgb(120, 80, 0)', O],
    teal:      ['rgb(20, 185, 185)', 'rgb(0, 125, 135)',  'rgb(0, 30, 34)', 'rgb(0, 90, 100)', O],
    charcoal:  ['rgb(210, 210, 210)', 'rgb(120, 120, 126)', 'rgb(14, 14, 16)', 'rgb(40, 40, 46)', O],
    christmas: ['rgb(30, 160, 70)',  'rgb(0, 105, 45)',   'rgb(40, 0, 4)',  'rgb(140, 0, 14)', GOLD],
    tree:      ['rgb(230, 30, 40)',  'rgb(160, 0, 20)',   'rgb(2, 34, 18)', 'rgb(8, 92, 44)', GOLD],
    cff:       ['rgb(0, 165, 80)',   'rgb(0, 120, 60)',   'rgb(6, 16, 60)', 'rgb(14, 50, 160)', O]
};
var SONG_FONTS = {
    encode: '"PILL-ENCODE", "Arial Black", Arial, sans-serif',
    montserrat: '"PILL-MONTSERRAT", "Arial Black", Arial, sans-serif'
};
// fields the SHOW LOOK card copies in (kept so SPX finds a place for each)
var SONG_FIELDS = ['f0', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12', 'f13', 'f14', 'f15', 'f16', 'f18'];

// Read a field as plain text with its line breaks. The data box is hidden, so innerText
// would lose them; and on PLAY, SPX sends the text escaped (cleanUpString: a line break
// becomes "&lt;br&gt;", ' becomes "&#039;"), while UPDATE sends it as typed. Decode both.
function decodeHtml(h) { var t = document.createElement('textarea'); t.innerHTML = h; return t.value; }
function songText(id) {
    var el = document.getElementById(id);
    if (!el) return '';
    var v = decodeHtml(el.innerHTML.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, ''));
    if (/&(lt|gt|amp|quot|#0?39|#92);/.test(v)) v = decodeHtml(v);    // the escaped PLAY copy
    return v.replace(/<br\s*\/?>/gi, '\n').trim();
}
function escHtml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

function buildSong() {
    document.querySelector('.SPXWindow').innerHTML =
        '<div id="gfx" class="card"><div id="title" class="title"><span id="titleText"></span></div>' +
        '<div class="bar"><div id="lines" class="lines"></div></div></div>';
    var hidden = document.getElementById('hiddenSpxData');
    SONG_FIELDS.forEach(function (id) {
        if (!document.getElementById(id)) { var d = document.createElement('div'); d.id = id; hidden.appendChild(d); }
    });
}

// oneLine (the full-width band): the lines run on as one sentence, joined with full stops
function linesHtml(text, oneLine) {
    var parts = text.split(/\r?\n|<br\s*\/?>/i).map(function (l) { return l.trim(); }).filter(Boolean).map(escHtml);
    if (oneLine) {
        // one sentence: each line but the last ends with a full stop (. ! ? stay as they are)
        return '<span class="line">' + parts.map(function (l, i) {
            if (i === parts.length - 1 || /[.!?…]["'”’)]*$/.test(l)) return l;
            return l.replace(/[,;:\-–—\s]+$/, '') + '.';
        }).join(' ') + '</span>';
    }
    return parts.map(function (l) { return '<span class="line">' + l + '</span>'; }).join('');
}

// Width the card needs for this content. A line too wide for the screen first makes the
// text a little smaller (down to 80%); only a longer one wraps.
function measure(title, html) {
    var gfx = document.getElementById('gfx');
    var probe = gfx.cloneNode(true);
    probe.id = 'gfxProbe';
    probe.style.cssText = 'position:absolute;visibility:hidden;width:auto;max-width:none;right:auto;left:0;bottom:0;transform:none;transition:none;opacity:0;';
    probe.querySelector('#lines').innerHTML = html;
    probe.querySelector('#lines').className = 'lines';
    probe.querySelector('#lines').style.fontSize = '';
    probe.querySelector('#titleText').textContent = title;
    probe.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
    document.querySelector('.SPXWindow').appendChild(probe);
    var max = window.innerWidth * (gfx.classList.contains('band') ? 1 : 0.86);
    var w = Math.ceil(probe.getBoundingClientRect().width) + 2;
    var scale = 1, fontPx = 0;
    if (w > max) {
        var ln = probe.querySelector('.lines');
        var pad = probe.offsetWidth - ln.offsetWidth;   // the card's padding
        scale = Math.max(gfx.classList.contains('band') ? 0.62 : 0.8, (max - pad) / ln.scrollWidth);
        var fontPx = parseFloat(getComputedStyle(ln).fontSize) * scale;
        ln.style.fontSize = fontPx + 'px';
        w = Math.ceil(probe.getBoundingClientRect().width) + 2;
    }
    probe.remove();
    return { width: Math.min(w, max), wrap: w > max, scale: scale, fontPx: fontPx };
}

function applyTheme() {
    var t = SONG_THEMES[songText('f11')] || SONG_THEMES.orange;
    var root = document.documentElement.style;
    ['--song-tab-a', '--song-tab-b', '--song-bar-a', '--song-bar-b', '--song-outline'].forEach(function (v, i) { root.setProperty(v, t[i]); });
    root.setProperty('--song-tab-font', SONG_FONTS[songText('f14')] || SONG_FONTS.encode);
    // f18 = look. Auto: the Christmas themes get the dark bar, the others the white one.
    var theme = songText('f11') || 'orange';
    var look = songText('f18') || 'auto';
    if (look === 'auto') look = (theme === 'christmas' || theme === 'tree') ? 'dark' : 'white';
    var gfx = document.getElementById('gfx');
    gfx.classList.toggle('light', look === 'white');
    gfx.classList.toggle('band', look === 'band');
    gfx.classList.toggle('plain', look === 'plain');
    // the centred looks sit at -50%; the band starts at the left edge. Set it here too, so a
    // look changed while the graphic is showing lands in the right place.
    if (isOnAir) gfx.style.transform = look === 'band' ? 'none' : 'translateX(-50%)';
}

// Put the content in; animate the change when the card is already showing
function showContent(animate) {
    var gfx = document.getElementById('gfx');
    var lines = document.getElementById('lines');
    var title = songText('f0');
    var html = linesHtml(songText('f1'), gfx.classList.contains('band'));
    var key = title + '\n' + html;
    var size = measure(title, html);
    var fill = function () {
        document.getElementById('titleText').textContent = title;
        gfx.classList.toggle('no-title', !title);
        lines.innerHTML = html;
        lines.classList.toggle('wrap', size.wrap);
        lines.style.fontSize = size.scale < 1 ? size.fontPx + 'px' : '';
        gfx.style.width = gfx.classList.contains('band') ? '' : size.width + 'px';   // the band is always full width
    };
    if (!animate || key === shownKey) { fill(); shownKey = key; return; }
    shownKey = key;
    anime.remove(lines);
    anime({
        targets: lines, opacity: [1, 0], translateY: [0, -6], duration: 160, easing: 'easeInQuad',
        complete: function () {
            fill();
            anime({ targets: lines, opacity: [0, 1], translateY: [8, 0], duration: 280, easing: 'easeOutCubic' });
        }
    });
}

function runTemplateUpdate() {
    applyTheme();
    if (isOnAir) { showContent(true); return; }
    showContent(false);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!isOnAir) showContent(false); });
    setTimeout(runAnimationIN, 40);
}

function runAnimationIN() {
    var gfx = document.getElementById('gfx');
    isOnAir = true;
    anime.remove([gfx, '#lines', '#title']);
    gfx.style.transition = 'none';
    anime.timeline({ easing: 'easeOutCubic' })
        .add({ targets: gfx, opacity: [0, 1], translateY: ['2.2vh', '0vh'], translateX: centreX(gfx), scale: [0.97, 1], duration: 520 })
        .add({ targets: '#title', opacity: [0, 1], translateY: [6, 0], duration: 360 }, 120)
        .add({ targets: '#lines', opacity: [0, 1], translateY: [10, 0], duration: 420 }, 180);
    setTimeout(function () { gfx.style.transition = ''; }, 600);
}

function runAnimationOUT() {
    var gfx = document.getElementById('gfx');
    isOnAir = false;
    shownKey = '';
    anime.remove(gfx);
    anime({ targets: gfx, opacity: [1, 0], translateY: ['0vh', '1.6vh'], translateX: centreX(gfx), duration: 380, easing: 'easeInCubic' });
}

function runAnimationNEXT() { /* nothing to step through: the desk sends the next lines */ }

// the card is centred with a -50% shift; the full-width band is not
function centreX(gfx) { return gfx.classList.contains('band') ? ['0%', '0%'] : ['-50%', '-50%']; }
