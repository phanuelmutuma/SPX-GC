import { BiblePanel } from "./files/panel.js";
import { ScriptureDesk } from "./files/desk.js";
import { startPreviewFit } from "./files/preview-fit.js";

// Scripture desk (docked under the preview) + Bible browse panel.
function PluginInstance() {
    let desk = null;
    const panel = new BiblePanel(
        (versionId, passage) => desk.use(versionId, passage),
        (selectId) => desk.versionsChanged(selectId)
    );
    desk = new ScriptureDesk((opts) => panel.open(opts));

    this.render = () => {
        console.log('PLUGIN loading: bible (Scripture desk)...');
        let css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = '/plugins/bible/files/bible.css';
        document.head.appendChild(css);
        let anchor = document.getElementById("controllerPluginButtons");
        if (anchor) desk.mount(anchor);
        startPreviewFit();
    }
}

var biblePlugin = new PluginInstance();
biblePlugin.render();
