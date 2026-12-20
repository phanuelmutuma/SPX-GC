import * as UI from "../lib/ui.js";
import { BiblePanel } from "./files/panel.js";

// Bible panel: find scripture and send it to Scripture items in the rundown.
function PluginInstance() {
    var plug = this;
    var panel = new BiblePanel();

    this.render = () => {
        console.log('PLUGIN loading: bible...');
        let css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = '/plugins/bible/files/bible.css';
        document.head.appendChild(css);

        this.btn = UI.button({
            description: 'Bible – find scripture',
            overToolTip: 'Open the Bible: find a passage and send it to a Scripture item',
            caption: 'BIBLE',
            color: 'blue'
        });
        document.getElementById("controllerPluginButtons").appendChild(this.btn);
        this.btn.querySelector('#btn').addEventListener("click", function () { panel.open(); });
    }
}

var biblePlugin = new PluginInstance();
biblePlugin.render();
