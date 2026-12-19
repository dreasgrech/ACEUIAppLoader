/**
 * ACEUIAppLoader.pages -- changing the game's own menus: the pause menu, Settings, the
 * server list, the pitlane, any page, not only the HUD.
 *
 * Every stock screen is built from `ks-*` components (135 of them), each a class the
 * bundle registers with `customElements.define`, holding its markup as a string and
 * finishing its drawing in `onTemplateLoaded()`, then `bindControls()`, then `init()`.
 * What an app can do with that was measured in game (2026-09-26, the page probe):
 *
 *   - an app's scripts arrive 350-550 ms after the page changes, when everything on it is
 *     already drawn. Parts drawn later (Settings sub-pages, the server list, car selection,
 *     the loading screen) are drawn after the app arrived.
 *   - patching a component's `connectedCallback` after it was defined does nothing: the
 *     engine captured it at define time. Patching an ordinary method such as
 *     `onTemplateLoaded` or `bindControls` works, including for parts drawn later.
 *   - a stock component we create -- `document.createElement("ks-btnbasic")` -- draws
 *     itself in the stock style wherever it is inserted, takes clicks and the game's
 *     confirm, and can send game commands (`ksUI.request("GameMode", "Resume")`).
 *   - the controller and the keyboard reach an element through SpatialNavigation, which
 *     re-reads `.focusable` on every move but only focuses what has a `tabindex`.
 *   - a stock slider with no binding reports changes through `onSliderValueChanged`, and
 *     markup inserted after the page was bound is still bound (`data-bind-value`).
 *
 * So the one hook is `after`: run a function after a component's method, now for what is
 * already drawn, and again every time the game draws that part:
 *
 *     const off = ACEUIAppLoader.pages.after("ks-pausemenu", "onTemplateLoaded", function (menu) {
 *         const btn = ACEUIAppLoader.pages.button({ label: "MY APP", onPress: openMine });
 *         menu.querySelector("#btnExit").before(btn);
 *         return function () { btn.remove(); };      // optional: how to undo it
 *     }, { owner: "myapp" });
 *     ...
 *     off();                                         // unhook, and undo every insertion
 *
 * A hook that throws is switched off for the rest of the page and logged with its owner:
 * a broken app must never take a stock menu down with it. A hook whose anchor is gone
 * (a game update moved the markup) should do nothing and say so.
 *
 * Two rules the stock bundle enforces: never subclass a stock component (it compares class
 * names and "repairs" a mismatch), and never reuse a stock element id (it looks them up
 * directly; Escape clicks the first `#btnBack` in the document).
 *
 * On top of `after`: `button`, `slider` and `toggle` build stock controls that are already
 * focusable and confirmable, `tooltip` shows text in the stock tooltip bar, and
 * `settingsSection` puts an app's section on one shared "UI APPS" tab in Settings >
 * Gameplay, with Apply, Cancel and the unsaved-changes prompt working for it.
 *
 * An app that uses these on a menu page lists that page in its app.json `pages`
 * ("settings.html" for Settings, in the menus and in a session alike).
 */
ACEUIAppLoader.pages = (function () {

    /** Methods every drawn component has already run, so a late hook replays them. */
    const LIFECYCLE = ["onTemplateLoaded", "bindControls", "init"];

    /** What SpatialNavigation needs to focus an element; -1 keeps it out of the tab order. */
    const TAB_INDEX = "-1";
    /** The game's confirm (Enter, the pad's A) arrives as this event on the focused element. */
    const CONFIRM_EVENT = "sn:enter-down";
    const SLIDER_EVENT = "onSliderValueChanged";
    /** The stock tooltip bar listens for these (ks-controlhints); the HUD has none. */
    const TOOLTIP_SHOW = "UI.ShowTooltip";
    const TOOLTIP_HIDE = "UI.HideTooltip";
    /** Stock keys, so a toggle reads Off / On in the player's language. */
    const OFF_ON = ["optionOff", "optionOn"];

    /** A note beside a control's label (a version, a unit of meaning): the label's ink, dimmer. */
    const NOTE_OPACITY = "0.55";
    const NOTE_GAP = "0.6em";

    /**
     * The library runs before the stock bundle defines its components, so a hook on one polls
     * `customElements.get` until the bundle has defined it. NEVER customElements.whenDefined:
     * in Gameface, asking it about a tag not yet defined answered at once with a placeholder
     * class (no bindControls), and the stock registration -- which defines a tag only while
     * `customElements.get(name)` is empty -- then never defined the real one: Settings >
     * Gameplay came up empty (in game, 2026-09-27). `get` is what the stock code itself calls.
     */
    const DEFINE_POLL_MS = 50;
    const DEFINE_WAIT_MS = 20000;

    /** A slider takes a value only once its inner slider has initialised; wait this long for it. */
    const VALUE_WAIT_MS = 3000;
    const VALUE_POLL_MS = 50;

    /**
     * Settings > Gameplay: its tab row, its panels, the stock HUD tabs (one in 0.9.1; RACING and
     * FREEROAM since 0.10.1, both class "hud"), and our shared tab, which goes after the last.
     */
    const SETTINGS_TAG = "ks-page-settings-gameplay-hud";
    const TAB_ROW = "#btnGroupModes";
    const PANELS = "#panelModes";
    const STOCK_HUD_TABS = ".hud";
    const APPS_MODE = "uiapps";
    const APPS_LABEL = "UI APPS";
    const APPS_TAB_ID = "uiAppsSettingsTab";
    /** Where the page goes back to when our tab disappears while it is showing. */
    const STOCK_MODE = "gameplay";
    const TOGGLE_GROUP = "section";
    /** Stock class for a section heading in a settings panel. */
    const HEADER_CLASS = "header-label";
    const PANEL_CLASS = APPS_MODE + " scrollable-element scrollable-vertical is-flex-column";
    /** How the stock stylesheet displays the chosen panel (`display: flex`, 0.10.1). */
    const PANEL_DISPLAY = "flex";
    /**
     * The stock class of the element inside a scrollable panel that actually scrolls: the
     * stylesheet gives it `overflow-y: auto` and the panel's height, and the page's own
     * setupScrollbars() adds the scrollbar and the wheel to a panel that has one. Without it
     * a long list ran off the bottom of the page over the BACK / APPLY bar (in game with 14
     * apps installed, 2026-12-19).
     */
    const SCROLL_CONTENT_CLASS = "scrollable-content";
    /**
     * The gap the stock stylesheet leaves above a panel, as `margin-top` on a panel that is
     * also `height: 100%`: the panel then ends that much below its frame, and a list long
     * enough to scroll ran on under the BACK / APPLY bar (in game, 2026-12-19). Ours keeps the
     * gap as padding inside its own height instead, so it ends where the frame does.
     */
    const PANEL_GAP = "3rem";
    /** The stock scrollbar sits this far inside its panel's edge; ours starts below the gap. */
    const SCROLLBAR_INSET_REM = 0.5;

    const log = function (message) {
        ACEUIAppLoader.log("[pages] " + message);
    };

    /** "tag.method" -> { tag, method, hooks } for every method patched so far on this page. */
    const patches = {};

    const tagOf = function (node) {
        return node && node.tagName ? node.tagName.toLowerCase() : "";
    };

    const call = function (hook, instance) {
        if (hook.dead || hook.removed) { return; }

        try {
            const undo = hook.fn(instance);

            if (typeof undo === "function") { hook.undos.push(undo); }
        } catch (e) {
            hook.dead = true;
            log(hook.owner + ": " + hook.tag + "." + hook.method + " hook failed and is off for this page: "
                + ACEUIAppLoader.errorText(e));
        }
    };

    const run = function (entry, instance) {
        // a subclass calling super.method() reaches the parent's patch with its own instance
        if (tagOf(instance) !== entry.tag) { return; }

        entry.hooks.slice().forEach(function (hook) { call(hook, instance); });
    };

    /** Patch tag's method once per page; every hook on it goes through the one wrapper. */
    const install = function (tag, method, cls) {
        const key = tag + "." + method;

        if (patches[key]) { return patches[key]; }

        const proto = cls.prototype;
        const original = proto[method];

        if (typeof original !== "function") {
            log(tag + " has no method " + method + "; nothing hooked");

            return null;
        }

        const entry = { tag: tag, method: method, hooks: [] };

        // `this` is the component: the one place the library hands a receiver on
        proto[method] = function () {
            const result = original.apply(this, arguments);

            run(entry, this);

            return result;
        };
        patches[key] = entry;

        return entry;
    };

    /**
     * Run fn(instance) after `method` of the `tag` component, every time it runs from now on,
     * and at once for instances that ran it before -- for the lifecycle methods, those already
     * drawn (options.existing true forces that for any method, false turns it off). fn may
     * return a function that undoes what it did. Options: `owner` (named in the log when the
     * hook fails). Returns unhook(), which also calls every undo.
     */
    const after = function (tag, method, fn, options) {
        const opts = options || {};
        const hook = { tag: tag, method: method, fn: fn, owner: opts.owner || "an app", undos: [], dead: false, removed: false, entry: null };
        const replay = opts.existing === true || (opts.existing !== false && LIFECYCLE.indexOf(method) >= 0);

        const attach = function () {
            const cls = customElements.get(tag);

            if (hook.removed || hook.entry || !cls) { return; }

            const entry = install(tag, method, cls);

            if (!entry) { return; }

            hook.entry = entry;
            entry.hooks.push(hook);

            if (!replay) { return; }

            ACEUIAppLoader.toArray(document.querySelectorAll(tag)).forEach(function (node) {
                if (node.templateLoaded === true) { call(hook, node); }
            });
        };

        if (customElements.get(tag)) {
            attach();
        } else {
            const deadline = Date.now() + DEFINE_WAIT_MS;
            const poll = function () {
                if (hook.removed || hook.entry) { return; }

                if (customElements.get(tag)) {
                    attach();

                    return;
                }

                if (Date.now() < deadline) { window.setTimeout(poll, DEFINE_POLL_MS); }
            };

            window.setTimeout(poll, DEFINE_POLL_MS);
        }

        return function () {
            if (hook.removed) { return false; }

            hook.removed = true;

            if (hook.entry) {
                const at = hook.entry.hooks.indexOf(hook);

                if (at >= 0) { hook.entry.hooks.splice(at, 1); }
            }

            hook.undos.splice(0).forEach(function (undo) {
                ACEUIAppLoader.safely(hook.owner + ": undo of " + tag + "." + method, undo);
            });

            return true;
        };
    };

    // ---- stock controls -------------------------------------------------------------------

    /** Focusable by the controller and the keyboard; onPress on a click and on the game's confirm. */
    const confirmable = function (node, onPress, owner) {
        node.setAttribute("tabindex", TAB_INDEX);

        if (typeof onPress !== "function") { return node; }

        const pressed = function (e) {
            ACEUIAppLoader.safely((owner || "an app") + ": press", function () { onPress(e); });
        };

        node.addEventListener("click", pressed);
        node.addEventListener(CONFIRM_EVENT, pressed);

        return node;
    };

    const slot = function (parent, name, text) {
        const node = document.createElement("div");

        node.setAttribute("slot", name);
        node.textContent = text;
        parent.appendChild(node);

        return node;
    };

    const classes = function (base, extra) {
        return extra ? base + " " + extra : base;
    };

    /**
     * Show `text` in the stock tooltip bar while the pointer or the focus is on `node`. The bar
     * is ks-controlhints, on every menu page and not on the HUD. Returns the node.
     */
    /** Put `text` in the stock hint bar now: for a hint that changes with the control under the pointer. */
    const showTooltip = function (text, cssClass) {
        if (window.engine) { engine.trigger(TOOLTIP_SHOW, text, cssClass || ""); }
    };

    const tooltip = function (node, text, cssClass) {
        const show = function () {
            if (window.engine) { engine.trigger(TOOLTIP_SHOW, typeof text === "function" ? text() : text, cssClass || ""); }
        };
        const hide = function () {
            if (window.engine) { engine.trigger(TOOLTIP_HIDE); }
        };

        node.addEventListener("mouseover", show);
        node.addEventListener("focus", show);
        node.addEventListener("mouseleave", hide);
        node.addEventListener("blur", hide);

        return node;
    };

    /**
     * A stock button: `button({ label, onPress, id, className, tooltip, audio, owner })`.
     * `audio` is a stock sound ("GUI_CONFIRM"...); a plain button plays the select sound.
     */
    const button = function (opts) {
        const o = opts || {};
        const btn = document.createElement("ks-btnbasic");

        btn.className = classes("focusable", o.className);

        if (o.id) { btn.id = o.id; }

        if (o.audio) { btn.setAttribute("data-audio", o.audio); }

        slot(btn, "name", o.label || "");

        if (o.tooltip) { tooltip(btn, o.tooltip); }

        return confirmable(btn, o.onPress, o.owner);
    };

    /**
     * A stock slider shows a value through the game's translation (`engine.translate`), which is
     * for keys: a value with a space in it came out as "RACING_ONLY" in game (2026-12-13). So a
     * value with whitespace is handed to the slider as a key (the whitespace as underscores), and
     * the game's translate is wrapped, once, to answer our keys with the text they stand for.
     * `valueKeys` is key -> text for every such value on the page.
     */
    const valueKeys = {};
    const WHITESPACE = /\s+/g;
    let translateWrapped = false;

    const keyOf = function (value) {
        return typeof value === "string" ? value.replace(WHITESPACE, "_") : value;
    };

    const wrapTranslate = function () {
        const engine = window.engine;

        if (translateWrapped || !engine || typeof engine.translate !== "function") { return; }

        const stock = engine.translate;

        translateWrapped = true;
        engine.translate = function (key) {
            return Object.prototype.hasOwnProperty.call(valueKeys, key) ? valueKeys[key] : stock.apply(engine, arguments);
        };
    };

    /**
     * The wrap is not the whole of it: when the player changes the value, the stock slider also
     * puts the key in `data-l10n-id` on its value text, and the engine's own localisation then
     * writes the key back over the text ("RACING_ONLY" again after a change, in game 2026-12-13;
     * for a stock key that rewrite is the same translation, so nobody sees it). A slider with keys
     * of ours is therefore watched: the attribute is taken off again and the text put back.
     */
    const L10N_ATTR = "data-l10n-id";
    const VALUE_TEXT = ".value";

    const keepValueText = function (node) {
        const mend = function () {
            const text = node.querySelector(VALUE_TEXT);

            if (!text) { return; }

            const key = text.getAttribute(L10N_ATTR);

            if (key !== null && Object.prototype.hasOwnProperty.call(valueKeys, key)) { text.removeAttribute(L10N_ATTR); }

            // only when it differs: writing the text is itself a change the observer hears
            if (Object.prototype.hasOwnProperty.call(valueKeys, text.textContent)) { text.textContent = valueKeys[text.textContent]; }
        };

        new MutationObserver(mend).observe(node, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [L10N_ATTR] });
    };

    /** The keys a slider is given for `values`, each one's text remembered for the translate wrap. */
    const keysFor = function (values) {
        return values.map(function (value) {
            const key = keyOf(value);

            if (key !== value) {
                valueKeys[key] = value;
                wrapTranslate();
            }

            return key;
        });
    };

    /**
     * Give a slider a value once it can take one, without firing its change event: its first
     * value, or a value put back (Cancel). `setToggle(node, on)` does it for a toggle.
     */
    const setValue = function (slider, value) {
        const deadline = Date.now() + VALUE_WAIT_MS;
        const attempt = function () {
            if (slider.initialized === true) {
                slider.valueNoEvent = keyOf(value);

                return;
            }

            if (Date.now() < deadline) { window.setTimeout(attempt, VALUE_POLL_MS); }
        };

        attempt();
    };

    /**
     * A stock slider: `slider({ label, note, values, value, onChange, id, className, unit, tooltip, owner })`
     * with `values` a list of strings (stock keys are translated), or `min`, `max`, `step` for
     * a number. `onChange(value, index)` runs on every change the player makes.
     */
    const slider = function (opts) {
        const o = opts || {};
        const node = document.createElement("ks-slider");

        node.className = classes("oneline focusable", o.className);

        if (o.id) { node.id = o.id; }

        if (o.values) {
            const keys = keysFor(o.values);

            node.setAttribute("values", JSON.stringify(keys));

            if (keys.some(function (key, at) { return key !== o.values[at]; })) { keepValueText(node); }
        } else {
            ["min", "max", "step"].forEach(function (name) {
                if (o[name] !== undefined) { node.setAttribute(name, String(o[name])); }
            });
        }

        const name = slot(node, "name", o.label || "");

        if (o.note) {
            name.appendChild(ACEUIAppLoader.dom.make("span", { opacity: NOTE_OPACITY, marginLeft: NOTE_GAP }, o.note));
        }

        if (o.unit) { slot(node, "unit", o.unit); }

        if (o.tooltip) { tooltip(node, o.tooltip); }

        if (typeof o.onChange === "function") {
            node.addEventListener(SLIDER_EVENT, function (e) {
                const detail = e.detail || {};

                // the app hears the value it gave, not the key the slider was handed for it
                const value = Object.prototype.hasOwnProperty.call(valueKeys, detail.value) ? valueKeys[detail.value] : detail.value;

                ACEUIAppLoader.safely((o.owner || "an app") + ": slider change", function () { o.onChange(value, detail.index); });
            });
        }

        if (o.value !== undefined) { setValue(node, o.value); }

        return confirmable(node, null, o.owner);
    };

    /** An Off / On slider: `toggle({ label, value, onChange(on) })`, the rest as `slider`. */
    const toggle = function (opts) {
        const o = Object.assign({}, opts || {});
        const onChange = o.onChange;

        o.values = OFF_ON;
        o.className = classes("toggle", o.className);

        if (o.value !== undefined) { o.value = OFF_ON[o.value ? 1 : 0]; }

        o.onChange = typeof onChange === "function"
            ? function (value) { onChange(value === OFF_ON[1]); }
            : null;

        return slider(o);
    };

    const setToggle = function (node, on) {
        setValue(node, OFF_ON[on ? 1 : 0]);
    };

    // ---- the shared UI APPS tab in Settings > Gameplay -------------------------------------

    /** Registered sections, in order: { owner, title, build, live: [{ install, box }] }. */
    const sections = [];
    /** One per drawn Gameplay page carrying our tab (the page is rebuilt on every visit). */
    const installs = [];
    let tabHook = null;

    const showPanel = function (inst) {
        const on = inst.panels.dataset.mode === APPS_MODE;

        // the stock stylesheet hides every panel but the one named by data-mode; inline wins. It
        // hid them with opacity and visibility in 0.9.1 and with display: none since 0.10.1
        // (an empty UI APPS tab in game, 2026-12-13), so all three are undone
        ACEUIAppLoader.dom.css(inst.panel, {
            display: on ? PANEL_DISPLAY : "",
            opacity: on ? "1" : "",
            visibility: on ? "visible" : "",
            zIndex: on ? "1" : "",
            boxSizing: "border-box",
            marginTop: "0",
            paddingTop: PANEL_GAP,
            // the same room at the foot, so the last row does not sit on the line above BACK / APPLY
            paddingBottom: PANEL_GAP
        });
    };

    const callAll = function (list, what) {
        list.slice().forEach(function (entry) {
            ACEUIAppLoader.safely(entry.owner + ": " + what, entry.fn);
        });
    };

    const buildSection = function (inst, section) {
        const box = document.createElement("div");
        const heading = document.createElement("div");
        const body = document.createElement("div");

        heading.className = HEADER_CLASS;
        heading.textContent = section.title;
        box.appendChild(heading);
        box.appendChild(body);
        // as wide as its rows and centred, as it was when the panel itself held it
        box.style.alignSelf = "center";
        inst.content.appendChild(box);
        section.live.push({ install: inst, box: box });

        const ctx = {
            page: inst.page,
            markDirty: function () {
                if (typeof inst.page.markDirty === "function") { inst.page.markDirty(); }
            },
            onApply: function (fn) { inst.apply.push({ owner: section.owner, fn: fn }); },
            onCancel: function (fn) { inst.cancel.push({ owner: section.owner, fn: fn }); }
        };

        ACEUIAppLoader.safely(section.owner + ": settings section", function () { section.build(body, ctx); });
    };

    /** Put back a method we wrapped on an instance: its own value, or the prototype's again. */
    const restore = function (node, name, original, wasOwn) {
        if (wasOwn) {
            node[name] = original;
        } else {
            delete node[name];
        }
    };

    /** Take down an install whose page left the document, or that a redraw replaces. */
    const dropInstall = function (inst) {
        const at = installs.indexOf(inst);

        if (at >= 0) { installs.splice(at, 1); }

        inst.undo();
    };

    /** The after-bindControls hook on the Gameplay page: the tab, the panel, every section. */
    const installTab = function (page) {
        // one install per page: a page whose bindControls runs again gets a fresh one, and pages
        // that have left the document are let go rather than kept for as long as this one lives
        installs.slice().forEach(function (inst) {
            if (inst.page === page || !inst.page.isConnected) { dropInstall(inst); }
        });

        const row = page.querySelector(TAB_ROW);
        const panels = page.querySelector(PANELS);
        const hudTabs = row ? row.querySelectorAll(STOCK_HUD_TABS) : [];
        const last = hudTabs.length ? hudTabs[hudTabs.length - 1] : null;

        if (!row || !panels || !last) {
            log("Settings > Gameplay has changed shape; no " + APPS_LABEL + " tab");

            return null;
        }

        const tab = button({ label: APPS_LABEL, id: APPS_TAB_ID, owner: "pages" });
        const panel = document.createElement("div");
        const content = document.createElement("div");
        const inst = { page: page, panels: panels, panel: panel, content: content, apply: [], cancel: [] };

        tab.setAttribute("data-mode", APPS_MODE);
        tab.setAttribute("toggle-group", TOGGLE_GROUP);
        tab.setAttribute("toggle", "");
        // the stock tabs got their onToggled in bindControls, before this one existed
        tab.onToggled = function (sender, e, on) {
            if (on) { panels.dataset.mode = APPS_MODE; }
        };
        row.insertBefore(tab, last.nextSibling);

        panel.className = PANEL_CLASS;
        content.className = SCROLL_CONTENT_CLASS;
        panel.appendChild(content);
        panels.appendChild(panel);

        const observer = new MutationObserver(function () { showPanel(inst); });

        observer.observe(panels, { attributes: true, attributeFilter: ["data-mode"] });
        showPanel(inst);

        // Apply and Cancel are the page's save() and reset(); ours run first
        const save = page.save;
        const reset = page.reset;
        const ownSave = Object.prototype.hasOwnProperty.call(page, "save");
        const ownReset = Object.prototype.hasOwnProperty.call(page, "reset");

        page.save = function () {
            callAll(inst.apply, "apply");

            return save.apply(page, arguments);
        };
        page.reset = function () {
            callAll(inst.cancel, "cancel");

            return reset.apply(page, arguments);
        };

        inst.undo = function () {
            if (inst.gone) { return; }

            inst.gone = true;
            observer.disconnect();
            tab.remove();
            // the page watches a scrollable panel's content with observers of its own, and says to
            // let go of them before the content is removed (a ResizeObserver left on a removed
            // element is a crash the game fixed in 0.10.2, its note ACEVO-11268)
            ACEUIAppLoader.safely("pages: letting go of the " + APPS_LABEL + " tab's scrollbar", function () {
                if (typeof page.disconnectScrollable === "function") { page.disconnectScrollable(panel); }

                const held = Array.isArray(page.scrollableContainers) ? page.scrollableContainers.indexOf(panel) : -1;

                if (held >= 0) { page.scrollableContainers.splice(held, 1); }
            });
            panel.remove();
            restore(page, "save", save, ownSave);
            restore(page, "reset", reset, ownReset);

            if (panels.dataset.mode === APPS_MODE) { panels.dataset.mode = STOCK_MODE; }

            sections.forEach(function (section) {
                section.live = section.live.filter(function (live) { return live.install !== inst; });
            });
        };
        installs.push(inst);
        sections.forEach(function (section) { buildSection(inst, section); });

        // the page set its scrollbars up before this panel existed; it is written to be run again
        if (typeof page.setupScrollbars === "function") {
            ACEUIAppLoader.safely("pages: scrollbars for the " + APPS_LABEL + " tab", function () {
                page.setupScrollbars();

                const bar = panel.querySelector(".scrollbar");

                if (bar) {
                    bar.style.top = (parseFloat(PANEL_GAP) + SCROLLBAR_INSET_REM) + "rem";
                    bar.style.bottom = (parseFloat(PANEL_GAP) + SCROLLBAR_INSET_REM) + "rem";
                }
            });
        }

        return function () {
            if (installs.indexOf(inst) >= 0) {
                dropInstall(inst);
            } else {
                inst.undo();
            }
        };
    };

    /**
     * Put a section on the shared "UI APPS" tab of Settings > Gameplay:
     *
     *     pages.settingsSection({ owner: "myapp", title: "MY APP", build: function (body, ctx) {
     *         body.appendChild(pages.toggle({ label: "Show it", value: on, onChange: function (v) {
     *             pending = v;
     *             ctx.markDirty();                 // lights up Apply; asks before leaving
     *         } }));
     *         ctx.onApply(function () { save(pending); });
     *         ctx.onCancel(function () { pending = on; });
     *     } });
     *
     * build(body, ctx) runs every time the page is drawn (it is rebuilt on each visit); ctx has
     * `page`, `markDirty()`, `onApply(fn)` and `onCancel(fn)`. The tab exists while at least
     * one section does. Returns remove().
     */
    const settingsSection = function (opts) {
        const o = opts || {};
        const section = { owner: o.owner || "an app", title: o.title || o.owner || "", build: o.build || function () {}, live: [] };

        sections.push(section);

        if (!tabHook) {
            tabHook = after(SETTINGS_TAG, "bindControls", installTab, { owner: "pages" });
        } else {
            installs.forEach(function (inst) { buildSection(inst, section); });
        }

        return function () {
            const at = sections.indexOf(section);

            if (at < 0) { return false; }

            sections.splice(at, 1);
            section.live.splice(0).forEach(function (live) { live.box.remove(); });

            if (sections.length === 0 && tabHook) {
                tabHook();
                tabHook = null;
            }

            return true;
        };
    };

    return {
        LIFECYCLE: LIFECYCLE,
        OFF_ON: OFF_ON,
        SETTINGS_TAG: SETTINGS_TAG,
        APPS_MODE: APPS_MODE,
        APPS_LABEL: APPS_LABEL,
        APPS_TAB_ID: APPS_TAB_ID,
        showTooltip: showTooltip,
        after: after,
        button: button,
        slider: slider,
        toggle: toggle,
        setValue: setValue,
        setToggle: setToggle,
        tooltip: tooltip,
        settingsSection: settingsSection
    };
}());
