// Controller preview: show the whole lower third, however tall it is.
// The preview box (under the rundown items) keeps its size; the picture inside it is
// cropped to the band from the top of the highest graphic on air down to the bottom of
// the picture, and zoomed out when a tall graphic (a long verse) needs more room.
const BASE_TOP = 0.70;   // band shown when nothing taller is on air (share of the picture's height)
const BOTTOM = 0.98;
const PAD = 0.015;

function graphicsTop(rendererDoc) {
    let top = BASE_TOP;
    rendererDoc.querySelectorAll('iframe').forEach(layer => {
        let d, w;
        try { d = layer.contentDocument; w = layer.contentWindow; } catch (e) { return; }
        let g = d && d.getElementById('gfx');
        if (!g || parseFloat(w.getComputedStyle(g).opacity) < 0.05) return;
        let h = layer.clientHeight || 1080;
        let t = g.getBoundingClientRect().top;
        let tab = d.getElementById('tab');
        if (tab) t = Math.min(t, tab.getBoundingClientRect().top);
        top = Math.min(top, t / h - PAD);
    });
    return Math.max(top, 0);
}

export function startPreviewFit() {
    let last = '';
    setInterval(() => {
        let bg = document.getElementById('previewBG'), f = document.getElementById('previewIF');
        if (!bg || !f || !bg.clientWidth) return;
        let top = BASE_TOP;
        try { if (f.contentDocument) top = graphicsTop(f.contentDocument); } catch (e) { /* renderer not ready */ }
        let W = bg.clientWidth, H = bg.clientHeight;
        let pw = f.offsetWidth || 1920, ph = f.offsetHeight || 1080;   // the renderer's own size
        let s = Math.min(H / ((BOTTOM - top) * ph), W / pw);
        let x = (W - pw * s) / 2, y = -top * ph * s;
        let t = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${s.toFixed(4)})`;
        if (t !== last || f.style.transform !== t) { f.style.transform = t; last = t; }
    }, 400);
}
