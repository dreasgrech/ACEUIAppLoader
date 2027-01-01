/**
 * ACE UI Capabilities Probe -- a capability probe for the Assetto Corsa EVO Gameface HUD.
 *
 * A loose UI app, loaded into the HUD page by the ACEUIAppLoader, whose only job is
 * to answer "what can JavaScript actually do inside the game's Cohtml/V8?" It runs
 * a wide battery of feature detections -- language and engine, timers, storage,
 * network, the pixel path (canvas, pixel readback, the Blob route ACEDOOM presents
 * frames with), workers, media and audio, DOM, input/gamepad, the Gameface engine
 * bridge, and the live telemetry model globals (each with its field names and current
 * values, so an app can be built against what the game actually publishes) -- and shows
 * each as yes / no / partial / warn.
 *
 * The results are also written to the game log with the app's prefix, so
 * check_ingame_log.py can read off exactly what is available after an in-game run:
 * a summary line, then the misses and the partials by name. That log is the point;
 * the panel is for reading it live. The list is long, so the body scrolls (wheel or
 * the scrollbar; drag the panel by its header).
 *
 * Six probes are *active* rather than presence-only: a fetch of a `data:` URI, a
 * Blob-URL Worker round-trip, a WebSocket connection and an XMLHttpRequest to a
 * loopback port, a press of one of the game's own buttons made off screen for the purpose,
 * and a question to the game that changes nothing (its list of video presets). All are
 * local (no external service, no file lookup), each runs behind a timeout, and the worker,
 * the socket, the request, the button and the listeners are always taken away again -- so
 * nothing here can hang. The summary is
 * recomputed once those settle, so its counts are accurate.
 *
 * Cohtml rules: the panel is built once at attach and never rebuilt per frame; the
 * only per-frame work is the shared panel lifecycle settling the restored position and,
 * while it is switched on, the model recorder (its lines gated by change and by time).
 * Rows are rewritten once, when a probe settles, not on a loop.
 *
 * Identity (name, version, title, root, logger, storage keys) comes from
 * ACEUIAppLoader.app("capabilities"); styling lives in capabilities.css.
 */
// Counted before anything else in the file, and outside the module below: how often this script has RUN on
// the page. The probe adds this file a second time to see what the engine does with a script that declares a
// name the page already has (scriptErrorProbe): a script that is refused never gets as far as this line.
window.__capabilitiesProbeRuns = (window.__capabilitiesProbeRuns || 0) + 1;

const CapabilitiesProbe = (function () {

    const me = ACEUIAppLoader.app("capabilities");

    /**
     * `document.currentScript` as this file runs, which is the only moment it can be asked:
     * the loader added this file to the page as a script element, and whether the engine
     * says so while such a script runs is what a loader would need to tell a late script
     * from the app whose turn it is (loader review, 2026-12-20). `undefined` when the
     * document has no such property at all.
     */
    const SCRIPT_AT_LOAD = (function () {
        try {
            return "currentScript" in document ? document.currentScript : undefined;
        } catch (e) {
            return undefined;
        }
    }());

    const el = ACEUIAppLoader.el;
    const close = ACEUIAppLoader.close;
    const toArray = ACEUIAppLoader.toArray;
    const clamp = ACEUIAppLoader.clamp;
    const persist = ACEUIAppLoader.persist;
    const settings = ACEUIAppLoader.settings;
    const log = me.log;

    const FILTER_ATTR = "data-filter";

    /**
     * Scrolling: Cohtml does not scroll an overflowing box by itself, and the wheel's sign
     * is inverted here. Both are ACEUIAppLoader.scroll's business now -- this panel used to
     * carry its own copy of the dev console's version.
     */
    const scrolling = ACEUIAppLoader.scroll;

    /** Result states, shared with the stylesheet through STATUS_CLASS. */
    /** The words the last line of a run in the log begins with. */
    const FINISHED_MARK = "PROBE FINISHED";
    const YES = "yes";
    const NO = "no";
    const PARTIAL = "partial";
    const WARN = "warn";

    /** Class names shared with capabilities.css. */
    const CLASS = {
        root: "ace-capabilities",
        header: "cp-header",
        title: "cp-title",
        summary: "cp-summary",
        tools: "cp-tools",
        btn: "cp-btn",
        filters: "cp-filters",
        filter: "cp-filter",
        on: "cp-on",
        count: "cp-count",
        search: "cp-search",
        hidden: "cp-hidden",
        body: "cp-body",
        scroll: "cp-scroll",
        scrollbar: "cp-scrollbar",
        thumb: "cp-thumb",
        nofit: "cp-nofit",
        dragging: "dragging",
        cat: "cp-cat",
        catName: "cp-cat-name",
        row: "cp-row",
        dot: "cp-dot",
        name: "cp-name",
        detail: "cp-detail",
        statusYes: "cp-yes",
        statusNo: "cp-no",
        statusPartial: "cp-partial",
        statusWarn: "cp-warn",
        peProbe: "cp-pe-probe",
        peStrip: "cp-pe-strip",
        peControl: "cp-pe-control",
        peControlStrip: "cp-pe-control-strip",
        navFixture: "cp-nav-fixture",
        navItem: "cp-nav-item"
    };

    const STATUS_CLASS = {};

    STATUS_CLASS[YES] = CLASS.statusYes;
    STATUS_CLASS[NO] = CLASS.statusNo;
    STATUS_CLASS[PARTIAL] = CLASS.statusPartial;
    STATUS_CLASS[WARN] = CLASS.statusWarn;

    /** Status filter chips (each toggles the visibility of rows with that status). */
    const STATUS_FILTERS = [
        { id: YES, label: "available" },
        { id: NO, label: "unavailable" },
        { id: PARTIAL, label: "partial" },
        { id: WARN, label: "warn" }
    ];

    const ROW_ATTR = "data-row";
    const ACT_ATTR = "data-act";
    const NODRAG_ATTR = "data-nodrag";

    // ---- probe helpers -------------------------------------------------------------

    /**
     * Resolve a dotted global path against `window` (e.g. "navigator.sendBeacon"),
     * returning undefined if any step is missing. Paths are plain strings, so a probe
     * can name an API without the script referencing the identifier as code.
     */
    const resolve = function (path) {
        const parts = path.split(".");
        let current = window;
        let i;

        for (i = 0; i < parts.length; i += 1) {
            if (current === null || current === undefined) { return undefined; }

            current = current[parts[i]];
        }

        return current;
    };

    /** A presence check: yes when the global exists, no when it does not. */
    const present = function (path) {
        return function () {
            const value = resolve(path);

            if (typeof value === "undefined") { return { status: NO, detail: "undefined" }; }

            return { status: YES, detail: "typeof " + typeof value };
        };
    };

    /** A presence-only check row. */
    const p = function (name, path) {
        return { name: name, run: present(path) };
    };

    /** A functional check row: `run` returns { status, detail }. */
    const f = function (name, run) {
        return { name: name, run: run };
    };

    /** An active check row: a synchronous placeholder, then `probe(setResult)` settles it. */
    const active = function (name, note, probe, loud) {
        // `loud`: true, or the words that say why the row is held back when it is not for the script errors it makes
        return { name: name, run: function () { return { status: WARN, detail: note }; }, probe: probe, loud: loud === true || typeof loud === "string",
            held: typeof loud === "string" ? loud : LOUD_HELD_TEXT };
    };

    /**
     * A row that makes script errors on purpose (`loud`) is held back when the probe runs by itself:
     * the game's log and the Dev Console show them in red, every time the HUD comes back, and they
     * read as faults (the player asked about them five times in three days, 2026-12-28). Re-run
     * runs them.
     */
    const LOUD_HELD_TEXT = "not run by itself: it makes script errors on purpose, which a console shows in red. Re-run runs it";
    const PUSH_HELD_TEXT = "not run by itself: it moves the game's page aside for a moment, on purpose. Re-run runs it";

    // ---- pointer & screen ------------------------------------------------------------

    /**
     * What the engine tells a page about the pointer and the screen, for surfaces that
     * open from a screen edge (the app drawer, 2026-09-23). Two questions cannot be
     * answered from the stock bundle or offline: does any event fire when the pointer
     * leaves the game window (a second monitor), and is the cursor confined to the game in
     * fullscreen. So these rows are counters that window listeners fill from the moment the
     * probe attaches, read on Re-run: push the pointer off the edge, alt-tab, come back and
     * re-run. A pointer that keeps reporting x = width - 1 while you push further is confined;
     * one that goes quiet with no leave/blur event left the window unannounced.
     */
    const pointer = {
        moves: 0,
        lastX: -1,
        lastY: -1,
        maxX: -1,
        lastMoveAt: 0,
        edgeHits: 0,        // mousemove with x at the last column
        blurs: 0,
        focuses: 0,
        docLeaves: 0,       // mouseleave on document
        docOuts: 0,         // mouseout on document with no relatedTarget: the pointer left the page
        downs: 0,
        lastButtons: null,  // e.buttons on the last press, or null when the engine has no such field
        lastUpButtons: null,  // e.buttons on the last release (whether a button still held is reported), or null
        buttonsSeen: [],    // every e.button a press has reported, in the order first seen
        rightDowns: 0,      // presses with e.button 2: the right button, which the loader's right-click for options needs
        rightUps: 0,        // releases with e.button 2: what the drawer's held-button flag and DOOM's "use" wait for
        held: [],           // e.button of every press not yet released (null for no field)
        leftUpsAsOther: 0,  // releases of a left press (as the loader counts it) that reported the middle or right button: a left drag would never end
        rightClicks: 0,     // click events with e.button 2
        clicksAfterRight: 0,  // click events in the task of a release the loader's click rule arms on (a middle or right one, or one with no left press held), whatever button they report
        afterRight: false,  // such a release's task is running
        lateRightClicks: 0,  // click events with e.button 2 outside such a task: ones the loader's click rule cannot keep off a control
        rightCancelable: null,  // e.cancelable on the last right press: whether an app's preventDefault can mark it handled
        contextMenus: 0,    // contextmenu events: whether the engine sends one for a right-click at all
        jumps: 0,           // samples more than JUMP_FRACTION of the screen from the previous one
        lastJump: "",
        fixture: null       // the pointer-events fixture, see buildPointerFixture
    };
    /** Where the pointer-events fixture is hit-tested: inside its 4px boxes at the corner. */
    const PE_POINT_PX = 2;
    /** The control pair sits this far to the right of the pair under test (see capabilities.css). */
    const PE_CONTROL_OFFSET_PX = 8;
    /**
     * A jump between two samples this large is not a hand movement (85px is a very fast
     * flick at 58.5 fps). The app drawer opened when the pointer left the game window with
     * the drawer on the far edge (2026-09-23), which points to the engine reporting a
     * position such as 0,0 as the pointer leaves; this row is where that is confirmed.
     */
    const JUMP_FRACTION = 0.25;
    /** The stock HUD's class for a cursor it has hidden (BaseHud.mouseToggler). */
    const HUD_HIDE_MOUSE_CLASS = "hide-mouse";
    /** MouseEvent.button for the middle and right buttons, and what a press with no button field is listed as. */
    const MIDDLE_BUTTON = 1;
    const RIGHT_BUTTON = 2;
    const NO_BUTTON_TEXT = "none (no field)";
    const FALLBACK_PX_PER_REM = 16;
    const PX_DECIMALS = 2;

    const resetPointer = function () {
        pointer.moves = 0;
        pointer.lastX = -1;
        pointer.lastY = -1;
        pointer.maxX = -1;
        pointer.lastMoveAt = 0;
        pointer.edgeHits = 0;
        pointer.blurs = 0;
        pointer.focuses = 0;
        pointer.docLeaves = 0;
        pointer.docOuts = 0;
        pointer.downs = 0;
        pointer.lastButtons = null;
        pointer.lastUpButtons = null;
        pointer.buttonsSeen = [];
        pointer.rightDowns = 0;
        pointer.rightUps = 0;
        pointer.held = [];
        pointer.leftUpsAsOther = 0;
        pointer.rightClicks = 0;
        pointer.clicksAfterRight = 0;
        pointer.afterRight = false;
        pointer.lateRightClicks = 0;
        pointer.rightCancelable = null;
        pointer.contextMenus = 0;
        pointer.jumps = 0;
        pointer.lastJump = "";
    };

    const onPointerMove = function (e) {
        if (pointer.lastX >= 0 && Math.max(Math.abs(e.clientX - pointer.lastX), Math.abs(e.clientY - pointer.lastY)) > window.innerWidth * JUMP_FRACTION) {
            pointer.jumps += 1;
            pointer.lastJump = pointer.lastX + "," + pointer.lastY + " to " + e.clientX + "," + e.clientY;
        }

        pointer.moves += 1;
        pointer.lastX = e.clientX;
        pointer.lastY = e.clientY;
        pointer.maxX = Math.max(pointer.maxX, e.clientX);
        pointer.lastMoveAt = Date.now();

        if (e.clientX >= window.innerWidth - 1) { pointer.edgeHits += 1; }
    };

    const onPointerDown = function (e) {
        pointer.downs += 1;
        pointer.lastButtons = typeof e.buttons === "number" ? e.buttons : null;

        const button = typeof e.button === "number" ? e.button : null;

        if (pointer.buttonsSeen.indexOf(button) < 0) { pointer.buttonsSeen.push(button); }

        if (pointer.held.indexOf(button) < 0) { pointer.held.push(button); }

        if (button === RIGHT_BUTTON) {
            pointer.rightDowns += 1;
            pointer.rightCancelable = typeof e.cancelable === "boolean" ? e.cancelable : null;
        }
    };

    /** The loader's left button: anything but the middle and right (a side button, a press with no field). */
    const isLeft = function (button) {
        return button !== MIDDLE_BUTTON && button !== RIGHT_BUTTON;
    };

    /**
     * The loader ends a left drag on a left release only: one reported as another button would leave it stuck.
     * A release is matched to the press it ends; one reporting a middle or right button that is not held while a
     * left one is, is that left one misreported. Any other unmatched release (a press from before the probe
     * attached, a release with no field) lets everything go, as the loader's drags do.
     */
    const onPointerUp = function (e) {
        const button = typeof e.button === "number" ? e.button : null;
        const at = pointer.held.indexOf(button);

        pointer.lastUpButtons = typeof e.buttons === "number" ? e.buttons : null;
        const left = pointer.held.filter(isLeft);

        // what follows in this task is the release's own click, if the engine sends one: the releases the loader's
        // click rule arms on, a middle or right one, or any with no left press held (a right one misreported)
        if ((!isLeft(button) || left.length === 0) && window.setTimeout) {
            pointer.afterRight = true;
            window.setTimeout(function () { pointer.afterRight = false; }, 0);
        }

        if (at >= 0) {
            if (button === RIGHT_BUTTON) { pointer.rightUps += 1; }

            pointer.held.splice(at, 1);

            return;
        }

        if (!isLeft(button) && left.length > 0) {
            pointer.leftUpsAsOther += 1;
            pointer.held.splice(pointer.held.indexOf(left[0]), 1);

            return;
        }

        pointer.held = [];
    };

    const onPointerClick = function (e) {
        if (e.button === RIGHT_BUTTON) { pointer.rightClicks += 1; }

        if (e.button === RIGHT_BUTTON && !pointer.afterRight) { pointer.lateRightClicks += 1; }

        if (pointer.afterRight) { pointer.clicksAfterRight += 1; }

        pointer.afterRight = false;
    };

    const onDocumentOut = function (e) {
        if (e.relatedTarget === null || e.relatedTarget === undefined) { pointer.docOuts += 1; }
    };

    /** The listeners, through the panel's own bag so detach takes them off with the rest. */
    const watchPointer = function (bag) {
        bag.on(window, "mousemove", onPointerMove);
        bag.on(window, "mousedown", onPointerDown, true);
        bag.on(window, "contextmenu", function () { pointer.contextMenus += 1; }, true);
        bag.on(window, "mouseup", onPointerUp, true);
        bag.on(window, "click", onPointerClick, true);
        bag.on(window, "blur", function () {
            pointer.blurs += 1;
            // the loader lets its left press go on a blur (panel.js letGo): so does this model of it
            pointer.held = pointer.held.filter(function (b) { return !isLeft(b); });
        });
        bag.on(window, "dragend", function () { pointer.held = pointer.held.filter(function (b) { return !isLeft(b); }); }, true);
        bag.on(window, "focus", function () { pointer.focuses += 1; });
        bag.on(document, "mouseleave", function () { pointer.docLeaves += 1; });
        bag.on(document, "mouseout", onDocumentOut);
    };

    /**
     * Two transparent boxes at the screen's top-left corner, the strip over the target with
     * `pointer-events: none` written inline, the way the drawer writes its edge hint. The
     * stock stylesheets use the property 300 times, the inline form never; a hit test at
     * the corner says whether the inline form works too. Placed on the body, not the panel:
     * a hidden panel (before it is positioned) is not hit-testable.
     */
    const buildPointerFixture = function () {
        const target = document.createElement("div");
        const strip = document.createElement("div");

        target.className = CLASS.peProbe;
        strip.className = CLASS.peStrip;
        strip.style.pointerEvents = "none";
        // the same pair beside it with pointer-events: none from the stylesheet, the form the stock uses: if the
        // engine's hit test honours neither, the inline answer would say nothing about the inline form
        const controlTarget = document.createElement("div");
        const controlStrip = document.createElement("div");

        controlTarget.className = CLASS.peControl;
        controlStrip.className = CLASS.peControlStrip;
        document.body.appendChild(target);
        document.body.appendChild(strip);
        document.body.appendChild(controlTarget);
        document.body.appendChild(controlStrip);
        pointer.fixture = { target: target, strip: strip, controlTarget: controlTarget, controlStrip: controlStrip };
    };

    const removePointerFixture = function () {
        if (!pointer.fixture) { return; }

        [pointer.fixture.target, pointer.fixture.strip, pointer.fixture.controlTarget, pointer.fixture.controlStrip].forEach(function (node) {
            if (node.parentNode) { node.parentNode.removeChild(node); }
        });
        pointer.fixture = null;
    };

    // ---- a game widget dragged across an app ---------------------------------------------

    /**
     * What ends the drag of one of the game's own widgets (2026-12-29). A player saw some of them
     * stop following the pointer while crossing an app. The game's bundle says why it could: a
     * press on a widget puts the move, the release and a "pointer left" handler on the game's HUD
     * element (#mainHUD), and the last one ends the drag; an app's root stands beside that
     * element, not inside it. Whether the engine sends that leave as the pointer goes onto an
     * app, and which apps take the pointer, only the game can say. So this watches: each drag of
     * a game widget is logged as it ends, with what the pointer was on, and the row counts them
     * on Re-run. It changes nothing: the game's handlers are left as they are.
     */
    const GAME_HUD_ID = "mainHUD";
    const DRAG_TAG = "[game drag] ";
    const DRAG_KEEP = 8;
    const gameDrag = { bag: null, hud: null, open: null, drags: 0, letGo: 0, ontoApp: 0, elsewhere: 0, unheard: 0, passedOn: 0, atEdge: 0, overApp: 0, said: [], idleButtons: [] };

    const resetGameDrag = function () {
        gameDrag.bag = null;
        gameDrag.hud = null;
        gameDrag.open = null;
        gameDrag.drags = 0;
        gameDrag.letGo = 0;
        gameDrag.ontoApp = 0;
        gameDrag.elsewhere = 0;
        gameDrag.unheard = 0;
        gameDrag.passedOn = 0;
        gameDrag.atEdge = 0;
        gameDrag.overApp = 0;
        gameDrag.said = [];
        gameDrag.idleButtons = [];
    };

    /** The root of the app `node` is part of, or null. */
    const appRootOf = function (node) {
        let at = node;

        while (at && at.nodeType === 1) {
            if (at.hasAttribute("data-app")) { return at; }

            at = at.parentNode;
        }

        return null;
    };

    const nodeSaid = function (node) {
        if (!node || node.nodeType !== 1) { return "nothing the page names"; }

        return "<" + node.tagName.toLowerCase() + (node.id ? "#" + node.id : "") + ">";
    };

    const stackSaid = function (node) {
        const style = window.getComputedStyle(node);

        return "position " + style.position + ", z-index " + style.zIndex;
    };

    /** Where the pointer is, said: the app it is on with how that app's root is stacked, or the element. */
    const whereSaid = function (node) {
        const root = appRootOf(node);

        return root ? "the app " + root.getAttribute("data-app") + " (" + nodeSaid(node) + "; its root: " + stackSaid(root) + ")" : nodeSaid(node);
    };

    /** What the leave the game's HUD was sent said of itself: the fix has to tell a pointer that went onto an app from one that left the screen. */
    const leaveSaid = function (drag) {
        return drag.left ? "; the game's HUD was sent a mouseleave (" + drag.leftSaid + ")" : "; no mouseleave seen on the game's HUD";
    };

    /** The drag being watched is over: `how` is "up" (let go over the game's HUD), "passed" (let go elsewhere, the release passed on to the game), "unheard" (let go elsewhere, the drag still on) or "ended" (the game ended it). */
    const endGameDrag = function (how, node) {
        const drag = gameDrag.open;

        if (!drag) { return; }

        gameDrag.open = null;

        const onApp = appRootOf(node) !== null;
        let text;

        if (how === "up") {
            gameDrag.letGo += 1;
            text = "let go over the game's HUD, on " + nodeSaid(node);
        } else if (how === "passed") {
            gameDrag.passedOn += 1;
            text = "let go on " + whereSaid(node) + ", and the drag ended with that release: it was passed on to the game's HUD (the loader does that)";
        } else if (how === "unheard") {
            gameDrag.unheard += 1;
            text = "let go on " + whereSaid(node) + " with the drag still on: the game's HUD is not sent this release";
        } else if (how === "edge") {
            gameDrag.atEdge += 1;
            text = "over by the first move after a release at the screen's edge (" + drag.edgeUp + ")" + leaveSaid(drag);
        } else if (onApp) {
            gameDrag.ontoApp += 1;
            text = "ended by the game with the button still held, as the pointer went onto " + whereSaid(node) + leaveSaid(drag);
        } else {
            gameDrag.elsewhere += 1;
            text = "ended by the game with the button still held, the pointer on " + whereSaid(node) + leaveSaid(drag);
        }

        if (drag.over.length) { gameDrag.overApp += 1; }

        const line = drag.widget + " (" + drag.stack + "): " + text + (drag.over.length ? "; before that the pointer was on " + drag.over.join(", ") + " with the drag going on" : "")
            + "; " + drag.moves + " move(s), e.buttons on them: " + (drag.buttons.length ? drag.buttons.join(", ") : "none seen")
            + "; on moves with no drag on: " + (gameDrag.idleButtons.length ? gameDrag.idleButtons.join(", ") : "none seen")
            + (drag.edgeUps ? "; " + drag.edgeUps + " release(s) sent at the screen's edge with the drag on (the last " + drag.edgeUp + "), the drag still on at the next move after " + drag.pastEdge + " of them" : "")
            + (drag.leavesOn ? "; " + drag.leavesOn + " leave(s) of the game's HUD with the drag still on at the next move (the last: " + drag.leftSaid + ")" : "");

        gameDrag.said.push(line);

        if (gameDrag.said.length > DRAG_KEEP) { gameDrag.said.shift(); }

        log(DRAG_TAG + line);
    };

    /** The game's HUD has a widget it is dragging, and it is the one this watch began with. */
    const gameDragOn = function () {
        return Boolean(gameDrag.open && gameDrag.hud && gameDrag.hud.targettedwidget === gameDrag.open.node);
    };

    const onGameHudLeave = function (e) {
        const drag = gameDrag.open;

        if (!drag) { return; }

        drag.left = true;
        drag.leftSaid = "relatedTarget " + (e.relatedTarget ? nodeSaid(e.relatedTarget) : String(e.relatedTarget)) + ", at " + e.clientX + "," + e.clientY + " of " + window.innerWidth + "x" + window.innerHeight;
        drag.leftTo = e.relatedTarget || (typeof document.elementFromPoint === "function" ? document.elementFromPoint(e.clientX, e.clientY) : null);

        // the game's own handler may run before this one or after it: when it has, the drag is over now
        if (!gameDragOn()) { endGameDrag("ended", drag.leftTo); return; }

        // still on: the next move says whether it went on (the loader holds some leaves back) or the game ended it after this
        drag.leftOn = true;
    };

    /**
     * Where the game's engine sends a release with the button still held: client x 0 or y 0. The corner, 0,0, was seen
     * too, but it is also what an event with no position says: it counts once a move of the drag has carried one.
     */
    const atZeroEdge = function (drag, e) {
        return (e.clientX === 0 || e.clientY === 0) && (drag.placed || e.clientX !== 0 || e.clientY !== 0);
    };

    /** After the game's own press handler (this one is on the window, not capturing): has it begun a drag? */
    const onGameDragDown = function () {
        const hud = document.getElementById(GAME_HUD_ID);

        if (!hud || !hud.targettedwidget || !gameDrag.bag) { return; }

        if (gameDrag.open) { endGameDrag("ended", gameDrag.open.leftTo); }

        if (gameDrag.hud !== hud) {
            gameDrag.hud = hud;
            gameDrag.bag.on(hud, "mouseleave", onGameHudLeave);
        }

        const node = hud.targettedwidget;

        gameDrag.drags += 1;
        gameDrag.open = { node: node, widget: nodeSaid(node), stack: stackSaid(node), over: [], left: false, leftTo: null, leftSaid: "", moves: 0, buttons: [], placed: false, edgeUps: 0, edgeUp: "", afterEdge: false, pastEdge: 0, leftOn: false, leavesOn: 0 };
    };

    const onGameDragMove = function (e) {
        const drag = gameDrag.open;

        // with no drag on: what a move says when no button is held, which is how the loader tells a button let go off the screen
        if (!drag) {
            const idle = typeof e.buttons === "number" ? String(e.buttons) : NO_BUTTON_TEXT;

            if (gameDrag.idleButtons.indexOf(idle) < 0) { gameDrag.idleButtons.push(idle); }

            return;
        }

        // what a move says of the held button: a fix that carries the drag on over an app has to tell a button let go outside the window
        const buttons = typeof e.buttons === "number" ? String(e.buttons) : NO_BUTTON_TEXT;

        drag.moves += 1;

        if (e.clientX !== 0 || e.clientY !== 0) { drag.placed = true; }

        if (drag.buttons.indexOf(buttons) < 0) { drag.buttons.push(buttons); }

        // the first move after a release at the screen's edge, or after a leave that ended nothing
        const afterEdge = drag.afterEdge;
        const leftOn = drag.leftOn;

        drag.afterEdge = false;
        drag.leftOn = false;

        if (!gameDragOn()) { endGameDrag(afterEdge ? "edge" : "ended", drag.leftTo || e.target); return; }

        if (afterEdge) { drag.pastEdge += 1; }

        if (leftOn) { drag.leavesOn += 1; }

        const root = appRootOf(e.target);
        const name = root ? root.getAttribute("data-app") : "";

        if (name && drag.over.indexOf(name) < 0) { drag.over.push(name); }
    };

    const onGameDragUp = function (e) {
        const drag = gameDrag.open;

        if (!drag) { return; }

        // a left release at the screen's edge with the drag still on: the next move says whether the drag went on
        if (gameDragOn() && e.button === 0 && atZeroEdge(drag, e)) {
            drag.edgeUps += 1;
            drag.edgeUp = "at " + e.clientX + "," + e.clientY + " on " + whereSaid(e.target);
            drag.afterEdge = true;

            return;
        }

        // over already, and no leave ended it (that is said as it happens): the release itself did, handed to the game before this listener heard it
        if (!gameDragOn()) { endGameDrag(gameDrag.hud.contains(e.target) ? "ended" : "passed", e.target); return; }

        endGameDrag(gameDrag.hud.contains(e.target) ? "up" : "unheard", e.target);
    };

    const watchGameDrag = function (bag) {
        gameDrag.bag = bag;
        bag.on(window, "mousedown", onGameDragDown);
        bag.on(window, "mousemove", onGameDragMove, true);
        bag.on(window, "mouseup", onGameDragUp, true);
    };

    const gameDragCheck = function () {
        if (!document.getElementById(GAME_HUD_ID)) { return { status: WARN, detail: "no HUD of the game's on this page" }; }

        if (!gameDrag.drags) { return { status: WARN, detail: "no drag of a game widget seen yet: drag some of the game's widgets across apps, then Re-run" }; }

        return {
            status: gameDrag.ontoApp ? NO : (gameDrag.elsewhere || gameDrag.unheard ? PARTIAL : YES),
            detail: gameDrag.drags + " drag(s) of the game's widgets seen: " + gameDrag.letGo + " let go over the game's HUD, " + gameDrag.ontoApp + " ended by the game as the pointer went onto an app, "
                + gameDrag.elsewhere + " ended by the game elsewhere, " + gameDrag.passedOn + " let go off the game's HUD with the release passed on to it, " + gameDrag.unheard + " let go off the game's HUD with the drag still on" + (gameDrag.atEdge ? ", " + gameDrag.atEdge + " over after a release at the screen's edge" : "") + (gameDrag.open ? ", 1 going on" : "")
                + "; the pointer was on an app with the drag going on in " + gameDrag.overApp + " of them. The last: " + (gameDrag.said.length ? gameDrag.said.join(" | ") : "none over yet")
        };
    };

    // ---- a button held while the pointer is pushed past the screen's edge ----------------

    /**
     * What the page is sent while a button is held and the pointer is pushed past the edge of the
     * screen (2026-12-30). A player saw every drag stop there, the game's widgets and the loader's
     * panels alike. Which event ends it only the game can say: a release that was never made, a
     * leave, a lost focus, or moves that stop and come back somewhere else. So, while a button is
     * held, each of those is logged as it comes, with the pointer's place and what it says of the
     * buttons; a move is logged when it follows a silence, jumps, or says no button is held. At
     * most EDGE_LINES lines a page: this is for one look, not for every session.
     */
    const EDGE_TAG = "[held] ";
    const EDGE_LINES = 60;
    const EDGE_GAP_MS = 250;
    /** After a release at the screen's edge, how long and how often what follows is said. */
    const EDGE_AFTER_MS = 6000;
    const EDGE_AFTER_LINES = 4;
    const edge = { down: 0, lines: 0, lastAt: 0, lastX: -1, lastY: -1, moves: 0, after: null };

    /** The pointer is on the first or last row or column of the screen. */
    const atScreenEdge = function (e) {
        return typeof e.clientX === "number" && (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= window.innerWidth - 1 || e.clientY >= window.innerHeight - 1);
    };

    /**
     * What follows a release at the screen's edge (seen in game 2026-12-31: at the left edge the page is
     * sent a release, and the game's HUD a leave, with the button still held). Whether the moves after
     * it still say the button is held, and whether the real release then comes as a second one, is what
     * a fix has to know: said for the first move, for each move that says something else of the
     * buttons, and for a release or a press that follows.
     */
    const edgeAfter = function (kind, e) {
        const after = edge.after;

        if (!after) { return; }

        if (Date.now() - after.at > EDGE_AFTER_MS || after.said >= EDGE_AFTER_LINES) { edge.after = null; return; }

        const buttons = typeof e.buttons === "number" ? String(e.buttons) : NO_BUTTON_TEXT;

        if (kind === "move") {
            after.moves += 1;

            if (buttons === after.buttons) { return; }

            after.buttons = buttons;
        }

        after.said += 1;
        edgeSay("after the release at the edge, " + (Date.now() - after.at) + " ms on and " + after.moves + " move(s) later: a " + kind, e);

        if (kind !== "move") { edge.after = null; }
    };

    const resetEdge = function () {
        edge.down = 0;
        edge.lines = 0;
        edge.lastAt = 0;
        edge.lastX = -1;
        edge.lastY = -1;
        edge.moves = 0;
        edge.after = null;
    };

    const edgeSay = function (what, e) {
        if (edge.lines >= EDGE_LINES) { return; }

        edge.lines += 1;

        const at = e && typeof e.clientX === "number" ? " at " + e.clientX + "," + e.clientY + " of " + window.innerWidth + "x" + window.innerHeight : "";
        const buttons = e && typeof e.buttons === "number" ? ", e.buttons " + e.buttons : "";
        const button = e && typeof e.button === "number" && (e.type === "mouseup" || e.type === "mousedown") ? ", e.button " + e.button : "";
        const on = e && e.target && e.target.nodeType === 1 ? ", on " + whereSaid(e.target) : "";

        log(EDGE_TAG + what + at + button + buttons + on + "; " + edge.moves + " move(s) since the press" + (edge.lines === EDGE_LINES ? " (the last line of these on this page)" : ""));
    };

    const watchEdge = function (bag) {
        bag.on(window, "mousedown", function (e) {
            edgeAfter("press", e);
            edge.down += 1;
            edge.moves = 0;
            edge.lastAt = Date.now();
            edge.lastX = e.clientX;
            edge.lastY = e.clientY;
        }, true);
        bag.on(window, "mouseup", function (e) {
            if (edge.down > 0) {
                edgeSay("a release", e);
                edge.after = atScreenEdge(e) ? { at: Date.now(), moves: 0, buttons: null, said: 0 } : null;
            } else {
                edgeAfter("release with no press before it", e);
            }

            edge.down = Math.max(0, edge.down - 1);
        }, true);
        bag.on(window, "mousemove", function (e) {
            if (edge.down === 0) { edgeAfter("move", e); return; }

            const now = Date.now();
            const gap = now - edge.lastAt;
            const far = edge.lastX >= 0 && Math.max(Math.abs(e.clientX - edge.lastX), Math.abs(e.clientY - edge.lastY)) > window.innerWidth * JUMP_FRACTION;

            edge.moves += 1;

            if (typeof e.buttons === "number" && e.buttons === 0) {
                edgeSay("a move that says no button is held (the press is taken as let go)", e);
                edge.down = 0;
            } else if (far) {
                edgeSay("a move that jumps from " + edge.lastX + "," + edge.lastY, e);
            } else if (gap >= EDGE_GAP_MS) {
                edgeSay("a move after " + gap + " ms of none, the one before at " + edge.lastX + "," + edge.lastY, e);
            }

            edge.lastAt = now;
            edge.lastX = e.clientX;
            edge.lastY = e.clientY;
        }, true);
        bag.on(document, "mouseleave", function (e) { if (edge.down > 0) { edgeSay("a mouseleave on the document", e); } });
        bag.on(document, "mouseout", function (e) { if (edge.down > 0 && (e.relatedTarget === null || e.relatedTarget === undefined)) { edgeSay("a mouseout that names nothing", e); } });
        bag.on(window, "blur", function () { if (edge.down > 0) { edgeSay("the window lost focus", null); } });
        bag.on(window, "focus", function () { if (edge.down > 0) { edgeSay("the window got focus", null); } });
        bag.on(window, "dragend", function (e) { if (edge.down > 0) { edgeSay("a dragend", e); } }, true);
    };

    const viewportCheck = function () {
        return { status: YES, detail: window.innerWidth + "x" + window.innerHeight + " css px (window.innerWidth/innerHeight)" };
    };

    /** 1rem in px: the stock resize() publishes window.FontSize and writes it inline on <html>. */
    const remCheck = function () {
        const root = document.documentElement;
        const published = typeof window.FontSize === "number" ? window.FontSize : 0;
        const inline = root ? parseFloat(root.style.fontSize) : 0;
        const computed = root ? parseFloat(getComputedStyle(root).fontSize) : 0;
        const px = published || inline || computed || FALLBACK_PX_PER_REM;
        const from = published ? "window.FontSize" : (inline ? "inline on <html>" : (computed ? "computed style only" : "fallback"));

        return {
            status: published || inline ? YES : PARTIAL,
            detail: px.toFixed(PX_DECIMALS) + " px per rem (" + from + "); a 16:9 screen is 120rem wide"
        };
    };

    const screenCheck = function () {
        const s = window.screen;

        if (!s) { return { status: NO, detail: "window.screen absent" }; }

        return { status: YES, detail: s.width + "x" + s.height + ", devicePixelRatio " + window.devicePixelRatio };
    };

    const cursorHiddenCheck = function () {
        const hidden = Boolean(document.body) && document.body.classList.contains(HUD_HIDE_MOUSE_CLASS);

        return hidden
            ? { status: YES, detail: "hidden now (body." + HUD_HIDE_MOUSE_CLASS + "): the HUD hides it 3 s after the last move and shows it after a 100px move" }
            : { status: NO, detail: "shown now (no body." + HUD_HIDE_MOUSE_CLASS + ")" };
    };

    const moveCheck = function () {
        if (!pointer.moves) { return { status: WARN, detail: "no mousemove yet: move the mouse, then re-run" }; }

        return {
            status: YES,
            detail: pointer.moves + " moves, last " + pointer.lastX + "," + pointer.lastY + ", max x " + pointer.maxX
                + ", " + (Date.now() - pointer.lastMoveAt) + " ms ago"
        };
    };

    const edgeCheck = function () {
        const last = window.innerWidth - 1;

        if (pointer.maxX < last) {
            return { status: WARN, detail: "the pointer has not reached the right edge (max x " + pointer.maxX + " of " + last + "): push it off the edge, then re-run" };
        }

        return {
            status: YES,
            detail: "x = " + last + " reported " + pointer.edgeHits + " time(s); if it kept counting while you pushed further, the cursor is confined to the game"
        };
    };

    const jumpCheck = function () {
        if (!pointer.moves) { return { status: WARN, detail: "no mousemove yet" }; }

        if (!pointer.jumps) { return { status: YES, detail: "positions are continuous: no sample more than a quarter of the screen from the previous one" }; }

        return {
            status: WARN,
            detail: pointer.jumps + " jump(s), the last from " + pointer.lastJump
                + ": the engine reports a position that is not a movement (the pointer leaving the window?); a surface must treat such a sample as a leave"
        };
    };

    const focusCheck = function () {
        if (!pointer.blurs && !pointer.focuses) {
            return { status: WARN, detail: "no window blur/focus yet: alt-tab or click another monitor, then re-run" };
        }

        return { status: YES, detail: pointer.blurs + " blur, " + pointer.focuses + " focus" };
    };

    const leaveCheck = function () {
        if (!pointer.docLeaves && !pointer.docOuts) {
            return { status: WARN, detail: "no mouseleave or mouseout(relatedTarget null) on document yet: push the pointer off the screen, then re-run" };
        }

        return { status: YES, detail: pointer.docLeaves + " mouseleave, " + pointer.docOuts + " mouseout with no relatedTarget" };
    };

    const buttonsCheck = function () {
        if (!pointer.downs) { return { status: WARN, detail: "no mousedown yet: click, then re-run" }; }

        if (pointer.lastButtons === null) { return { status: NO, detail: "e.buttons undefined on mousedown: track held buttons yourself" }; }

        const onRelease = pointer.lastUpButtons === null ? "" : ", " + pointer.lastUpButtons + " on the last release";

        return { status: YES, detail: "e.buttons = " + pointer.lastButtons + " on the last press" + onRelease };
    };

    /** Whether a right-click reaches the page as a press with e.button 2 (what the loader's right-click for options rests on). */
    const rightButtonCheck = function () {
        const listed = pointer.buttonsSeen.map(function (b) { return b === null ? NO_BUTTON_TEXT : String(b); });
        const seen = "e.button seen: " + (listed.length ? listed.join(", ") : "none") + "; right releases " + pointer.rightUps
            + ", left releases reported as another button " + pointer.leftUpsAsOther
            + ", right clicks " + pointer.rightClicks + ", clicks after a middle or right release " + pointer.clicksAfterRight
            + ", right clicks after their release's task " + pointer.lateRightClicks + ", contextmenu events " + pointer.contextMenus;

        if (pointer.lateRightClicks) {
            // the loader's click rule holds only until the release's task is over: a click the engine sends later passes
            return { status: WARN, detail: "a right-button click came after its release's task: the loader's click rule cannot keep it off a control. " + seen };
        }

        if (pointer.leftUpsAsOther) {
            // the loader tells a left release by its button: one reported as the middle or right would never end a drag
            return { status: WARN, detail: "a left release reported the middle or right button: left drags may not end. " + seen };
        }

        if (pointer.rightDowns && !pointer.rightUps) {
            // releases that do not say which button leave anything that reads the release (DOOM's "use") unable to tell
            return { status: WARN, detail: pointer.rightDowns + " right-button press(es) but no release reported e.button 2: releases cannot be told apart. " + seen };
        }

        if (pointer.rightDowns) {
            return { status: YES, detail: pointer.rightDowns + " right-button press(es), cancelable " + pointer.rightCancelable + ". " + seen };
        }

        if (!pointer.downs) { return { status: WARN, detail: "no mousedown yet: right-click somewhere, then re-run" }; }

        // presses came, none said which button: asking for another right-click would not help
        if (pointer.buttonsSeen.length === 1 && pointer.buttonsSeen[0] === null) {
            return { status: NO, detail: "e.button is not populated on a press: nothing can tell the right button. " + seen };
        }

        return { status: WARN, detail: "no press with e.button 2 yet: right-click somewhere, then re-run. " + seen };
    };

    const pointerEventsCheck = function () {
        const fixture = pointer.fixture;
        let hit;

        if (!fixture) { return { status: WARN, detail: "fixture not built" }; }

        if (typeof document.elementFromPoint !== "function") { return { status: WARN, detail: "elementFromPoint absent: cannot hit-test" }; }

        hit = document.elementFromPoint(PE_POINT_PX, PE_POINT_PX);

        const control = document.elementFromPoint(PE_POINT_PX + PE_CONTROL_OFFSET_PX, PE_POINT_PX);

        if (hit === fixture.target) { return { status: YES, detail: "a strip with inline pointer-events: none let the hit reach what is under it" }; }

        if (hit === fixture.strip && control === fixture.controlStrip) {
            return { status: WARN, detail: "the hit test honours pointer-events: none in neither form here: says nothing about the inline one" };
        }

        if (hit === fixture.strip && control === fixture.controlTarget) {
            return { status: NO, detail: "the strip took the hit: inline pointer-events: none is ignored (the stylesheet form works)" };
        }

        return { status: WARN, detail: "hit " + (hit ? hit.tagName.toLowerCase() : "nothing") + " instead: not laid out yet? re-run" };
    };

    // ---- layers: what is drawn over what ---------------------------------------------

    /**
     * What is drawn over what (2027-01-01), for raising an app to the front when it is pressed.
     * An app's root stands beside the game's HUD with no layer of its own, so apps are drawn in
     * the order they loaded, and a part inside one that has a z-index is drawn over its
     * neighbours as well (seen in a desktop browser). Whether the game's engine orders things
     * the same way, and what keeps a root's inner layers inside it there, only the game can say.
     *
     * The fixture is a row of 6px cells at the top of the screen, nothing drawn in them, each a
     * small arrangement of boxes one over the other; the hit test at a cell's centre says which
     * box is on top. A second fixture is moved to the end of its parent a moment after the probe
     * starts, to see what an element keeps when it is moved (a scroll position, a typed value).
     */
    const LAYERS_LEFT_PX = 16;
    const LAYER_CELL_PX = 6;
    const LAYER_FIXTURE_Z_INDEX = "9500";
    const LAYER_ATTR = "data-cp-layer";
    const LAYER_INNER = "10";
    /** How many of an app's elements are looked at for a z-index of their own, and how many overlapping pairs are said. */
    const LAYER_WALK_MAX = 400;
    const LAYER_PAIRS_MAX = 12;
    const MOVE_SCROLL_PX = 20;
    const MOVE_VALUE = "kept";
    const MOVE_STEP_MS = 1000;
    const layers = { root: null, keys: [], move: null, moved: null, timers: [] };

    const layerBox = function (label, style) {
        const node = document.createElement("div");

        node.setAttribute(LAYER_ATTR, label);
        node.style.position = "absolute";
        node.style.left = "0";
        node.style.top = "0";
        node.style.width = LAYER_CELL_PX + "px";
        node.style.height = LAYER_CELL_PX + "px";
        Object.keys(style || {}).forEach(function (key) { node.style[key] = style[key]; });

        return node;
    };

    /** `parent` with `children` inside it, for the cases that nest. */
    const layerNest = function (parent, children) {
        children.forEach(function (child) { parent.appendChild(child); });

        return parent;
    };

    /** A root with a part inside it at z-index LAYER_INNER, and what keeps (or does not keep) that part in: `style` on the root. */
    const layerRoot = function (style) {
        return layerNest(layerBox("root", style), [layerBox("inner", { zIndex: LAYER_INNER })]);
    };

    /** The game's HUD as its page has it: an element, a positioned body with no layer inside it, and a part of the game's in that. */
    const layerHud = function (partStyle) {
        return layerNest(layerBox("hud"), [layerNest(layerBox("hudbody"), [layerBox("part", partStyle)])]);
    };

    /**
     * Roots as many apps have them (14 of the 25 seen in game, 2027-01-01): not positioned, standing in the game's
     * flex row with no size, the panel a positioned child. `items` are `[style, childLabel, childStyle]`.
     */
    const layerRow = function (items) {
        const row = layerBox("row", { display: "flex" });

        items.forEach(function (item) {
            const root = document.createElement("div");

            root.setAttribute(LAYER_ATTR, "flexroot");
            Object.keys(item[0] || {}).forEach(function (key) { root.style[key] = item[0][key]; });
            root.appendChild(layerBox(item[1], item[2]));
            row.appendChild(root);
        });

        return [row];
    };

    /** Each case: the boxes of one cell, earliest first, and which of them a desktop browser draws on top. */
    const LAYER_CASES = [
        { key: "order", browser: "second", build: function () { return [layerBox("first"), layerBox("second")]; } },
        { key: "number", browser: "first", build: function () { return [layerBox("first", { zIndex: "1" }), layerBox("second")]; } },
        { key: "equal", browser: "second", build: function () { return [layerBox("first", { zIndex: "2" }), layerBox("second", { zIndex: "2" })]; } },
        { key: "reach", browser: "inner", build: function () { return [layerRoot(), layerBox("later")]; } },
        { key: "numbered", browser: "later", build: function () { return [layerRoot({ zIndex: "1" }), layerBox("later", { zIndex: "2" })]; } },
        { key: "isolated", browser: "later", build: function () { return [layerRoot({ isolation: "isolate" }), layerBox("later", { zIndex: "1" })]; } },
        { key: "opacity", browser: "later", build: function () { return [layerRoot({ opacity: "0.99" }), layerBox("later", { zIndex: "1" })]; } },
        { key: "transform", browser: "later", build: function () { return [layerRoot({ transform: "translateX(0px)" }), layerBox("later", { zIndex: "1" })]; } },
        { key: "under5", browser: "part", build: function () { return [layerHud({ zIndex: "5" }), layerBox("app", { zIndex: "4" })]; } },
        { key: "overplain", browser: "app", build: function () { return [layerHud(), layerBox("app", { zIndex: "1" })]; } },
        { key: "flexorder", browser: "second", build: function () { return layerRow([[null, "first"], [null, "second"]]); } },
        { key: "flexnumber", browser: "first", build: function () { return layerRow([[{ zIndex: "1" }, "first"], [null, "second"]]); } },
        { key: "flexkeep", browser: "later", build: function () { return layerRow([[{ zIndex: "1" }, "inner", { zIndex: LAYER_INNER }], [{ zIndex: "2" }, "later"]]); } },
        { key: "flexisolated", browser: "later", build: function () { return layerRow([[{ isolation: "isolate" }, "inner", { zIndex: LAYER_INNER }], [{ zIndex: "1" }, "later"]]); } },
        { key: "flexreach", browser: "inner", build: function () { return layerRow([[null, "inner", { zIndex: LAYER_INNER }], [{ zIndex: "1" }, "later"]]); } }
    ];

    const layerCase = function (key) {
        return LAYER_CASES.filter(function (c) { return c.key === key; })[0];
    };

    const moveSet = function () {
        const move = layers.move;

        if (!move) { return; }

        move.scroller.scrollTop = MOVE_SCROLL_PX;
        move.input.value = MOVE_VALUE;
    };

    const moveRead = function () {
        const move = layers.move;

        return { scrollTop: move.scroller.scrollTop, value: move.input.value, last: move.holder.lastChild === move.mover };
    };

    const moveNow = function () {
        const move = layers.move;

        if (!move) { return; }

        const before = moveRead();

        move.holder.appendChild(move.mover);
        layers.moved = { before: before, after: moveRead(), later: null };
    };

    const moveLater = function () {
        if (!layers.move || !layers.moved) { return; }

        layers.moved.later = moveRead();
        log("[layers] an element moved to the end of its parent: " + moveSaid());
    };

    const moveSaid = function () {
        const moved = layers.moved;
        const said = function (read) { return "scrollTop " + read.scrollTop + ", value \"" + read.value + "\""; };

        return "before " + said(moved.before) + "; right after " + said(moved.after) + (moved.after.last ? "" : " (it did not move)")
            + (moved.later ? "; a moment later " + said(moved.later) : "; not read again yet");
    };

    const buildLayersFixture = function () {
        const root = document.createElement("div");
        const holder = document.createElement("div");
        const mover = document.createElement("div");
        const scroller = document.createElement("div");
        const tall = document.createElement("div");
        const input = document.createElement("input");
        const after = document.createElement("div");

        root.style.position = "fixed";
        root.style.left = LAYERS_LEFT_PX + "px";
        root.style.top = "0";
        root.style.width = (LAYER_CASES.length * LAYER_CELL_PX) + "px";
        root.style.height = LAYER_CELL_PX + "px";
        root.style.zIndex = LAYER_FIXTURE_Z_INDEX;
        layers.keys = LAYER_CASES.map(function (c, index) {
            const cell = layerNest(layerBox("cell"), c.build());

            cell.style.left = (index * LAYER_CELL_PX) + "px";
            root.appendChild(cell);

            return c.key;
        });

        holder.style.position = "fixed";
        holder.style.left = (LAYERS_LEFT_PX + (LAYER_CASES.length + 1) * LAYER_CELL_PX) + "px";
        holder.style.top = "0";
        holder.style.width = LAYER_CELL_PX + "px";
        holder.style.height = LAYER_CELL_PX + "px";
        holder.style.overflow = "hidden";
        holder.style.zIndex = LAYER_FIXTURE_Z_INDEX;
        scroller.style.height = LAYER_CELL_PX + "px";
        scroller.style.overflow = "hidden";
        tall.style.height = (LAYER_CELL_PX * 10) + "px";
        input.style.width = LAYER_CELL_PX + "px";
        input.style.height = "1px";
        input.style.padding = "0";
        input.style.border = "0";
        input.style.opacity = "0";
        input.setAttribute("tabindex", "-1");
        scroller.appendChild(tall);
        mover.appendChild(scroller);
        mover.appendChild(input);
        holder.appendChild(mover);
        holder.appendChild(after);
        document.body.appendChild(root);
        document.body.appendChild(holder);
        layers.root = root;
        layers.move = { holder: holder, mover: mover, scroller: scroller, input: input };
        layers.moved = null;
        // once the fixture is laid out: a scroll position and a value, then the move, then a second look
        layers.timers = [moveSet, moveNow, moveLater].map(function (step, index) {
            return window.setTimeout(function () { ACEUIAppLoader.safely("[capabilities] layers", step); }, MOVE_STEP_MS * (index + 1));
        });
    };

    const removeLayersFixture = function () {
        layers.timers.splice(0).forEach(function (timer) { window.clearTimeout(timer); });

        [layers.root, layers.move ? layers.move.holder : null].forEach(function (node) {
            if (node && node.parentNode) { node.parentNode.removeChild(node); }
        });
        layers.root = null;
        layers.move = null;
        layers.moved = null;
        layers.keys = [];
    };

    /** Which box of a case's cell the hit test finds on top: its label, or null when the hit is not in the fixture. */
    const layerHit = function (key) {
        const index = layers.keys.indexOf(key);

        if (!layers.root || index < 0 || typeof document.elementFromPoint !== "function") { return null; }

        const hit = document.elementFromPoint(LAYERS_LEFT_PX + index * LAYER_CELL_PX + LAYER_CELL_PX / 2, LAYER_CELL_PX / 2);

        return hit && layers.root.contains(hit) ? hit.getAttribute(LAYER_ATTR) : null;
    };

    /** The cases named, hit-tested: `{ ready, hits, asBrowser, said }`; not ready when a hit missed the fixture (not laid out yet, or covered). */
    const layerLook = function (keys, words) {
        const hits = {};
        let ready = true;
        let asBrowser = true;
        const said = keys.map(function (key) {
            const hit = layerHit(key);

            hits[key] = hit;

            if (hit === null) { ready = false; }

            if (hit !== layerCase(key).browser) { asBrowser = false; }

            return words[key] + ": " + (hit === null ? "no answer" : hit + " on top") + (hit !== null && hit !== layerCase(key).browser ? " (a browser: " + layerCase(key).browser + ")" : "");
        });

        return { ready: ready, hits: hits, asBrowser: asBrowser, said: said.join("; ") };
    };

    const LAYERS_NOT_READY = "the fixture gave no answer (not laid out yet, or something is drawn over the top left of the screen): Re-run. ";

    const layersOrderCheck = function () {
        const look = layerLook(["order", "number", "equal"], {
            order: "two boxes with no z-index",
            number: "the first at z-index 1, the second with none",
            equal: "both at z-index 2"
        });

        if (!look.ready) { return { status: WARN, detail: LAYERS_NOT_READY + look.said }; }

        return { status: look.asBrowser ? YES : NO, detail: (look.asBrowser ? "as a browser: the later one is on top, a z-index beats that, equal ones fall back to it. " : "not as a browser. ") + look.said };
    };

    const layersReachCheck = function () {
        const look = layerLook(["reach"], { reach: "a root with no z-index holding a part at z-index " + LAYER_INNER + ", then a later box with none" });

        if (!look.ready) { return { status: WARN, detail: LAYERS_NOT_READY + look.said }; }

        if (look.hits.reach === "inner") { return { status: YES, detail: "as a browser: the part is drawn over the root's later neighbour, so apps' inner layers reach over each other today. " + look.said }; }

        return { status: PARTIAL, detail: "not as a browser: the part stays under the later neighbour, so a root keeps its inner layers in by itself here. " + look.said };
    };

    const layersKeepCheck = function () {
        const look = layerLook(["numbered", "isolated", "opacity", "transform"], {
            numbered: "a root at z-index 1, a neighbour at 2",
            isolated: "a root with isolation: isolate, a neighbour at 1",
            opacity: "a root at opacity 0.99, a neighbour at 1",
            transform: "a root with a transform, a neighbour at 1"
        });
        let read = "";

        try { read = String(window.getComputedStyle(layers.root.children[layers.keys.indexOf("isolated")].firstChild).isolation); } catch (e) { read = "unreadable"; }

        const detail = look.said + "; the isolated root's computed isolation reads \"" + read + "\"";

        if (!look.ready) { return { status: WARN, detail: LAYERS_NOT_READY + detail }; }

        if (look.hits.numbered !== "later") { return { status: NO, detail: "a z-index on a root does not keep its inner part in. " + detail }; }

        if (look.hits.isolated !== "later") { return { status: PARTIAL, detail: "a z-index on the root keeps its inner part in; isolation: isolate does not. " + detail }; }

        return { status: YES, detail: "a z-index on the root keeps its inner part in, and so does isolation: isolate. " + detail };
    };

    const layersBandCheck = function () {
        const look = layerLook(["under5", "overplain"], {
            under5: "an app at z-index 4 beside a HUD whose part is at 5 (the game's MFD)",
            overplain: "an app at z-index 1 beside a HUD whose part has none"
        });

        if (!look.ready) { return { status: WARN, detail: LAYERS_NOT_READY + look.said }; }

        return { status: look.asBrowser ? YES : NO, detail: (look.asBrowser ? "as a browser: an app raised to 1..4 stays under the game's parts at 5 and up, and over its plain ones. " : "not as a browser. ") + look.said };
    };

    const layersFlexCheck = function () {
        const look = layerLook(["flexorder", "flexnumber", "flexkeep", "flexisolated", "flexreach"], {
            flexorder: "two such roots with no z-index",
            flexnumber: "the first at z-index 1, the second with none",
            flexkeep: "the first at z-index 1 with its panel at " + LAYER_INNER + ", the second at 2",
            flexisolated: "the first isolated with its panel at " + LAYER_INNER + ", the second at 1",
            flexreach: "the first with no z-index and its panel at " + LAYER_INNER + ", the second at 1"
        });

        if (!look.ready) { return { status: WARN, detail: LAYERS_NOT_READY + look.said }; }

        if (look.hits.flexnumber !== "first" || look.hits.flexkeep !== "later") {
            return { status: NO, detail: "a z-index on a root that is not positioned does not order it here: such an app cannot be raised by one. " + look.said };
        }

        return { status: look.asBrowser ? YES : PARTIAL, detail: (look.asBrowser ? "as a browser: a z-index orders a root that is not positioned (it stands in a flex row) and keeps its panel's layer in; so does isolation. " : "a z-index orders such a root, but not all is as a browser. ") + look.said };
    };

    /** Where an app is on screen: its root's box, or, for a root with no size of its own, the box round its children that have one. */
    const appBox = function (root) {
        const own = root.getBoundingClientRect();

        if (own.width > 0 && own.height > 0) { return { left: own.left, top: own.top, right: own.right, bottom: own.bottom, own: true }; }

        let box = null;

        Array.prototype.forEach.call(root.children, function (child) {
            const r = child.getBoundingClientRect();
            let hidden = false;

            try {
                const cs = window.getComputedStyle(child);

                hidden = cs.display === "none" || cs.visibility === "hidden";
            } catch (e) { hidden = true; }

            if (hidden || r.width <= 0 || r.height <= 0) { return; }

            box = box === null ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom, own: false }
                : { left: Math.min(box.left, r.left), top: Math.min(box.top, r.top), right: Math.max(box.right, r.right), bottom: Math.max(box.bottom, r.bottom), own: false };
        });

        return box;
    };

    /** What one root's own style says of layers: its z-index, how it is positioned, and anything else that makes it keep its inner layers in. */
    const layerStyleSaid = function (node) {
        let cs = null;

        try { cs = window.getComputedStyle(node); } catch (e) { cs = null; }

        if (!cs) { return "style unreadable"; }

        const parts = ["z-index " + cs.zIndex, cs.position];

        if (cs.opacity !== undefined && String(cs.opacity) !== "1") { parts.push("opacity " + cs.opacity); }

        if (cs.transform && cs.transform !== "none") { parts.push("a transform"); }

        if (cs.isolation === "isolate") { parts.push("isolated"); }

        return parts.join(", ");
    };

    /** The z-indexes set inside `root`: `{ count, max, cut }` over its first LAYER_WALK_MAX elements. */
    const innerLayers = function (root) {
        const all = root.querySelectorAll("*");
        const found = { count: 0, max: null, cut: all.length > LAYER_WALK_MAX };

        for (let i = 0; i < all.length && i < LAYER_WALK_MAX; i += 1) {
            let z = NaN;

            try { z = parseInt(window.getComputedStyle(all[i]).zIndex, 10); } catch (e) { z = NaN; }

            if (isFinite(z)) {
                found.count += 1;
                found.max = found.max === null ? z : Math.max(found.max, z);
            }
        }

        return found;
    };

    const LAYER_SAID_MAX = 6;

    const layersPageCheck = function () {
        const roots = Array.prototype.slice.call(document.querySelectorAll("[data-app]"));
        const hud = document.getElementById(GAME_HUD_ID);
        const shown = [];
        const apps = roots.map(function (root) {
            const name = root.getAttribute("data-app");
            const rect = appBox(root);
            const inner = innerLayers(root);
            let visible = rect !== null;

            try {
                const cs = window.getComputedStyle(root);

                if (cs.display === "none" || cs.visibility === "hidden") { visible = false; }
            } catch (e) { visible = false; }

            if (visible) { shown.push({ name: name, root: root, rect: rect }); }

            return name + " (" + layerStyleSaid(root) + (rect === null ? ", nothing with a size" : (rect.own ? "" : ", no size of its own")) + (inner.count ? "; inside: " + inner.count + " z-index(es), the highest " + inner.max + (inner.cut ? ", of its first " + LAYER_WALK_MAX + " elements" : "") : "") + ")";
        });
        const parts = [];

        if (hud) {
            Array.prototype.slice.call(hud.querySelectorAll("[id]"), 0, LAYER_WALK_MAX).forEach(function (node) {
                let z = NaN;

                try { z = parseInt(window.getComputedStyle(node).zIndex, 10); } catch (e) { z = NaN; }

                if (isFinite(z)) { parts.push(nodeSaid(node) + " " + z); }
            });
        }

        const pairs = [];
        let against = 0;

        for (let i = 0; i < shown.length; i += 1) {
            for (let j = i + 1; j < shown.length; j += 1) {
                const a = shown[i].rect;
                const b = shown[j].rect;
                const left = Math.max(a.left, b.left);
                const top = Math.max(a.top, b.top);
                const right = Math.min(a.right, b.right);
                const bottom = Math.min(a.bottom, b.bottom);

                if (right - left < 1 || bottom - top < 1 || typeof document.elementFromPoint !== "function") { continue; }

                const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
                const owner = appRootOf(hit);
                const on = owner ? owner.getAttribute("data-app") : nodeSaid(hit);

                // the later of the two in the document is the one a browser draws on top when neither has a layer
                if (on === shown[i].name) { against += 1; }

                if (pairs.length < LAYER_PAIRS_MAX) { pairs.push(shown[i].name + " and " + shown[j].name + ": " + on + " on top at their overlap's middle" + (on === shown[i].name ? " (the earlier one)" : "")); }
            }
        }

        if (!roots.length) { return { status: WARN, detail: "no app roots on this page" }; }

        // the game's log cuts a line short (near 2000 characters, seen 2027-01-01, with 25 apps): who covers whom
        // is the end of this row's, so it is said in lines of its own as well
        pairs.forEach(function (pair) { log("[layers] overlap: " + pair); });

        if (!pairs.length) { log("[layers] overlap: no two apps overlap now"); }

        return {
            status: YES,
            detail: roots.length + " app root(s), in document order: " + apps.join("; ")
                + ". The game's HUD parts with a z-index: " + (hud ? (parts.length ? parts.join(", ") : "none") : "no HUD of the game's here")
                + ". Apps that overlap now: " + (pairs.length ? pairs.join("; ") + (against ? "; the earlier one on top in " + against : "") : "none")
        };
    };

    /** A value as the engine gave it, with its kind. */
    const readSaid = function (value) {
        return typeof value + " " + (typeof value === "string" ? "\"" + value + "\"" : String(value));
    };

    /**
     * What an inline style reads as: unset, after a value is written, and after it is cleared
     * with "". The loader's raising compares these readings (2027-01-01: in the game a press
     * raised nothing, and a desktop browser's answers were all it had been tried against).
     */
    const inlineReadings = function () {
        const node = document.createElement("div");
        const read = function () {
            let attribute = null;

            try { attribute = node.getAttribute("style"); } catch (e) { attribute = "threw"; }

            return { z: node.style.zIndex, isolation: node.style.isolation, attribute: attribute };
        };
        const out = {};

        node.style.display = "none";
        document.body.appendChild(node);

        try {
            out.unset = read();
            node.style.zIndex = "4";
            node.style.isolation = "isolate";
            out.set = read();
            out.computed = { z: window.getComputedStyle(node).zIndex, isolation: window.getComputedStyle(node).isolation };
            node.style.zIndex = "";
            node.style.isolation = "";
            out.cleared = read();
            out.remove = typeof node.style.removeProperty;
        } finally {
            if (node.parentNode) { node.parentNode.removeChild(node); }
        }

        return out;
    };

    const layersInlineCheck = function () {
        let got = null;

        try { got = inlineReadings(); } catch (e) { return { status: WARN, detail: "reading threw: " + String(e && e.message ? e.message : e) }; }

        const stage = function (name, one) {
            return name + ": z-index " + readSaid(one.z) + ", isolation " + readSaid(one.isolation) + ", the style attribute " + readSaid(one.attribute);
        };
        const said = stage("unset", got.unset) + "; " + stage("after writing \"4\" and \"isolate\"", got.set)
            + " (computed: z-index " + readSaid(got.computed.z) + ", isolation " + readSaid(got.computed.isolation) + "); "
            + stage("after writing \"\"", got.cleared) + "; style.removeProperty is a " + got.remove;
        const browser = got.unset.z === "" && got.unset.isolation === "" && got.set.z === "4" && got.set.isolation === "isolate"
            && got.cleared.z === "" && got.cleared.isolation === "";

        return { status: browser ? YES : NO, detail: (browser ? "as a desktop browser reads them. " : "not as a desktop browser reads them (\"\" unset, the value written, \"\" once cleared). ") + said };
    };

    /** What the loader's raising goes by on this page: the game's HUD two levels down, and what is written on the app roots. */
    const layersRaiseCheck = function () {
        const hud = document.getElementById(GAME_HUD_ID);
        const loader = window.ACEUIAppLoader && window.ACEUIAppLoader.loader;
        const low = [];
        const lifted = [];
        const written = [];
        let lowest = null;

        if (hud) {
            Array.prototype.forEach.call(hud.children, function (child) {
                [child].concat(Array.prototype.slice.call(child.children)).forEach(function (node) {
                    let z = NaN;

                    try { z = parseInt(window.getComputedStyle(node).zIndex, 10); } catch (e) { z = NaN; }

                    const inline = node.style.zIndex;

                    // a layer written on the element is not the game's (its own are in its stylesheet): the loader's, on a widget pressed
                    if (inline !== "" && inline !== undefined && inline !== null) {
                        lifted.push(nodeSaid(node) + " inline z-index " + readSaid(inline));
                    } else if (z > 0) {
                        low.push(nodeSaid(node) + (node === child ? "" : " in " + nodeSaid(child)) + " " + z);
                        lowest = lowest === null ? z : Math.min(lowest, z);
                    }
                });
            });
        }

        Array.prototype.forEach.call(document.querySelectorAll("[data-app]"), function (root) {
            const z = root.style.zIndex;
            const isolation = root.style.isolation;

            if ((z !== "" && z !== undefined && z !== null) || (isolation !== "" && isolation !== undefined && isolation !== null)) {
                written.push(root.getAttribute("data-app") + ": inline z-index " + readSaid(z) + ", isolation " + readSaid(isolation));
            }
        });

        const raised = loader && typeof loader.raised === "function" ? loader.raised() : null;

        // the game's log cuts a long line short: each in a line of its own as well
        low.forEach(function (one) { log("[layers] raise: the game's HUD, two levels down: " + one); });
        written.forEach(function (one) { log("[layers] raise: on a root: " + one); });
        lifted.forEach(function (one) { log("[layers] raise: on a widget of the game's: " + one); });

        if (!hud) { return { status: WARN, detail: "no HUD of the game's here" }; }

        if (raised === null) { return { status: WARN, detail: "this loader does not raise apps" }; }

        return {
            status: lowest === null || lowest > 1 ? YES : NO,
            detail: (lowest === null ? "the game's HUD has no layer two levels down" : "the lowest layer of the game's HUD two levels down is " + lowest
                + (lowest > 1 ? ", so apps have layers under it" : ", so no layer is left under it"))
                + " (" + low.length + " part(s) with one" + (low.length ? ", the first: " + low.slice(0, LAYER_SAID_MAX).join(", ") : "") + "). Raised now: "
                + (raised.length ? raised.join(", ") : "none")
                + (loader && typeof loader.raisedWidgets === "function" ? "; of the game's widgets: " + (loader.raisedWidgets().join(", ") || "none") : "")
                + ". Widgets of the game's with an inline z-index: " + (lifted.length ? lifted.join(", ") : "none") + ". Roots with an inline z-index or isolation: "
                + (written.length ? written.slice(0, LAYER_SAID_MAX).join("; ") + (written.length > LAYER_SAID_MAX ? "; and " + (written.length - LAYER_SAID_MAX) + " more" : "") : "none")
        };
    };

    /*
     * The game's own widgets (2027-01-01): whether one of them can be brought to the front with
     * the apps. Each is an element two levels under the game's HUD. What is asked of the game:
     * which they are and what layers they have, what the game does to one while it is pressed
     * (its stylesheet has a rule that would lift a pressed one to 200), and whether a layer
     * written on one is taken: tried for a moment on one widget, against a small part of the
     * probe's laid over it, and taken off again.
     */
    const WIDGET_TRY_LAYER = "4";
    const WIDGET_COVER_LAYER = "3";
    const WIDGET_LOW_LAYER = "2";
    const WIDGET_MIN_PX = 12;
    const WIDGET_PRESS_MAX = 12;
    const WIDGET_HELD_MS = 120;
    const WIDGET_FIRST_STEP = 4;
    const widgetWatch = { presses: [], count: 0, trial: null, timers: [] };

    /** The elements two levels under the game's HUD: its widgets among them. */
    const gameWidgets = function () {
        const hud = document.getElementById(GAME_HUD_ID);
        const found = [];

        if (hud) {
            Array.prototype.forEach.call(hud.children, function (child) {
                Array.prototype.forEach.call(child.children, function (node) { found.push(node); });
            });
        }

        return found;
    };

    /** The element two levels under the game's HUD that `node` is or is inside, or null. */
    const gameWidgetOf = function (node) {
        const hud = document.getElementById(GAME_HUD_ID);
        let current = node;

        if (!hud || !current || !hud.contains(current)) { return null; }

        while (current && current.parentNode && current.parentNode.parentNode !== hud) { current = current.parentNode; }

        return current && current.parentNode && current.parentNode.parentNode === hud ? current : null;
    };

    const widgetStyle = function (node) {
        let cs = null;

        try { cs = window.getComputedStyle(node); } catch (e) { cs = null; }

        if (!cs) { return null; }

        const box = node.getBoundingClientRect();
        const keeps = [];

        if (cs.filter && cs.filter !== "none") { keeps.push("filter " + cs.filter); }

        if (cs.opacity !== undefined && cs.opacity !== "" && Number(cs.opacity) < 1) { keeps.push("opacity " + cs.opacity); }

        if (cs.transform && cs.transform !== "none") { keeps.push("transform"); }

        if (cs.isolation === "isolate") { keeps.push("isolated"); }

        return {
            position: cs.position, z: cs.zIndex, display: cs.display, visibility: cs.visibility, keeps: keeps,
            shown: cs.display !== "none" && cs.visibility !== "hidden" && box.width >= 1 && box.height >= 1,
            box: { left: box.left, top: box.top, width: box.width, height: box.height }
        };
    };

    /** The z-indexes set inside a widget: how many, the lowest and the highest. */
    const widgetInner = function (node) {
        const all = node.querySelectorAll("*");
        const found = { count: 0, min: null, max: null };

        for (let i = 0; i < all.length && i < LAYER_WALK_MAX; i += 1) {
            let z = NaN;

            try { z = parseInt(window.getComputedStyle(all[i]).zIndex, 10); } catch (e) { z = NaN; }

            if (isFinite(z)) {
                found.count += 1;
                found.min = found.min === null ? z : Math.min(found.min, z);
                found.max = found.max === null ? z : Math.max(found.max, z);
            }
        }

        return found;
    };

    const widgetSaid = function (node) {
        const style = widgetStyle(node);
        const inner = widgetInner(node);

        if (!style) { return nodeSaid(node) + " (its style could not be read)"; }

        return nodeSaid(node) + " (" + style.position + ", z-index " + style.z + (style.shown ? ", " + Math.round(style.box.width) + " x " + Math.round(style.box.height) + " px" : ", not shown")
            + (style.keeps.length ? "; keeps its inner layers in by " + style.keeps.join(", ") : "")
            + (inner.count ? "; inside: " + inner.count + " z-index(es), " + inner.min + " to " + inner.max : "") + ")";
    };

    const layersWidgetsCheck = function () {
        const hud = document.getElementById(GAME_HUD_ID);

        if (!hud) { return { status: WARN, detail: "no HUD of the game's here" }; }

        const all = gameWidgets();
        const free = [];
        const layered = [];

        all.forEach(function (node) {
            const style = widgetStyle(node);

            log("[layers] widget: " + widgetSaid(node));

            if (style && isFinite(parseInt(style.z, 10))) { layered.push(nodeSaid(node) + " " + style.z); } else { free.push(nodeSaid(node)); }
        });

        if (!all.length) { return { status: WARN, detail: "nothing two levels under the game's HUD" }; }

        return {
            status: YES,
            detail: all.length + " element(s) two levels under the game's HUD (each in a log line of its own). With a layer of their own: "
                + (layered.length ? layered.join(", ") : "none") + ". With none: " + (free.length ? free.join(", ") : "none")
        };
    };

    const widgetClasses = function (node) {
        const name = typeof node.className === "string" ? node.className.trim() : "";

        return name ? "class \"" + name + "\"" : "no class";
    };

    const widgetNow = function (node) {
        let z = "unread";

        try { z = window.getComputedStyle(node).zIndex; } catch (e) { z = "unread"; }

        return widgetClasses(node) + ", z-index " + z + ", inline " + readSaid(node.style.zIndex);
    };

    const readPress = function (press) {
        let z = NaN;

        if (press.held !== null) { return; }

        try { z = parseInt(window.getComputedStyle(press.node).zIndex, 10); } catch (err) { z = NaN; }

        press.held = widgetNow(press.node);
        press.lifted = isFinite(z);
        log("[layers] widget pressed: " + press.widget + ", the press on " + press.on + ", e.button " + press.button + "; at the press: " + press.down + "; " + WIDGET_HELD_MS + " ms later: " + press.held);
    };

    /** Read now every press not read yet (the timers do, a moment after each). */
    const readPresses = function () {
        widgetWatch.presses.forEach(readPress);
    };

    const onWidgetDown = function (e) {
        const widget = gameWidgetOf(e.target);

        if (!widget) { return; }

        widgetWatch.count += 1;

        if (widgetWatch.presses.length >= WIDGET_PRESS_MAX) { return; }

        const press = { node: widget, widget: nodeSaid(widget), on: e.target === widget ? "the widget itself" : nodeSaid(e.target) + " inside it", button: e.button, down: widgetNow(widget), held: null, lifted: false };

        widgetWatch.presses.push(press);
        widgetWatch.timers.push(window.setTimeout(function () {
            ACEUIAppLoader.safely("[capabilities] layers", function () { readPress(press); });
        }, WIDGET_HELD_MS));
    };

    const layersWidgetPressCheck = function () {
        const presses = widgetWatch.presses.filter(function (press) { return press.held !== null; });

        if (!document.getElementById(GAME_HUD_ID)) { return { status: WARN, detail: "no HUD of the game's here" }; }

        if (!presses.length) { return { status: WARN, detail: "no widget of the game's pressed yet: press and hold one or two, then Re-run" }; }

        const lifted = presses.filter(function (press) { return press.lifted; });

        return {
            status: lifted.length ? PARTIAL : YES,
            detail: widgetWatch.count + " press(es) on the game's widgets" + (lifted.length ? ", " + lifted.length + " of those read with a layer a moment later" : ", none with a layer a moment later: the game lifts nothing while it is pressed")
                + ". The last: " + presses.slice(-3).map(function (press) { return press.widget + " (on " + press.on + "; at the press: " + press.down + "; later: " + press.held + ")"; }).join("; ")
        };
    };

    const watchWidgets = function (bag) {
        bag.on(window, "mousedown", onWidgetDown, true);
    };

    /** The widget a layer is tried on: shown, big enough, with no layer of its own; one that keeps nothing in by itself first. */
    const widgetForTrial = function () {
        const fit = gameWidgets().map(function (node) { return { node: node, style: widgetStyle(node) }; }).filter(function (one) {
            return one.style && one.style.shown && !isFinite(parseInt(one.style.z, 10)) && one.style.position !== "static"
                && one.style.box.width >= WIDGET_MIN_PX && one.style.box.height >= WIDGET_MIN_PX
                && one.style.box.left >= 0 && one.style.box.top >= 0
                && one.style.box.left + one.style.box.width <= window.innerWidth && one.style.box.top + one.style.box.height <= window.innerHeight;
        });
        const plain = fit.filter(function (one) { return !one.style.keeps.length; });

        return plain.length ? plain[0] : (fit.length ? fit[0] : null);
    };

    const trialHit = function () {
        const trial = widgetWatch.trial;
        const hit = typeof document.elementFromPoint === "function" ? document.elementFromPoint(trial.x, trial.y) : null;

        if (hit && (hit === trial.node || trial.node.contains(hit))) { return "the widget"; }

        if (hit && hit === trial.cover) { return "the probe's part"; }

        return nodeSaid(hit);
    };

    const trialRead = function () {
        const node = widgetWatch.trial.node;
        let z = "unread";
        let attribute = null;

        try { z = window.getComputedStyle(node).zIndex; } catch (e) { z = "unread"; }

        try { attribute = node.getAttribute("style"); } catch (e) { attribute = "threw"; }

        return { inline: node.style.zIndex, z: z, attribute: attribute };
    };

    const trialPick = function () {
        const found = widgetForTrial();

        if (widgetWatch.trial || !document.getElementById(GAME_HUD_ID)) { return; }

        if (!found) { widgetWatch.trial = { node: null, done: true }; return; }

        const cover = document.createElement("div");
        const x = Math.round(found.style.box.left + found.style.box.width / 2);
        const y = Math.round(found.style.box.top + found.style.box.height / 2);

        cover.style.position = "fixed";
        cover.style.left = (x - LAYER_CELL_PX / 2) + "px";
        cover.style.top = (y - LAYER_CELL_PX / 2) + "px";
        cover.style.width = LAYER_CELL_PX + "px";
        cover.style.height = LAYER_CELL_PX + "px";
        cover.style.zIndex = WIDGET_COVER_LAYER;
        document.body.appendChild(cover);
        widgetWatch.trial = { node: found.node, said: widgetSaid(found.node), cover: cover, x: x, y: y, done: false, steps: {} };
        widgetWatch.trial.steps.before = trialRead();
    };

    const trialWrite = function () {
        const trial = widgetWatch.trial;

        if (!trial || trial.done) { return; }

        trial.steps.beforeHit = trialHit();
        trial.node.style.zIndex = WIDGET_TRY_LAYER;
        trial.steps.written = trialRead();
    };

    const trialLower = function () {
        const trial = widgetWatch.trial;

        if (!trial || trial.done) { return; }

        trial.steps.high = trialRead();
        trial.steps.highHit = trialHit();
        trial.node.style.zIndex = WIDGET_LOW_LAYER;
    };

    /** Take the trial's layer off the widget and its part off the page, whatever step it had reached. */
    const trialUndo = function () {
        const trial = widgetWatch.trial;

        if (!trial || !trial.node || trial.undone) { return; }

        const was = trial.steps.before.inline;

        trial.node.style.zIndex = was === undefined || was === null ? "" : was;

        if (trial.cover.parentNode) { trial.cover.parentNode.removeChild(trial.cover); }

        trial.undone = true;
    };

    const trialSaid = function () {
        const trial = widgetWatch.trial;
        const steps = trial.steps;
        const read = function (one) { return "inline " + readSaid(one.inline) + ", z-index " + one.z; };

        return trial.said + " with the probe's part over its middle at " + WIDGET_COVER_LAYER + ". Before: " + read(steps.before) + ", on top " + steps.beforeHit
            + ". With " + WIDGET_TRY_LAYER + " written: at once " + read(steps.written) + "; a moment later " + read(steps.high) + ", on top " + steps.highHit
            + ". With " + WIDGET_LOW_LAYER + ": " + read(steps.low) + ", on top " + steps.lowHit
            + ". Taken off: " + read(steps.after) + ", the style attribute " + (steps.after.attribute === steps.before.attribute ? "as it was" : "now " + readSaid(steps.after.attribute) + ", before " + readSaid(steps.before.attribute));
    };

    const trialEnd = function () {
        const trial = widgetWatch.trial;

        if (!trial || trial.done) { return; }

        trial.steps.low = trialRead();
        trial.steps.lowHit = trialHit();
        trialUndo();
        trial.steps.after = trialRead();
        trial.done = true;
        log("[layers] a layer tried on a game widget: " + trialSaid());
    };

    const layersWidgetLayerCheck = function () {
        const trial = widgetWatch.trial;

        if (!document.getElementById(GAME_HUD_ID)) { return { status: WARN, detail: "no HUD of the game's here" }; }

        if (!trial || !trial.done) { return { status: WARN, detail: "not measured yet (a few seconds after the probe starts): Re-run" }; }

        if (!trial.node) { return { status: WARN, detail: "no widget of the game's to try it on: none shown, on the screen and without a layer of its own" }; }

        const steps = trial.steps;
        // by what is written on it: in the game the computed z-index is a frame behind (seen 2027-01-01), so right
        // after the layer comes off it still reads that layer
        const back = steps.after.attribute === steps.before.attribute && String(steps.after.inline) === String(steps.before.inline);
        const taken = steps.highHit === "the widget" && steps.lowHit === "the probe's part" && steps.beforeHit === "the probe's part";

        return {
            status: taken && back ? YES : (back ? NO : PARTIAL),
            detail: (taken ? "a layer written on a game widget is taken, and stands among the layers of the page, not of the game's HUD alone" : "a layer written on a game widget does not order it against a part outside the game's HUD as a browser would")
                + (back ? "; taken off, the widget is as it was. " : "; TAKEN OFF, THE WIDGET IS NOT AS IT WAS. ") + trialSaid()
        };
    };

    const startWidgetTrial = function () {
        widgetWatch.timers = widgetWatch.timers.concat([trialPick, trialWrite, trialLower, trialEnd].map(function (step, index) {
            return window.setTimeout(function () { ACEUIAppLoader.safely("[capabilities] layers", step); }, MOVE_STEP_MS * (WIDGET_FIRST_STEP + index));
        }));
    };

    const stopWidgets = function () {
        widgetWatch.timers.splice(0).forEach(function (timer) { window.clearTimeout(timer); });
        trialUndo();
        widgetWatch.trial = null;
        widgetWatch.presses = [];
        widgetWatch.count = 0;
    };

    /** What contains() says of an element and itself, its child, and one outside it: code that asks "is the press inside this" leans on it. */
    const containsCheck = function () {
        const outer = document.createElement("div");
        const inner = document.createElement("span");
        const other = document.createElement("div");

        outer.appendChild(inner);

        if (typeof outer.contains !== "function") { return { status: NO, detail: "an element has no contains()" }; }

        const self = outer.contains(outer);
        const child = outer.contains(inner);
        const outside = outer.contains(other);
        const none = outer.contains(null);
        const said = "itself " + readSaid(self) + ", its child " + readSaid(child) + ", an element outside it " + readSaid(outside) + ", null " + readSaid(none);

        return { status: self === true && child === true && outside === false && none === false ? YES : NO, detail: said + " (a browser: true, true, false, false)" };
    };

    const layersMoveCheck = function () {
        const moved = layers.moved;

        if (!layers.move) { return { status: WARN, detail: "fixture not built" }; }

        if (!moved || !moved.later) { return { status: WARN, detail: "not measured yet (three seconds after the probe starts): Re-run" + (moved ? ". So far: " + moveSaid() : "") }; }

        if (moved.before.scrollTop !== MOVE_SCROLL_PX) { return { status: WARN, detail: "the scroll position could not be set to begin with, so nothing can be said of it. " + moveSaid() }; }

        if (!moved.after.last) { return { status: WARN, detail: "the element did not move. " + moveSaid() }; }

        const kept = moved.later.scrollTop === MOVE_SCROLL_PX && moved.later.value === MOVE_VALUE;

        return { status: kept ? YES : NO, detail: (kept ? "an element moved to the end of its parent keeps its scroll position and its typed value. " : "an element moved to the end of its parent loses something (a desktop browser loses the scroll position). ") + moveSaid() };
    };

    const makeCanvas = function () {
        return document.createElement("canvas");
    };

    /** A small 2D context, or null if canvas 2D is unavailable. */
    const ctx2d = function () {
        const canvas = makeCanvas();

        canvas.width = 2;
        canvas.height = 2;

        return canvas.getContext ? canvas.getContext("2d") : null;
    };

    // ---- functional checks: language ----------------------------------------------

    const dynFunction = function () {
        try {
            const fn = new Function("return 6 * 7");

            if (fn() === 42) { return { status: YES, detail: "new Function() compiles and runs" }; }

            return { status: PARTIAL, detail: "ran, wrong result" };
        } catch (e) {
            return { status: NO, detail: "blocked: " + (e && e.message || e) };
        }
    };

    /** A name on window nothing else uses, for the two checks that define a property there and take it away again. */
    const SCRATCH_GLOBAL = "__capabilitiesProbeScratch";

    const dropScratch = function () {
        try { delete window[SCRATCH_GLOBAL]; } catch (ignore) { /* an engine that refuses: the name is ours and harmless */ }
    };

    /**
     * Can a library keep a global by a getter and a setter? The loader keeps its own name on
     * window that way (releases after 0.29.1), so that a script assigning to the name neither
     * replaces the loader nor is stopped: it needs the engine to accept an accessor on its
     * global object, to read the bare name through it, and to call the setter, without
     * throwing, for an assignment made in a strict script.
     */
    const windowAccessor = function () {
        let sets = 0;

        try {
            Object.defineProperty(window, SCRATCH_GLOBAL, {
                get: function () { return 42; },
                set: function () { sets += 1; },
                enumerable: true,
                configurable: true
            });

            const described = Object.getOwnPropertyDescriptor(window, SCRATCH_GLOBAL);

            if (!described || typeof described.get !== "function" || typeof described.set !== "function") {
                return { status: NO, detail: "defined without throwing, but the engine holds it as a plain value" };
            }

            const bare = new Function("return " + SCRATCH_GLOBAL + ";")();

            new Function("\"use strict\"; window." + SCRATCH_GLOBAL + " = 1;")();
            window[SCRATCH_GLOBAL] = 2;

            if (bare !== 42 || window[SCRATCH_GLOBAL] !== 42) {
                return { status: PARTIAL, detail: "accepted, but reads " + String(window[SCRATCH_GLOBAL]) + " through window and " + String(bare) + " by the bare name" };
            }

            if (sets !== 2) { return { status: PARTIAL, detail: "accepted, but the setter ran " + sets + " time(s) for two assignments" }; }

            return { status: YES, detail: "accepted; the bare name reads through the getter; strict and plain assignments call the setter and do not throw" };
        } catch (e) {
            return { status: NO, detail: "threw: " + (e && e.message || e) };
        } finally {
            dropScratch();
        }
    };

    /**
     * The other way to keep a global, a value that is not writable, and why the loader gave
     * it up: in a strict script an assignment to it throws, even `name = name || fallback`.
     * That is the language, and this confirms the engine follows it. WARN when it does not.
     */
    const strictReadOnly = function () {
        let thrown = null;

        try {
            Object.defineProperty(window, SCRATCH_GLOBAL, { value: 42, writable: false, enumerable: true, configurable: true });

            try {
                new Function("\"use strict\"; window." + SCRATCH_GLOBAL + " = window." + SCRATCH_GLOBAL + " || 1;")();
            } catch (e) {
                thrown = e;
            }

            window[SCRATCH_GLOBAL] = 2;

            if (window[SCRATCH_GLOBAL] !== 42) { return { status: PARTIAL, detail: "a plain assignment changed a value that is not writable" }; }

            if (!thrown) { return { status: WARN, detail: "a strict assignment did not throw: this engine differs from the language here" }; }

            return { status: YES, detail: "a strict assignment throws " + (thrown.name || "an error") + ", a plain one is ignored: so a global is better kept by a getter and setter" };
        } catch (e) {
            return { status: NO, detail: "threw while defining it: " + (e && e.message || e) };
        } finally {
            dropScratch();
        }
    };

    /** What `document.currentScript` was while this file ran (see SCRIPT_AT_LOAD). */
    const scriptAtLoad = function () {
        if (SCRIPT_AT_LOAD === undefined) { return { status: NO, detail: "the document has no currentScript" }; }

        if (SCRIPT_AT_LOAD === null) { return { status: NO, detail: "null while this file ran, although a script element loaded it" }; }

        let src = "";

        try { src = String(SCRIPT_AT_LOAD.getAttribute("src") || ""); } catch (e) { src = "(unreadable: " + (e && e.message || e) + ")"; }

        if (src.indexOf("capabilities.js") < 0) { return { status: PARTIAL, detail: "an element, but not this file's: src " + (src || "(none)") }; }

        return { status: YES, detail: "this file's own script element while it ran: " + src };
    };

    const asyncSupport = function () {
        try {
            const make = new Function("return (async function () { return 1; })");

            return typeof make() === "function"
                ? { status: YES, detail: "async functions parse" }
                : { status: NO, detail: "not a function" };
        } catch (e) {
            return { status: NO, detail: "parse error" };
        }
    };

    const generators = function () {
        try {
            const make = new Function("return (function* () { yield 1; })");
            const gen = make();

            return typeof gen === "function" && typeof gen().next === "function"
                ? { status: YES, detail: "generators run" }
                : { status: PARTIAL, detail: "parsed, no iterator" };
        } catch (e) {
            return { status: NO, detail: "parse error" };
        }
    };

    const modernSyntax = function () {
        try {
            const test = new Function("var o = { a: { b: 2 } }; var x = null; return (o?.a?.b) === 2 && (x ?? 7) === 7");

            return test()
                ? { status: YES, detail: "optional chaining and nullish coalescing run" }
                : { status: PARTIAL, detail: "ran, unexpected result" };
        } catch (e) {
            return { status: NO, detail: "syntax not supported" };
        }
    };

    const dateNow = function () {
        return typeof Date.now === "function"
            ? { status: YES, detail: "Date.now() = " + Date.now() }
            : { status: NO, detail: "no Date.now" };
    };

    // ---- functional checks: storage / dom -----------------------------------------

    const cookie = function () {
        return typeof document.cookie === "string"
            ? { status: YES, detail: "document.cookie readable" }
            : { status: NO, detail: "no document.cookie" };
    };

    const webAnimations = function () {
        const node = document.createElement("div");

        return typeof node.animate === "function"
            ? { status: YES, detail: "Element.animate present" }
            : { status: NO, detail: "no Element.animate" };
    };

    const shadowDom = function () {
        const node = document.createElement("div");

        return typeof node.attachShadow === "function"
            ? { status: YES, detail: "attachShadow present" }
            : { status: NO, detail: "no attachShadow" };
    };

    // ---- functional checks: graphics / pixel path ---------------------------------

    const canvas2d = function () {
        return ctx2d() ? { status: YES, detail: "2d context ok" } : { status: NO, detail: "no 2d context" };
    };

    /** The pixel-write path: getImageData / putImageData. Absent here -> encode a PNG instead. */
    const canvasReadback = function () {
        const ctx = ctx2d();

        if (!ctx) { return { status: NO, detail: "no 2d context" }; }

        if (typeof ctx.getImageData !== "function" || typeof ctx.putImageData !== "function") {
            return { status: NO, detail: "getImageData/putImageData absent -- write pixels via a Blob PNG" };
        }

        try {
            ctx.getImageData(0, 0, 1, 1);

            return { status: YES, detail: "pixel readback ok" };
        } catch (e) {
            return { status: PARTIAL, detail: "methods exist but threw: " + (e && e.message || e) };
        }
    };

    /** ACEDOOM presents frames as Blob object URLs; toDataURL is a simpler route if present. */
    const canvasPng = function () {
        const canvas = makeCanvas();

        canvas.width = 4;
        canvas.height = 4;

        const ctx = canvas.getContext ? canvas.getContext("2d") : null;

        if (!ctx) { return { status: NO, detail: "no 2d context" }; }

        if (typeof canvas.toDataURL !== "function") { return { status: NO, detail: "no toDataURL" }; }

        let url = "";

        try {
            ctx.fillRect(0, 0, 2, 2);
            url = canvas.toDataURL("image/png");
        } catch (e) {
            return { status: NO, detail: "threw: " + (e && e.message || e) };
        }

        if (url.indexOf("data:image/png") === 0) { return { status: YES, detail: "PNG data URL, " + url.length + " chars" }; }

        return { status: PARTIAL, detail: "returned " + url.slice(0, 24) };
    };

    const canvasToBlob = function () {
        return typeof makeCanvas().toBlob === "function"
            ? { status: YES, detail: "toBlob present" }
            : { status: NO, detail: "no toBlob" };
    };

    const glContext = function (mode) {
        return function () {
            const canvas = makeCanvas();
            let ctx = null;

            try {
                ctx = canvas.getContext ? canvas.getContext(mode) : null;
            } catch (e) {
                return { status: NO, detail: "threw getting " + mode };
            }

            return ctx ? { status: YES, detail: mode + " context ok" } : { status: NO, detail: "no " + mode + " context" };
        };
    };

    const svgSupport = function () {
        if (typeof document.createElementNS !== "function") { return { status: NO, detail: "no createElementNS" }; }

        try {
            // slashes built from char codes so the linter's comment-stripper does not eat the line
            const svgNs = "http:" + String.fromCharCode(47, 47) + "www.w3.org/2000/svg";
            const node = document.createElementNS(svgNs, "path");

            return node
                ? { status: PARTIAL, detail: "elements create; Renoir re-tessellates on change -- never per frame" }
                : { status: NO, detail: "null element" };
        } catch (e) {
            return { status: NO, detail: "threw" };
        }
    };

    // ---- functional checks: media / crypto / bridge -------------------------------

    const audioElement = function () {
        if (typeof window.Audio !== "function") { return { status: NO, detail: "no Audio constructor" }; }

        try {
            const a = new Audio();

            return typeof a.play === "function"
                ? { status: PARTIAL, detail: "element + play() exist; no decoder in Cohtml (silent)" }
                : { status: NO, detail: "no play()" };
        } catch (e) {
            return { status: NO, detail: "threw" };
        }
    };

    const videoCodecs = function () {
        const v = document.createElement("video");

        if (!v || typeof v.canPlayType !== "function") { return { status: NO, detail: "no video element" }; }

        const mp4 = v.canPlayType("video/mp4") || "";
        const webm = v.canPlayType("video/webm") || "";

        if (!mp4 && !webm) { return { status: NO, detail: "canPlayType mp4/webm both empty (no demuxers)" }; }

        return { status: PARTIAL, detail: "mp4=" + (mp4 || "-") + " webm=" + (webm || "-") };
    };

    const engineTrigger = function () {
        const eng = window.engine;

        return eng && typeof eng.trigger === "function"
            ? { status: YES, detail: "engine.trigger present (FMOD / UI command bridge)" }
            : { status: NO, detail: "no engine.trigger (outside the game?)" };
    };

    /** Every telemetry model global the game has published on window (Model*), all names. */
    const modelGlobals = function () {
        let keys = [];

        try {
            keys = Object.keys(window).filter(function (k) { return k.indexOf("Model") === 0; });
        } catch (e) {
            return { status: WARN, detail: "cannot enumerate window" };
        }

        if (!keys.length) { return { status: WARN, detail: "no Model* globals (outside the game?)" }; }

        return { status: YES, detail: keys.length + ": " + keys.join(", ") };
    };

    /** A compact one-token preview of a field value, for the model inspector rows. */
    const previewValue = function (v) {
        const t = typeof v;

        if (v === null) { return "null"; }
        if (t === "number" || t === "boolean") { return String(v); }
        if (t === "string") { return "\"" + v.slice(0, 16) + "\""; }
        if (t === "object") { return Array.isArray(v) ? "[" + v.length + "]" : "{obj}"; }

        return t;
    };

    /**
     * Inspect one live telemetry model global by name: list its field names with a
     * current value each, so a dashboard can be built against the real schema. Absent
     * outside a session (WARN), populated in game (YES). This is the point of the
     * "Telemetry models (live)" category -- the field list lands in the log.
     */
    const inspectModel = function (path) {
        return function () {
            const model = resolve(path);
            let keys = [];
            let pairs = [];

            if (model === null || model === undefined) { return { status: WARN, detail: "absent (not in a session yet?)" }; }

            if (typeof model !== "object") { return { status: PARTIAL, detail: "not an object: typeof " + typeof model }; }

            try {
                keys = Object.keys(model);
            } catch (e) {
                return { status: WARN, detail: "cannot enumerate" };
            }

            if (!keys.length) { return { status: WARN, detail: "0 fields (not populated yet)" }; }

            pairs = keys.map(function (k) { return k + "=" + previewValue(model[k]); });

            return { status: YES, detail: keys.length + " fields -- " + pairs.join(", ") };
        };
    };

    // ---- active probes (deferred, timed, never hang) -------------------------------

    /** Fetch a local data: URI: proves fetch actually functions without any network. */
    const fetchDataProbe = function (setResult) {
        const fetchFn = window.fetch;

        if (typeof fetchFn !== "function") { setResult(NO, "no fetch"); return; }

        let settled = false;

        const finishProbe = function (status, detail) {
            if (settled) { return; }

            settled = true;
            setResult(status, detail);
        };

        const timer = window.setTimeout ? window.setTimeout(function () { finishProbe(WARN, "timed out (2s)"); }, 2000) : 0;
        const clear = function () { if (timer && window.clearTimeout) { window.clearTimeout(timer); } };

        try {
            fetchFn("data:text/plain,ok").then(function (res) {
                return res && typeof res.text === "function" ? res.text() : "";
            }).then(function (text) {
                clear();
                finishProbe(text === "ok" ? YES : PARTIAL, text === "ok" ? "data: URI fetched ok" : "resolved, body=" + String(text).slice(0, 12));
            }, function (err) {
                clear();
                finishProbe(NO, "rejected: " + (err && err.message || err));
            });
        } catch (e) {
            clear();
            finishProbe(NO, "threw: " + (e && e.message || e));
        }
    };

    /** Spin up a Blob-URL worker, double a number, read it back; always terminated. */
    const workerProbe = function (setResult) {
        const urlObj = window.URL;
        const hasBlob = typeof window.Blob === "function";
        const canUrl = urlObj && typeof urlObj.createObjectURL === "function";

        if (typeof window.Worker !== "function") { setResult(NO, "no Worker"); return; }

        if (!hasBlob || !canUrl) { setResult(PARTIAL, "Worker exists; no Blob URL to load one from"); return; }

        let settled = false;
        let worker = null;
        let url = "";

        const finishProbe = function (status, detail) {
            if (settled) { return; }

            settled = true;

            if (worker && typeof worker.terminate === "function") { worker.terminate(); }

            if (url && typeof urlObj.revokeObjectURL === "function") { urlObj.revokeObjectURL(url); }

            setResult(status, detail);
        };

        const timer = window.setTimeout ? window.setTimeout(function () { finishProbe(WARN, "no reply in 600ms"); }, 600) : 0;
        const clear = function () { if (timer && window.clearTimeout) { window.clearTimeout(timer); } };

        try {
            const src = "onmessage = function (e) { postMessage(e.data * 2); };";
            const blob = new Blob([src], { type: "text/javascript" });

            url = urlObj.createObjectURL(blob);
            worker = new Worker(url);

            worker.onmessage = function (e) {
                clear();
                finishProbe(e.data === 42 ? YES : PARTIAL, "round-trip ok, got " + e.data);
            };

            worker.onerror = function (err) {
                clear();
                finishProbe(NO, "worker error: " + (err && err.message || "?"));
            };

            worker.postMessage(21);
        } catch (e) {
            clear();
            finishProbe(NO, "threw: " + (e && e.message || e));
        }
    };

    /**
     * Actually open a WebSocket to a loopback port. This upgrades "the constructor
     * exists" to "the socket stack initiates a real TCP connection", without touching
     * any external service. Nothing listens on the port, so we expect a fast refuse
     * (error / close) -- still proof the stack is live. An `open` would need a listener;
     * a full round-trip needs a real endpoint (a local relay you run), a separate step.
     */
    const socketConnectProbe = function (setResult) {
        if (typeof window.WebSocket !== "function") { setResult(NO, "no WebSocket"); return; }

        let settled = false;
        let socket = null;

        const finishProbe = function (status, detail) {
            if (settled) { return; }

            settled = true;

            if (socket && typeof socket.close === "function") {
                try { socket.close(); } catch (e) { log("socket close threw: " + (e && e.message || e)); }
            }

            setResult(status, detail);
        };

        const timer = window.setTimeout ? window.setTimeout(function () { finishProbe(WARN, "no open, close or error in 3s (inconclusive)"); }, 3000) : 0;
        const clear = function () { if (timer && window.clearTimeout) { window.clearTimeout(timer); } };

        try {
            // slashes from char codes so the linter's comment-stripper does not eat the line
            const url = "ws:" + String.fromCharCode(47, 47) + "127.0.0.1:47800";

            socket = new WebSocket(url);

            socket.onopen = function () {
                clear();
                finishProbe(YES, "connected -- something is listening on 127.0.0.1:47800");
            };

            socket.onerror = function () {
                clear();
                finishProbe(PARTIAL, "stack live: TCP attempted, refused (no listener) -- a real endpoint is the next step");
            };

            socket.onclose = function (e) {
                clear();
                finishProbe(PARTIAL, "stack live: socket closed" + (e && typeof e.code === "number" ? " (code " + e.code + ")" : "") + " -- needs a real endpoint");
            };
        } catch (e) {
            clear();
            finishProbe(NO, "threw: " + (e && e.message || e));
        }
    };

    /**
     * The other half of the network question: an XHR to a real TCP address. XHR to
     * `coui://` is proven (the stock UI loads templates that way), but that is the
     * resource-request callback, not a socket. This goes to the same loopback port
     * `tools/ws_echo.py` listens on, which answers plain HTTP with a 200 as well as
     * doing WebSocket handshakes -- so the listener's terminal says whether the request
     * ever left the page, exactly as it does for the socket probe.
     */
    const xhrConnectProbe = function (setResult) {
        const XHR = window.XMLHttpRequest;

        if (typeof XHR !== "function") { setResult(NO, "no XMLHttpRequest"); return; }

        let settled = false;
        let req = null;

        const finishProbe = function (status, detail) {
            if (settled) { return; }

            settled = true;

            if (req && typeof req.abort === "function") {
                try { req.abort(); } catch (e) { log("xhr abort threw: " + (e && e.message || e)); }
            }

            setResult(status, detail);
        };

        const timer = window.setTimeout ? window.setTimeout(function () { finishProbe(WARN, "no response in 3s (inconclusive)"); }, 3000) : 0;
        const clear = function () { if (timer && window.clearTimeout) { window.clearTimeout(timer); } };

        try {
            // slashes from char codes so the linter's comment-stripper does not eat the line
            const url = "http:" + String.fromCharCode(47, 47) + "127.0.0.1:47800/probe";

            req = new XHR();
            req.open("GET", url, true);

            // An onload alone proves nothing: Cohtml routes EVERY url through the host
            // resource-request callback, so a miss there calls back with a 404 that
            // looks exactly like a real HTTP reply. Only a 200 carrying the listener's
            // own marker proves the request actually reached the network.
            req.onload = function () {
                const body = String(req.responseText || "");
                const fromListener = body.indexOf("ws_echo") >= 0;
                const detail = fromListener
                    ? "200 from the listener -- a network XHR really works"
                    : "status " + req.status + ", " + body.length + " chars, not the listener -- the host resource manager answered; the request never reached the network";

                clear();
                finishProbe(fromListener && req.status === 200 ? YES : NO, detail);
            };

            req.onerror = function () {
                clear();
                finishProbe(PARTIAL, "error event -- check the listener terminal: a logged request means it left the page");
            };

            req.send(null);
        } catch (e) {
            clear();
            finishProbe(NO, "threw: " + (e && e.message || e));
        }
    };

    // ---- controls, requests and menu actions ---------------------------------------

    /**
     * What an app needs to know before it presses one of the game's own controls from code,
     * asks the game a question, or lets a pad drive its panel (loader survey of other
     * authors' apps, 2026-12-20: thirteen request helpers, four ways to press, three ways to
     * take menu actions, each built by hand).
     */
    const STOCK_BUTTON_TAG = "ks-btnbasic";
    const PRESS_SETTLE_MS = 400;
    const ENTER_EVENT = "sn:enter-down";
    const ACTION_EVENT = "UIExInputsAction";
    const UI_ACTION_EVENT = "ui.action";
    /** A made-up action no page of the game's knows: its own listeners look at the detail and let it pass. */
    const PROBE_ACTION = "capabilitiesprobe";
    const NAV_SECTION = "capabilitiesprobe";
    const NAV_ITEMS = 3;
    const NAV_EVENT_PREFIX = "sn:";
    const ACTION_PREFIX = "InputAction_UI_";
    const REQUEST_NAME = "SettingsRequestVideoPresetList";
    const RESPONSE_NAME = "SettingsResponseVideoPresetList";
    const REQUEST_WAIT_MS = 3000;
    const REQUEST_SECOND_MS = 500;
    const TURN_POLL_MS = 200;
    const TURN_WAIT_MS = 8000;
    const NO_SUCH_EVENT = "CapabilitiesProbeNoSuchEvent";

    const clickMethodCheck = function () {
        const proto = window.HTMLElement && window.HTMLElement.prototype;

        if (!proto) { return { status: NO, detail: "no HTMLElement" }; }

        return typeof proto.click === "function"
            ? { status: YES, detail: "elements have click()" }
            : { status: NO, detail: "elements have no click(): send a click event instead" };
    };

    const mouseEventCheck = function () {
        try {
            const made = new MouseEvent("click", { bubbles: true, cancelable: true });

            return made.type === "click" && made.bubbles === true
                ? { status: YES, detail: "new MouseEvent(\"click\", { bubbles: true }) makes a bubbling click" }
                : { status: PARTIAL, detail: "made, but type " + made.type + ", bubbles " + made.bubbles };
        } catch (e) {
            return { status: NO, detail: "threw: " + (e && e.message || e) };
        }
    };

    /** Take a node off the page; a component whose own tidying throws is reported, not passed on. */
    const removeNode = function (node) {
        try {
            if (node && node.parentNode) { node.parentNode.removeChild(node); }
        } catch (e) {
            log("removing a probe's element threw: " + (e && e.message || e));
        }
    };

    /** Stock buttons a press probe has on the page, each with the timer that will press it: detach takes them away. */
    const pressing = [];

    const stopPressing = function () {
        pressing.splice(0).forEach(function (fixture) {
            window.clearTimeout(fixture.timer);
            removeNode(fixture.button);
        });
    };

    /**
     * Does a press sent from code reach a stock button? One of the game's own buttons is made,
     * left off screen, pressed three ways -- a click event, the event the game's pad confirm
     * sends, and click() -- and taken away again.
     *
     * The game's button plays a sound when pressed (`ksUI.Audio`; the object the stock script
     * calls it on is `window.ksUI`), and this runs at every HUD load while developer apps are
     * on, so that call is replaced for the moment of each press. If it cannot be replaced the
     * button is not pressed at all: a probe must not be heard.
     *
     * No way pressing it is "inconclusive", not "no": the button may not have wired itself up
     * in the time it was given, which a busy page load can do.
     */
    const stockPressProbe = function (setResult) {
        const made = window.customElements && typeof window.customElements.get === "function" ? window.customElements.get(STOCK_BUTTON_TAG) : null;

        if (!made) { setResult(WARN, "no " + STOCK_BUTTON_TAG + " on this page: not one of the game's pages"); return; }

        const fixture = { button: null, timer: 0 };
        let presses = 0;
        let unheard = true;
        const quietly = function (press) {
            const ui = window.ksUI;
            const sound = ui && typeof ui.Audio === "function" ? ui.Audio : null;
            const quiet = function () { return undefined; };
            const before = presses;

            if (sound) {
                ui.Audio = quiet;

                if (ui.Audio !== quiet) { unheard = false; return "not pressed"; }
            }

            try {
                press();
            } catch (e) {
                return "threw " + (e && e.message || e);
            } finally {
                if (sound) { ui.Audio = sound; }
            }

            return presses > before ? "pressed" : "nothing";
        };

        try {
            fixture.button = document.createElement(STOCK_BUTTON_TAG);
            fixture.button.style.position = "absolute";
            fixture.button.style.left = "-999rem";
            fixture.button.onPressed = function () { presses += 1; };
            document.body.appendChild(fixture.button);
        } catch (e) {
            removeNode(fixture.button);
            setResult(NO, "could not make a " + STOCK_BUTTON_TAG + ": " + (e && e.message || e));

            return;
        }

        pressing.push(fixture);
        // the game's components wire themselves up a moment after they are put on the page
        fixture.timer = window.setTimeout(function () {
            const button = fixture.button;
            let status = NO;
            let detail = "";

            if (pressing.indexOf(fixture) >= 0) { pressing.splice(pressing.indexOf(fixture), 1); }

            try {
                const byClickEvent = quietly(function () { button.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
                const byEnter = quietly(function () { button.dispatchEvent(new CustomEvent(ENTER_EVENT, { bubbles: true })); });
                const byMethod = typeof button.click === "function" ? quietly(function () { button.click(); }) : "no click()";
                // the loader's own call for this, where the loader has it
                const loaderPress = ACEUIAppLoader.dom && typeof ACEUIAppLoader.dom.press === "function" ? ACEUIAppLoader.dom.press : null;
                const byLoader = loaderPress ? quietly(function () {
                    if (loaderPress(button) !== true) { throw new Error("it answered false"); }
                }) : "not in this loader";
                const some = byEnter === "pressed" || byMethod === "pressed";

                detail = "click event: " + byClickEvent + "; " + ENTER_EVENT + " event: " + byEnter + "; click(): " + byMethod + "; dom.press: " + byLoader;

                if (!unheard) {
                    status = WARN;
                    detail = "the button's sound could not be kept quiet, so it was not pressed (" + detail + ")";
                } else if (byClickEvent === "pressed") {
                    // the loader's call sends that same event: one that pressed nothing where the event did is worth a look
                    status = loaderPress && byLoader !== "pressed" ? PARTIAL : YES;
                } else if (some) {
                    status = PARTIAL;
                } else {
                    status = WARN;
                    detail += " (inconclusive: it may not have been ready " + PRESS_SETTLE_MS + " ms after it was made; re-run)";
                }
            } catch (e) {
                status = NO;
                detail = "threw: " + (e && e.message || e);
            }

            removeNode(button);
            setResult(status, detail);
        }, PRESS_SETTLE_MS);
    };

    /**
     * Menu actions: what the game sends a page when the player uses the menu controls of a
     * pad, a wheel or the keyboard. Counters, like the pointer rows: they fill from the moment
     * the probe attaches and are read on Re-run. Press the arrows, confirm and back, hold one
     * of them down for a second, then re-run. The first time each combination of action,
     * payload and number is seen it goes to the log.
     */
    const ACTION_VALUES_KEPT = 12;
    const ACTION_KINDS_LOGGED = 40;
    const ACTION_GAPS_KEPT = 50;

    const actions = {
        listening: false,   // whether the engine's event is being heard at all
        total: 0,
        names: {},          // short name -> count
        payloads: [],       // the first action_payload values seen, as text, in the order first seen
        numbers: [],        // the first action_number values seen, as text
        more: false,        // more different values came than are kept
        fields: [],         // the event object's own field names, from the first event
        kinds: {},          // "name/payload/number" -> { count, lastAt, gaps: [ms, ...] }: one kind of event
        kindCount: 0,
        uiTotal: 0,
        uiNames: {}         // the stock page's own "ui.action" window event: detail -> count
    };

    const resetActions = function () {
        actions.listening = false;
        actions.total = 0;
        actions.names = {};
        actions.payloads = [];
        actions.numbers = [];
        actions.more = false;
        actions.fields = [];
        actions.kinds = {};
        actions.kindCount = 0;
        actions.uiTotal = 0;
        actions.uiNames = {};
    };

    const shortAction = function (name) {
        const text = String(name);

        return text.indexOf(ACTION_PREFIX) === 0 ? text.slice(ACTION_PREFIX.length) : text;
    };

    /** Note a value among the first few different ones seen; past that, only that there were more. */
    const noteValue = function (list, value) {
        const text = String(value);

        if (list.indexOf(text) >= 0) { return; }

        if (list.length >= ACTION_VALUES_KEPT) { actions.more = true; return; }

        list.push(text);
    };

    const onAction = function (e) {
        const name = shortAction(e && e.action);
        const payload = e ? e.action_payload : undefined;
        const number = e ? e.action_number : undefined;
        const at = Date.now();
        const key = name + "/" + String(payload) + "/" + String(number);

        if (silence.on) { silence.heard[name] = (silence.heard[name] || 0) + 1; }

        actions.total += 1;
        actions.names[name] = (actions.names[name] || 0) + 1;
        noteValue(actions.payloads, payload);
        noteValue(actions.numbers, number);

        if (!actions.fields.length && e && typeof e === "object") { actions.fields = Object.keys(e); }

        let kind = actions.kinds[key];

        if (!kind) {
            // a value that is different every time (a counter) would make every event a new kind: only so many are followed
            if (actions.kindCount >= ACTION_KINDS_LOGGED) { actions.more = true; return; }

            kind = actions.kinds[key] = { count: 0, lastAt: 0, gaps: [] };
            actions.kindCount += 1;
            log("menu action " + name + " (payload " + String(payload) + ", number " + String(number) + ") on " + ACEUIAppLoader.page);
        }

        // the gap to the one before of the very same kind: a press and its release, if the game sends both, are two kinds
        if (kind.count > 0 && kind.gaps.length < ACTION_GAPS_KEPT) { kind.gaps.push(at - kind.lastAt); }

        kind.count += 1;
        kind.lastAt = at;
    };

    const onUiAction = function (e) {
        const name = String(e && e.detail);

        // the probe's own made-up action (see listenerOrderCheck) is not one of the game's
        if (name === PROBE_ACTION) { return; }

        if (silence.on) { silence.page[name] = (silence.page[name] || 0) + 1; }

        actions.uiTotal += 1;
        actions.uiNames[name] = (actions.uiNames[name] || 0) + 1;
    };

    const counted = function (counts) {
        return Object.keys(counts).map(function (name) { return name + " " + counts[name]; }).join(", ");
    };

    /**
     * Listen for the game's menu actions: the engine's event, and the window event the stock
     * page makes of it. The window listener goes in the panel's bag with the rest; the engine's
     * is not a DOM listener, so its handle is kept on the panel's state for detach.
     */
    const watchActions = function (state) {
        const bridge = window.engine;

        resetActions();
        state.bag.on(window, UI_ACTION_EVENT, onUiAction);
        state.actionsHandle = null;

        if (!bridge || typeof bridge.on !== "function") { return; }

        try {
            state.actionsHandle = bridge.on(ACTION_EVENT, onAction);
            actions.listening = true;
        } catch (e) {
            log("cannot listen for " + ACTION_EVENT + ": " + (e && e.message || e));
        }
    };

    const unwatchActions = function (state) {
        const handle = state.actionsHandle;

        state.actionsHandle = null;
        actions.listening = false;

        if (handle && typeof handle.clear === "function") {
            try { handle.clear(); } catch (e) { log("clearing the " + ACTION_EVENT + " listener threw: " + (e && e.message || e)); }
        }
    };

    const actionsCheck = function () {
        if (!window.engine || typeof window.engine.on !== "function") { return { status: NO, detail: "no engine to hear them from" }; }

        if (!actions.listening) { return { status: WARN, detail: "not listening: the engine was not there when the probe attached, or refused the listener" }; }

        if (!actions.total) {
            return { status: WARN, detail: "none yet on " + ACEUIAppLoader.page + ": use the pad's or the keyboard's menu controls (arrows, confirm, back), then re-run" };
        }

        return { status: YES, detail: actions.total + " on " + ACEUIAppLoader.page + ": " + counted(actions.names)
            + "; payload values " + actions.payloads.join(", ")
            + "; number values " + actions.numbers.join(", ")
            + (actions.more ? " (and more: not all are kept)" : "")
            + "; fields " + actions.fields.join("/") };
    };

    /**
     * How one kind of event repeats: the same action with the same payload and number, so a
     * press and its release (if the game sends both) are not taken for a repeat. The kind seen
     * most often is the one reported, with how many gaps were measured, the shortest and the
     * middle one: a held control that repeats shows as many gaps close to one another.
     */
    const repeatCheck = function () {
        let busiest = "";

        Object.keys(actions.kinds).forEach(function (key) {
            if (!busiest || actions.kinds[key].count > actions.kinds[busiest].count) { busiest = key; }
        });

        if (!busiest || !actions.kinds[busiest].gaps.length) {
            return { status: WARN, detail: "no action seen twice yet: hold an arrow down for a second, then re-run" };
        }

        const gaps = actions.kinds[busiest].gaps.slice().sort(function (a, b) { return a - b; });

        return { status: YES, detail: busiest + " (action/payload/number) seen " + actions.kinds[busiest].count + " times: "
            + gaps.length + " gap(s), shortest " + gaps[0] + " ms, middle " + gaps[Math.floor(gaps.length / 2)] + " ms" };
    };

    const uiActionCheck = function () {
        if (!actions.uiTotal) {
            return { status: WARN, detail: "no \"" + UI_ACTION_EVENT + "\" window event yet: the stock page sends one per menu action while its navigation is on" };
        }

        return { status: YES, detail: actions.uiTotal + ": " + counted(actions.uiNames) };
    };

    /** The switch the stock navigation looks at before it moves, and its pause and resume. */
    const stockNavigationCheck = function () {
        const ui = window.ksUI;
        const nav = window.SpatialNavigation;

        if (!ui) { return { status: NO, detail: "no ksUI on this page" }; }

        // the probe's own look at the switch is not one of the game's (see the silence test, which counts those)
        silence.own = true;

        const active = ui.spatialNavigationActive;

        silence.own = false;

        return { status: typeof active === "boolean" ? YES : PARTIAL,
            detail: "ksUI.spatialNavigationActive is " + String(active)
                + "; body class spatialnav " + (document.body && document.body.classList.contains("spatialnav") ? "on" : "off")
                + "; SpatialNavigation " + (nav ? "pause " + typeof nav.pause + ", resume " + typeof nav.resume + ", move " + typeof nav.move : "not on window") };
    };

    /**
     * What the game's notification panel offers a script: whether it can be handed a message
     * directly (so that nothing need go through `engine.trigger`, which sends a message to the
     * game itself when no listener on the page takes it), and the player's own filter. A read
     * only: nothing is shown.
     */
    const notificationPanelCheck = function () {
        let panel = null;

        try { panel = document.querySelector("ks-notificationpanel"); } catch (e) { return { status: NO, detail: "looking threw: " + (e && e.message || e) }; }

        if (!panel) { return { status: NO, detail: "no <ks-notificationpanel> on " + ACEUIAppLoader.page }; }

        const config = panel.Config;
        const list = panel.listNotifications;
        const detail = "handleMessage " + typeof panel.handleMessage + ", addNotification " + typeof panel.addNotification
            + "; the player's lowest priority shown: " + String(config && config.min_priority)
            + "; its list " + (list && list.nodeType === 1 ? "holds " + list.children.length + " now" : "is not there yet");

        return { status: typeof panel.handleMessage === "function" && list && list.nodeType === 1 ? YES : PARTIAL, detail: detail };
    };

    /**
     * The game's own HUD widgets, as something a script could switch (the app drawer listing them
     * beside the apps, 2026-12-25). Read from the game's script (0.10.2): the ten widgets its
     * Settings offers a switch for each have an element with a fixed id on the HUD, a `visible`
     * property that puts the class `hidden` on it, `storeSettings()` that writes its record into
     * the HUD's layout, and for the track map a `loadFromStorage()` that reads its three states.
     * This says what of that is there on this HUD. A read only.
     */
    const GAME_WIDGETS = [
        { id: "damage", label: "lblHudDamageWidget" }, { id: "delta", label: "lblHudDelta" }, { id: "laptime", label: "lblHudLaptime" },
        { id: "radar", label: "lblHudRadar" }, { id: "sessionbanner", label: "lblHudSessionBanner" }, { id: "speedoradial", label: "lblHudSpeedometer" },
        { id: "trackmap", label: "lblHudTrackMap" }, { id: "minimap", label: "lblHudMiniMap" }, { id: "tyres", label: "lblHudTyresWidget" },
        { id: "chat", label: "lblHudChatWidget" }
    ];
    const GAME_WIDGET_STORE_PREFIX = "hud_";
    const GAME_WIDGET_HIDDEN = "hidden";

    /** The game's HUD element and its layout record, or nulls. */
    const gameHud = function () {
        const hud = window.HUD;
        const data = hud && hud.StoredData;
        const layout = data && data.layouts ? data.layouts[hud.currentLayout] : null;

        return { hud: hud || null, elements: layout && layout.elements ? layout.elements : null };
    };

    const gameWidgetsCheck = function () {
        const found = gameHud();

        if (!found.hud) { return { status: NO, detail: "no HUD on " + ACEUIAppLoader.page + " (window.HUD is not there)" }; }

        const bridge = window.engine;
        const said = [];
        let whole = 0;

        GAME_WIDGETS.forEach(function (widget) {
            const node = document.getElementById(widget.id);
            const record = found.elements ? found.elements[GAME_WIDGET_STORE_PREFIX + widget.id] : null;

            // not there now is not "never": the game makes some only at times (chat in multiplayer, the free roam
            // timer during an activity), and the radar takes itself off the page when it starts switched off
            if (!node) {
                said.push(widget.id + ": not there now, record " + (record && record.settings ? "visible " + String(record.settings.visible) : "none"));

                return;
            }

            const settings = node.settings;
            let name = "";

            try { name = bridge && typeof bridge.translate === "function" ? String(bridge.translate(widget.label)) : ""; } catch (e) { name = ""; }

            if (typeof node.visible === "boolean" && typeof node.storeSettings === "function") { whole += 1; }

            said.push(widget.id + ": <" + String(node.tagName).toLowerCase() + "> \"" + name + "\", visible " + String(node.visible)
                + (settings && settings.mode ? ", mode " + String(settings.mode) : "")
                + ", class hidden " + (node.classList.contains(GAME_WIDGET_HIDDEN) ? "on" : "off")
                + ", storeSettings " + typeof node.storeSettings
                + (typeof node.loadFromStorage === "function" ? ", loadFromStorage function" : "")
                + ", record " + (record ? (record.settings ? "visible " + String(record.settings.visible) + (record.settings.mode ? " mode " + String(record.settings.mode) : "") : "without settings") : "none"));
        });

        return { status: whole > 0 ? (whole === said.filter(function (line) { return line.indexOf(": not there now") < 0; }).length ? YES : PARTIAL) : NO,
            detail: "storage " + String(found.hud.storageKey) + ", layout " + String(found.hud.currentLayout) + ", elementModified " + typeof found.hud.elementModified
                + "; " + said.join("; ") };
    };

    /**
     * The list of HUD apps the game's own Settings offers a switch for, read from the game and not
     * written out by hand (2026-12-28): the drawer lists them from a list of its own, which would
     * miss one the game adds. The Settings page is a component of the game's script, which is
     * loaded on every page: one is made, never put on the page, and its markup is read for the
     * rows that carry `data-widget`: the id, which HUD each is for (the row's classes), the text
     * id of its name, and whether it has more than on and off. Compared with the drawer's own.
     * A read only: the component is never attached, so it never starts.
     */
    const SETTINGS_HUD_TAG = "ks-page-settings-gameplay-hud";
    const SETTINGS_ROW = new RegExp("<ks-slider([^>]*)data-widget=\\\\?\"([^\"\\\\]+)\\\\?\"([^>]*)>\\s*<div[^>]*data-l10n-id=\\\\?\"([^\"\\\\]+)", "g");

    const settingsListCheck = function (make) {
        let page = null;

        try {
            page = (make || function () { return document.createElement(SETTINGS_HUD_TAG); })();
        } catch (e) {
            return { status: NO, detail: "making the game's Settings component threw: " + (e && e.message || e) };
        }

        const markup = page ? page.template : undefined;

        if (typeof markup !== "string" || !markup) {
            return { status: NO, detail: "the game's Settings component has no markup to read here (template is " + typeof markup + ")" };
        }

        const found = [];
        let row = SETTINGS_ROW.exec(markup);

        while (row) {
            const attrs = row[1] + " " + row[3];

            found.push(row[2] + " (" + ["racing", "freeroam"].filter(function (hud) { return new RegExp("class=\\\\?\"[^\"]*\\b" + hud + "\\b").test(attrs); }).join("+")
                + ", " + row[4] + (attrs.indexOf("optionFull") >= 0 ? ", three states" : "") + ")");
            row = SETTINGS_ROW.exec(markup);
        }

        SETTINGS_ROW.lastIndex = 0;

        const drawer = ACEUIAppLoader.drawer;
        const ours = drawer && Array.isArray(drawer.GAME_APPS) ? drawer.GAME_APPS.map(function (app) {
            return GAME_WIDGET_STORE_PREFIX + app.id + " (" + app.huds.join("+") + ", " + app.label + (app.map ? ", three states" : "") + ")";
        }) : null;
        const same = ours && ours.slice().sort().join(" | ") === found.slice().sort().join(" | ");

        return { status: found.length ? (ours === null || same ? YES : PARTIAL) : NO,
            detail: found.length + " row(s) in the game's Settings: " + found.join("; ")
                + (ours === null ? "" : (same ? "; the drawer's own list is the same" : "; THE DRAWER'S OWN LIST DIFFERS: " + ours.join("; "))) };
    };

    /**
     * One of the game's widgets switched off and on again by its own `visible` property: whether
     * the property takes, the class follows, and the engine then draws it hidden. What is drawn is
     * read a moment after each switch, not at once: a read does not make this engine lay the page
     * out again (in game, 2026-12-26: read in the same moment, a widget just hidden still read as
     * drawn). So the widget is hidden, or shown, for GAME_WIDGET_SETTLE_MS. Nothing is stored:
     * `storeSettings` is not called, and the widget is left as it was found.
     */
    const GAME_WIDGET_SETTLE_MS = 150;
    const gameWidgetSwitch = { busy: false };

    const gameWidgetSwitchProbe = function (setResult) {
        let node = null;

        // a widget whose own property throws when read is said, not left to stop the rows after this one
        try {
            node = GAME_WIDGETS.map(function (widget) { return document.getElementById(widget.id); })
                .filter(function (found) { return found && typeof found.visible === "boolean" && typeof found.loadFromStorage !== "function"; })[0];
        } catch (e) {
            setResult(NO, "looking for a widget threw: " + (e && e.message || e));

            return;
        }

        if (!node) { setResult(NO, "no game widget with a visible property on " + ACEUIAppLoader.page); return; }

        if (gameWidgetSwitch.busy) { setResult(WARN, "the run before is still waiting: re-run in a moment"); return; }

        const was = node.visible;
        const look = function () {
            let drawn = "?";

            try { drawn = window.getComputedStyle(node).visibility; } catch (e) { drawn = "unreadable"; }

            return "visible " + String(node.visible) + ", class hidden " + (node.classList.contains(GAME_WIDGET_HIDDEN) ? "on" : "off") + ", drawn " + drawn;
        };
        const before = look();

        // whatever happens on the way, the widget ends as it was found and the row is free again
        const end = function (status, detail) {
            try { node.visible = was; } catch (e) { detail += "; putting it back threw: " + (e && e.message || e); }

            gameWidgetSwitch.busy = false;
            setResult(status, detail + "; left with visible " + String(node.visible));
        };
        const step = function (what, fn) {
            return function () {
                try { fn(); } catch (e) { end(NO, String(node.id) + ": " + what + " threw: " + (e && e.message || e)); }
            };
        };

        gameWidgetSwitch.busy = true;
        step("switching it off", function () {
            node.visible = false;
            window.setTimeout(step("switching it on", function () {
                const off = look();

                node.visible = true;
                window.setTimeout(step("reading it", function () {
                    const on = look();
                    const took = off.indexOf("visible false, class hidden on") === 0 && on.indexOf("visible true, class hidden off") === 0;
                    const drawn = off.indexOf("drawn hidden") > 0 && on.indexOf("drawn visible") > 0;

                    end(took ? (drawn ? YES : PARTIAL) : NO,
                        String(node.id) + ": was " + before + "; off for " + GAME_WIDGET_SETTLE_MS + " ms: " + off + "; on for " + GAME_WIDGET_SETTLE_MS + " ms: " + on);
                }), GAME_WIDGET_SETTLE_MS);
            }), GAME_WIDGET_SETTLE_MS);
        })();
    };

    /**
     * Whether a stylesheet can restyle something drawn with inline styles, as the app drawer is
     * (its parts have names for exactly that, 2026-12-26). Five parts, each 10px wide inline, and
     * a rule of this app's stylesheet asking for another width: with `!important` on a class, on
     * a class and an attribute, on a child of a parent, without `!important` (the inline value
     * should hold), and the attribute changed afterwards (the rule for its new value should then
     * apply). Read a moment after each step: a read does not make this engine lay out again.
     */
    const RULE_SETTLE_MS = 150;
    const RULE_INLINE_PX = 10;
    const RULE_PARTS = [
        { key: "important", cls: "cp-rule-important", says: "!important on a class", want: 20 },
        { key: "attr", cls: "cp-rule-attr", on: "true", says: "!important on a class and an attribute", want: 30 },
        { key: "child", cls: "cp-rule-child", says: "!important on a child of its parent", want: 40 },
        { key: "plain", cls: "cp-rule-plain", says: "no !important", want: RULE_INLINE_PX }
    ];
    const RULE_CHANGED_PX = 35;
    const ruleProbe = { busy: false };

    const ruleOverInlineProbe = function (setResult) {
        if (ruleProbe.busy) { setResult(WARN, "the run before is still waiting: re-run in a moment"); return; }

        const box = document.createElement("div");
        const nodes = {};
        const width = function (node) {
            let computed = NaN;

            try { computed = parseFloat(window.getComputedStyle(node).width); } catch (e) { computed = NaN; }

            return isFinite(computed) ? Math.round(computed) : node.offsetWidth;
        };
        const end = function (status, detail) {
            if (box.parentNode) { box.parentNode.removeChild(box); }

            ruleProbe.busy = false;
            setResult(status, detail);
        };
        const step = function (fn) {
            return function () {
                try { fn(); } catch (e) { end(NO, "threw: " + (e && e.message || e)); }
            };
        };

        // off the screen's flow and not seen: only its parts' widths are read
        box.className = "cp-rule-probe";
        box.style.position = "absolute";
        box.style.visibility = "hidden";
        box.style.width = "100px";
        RULE_PARTS.forEach(function (part) {
            const node = document.createElement("div");

            node.className = part.cls;
            node.style.width = RULE_INLINE_PX + "px";
            node.style.height = "1px";

            if (part.on) { node.setAttribute("data-on", part.on); }

            nodes[part.key] = node;
            box.appendChild(node);
        });
        document.body.appendChild(box);
        ruleProbe.busy = true;
        window.setTimeout(step(function () {
            const said = [];
            let right = 0;

            RULE_PARTS.forEach(function (part) {
                const got = width(nodes[part.key]);

                if (got === part.want) { right += 1; }

                said.push(part.says + ": " + got + "px (a browser gives " + part.want + ")");
            });
            nodes.attr.setAttribute("data-on", "false");
            window.setTimeout(step(function () {
                const got = width(nodes.attr);

                if (got === RULE_CHANGED_PX) { right += 1; }

                said.push("the attribute changed afterwards: " + got + "px (a browser gives " + RULE_CHANGED_PX + ")");
                end(right === RULE_PARTS.length + 1 ? YES : (right > 0 ? PARTIAL : NO), "each part is " + RULE_INLINE_PX + "px wide inline; " + said.join("; "));
            }), RULE_SETTLE_MS);
        }), RULE_SETTLE_MS);
    };

    /**
     * How long scripts take to arrive, loaded the four ways a loader could load them (2026-12-27:
     * 25 apps took 5.2 s on the HUD, one after another, and the time did not follow their size).
     * Eight tiny scripts each way, from a fixture that is in no package (dev/loadtest, copied by hand
     * to LOADTEST_BASE; without it the row says so):
     *   a  one after another, each waited for, as the loader does today
     *   b  all added at once
     *   c  all added at once with `async = false`, which in a browser keeps their order
     *   d  their text asked for at once, then run in order as inline scripts with a sourceURL
     * For each: how long, over how many of this page's frames, and the order they ran in. For d also
     * what a script then sees of itself and what an error in one is called. Then the first one again,
     * to see whether a file asked for twice comes quicker.
     */
    const LOADTEST_BASE = "ACEUIAppLoader/zz-loadtest/";
    const LOADTEST_COUNT = 8;
    /** The line that gives an inline script a name, as the engine reads it. In two pieces: the two strokes together read as a comment to our own checks. */
    const LOADTEST_SOURCE = "\n/" + "/# sourceURL=";
    const LOADTEST_TIMEOUT_MS = 8000;
    const loadTest = { busy: false, frames: 0, longest: 0, last: 0 };

    const loadTestIo = function () {
        return {
            script: function (url, ordered, done) {
                const script = document.createElement("script");

                if (ordered) { script.async = false; }

                script.onload = function () { done(true); };
                script.onerror = function () { done(false); };
                script.src = url;
                document.body.appendChild(script);
            },
            text: function (url, done) {
                const xhr = new XMLHttpRequest();

                xhr.onload = function () { done(typeof xhr.responseText === "string" && xhr.responseText ? xhr.responseText : null); };
                xhr.onerror = function () { done(null); };
                xhr.open("GET", url, true);
                xhr.send();
            },
            inline: function (code) {
                const script = document.createElement("script");

                script.textContent = code;
                document.body.appendChild(script);
                script.remove();
            }
        };
    };

    const loadTestProbe = function (setResult, given) {
        if (loadTest.busy) { setResult(WARN, "the run before is still waiting: re-run in a moment"); return; }

        const io = given || loadTestIo();
        const names = function (group) {
            const out = [];

            for (let i = 1; i <= LOADTEST_COUNT; i += 1) { out.push(group + i); }

            return out;
        };
        const ran = function () { return Array.isArray(window.__loadtest) ? window.__loadtest : []; };
        const said = [];
        let timer = 0;
        let over = false;
        const end = function (status, detail) {
            if (over) { return; }

            over = true;
            window.clearTimeout(timer);
            loadTest.busy = false;
            setResult(status, detail);
        };
        // one way of loading: `start(names, each, all)` adds them, `each(ok)` is told of every one, the phase ends with the last
        const phase = function (label, group, start, then) {
            const wanted = names(group);
            const at = Date.now();
            const frame = loadTest.frames;
            const before = ran().length;
            let left = wanted.length;
            let failed = 0;

            start(wanted, function (ok) {
                if (!ok) { failed += 1; }

                left -= 1;

                if (left > 0) { return; }

                // its own scripts only: another row of the probe may be loading its own at the same moment
                const order = ran().slice(before).filter(function (name) { return name.charAt(0) === group; }).join(" ");

                said.push(label + ": " + (Date.now() - at) + " ms over " + (loadTest.frames - frame) + " frame(s), "
                    + (failed ? failed + " did not arrive" : (order === wanted.join(" ") ? "in order" : "OUT OF ORDER (" + order + ")")));
                then(failed === 0);
            });
        };
        const url = function (name) { return LOADTEST_BASE + name + ".js"; };
        const again = function () {
            const at = Date.now();
            const frame = loadTest.frames;
            const before = ran().length;

            io.script(url("a1"), false, function (ok) {
                said.push("the first one asked for again: " + (ok ? (Date.now() - at) + " ms over " + (loadTest.frames - frame) + " frame(s), " + (ran().length > before ? "ran again" : "did not run again") : "did not arrive"));
                end(YES, said.join("; "));
            });
        };
        const inlined = function () {
            phase("d, text asked for at once then run inline", "d", function (wanted, each) {
                const texts = {};
                let waiting = wanted.length;

                wanted.forEach(function (name) {
                    io.text(url(name), function (text) {
                        texts[name] = text;
                        waiting -= 1;

                        if (waiting > 0) { return; }

                        wanted.forEach(function (one) {
                            if (texts[one] === null) { each(false); return; }

                            try { io.inline(texts[one] + "" + LOADTEST_SOURCE + url(one)); each(true); } catch (e) { each(false); }
                        });
                    });
                });
            }, function () {
                // what an inline script sees of itself, and what an error in one is called
                const heard = [];
                const listener = function (e) { heard.push(String((e && e.filename) || "") + ":" + String(e ? e.lineno : "")); };

                window.__loadtestSelf = undefined;
                window.addEventListener("error", listener);

                try {
                    io.inline("window.__loadtestSelf = document.currentScript ? String(document.currentScript.src) : \"no currentScript\";" + LOADTEST_SOURCE + url("self"));
                    io.inline("throw new Error(\"capabilities probe: thrown by an inline script with a sourceURL\");" + LOADTEST_SOURCE + url("thrown"));
                } catch (e) {
                    heard.push("threw into the caller: " + (e && e.message || e));
                }

                window.setTimeout(function () {
                    window.removeEventListener("error", listener);
                    said.push("an inline script sees its own address as \"" + String(window.__loadtestSelf) + "\", and an error in one is reported at " + (heard.length ? heard.join(" | ") : "nothing"));
                    again();
                }, RULE_SETTLE_MS);
            });
        };

        loadTest.busy = true;
        timer = window.setTimeout(function () { end(PARTIAL, "no answer in " + LOADTEST_TIMEOUT_MS + " ms; so far: " + (said.join("; ") || "nothing")); }, LOADTEST_TIMEOUT_MS);
        // is the fixture there at all?
        io.text(url("a1"), function (text) {
            if (text === null) {
                end(WARN, "the fixture is not installed (a check for developers: copy apps/capabilities/dev/loadtest to " + LOADTEST_BASE + ")");

                return;
            }

            window.__loadtest = [];
            log("load test: the error that follows is made by this row, on purpose");
            phase("a, one after another", "a", function (wanted, each) {
                const next = function (index) {
                    if (index >= wanted.length) { return; }

                    io.script(url(wanted[index]), false, function (ok) { each(ok); next(index + 1); });
                };

                next(0);
            }, function () {
                phase("b, all at once", "b", function (wanted, each) {
                    wanted.forEach(function (name) { io.script(url(name), false, each); });
                }, function () {
                    phase("c, all at once with async = false", "c", function (wanted, each) {
                        wanted.forEach(function (name) { io.script(url(name), true, each); });
                    }, inlined);
                });
            });
        });
    };

    /**
     * The second round of the load test (2026-12-27), for what the first could not say: its scripts
     * were all one size, and files of one size arrive in the order they were asked for. With the
     * fixture of make_unequal.py (a 3 MB script first, a 500 KB one third, tiny ones between):
     *   e  all added at once                    f  the same with `async = false`
     *   g  text asked for at once, run inline in order
     * For e and f also whether each script's load event came before the next script ran: a loader
     * that knows whose script is running goes by that. Then: a file that is not there in the
     * middle of four added together; a big file asked for as text and then as a script, beside
     * one asked for as a script alone (does the first asking make the second quicker); and every
     * script of the apps loaded on this page asked for as text at once, not run: how long the
     * real ones take to arrive together.
     */
    const loadTest2 = { busy: false };
    const LOADTEST2_TIMEOUT_MS = 20000;
    const LOADTEST_LOADED_MARK = "+";
    const LOADTEST2_WAIT_MS = 250;
    const LOADTEST3_MESSAGE = 60;

    const loadTest2Probe = function (setResult, given, givenApps) {
        if (loadTest2.busy) { setResult(WARN, "the run before is still waiting: re-run in a moment"); return; }

        const io = given || loadTestIo();
        const url = function (name) { return LOADTEST_BASE + name + ".js"; };
        const ran = function () { return Array.isArray(window.__loadtest) ? window.__loadtest : []; };
        const said = [];
        let timer = 0;
        let over = false;
        const end = function (status, detail) {
            if (over) { return; }

            over = true;
            window.clearTimeout(timer);
            loadTest2.busy = false;
            setResult(status, detail);
        };
        const names = function (group, count) {
            const out = [];

            for (let i = 1; i <= count; i += 1) { out.push(group + i); }

            return out;
        };
        const timed = function () {
            const at = Date.now();
            const frame = loadTest.frames;

            return function () { return (Date.now() - at) + " ms over " + (loadTest.frames - frame) + " frame(s)"; };
        };
        // what ran and what was heard, in the order it happened: a name when its script ran, the name with a mark when its load event came
        const inOrder = function (heard, wanted) {
            return heard.filter(function (name) { return name.charAt(0) !== LOADTEST_LOADED_MARK; }).join(" ") === wanted.join(" ");
        };
        const eventsBetween = function (heard, wanted) {
            return wanted.every(function (name, index) {
                const loaded = heard.indexOf(LOADTEST_LOADED_MARK + name);
                const next = index + 1 < wanted.length ? heard.indexOf(wanted[index + 1]) : heard.length;

                return heard.indexOf(name) >= 0 && loaded > heard.indexOf(name) && loaded < next;
            });
        };
        const together = function (label, wanted, ordered, then) {
            const took = timed();
            const before = ran().length;
            let left = wanted.length;
            let missing = 0;

            wanted.forEach(function (name) {
                io.script(url(name), ordered, function (ok) {
                    if (ok) { ran().push(LOADTEST_LOADED_MARK + name); } else { missing += 1; ran().push("!" + name); }

                    left -= 1;

                    if (left > 0) { return; }

                    const group = wanted[0].charAt(0);
                    const heard = ran().slice(before).filter(function (one) { return one.replace(LOADTEST_LOADED_MARK, "").replace("!", "").charAt(0) === group; });
                    const there = wanted.filter(function (one) { return heard.indexOf("!" + one) < 0; });
                    const clean = heard.filter(function (one) { return one.charAt(0) !== "!"; });

                    said.push(label + ": " + took() + ", " + (inOrder(clean, there) ? "in order" : "OUT OF ORDER (" + clean.filter(function (one) { return one.charAt(0) !== LOADTEST_LOADED_MARK; }).join(" ") + ")")
                        + ", " + (eventsBetween(clean, there) ? "each load event before the next script ran" : "LOAD EVENTS NOT BETWEEN THE SCRIPTS (" + heard.join(" ") + ")")
                        + (missing ? ", " + missing + " did not arrive (" + heard.filter(function (one) { return one.charAt(0) === "!"; }).join(" ") + " at place " + heard.indexOf(heard.filter(function (one) { return one.charAt(0) === "!"; })[0]) + " of " + heard.length + ")" : ""));
                    then();
                });
            });
        };
        const texts = function (list, done) {
            const got = {};
            let left = list.length;

            if (!left) { done(got); return; }

            list.forEach(function (address) {
                io.text(address, function (text) {
                    got[address] = text;
                    left -= 1;

                    if (left === 0) { done(got); }
                });
            });
        };
        const realApps = function () {
            const apps = givenApps || (ACEUIAppLoader.loader ? ACEUIAppLoader.loader.apps : []);
            const list = [];

            apps.forEach(function (entry) {
                if (entry.status !== "loaded" || !entry.info || !Array.isArray(entry.info.scripts)) { return; }

                entry.info.scripts.forEach(function (file) { list.push(entry.base + file); });
            });

            const took = timed();

            texts(list, function (got) {
                let bytes = 0;
                let none = 0;

                list.forEach(function (address) {
                    if (typeof got[address] === "string") { bytes += got[address].length; } else { none += 1; }
                });
                said.push("every script of the apps loaded here, asked for as text at once and not run: " + list.length + " file(s), " + Math.round(bytes / 1024) + " KB in " + took()
                    + (none ? ", " + none + " did not arrive" : ""));
                end(YES, said.join("; "));
            });
        };
        const warmed = function () {
            const cold = timed();

            io.script(url("h1"), false, function (ok) {
                said.push("a 3 MB script asked for as a script alone: " + (ok ? cold() : "did not arrive"));

                const asText = timed();

                io.text(url("h2"), function (text) {
                    const first = asText();
                    const then = timed();

                    io.script(url("h2"), false, function (okToo) {
                        said.push("another asked for as text (" + (text === null ? "did not arrive" : first) + ") and then as a script: " + (okToo ? then() : "did not arrive"));
                        realApps();
                    });
                });
            });
        };
        const inline = function () {
            const wanted = names("g", LOADTEST_COUNT);
            const took = timed();
            const before = ran().length;

            texts(wanted.map(url), function (got) {
                const fetched = took();
                const running = timed();
                let none = 0;

                wanted.forEach(function (name) {
                    if (typeof got[url(name)] !== "string") { none += 1; return; }

                    try { io.inline(got[url(name)] + LOADTEST_SOURCE + url(name)); } catch (e) { none += 1; }
                });
                said.push("g, text asked for at once (" + fetched + ") then run inline (" + running() + "): "
                    + (none ? none + " did not arrive" : (ran().slice(before).filter(function (one) { return one.charAt(0) === "g"; }).join(" ") === wanted.join(" ") ? "in order" : "OUT OF ORDER (" + ran().slice(before).join(" ") + ")")));
                together("four added together with async = false, the second not there", names("k", 4), true, warmed);
            });
        };

        loadTest2.busy = true;
        timer = window.setTimeout(function () { end(PARTIAL, "no answer in " + LOADTEST2_TIMEOUT_MS + " ms; so far: " + (said.join("; ") || "nothing")); }, LOADTEST2_TIMEOUT_MS);

        // after the first row, not beside it: the two ran together at first (2026-12-27) and each counted the other's scripts and time
        if (loadTest.busy) {
            window.setTimeout(function () {
                window.clearTimeout(timer);
                loadTest2.busy = false;

                if (!over) { loadTest2Probe(setResult, given, givenApps); }
            }, LOADTEST2_WAIT_MS);

            return;
        }

        io.text(url("e2"), function (text) {
            if (!Array.isArray(window.__loadtest)) { window.__loadtest = []; }

            if (text === null) {
                end(WARN, "the fixture of unequal sizes is not installed (a check for developers: run apps/capabilities/dev/loadtest/make_unequal.py on " + LOADTEST_BASE + ")");

                return;
            }

            together("e, all at once, a 3 MB script first", names("e", LOADTEST_COUNT), false, function () {
                together("f, the same with async = false", names("f", LOADTEST_COUNT), true, inline);
            });
        });
    };

    /**
     * The third round (2026-12-27), on what a loader that adds its apps' scripts together would
     * meet: eight added together with `async = false` of which the third throws once it has run
     * and the fifth is refused whole by the engine (it declares a name the second declared): do
     * the others run, in order, each load event in its place, and what does each see as its own
     * address (`document.currentScript`); what the page is told of the two; then forty tiny ones
     * added together: how long, in order or not, and the longest this page waited for a frame
     * meanwhile (work done all at once is one long frame).
     */
    const loadTest3 = { busy: false };
    const LOADTEST3_MANY = 40;

    const loadTest3Probe = function (setResult, given) {
        if (loadTest3.busy) { setResult(WARN, "the run before is still waiting: re-run in a moment"); return; }

        const io = given || loadTestIo();
        const url = function (name) { return LOADTEST_BASE + name + ".js"; };
        const said = [];
        let timer = 0;
        let over = false;
        const end = function (status, detail) {
            if (over) { return; }

            over = true;
            window.clearTimeout(timer);
            loadTest3.busy = false;
            setResult(status, detail);
        };
        const own = function (group) {
            return (Array.isArray(window.__loadtest) ? window.__loadtest : []).filter(function (one) { return one.replace(LOADTEST_LOADED_MARK, "").charAt(0) === group; });
        };
        const batch = function (wanted, then) {
            const at = Date.now();
            const frame = loadTest.frames;
            let left = wanted.length;
            let none = 0;

            loadTest.longest = 0;
            loadTest.last = Date.now();
            wanted.forEach(function (name) {
                io.script(url(name), true, function (ok) {
                    if (ok) { window.__loadtest.push(LOADTEST_LOADED_MARK + name); } else { none += 1; }

                    left -= 1;

                    if (left === 0) { then((Date.now() - at) + " ms over " + (loadTest.frames - frame) + " frame(s), the longest wait for a frame " + loadTest.longest + " ms" + (none ? ", " + none + " did not arrive" : "")); }
                });
            });
        };
        const many = function () {
            const wanted = [];

            for (let i = 1; i <= LOADTEST3_MANY; i += 1) { wanted.push("p" + i); }

            batch(wanted, function (took) {
                const ran = own("p").filter(function (one) { return one.charAt(0) !== LOADTEST_LOADED_MARK; });

                said.push(LOADTEST3_MANY + " tiny ones added together: " + took + ", " + ran.length + " ran, " + (ran.join(" ") === wanted.join(" ") ? "in order" : "OUT OF ORDER (" + ran.join(" ") + ")"));
                end(YES, said.join("; "));
            });
        };

        loadTest3.busy = true;
        timer = window.setTimeout(function () { end(PARTIAL, "no answer in " + LOADTEST2_TIMEOUT_MS + " ms; so far: " + (said.join("; ") || "nothing")); }, LOADTEST2_TIMEOUT_MS);

        if (loadTest.busy || loadTest2.busy) {
            window.setTimeout(function () {
                window.clearTimeout(timer);
                loadTest3.busy = false;

                if (!over) { loadTest3Probe(setResult, given); }
            }, LOADTEST2_WAIT_MS);

            return;
        }

        io.text(url("m1"), function (text) {
            if (!Array.isArray(window.__loadtest)) { window.__loadtest = []; }

            if (text === null) {
                end(WARN, "the fixture of the third round is not installed (a check for developers: run apps/capabilities/dev/loadtest/make_unequal.py on " + LOADTEST_BASE + ")");

                return;
            }

            const wanted = ["m1", "m2", "m3", "m4", "m5", "m6", "m7", "m8"];
            const heard = [];
            const listener = function (e) { heard.push(String((e && e.filename) || "").split("/").pop() + ":" + String(e ? e.lineno : "") + " " + String(e && e.message).slice(0, LOADTEST3_MESSAGE)); };

            // a run of this row before on this page left its own in the list. (The second, m2, is itself refused on such a
            // second run: the name it declares is there from the first. The first run on a page is the one to read.)
            window.__loadtest = window.__loadtest.filter(function (one) { return "mp".indexOf(one.replace(LOADTEST_LOADED_MARK, "").charAt(0)) < 0; });
            window.__loadtestSelf = [];
            window.addEventListener("error", listener);
            log("load test: the two errors that follow (m3 and m5) are made by this row, on purpose");
            batch(wanted, function (took) {
                window.removeEventListener("error", listener);

                const all = own("m");
                const ran = all.filter(function (one) { return one.charAt(0) !== LOADTEST_LOADED_MARK; });
                const between = ran.every(function (name, index) {
                    const loaded = all.indexOf(LOADTEST_LOADED_MARK + name);

                    return loaded > all.indexOf(name) && (index + 1 >= ran.length || loaded < all.indexOf(ran[index + 1]));
                });
                const selves = window.__loadtestSelf.map(function (address) { return String(address).split("/").pop(); });

                said.push("eight added together, the third throwing and the fifth refused: " + took + "; ran: " + ran.join(" ")
                    + "; load events: " + all.filter(function (one) { return one.charAt(0) === LOADTEST_LOADED_MARK; }).length + " of " + wanted.length + ", "
                    + (between ? "each before the next script ran" : "NOT BETWEEN THE SCRIPTS (" + all.join(" ") + ")")
                    + "; what each saw as its own address: " + (selves.join(" ") === ran.map(function (name) { return name + ".js"; }).join(" ") ? "its own file, every one" : selves.join(" "))
                    + "; the page was told: " + (heard.join(" | ") || "nothing"));
                many();
            });
        });
    };

    /**
     * When the rules of a stylesheet added by a script are at work, beside a script added with it
     * (2026-12-28). An app draws as its script runs; drawn before its stylesheet is at work it is
     * an ordinary block in the game's row and pushes the game's page aside (94 px for five frames
     * on every menu, when the loader's experiment ran scripts in the frame their stylesheet was
     * asked for). The loader has always asked for an app's stylesheet and its script together and
     * waited for the script: this says whether the stylesheet is at work by then, which nothing
     * had measured. Twice over, each with a stylesheet of its own: asked for with the script, as
     * the loader does; and asked for first, the script only once the stylesheet says it has
     * arrived, if it ever says so. For each: whether the link told the page (load event), and
     * whether its rule was at work when the script's load event came.
     */
    const lateStyle = { busy: false };
    const LATE_WAIT_MS = 1500;
    const LATE_AGAIN_MS = 100;

    const lateStyleProbe = function (setResult, given) {
        if (lateStyle.busy) { setResult(WARN, "the run before is still waiting: re-run in a moment"); return; }

        const io = given || {
            script: loadTestIo().script,
            text: loadTestIo().text,
            sheet: function (url, done) {
                const link = document.createElement("link");

                link.rel = "stylesheet";
                link.type = "text/css";
                link.onload = function () { done("load"); };
                link.onerror = function () { done("error"); };
                link.href = url;
                document.head.appendChild(link);

                return link;
            }
        };
        const base = LOADTEST_BASE;
        const said = [];
        const made = [];
        let timer = 0;
        let over = false;
        const end = function (status, detail) {
            if (over) { return; }

            over = true;
            window.clearTimeout(timer);
            made.forEach(function (node) { if (node && node.parentNode) { node.parentNode.removeChild(node); } });
            lateStyle.busy = false;
            setResult(status, detail);
        };
        const box = function (cls) {
            const node = document.createElement("div");

            node.className = cls;
            node.style.position = "absolute";
            node.style.visibility = "hidden";
            node.style.width = "10px";
            node.style.height = "1px";
            document.body.appendChild(node);
            made.push(node);

            return node;
        };
        const atWork = function (node, px) {
            let got = NaN;

            try { got = parseFloat(window.getComputedStyle(node).width); } catch (e) { got = NaN; }

            return Math.round(got) === px;
        };
        let good = 0;
        // The same stylesheet once more, behind the first, and the first taken off when the second says it has arrived
        // (how the loader keeps the order of stylesheets when it has put one ahead): the rule at work all the while?
        const again = function (node, first) {
            const at = Date.now();
            let done = false;
            const finish = function (words, fine) {
                if (done) { return; }

                done = true;
                said.push("the same stylesheet a second time, the first taken off: " + words);
                end(good === 2 && fine ? YES : PARTIAL, said.join("; "));
            };

            made.push(io.sheet(base + "late2.css", function (what) {
                const before = atWork(node, 78);
                const took = Date.now() - at;

                if (first && first.parentNode) { first.parentNode.removeChild(first); }

                const atOnce = atWork(node, 78);

                window.setTimeout(function () {
                    const later = atWork(node, 78);

                    finish("the second said \"" + what + "\" after " + took + " ms; the rule " + (before ? "at work" : "NOT at work") + " before the first went, "
                        + (atOnce ? "at work" : "NOT at work") + " the moment it was gone, " + (later ? "at work" : "NOT at work") + " " + LATE_AGAIN_MS + " ms later", before && atOnce && later);
                }, LATE_AGAIN_MS);
            }));
            window.setTimeout(function () { finish("the second never said it had arrived (waited " + LATE_WAIT_MS + " ms)", false); }, LATE_WAIT_MS);
        };
        const second = function () {
            const node = box("cp-late2");
            const at = Date.now();
            const frame = loadTest.frames;
            let told = "";
            let asked = false;
            const ask = function (why) {
                if (asked) { return; }

                asked = true;
                io.script(base + "q2.js", false, function (ok) {
                    const there = atWork(node, 78);

                    if (there) { good += 1; }

                    said.push("stylesheet asked for first: the link " + (told ? "said \"" + told + " after " + why : "never said it had arrived (" + why + ")")
                        + "; the script asked for then " + (ok ? "ran" : "did not arrive") + ", its rule " + (there ? "at work" : "NOT at work") + " by the script's load event");
                    again(node, first);
                });
            };

            const onTold = function (what) {
                told = what + "\" (its rule " + (atWork(node, 78) ? "at work" : "NOT at work") + " in that moment)";
                ask((Date.now() - at) + " ms and " + (loadTest.frames - frame) + " frame(s)");
            };
            let first = null;
            let toldAtOnce = null;

            // (an engine that answers before the link is even handed back: the answer is kept until it is)
            first = io.sheet(base + "late2.css", function (what) {
                if (first) { onTold(what); } else { toldAtOnce = what; }
            });
            made.push(first);

            if (toldAtOnce !== null) { onTold(toldAtOnce); }
            window.setTimeout(function () { ask("waited " + LATE_WAIT_MS + " ms for it"); }, LATE_WAIT_MS);
        };

        lateStyle.busy = true;
        timer = window.setTimeout(function () { end(PARTIAL, "no answer in " + LOADTEST2_TIMEOUT_MS + " ms; so far: " + (said.join("; ") || "nothing")); }, LOADTEST2_TIMEOUT_MS);
        io.text(base + "late1.css", function (text) {
            if (text === null) {
                end(WARN, "the fixture is not installed (a check for developers: run apps/capabilities/dev/loadtest/make_unequal.py on " + base + ")");

                return;
            }

            // as the loader does: the stylesheet and the script asked for in the same moment, the script waited for
            const node = box("cp-late1");
            const at = Date.now();
            const frame = loadTest.frames;
            let told = "";

            made.push(io.sheet(base + "late1.css", function (what) { told = what + " after " + (Date.now() - at) + " ms"; }));
            io.script(base + "q1.js", false, function (ok) {
                const there = atWork(node, 77);

                if (there) { good += 1; }

                said.push("stylesheet and script asked for together: the script " + (ok ? "ran" : "did not arrive") + " after " + (Date.now() - at) + " ms and " + (loadTest.frames - frame)
                    + " frame(s), the stylesheet's rule " + (there ? "at work" : "NOT at work") + " by then, the link " + (told ? "had said " + told : "had said nothing yet"));
                second();
            });
        });
    };

    /** The game's own page in its container: the first child that is not an app's root. Null on a page without one. */
    const gamePageOf = function (container) {
        return container ? Array.prototype.filter.call(container.children, function (node) { return !node.hasAttribute("data-app"); })[0] || null : null;
    };

    /**
     * What stands in the game's row beside its page (2026-12-28). The game's container lays its
     * children out in a row, centred; the game's page is one child, and every app's root is
     * another. A root that its stylesheet takes out of the row (position: absolute or fixed), or
     * that is empty, takes no room. Any other does, and the game's page gives way. Listed: every
     * app root still in the row, with its size, and which of them take room.
     */
    const rowProbe = function (setResult, given) {
        const container = given || document.querySelector(".absolutecenter");
        const page = gamePageOf(container);

        if (!container || !page) { setResult(WARN, "no page of the game's in a container here"); return; }

        const style = window.getComputedStyle(container);
        const roots = Array.prototype.filter.call(container.children, function (node) { return node.hasAttribute("data-app"); });
        const inRow = roots.filter(function (node) {
            const own = window.getComputedStyle(node);

            return own.display !== "none" && own.position !== "absolute" && own.position !== "fixed";
        });
        const wide = inRow.filter(function (node) { return node.getBoundingClientRect().width >= 1; });
        const box = page.getBoundingClientRect();
        const size = function (node) {
            const rect = node.getBoundingClientRect();

            return node.getAttribute("data-app") + " " + Math.round(rect.width) + "x" + Math.round(rect.height);
        };

        setResult(wide.length ? PARTIAL : YES, "the container: display " + style.display + ", justify-content " + style.justifyContent + "; the game's page <" + page.tagName.toLowerCase() + "> "
            + Math.round(box.width) + "x" + Math.round(box.height) + " at " + Math.round(box.left) + "," + Math.round(box.top) + ", position " + window.getComputedStyle(page).position
            + "; " + roots.length + " app root(s), " + inRow.length + " still in the row" + (inRow.length ? " (" + inRow.map(size).join(", ") + ")" : "")
            + "; taking room beside the game's page: " + (wide.length ? wide.map(size).join(", ") : "none"));
    };

    /**
     * The same, made to happen (2026-12-28): a block with a line of text, as an app drawn without
     * its stylesheet is, put in the game's row for a moment and taken out again. How far the
     * game's page moves, whether it comes back, and whether the loader's own watch of the page
     * (loader.watchPage, which runs while apps load) sees the move. On every menu, a player saw
     * the page jump 94 px to the left for five frames; this is that, on purpose and measured.
     * Held back when the probe runs by itself: it is seen.
     */
    const pushState = { busy: false };
    const PUSH_STEP_MS = 120;

    const pushProbe = function (setResult, given, givenLoader) {
        if (pushState.busy) { setResult(WARN, "the run before is still waiting: re-run in a moment"); return; }

        const container = given || document.querySelector(".absolutecenter");
        const page = gamePageOf(container);

        if (!container || !page) { setResult(WARN, "no page of the game's in a container here"); return; }

        const loader = givenLoader || ACEUIAppLoader.loader;
        const watch = loader && typeof loader.watchPage === "function" && loader.pageWatch ? loader : null;
        const block = document.createElement("div");
        const edges = function () {
            const box = page.getBoundingClientRect();

            return { left: box.left, right: box.right };
        };
        const end = function (status, detail) {
            if (block.parentNode) { block.parentNode.removeChild(block); }

            pushState.busy = false;
            setResult(status, detail);
        };
        const step = function (fn) {
            return function () {
                try { fn(); } catch (e) { end(NO, "threw: " + (e && e.message || e)); }
            };
        };
        const before = edges();
        const watched = watch ? watch.pageWatch.dx : 0;

        if (watch) { watch.watchPage(); }

        // not seen, but there: what is hidden this way keeps its room
        block.style.visibility = "hidden";
        block.style.whiteSpace = "nowrap";
        block.textContent = "an app drawn without its stylesheet, for a moment";
        pushState.busy = true;
        container.appendChild(block);
        window.setTimeout(step(function () {
            const during = edges();
            const width = Math.round(block.getBoundingClientRect().width);

            if (watch) { watch.watchPage(); }

            const saw = watch ? watch.pageWatch.dx : 0;

            container.removeChild(block);
            window.setTimeout(step(function () {
                const after = edges();
                const moved = [Math.round(during.left - before.left), Math.round(during.right - before.right)];
                const back = Math.round(after.left - before.left) === 0 && Math.round(after.right - before.right) === 0;

                end(moved[0] || moved[1] ? YES : PARTIAL, "a block " + width + " px wide put beside the game's page for " + PUSH_STEP_MS + " ms: the page's left edge moved " + moved[0]
                    + " px and its right edge " + moved[1] + " px; " + (back ? "back where it was once the block was gone" : "NOT back where it was once the block was gone")
                    + "; the loader's watch of the page " + (!watch ? "is not in this loader" : saw > watched ? "saw it (" + saw + " px)" : "did NOT see it"));
            }), PUSH_STEP_MS);
        }), PUSH_STEP_MS);
    };

    /**
     * FLIP_KEY, in the car: the game's speedometer switched the other way AND stored, the way its
     * own Settings stores a widget (`{ mode, visible }` in the widget's record of the HUD's layout).
     * Asked for by hand only, because it changes what the player set: it is there to see, in one
     * session, whether such a switch holds through a pause and whether the game's Settings then
     * shows it. Pressing it again puts the widget back. Each HUD that starts logs what it found,
     * so the log says what a pause did.
     */
    const FLIP_KEY = "Ctrl+Shift+G";
    const FLIP_KEY_CODE = 71;
    const FLIP_WIDGET = "speedoradial";
    const FLIP_TAG = "[game widget] ";
    const FLIP_ON = "optionOn";
    const FLIP_OFF = "optionOff";

    const flipSaid = function (node, record) {
        return "visible " + String(node ? node.visible : "(no element)") + ", record "
            + (record && record.settings ? "visible " + String(record.settings.visible) + ", mode " + String(record.settings.mode) : "none")
            + (node && record ? ", the record's settings " + (record.settings === node.settings ? "are" : "are not") + " the widget's own object" : "");
    };

    const flipGameWidget = function () {
        const found = gameHud();
        const node = document.getElementById(FLIP_WIDGET);
        const key = GAME_WIDGET_STORE_PREFIX + FLIP_WIDGET;

        if (!found.hud || !found.elements || !node || !node.settings || typeof node.storeSettings !== "function") {
            log(FLIP_TAG + FLIP_KEY + ": nothing to switch on " + ACEUIAppLoader.page + " (no HUD, or no " + FLIP_WIDGET + " there)");

            return false;
        }

        const before = flipSaid(node, found.elements[key]);
        const on = node.visible === false;

        node.settings.mode = on ? FLIP_ON : FLIP_OFF;
        node.visible = on;
        node.storeSettings();
        log(FLIP_TAG + FLIP_KEY + ": " + FLIP_WIDGET + " switched " + (on ? "on" : "off") + " and stored in " + String(found.hud.storageKey)
            + "; before: " + before + "; after: " + flipSaid(node, gameHud().elements[key]) + ". " + FLIP_KEY + " again puts it back");

        return true;
    };

    /** What this HUD started with for the widget FLIP_KEY switches: one line a HUD, so a pause can be read from the log. */
    const logFlipWidget = function () {
        const found = gameHud();

        if (!found.hud) { return; }

        log(FLIP_TAG + "this HUD (" + String(found.hud.storageKey) + ") has " + FLIP_WIDGET + ": "
            + flipSaid(document.getElementById(FLIP_WIDGET), found.elements ? found.elements[GAME_WIDGET_STORE_PREFIX + FLIP_WIDGET] : null));
    };

    /**
     * What the game's dialog offers a script, and whether it is in use at this moment. There is
     * one per page, and the game uses it for its loading screens and its own messages, so an app
     * may only open it while it is free. A read only: nothing is opened.
     */
    const dialogCheck = function () {
        let modal = null;

        try { modal = document.querySelector("ks-modaldialog"); } catch (e) { return { status: NO, detail: "looking threw: " + (e && e.message || e) }; }

        if (!modal) { return { status: NO, detail: "no <ks-modaldialog> on " + ACEUIAppLoader.page }; }

        const part = function (name) { return modal[name] && modal[name].nodeType === 1; };
        const parts = ["title", "message", "btnConfirm", "btnDiscard", "btnCancel"].filter(part);
        const label = modal.btnConfirm ? typeof modal.btnConfirm.setLabelText : "undefined";
        const inUse = modal.classList.contains("visible") || document.body.classList.contains("ks-modaldialog-active");
        const detail = "Show " + typeof modal.Show + ", Hide " + typeof modal.Hide + ", setContent " + typeof modal.setContent
            + "; parts " + (parts.join(", ") || "none") + "; a button's setLabelText " + label
            + "; " + (inUse ? "IN USE now (mode \"" + String(modal.dataset && modal.dataset.mode) + "\")" : "free now")
            + "; ksUI.preventBack " + String(window.ksUI && window.ksUI.preventBack);

        return { status: typeof modal.Show === "function" && typeof modal.Hide === "function" && parts.length === 5 && label === "function" ? YES : PARTIAL, detail: detail };
    };

    /**
     * Who hears a menu action first. The game sends each one as a "ui.action" event on window,
     * and its own pages listen for it there to go back on "cancel". An app with a screen of its
     * own open wants Back first. Can it get that by listening, or only by replacing the game's
     * function, as one app does? A plain listener is added, then a capture listener after it, and
     * a made-up action is sent twice: once to see the order, once with the capture listener
     * stopping the event, to see whether the plain one still hears it.
     */
    const listenerOrderCheck = function () {
        const heard = [];
        let stopping = false;
        const plain = function (e) {
            if (e && e.detail === PROBE_ACTION) { heard.push("plain"); }
        };
        const capture = function (e) {
            if (!e || e.detail !== PROBE_ACTION) { return; }

            heard.push("capture");

            if (stopping) { e.stopImmediatePropagation(); }
        };
        // the other way round: a plain listener added FIRST that stops the event, and one added after it
        const early = function (e) {
            if (!e || e.detail !== PROBE_ACTION) { return; }

            heard.push("early");
            e.stopImmediatePropagation();
        };
        const late = function (e) {
            if (e && e.detail === PROBE_ACTION) { heard.push("late"); }
        };
        let order = "";
        let stopped = "";
        let earlyStops = "";

        try {
            window.addEventListener(UI_ACTION_EVENT, plain);
            window.addEventListener(UI_ACTION_EVENT, capture, true);
            window.dispatchEvent(new CustomEvent(UI_ACTION_EVENT, { detail: PROBE_ACTION }));
            order = heard.join(",");
            heard.length = 0;
            stopping = true;
            window.dispatchEvent(new CustomEvent(UI_ACTION_EVENT, { detail: PROBE_ACTION }));
            stopped = heard.join(",");
            window.removeEventListener(UI_ACTION_EVENT, plain);
            window.removeEventListener(UI_ACTION_EVENT, capture, true);
            heard.length = 0;
            window.addEventListener(UI_ACTION_EVENT, early);
            window.addEventListener(UI_ACTION_EVENT, late);
            window.dispatchEvent(new CustomEvent(UI_ACTION_EVENT, { detail: PROBE_ACTION }));
            earlyStops = heard.join(",");
        } catch (e) {
            return { status: NO, detail: "threw: " + (e && e.message || e) };
        } finally {
            window.removeEventListener(UI_ACTION_EVENT, plain);
            window.removeEventListener(UI_ACTION_EVENT, capture, true);
            window.removeEventListener(UI_ACTION_EVENT, early);
            window.removeEventListener(UI_ACTION_EVENT, late);
        }

        const first = order === "capture,plain";
        const blocks = stopped === "capture";
        const earlier = earlyStops === "early";
        const detail = "a capture listener added later heard the action " + (first ? "BEFORE" : order === "plain,capture" ? "AFTER" : "(" + (order || "nothing") + ") against")
            + " a plain listener added earlier; stopping the event in it " + (blocks ? "kept it from the plain one" : "did not keep it from the plain one (" + (stopped || "nothing") + ")")
            + "; a listener added FIRST that stops the event " + (earlier ? "keeps it from one added after it" : "does NOT keep it from one added after it (" + (earlyStops || "nothing") + ")");

        // yes when either way gives an app Back first: by capture, or by being added first (as the loader's own listener is)
        return { status: (first && blocks) || earlier ? YES : PARTIAL, detail: detail };
    };

    /**
     * A navigation section of the probe's own, driven from code: what an app would need to let a
     * pad move between its own elements. Three tiny, empty elements are put in the top left
     * corner (the game's navigation only takes elements that are on the screen and visible), in
     * a section restricted to itself. Then, all in one go: focus the first, move down twice, move
     * down once more with nowhere to go, send Confirm, and move while the navigation is paused.
     * The section, the elements and the focus are taken away again.
     *
     * The navigation's own events are stopped at the fixture, so the game's listeners on window
     * (one of which switches the page to controller mode when a move begins) never see them.
     */
    const navigationProbe = function (setResult) {
        const sn = window.SpatialNavigation;

        if (!sn || ["add", "remove", "makeFocusable", "focus", "move", "enter", "pause", "resume"].some(function (name) { return typeof sn[name] !== "function"; })) {
            setResult(WARN, "no SpatialNavigation of the game's on this page");

            return;
        }

        const fixture = { button: document.createElement("div"), timer: 0 };
        const box = fixture.button;
        const items = [];
        const events = [];
        let i;

        box.className = CLASS.navFixture;

        for (i = 0; i < NAV_ITEMS; i += 1) {
            items.push(document.createElement("div"));
            items[i].className = CLASS.navItem;
            // the game draws its focus box round whatever its navigation focuses: not round these
            items[i].setAttribute("no-extra-indicator", "");
            box.appendChild(items[i]);
        }

        NAV_EVENTS.forEach(function (name) {
            box.addEventListener(name, function (e) {
                events.push(name.slice(NAV_EVENT_PREFIX.length) + "@" + (items.indexOf(e.target) + 1));
                e.stopPropagation();
            });
        });
        document.body.appendChild(box);
        pressing.push(fixture);
        // a new element has no size until the page has laid it out, and one without a size cannot be focused
        fixture.timer = window.setTimeout(function () {
            const before = document.activeElement;
            const mode = document.body.classList.contains("spatialnav");
            const at = function () { return items.indexOf(document.activeElement) + 1; };
            const since = function (from) { return events.slice(from).join(" ") || "no events"; };
            const parts = [];
            let added = false;
            let paused = false;
            let status = PARTIAL;

            if (pressing.indexOf(fixture) >= 0) { pressing.splice(pressing.indexOf(fixture), 1); }

            try {
                sn.add(NAV_SECTION, { selector: "." + CLASS.navItem, restrict: "self-only" });
                added = true;
                sn.makeFocusable(NAV_SECTION);

                const focused = sn.focus(items[0]);
                const onFirst = at() === 1;

                parts.push("focus: " + focused + ", focus on element " + at() + " (" + since(0) + ")");

                let mark = events.length;
                const moves = [sn.move("down"), at(), sn.move("down"), at()];

                parts.push("two moves down: " + moves[0] + " to " + moves[1] + ", " + moves[2] + " to " + moves[3] + " (" + since(mark) + ")");
                mark = events.length;

                const beyond = sn.move("down");

                parts.push("a move with nowhere to go, in a section restricted to itself: " + beyond + ", focus on " + at() + " (" + since(mark) + ")");
                mark = events.length;

                const entered = sn.enter();

                parts.push("enter: " + entered + " (" + since(mark) + ")");
                mark = events.length;
                sn.pause();
                paused = true;

                const whilePaused = sn.move("up");

                parts.push("a move while paused: " + whilePaused + ", focus on " + at() + " (" + since(mark) + ")");
                sn.resume();
                paused = false;
                parts.push("controller mode (body class spatialnav) " + (mode ? "on" : "off") + " before, " + (document.body.classList.contains("spatialnav") ? "on" : "off") + " after");

                if (!onFirst) {
                    status = WARN;
                    parts.push("inconclusive: the first element could not be focused (not laid out " + PRESS_SETTLE_MS + " ms after it was made, or the page refuses focus); re-run");
                } else if (moves[1] === 2 && moves[3] === NAV_ITEMS && at() >= 1) {
                    status = YES;
                }
            } catch (e) {
                status = NO;
                parts.push("threw: " + (e && e.message || e));
            } finally {
                // whatever happened: the navigation is not left paused by this, nor the section and the focus behind
                if (paused) { try { sn.resume(); } catch (ignore) { /* nothing more to do */ } }

                try {
                    if (items.indexOf(document.activeElement) >= 0) { document.activeElement.blur(); }

                    if (before && before !== document.body && typeof before.focus === "function" && before.isConnected) { before.focus(); }
                } catch (e) {
                    log("giving the focus back threw: " + (e && e.message || e));
                }

                if (added) { try { sn.remove(NAV_SECTION); } catch (e) { log("removing the probe's navigation section threw: " + (e && e.message || e)); } }

                removeNode(box);
            }

            setResult(status, parts.join("; "));
        }, PRESS_SETTLE_MS);
    };

    /** A stock element by its tag: there or not on this page. */
    const onThisPage = function (tag, what) {
        return function () {
            let found = null;

            try { found = document.querySelector(tag); } catch (e) { return { status: NO, detail: "looking threw: " + (e && e.message || e) }; }

            return found
                ? { status: YES, detail: what + " is on " + ACEUIAppLoader.page }
                : { status: NO, detail: "no <" + tag + "> on " + ACEUIAppLoader.page };
        };
    };

    /** What `engine.on` hands back: the handle a listener is taken off with. */
    const listenerHandleCheck = function () {
        const bridge = window.engine;

        if (!bridge || typeof bridge.on !== "function") { return { status: NO, detail: "no engine.on" }; }

        const nothing = function () { return undefined; };
        let handle = null;

        try {
            handle = bridge.on(NO_SUCH_EVENT, nothing);

            if (!handle || typeof handle.clear !== "function") {
                // no handle to take it off with: by name and function, where the engine has that
                if (typeof bridge.off === "function") { bridge.off(NO_SUCH_EVENT, nothing); }

                return { status: PARTIAL, detail: "engine.on gave back " + (handle === undefined ? "nothing" : typeof handle) + ", with no clear()" };
            }

            handle.clear();

            return { status: YES, detail: "engine.on gives back a handle with clear(); engine.whenReady is " + (bridge.whenReady && typeof bridge.whenReady.then === "function" ? "a promise" : typeof bridge.whenReady) };
        } catch (e) {
            return { status: NO, detail: "threw: " + (e && e.message || e) };
        }
    };

    /**
     * A question to the game and its answer, with one that changes nothing (the list of video
     * presets, which the loader itself asks at every page load). Two listeners, and the
     * question asked twice: an answer carries no mark of which question it belongs to, so each
     * listener hears both answers. That is why only one request of a name can be out at a time.
     */
    const asking = { busy: false, stop: null, waiting: [] };

    /** Take the question's listeners and timers away now, without an answer: detach does this. */
    const stopAsking = function () {
        asking.waiting.splice(0).forEach(function (slot) { window.clearTimeout(slot.timer); });

        if (asking.stop) { asking.stop(); }
    };

    /**
     * Run `go` once no other row's question is out. The rows below ask the same question as the
     * one above, and an answer cannot be told from another of its name, so they take turns.
     */
    const inTurn = function (setResult, go) {
        const slot = { timer: 0 };
        let waited = 0;
        const look = function () {
            const at = asking.waiting.indexOf(slot);

            if (at >= 0) { asking.waiting.splice(at, 1); }

            if (!asking.busy) { go(); return; }

            if (waited >= TURN_WAIT_MS) { setResult(WARN, "another row's question was still out after " + TURN_WAIT_MS + " ms: re-run in a moment"); return; }

            waited += TURN_POLL_MS;
            slot.timer = window.setTimeout(look, TURN_POLL_MS);
            asking.waiting.push(slot);
        };

        look();
    };

    // ---- a script that stops with an error ----------------------------------------------

    /**
     * What the page is told when a script added to it stops with an error, which is what a
     * loader would have to go on to say "this app did not start, and why".
     *
     * Every app's script runs in the same page, so two that declare the same name at the top
     * of their files meet: the second is refused whole, and nothing of it runs. A loader only
     * hears that its file arrived. Two things are tried, each on files and code of the probe's
     * own and nothing else:
     *   1. this file is added to the page a second time. It declares `CapabilitiesProbe` at
     *      its top, which the page already has: does it run again (RUNS_KEY counts), does its
     *      load event come, and is the page told of an error, with what message, file and line?
     *   2. a script written into the page that throws as it runs: the same questions, for an
     *      ordinary error.
     * Nothing is left behind but the count.
     */
    const RUNS_KEY = "__capabilitiesProbeRuns";
    const SELF_FILE = "capabilities.js";
    const SCRIPT_ERROR_SETTLE_MS = 300;
    const SCRIPT_ERROR_NO_LOAD_MS = 3000;
    const SCRIPT_ERROR_THROWN = "capabilities probe: thrown by a script as it runs";
    const SCRIPT_ERROR_FLAG = "__capabilitiesProbeThrowRan";
    const SCRIPT_ERROR_TAG = "script errors: ";
    const scriptErrors = { busy: false };

    /** What the page was told, as text: how many times, and the first in full. */
    const toldText = function (told) {
        if (!told.length) { return "the page was told nothing"; }

        const first = told[0];

        return "the page was told " + (told.length === 1 ? "once" : told.length + " times") + ": \"" + first.message + "\""
            + (first.kind ? " (" + first.kind + ")" : "")
            + (first.file ? " at " + first.file + ":" + first.line : ", with no file");
    };

    const scriptErrorProbe = function (setResult, loadScript, writeScript) {
        const load = loadScript || function (url, done) { ACEUIAppLoader.addScript(url, done); };
        const write = writeScript || function (code) {
            const script = document.createElement("script");

            script.textContent = code;
            document.body.appendChild(script);
            script.remove();
        };
        const heard = [];
        const listener = function (e) {
            heard.push({
                message: String(e && e.message),
                file: String((e && e.filename) || ""),
                line: e ? e.lineno : undefined,
                kind: e && e.error && e.error.name ? String(e.error.name) : ""
            });
        };

        if (scriptErrors.busy) { setResult(WARN, "the run before is still waiting: re-run in a moment"); return; }

        scriptErrors.busy = true;
        // said first: the engine writes both errors to the game's log and the Dev Console shows them in red
        log(SCRIPT_ERROR_TAG + "the two errors that follow are this row's own, made on purpose: a script declaring a name twice, and a script that throws");
        window.addEventListener("error", listener);

        const runsBefore = Number(window[RUNS_KEY]) || 0;
        const twice = { loaded: null, ran: false, told: [] };
        const thrown = { ran: false, told: [] };
        const finish = function () {
            thrown.ran = window[SCRIPT_ERROR_FLAG] === true;
            thrown.told = heard.splice(0);
            window.removeEventListener("error", listener);
            scriptErrors.busy = false;

            try { delete window[SCRIPT_ERROR_FLAG]; } catch (e) { window[SCRIPT_ERROR_FLAG] = undefined; }

            const named = twice.told.filter(function (one) { return one.file.indexOf(SELF_FILE) >= 0; }).length > 0;
            const status = twice.told.length && thrown.told.length ? (named ? YES : PARTIAL) : (twice.told.length || thrown.told.length ? PARTIAL : NO);
            const detail = "a name declared twice: the second script " + (twice.ran ? "RAN AGAIN" : "did not run")
                + ", its load event " + (twice.loaded === true ? "came" : twice.loaded === false ? "was an error event" : "never came")
                + ", " + toldText(twice.told)
                + " | a script that throws: " + (thrown.ran ? "ran up to the throw" : "did not run") + ", " + toldText(thrown.told);

            log(SCRIPT_ERROR_TAG + detail + " (on " + ACEUIAppLoader.page + ")");
            setResult(status, detail);
        };
        let moved = false;
        const second = function () {
            // once: by the load event, or by the wait for one that never came
            if (moved) { return; }

            moved = true;
            twice.ran = (Number(window[RUNS_KEY]) || 0) > runsBefore;
            twice.told = heard.splice(0);

            try {
                write("window." + SCRIPT_ERROR_FLAG + " = true; throw new Error(" + JSON.stringify(SCRIPT_ERROR_THROWN) + ");");
            } catch (e) {
                // an engine that runs such a script inside the call that added it, and lets its error out to the caller
                heard.push({ message: String(e && e.message), file: "", line: undefined, kind: "thrown to the script that added it" });
            }

            window.setTimeout(finish, SCRIPT_ERROR_SETTLE_MS);
        };

        load(me.base + SELF_FILE, function (ok) {
            if (moved) { return; }

            twice.loaded = ok;
            // a moment more: whether the page is told before or after the load event is not known
            window.setTimeout(second, SCRIPT_ERROR_SETTLE_MS);
        });
        // a load event that never comes still ends the row
        window.setTimeout(second, SCRIPT_ERROR_NO_LOAD_MS);
    };

    const requestProbe = function (setResult) {
        const bridge = window.engine;

        if (!bridge || typeof bridge.on !== "function" || typeof bridge.trigger !== "function") { setResult(NO, "no engine to ask"); return; }

        // an answer cannot be told from another of the same name, so a second question while one is out would count the first one's answers
        if (asking.busy) { setResult(WARN, "the question from the run before is still out: re-run in a moment"); return; }

        const heard = [0, 0];
        const handles = [];
        const timers = [];
        const asked = Date.now();
        let firstMs = -1;
        let settled = false;
        const ask = function () { bridge.trigger("OnUICommand", REQUEST_NAME, { __Type: REQUEST_NAME, version: 0 }); };
        const tidy = function () {
            asking.busy = false;
            asking.stop = null;
            timers.splice(0).forEach(function (timer) { window.clearTimeout(timer); });
            handles.splice(0).forEach(function (handle) {
                if (handle && typeof handle.clear === "function") {
                    try { handle.clear(); } catch (e) { log("clearing a " + RESPONSE_NAME + " listener threw: " + (e && e.message || e)); }
                }
            });
        };
        const finishProbe = function () {
            if (settled) { return; }

            settled = true;
            tidy();

            if (firstMs < 0) { setResult(WARN, "no " + RESPONSE_NAME + " in " + REQUEST_WAIT_MS + " ms (inconclusive)"); return; }

            const counts = "first answer after " + firstMs + " ms; asked twice, the two listeners heard " + heard[0] + " and " + heard[1];

            if (heard[0] === 2 && heard[1] === 2) { setResult(YES, counts + ": every listener hears every answer of the name"); return; }

            setResult(PARTIAL, counts + ": not the two each that an answer without a mark of its question would give");
        };

        asking.busy = true;
        asking.stop = function () {
            if (settled) { return; }

            settled = true;
            tidy();
        };

        try {
            [0, 1].forEach(function (i) {
                handles.push(bridge.on(RESPONSE_NAME, function () {
                    heard[i] += 1;

                    if (firstMs < 0) {
                        firstMs = Date.now() - asked;
                        // the second answer is a frame or two behind the first
                        timers.push(window.setTimeout(finishProbe, REQUEST_SECOND_MS));
                    }
                }));
            });
            timers.push(window.setTimeout(finishProbe, REQUEST_WAIT_MS));
            ask();
            ask();
        } catch (e) {
            settled = true;
            tidy();
            setResult(NO, "threw: " + (e && e.message || e));
        }
    };

    /**
     * Taking a listener off. Four listeners for the answer, in this order: one taken off before
     * anything is asked, one that takes itself off the moment it hears the first answer, and two
     * that only count. The question is asked twice, the second time once the first answer is in.
     *
     * Two things are read from the counts. Whether `clear()` on one listener of several takes
     * off that one and no other. And what taking a listener off does to an answer that is being
     * handed round at that moment: the engine's script goes through the listeners as a list, so
     * the one after the leaver may miss that answer. The loader's `game.request` is built not
     * to do that; this row says whether it would have mattered.
     */
    const listenerClearProbe = function (setResult) {
        const bridge = window.engine;

        if (!bridge || typeof bridge.on !== "function" || typeof bridge.trigger !== "function") { setResult(NO, "no engine to ask"); return; }

        inTurn(setResult, function () {
            const heard = { cleared: 0, leaver: 0, next: 0, last: 0 };
            const handles = [];
            const timers = [];
            let rounds = 0;         // answers seen to begin: 0, 1 or 2
            let roundOpen = false;  // an answer of the current question has been heard
            let settled = false;
            const ask = function () {
                roundOpen = false;
                bridge.trigger("OnUICommand", REQUEST_NAME, { __Type: REQUEST_NAME, version: 0 });
            };
            const clearHandle = function (handle) {
                if (handle && typeof handle.clear === "function") {
                    try { handle.clear(); } catch (e) { log("clearing a " + RESPONSE_NAME + " listener threw: " + (e && e.message || e)); }
                }
            };
            const tidy = function () {
                asking.busy = false;
                asking.stop = null;
                timers.splice(0).forEach(function (timer) { window.clearTimeout(timer); });
                handles.splice(0).forEach(clearHandle);
            };
            const finishProbe = function () {
                if (settled) { return; }

                settled = true;
                tidy();

                if (rounds === 0) { setResult(WARN, "no " + RESPONSE_NAME + " in " + REQUEST_WAIT_MS + " ms (inconclusive)"); return; }

                const counts = "asked " + (rounds > 1 ? "twice" : "twice, answered once") + ". Taken off beforehand: heard " + heard.cleared
                    + "; takes itself off at the first answer: heard " + heard.leaver + "; the listener after it: " + heard.next + "; the last: " + heard.last;

                if (heard.cleared !== 0 || heard.leaver > 1) { setResult(NO, counts + ". clear() did not take a listener off"); return; }

                if (rounds < 2) { setResult(WARN, counts + " (inconclusive: re-run)"); return; }

                if (heard.leaver === 1 && heard.next === 2 && heard.last === 2) { setResult(YES, counts + ". clear() takes off that listener only, and one taken off during an answer disturbs no other"); return; }

                if (heard.leaver === 1 && heard.next === 1 && heard.last === 2) { setResult(PARTIAL, counts + ". clear() takes off that listener only, but the listener after one that leaves during an answer misses that answer"); return; }

                setResult(PARTIAL, counts + ". Not a pattern this row knows");
            };
            /** The first hearing of each question's answer moves things on: the second question, then the end. */
            const answerBegan = function () {
                if (roundOpen) { return; }

                roundOpen = true;
                rounds += 1;
                timers.push(window.setTimeout(rounds === 1 ? function () {
                    try { ask(); } catch (e) { log("asking a second time threw: " + (e && e.message || e)); finishProbe(); }
                } : finishProbe, REQUEST_SECOND_MS));
            };
            const counting = function (who) {
                return function () {
                    heard[who] += 1;
                    answerBegan();
                };
            };

            asking.busy = true;
            asking.stop = function () {
                if (settled) { return; }

                settled = true;
                tidy();
            };

            try {
                const cleared = bridge.on(RESPONSE_NAME, counting("cleared"));
                let leaver = null;

                handles.push(cleared);
                leaver = bridge.on(RESPONSE_NAME, function () {
                    heard.leaver += 1;
                    clearHandle(leaver);
                    answerBegan();
                });
                handles.push(leaver);
                handles.push(bridge.on(RESPONSE_NAME, counting("next")));
                handles.push(bridge.on(RESPONSE_NAME, counting("last")));
                clearHandle(cleared);
                timers.push(window.setTimeout(finishProbe, REQUEST_WAIT_MS));
                ask();
            } catch (e) {
                settled = true;
                tidy();
                setResult(NO, "threw: " + (e && e.message || e));
            }
        });
    };

    /**
     * The loader's own `game.request`, with the same harmless question, asked twice in the same
     * breath while a listener of this row's own listens for the answer as well -- as the game's
     * page or another app might. Both requests should be answered, in the order asked, and the
     * other listener should hear both answers.
     */
    /** What the two answers say: yes when they came in the order asked and the other listener heard both. */
    const loaderRequestVerdict = function (order, times, others, oks) {
        const inOrder = order.join(",") === "1,2";
        const detail = "asked twice at once: answered after " + times[0] + " and " + times[1] + " ms, " + (inOrder ? "in the order asked" : "NOT in the order asked")
            + "; another listener for the answer heard " + others + "; game.ok says " + oks.join(" and ");

        return { status: inOrder && others === 2 ? YES : PARTIAL, detail: detail };
    };

    const loaderRequestProbe = function (setResult) {
        const game = ACEUIAppLoader.game;

        if (!game || typeof game.request !== "function") { setResult(WARN, "this loader has no game.request"); return; }

        if (!game.available()) { setResult(NO, "no engine to ask"); return; }

        inTurn(setResult, function () {
            const began = Date.now();
            const order = [];
            const times = [];
            let others = 0;
            let handle = null;
            let settled = false;
            const tidy = function () {
                asking.busy = false;
                asking.stop = null;

                if (handle && typeof handle.clear === "function") {
                    try { handle.clear(); } catch (e) { log("clearing a " + RESPONSE_NAME + " listener threw: " + (e && e.message || e)); }
                }

                handle = null;
            };
            const one = function (which) {
                return game.request(REQUEST_NAME, { version: 0 }, { timeoutMs: REQUEST_WAIT_MS }).then(function (answer) {
                    order.push(which);
                    times.push(Date.now() - began);

                    return game.ok(answer);
                });
            };

            asking.busy = true;
            asking.stop = function () {
                if (settled) { return; }

                settled = true;
                tidy();
            };

            try {
                handle = window.engine.on(RESPONSE_NAME, function () { others += 1; });
            } catch (e) {
                settled = true;
                tidy();
                setResult(NO, "threw: " + (e && e.message || e));

                return;
            }

            Promise.all([one(1), one(2)]).then(function (oks) {
                if (settled) { return; }

                settled = true;
                tidy();

                const verdict = loaderRequestVerdict(order, times, others, oks);

                setResult(verdict.status, verdict.detail);
            }, function (error) {
                if (settled) { return; }

                settled = true;
                tidy();
                setResult(NO, "game.request failed (" + (error && error.code) + "): " + (error && error.message || error));
            });
        });
    };

    // ---- the game's storage -----------------------------------------------------------

    /**
     * The game's own key/value storage (`window.STORAGE`, kept in ui_storage.uistorage), which
     * apps keep things in beside the game's HUD layouts and server passwords. Each page holds a
     * copy of all of it, and every save, by anyone, sends every key. So one value that cannot
     * be written out stops every save on the page, the HUD layout's included (read from the
     * game's script, and tried against a copy of it, 2026-12-21). These two rows only read.
     */
    const STORAGE_REQUEST = "UIStorageRequestStorage";
    const STORAGE_OK = "UIStorageCommandsResponse_OK";
    const STORAGE_NAMES_SHOWN = 6;
    const STORAGE_WALK_MAX = 20000;
    const BIG_LOOKALIKE = /^\d+n$/;

    /** The game's storage on this page, or null when there is none of the shape these rows read. */
    const gameStorage = function () {
        const store = window.STORAGE;

        return store && typeof store.get === "function" && store.keys && typeof store.keys[Symbol.iterator] === "function" ? store : null;
    };

    /** A value as the game's script writes it out: JSON, with a BigInt as its digits and an "n". */
    const storageText = function (value) {
        return JSON.stringify(value, function (key, inner) { return typeof inner === "bigint" ? inner.toString() + "n" : inner; });
    };

    /** How many text values inside `value` the game's script will hand back as a BigInt (digits followed by "n"). */
    const bigLookalikes = function (value) {
        const todo = [value];
        let found = 0;
        let seen = 0;

        while (todo.length && seen < STORAGE_WALK_MAX) {
            const item = todo.pop();

            seen += 1;

            if (typeof item === "string") {
                if (BIG_LOOKALIKE.test(item)) { found += 1; }
            } else if (item && typeof item === "object") {
                Object.keys(item).forEach(function (key) { todo.push(item[key]); });
            }
        }

        return found;
    };

    const namesOf = function (names) {
        return names.slice(0, STORAGE_NAMES_SHOWN).join(", ") + (names.length > STORAGE_NAMES_SHOWN ? " and " + (names.length - STORAGE_NAMES_SHOWN) + " more" : "");
    };

    /** What this page's copy of the storage holds, by key, and whether all of it can be saved. Names and sizes only: never a value. */
    const gameStorageCheck = function () {
        const store = gameStorage();

        if (!store) { return { status: WARN, detail: "no game storage on this page" }; }

        const keys = Array.from(store.keys);
        const unsaveable = [];
        const valueless = [];
        let chars = 0;
        let largest = "";
        let largestChars = -1;
        let lookalikes = 0;

        if (!keys.length) { return { status: WARN, detail: "the game's storage has no keys on this page (not loaded yet, or a new file)" }; }

        keys.forEach(function (key) {
            const value = store.get(key);
            let text = "";

            try {
                text = storageText(value);
            } catch (e) {
                unsaveable.push(String(key));

                return;
            }

            if (typeof text !== "string") { valueless.push(String(key)); return; }

            chars += text.length;

            if (text.length > largestChars) { largestChars = text.length; largest = String(key); }

            // a circular value never gets here, so the walk ends
            lookalikes += bigLookalikes(value);
        });

        const summary = keys.length + " keys, " + chars + " characters in all, sent whole at every save; largest: " + largest + " (" + largestChars + ")"
            + (lookalikes ? "; " + lookalikes + " text value(s) of digits and an n, which come back as BigInt" : "");

        if (unsaveable.length) {
            return { status: NO, detail: "cannot be written out: " + namesOf(unsaveable) + ". No save of ANY key works on this page while it is there, the HUD layout's included. " + summary };
        }

        if (valueless.length) {
            return { status: PARTIAL, detail: "hold nothing that can be written (undefined or a function), and are sent to the game with no value: " + namesOf(valueless) + ". " + summary };
        }

        return { status: YES, detail: summary };
    };

    /**
     * The game's script keeps a count of its storage requests that are out
     * (`STORAGE.Client.queue`, by request name) and of the answers it awaits
     * (`STORAGE.Client.pendingHandlers`). It raises the count after it has sent a request and
     * lowers it when the answer comes, so a count found raised with no answer awaited is the
     * mark of an answer that came inside the call: that is how the game was found to answer
     * (2026-12-21), and why the count is no guide to whether a request is out. This row shows
     * the two, beside what `ACEUIAppLoader.persist.storeLoaded()` says. A read only.
     */
    const storageCountCheck = function () {
        const store = gameStorage();

        if (!store) { return { status: WARN, detail: "no game storage on this page" }; }

        const client = store.Client;
        const queue = client ? client.queue : undefined;
        const waiting = client ? client.pendingHandlers : undefined;
        const persist = ACEUIAppLoader.persist;
        const says = persist && typeof persist.storeLoaded === "function" ? "persist.storeLoaded() says " + persist.storeLoaded() : "this loader has no persist.storeLoaded";

        if (!queue || typeof queue !== "object" || !waiting || typeof waiting.size !== "number") {
            return {
                status: PARTIAL,
                detail: "the storage keeps no count of its requests here (Client: " + typeof client + ", queue: " + (queue === null ? "null" : typeof queue)
                    + ", pendingHandlers: " + (waiting && typeof waiting.size === "number" ? "counted" : typeof waiting)
                    + "). " + says
            };
        }

        const out = Object.keys(queue).filter(function (name) { return queue[name] > 0; });

        return {
            status: YES,
            detail: "the game's script counts " + (out.length ? out.length + " request(s) as out (" + namesOf(out) + ")" : "no request as out") + " and awaits "
                + waiting.size + " answer(s)" + (out.length && waiting.size === 0 ? ": counted after they were answered, so the answers came inside the calls" : "") + ". " + says
        };
    };

    /**
     * WHEN the game answers a request for its storage: before the call that asked has returned,
     * or some time after. The game's script raises its count of requests that are out after it
     * has sent one, and lowers it when the answer comes; a count found raised with no answer
     * awaited (2026-12-21) says the answer came first, inside the call. This row asks, as that
     * script does, and says which it is. It also times a promise callback, which is what the
     * script's "data loaded" line in the log waits for. A read only.
     */
    const timing = { stop: null };

    const stopTiming = function () {
        if (timing.stop) { timing.stop(); }
    };

    const storageAnswerProbe = function (setResult) {
        const bridge = window.engine;

        if (!bridge || typeof bridge.on !== "function" || typeof bridge.trigger !== "function") { setResult(NO, "no engine to ask"); return; }

        if (timing.stop) { setResult(WARN, "the question from the run before is still out: re-run in a moment"); return; }

        const began = Date.now();
        let handle = null;
        let timer = 0;
        let inCall = false;
        let heardInCall = false;
        let heardMs = -1;
        let promiseMs = -1;
        let settled = false;
        const tidy = function () {
            timing.stop = null;
            window.clearTimeout(timer);

            if (handle && typeof handle.clear === "function") {
                try { handle.clear(); } catch (e) { log("clearing a storage answer listener threw: " + (e && e.message || e)); }
            }

            handle = null;
        };
        const finishProbe = function () {
            if (settled) { return; }

            settled = true;
            tidy();

            const promise = promiseMs < 0 ? "a promise callback had not run yet" : "a promise callback ran " + promiseMs + " ms later";

            if (heardInCall) { setResult(YES, "answered before the call that asked had returned: the game answers its storage inside the call; " + promise); return; }

            if (heardMs >= 0) { setResult(YES, "answered " + heardMs + " ms after the call that asked had returned; " + promise); return; }

            setResult(WARN, "no answer in " + REQUEST_WAIT_MS + " ms (inconclusive); " + promise);
        };

        timing.stop = function () {
            if (settled) { return; }

            settled = true;
            tidy();
        };

        try {
            handle = bridge.on("UIStorageResponseStorage", function () {
                if (heardInCall || heardMs >= 0) { return; }

                if (inCall) { heardInCall = true; return; }

                heardMs = Date.now() - began;
                // the answer is in: the promise callback has had its chance by the time this timer runs
                timer = window.setTimeout(finishProbe, 0);
            });
            Promise.resolve().then(function () { promiseMs = Date.now() - began; });
            inCall = true;
            bridge.trigger("OnUICommand", STORAGE_REQUEST, { __Type: STORAGE_REQUEST });
            inCall = false;
            timer = window.setTimeout(finishProbe, heardInCall ? 0 : REQUEST_WAIT_MS);
        } catch (e) {
            inCall = false;
            settled = true;
            tidy();
            setResult(NO, "threw: " + (e && e.message || e));
        }
    };

    /** The read from the game that is out, if one is: detach stops its answer being reported. */
    const reading = { busy: false, stop: null };

    const stopReading = function () {
        if (reading.stop) { reading.stop(); }
    };

    /** What the game's answer says against this page's copy: the same keys or not, and which values differ. */
    const storageReadVerdict = function (answer, pageKeys, pageTextOf, ms) {
        const list = answer && answer.storage ? answer.storage.storage : undefined;

        if (!answer || answer.response !== STORAGE_OK) {
            return { status: PARTIAL, detail: "answered in " + ms + " ms with " + String(answer && answer.response) + ": no storage to read (a new file?)" };
        }

        if (!Array.isArray(list)) {
            return { status: PARTIAL, detail: "answered in " + ms + " ms, but not with the list the game's script reads: " + (list === null ? "null" : typeof list) };
        }

        const gameKeys = list.map(function (entry) { return String(entry && entry.key); });
        const onlyGame = gameKeys.filter(function (key) { return pageKeys.indexOf(key) < 0; });
        const onlyPage = pageKeys.filter(function (key) { return gameKeys.indexOf(key) < 0; });
        const changed = list.filter(function (entry) {
            const key = String(entry && entry.key);

            return pageKeys.indexOf(key) >= 0 && pageTextOf(key) !== entry.value;
        }).map(function (entry) { return String(entry.key); });
        const head = "answered in " + ms + " ms with " + gameKeys.length + " keys";

        if (!onlyGame.length && !onlyPage.length && !changed.length) { return { status: YES, detail: head + ": this page's copy holds the same keys and values" }; }

        return {
            status: PARTIAL,
            detail: head + "; this page's copy differs"
                + (onlyGame.length ? "; only in the game's: " + namesOf(onlyGame) : "")
                + (onlyPage.length ? "; only on this page (set, not saved yet): " + namesOf(onlyPage) : "")
                + (changed.length ? "; other value on this page (changed, not saved yet): " + namesOf(changed) : "")
        };
    };

    /**
     * Ask the game for its storage, as its own script does at every page load, and hold the
     * answer against this page's copy. A read only: nothing is set, and `STORAGE` is not told to
     * load again (that would throw away what the page has changed and not saved yet, a moved
     * HUD element for one).
     */
    const storageReadProbe = function (setResult) {
        const game = ACEUIAppLoader.game;
        const store = gameStorage();

        if (!game || typeof game.request !== "function") { setResult(WARN, "this loader has no game.request"); return; }

        if (!store) { setResult(WARN, "no game storage on this page"); return; }

        if (!game.available()) { setResult(NO, "no engine to ask"); return; }

        if (reading.busy) { setResult(WARN, "the read from the run before is still out: re-run in a moment"); return; }

        const began = Date.now();
        let stopped = false;
        const done = function () {
            reading.busy = false;
            reading.stop = null;
        };

        reading.busy = true;
        reading.stop = function () {
            stopped = true;
            done();
        };
        game.request(STORAGE_REQUEST, {}, { timeoutMs: REQUEST_WAIT_MS }).then(function (answer) {
            if (stopped) { return; }

            done();

            const verdict = storageReadVerdict(answer, Array.from(store.keys).map(String), function (key) {
                try { return storageText(store.get(key)); } catch (e) { return undefined; }
            }, Date.now() - began);

            setResult(verdict.status, verdict.detail);
        }, function (error) {
            if (stopped) { return; }

            done();
            setResult(error && error.code === "timeout" ? WARN : NO, "game.request failed (" + (error && error.code) + "): " + (error && error.message || error));
        });
    };

    // ---- the battery ---------------------------------------------------------------

    const CATEGORIES = [
        { cat: "Language & engine", checks: [
            p("WebAssembly", "WebAssembly"),
            f("eval / new Function", dynFunction),
            f("async functions", asyncSupport),
            f("generators", generators),
            f("optional chaining / ??", modernSyntax),
            p("Promise", "Promise"),
            p("Promise.allSettled", "Promise.allSettled"),
            p("Promise.any", "Promise.any"),
            p("BigInt", "BigInt"),
            p("Proxy", "Proxy"),
            p("Reflect", "Reflect"),
            p("Symbol", "Symbol"),
            p("WeakRef", "WeakRef"),
            p("WeakMap", "WeakMap"),
            p("WeakSet", "WeakSet"),
            p("FinalizationRegistry", "FinalizationRegistry"),
            p("Map / Set", "Map"),
            p("Atomics", "Atomics"),
            p("SharedArrayBuffer", "SharedArrayBuffer"),
            p("BigInt64Array", "BigInt64Array"),
            p("globalThis", "globalThis"),
            p("TextEncoder", "TextEncoder"),
            p("TextDecoder", "TextDecoder"),
            p("structuredClone", "structuredClone"),
            p("Intl", "Intl"),
            f("getter and setter on window", windowAccessor),
            f("strict write to a read-only global", strictReadOnly)
        ] },
        { cat: "Timing & scheduling", checks: [
            p("setTimeout", "setTimeout"),
            p("setInterval", "setInterval"),
            p("clearTimeout", "clearTimeout"),
            p("requestAnimationFrame", "requestAnimationFrame"),
            p("cancelAnimationFrame", "cancelAnimationFrame"),
            p("queueMicrotask", "queueMicrotask"),
            p("requestIdleCallback", "requestIdleCallback"),
            p("performance", "performance"),
            p("performance.now", "performance.now"),
            p("performance.mark", "performance.mark"),
            p("performance.memory", "performance.memory"),
            f("Date.now", dateNow),
            p("MessageChannel", "MessageChannel")
        ] },
        { cat: "Storage", checks: [
            p("localStorage", "localStorage"),
            p("sessionStorage", "sessionStorage"),
            p("indexedDB", "indexedDB"),
            p("CacheStorage", "caches"),
            f("document.cookie", cookie),
            f("game storage (this page's copy)", gameStorageCheck),
            f("game storage request count", storageCountCheck),
            active("game storage answer timing", "asking the game for its storage and watching when the answer comes...", storageAnswerProbe),
            active("game storage read from the game", "asking the game for its storage, as its own script does...", storageReadProbe)
        ] },
        { cat: "Network", checks: [
            p("fetch", "fetch"),
            p("XMLHttpRequest", "XMLHttpRequest"),
            p("WebSocket", "WebSocket"),
            p("EventSource", "EventSource"),
            p("navigator.sendBeacon", "navigator.sendBeacon"),
            p("Request / Response", "Response"),
            p("Headers", "Headers"),
            p("AbortController", "AbortController"),
            p("RTCPeerConnection (WebRTC)", "RTCPeerConnection"),
            p("WebTransport", "WebTransport"),
            p("navigator.onLine", "navigator.onLine"),
            active("fetch(data:) round-trip", "probing data: URI...", fetchDataProbe),
            active("WebSocket connect (loopback)", "opening ws to 127.0.0.1...", socketConnectProbe),
            active("XHR to a network host (loopback)", "GET to 127.0.0.1...", xhrConnectProbe)
        ] },
        { cat: "Graphics & pixel path", checks: [
            f("canvas 2d context", canvas2d),
            f("canvas getImageData/putImageData", canvasReadback),
            f("canvas -> PNG data URL", canvasPng),
            f("canvas.toBlob", canvasToBlob),
            p("ImageData", "ImageData"),
            p("ImageBitmap", "ImageBitmap"),
            p("createImageBitmap", "createImageBitmap"),
            p("OffscreenCanvas", "OffscreenCanvas"),
            p("WebGLRenderingContext", "WebGLRenderingContext"),
            f("WebGL", glContext("webgl")),
            f("WebGL2", glContext("webgl2")),
            p("Path2D", "Path2D"),
            p("DOMMatrix", "DOMMatrix"),
            p("devicePixelRatio", "devicePixelRatio"),
            f("SVG elements", svgSupport)
        ] },
        { cat: "Workers & concurrency", checks: [
            p("Worker", "Worker"),
            p("SharedWorker", "SharedWorker"),
            p("Blob", "Blob"),
            p("URL.createObjectURL", "URL.createObjectURL"),
            p("navigator.hardwareConcurrency", "navigator.hardwareConcurrency"),
            active("Blob Worker round-trip", "probing Blob worker...", workerProbe)
        ] },
        { cat: "Media & audio", checks: [
            p("AudioContext", "AudioContext"),
            p("webkitAudioContext", "webkitAudioContext"),
            p("OfflineAudioContext", "OfflineAudioContext"),
            f("HTMLAudioElement.play", audioElement),
            f("video codecs", videoCodecs),
            p("MediaSource", "MediaSource"),
            f("engine audio bridge", engineTrigger)
        ] },
        { cat: "DOM & observers", checks: [
            p("MutationObserver", "MutationObserver"),
            p("Element.matches", "Element.prototype.matches"),
            p("ResizeObserver", "ResizeObserver"),
            p("IntersectionObserver", "IntersectionObserver"),
            p("DOMParser", "DOMParser"),
            p("customElements", "customElements"),
            f("Element.animate", webAnimations),
            f("Element.attachShadow", shadowDom),
            p("CustomEvent", "CustomEvent"),
            p("DocumentFragment", "DocumentFragment"),
            p("HTMLTemplateElement", "HTMLTemplateElement"),
            p("getSelection", "getSelection"),
            p("getComputedStyle", "getComputedStyle"),
            p("matchMedia", "matchMedia"),
            p("URLSearchParams", "URLSearchParams"),
            p("document.fonts", "document.fonts"),
            p("FontFace", "FontFace"),
            f("document.currentScript", scriptAtLoad)
        ] },
        { cat: "Input & events", checks: [
            p("PointerEvent", "PointerEvent"),
            p("KeyboardEvent", "KeyboardEvent"),
            p("WheelEvent", "WheelEvent"),
            p("TouchEvent", "TouchEvent"),
            p("EventTarget", "EventTarget"),
            p("navigator.getGamepads", "navigator.getGamepads"),
            p("Gamepad", "Gamepad")
        ] },
        { cat: "Gameface bridge & telemetry", checks: [
            p("engine", "engine"),
            p("engine.on", "engine.on"),
            p("engine.off", "engine.off"),
            p("engine.trigger", "engine.trigger"),
            p("engine.call", "engine.call"),
            p("engine.BindingsReady", "engine.BindingsReady"),
            p("cohtml", "cohtml"),
            p("HUD (layout store)", "HUD"),
            p("ModelCurrentCar", "ModelCurrentCar"),
            f("Model* globals", modelGlobals)
        ] },
        { cat: "Controls, requests & menu actions", checks: [
            f("element click()", clickMethodCheck),
            f("MouseEvent constructor", mouseEventCheck),
            active("press a stock button", "pressing one of the game's own buttons, off screen...", stockPressProbe),
            f("menu actions", actionsCheck),
            f("menu action repeat", repeatCheck),
            f("ui.action window event", uiActionCheck),
            f("stock navigation switch", stockNavigationCheck),
            f("stock dialog on this page", onThisPage("ks-modaldialog", "the game's dialog")),
            f("stock notifications on this page", onThisPage("ks-notificationpanel", "the game's notification panel")),
            f("stock dialog: what it offers", dialogCheck),
            f("stock notifications: what the panel offers", notificationPanelCheck),
            f("game HUD widgets", gameWidgetsCheck),
            f("game HUD apps: the list in the game's Settings", function () { return settingsListCheck(); }),
            active("scripts: one after another, or together", "eight tiny scripts loaded each of four ways, timed...", function (setResult) { loadTestProbe(setResult); }, true),
            active("scripts together: sizes, events, a missing file", "scripts of very different sizes added together, and the real apps asked for at once...", function (setResult) { loadTest2Probe(setResult); }),
            active("scripts together: errors, own address, forty at once", "eight added together of which one throws and one is refused, then forty...", function (setResult) { loadTest3Probe(setResult); }, true),
            active("stylesheet added with a script: at work when the script runs", "a stylesheet and a script asked for together, and one asked for first...", function (setResult) { lateStyleProbe(setResult); }),
            active("app roots in the game's row", "looking at what stands beside the game's page...", function (setResult) { rowProbe(setResult); }),
            active("something beside the game's page: the page gives way", "a block put in the game's row for a moment, the game's page measured...", function (setResult) { pushProbe(setResult); }, PUSH_HELD_TEXT),
            active("stylesheet rule over an inline style", "five parts with an inline width and a rule asking for another, read a moment apart...", ruleOverInlineProbe),
            active("game HUD widget switched off and on", "one of the game's widgets hidden and shown again, for a moment each...", gameWidgetSwitchProbe),
            f("action listener order", listenerOrderCheck),
            active("navigation section of its own", "three hidden elements in a section of the probe's own, moved between from code...", navigationProbe),
            f("engine.on handle", listenerHandleCheck),
            active("request and answer", "asking the game for its video preset list, twice...", requestProbe),
            active("taking a listener off", "four listeners, one taken off beforehand and one during the answer...", listenerClearProbe),
            active("game.request", "asking twice at once through the loader...", loaderRequestProbe),
            active("a script that stops with an error", "adding this file a second time, and a script that throws...", function (setResult) { scriptErrorProbe(setResult); }, true)
        ] },
        { cat: "Pointer & screen", checks: [
            f("viewport", viewportCheck),
            f("px per rem", remCheck),
            f("screen", screenCheck),
            f("cursor hidden by the HUD", cursorHiddenCheck),
            f("mousemove", moveCheck),
            f("pointer at the right edge", edgeCheck),
            f("pointer jumps", jumpCheck),
            f("window blur / focus", focusCheck),
            f("pointer leaving the document", leaveCheck),
            f("mouse buttons field", buttonsCheck),
            f("right button", rightButtonCheck),
            f("inline pointer-events: none", pointerEventsCheck),
            f("a game widget dragged across an app", gameDragCheck)
        ] },
        { cat: "Layers", checks: [
            f("layers: document order and z-index", layersOrderCheck),
            f("layers: an inner layer reaches out of a root that has none", layersReachCheck),
            f("layers: what keeps a root's inner layers in", layersKeepCheck),
            f("layers: an app raised under the game's layered parts", layersBandCheck),
            f("layers: a root that is not positioned", layersFlexCheck),
            f("layers on this page", layersPageCheck),
            f("layers: an inline style read back", layersInlineCheck),
            f("layers: what the loader's raising goes by", layersRaiseCheck),
            f("moving an element", layersMoveCheck),
            f("an element contains itself", containsCheck),
            f("layers: the game's widgets", layersWidgetsCheck),
            f("layers: a game widget while it is pressed", layersWidgetPressCheck),
            f("layers: a layer written on a game widget", layersWidgetLayerCheck)
        ] },
        { cat: "Telemetry models (live)", checks: [
            f("ModelCurrentCar", inspectModel("ModelCurrentCar")),
            f("ModelTiming", inspectModel("ModelTiming")),
            f("ModelUIState", inspectModel("ModelUIState")),
            f("ModelUISessionState", inspectModel("ModelUISessionState")),
            f("ModelUIRadarState", inspectModel("ModelUIRadarState")),
            f("ModelCarsOnTrack", inspectModel("ModelCarsOnTrack")),
            f("ModelUIDriverState", inspectModel("ModelUIDriverState")),
            f("ModelLeaderboard", inspectModel("ModelLeaderboard"))
        ] }
    ];

    /** The checks flattened in render order, so row N is CHECKS[N]. */
    const CHECKS = [];

    CATEGORIES.forEach(function (category) {
        category.checks.forEach(function (check) { CHECKS.push(check); });
    });

    // ---- model recorder ------------------------------------------------------------

    /**
     * The recorder writes what the HUD models do over a session to the game log, so the
     * research behind an app (ACEAppResearch/research/*.md) can be checked against the
     * game: every change of the slow fields, a summary at every lap boundary, calibration
     * pairs of raw against normalized values, the g vector at the first hard-brake and
     * hard-steer frame of a lap, refuelling as litres per second, the clock against the
     * wall clock, and a heartbeat and a full leaderboard dump on fixed intervals.
     *
     * It is a setting ("Record HUD models to the log") and a button, off by default, and
     * it runs on this panel's frame loop; because the loader starts the app on every HUD
     * page load, a recording carries on through Escape and resume, which a console
     * snippet cannot. Everything it writes carries the "rec:" tag after the app prefix.
     */
    const SETTING_RECORD = "record";
    const REC_TAG = "rec: ";
    const REC_HEARTBEAT_MS = 10000;
    const REC_CLOCK_MS = 60000;
    const REC_RATE_WINDOW_MS = 5000;
    const REC_FULL_DUMP_MS = 30000;
    const REC_ORDER_THROTTLE_MS = 500;
    const REC_CLIP_LEVEL = 0.98;
    const REC_HARD_BRAKE = 0.8;
    const REC_HARD_STEER = 0.5;
    const REC_MIN_SPEED_KMH = 50;
    const REC_BRAKE_STEP_C = 25;
    const REC_TYRE_STEP_C = 5;
    const REC_PRESSURE_STEP = 0.5;
    const REC_REFUEL_MIN_L = 0.05;
    const REC_REFUEL_REPORT_MS = 1000;
    const REC_REFUEL_END_MS = 2000;
    const REC_LINES_AROUND = 3;
    /** Lines either side of the focused one, both sides of it: the window is twice the reach plus the line itself. */
    const REC_SIDES = 2;
    /** How many leaderboard lines the heartbeat shows from the top. */
    const REC_LEADERBOARD_FIRST = 4;
    /** Decimals for seconds and rates in the recorder's lines: whole, tenths, hundredths. */
    const REC_WHOLE = 0;
    const REC_TENTHS = 1;
    const REC_HUNDREDTHS = 2;
    /**
     * A lap boundary, by the rule the delta bar measured (docs/notes.md there): the lap clock back by more
     * than 150 ms and either landing in the first 5 s or dropping by more than a second, or the lap count
     * moving. Any smaller step back is the game correcting its clock (79 of them in 107 s of one
     * multiplayer session, the largest 54 ms): one line each, not a lap summary each (full review, 2026-09-24).
     */
    const REC_LAP_JITTER_MS = 150;
    const REC_LAP_LANDING_MS = 5000;
    const REC_LAP_DROP_MS = 1000;
    /** A lap count moving within this much lap clock after a clock boundary (or of a lap's start) is that boundary, as in the delta bar. */
    const REC_LAP_GRACE_MS = 500;
    /** At most one CLOCK STEP BACK line in this long; the ones between are counted into the next line. */
    const REC_STEP_BACK_GAP_MS = 250;
    const REC_DESCRIBE_DEPTH = 4;
    const REC_DECIMALS = 4;
    const REC_CORNERS = ["tyre_lf", "tyre_rf", "tyre_lr", "tyre_rr"];
    /**
     * The stock UI fetches a model from the engine every frame only while it is in its
     * enabled list (ksUI.Models); the leaderboards, the penalty state and the input axes
     * sit in the disabled list until a stock widget switches them on, and a hidden
     * leaderboard widget never does, so a race can pass with both leaderboards frozen
     * (measured 2026-09-23). Recording switches these on. They are never switched off
     * again: the list is not reference counted, and a stock widget may be relying on it.
     */
    const REC_MODELS = ["ModelLeaderboard", "ModelUIRealtimeLeaderboard", "ModelUIPenaltyState", "ModelUIExInputsAxii"];
    /** The engine event every UI notification (penalties, flags, race control) arrives on; the car-status kind comes in bursts and is skipped. */
    const NOTIFICATION_EVENT = "UINotification";
    const CAR_NOTIFICATION_TYPE = "UINotificationType_Car";
    const TYPE_KEY = "__Type";
    const MS_PER_S = 1000;

    /** A value as text for the log: like JSON, minus the game's __Type tags, numbers to four decimals. */
    const describe = function (value, depth) {
        const level = depth || 0;
        const t = typeof value;

        if (value === null) { return "null"; }
        if (value === undefined) { return "undefined"; }
        if (t === "number") {
            if (value !== value) { return "NaN"; }
            if (Math.floor(value) === value) { return String(value); }

            return String(parseFloat(value.toFixed(REC_DECIMALS)));
        }
        if (t === "boolean") { return String(value); }
        if (t === "string") { return "\"" + value + "\""; }
        if (t !== "object") { return t; }
        if (level >= REC_DESCRIBE_DEPTH) { return Array.isArray(value) ? "[...]" : "{...}"; }
        if (Array.isArray(value)) {
            return "[" + value.map(function (item) { return describe(item, level + 1); }).join(",") + "]";
        }

        const parts = [];

        Object.keys(value).forEach(function (key) {
            if (key !== TYPE_KEY) { parts.push(key + ":" + describe(value[key], level + 1)); }
        });

        return "{" + parts.join(",") + "}";
    };

    const recLog = function (text) { log(REC_TAG + text); };

    const pickFields = function (source, names) {
        const out = {};

        if (!source) { return null; }

        names.forEach(function (name) { out[name] = source[name]; });

        return out;
    };

    const stat = function () { return { min: Infinity, max: -Infinity, n: 0 }; };

    const feed = function (s, v) {
        if (typeof v !== "number" || v !== v) { return; }
        if (v < s.min) { s.min = v; }
        if (v > s.max) { s.max = v; }

        s.n += 1;
    };

    const statText = function (s) { return s.n ? describe(s.min) + ".." + describe(s.max) : "-"; };

    /** Log when `value` changes; `context` rides along on the line without counting as a change. */
    const watch = function (rec, key, value, label, context) {
        const text = describe(value);

        if (rec.last[key] === text) { return; }

        const first = !(key in rec.last);

        rec.last[key] = text;
        recLog((first ? "initial " : "changed ") + label + ": " + text + (context ? " at " + describe(context) : ""));
    };

    /** Count how often a model's signature changes inside the rate window. */
    const bump = function (rec, model, signature) {
        const key = "sig_" + model;

        if (rec.last[key] === signature) { return; }

        rec.last[key] = signature;
        rec.rates[model] = (rec.rates[model] || 0) + 1;
    };

    const note = function (bag, value) {
        const k = describe(value);

        bag[k] = (bag[k] || 0) + 1;
    };

    const newLap = function (now, fuel) {
        const corners = {};

        REC_CORNERS.forEach(function (c) {
            corners[c] = {
                bt: stat(), bn: stat(), bp: stat(), tt: stat(), tn: stat(), tl: stat(), tc: stat(), tr: stat(),
                nl: stat(), nc: stat(), nr: stat(), pr: stat(), pn: stat(), slip: stat(), lock: 0
            };
        });

        return {
            startedAt: now, frames: 0, ffb: stat(), ffbClip: 0, ffbOver: 0, ffbChanges: 0, ffbLast: null,
            g: { x: stat(), y: stat(), z: stat() }, steerDeg: stat(), steerPct: stat(), corners: corners,
            brakeSample: false, steerSample: false, fuelAtStart: fuel
        };
    };

    const recCreate = function () {
        return {
            running: false,
            startedAt: 0,
            frames: 0,
            lastHeartbeat: 0,
            lastClock: 0,
            lastFullDump: 0,
            orderChanges: 0,
            orderLoggedAt: 0,
            last: {},           // last seen text of each slow field, by key
            lap: null,          // per-lap accumulators
            rates: {},          // per-model change counters in the current window
            ratesText: "",
            rateWindowAt: 0,
            seen: { state: {}, color_override: {}, car_location: {}, rt_car_location: {}, lb_car_location: {} },
            calib: {},          // buckets already logged, per corner per quantity
            pitFuel: null,      // refuelling bookkeeping while in the pit lane
            lapTimePrev: -1,
            lapCountPrev: null,
            timersSet: false,   // the CLOCK, heartbeat and dump timers are set from the first frame with a car
            boundaryClock: null, // the lap clock on the frame of the last boundary, for the late count's grace
            stepBackAt: 0,      // when the last CLOCK STEP BACK line was written
            stepBacksSkipped: 0, // the step backs since then that were not
            notices: null       // engine.on handle for UINotification while recording
        };
    };

    /** A UI notification, whole, with where in the lap it arrived: the record a penalty rule is built from. */
    const onNotice = function (rec, message) {
        const car = window.ModelCurrentCar;

        if (!message || message.type === CAR_NOTIFICATION_TYPE) { return; }

        recLog("NOTICE " + describe(message) + " at " + describe({ npos: car ? car.npos : undefined, lapMs: car ? car.current_lap_time_ms : undefined,
            location: car ? car.car_location : undefined, invalid: window.ModelTiming ? window.ModelTiming.invalid : undefined }));
    };

    const listenForNotices = function (rec) {
        if (rec.notices || !window.engine || typeof window.engine.on !== "function") { return; }

        rec.notices = window.engine.on(NOTIFICATION_EVENT, function (message) { onNotice(rec, message); });
    };

    const stopListeningForNotices = function (rec) {
        if (rec.notices && typeof rec.notices.clear === "function") { rec.notices.clear(); }

        rec.notices = null;
    };

    const lapSummary = function (rec, car, now, why) {
        const L = rec.lap;

        if (!L) { return; }

        const secs = (now - L.startedAt) / MS_PER_S;

        recLog("---- lap summary (" + why + "): " + secs.toFixed(REC_TENTHS) + " s, " + L.frames + " frames, " + (L.frames / (secs || 1)).toFixed(REC_TENTHS) + " fps");
        recLog("ffb_strength " + statText(L.ffb) + " changes=" + L.ffbChanges + " frames>=" + REC_CLIP_LEVEL + ": " + L.ffbClip
            + " frames>1.0: " + L.ffbOver + " multiplier=" + describe(car ? car.car_ffb_mupliplier : undefined));
        recLog("g_forces x " + statText(L.g.x) + " y " + statText(L.g.y) + " z " + statText(L.g.z));
        recLog("steer_degrees " + statText(L.steerDeg) + " steering_percent " + statText(L.steerPct)
            + " car_steer_lock=" + describe(car ? car.car_steer_lock : undefined) + " input_steer_lock=" + describe(car ? car.input_steer_lock : undefined));
        recLog("fuel at lap start=" + describe(L.fuelAtStart) + " now=" + describe(car ? car.fuel_liter_current_quantity : undefined)
            + " used=" + describe(car ? car.fuel_liter_used : undefined) + " per_lap=" + describe(car ? car.fuel_liter_per_lap : undefined)
            + " laps_possible=" + describe(car ? car.laps_possible_with_fuel : undefined));
        REC_CORNERS.forEach(function (c) {
            const s = L.corners[c];

            recLog(c + " brakeC " + statText(s.bt) + " brakeNorm " + statText(s.bn) + " brakePress " + statText(s.bp)
                + " | tyreC " + statText(s.tt) + " core.n " + statText(s.tn) + " L/C/R C " + statText(s.tl) + " " + statText(s.tc) + " " + statText(s.tr)
                + " L/C/R n " + statText(s.nl) + " " + statText(s.nc) + " " + statText(s.nr) + " | press " + statText(s.pr) + " press.n " + statText(s.pn)
                + " | slip " + statText(s.slip) + " lockFrames=" + s.lock);
        });
        recLog("seen state=" + describe(rec.seen.state) + " color_override=" + describe(rec.seen.color_override)
            + " car_location(car)=" + describe(rec.seen.car_location) + " rt.car_location=" + describe(rec.seen.rt_car_location)
            + " lb.car_location=" + describe(rec.seen.lb_car_location));
    };

    /** One (raw, normalized) pair per bucket of the raw value, so the mapping can be fitted. */
    const calibrate = function (rec, corner, kind, raw, normalized, step) {
        if (typeof raw !== "number" || typeof normalized !== "number") { return; }

        const key = corner + "." + kind;
        const bucket = Math.floor(raw / step);

        // each bucket once per key: a value hovering on a boundary crossed it every frame (full review, 2026-09-24)
        if (!rec.calib[key]) { rec.calib[key] = {}; }

        if (rec.calib[key][bucket]) { return; }

        rec.calib[key][bucket] = true;
        recLog("calib " + key + ": raw=" + describe(raw) + " normalized=" + describe(normalized));
    };

    const flushOrder = function (rec, now, why) {
        if (rec.orderChanges > 0 && ("rt_order" in rec.last)) {
            recLog("realtime order now (" + why + "): " + rec.last.rt_order + " [" + rec.orderChanges + " reorders since the last line]");
            rec.orderChanges = 0;
            rec.orderLoggedAt = now;
        }
    };

    const heartbeat = function (rec, now, car, timing, rt, lb, cot) {
        recLog("== heartbeat t+" + ((now - rec.startedAt) / MS_PER_S).toFixed(REC_WHOLE) + "s frames=" + rec.frames);
        recLog("car: " + describe(pickFields(car, ["speed", "gear", "rpm", "npos", "npos_perc", "current_lap_time_ms", "predicted_lap_time_ms",
            "delta_time_ms", "delta_time_ms_ui", "delta_time_drivername", "car_location", "is_player_car", "has_focused_car", "ffb_strength",
            "steering_percent", "steer_degrees", "g_forces", "gas_percent", "brake_percent", "air_temperature_c", "fuel_liter_current_quantity",
            "fuel_liter_per_lap", "instantaneous_fuel_liter_per_km", "laps_possible_with_fuel"])));
        recLog("timing: " + describe(timing));
        recLog("input axes: " + describe(window.ModelUIExInputsAxii));
        recLog("delta pair: delta_time_ms=" + describe(car ? car.delta_time_ms : undefined) + " delta_current=" + describe(timing ? timing.delta_current : undefined)
            + " delta_current_p=" + describe(timing ? timing.delta_current_p : undefined) + " delta_last_p=" + describe(timing ? timing.delta_last_p : undefined));

        if (rt && rt.lines) {
            let focusedIndex = -1;

            rt.lines.forEach(function (line, i) { if (line.focused) { focusedIndex = i; } });

            const from = Math.max(0, focusedIndex - REC_LINES_AROUND);

            recLog("realtime lines=" + rt.lines.length + " focusedIndex=" + focusedIndex + " around: " + describe(rt.lines.slice(from, from + REC_SIDES * REC_LINES_AROUND + 1)));
        } else {
            recLog("realtime leaderboard: missing");
        }

        if (lb && lb.lines) {
            recLog("leaderboard lines=" + lb.lines.length + " first" + REC_LEADERBOARD_FIRST + ": " + describe(lb.lines.slice(0, REC_LEADERBOARD_FIRST).map(function (l) {
                return pickFields(l, ["pos", "car_number", "car_location", "time_diff", "last_lap_time", "best_lap_time", "total_laps", "num_pits",
                    "state", "color_override", "tyre_compound", "mandatory_pitstops_countdown"]);
            })));
        } else {
            recLog("leaderboard: missing");
        }

        if (cot && cot.cars_on_track) {
            let mine = null;

            cot.cars_on_track.forEach(function (c) { if (c.is_focused) { mine = c; } });
            recLog("cars_on_track n=" + cot.cars_on_track.length + " focused=" + describe(mine)
                + " offsets=" + describe(pickFields(cot, ["focused_car_angle", "trackmap_offset_x", "trackmap_offset_y"])));
        } else {
            recLog("cars on track: missing");
        }

        if (rec.ratesText) { recLog("changes per " + (REC_RATE_WINDOW_MS / MS_PER_S) + " s window (last full window): " + rec.ratesText); }
    };

    /** Every line of every leaderboard model, compact: lapped cars, pit cars and the far end of the field too. */
    const fullDump = function (rec, now, rt, lb, cot, radar) {
        recLog("== full dump t+" + ((now - rec.startedAt) / MS_PER_S).toFixed(REC_WHOLE) + "s");

        if (rt && rt.lines) {
            recLog("realtime all: " + describe(rt.lines.map(function (l) {
                return [l.pos, l.car_number, l.focused ? "F" : "", l.lapped, l.time_gap, l.car_location, l.lap_count, l.state, l.color_override,
                    l.mandatory_pitstops_countdown, l.penalties, l.racePosition];
            })) + " (pos, number, focused, lapped, time_gap, car_location, lap_count, state, color_override, mandatory_pitstops_countdown, penalties, racePosition)");
        }

        if (lb && lb.lines) {
            recLog("leaderboard all: " + describe(lb.lines.map(function (l) {
                return [l.pos, l.car_number, l.focused ? "F" : "", l.time_diff, l.total_time, l.total_laps, l.car_location, l.state, l.color_override,
                    l.num_pits, l.mandatory_pitstops_countdown, l.last_lap_time, l.best_lap_time, l.tyre_compound, l.penalties];
            })) + " (pos, number, focused, time_diff, total_time, total_laps, car_location, state, color_override, num_pits, mandatory_pitstops_countdown, last, best, tyre_compound, penalties)");
        }

        if (cot && cot.cars_on_track) {
            recLog("cars_on_track all: " + describe(cot.cars_on_track.map(function (c) {
                return [c.car_number, c.car_position, c.is_focused ? "F" : "", c.coord_x, c.coord_y, c.car_laps_from_leader, c.in_pit, c.car_angle, c.multiplier];
            })) + " (number, position, focused, x, y, laps_from_leader, in_pit, angle, multiplier)");
        }

        if (radar) {
            recLog("radar: " + describe(pickFields(radar, ["is_visible", "opponents_num", "opacity", "max_opponent_opacity", "left_sign", "right_sign"]))
                + " opponents=" + describe(radar.opponents_data));
        }
    };

    const recordTyres = function (rec, L, car) {
        REC_CORNERS.forEach(function (c) {
            const ty = car[c];
            const s = L.corners[c];

            if (!ty) { return; }

            feed(s.bt, ty.brake_temperature_c); feed(s.bn, ty.brake_normalized_temperature); feed(s.bp, ty.brake_pressure);
            feed(s.tt, ty.tyre_temperature_c); feed(s.tn, ty.tyre_normalized_temperature_core);
            feed(s.tl, ty.tyre_temperature_left); feed(s.tc, ty.tyre_temperature_center); feed(s.tr, ty.tyre_temperature_right);
            feed(s.nl, ty.tyre_normalized_temperature_left); feed(s.nc, ty.tyre_normalized_temperature_center); feed(s.nr, ty.tyre_normalized_temperature_right);
            feed(s.pr, ty.tyre_pression); feed(s.pn, ty.tyre_normalized_pressure); feed(s.slip, ty.slip);

            if (ty.lock) { s.lock += 1; }

            calibrate(rec, c, "brake", ty.brake_temperature_c, ty.brake_normalized_temperature, REC_BRAKE_STEP_C);
            calibrate(rec, c, "tyreCore", ty.tyre_temperature_c, ty.tyre_normalized_temperature_core, REC_TYRE_STEP_C);
            calibrate(rec, c, "tyreLeft", ty.tyre_temperature_left, ty.tyre_normalized_temperature_left, REC_TYRE_STEP_C);
            calibrate(rec, c, "pressure", ty.tyre_pression, ty.tyre_normalized_pressure, REC_PRESSURE_STEP);
        });
    };

    /** Refuelling in the pit lane: one line per second of rise and one when it ends. */
    const recordRefuel = function (rec, now, car) {
        const inPits = car.car_location === "Pitlane";
        const litres = car.fuel_liter_current_quantity;
        const pitTime = car.pit_info ? car.pit_info.time_in_pits : undefined;

        if (inPits && typeof litres === "number") {
            if (!rec.pitFuel) {
                rec.pitFuel = { enteredAt: now, entered: litres, riseAt: 0, riseFrom: 0, last: litres, lastAt: now, reportedAt: 0 };
                recLog("pit lane entered with fuel=" + describe(litres) + " time_in_pits=" + describe(pitTime));

                return;
            }

            const F = rec.pitFuel;

            if (litres > F.last + REC_REFUEL_MIN_L) {
                if (!F.riseAt) {
                    F.riseAt = now;
                    F.riseFrom = F.last;
                    recLog("REFUEL started at fuel=" + describe(F.last) + " time_in_pits=" + describe(pitTime));
                }

                F.last = litres;
                F.lastAt = now;

                if (now - F.reportedAt >= REC_REFUEL_REPORT_MS) {
                    const dt = (now - F.riseAt) / MS_PER_S;

                    F.reportedAt = now;
                    recLog("REFUEL: " + describe(F.riseFrom) + " -> " + describe(litres) + " L in " + dt.toFixed(REC_HUNDREDTHS) + " s = " + describe((litres - F.riseFrom) / (dt || 1)) + " L/s");
                }
            } else if (F.riseAt && now - F.lastAt > REC_REFUEL_END_MS) {
                const dt = (F.lastAt - F.riseAt) / MS_PER_S;

                recLog("REFUEL ended: " + describe(F.riseFrom) + " -> " + describe(F.last) + " L in " + dt.toFixed(REC_HUNDREDTHS) + " s = "
                    + describe((F.last - F.riseFrom) / (dt || 1)) + " L/s time_in_pits=" + describe(pitTime));
                F.riseAt = 0;
            }
        } else if (rec.pitFuel && !inPits) {
            const F = rec.pitFuel;

            if (F.riseAt) {
                recLog("REFUEL ended (left pit lane): " + describe(F.riseFrom) + " -> " + describe(F.last) + " L in " + ((F.lastAt - F.riseAt) / MS_PER_S).toFixed(REC_HUNDREDTHS) + " s");
            }

            recLog("pit lane left with fuel=" + describe(litres) + " after " + ((now - F.enteredAt) / MS_PER_S).toFixed(REC_TENTHS) + " s (entered with " + describe(F.entered) + ")");
            rec.pitFuel = null;
        }
    };

    /** The slow fields: a line per change, with the context that places it in the lap. */
    const recordChanges = function (rec, now, car, timing, session, rt, lb, cot, lapMs) {
        const lf = car.low_frequency;

        if (timing) {
            watch(rec, "splits", { splits: timing.splits, splits_p: timing.splits_p, invalid: timing.invalid }, "timing.splits", { npos: car.npos, lapMs: lapMs });
            watch(rec, "timing_rest", pickFields(timing, ["last", "delta_last", "delta_last_p", "best", "ideal", "total", "invalid"]), "timing last/best/ideal/total/invalid");

            if (typeof timing.current === "string" && !("curfmt" in rec.last)) {
                rec.last.curfmt = "1";
                recLog("timing.current format sample: " + describe(timing.current) + " delta_current=" + describe(timing.delta_current));
            }
        }

        watch(rec, "location", car.car_location, "car_location", { time_in_pits: car.pit_info ? car.pit_info.time_in_pits : undefined, npos: car.npos, lapMs: lapMs });
        // without time_in_pits, which counts down every frame of a stop: a line per change of what the stop is for
        const pit = car.pit_info && typeof car.pit_info === "object" ? Object.assign({}, car.pit_info) : car.pit_info;

        if (pit && typeof pit === "object") { delete pit.time_in_pits; }

        watch(rec, "pit_info", pit, "pit_info", { time_in_pits: car.pit_info ? car.pit_info.time_in_pits : undefined });
        watch(rec, "lowfreq", pickFields(lf, ["total_lap_count", "current_pos", "total_drivers", "last_laptime_ms", "best_laptime_ms", "is_last_lap",
            "mandatory_pitstops_done", "race_cut_gained_time_ms", "race_cut_current_delta", "performance_mode_name", "flags", "distance_to_deadline"]),
            "low_frequency", { lapMs: lapMs, npos: car.npos, time_left_ms: session ? session.time_left_ms : undefined });
        watch(rec, "driverstate", window.ModelUIDriverState, "ModelUIDriverState");
        watch(rec, "penaltystate", window.ModelUIPenaltyState, "ModelUIPenaltyState");
        watch(rec, "wrongway", { is_wrong_way: car.is_wrong_way, control_locked: typeof car.control_lock_time === "number" && car.control_lock_time > 0, is_drs_available: car.is_drs_available },
            "wrong way / control lock / drs", { control_lock_time: car.control_lock_time });
        watch(rec, "cleared", car.cleared_mandatory_pitstops_count, "cleared_mandatory_pitstops_count");
        watch(rec, "ffbmul", car.car_ffb_mupliplier, "car_ffb_mupliplier");
        watch(rec, "perlap", car.fuel_liter_per_lap, "fuel_liter_per_lap",
            { laps_possible: car.laps_possible_with_fuel, used: car.fuel_liter_used, quantity: car.fuel_liter_current_quantity, lapMs: lapMs, location: car.car_location });
        watch(rec, "air", car.air_temperature_c, "air_temperature_c");
        watch(rec, "compounds", { front: car.tyre_lf ? car.tyre_lf.tyre_compound_front : undefined, rear: car.tyre_lf ? car.tyre_lf.tyre_compound_rear : undefined }, "tyre compounds");

        if (session) {
            watch(rec, "pitwindow", pickFields(session, ["pitstop_window_ranges", "current_pitstop_window_index", "is_current_pitstop_window_open",
                "pitstop_window_requires_tyre_change", "pitstop_window_requires_refuelling"]),
                "pit window", { time_left_ms: session.time_left_ms, pitstop_window_time_ms: session.pitstop_window_time_ms, pitstop_window_time: session.pitstop_window_time, lapMs: lapMs });
            watch(rec, "session", pickFields(session, ["session_name", "event_id", "session_id", "phase_name", "initial_grip", "initial_weather", "total_lap", "current_lap",
                "lap_length_km", "end_session_flag", "lights_on", "lights_mode"]), "session");
            // the session clock's string ticks every second: its format is sampled once, the clock itself is on the CLOCK line
            if (typeof session.time_left === "string" && !("timeleft_fmt" in rec.last)) {
                rec.last.timeleft_fmt = "1";
                recLog("session.time_left format sample: " + describe(session.time_left));
            }
            watch(rec, "timeleft_zero", typeof session.time_left_ms === "number" && session.time_left_ms <= 0, "session clock at or below zero",
                { time_left_ms: session.time_left_ms, is_last_lap: lf ? lf.is_last_lap : undefined, total_lap_count: lf ? lf.total_lap_count : undefined,
                    current_lap: session.current_lap, total_lap: session.total_lap, lapMs: lapMs, npos: car.npos, phase: session.phase_name });
            watch(rec, "nextsession", pickFields(session, ["has_next_session", "show_waiting_for_players", "disconnected_from_server"]),
                "next session / waiting", { time_to_next_session: session.time_to_next_session, wait_time: session.wait_time });
        }

        if (rt && rt.lines) {
            // reorders: at most one line per half second, carrying the count it stands for
            const order = rt.lines.map(function (l) { return l.car_number + (l.focused ? "*" : "") + ":" + l.pos + ":" + l.lapped; }).join(" ");

            if (rec.last.rt_order !== order) {
                const first = !("rt_order" in rec.last);

                rec.last.rt_order = order;
                rec.orderChanges += 1;

                if (first || now - rec.orderLoggedAt >= REC_ORDER_THROTTLE_MS) {
                    recLog((first ? "initial " : "changed ") + "realtime order (number*focused:pos:lapped): " + order
                        + (rec.orderChanges > 1 ? " [" + rec.orderChanges + " reorders since the last line]" : "")
                        + " at " + describe({ lapMs: lapMs, npos: car.npos, phase: session ? session.phase_name : undefined }));
                    rec.orderLoggedAt = now;
                    rec.orderChanges = 0;
                }
            }

            bump(rec, "realtime_gap", rt.lines.map(function (l) { return l.time_gap; }).join("|"));
            rt.lines.forEach(function (l) { note(rec.seen.state, l.state); note(rec.seen.color_override, l.color_override); note(rec.seen.rt_car_location, l.car_location); });
        }

        if (lb && lb.lines) {
            bump(rec, "leaderboard", lb.lines.map(function (l) { return l.pos + l.time_diff + l.car_location; }).join("|"));
            lb.lines.forEach(function (l) { note(rec.seen.lb_car_location, l.car_location); });
        }

        if (cot && cot.cars_on_track) {
            let mine = null;

            cot.cars_on_track.forEach(function (c) { if (c.is_focused) { mine = c; } });
            bump(rec, "cars_on_track", mine ? mine.coord_x + "," + mine.coord_y : "");
        }

        note(rec.seen.car_location, car.car_location);
        bump(rec, "npos", car.npos);
        bump(rec, "ffb", car.ffb_strength);
        bump(rec, "tyre_temp", car.tyre_lf ? car.tyre_lf.tyre_temperature_c : "");
        bump(rec, "brake_temp", car.tyre_lf ? car.tyre_lf.brake_temperature_c : "");
        bump(rec, "g_forces", car.g_forces ? car.g_forces.x + "," + car.g_forces.z : "");
        bump(rec, "fuel", car.fuel_liter_current_quantity);
        bump(rec, "delta_time_ms", car.delta_time_ms);
        bump(rec, "timing.current", timing ? timing.current : "");
        bump(rec, "frames", rec.frames);

        if (now - rec.rateWindowAt > REC_RATE_WINDOW_MS) {
            if (rec.rateWindowAt) { rec.ratesText = describe(rec.rates); }

            rec.rateWindowAt = now;
            rec.rates = {};
        }
    };

    /** One frame of recording; `now` is the frame clock in ms. */
    const recFrame = function (rec, now) {
        const car = window.ModelCurrentCar;
        const timing = window.ModelTiming;
        const session = window.ModelUISessionState;
        const rt = window.ModelUIRealtimeLeaderboard;
        const lb = window.ModelLeaderboard;
        const cot = window.ModelCarsOnTrack;
        const radar = window.ModelUIRadarState;

        rec.frames += 1;

        if (!car) {
            if (now - rec.lastHeartbeat > REC_HEARTBEAT_MS) {
                rec.lastHeartbeat = now;
                recLog("ModelCurrentCar missing");
            }

            return;
        }

        // the timers run from the recording's first frame with a car, not from the page's clock at zero: the
        // CLOCK line (with the session ids) comes at once, the heartbeat and the dump one interval later
        // (second review, 2026-09-24: after every Escape/resume the first CLOCK line came a minute late)
        if (!rec.timersSet) {
            rec.timersSet = true;
            rec.lastClock = now - REC_CLOCK_MS - 1;
            rec.lastHeartbeat = now;
            rec.lastFullDump = now;
        }

        if (!rec.startedAt) { rec.startedAt = now; }

        if (!rec.lap) {
            rec.lap = newLap(now, car.fuel_liter_current_quantity);
            recLog("start: " + describe(pickFields(car, ["car_location", "npos", "current_lap_time_ms", "fuel_liter_current_quantity", "g_forces", "steer_degrees",
                "steering_percent", "car_steer_lock", "input_steer_lock", "car_ffb_mupliplier", "speed", "focused_car_id", "player_car_id", "is_player_car"])));
            recLog("models present: " + describe({ timing: Boolean(timing), session: Boolean(session), realtime: Boolean(rt && rt.lines), leaderboard: Boolean(lb && lb.lines),
                cars_on_track: Boolean(cot && cot.cars_on_track), radar: Boolean(radar), driver_state: Boolean(window.ModelUIDriverState) }));
        }

        const lapMs = car.current_lap_time_ms;
        const lapCount = car.low_frequency && typeof car.low_frequency.total_lap_count === "number" ? car.low_frequency.total_lap_count : null;
        const stepBack = typeof lapMs === "number" && rec.lapTimePrev >= 0 && lapMs < rec.lapTimePrev;
        const clockWrapped = stepBack && lapMs < rec.lapTimePrev - REC_LAP_JITTER_MS && (lapMs < REC_LAP_LANDING_MS || rec.lapTimePrev - lapMs > REC_LAP_DROP_MS);
        // the lap count's rule as the delta bar has it: moving in a lap's first moments, or within them after
        // the clock's own boundary (a count a frame late), it is that boundary, not a lap of one frame
        const clockNow = typeof lapMs === "number" ? lapMs : (rec.lapTimePrev >= 0 ? rec.lapTimePrev : null);
        const justStarted = clockNow !== null && clockNow < REC_LAP_GRACE_MS;
        const justWrapped = rec.boundaryClock !== null && clockNow !== null && clockNow >= rec.boundaryClock && clockNow - rec.boundaryClock < REC_LAP_GRACE_MS;
        const countMoved = lapCount !== null && rec.lapCountPrev !== null && lapCount !== rec.lapCountPrev && !justStarted && !justWrapped;

        if (clockWrapped || countMoved) {
            recLog("LAP BOUNDARY: lap clock " + rec.lapTimePrev + " -> " + describe(lapMs) + " npos=" + describe(car.npos) + " location=" + describe(car.car_location)
                + " timing=" + describe(timing) + " lowfreq=" + describe(pickFields(car.low_frequency, ["total_lap_count", "last_laptime_ms", "best_laptime_ms", "is_last_lap"])));
            lapSummary(rec, car, now, "lap boundary");
            rec.lap = newLap(now, car.fuel_liter_current_quantity);
            rec.boundaryClock = typeof lapMs === "number" ? lapMs : null;
        } else if (stepBack && now - rec.stepBackAt < REC_STEP_BACK_GAP_MS) {
            // a clock stepping back every frame would be a line a frame: counted into the next line instead
            rec.stepBacksSkipped += 1;
        } else if (stepBack) {
            // the game correcting its clock: one line, in the fields the replay extractor reads
            recLog("CLOCK STEP BACK: lap clock " + rec.lapTimePrev + " -> " + lapMs + " location=" + describe(car.car_location)
                + " invalid=" + describe(timing ? timing.invalid : undefined) + " total_lap_count:" + describe(lapCount)
                + (rec.stepBacksSkipped ? " (" + rec.stepBacksSkipped + " more since the last line)" : ""));
            rec.stepBackAt = now;
            rec.stepBacksSkipped = 0;
        }

        // a frame without the clock keeps the last one, as the delta bar does: forgetting it lost the next wrap
        if (typeof lapMs === "number") { rec.lapTimePrev = lapMs; }

        if (lapCount !== null) { rec.lapCountPrev = lapCount; }

        const L = rec.lap;

        L.frames += 1;
        recordChanges(rec, now, car, timing, session, rt, lb, cot, lapMs);

        const ffb = car.ffb_strength;

        feed(L.ffb, ffb);

        if (typeof ffb === "number") {
            if (ffb !== L.ffbLast) { L.ffbChanges += 1; L.ffbLast = ffb; }
            if (Math.abs(ffb) >= REC_CLIP_LEVEL) { L.ffbClip += 1; }
            if (Math.abs(ffb) > 1) { L.ffbOver += 1; }
        }

        if (car.g_forces) { feed(L.g.x, car.g_forces.x); feed(L.g.y, car.g_forces.y); feed(L.g.z, car.g_forces.z); }

        feed(L.steerDeg, car.steer_degrees);
        feed(L.steerPct, car.steering_percent);

        if (!L.brakeSample && car.brake_percent >= REC_HARD_BRAKE && car.speed > REC_MIN_SPEED_KMH) {
            L.brakeSample = true;
            recLog("SIGN hard brake: brake=" + describe(car.brake_percent) + " speed=" + car.speed + " g=" + describe(car.g_forces)
                + " slip lf/rf=" + describe(car.tyre_lf ? car.tyre_lf.slip : undefined) + "/" + describe(car.tyre_rf ? car.tyre_rf.slip : undefined));
        }

        if (!L.steerSample && Math.abs(car.steering_percent) >= REC_HARD_STEER && car.speed > REC_MIN_SPEED_KMH) {
            L.steerSample = true;
            recLog("SIGN hard steer: steering_percent=" + describe(car.steering_percent) + " steer_degrees=" + car.steer_degrees + " speed=" + car.speed
                + " g=" + describe(car.g_forces) + " (note which way the car was turning)");
        }

        recordTyres(rec, L, car);
        recordRefuel(rec, now, car);

        if (now - rec.lastClock > REC_CLOCK_MS) {
            rec.lastClock = now;
            recLog("CLOCK wall=" + new Date().toISOString() + " car=" + car.time_of_day_hours + ":" + car.time_of_day_minutes + ":" + car.time_of_day_seconds
                + " session=" + (session ? session.time_of_day_hours + ":" + session.time_of_day_minutes + ":" + session.time_of_day_seconds : "?")
                + " time_left_ms=" + describe(session ? session.time_left_ms : undefined) + " event_id=" + describe(session ? session.event_id : undefined) + " session_id=" + describe(session ? session.session_id : undefined) + " air=" + describe(car.air_temperature_c)
                + " initial_weather=" + describe(session ? session.initial_weather : undefined) + " initial_grip=" + describe(session ? session.initial_grip : undefined));
        }

        if (now - rec.lastHeartbeat > REC_HEARTBEAT_MS) {
            rec.lastHeartbeat = now;
            flushOrder(rec, now, "heartbeat");
            heartbeat(rec, now, car, timing, rt, lb, cot);
        }

        if (now - rec.lastFullDump > REC_FULL_DUMP_MS) {
            rec.lastFullDump = now;
            fullDump(rec, now, rt, lb, cot, radar);
        }
    };

    /** Ask the stock UI to stream the models it leaves off until a widget wants them. */
    const enableModels = function () {
        const models = window.ksUI && window.ksUI.Models;

        if (!models || typeof models.enable !== "function") {
            recLog("ksUI.Models not present: the on-demand models stay as the page left them");

            return;
        }

        REC_MODELS.forEach(function (name) {
            if (models.Disabled && models.Disabled.indexOf(name) >= 0) {
                models.enable(name);
                recLog("enabled model " + name);
            }
        });
    };

    const recStart = function (rec, now) {
        if (rec.running) { return; }

        // a new recording starts from nothing: switched off and on in one page load, the laps, the fuel,
        // the frames and the last-seen values of the one before would be carried into it (full review, 2026-09-24)
        const fresh = recCreate();

        Object.keys(fresh).forEach(function (key) { if (key !== "notices") { rec[key] = fresh[key]; } });
        rec.timersSet = false;
        rec.running = true;
        // at attach the frame clock has not run yet: the first recorded frame sets the start then
        rec.startedAt = now;
        enableModels();
        listenForNotices(rec);
        recLog("recording the HUD models from this page load (" + new Date().toISOString() + "); the Record button or the setting stops it");
    };

    const recStop = function (rec, now, why) {
        if (!rec.running) { return; }

        rec.running = false;
        stopListeningForNotices(rec);
        flushOrder(rec, now, why);
        lapSummary(rec, window.ModelCurrentCar, now, why);
        fullDump(rec, now, window.ModelUIRealtimeLeaderboard, window.ModelLeaderboard, window.ModelCarsOnTrack, window.ModelUIRadarState);
        recLog("stopped (" + why + ") after " + rec.frames + " frames");
    };

    /** The Record button shows the recorder's state; the setting is the truth. */
    const showRecording = function (state, on) {
        if (state.recordButton) { state.recordButton.classList.toggle(CLASS.on, on); }
    };

    // ---- markup (built once) -------------------------------------------------------

    const rowMarkup = function (check, id) {
        const attrs = {};

        attrs[ROW_ATTR] = id;

        return el("div", CLASS.row, attrs)
            + el("span", CLASS.dot) + close("span")
            + el("span", CLASS.name) + check.name + close("span")
            + el("span", CLASS.detail) + close("span")
            + close("div");
    };

    const catMarkup = function (category, startId) {
        let rows = "";

        category.checks.forEach(function (check, i) {
            rows += rowMarkup(check, startId + i);
        });

        // upper-cased here: the engine ignores text-transform and warns about it every frame
        return el("div", CLASS.cat)
            + el("div", CLASS.catName) + category.cat.toUpperCase() + close("div")
            + rows
            + close("div");
    };

    const button = function (act, label) {
        const attrs = {};

        attrs[NODRAG_ATTR] = "";
        attrs[ACT_ATTR] = act;

        return el("div", CLASS.btn, attrs) + label + close("div");
    };

    const filterMarkup = function (filter) {
        const attrs = {};

        attrs[FILTER_ATTR] = filter.id;

        return el("div", CLASS.filter, attrs)
            + el("span", CLASS.dot + " " + STATUS_CLASS[filter.id]) + close("span")
            + filter.label
            + el("span", CLASS.count) + "0" + close("span")
            + close("div");
    };

    const searchMarkup = function () {
        return el("input", CLASS.search, { type: "text", placeholder: "filter..." });
    };

    const markup = function () {
        const scrollAttrs = {};
        const filtersAttrs = {};
        let body = "";
        let id = 0;

        // data-nodrag so scrolling, grabbing the scrollbar, or typing does not start a panel drag
        scrollAttrs[NODRAG_ATTR] = "";
        filtersAttrs[NODRAG_ATTR] = "";

        CATEGORIES.forEach(function (category) {
            body += catMarkup(category, id);
            id += category.checks.length;
        });

        return el("div", CLASS.header)
                + el("span", CLASS.title) + me.title + close("span")
                + el("span", CLASS.summary) + close("span")
                + close("div")
            + el("div", CLASS.tools)
                + button("rerun", "Re-run")
                + button("log", "Log to console")
                + button("record", "Record models")
                + close("div")
            + el("div", CLASS.filters, filtersAttrs)
                + STATUS_FILTERS.map(filterMarkup).join("")
                + searchMarkup()
                + close("div")
            + el("div", CLASS.scroll, scrollAttrs)
                + el("div", CLASS.body) + body + close("div")
                + el("div", CLASS.scrollbar) + el("div", CLASS.thumb) + close("div") + close("div")
                + close("div");
    };

    // ---- state ---------------------------------------------------------------------

    const create = function (root) {
        root.classList.add(CLASS.root);

        if (!root.querySelector("." + CLASS.body)) { root.innerHTML = markup(); }

        const rows = toArray(root.querySelectorAll("[" + ROW_ATTR + "]")).map(function (rowEl, i) {
            return {
                el: rowEl,
                dot: rowEl.querySelector("." + CLASS.dot),
                detail: rowEl.querySelector("." + CLASS.detail),
                name: CHECKS[i] ? CHECKS[i].name : ""
            };
        });

        const cats = toArray(root.querySelectorAll("." + CLASS.cat)).map(function (catEl) {
            return { el: catEl, rows: toArray(catEl.querySelectorAll("." + CLASS.row)) };
        });

        const filters = {};
        const filterEls = {};
        const stored = me.recall("filters", null);

        STATUS_FILTERS.forEach(function (filter) {
            const node = root.querySelector("[" + FILTER_ATTR + "=\"" + filter.id + "\"]");

            filters[filter.id] = !(stored && stored[filter.id] === false);
            filterEls[filter.id] = { el: node, count: node.querySelector("." + CLASS.count) };
            node.classList.toggle(CLASS.on, filters[filter.id]);
        });

        return {
            root: root,
            rows: rows,
            cats: cats,
            filters: filters,
            filterEls: filterEls,
            query: "",                  // lower-cased search text, "" for none
            body: root.querySelector("." + CLASS.body),
            track: root.querySelector("." + CLASS.scrollbar),
            thumb: root.querySelector("." + CLASS.thumb),
            search: root.querySelector("." + CLASS.search),
            summary: root.querySelector("." + CLASS.summary),
            results: [],
            pending: 0,
            run: 0,                     // which run the results belong to; see runAll
            scroller: null,             // ACEUIAppLoader.scroll handle (wheel, thumb, track)
            laidOut: false,             // the scrollbar has been sized once layout exists
            bag: null,                  // every listener this panel added, for detach
            ui: null,                   // me.panel handle: the panel and its frame loop
            rec: recCreate(),           // the model recorder; runs while the setting is on
            recordButton: root.querySelector("[" + ACT_ATTR + "=\"record\"]"),
            unsubscribe: null,          // settings.onChange handle
            frameNow: 0                 // the last frame clock the panel gave us
        };
    };

    // ---- running -------------------------------------------------------------------

    const setRow = function (row, status, detail) {
        const statusClass = STATUS_CLASS[status] || CLASS.statusWarn;

        row.dot.className = CLASS.dot + " " + statusClass;
        row.detail.className = CLASS.detail + " " + statusClass;
        row.detail.textContent = detail;
    };

    const recount = function (state) {
        const counts = { yes: 0, no: 0, partial: 0, warn: 0 };

        state.results.forEach(function (r) {
            if (r) { counts[r.status] = (counts[r.status] || 0) + 1; }
        });

        return counts;
    };

    const updateSummary = function (state) {
        const counts = recount(state);

        state.summary.textContent = counts.yes + " yes / " + counts.no + " no / " + counts.partial + " partial / " + counts.warn + " warn";
    };

    const names = function (results, status) {
        return results.filter(function (r) { return r && r.status === status; }).map(function (r) { return r.name; });
    };

    /**
     * A run in the log. When it starts: one line saying how many checks are still running, then
     * what is missing and partial so far. When the last check has answered: what is missing and
     * partial, and then, as the LAST line of the run, that it has finished. Whoever reads the log
     * to see whether the probe is done looks for that line and nothing after it.
     */
    const logSummary = function (state, finished) {
        const counts = recount(state);
        const tally = counts.yes + " yes, " + counts.no + " no, " + counts.partial + " partial, " + counts.warn + " warn";
        const missing = names(state.results, NO);
        const partial = names(state.results, PARTIAL);
        const lists = function () {
            if (missing.length) { log("missing: " + missing.join(", ")); }

            if (partial.length) { log("partial: " + partial.join(", ")); }
        };

        if (!finished) {
            log("probe started on " + ACEUIAppLoader.page + ": " + state.results.length + " checks, " + state.pending + " still running; so far " + tally);
            lists();

            return;
        }

        lists();
        log(FINISHED_MARK + " on " + ACEUIAppLoader.page + ": " + tally + " (" + state.results.length + " checks, "
            + ((Date.now() - state.runStartedAt) / MS_PER_S).toFixed(1) + " s). Nothing more is running");
    };

    const logAll = function (state) {
        log("--- full report (" + CHECKS.length + " checks, " + ACEUIAppLoader.page + ") ---");

        state.results.forEach(function (r) {
            if (r) { log(r.name + " = " + r.status + " -- " + r.detail); }
        });
    };

    const record = function (state, index, name, status, detail) {
        state.results[index] = { name: name, status: status, detail: detail };
    };

    const runAll = function (state, asked) {
        /**
         * Each run is numbered. Six of these checks are asynchronous, four of them slow on purpose
         * -- the socket probe waits up to three seconds for a refusal -- so clicking
         * Re-run leaves the previous run's probes in flight. Their callbacks close over
         * this state and would write their old answer into a fresh row, and decrement a
         * pending count that is no longer theirs: the "probe complete" summary then fires
         * early, or never, depending on the order they land in.
         */
        const generation = (state.run || 0) + 1;

        state.run = generation;
        state.results = [];
        state.pending = 0;
        state.runStartedAt = Date.now();

        state.rows.forEach(function (row, i) {
            const check = CHECKS[i];
            let res;

            try {
                res = check.run();
            } catch (e) {
                res = { status: NO, detail: "check threw: " + (e && e.message || e) };
            }

            setRow(row, res.status, res.detail);
            record(state, i, check.name, res.status, res.detail);

            if (check.probe) { state.pending += 1; }
        });

        updateSummary(state);
        // with nothing left running, the run is over as it starts
        logSummary(state, state.pending === 0);
        updateFilterCounts(state);
        applyFilters(state);

        state.rows.forEach(function (row, i) {
            const check = CHECKS[i];

            if (check.probe) {
                let answered = false;
                const answer = function (status, detail) {
                    answered = true;

                    if (state.run !== generation) { return; }

                    setRow(row, status, detail);
                    record(state, i, check.name, status, detail);
                    log("probe " + check.name + " = " + status + " (" + detail + ")");
                    updateSummary(state);
                    updateFilterCounts(state);
                    applyFilters(state);
                    state.pending -= 1;

                    if (state.pending === 0) { logSummary(state, true); }
                };

                if (check.loud && asked !== true) { answer(WARN, check.held); return; }

                // a row that throws as it starts is said as that row's answer: the rows after it still run
                try {
                    check.probe(answer);
                } catch (e) {
                    if (!answered) { answer(NO, "the row threw as it started: " + (e && e.message || e)); }
                }
            }
        });
    };

    // ---- scrolling ------------------------------------------------------------------

    /** Re-place the thumb after the list changed; the scroller owns the geometry. */
    const syncScrollbar = function (state) {
        state.scroller.sync();
    };

    const scrollBy = function (state, dy) {
        state.scroller.scrollBy(dy);
    };

    // ---- filters: status chips + search box (mirrors ACEDevConsole) ----------------

    const updateFilterCounts = function (state) {
        const counts = recount(state);

        STATUS_FILTERS.forEach(function (filter) {
            state.filterEls[filter.id].count.textContent = counts[filter.id] || 0;
        });
    };

    const rowVisible = function (state, row, res) {
        const status = res ? res.status : WARN;

        if (state.filters[status] === false) { return false; }

        if (state.query === "") { return true; }

        return (row.name + " " + (res ? res.detail : "")).toLowerCase().indexOf(state.query) >= 0;
    };

    /** Apply the status chips and search text: hide rows, then hide categories left empty. */
    const applyFilters = function (state) {
        state.rows.forEach(function (row, i) {
            row.el.classList.toggle(CLASS.hidden, !rowVisible(state, row, state.results[i]));
        });

        state.cats.forEach(function (cat) {
            const anyVisible = cat.rows.some(function (r) { return !r.classList.contains(CLASS.hidden); });

            cat.el.classList.toggle(CLASS.hidden, !anyVisible);
        });

        scrollBy(state, 0);   // clamp scrollTop to the new content height and re-place the thumb
    };

    const setFilter = function (state, id, on) {
        const store = {};

        state.filters[id] = on;
        state.filterEls[id].el.classList.toggle(CLASS.on, on);

        STATUS_FILTERS.forEach(function (filter) { store[filter.id] = state.filters[filter.id]; });
        me.remember("filters", store);

        applyFilters(state);
    };

    const onSearchChange = function (state) {
        const query = String(state.search.value || "").trim().toLowerCase();

        if (query === state.query) { return; }

        state.query = query;
        applyFilters(state);
    };

    // ---- rendering -----------------------------------------------------------------

    /** One animation frame: size the scrollbar once layout exists, and record if asked. The panel settles itself. */
    const tick = function (state, now) {
        state.frameNow = now;
        loadTest.frames += 1;
        loadTest.longest = Math.max(loadTest.longest, loadTest.last ? Date.now() - loadTest.last : 0);
        loadTest.last = Date.now();

        if (!state.laidOut && state.body.clientHeight > 0) {
            state.laidOut = true;
            syncScrollbar(state);
        }

        if (state.rec.running) { recFrame(state.rec, now); }
    };

    // ---- lifecycle -----------------------------------------------------------------

    const onClick = function (state, e) {
        const btn = ACEUIAppLoader.closestWithAttribute(e.target, ACT_ATTR, state.root);

        if (btn) {
            const act = btn.getAttribute(ACT_ATTR);

            if (act === "rerun") {
                log("re-run requested");
                runAll(state, true);
            } else if (act === "log") {
                logAll(state);
            } else if (act === "record") {
                settings.set(me.name, SETTING_RECORD, !settings.get(me.name, SETTING_RECORD));
            }

            return;
        }

        const chip = ACEUIAppLoader.closestWithAttribute(e.target, FILTER_ATTR, state.root);

        if (chip) {
            const id = chip.getAttribute(FILTER_ATTR);

            setFilter(state, id, state.filters[id] === false);
        }
    };

    /**
     * What another app can ask the probe, rather than probing again for itself:
     *
     *     const probe = ACEUIAppLoader.shared.get("capabilities");
     *     if (probe && probe.status("WebSocket") === "yes") { ... }
     *
     * It is offered while the probe is attached and withdrawn when it is not, because the
     * answers live in that run's results -- there are none to give when it is switched off.
     */
    const surface = function (state) {
        return {
            checks: function () {
                return CHECKS.map(function (c) { return c.name; });
            },
            results: function () {
                return state.results.slice();
            },
            status: function (name) {
                const found = state.results.filter(function (r) { return r && r.name === name; })[0];

                return found ? found.status : null;
            }
        };
    };

    // ---- listening on the game's other pages -----------------------------------------

    /**
     * On the HUD the probe is a panel with a battery of checks. On every other page of the game
     * (the menus, the pause menu, Settings) it only LISTENS, and writes what it hears to the log:
     * no panel, nothing pressed, nothing asked of the game, nothing stored. The HUD page is
     * taken away the moment the pause menu opens, so what the game sends a menu page when the
     * player uses the menu controls can only be heard from there.
     *
     * It hears the game's menu actions (each kind once in the log, as on the HUD), the window
     * event the stock page makes of them, the stock navigation's own events, and key presses;
     * and every LISTEN_REPORT_MS in which something came it writes one line of counts, with how
     * a held control repeats and the state of the stock navigation.
     */
    const LISTEN_TAG = "listen: ";
    /** The version an app has on a page the loader did not load it on. */
    const UNLOADED_VERSION = "dev";
    const LISTEN_REPORT_MS = 2000;
    const LISTEN_CLASS = "cp-listening";
    const NAV_EVENTS = ["sn:willmove", "sn:willunfocus", "sn:unfocused", "sn:willfocus", "sn:focused", "sn:navigatefailed", "sn:enter-down", "sn:enter-up"];
    const LISTEN_KEYS_KEPT = 12;

    /** What the page's own element was, in a word: its tag, and its id where it has one. */
    const elementWord = function (node) {
        if (!node || !node.tagName) { return "nothing"; }

        return String(node.tagName).toLowerCase() + (node.id ? "#" + node.id : "");
    };

    const listenReport = function (heard) {
        const parts = [];
        const repeat = repeatCheck();

        parts.push(actions.total + " action(s)" + (actions.total ? " (" + counted(actions.names) + ")" : ""));
        parts.push("\"" + UI_ACTION_EVENT + "\" " + (actions.uiTotal ? counted(actions.uiNames) : "none"));
        parts.push("navigation events " + (Object.keys(heard.nav).length ? counted(heard.nav) : "none"));
        parts.push("keys " + (Object.keys(heard.keys).length ? counted(heard.keys) + (heard.moreKeys ? " and more" : "") : "none"));

        if (repeat.status === YES) { parts.push("repeat: " + repeat.detail); }

        parts.push(stockNavigationCheck().detail);
        parts.push("focus on " + elementWord(document.activeElement));

        return LISTEN_TAG + parts.join("; ");
    };

    /**
     * What a page of the game's is made of and offers, in one line: the part of it that is
     * showing (`ModelMenuState.path`), the game's page components on it, and whether its
     * dialog, its notifications, its hint bar and its navigation are there. Read only.
     */
    const PAGE_TAG = "page: ";
    const PAGE_LOOK_MS = 1500;
    const PAGE_LINES_MAX = 30;
    const PAGE_PARTS = ["ks-modaldialog", "ks-notificationpanel", "ks-controlhints", "ks-pausemenu"];

    const pageFacts = function () {
        const menu = window.ModelMenuState;
        const lib = ACEUIAppLoader;
        const yes = function (part) { return part && typeof part.available === "function" && part.available() ? "yes" : "no"; };
        const tags = {};

        lib.toArray(document.querySelectorAll("*")).forEach(function (node) {
            const tag = String(node.tagName).toLowerCase();

            if (tag.indexOf("ks-page") === 0 || tag === "ks-hud" || tag === "ks-hud-freeroam" || tag === "ks-ingame") { tags[tag] = true; }
        });

        return "part \"" + String(menu && menu.path) + "\"; components " + (Object.keys(tags).sort().join(", ") || "none")
            + "; " + PAGE_PARTS.map(function (tag) { return tag + " " + (document.querySelector(tag) ? "there" : "absent"); }).join(", ")
            + "; dialog usable " + yes(lib.dialog) + ", notifications " + yes(lib.notify) + ", navigation " + yes(lib.nav)
            + "; body class \"" + (document.body ? document.body.className : "") + "\"";
    };

    const listen = function (root) {
        const heard = { nav: {}, keys: {}, moreKeys: false, events: 0, reported: 0 };
        const state = { listening: true, root: root, bag: ACEUIAppLoader.dom.listeners(), actionsHandle: null, heard: heard, timer: 0, pageTimer: 0, pageSaid: "", pageLines: 0 };
        // the page's make-up, a moment after it loaded and again whenever it changes (another part of the page showing)
        const look = function () {
            ACEUIAppLoader.safely("[capabilities] page facts", function () {
                const facts = pageFacts();

                if (facts !== state.pageSaid && state.pageLines < PAGE_LINES_MAX) {
                    state.pageSaid = facts;
                    state.pageLines += 1;
                    log(LISTEN_TAG + PAGE_TAG + ACEUIAppLoader.page + ": " + facts);
                }
            });
            state.pageTimer = window.setTimeout(look, PAGE_LOOK_MS);
        };
        const report = function () {
            const events = actions.total + actions.uiTotal + heard.events;

            // a line only when something came since the last one
            if (events !== heard.reported) {
                heard.reported = events;
                log(listenReport(heard));
            }

            state.timer = window.setTimeout(report, LISTEN_REPORT_MS);
        };

        root.classList.add(LISTEN_CLASS);
        watchActions(state);
        NAV_EVENTS.forEach(function (name) {
            state.bag.on(window, name, function (e) {
                heard.events += 1;

                // the first of each, with where it happened
                if (!heard.nav[name]) { log(LISTEN_TAG + "navigation event " + name + " on " + elementWord(e && e.target) + ", " + ACEUIAppLoader.page); }

                heard.nav[name] = (heard.nav[name] || 0) + 1;
            });
        });
        state.bag.on(window, "keydown", function (e) {
            const key = String(e && e.key);

            heard.events += 1;

            if (!heard.keys[key] && Object.keys(heard.keys).length >= LISTEN_KEYS_KEPT) { heard.moreKeys = true; return; }

            heard.keys[key] = (heard.keys[key] || 0) + 1;
        });
        watchSilence(state.bag);
        log(LISTEN_TAG + "listening on " + ACEUIAppLoader.page + " (no panel, nothing pressed or asked): engine "
            + (actions.listening ? "heard" : "NOT heard") + "; " + stockNavigationCheck().detail
            + "; " + SILENCE_KEY + " switches the game's menu handling off for " + (SILENCE_MS / 1000) + " s");
        state.timer = window.setTimeout(report, LISTEN_REPORT_MS);
        state.pageTimer = window.setTimeout(look, PAGE_LOOK_MS);

        return state;
    };

    const stopListening = function (state) {
        window.clearTimeout(state.timer);
        window.clearTimeout(state.pageTimer);
        log(listenReport(state.heard) + " (stopped)");
        endSilence("the probe stopped");
        closeTake("the probe stopped");
        unwatchActions(state);

        if (state.bag) {
            state.bag.off();
            state.bag = null;
        }

        state.root.classList.remove(LISTEN_CLASS);
    };

    // ---- the game's menu handling switched off for a moment ----------------------------

    /**
     * What happens when the page says nothing of a menu action. The game's own handler for the
     * engine's actions looks at one switch first, `ksUI.spatialNavigationActive`, and with it
     * off does nothing: no move, no word to the game itself (it tells the game of Confirm, Back
     * and Menu before the page), no "ui.action" for the page. The game switches it off itself
     * while a slider is selected and while a list redraws. An app's screen that wants every
     * menu action to itself would hold that switch off, so this asks, in the game:
     *
     *   - can the switch be HELD off, as a property that answers false whatever the game writes
     *     to it, so that nothing depends on who hears an action first;
     *   - does the game read it on every action, and does it write to it meanwhile;
     *   - with the page silent, does the game do anything on its own with Back or Menu (to be
     *     SEEN: the menu going back, the pause menu opening).
     *
     * SILENCE_KEY starts it, on any page, for SILENCE_MS; it then puts the switch back as the
     * game last wanted it, and writes what it counted to the log. A detach ends it at once.
     * Nothing else is touched: the navigation library is not paused, no listener is stopped.
     */
    const SILENCE_TAG = "silence: ";
    const SILENCE_MS = 12000;
    /** Ctrl+Shift+K: a chord, since the plain function keys are the game's or Steam's (F8 is Steam's recording). */
    const SILENCE_KEY = "Ctrl+Shift+K";
    const SILENCE_KEY_CODE = 75;
    const SILENCE_SWITCH = "spatialNavigationActive";
    const SILENCE_WRITES_KEPT = 12;
    const SILENCE_HELD = "held";
    const SILENCE_PLAIN = "set";

    const silence = { on: false, own: false, timer: 0, ui: null, how: "", wanted: true, reads: 0, writes: [], heard: {}, page: {}, focus: "" };

    const endSilence = function (why) {
        if (!silence.on) { return false; }

        const ui = silence.ui;
        let back = "";

        window.clearTimeout(silence.timer);
        silence.timer = 0;
        silence.on = false;
        silence.ui = null;

        try {
            if (silence.how === SILENCE_HELD) {
                Object.defineProperty(ui, SILENCE_SWITCH, { configurable: true, enumerable: true, writable: true, value: silence.wanted });
            } else {
                ui[SILENCE_SWITCH] = silence.wanted;
            }

            back = String(ui[SILENCE_SWITCH]);
        } catch (e) {
            back = "NOT PUT BACK: " + (e && e.message || e);
        }

        log(SILENCE_TAG + "over (" + why + ") on " + ACEUIAppLoader.page
            + ": engine actions heard " + (counted(silence.heard) || "none")
            + "; \"" + UI_ACTION_EVENT + "\" the page got " + (counted(silence.page) || "none")
            + "; the game read the switch " + (silence.how === SILENCE_HELD ? silence.reads + " time(s)" : "(not counted)")
            + " and wrote it " + (silence.how === SILENCE_HELD ? silence.writes.length + " time(s)" + (silence.writes.length ? " (" + silence.writes.join(", ") + ")" : "") : "(not counted)")
            + "; focus was on " + silence.focus + ", is on " + elementWord(document.activeElement)
            + "; the switch is back to " + back);

        return true;
    };

    const startSilence = function () {
        const ui = window.ksUI;
        let before = null;

        if (silence.on) { return false; }

        if (!ui || typeof ui[SILENCE_SWITCH] !== "boolean") {
            log(SILENCE_TAG + "no switch to hold on " + ACEUIAppLoader.page + " (ksUI " + (ui ? "has no " + SILENCE_SWITCH : "is not there") + ")");

            return false;
        }

        try { before = Object.getOwnPropertyDescriptor(ui, SILENCE_SWITCH) || null; } catch (e) { before = null; }

        silence.wanted = ui[SILENCE_SWITCH];
        silence.writes = [];
        silence.heard = {};
        silence.page = {};
        silence.how = SILENCE_HELD;

        try {
            Object.defineProperty(ui, SILENCE_SWITCH, {
                configurable: true,
                enumerable: true,
                get: function () {
                    if (!silence.own) { silence.reads += 1; }

                    return false;
                },
                set: function (value) {
                    if (silence.writes.length < SILENCE_WRITES_KEPT) { silence.writes.push(String(value)); }

                    silence.wanted = value;
                }
            });

            if (ui[SILENCE_SWITCH] !== false) { throw new Error("it still reads " + String(ui[SILENCE_SWITCH])); }
        } catch (e) {
            silence.how = SILENCE_PLAIN;

            try {
                ui[SILENCE_SWITCH] = false;
            } catch (error) {
                log(SILENCE_TAG + "the switch can be neither held nor set on " + ACEUIAppLoader.page + ": " + (e && e.message || e) + "; " + (error && error.message || error));

                return false;
            }

            log(SILENCE_TAG + "the switch cannot be held as a property (" + (e && e.message || e) + "): set to false once instead");
        }

        silence.reads = 0;
        silence.ui = ui;
        silence.on = true;
        silence.focus = elementWord(document.activeElement);
        silence.timer = window.setTimeout(function () { endSilence("time up"); }, SILENCE_MS);
        log(SILENCE_TAG + "the game's menu handling is OFF for " + (SILENCE_MS / 1000) + " s on " + ACEUIAppLoader.page + ", the switch " + silence.how
            + " (it was " + String(silence.wanted) + "; "
            + (before ? "its own property, " + (before.configurable ? "" : "not ") + "configurable, " + (before.writable ? "" : "not ") + "writable" : "not a property of its own")
            + "). Use the menu controls now: arrows, confirm, back, menu");

        return true;
    };

    // ---- a screen that takes the menu actions over ---------------------------------------

    /**
     * The loader's own answer to the question above (`nav.section` with `takeOver`), to be
     * tried by hand on any page: TAKE_KEY opens a small screen of five rows that takes the menu
     * actions over, and again closes it. Everything it is offered, every focus it gets, every
     * press, and everything the PAGE is told meanwhile goes to the log, so a session shows
     * whether the game did anything of its own, whether a Menu handed on pauses the car as an
     * ordinary one does, and whether the game drew its focus box for moves the loader made.
     * Two rows are switches: whether the screen takes Menu, and whether it takes Back.
     */
    const TAKE_TAG = "take-over: ";
    const TAKE_KEY = "Ctrl+Shift+J";
    const TAKE_KEY_CODE = 74;
    const TAKE_ID = "cp-takeover";
    const TAKE_ITEM = "cp-take-item";
    /** The class a row has while it has the focus: the probe's own mark, beside whatever the game draws. */
    const TAKE_FOCUSED = "cp-take-focused";

    const take = { box: null, screen: null, bag: null, menu: false, back: true };

    const closeTake = function (why) {
        if (!take.box) { return false; }

        if (take.screen) { take.screen.leave(); }

        if (take.bag) { take.bag.off(); }

        if (take.box.parentNode) { take.box.parentNode.removeChild(take.box); }

        take.box = null;
        take.screen = null;
        take.bag = null;
        log(TAKE_TAG + "closed (" + why + ") on " + ACEUIAppLoader.page);

        return true;
    };

    const openTake = function () {
        const nav = ACEUIAppLoader.nav;

        if (take.box) { return false; }

        if (!nav || typeof nav.section !== "function" || !nav.available()) {
            log(TAKE_TAG + "no navigation to join on " + ACEUIAppLoader.page);

            return false;
        }

        const box = document.createElement("div");
        const bag = ACEUIAppLoader.dom.listeners();
        const row = function (text, pressed) {
            const node = document.createElement("div");

            node.className = TAKE_ITEM;
            node.textContent = text;
            bag.on(node, "click", function () {
                log(TAKE_TAG + "pressed \"" + node.textContent + "\"");

                if (pressed) { pressed(node); }
            });
            bag.on(node, "focus", function () { node.classList.add(TAKE_FOCUSED); });
            bag.on(node, "blur", function () { node.classList.remove(TAKE_FOCUSED); });
            bag.on(node, "sn:focused", function () {
                const focusBox = document.getElementById("focusbox");

                log(TAKE_TAG + "focus on \"" + node.textContent + "\"; controller mode " + (document.body.classList.contains("spatialnav") ? "on" : "off")
                    + "; the game's focus box " + (focusBox ? (focusBox.classList.contains("visible") ? "visible" : "there, not visible") : "not there"));
            });
            box.appendChild(node);
        };
        const menuText = function () { return "Takes Menu: " + (take.menu ? "YES" : "NO (the game gets it)"); };
        const backText = function () { return "Takes Back: " + (take.back ? "YES (closes this)" : "NO (the game gets it)"); };

        const title = document.createElement("div");

        title.textContent = "PROBE: TAKE-OVER TEST (" + TAKE_KEY + " closes)";
        box.id = TAKE_ID;
        box.appendChild(title);
        row("Item one");
        row("Item two");
        row(menuText(), function (node) { take.menu = !take.menu; node.textContent = menuText(); });
        row(backText(), function (node) { take.back = !take.back; node.textContent = backText(); });
        row("Close", function () { closeTake("its Close row"); });
        document.body.appendChild(box);
        bag.on(window, UI_ACTION_EVENT, function (e) {
            const word = String(e && e.detail);

            if (word !== PROBE_ACTION) { log(TAKE_TAG + "the PAGE was told \"" + word + "\""); }
        });
        take.box = box;
        take.bag = bag;
        take.screen = nav.section(me.name, {
            selector: "#" + TAKE_ID + " ." + TAKE_ITEM,
            id: "takeover",
            takeOver: true,
            onCancel: function () {
                log(TAKE_TAG + "Back offered: " + (take.back ? "taken" : "not taken"));

                if (!take.back) { return false; }

                closeTake("Back");

                return true;
            },
            onAction: function (word) {
                log(TAKE_TAG + "offered \"" + word + "\"" + (word === "menu" ? (take.menu ? ": taken" : ": not taken") : ""));

                return word === "menu" && take.menu;
            }
        });
        take.screen.focus();
        log(TAKE_TAG + "opened on " + ACEUIAppLoader.page + "; takenOver "
            + (typeof take.screen.takenOver === "function" ? String(take.screen.takenOver()) : "is not a function of this loader's")
            + "; Menu " + (take.menu ? "taken" : "not taken") + ", Back " + (take.back ? "taken" : "not taken"));

        return true;
    };

    // ---- a page of the game's that nothing opens, opened by hand -------------------------

    /**
     * Some of the game's pages cannot be reached by a player (an entry switched off, a page
     * nothing opens). VISIT_KEY, on the main menu only, asks the game's own page change
     * (`ksUI.goTo`, what its buttons call) for one of them; VISIT_BACK_KEY, on one of those
     * pages only, asks for the main menu again. One page for a press, nothing stored, nothing
     * pressed on the page: the listening above says what the page is made of.
     */
    const VISIT_TAG = "visit: ";
    const VISIT_KEY = "Ctrl+Shift+1 to 5";
    const VISIT_BACK_KEY = "Ctrl+Shift+B";
    const VISIT_FIRST_CODE = 49;
    const VISIT_BACK_CODE = 66;
    const VISIT_CODE_PREFIX = "Digit";
    const VISIT_FROM = "menu.html";
    const VISIT_PART = "main/main";
    const VISIT_PAGES = ["drivingacademy.html", "empty.html", "simgrid.html", "paintshop_legacy.html", "partshop.html"];
    const VISIT_BUSY = ["ks-modaldialog-active", "loading-summary"];
    const visiting = { replace: function (page) { window.location.replace(page); } };

    const visit = function (index) {
        const ui = window.ksUI;
        const menu = window.ModelMenuState;
        const page = VISIT_PAGES[index];
        const busy = VISIT_BUSY.filter(function (name) { return Boolean(document.body) && document.body.classList.contains(name); });
        let why = "";

        if (!page) { return false; }

        if (ACEUIAppLoader.page !== VISIT_FROM || !menu || menu.path !== VISIT_PART) {
            why = "only from the main menu (here: " + ACEUIAppLoader.page + ", part \"" + String(menu && menu.path) + "\")";
        } else if (busy.length) {
            why = "the page is busy (" + busy.join(", ") + ")";
        } else if (!ui || typeof ui.goTo !== "function") {
            why = "the game's page change is not there";
        }

        if (why) {
            log(VISIT_TAG + page + " not opened: " + why);

            return false;
        }

        log(VISIT_TAG + "opening " + page + " by hand, with the game's own page change; " + VISIT_BACK_KEY + " there comes back to the main menu");
        ui.goTo(page, VISIT_PART);

        return true;
    };

    const visitBack = function () {
        const ui = window.ksUI;

        if (VISIT_PAGES.indexOf(ACEUIAppLoader.page) < 0) { return false; }

        log(VISIT_TAG + "back to the main menu from " + ACEUIAppLoader.page);

        try {
            if (!ui || typeof ui.goTo !== "function") { throw new Error("the game's page change is not there"); }

            ui.goTo(VISIT_FROM, VISIT_PART);
        } catch (e) {
            log(VISIT_TAG + "the game's page change failed (" + (e && e.message || e) + "): the main menu asked for directly");
            visiting.replace(VISIT_FROM);
        }

        return true;
    };

    /** Which of the visit keys a key press is: an index into VISIT_PAGES, -1 for the way back, or null. */
    const visitKey = function (e) {
        const named = String(e.code || "").indexOf(VISIT_CODE_PREFIX) === 0 ? VISIT_FIRST_CODE - 1 + Number(String(e.code).slice(VISIT_CODE_PREFIX.length)) : 0;
        const code = e.keyCode || named;

        if (code === VISIT_BACK_CODE || String(e.key).toLowerCase() === "b") { return -1; }

        if (code >= VISIT_FIRST_CODE && code < VISIT_FIRST_CODE + VISIT_PAGES.length) { return code - VISIT_FIRST_CODE; }

        return null;
    };

    /** SILENCE_KEY starts the silence, TAKE_KEY opens and closes the screen, the visit keys open a page; the listener goes in the bag with the rest. */
    const watchSilence = function (bag) {
        bag.on(window, "keydown", function (e) {
            if (!e || !e.ctrlKey || !e.shiftKey) { return; }

            const visited = visitKey(e);

            if (visited !== null) {
                if (visited < 0) { visitBack(); } else { visit(visited); }

                return;
            }

            // once a press: held down, the key repeats, and this one writes the player's HUD layout
            if (e.keyCode === FLIP_KEY_CODE || String(e.key).toLowerCase() === "g") {
                if (!e.repeat) { ACEUIAppLoader.safely("[capabilities] game widget", flipGameWidget); }

                return;
            }

            if (String(e.key).toLowerCase() === "k" || e.keyCode === SILENCE_KEY_CODE) { startSilence(); return; }

            if (String(e.key).toLowerCase() === "j" || e.keyCode === TAKE_KEY_CODE) {
                if (!closeTake("its key")) { openTake(); }
            }
        });
    };

    /**
     * Whether the probe only listens here: on a page of the game's other than the HUD. A page
     * the loader did not load the app on (a preview, a test page: the app's version there is
     * "dev") is not one of the game's, and gets the panel.
     */
    const listensOn = function (page, version) {
        return page !== ACEUIAppLoader.HUD_PAGE && version !== UNLOADED_VERSION;
    };

    const attach = function (root) {
        if (listensOn(ACEUIAppLoader.page, me.version)) { return listen(root); }

        const state = create(root);

        state.scroller = scrolling.attach({
            body: state.body,
            track: state.track,
            thumb: state.thumb,
            nofitClass: CLASS.nofit,
            draggingClass: CLASS.dragging,
            log: log
        });

        state.bag = ACEUIAppLoader.dom.listeners();
        resetPointer();
        watchPointer(state.bag);
        resetGameDrag();
        watchGameDrag(state.bag);
        resetEdge();
        watchEdge(state.bag);
        watchActions(state);
        watchSilence(state.bag);
        // what this HUD started with for the widget FLIP_KEY switches, once its widgets are there
        state.flipTimer = window.setTimeout(function () {
            state.flipTimer = 0;
            ACEUIAppLoader.safely("[capabilities] game widget", logFlipWidget);
        }, PAGE_LOOK_MS);
        buildPointerFixture();
        buildLayersFixture();
        watchWidgets(state.bag);
        startWidgetTrial();
        state.bag.on(root, "click", function (e) { onClick(state, e); });
        state.bag.on(state.search, "input", function () { onSearchChange(state); });
        state.bag.on(state.search, "keyup", function () { onSearchChange(state); });

        state.ui = me.panel(root, function (now) { tick(state, now); });

        // the recorder is a setting, so the drawer offers it and it survives a HUD reload
        settings.define(me.name, [
            { key: SETTING_RECORD, type: "toggle", label: "Record HUD models to the log", value: false,
                hint: "every change of the slow fields, a summary per lap, calibration pairs and leaderboard dumps, tagged rec:" }
        ]);
        state.unsubscribe = settings.onChange(me.name, function (key, value) {
            if (key !== SETTING_RECORD) { return; }

            if (value) { recStart(state.rec, state.frameNow); } else { recStop(state.rec, state.frameNow, "switched off"); }

            showRecording(state, Boolean(value));
        });

        if (settings.get(me.name, SETTING_RECORD)) {
            recStart(state.rec, state.frameNow);
            showRecording(state, true);
        }

        runAll(state);
        ACEUIAppLoader.shared.register(me.name, surface(state));
        log("attached, " + CHECKS.length + " checks, lib=" + ACEUIAppLoader.VERSION);

        return state;
    };

    const detach = function (state) {
        if (state.listening) { stopListening(state); return; }

        ACEUIAppLoader.shared.unregister(me.name);
        state.ui.stop();

        if (state.flipTimer) { window.clearTimeout(state.flipTimer); state.flipTimer = 0; }

        if (state.unsubscribe) {
            state.unsubscribe();
            state.unsubscribe = null;
        }

        // kept, not nulled: the probe's own checks finish after a detach and still
        // re-filter the list, and a detached scroller is a no-op rather than a crash
        if (state.scroller) { state.scroller.detach(); }

        if (state.bag) {
            state.bag.off();
            state.bag = null;
        }

        removePointerFixture();
        removeLayersFixture();
        stopWidgets();
        endSilence("the probe stopped");
        closeTake("the probe stopped");
        unwatchActions(state);
        stopPressing();
        stopAsking();
        stopReading();
        stopTiming();

        // last, and guarded: the final summary walks the models, and a throw there must not leave the
        // listeners and the fixture behind (second review, 2026-09-24)
        ACEUIAppLoader.safely(REC_TAG + "stopping", function () { recStop(state.rec, state.frameNow, "detached"); });
    };

    return {
        CLASS: CLASS,
        CATEGORIES: CATEGORIES,
        CHECKS: CHECKS,
        create: create,
        surface: surface,
        runAll: runAll,
        attach: attach,
        detach: detach,
        SETTING_RECORD: SETTING_RECORD,
        SCRATCH_GLOBAL: SCRATCH_GLOBAL,
        pointer: pointer,
        actions: actions,
        stockPressProbe: stockPressProbe,
        requestProbe: requestProbe,
        listenerClearProbe: listenerClearProbe,
        scriptErrorProbe: scriptErrorProbe,
        gameWidgetSwitchProbe: gameWidgetSwitchProbe,
        flipGameWidget: flipGameWidget,
        ruleOverInlineProbe: ruleOverInlineProbe,
        loadTestProbe: loadTestProbe,
        settingsListCheck: settingsListCheck,
        loadTest2Probe: loadTest2Probe,
        loadTest3Probe: loadTest3Probe,
        lateStyleProbe: lateStyleProbe,
        rowProbe: rowProbe,
        pushProbe: pushProbe,
        pushState: pushState,
        gameDrag: gameDrag,
        edge: edge,
        layers: layers,
        layerSteps: { set: moveSet, move: moveNow, later: moveLater },
        widgetWatch: widgetWatch,
        widgetSteps: { pick: trialPick, write: trialWrite, lower: trialLower, end: trialEnd, undo: trialUndo, held: readPresses },
        lateStyle: lateStyle,
        loadTest3: loadTest3,
        loadTest2: loadTest2,
        loadTest: loadTest,
        LOADTEST_BASE: LOADTEST_BASE,
        ruleProbe: ruleProbe,
        logFlipWidget: logFlipWidget,
        FLIP_KEY: FLIP_KEY,
        gameWidgetSwitch: gameWidgetSwitch,
        GAME_WIDGET_SETTLE_MS: GAME_WIDGET_SETTLE_MS,
        scriptErrors: scriptErrors,
        SCRIPT_ERROR_SETTLE_MS: SCRIPT_ERROR_SETTLE_MS,
        RUNS_KEY: RUNS_KEY,
        loaderRequestProbe: loaderRequestProbe,
        loaderRequestVerdict: loaderRequestVerdict,
        storageReadProbe: storageReadProbe,
        storageAnswerProbe: storageAnswerProbe,
        listensOn: listensOn,
        navigationProbe: navigationProbe,
        PROBE_ACTION: PROBE_ACTION,
        listen: listen,
        pageFacts: pageFacts,
        LISTEN_REPORT_MS: LISTEN_REPORT_MS,
        silence: silence,
        startSilence: startSilence,
        endSilence: endSilence,
        SILENCE_MS: SILENCE_MS,
        SILENCE_KEY: SILENCE_KEY,
        take: take,
        openTake: openTake,
        closeTake: closeTake,
        TAKE_KEY: TAKE_KEY,
        visit: visit,
        visitBack: visitBack,
        visitKey: visitKey,
        visiting: visiting,
        VISIT_PAGES: VISIT_PAGES,
        VISIT_KEY: VISIT_KEY,
        VISIT_BACK_KEY: VISIT_BACK_KEY,
        logSummary: logSummary,
        FINISHED_MARK: FINISHED_MARK,
        timing: timing,
        storageReadVerdict: storageReadVerdict,
        reading: reading,
        pressing: pressing,
        asking: asking,
        describe: describe,
        recCreate: recCreate,
        recFrame: recFrame
    };
}());

/* Attach to #capabilities: the loader creates it in game, the preview page carries it. */
ACEUIAppLoader.app("capabilities").mount(CapabilitiesProbe.attach, CapabilitiesProbe.detach);
