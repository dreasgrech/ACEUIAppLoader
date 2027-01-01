/**
 * ACEUIAppLoader.drawer -- the app drawer: every loaded app in one place.
 *
 * A panel that lives off one edge of the screen and slides in when the mouse reaches that
 * edge, in the spirit of Assetto Corsa Content Manager's app bar. It lists every app the
 * loader discovered, with a switch that shows or hides it, and opens an app's own options
 * pane if it registered one. Choices persist, so an app you switched off stays off across
 * the HUD reload on Escape/resume.
 *
 * Why this lives in the loader rather than in an app: the loader is the only thing that
 * knows what is installed, and an app drawer that only listed *some* apps would be
 * useless. It also gives apps somewhere to put settings without each one growing its own
 * settings window.
 *
 * An app gets a way in by declaring settings -- ACEUIAppLoader.settings registers the
 * opener on its behalf, and clicking it opens that app's own window. An app with something
 * more bespoke than a settings page registers what to open itself:
 *
 *     ACEUIAppLoader.drawer.registerOpener("telemetry", function () { myWindow.open(); });
 *
 * It opens a window rather than unfolding a pane inside the drawer because an inline pane
 * pushes every row below it down the list, which with a dozen apps makes the list unusable.
 *
 * How it opens (a player's review, 2026-09-23: "the area to open the sidebar is so close to
 * the side of the screen ... I keep going off to my second monitor"). The first version had
 * a 10px strip on the right edge, an element the pointer had to enter. The stock UI sizes
 * everything from the resolution (1rem = min(width / 120, height / 67.5) px, clamped 10-48:
 * components.js resize()), so 10px was under half a rem at 1440p and a third at 4K; and the
 * HUD hides the cursor after three seconds and only shows it again after a 100px move
 * (BaseHud.mouseToggler), so the approach to the edge was a blind one. Now there is no
 * element at all: one `mousemove` listener on the window opens the drawer when the pointer
 * is within `zone` rem of the chosen edge, so the zone can be as wide as the player likes
 * without an element there swallowing clicks on the HUD under it, and it closes when the
 * pointer has been outside both the zone and the panel for a moment. A click at the edge, a
 * hotkey and a pin are the other ways in, for players whose pointer leaves the game window
 * before it reaches the edge. A thin hint line fades in on the edge as the pointer nears it,
 * so a hidden cursor no longer means aiming blind.
 *
 * All of that is the player's to set, in the drawer's own settings pane (OPTIONS in its
 * header): zone width, which part of the edge, hover or a left click or hotkey, dwell, close delay,
 * the hotkey, pinning, the hint, the side, an offset for triple screens, the panel's width,
 * insets, scale and opacity, whether it animates, and whether a right-click on an app opens
 * its options. Values are clamped again when they are applied, so no stored value can put the
 * drawer where it cannot be reached or cover the HUD.
 *
 * Styling note: everything here is styled with inline styles rather than a stylesheet.
 * The loader ships as a single overriding file inside a package whose layout is delicate
 * (see game-internals.md on the resource lookup), so adding a CSS file to it is a risk
 * not worth taking; and a script-created <style> element is unproven in this Cohtml
 * build. Inline styles need neither, and inline `transition` still animates the slide.
 * Sizes inside the panel are in em, so one font-size on the panel scales the whole thing
 * (the `me.scale` technique); the panel's own width and the zone are in rem.
 *
 * Cohtml notes: the panel is built once, and the only per-interaction writes are a
 * transform, an opacity and a visibility on the panel, an opacity on the hint line, a
 * visibility on the zone box and colours on a row. Nothing is rebuilt per frame -- there is no frame loop here at all; the drawer
 * reacts to mouse events only, and the mouse handlers read no layout: the zone and the
 * panel's box are worked out from the settings and the viewport, never measured.
 *
 * The slide is shaped by measurement, not taste (dev/snippets/fpsprobe.js, in game
 * 2026-09-15). The HUD page advances at a rock-steady 58.5 frames per second -- half the
 * game's 117, with no hitches and no measurable cost from any app -- so an animation gets
 * a frame every 17 ms and no more. At the original 180 ms the panel crossed in eleven
 * frames, one of which moved it a quarter of its own width, and then spent its last five
 * frames creeping through the final 7%: a jump followed by a crawl, which is what
 * "choppy" was. Hence a longer slide and a fade over it -- the stock UI's own idiom
 * (uicomponents.css: 0.25-0.5 s, opacity paired with transform, 1-2 rem of travel).
 * `will-change` is not in this engine at all, so there is no layer hint to reach for.
 */
ACEUIAppLoader.drawer = (function () {

    const STORE_KEY = "acedrawer.apps";

    /**
     * Where the switches live. localStorage is read synchronously and is what makes a
     * switched-off app hide instantly on an Escape/resume reload -- but it dies with the
     * game. The stock HUD layout container is the one the game writes to disk, so it is
     * what survives a restart; it only appears a little after app scripts run, so it is
     * adopted when it turns up (see adoptHudStore). Ids there follow the stock
     * `hud_<name>` convention.
     */
    const HUD_ID = "hud_acedrawer";
    const HUD_POLL_MS = 50;
    const HUD_WAIT_MS = 8000;

    /**
     * And the switches in the game's own storage, under a key of ours: `{ apps, developer }`.
     * The HUD layout record exists only on the HUD page, so a switch changed anywhere else --
     * the UI APPS tab in Settings -- could not reach disk. This container is on every page
     * with the stock bundle and is saved to disk too, so it is the record that wins when it
     * has one; the HUD record is still written, and is where an older loader looks. It fills
     * in a moment after the library runs, so a HUD adoption waits a little for it.
     */
    const GAME_STORE_KEY = "aceuiapploader.switches";
    const GAME_STORE_WAIT_MS = 2000;

    /**
     * The developer switch, in a store of its own so it cannot be confused with an app
     * called "developer". Off by default: the profiler, the dev console and the
     * capabilities probe ship with the loader, and a player has no use for any of them.
     */
    const DEV_STORE_KEY = "acedrawer.developer";
    const DEV_HUD_ID = "hud_acedrawer_dev";

    /**
     * Which HUD an app shows on. Since 0.10.1 the game has two HUDs on hud.html, racing and free
     * roam (`ModelUIState.gamemode`, "timing" or "freeroam", the same field the page uses to pick
     * one), and an app may belong on only one: a delta bar has nothing to say on a free roam drive.
     * An app limited to one HUD has its mode in `state.modes`; no entry is both. The on/off map is
     * untouched by this, so a loader that predates it reads the switches as it always did.
     * A place is what the UI APPS tab offers: off, on (both), or one HUD only.
     */
    const MODE_RACING = "racing";
    const MODE_FREEROAM = "freeroam";
    const MODES = [MODE_RACING, MODE_FREEROAM];
    const GAME_MODES = { timing: MODE_RACING, freeroam: MODE_FREEROAM };
    const PLACE_OFF = "off";
    const PLACE_ON = "on";
    const PLACES = [PLACE_OFF, PLACE_ON, MODE_RACING, MODE_FREEROAM];
    const MODES_STORE_KEY = "acedrawer.modes";

    /**
     * The drawer's own settings are declared under this name, like an app's, so the
     * settings module stores, draws and adopts them exactly as it does for apps. It is not
     * an app row: the pane names itself through define's `title`.
     */
    const DRAWER_APP = "acedrawer";
    const SETTINGS_TITLE = "App drawer";
    const SETTINGS_WIDTH = "36rem";

    /** Setting keys, and their defaults. Every value is clamped again where it is used (metrics, applyLook, closeSoon, onMove). */
    const KEY = {
        zone: "zone", extent: "extent", trigger: "trigger", dwell: "dwell", closeDelay: "closeDelay",
        toggleKey: "toggleKey", pinned: "pinned", hint: "hint",
        side: "side", triple: "triple", offset: "offset", width: "width", top: "top", bottom: "bottom",
        scale: "scale", opacity: "opacity", motion: "motion",
        rightClick: "rightClick", highlight: "highlight", updateBar: "updateBar", gameApps: "gameApps", raiseGame: "raiseGame", developer: "developer", fastLoad: "fastLoad"
    };

    const SIDE_RIGHT = "right";
    const SIDE_LEFT = "left";
    const EXTENT_FULL = "full";
    const EXTENT_UPPER = "upper";
    const EXTENT_MIDDLE = "middle";
    const EXTENT_LOWER = "lower";
    const TRIGGER_HOVER = "hover";
    const TRIGGER_CLICK = "click";
    const TRIGGER_HOTKEY = "hotkey";
    const HINT_OFF = "off";
    const HINT_NEAR = "near";
    const HINT_ALWAYS = "always";

    /**
     * Geometry. The zone is the distance from the edge the pointer has to come within, in
     * rem: 2rem is the HUD's own margin (`.absolutecenter`), so by default the zone never
     * lies over a stock widget at its default place, and it is about four times the old
     * strip at 1440p (43px), 32px at 1080p, 64px at 4K. Mouse travel is physical pixels, so
     * low resolutions want a larger value; the floor of 1rem is 11px at 720p.
     */
    const ZONE_REM = 2;
    const ZONE_MIN_REM = 1;
    const ZONE_MAX_REM = 10;
    const ZONE_STEP_REM = 0.5;
    const PANEL_WIDTH_REM = 15;
    const WIDTH_MIN_REM = 10;
    const WIDTH_MAX_REM = 30;
    const PANEL_TOP_REM = 4;
    const PANEL_BOTTOM_REM = 4;
    const INSET_MAX_REM = 30;
    /** What must be left of the panel when the insets are large. */
    const MIN_PANEL_HEIGHT_REM = 10;
    /** An extra distance from the edge, for a drawer that should not sit on the physical edge. */
    const OFFSET_MAX_REM = 60;
    /** Whatever the offset and triple settings ask, the edge line stays in the near half of the screen. */
    const OFFSET_MAX_FRACTION = 0.45;
    /** The game spans triple screens as one wide viewport; the centre screen ends a third of the way in. */
    const TRIPLE_SCREENS = 3;
    /** The extent settings divide the edge into thirds. */
    const THIRDS = 3;
    const SIZE_STEP_REM = 0.5;

    const SCALE_DEFAULT = 1;
    const SCALE_MIN = 0.7;
    const SCALE_MAX = 1.6;
    const SCALE_STEP = 0.05;
    const OPACITY_DEFAULT = 0.92;
    const OPACITY_MIN = 0.3;
    const OPACITY_MAX = 1;
    const OPACITY_STEP = 0.02;
    /** The panel's colours, as rgb triplets so the opacity setting can complete them. */
    const PANEL_RGB = "0, 0, 0";
    const HEADER_RGB = "28, 30, 31";

    const SLIDE_MS = 300;
    /** The fade finishes first, so the panel is solid before it stops moving. */
    const FADE_MS = 220;
    const CLOSE_DELAY_MS = 350;
    const CLOSE_MIN_MS = 100;
    const CLOSE_MAX_MS = 2000;
    const DELAY_STEP_MS = 50;
    /**
     * Dwell: how long the pointer must stay in the zone before the drawer opens. Off by
     * default: a flick towards a second monitor has no dwell to give, and the flick is the
     * case the zone exists for. It is a guard for players whose pointer passes the edge on
     * the way to something else.
     */
    const DWELL_MS = 0;
    const DWELL_MAX_MS = 1000;

    /**
     * The hint: a thin line on the edge, `pointer-events: none`, under the panel, that
     * fades in while the pointer is within HINT_REACH zones of the edge -- the cursor is
     * usually hidden by then (see the header). Thin rather than zone-wide because inline
     * `pointer-events: none` is unproven in this engine (the stock uses it in stylesheets
     * only): a line under the panel blocks nothing that matters if it fails. For a few
     * seconds after every build it shows at full strength (unless the hint is off), so a
     * player who never found the old strip sees where the drawer lives.
     */
    const HINT_REACH = 2;
    const HINT_LINE_REM = 0.3;
    const HINT_FADE_MS = 150;
    const HINT_INTRO_MS = 4000;
    const HINT_ALPHA_NEAR = "0.9";
    const HINT_ALPHA_ALWAYS = "0.35";
    const HINT_ALPHA_OFF = "0";
    /** Red, so the line reads against the scene: a white one was not seen in game (2026-09-23). */
    const HINT_COLOUR = "rgb(255, 40, 40)";
    /**
     * The zone drawn as a box while the drawer's settings pane is open, so a player changing
     * the zone or the extent sees the area that opens the drawer rather than a number.
     */
    const ZONE_BOX_BG = "rgba(255, 40, 40, 0.18)";
    const ZONE_BOX_BORDER = "1px solid rgba(255, 40, 40, 0.6)";

    /**
     * A pointer sample that jumps more than this fraction of the screen from the previous
     * one is not a movement. With the drawer on the left edge and a second monitor on the
     * right, the pointer leaving the game to the right opened the drawer (in game
     * 2026-09-23): the engine reports **0,0** as the pointer leaves the window and the real
     * position when it returns (log 2026-09-23 19:02: "2499,249 to 0,0", then "0,0 to
     * 2552,219"). A hand at 5000 px/s moves about 85px between two 58.5 fps samples; a
     * quarter of the screen is far beyond that. Neither a jump nor a repeat of the previous
     * position opens the drawer, and the first few jumps are logged.
     */
    const JUMP_FRACTION = 0.25;
    const JUMP_LOG_MAX = 5;

    /**
     * How the panel comes and goes. The slide is the stock idiom, but nothing in the stock
     * UI moves a panel this large and it was seen to hitch in game (2026-09-23); a fade
     * moves nothing, and "none" is instant.
     */
    const MOTION_SLIDE = "slide";
    const MOTION_FADE = "fade";
    const MOTION_NONE = "none";

    /** Above the stock HUD, below nothing in particular; the HUD does not use z-index much. The hint sits under the panel. */
    const Z_INDEX = "9000";
    const HINT_Z_INDEX = "8999";
    /** While a dialog is open the drawer stands under it (the game's is at z-index 100), and under the loader's windows as ever. */
    const UNDER_DIALOG_Z_INDEX = "98";
    const UNDER_DIALOG_HINT_Z_INDEX = "97";

    /** What 1rem is when nothing says: the browser default, for the harness. */
    const FALLBACK_PX_PER_REM = 16;
    const LOG_DECIMALS = 2;

    /**
     * Where the drawer belongs: the HUD, never a stock menu page, and a page of our own
     * (a preview, a harness) when an app runs on it. The loader is on every page, so ready()
     * fires on every page too. On the menus a zone sat over the stock menus' own scrollbars
     * at the right edge, and an app running there (one that changes a menu) brought a drawer
     * listing every HUD app as "not-for-this-page"; the menus have ACE APPS in Settings.
     */
    const HUD_PAGE = ACEUIAppLoader.HUD_PAGE;
    const LOADED_STATUS = "loaded";
    /** The loader's status for an app installed but not listed for this page: no row for it. */
    const NOT_HERE_STATUS = "not-for-this-page";
    /** The game's own pages other than the HUD (uiresources/*.html, game 0.9.1). */
    const MENU_PAGES = [
        "blank.html", "drivercenter.html", "driverlabels.html", "drivingacademy.html", "empty.html",
        "gallery.html", "ingame.html", "intro.html", "menu.html", "multiplayer.html", "paintshop.html",
        "paintshop_legacy.html", "partshop.html", "replay.html", "settings.html", "simgrid.html",
        "singleplayer.html", "vehicles.html"
    ];

    /** One palette for every surface the loader draws; see ACEUIAppLoader.dom. */
    /**
     * The drawer's colours and font: the library's own (`dom.THEME`) to start with, and a few that
     * are the drawer's alone. A copy, so that `theme()` restyles the drawer and nothing else: the
     * windows and panels of apps read the library's.
     */
    const THEME_OWN = {
        title: "#fff",                          // the word APPS in the header
        panelRgb: PANEL_RGB,                    // the panel's colour as "r, g, b": the player's Opacity gives the rest
        headerRgb: HEADER_RGB,                  // the header's and the group titles', the same way
        edge: HINT_COLOUR,                      // the line at the screen edge
        highlightBg: "rgba(220, 40, 40, 0.28)", // the tint on an app pointed at, its border, and the name on it
        highlightBorder: "2px solid rgba(255, 70, 70, 0.95)",
        highlightLabelBg: "rgba(150, 20, 20, 0.9)",
        zoneBg: ZONE_BOX_BG,                    // the zone, drawn while one of its settings is pointed at, and its border
        zoneBorder: ZONE_BOX_BORDER
    };
    /** The library's that the drawer draws with: the rest of `dom.THEME` (controls, a window's header) is not the drawer's to restyle. */
    const THEME_SHARED = ["ink", "inkDim", "inkOff", "on", "hoverBg", "border", "font"];
    /** `panelRgb` and `headerRgb` are three numbers, because the player's Opacity gives the fourth: anything else would draw nothing. */
    const THEME_RGB = /^\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*$/;
    /** How often a drawer is built again because something changed its theme while it was being built, before that is given up. */
    const BUILD_ROUNDS_MAX = 3;
    const THEME_DEFAULT = {};
    const THEME = {};

    [ACEUIAppLoader.dom.THEME, THEME_OWN].forEach(function (source) {
        Object.keys(source).forEach(function (key) {
            THEME_DEFAULT[key] = source[key];
            THEME[key] = source[key];
        });
    });

    const TITLE_TEXT = "APPS";
    /**
     * Words, not symbols. The main font has no gear glyph -- it rendered as a blank box
     * in game -- and the stock UI's icon font ('icons', /fonts/acevoicons.ttf) addresses
     * its glyphs by bare characters whose meanings are not documented anywhere we can
     * check, so guessing one risks showing the wrong picture rather than none.
     */
    const OPTIONS_GLYPH = "OPTIONS";
    /** How long after the drawer is built its own options, open before the reload, are waited for. */
    const PANE_BACK_WAIT_MS = 3000;

    /**
     * A name on every part, for whoever restyles the drawer or looks into it (2026-12-26). The
     * drawer draws itself with inline styles, as before; these style nothing. A stylesheet rule
     * on one of them needs `!important` to win over the inline value. All carry the prefix: a
     * bare name could meet a rule of the game's (`ks-hud .hidden` is one).
     */
    const PART = {
        panel: "ace-drawer",
        header: "ace-drawer-header",
        title: "ace-drawer-title",
        count: "ace-drawer-count",
        button: "ace-drawer-button",
        body: "ace-drawer-body",
        list: "ace-drawer-list",
        track: "ace-drawer-track",
        thumb: "ace-drawer-thumb",
        app: "ace-drawer-app",
        row: "ace-drawer-row",
        box: "ace-drawer-box",
        label: "ace-drawer-label",
        gear: "ace-drawer-gear",
        status: "ace-drawer-status",
        empty: "ace-drawer-empty",
        group: "ace-drawer-group",
        groupHead: "ace-drawer-group-head",
        groupMark: "ace-drawer-group-mark",
        groupTitle: "ace-drawer-group-title",
        groupCount: "ace-drawer-group-count",
        groupBody: "ace-drawer-group-body",
        edge: "ace-drawer-edge",
        zone: "ace-drawer-zone",
        gameApp: "ace-drawer-game-app",
        note: "ace-drawer-note"
    };

    /** What a part says of itself, as attributes: which app, whether it is on, and the drawer's own state on its panel. */
    const ATTR = {
        // not the loader's own `data-app`: that one marks an app's root, and the page is searched by it
        app: "data-drawer-app",
        on: "data-on",
        developer: "data-developer",
        status: "data-status",
        group: "data-group",
        folded: "data-folded",
        open: "data-open",
        pinned: "data-pinned",
        side: "data-side",
        gameApp: "data-game-app"
    };

    /** A pack's apps are listed under the pack's title, and the title folds them away; which are folded, kept until the game closes. */
    const FOLD_STORE_KEY = "acedrawer.folded";
    const FOLD_OPEN_MARK = "-";
    const FOLD_SHUT_MARK = "+";
    const PIN_TEXT = "PIN";
    const PINNED_TEXT = "PINNED";
    const EMPTY_TEXT = "no apps loaded on this page";
    const DEV_TEXT = "DEVELOPER APPS";

    /** How the pane lays its sections out, and how many decimals each kind of value shows. */
    const SECTION_COLUMNS = 2;
    const DIGITS_REM = 1;
    const DIGITS_MS = 0;
    const DIGITS_FACTOR = 2;

    /** The drawer's settings, in the order the pane draws them. */
    const SPECS = [
        { key: "opening", type: "section", label: "Opening", columns: SECTION_COLUMNS },
        { key: KEY.zone, type: "range", label: "Edge zone", value: ZONE_REM, min: ZONE_MIN_REM, max: ZONE_MAX_REM, step: ZONE_STEP_REM, unit: "rem", digits: DIGITS_REM,
            hint: "how close to the edge the pointer must come; 2 is the HUD's own margin. Mouse travel is in pixels, so a low resolution wants more" },
        { key: KEY.extent, type: "choice", label: "Along the edge", value: EXTENT_FULL, options: [EXTENT_FULL, EXTENT_UPPER, EXTENT_MIDDLE, EXTENT_LOWER], segmented: true,
            hint: "which part of the edge opens it: the whole height or one third of it" },
        { key: KEY.trigger, type: "choice", label: "Open with", value: TRIGGER_HOVER, options: [TRIGGER_HOVER, TRIGGER_CLICK, TRIGGER_HOTKEY], segmented: true,
            labels: { hover: "Hover", click: "Click at edge", hotkey: "Hotkey only" },
            hint: "hover: reaching the zone opens it; click: a left click in the zone; hotkey only: the key below (with no key bound, hover applies)" },
        { key: KEY.dwell, type: "range", label: "Dwell", value: DWELL_MS, min: 0, max: DWELL_MAX_MS, step: DELAY_STEP_MS, unit: "ms", digits: DIGITS_MS,
            // shown whenever hover is the trigger in force, which "hotkey only" with no key bound also is (triggerNow)
            when: function (app) {
                const S = ACEUIAppLoader.settings;
                const trigger = S.get(app, KEY.trigger);

                return trigger === TRIGGER_HOVER || (trigger === TRIGGER_HOTKEY && !S.get(app, KEY.toggleKey));
            },
            hint: "how long the pointer must stay in the zone before it opens; 0 opens at once, which is what a flick to the edge needs" },
        { key: KEY.closeDelay, type: "range", label: "Close after", value: CLOSE_DELAY_MS, min: CLOSE_MIN_MS, max: CLOSE_MAX_MS, step: DELAY_STEP_MS, unit: "ms", digits: DIGITS_MS,
            hint: "how long the pointer can be away from the drawer before it closes" },
        { key: KEY.toggleKey, type: "key", label: "Toggle key", value: "",
            hint: "a key that opens and closes it from anywhere; click, then press the key. Delete while waiting unbinds it" },
        { key: KEY.pinned, type: "toggle", label: "Always open", value: false,
            hint: "on the screen at once and after every reload; PIN in the header or the key puts it away" },
        { key: KEY.hint, type: "choice", label: "Edge hint", value: HINT_NEAR, options: [HINT_OFF, HINT_NEAR, HINT_ALWAYS], segmented: true,
            labels: { off: "Off", near: "When near", always: "Always" },
            hint: "a thin line on the edge: as the pointer nears it (the cursor is often hidden by then), always, or never" },
        { key: "panel", type: "section", label: "Panel", columns: SECTION_COLUMNS },
        { key: KEY.side, type: "choice", label: "Side", value: SIDE_RIGHT, options: [SIDE_LEFT, SIDE_RIGHT], segmented: true,
            hint: "the edge it lives on. With a second monitor to the right, the left edge is the one the pointer cannot leave through" },
        { key: KEY.triple, type: "toggle", label: "Triple screen (experimental)", value: false,
            hint: "puts the edge a third of the way in, where the centre screen ends. Untested on a real triple: if the drawer lands in the wrong place, switch it off and report the [drawer] built line from your log" },
        { key: KEY.offset, type: "range", label: "Edge offset", value: 0, min: 0, max: OFFSET_MAX_REM, step: SIZE_STEP_REM, unit: "rem", digits: DIGITS_REM,
            hint: "moves the edge the drawer uses inwards from the screen edge, on top of the triple-screen third" },
        { key: KEY.width, type: "range", label: "Width", value: PANEL_WIDTH_REM, min: WIDTH_MIN_REM, max: WIDTH_MAX_REM, step: SIZE_STEP_REM, unit: "rem", digits: DIGITS_REM },
        { key: KEY.top, type: "range", label: "Top inset", value: PANEL_TOP_REM, min: 0, max: INSET_MAX_REM, step: SIZE_STEP_REM, unit: "rem", digits: DIGITS_REM },
        { key: KEY.bottom, type: "range", label: "Bottom inset", value: PANEL_BOTTOM_REM, min: 0, max: INSET_MAX_REM, step: SIZE_STEP_REM, unit: "rem", digits: DIGITS_REM },
        { key: KEY.scale, type: "range", label: "Scale", value: SCALE_DEFAULT, min: SCALE_MIN, max: SCALE_MAX, step: SCALE_STEP, digits: DIGITS_FACTOR,
            hint: "the size of the rows and text; the width is its own setting" },
        { key: KEY.opacity, type: "range", label: "Opacity", value: OPACITY_DEFAULT, min: OPACITY_MIN, max: OPACITY_MAX, step: OPACITY_STEP, digits: DIGITS_FACTOR },
        { key: KEY.motion, type: "choice", label: "Motion", value: MOTION_SLIDE, options: [MOTION_SLIDE, MOTION_FADE, MOTION_NONE], segmented: true,
            labels: { slide: "Slide", fade: "Fade", none: "None" },
            hint: "how it appears: slide in from the edge, fade in place, or at once. Fade moves nothing, if the slide stutters on your machine" },
        { key: "apps", type: "section", label: "Apps", columns: SECTION_COLUMNS },
        { key: KEY.rightClick, type: "toggle", label: "Right-click an app for its options", value: true,
            hint: "a right-click on an app, or on its row in the drawer, opens its options (beside the app, or where you last dragged them); another, on the app, its row or the options, shuts them; a right-click on this pane shuts it too. For every app that has options and does not turn it off itself" },
        { key: KEY.highlight, type: "toggle", label: "Highlight an app when pointing at it", value: true,
            hint: "while the pointer is on an app's row here, its widgets on the HUD are tinted red with its name, so you can see which is which. Nothing shows for an app that is off or has no widget" },
        { key: KEY.gameApps, type: "toggle", label: "List the game's own apps", value: true,
            hint: "the game's own HUD apps (speedometer, tyres, map...) get a switch each under GAME APPS, below your apps. They are the game's own switches, the ones in Settings > Gameplay, so either place changes both" },
        { key: KEY.raiseGame, type: "toggle", label: "The game's apps come to the front when pressed", value: true,
            hint: "a press on one of the game's own HUD apps (speedometer, tyres, radar...) brings it in front of your apps and of the game's other apps, as a press on one of your apps does. Off: the game's apps are left exactly as the game draws them" },
        // the developer switch, kept in its own stores as it always was (and on Settings > Gameplay > UI APPS as well):
        // this row mirrors it (syncDeveloper), it is not a second copy of the choice
        { key: KEY.developer, type: "toggle", label: "Show developer apps", value: false,
            hint: "the tools for people who write apps (console, profiler, probe...) are listed under DEVELOPER APPS, the last of the list. Off: they are not listed and not running" },
        { key: "loader", type: "section", label: "Loader", columns: SECTION_COLUMNS },
        // the loader's own option, kept in its own store and shown on Settings > Gameplay > UI APPS as well:
        // this row mirrors that value (syncUpdateBar), it is not a second copy of the choice
        { key: KEY.updateBar, type: "toggle", label: "Game update warning", value: true,
            hint: "after a big game update, a red bar in the car says the loader needs updating; small patches never show it. Off: no red bar after any update. The same switch as in Settings > Gameplay > UI APPS" },
        // another of the loader's own options, mirrored the same way (syncUpdateBar)
        { key: KEY.fastLoad, type: "toggle", label: "Load apps faster (experimental)", value: false,
            hint: "apps are handed to the game a few at a time, so they are all there sooner when a session starts; from the next screen on. Switch it off if an app misbehaves. The same switch as in Settings > Gameplay > UI APPS" }
    ];

    /** Defaults by key, read from SPECS so there is one copy of each. */
    const DEFAULTS = {};

    SPECS.forEach(function (spec) {
        if (spec.type !== "section") { DEFAULTS[spec.key] = spec.value; }
    });

    const state = {
        built: false,
        open: false,
        panel: null,
        unguardClicks: null,
        barSynced: false,       // the game update warning row has been filled from the loader's own option
        barSyncing: false,      // ...and is being filled right now, which is not the player changing it
        header: null,
        list: null,
        count: null,
        devSyncing: false,      // the "Show developer apps" row is being filled from the switch, which is not the player changing it
        hint: null,             // the edge line
        zoneBox: null,          // the zone drawn while the settings pane is open
        track: null,            // the list's scrollbar gutter and thumb
        thumb: null,
        scroller: null,         // ACEUIAppLoader.scroll handle for the list
        pin: null,              // the PIN button in the header
        apps: [],               // { name, title, status, developer, holder, row, box, label, gear }
        visible: {},            // name -> bool, persisted
        modes: {},              // name -> the one HUD it shows on (MODES); absent: both. Persisted
        modeWait: null,         // cancels the wait for the game mode on the HUD
        dev: {},                // name -> is it a developer tool, from the rows we built
        developer: false,       // show the apps that call themselves developer tools
        groups: [],             // { name, title, holder, head, mark, count, body, apps }: the packs' sections of the list
        folded: Object.create(null), // group name -> true, the ones folded away
        gameGroup: null,        // the group of the game's own apps, when it is listed
        listedFrom: null,       // the loader's entries the drawer was last built from, to build it again when its theme changes
        rowHooks: [],           // the functions asked to be told of every row (`onRow`)
        building: false,        // a build is in hand: one asked for from inside it waits for its end
        rethemed: false,        // the theme was changed during the build in hand
        rebuildWith: null,      // the entries a build asked for from inside one is to be made from
        devGroup: null,         // the group of the developer tools, when there are any
        gameRows: [],           // { widget, holder, box, label, note, asked }: its rows
        paneWait: null,         // the wait for the drawer's own options to come back after a reload
        gameWait: null,         // the wait for the HUD's layout and mode, when the group could not be built with the drawer
        mapMode: "",            // the size the track map had when it was switched off here
        openers: {},            // name -> what to open when its OPTIONS button is clicked
        touched: false,         // the user flipped a switch: newer than anything on disk
        touchedNames: {},       // which app switches were flipped before the HUD store was adopted
        touchedDev: false,      // and whether the developer switch was
        waitingForStore: false, // a HUD adoption is waiting for the game's own storage to fill
        cancelStoreWait: null,  // and how to stop it waiting
        closeTimer: 0,
        dwellTimer: 0,
        introTimer: 0,
        intro: false,           // the hint is showing at full strength after a build
        buttonHeld: false,      // a mouse button is down: a drag to the edge is not a request to open
        leftDown: false,        // the left one is: a middle or right release meanwhile lets nothing go
        opts: null,             // the settings as last read, a plain object (see readOptions)
        look: null,             // the metrics last applied, for the log and the tests
        wired: false,           // the window listeners are on (once per page)
        unsubscribe: null,      // settings.onChange, subscribed once
        unbindKey: null,        // keys.bind, bound once
        last: { x: 0, y: 0, known: false },     // the previous pointer sample, for the jump guard
        jumpsLogged: 0,
        syncTimer: 0,           // the list's scrollbar is measured after a slide, never during one
        parkTimer: 0,           // the panel is hidden (and, after a fade, parked) once it has finished going
        visitPending: false     // opened by the hotkey: no auto-close until the pointer has reached the panel
    };

    const persist = ACEUIAppLoader.persist;

    /**
     * Read the saved switches immediately, while the library is still loading and before
     * any app root exists, so applyStored() can hide a switched-off app the moment the
     * loader creates it. The HUD store is preferred when it happens to be ready already;
     * otherwise localStorage carries us until adoptHudStore() picks it up.
     */
    /**
     * A stored switch map as the drawer can use it: a plain object, and of its entries only
     * the booleans (a hand-edited or damaged store's "false" would otherwise read as on).
     * Null for anything that is not a map.
     */
    const switchesOf = function (stored) {
        if (!stored || typeof stored !== "object" || Array.isArray(stored)) { return null; }

        const out = {};

        Object.keys(stored).forEach(function (name) {
            if (typeof stored[name] === "boolean") { out[name] = stored[name]; }
        });

        return out;
    };

    /** The developer switch as stored: on only when it says true. */
    const developerOf = function (dev) {
        return Boolean(dev && typeof dev === "object" && dev.on === true);
    };

    /** A stored mode map: of its entries only the known modes. Null for anything that is not a map. */
    const modesOf = function (stored) {
        if (!stored || typeof stored !== "object" || Array.isArray(stored)) { return null; }

        const out = {};

        Object.keys(stored).forEach(function (name) {
            if (MODES.indexOf(stored[name]) >= 0) { out[name] = stored[name]; }
        });

        return out;
    };

    /** The game-storage record as `{ apps, dev, modes }` in the shapes the HUD records have, or null. */
    const gameRecord = function () {
        if (!persist.storeLoaded()) { return null; }

        const record = persist.readStore(GAME_STORE_KEY);

        if (!record || typeof record !== "object") { return null; }

        return {
            apps: switchesOf(record.apps),
            dev: typeof record.developer === "boolean" ? { on: record.developer } : null,
            modes: modesOf(record.modes)
        };
    };

    /**
     * The switches a HUD layout record holds: this page's HUD's, else the racing layout's, else
     * free roam's, read from the game's storage. A player coming from 0.27.0 has them only there,
     * and the first page to read them may have no HUD (Settings > UI APPS) or the free roam HUD,
     * whose layout never had them; neither may show every app on (review 2026-12-13).
     */
    const hudSwitches = function () {
        return {
            apps: switchesOf(persist.readHud(HUD_ID) || persist.readLayout(HUD_ID)),
            dev: persist.readHud(DEV_HUD_ID) || persist.readLayout(DEV_HUD_ID)
        };
    };

    /**
     * The switches as stored, in the one order every reader uses: the game's own storage, then
     * the HUD layout record, then localStorage. `{ apps, dev, modes }`, each null when nothing
     * says. The modes are only ever in the game's storage and localStorage: a HUD record is per
     * HUD, and which HUD an app belongs on cannot live in one of them.
     * (build() once read the HUD record first on its own and started an app switched off in
     * Settings a moment after the HUD had loaded it switched off, in game 2026-09-27.)
     */
    const storedSwitches = function () {
        const game = gameRecord();
        const hud = hudSwitches();

        return {
            apps: (game && game.apps) || hud.apps || switchesOf(persist.readLocal(STORE_KEY)),
            dev: (game && game.dev) || hud.dev || persist.readLocal(DEV_STORE_KEY),
            modes: (game && game.modes) || modesOf(persist.readLocal(MODES_STORE_KEY))
        };
    };

    const loadStored = function () {
        const found = storedSwitches();
        const stored = found.apps;
        const dev = found.dev;

        if (stored && !state.touched) { state.visible = stored; }

        if (dev && !state.touched) { state.developer = developerOf(dev); }

        if (found.modes && !state.touched) { state.modes = found.modes; }
    };

    loadStored();

    // ---- tiny DOM helpers ----------------------------------------------------------

    const css = ACEUIAppLoader.dom.css;
    const div = ACEUIAppLoader.dom.div;
    const clamp = ACEUIAppLoader.clamp;

    /** Set the text of an element we already have; `dom.make` covers the create-and-fill case. */
    const text = function (node, value) {
        node.textContent = value;

        return node;
    };

    /** Give a part its name (PART); the node comes back. */
    const named = function (node, part) {
        node.classList.add(part);

        return node;
    };

    /** Say something of a part as an attribute (ATTR); a boolean is written as "true" or "false". */
    const mark = function (node, attr, value) {
        if (node) { node.setAttribute(attr, String(value)); }

        return node;
    };

    // ---- the drawer's own settings -------------------------------------------------

    /**
     * The settings as a plain object: the mouse handler reads a dozen of them per event,
     * and a lookup through the settings module for each would be twelve filters over the
     * spec list. Refreshed on build and on every change. Without the settings module (a
     * bare harness) the defaults apply.
     */
    const readOptions = function () {
        const settings = ACEUIAppLoader.settings;
        const opts = {};

        Object.keys(DEFAULTS).forEach(function (key) {
            const value = settings ? settings.get(DRAWER_APP, key) : undefined;

            opts[key] = value === undefined ? DEFAULTS[key] : value;
        });

        state.opts = opts;

        return opts;
    };

    const options = function () {
        return state.opts || readOptions();
    };

    /** The trigger in force: "hotkey only" with no key bound would leave no way in, so hover applies. */
    const triggerNow = function () {
        const opts = options();

        return opts.trigger === TRIGGER_HOTKEY && !opts.toggleKey ? TRIGGER_HOVER : opts.trigger;
    };

    /**
     * What 1rem is, in px. The stock resize() writes it inline on <html> and publishes it
     * as window.FontSize; getComputedStyle reports inline values in this engine, so the
     * three agree in game and the last is what a browser harness has.
     */
    const pxPerRem = function () {
        const root = document.documentElement;
        const published = typeof window.FontSize === "number" ? window.FontSize : 0;

        // this runs on every pointer move: the style read is only made when the stock published nothing
        if (published) { return published; }

        const inline = root ? parseFloat(root.style.fontSize) : 0;

        if (inline) { return inline; }

        return (root ? parseFloat(getComputedStyle(root).fontSize) : 0) || FALLBACK_PX_PER_REM;
    };

    /**
     * The geometry in px, from the settings and the viewport alone: no layout reads (the
     * panel is mid-slide for 300 ms, and layout reads lag in this engine), no calc() (an
     * inline calc is applied as nothing). Clamped so no stored value can put the drawer
     * where it cannot be reached or leave nothing of it: the edge line stays in the near
     * half of the screen and the insets leave MIN_PANEL_HEIGHT_REM. `viewport`, optional,
     * is `{ W, H, pxPerRem }` in place of the real ones: the tests walk every screen shape
     * from 720p to a spanned triple through it, since none of them is on a desk here.
     */
    const metrics = function (viewport) {
        const opts = options();
        const given = viewport || {};
        const ppr = given.pxPerRem || pxPerRem();
        const W = given.W || window.innerWidth;
        const H = given.H || window.innerHeight;
        const minHeight = MIN_PANEL_HEIGHT_REM * ppr;
        let top = clamp(opts.top, 0, INSET_MAX_REM) * ppr;
        let bottom = clamp(opts.bottom, 0, INSET_MAX_REM) * ppr;

        if (top + bottom > H - minHeight) {
            bottom = Math.max(0, H - minHeight - top);
            top = Math.min(top, Math.max(0, H - minHeight));
        }

        return {
            W: W,
            H: H,
            pxPerRem: ppr,
            side: opts.side === SIDE_LEFT ? SIDE_LEFT : SIDE_RIGHT,
            zonePx: clamp(opts.zone, ZONE_MIN_REM, ZONE_MAX_REM) * ppr,
            offsetPx: Math.min(clamp(opts.offset, 0, OFFSET_MAX_REM) * ppr + (opts.triple ? W / TRIPLE_SCREENS : 0), W * OFFSET_MAX_FRACTION),
            widthPx: clamp(opts.width, WIDTH_MIN_REM, WIDTH_MAX_REM) * ppr,
            topPx: top,
            bottomPx: bottom,
            extentTop: opts.extent === EXTENT_MIDDLE ? H / THIRDS : (opts.extent === EXTENT_LOWER ? H * (THIRDS - 1) / THIRDS : 0),
            extentBottom: opts.extent === EXTENT_UPPER ? H / THIRDS : (opts.extent === EXTENT_MIDDLE ? H * (THIRDS - 1) / THIRDS : H)
        };
    };

    /**
     * How far a pointer x is from the edge line the drawer uses; negative beyond it. From the
     * whole pixel applyLook writes the panel at: from the fraction, the panel's first column
     * at a fractional offset (1rem at 1440p is 21.33px) was in neither the zone nor the panel,
     * and a pointer resting there closed the drawer under it (second review, 2026-09-24).
     */
    const edgeDistance = function (x, m) {
        const offset = Math.round(m.offsetPx);

        return m.side === SIDE_LEFT ? x - offset : m.W - offset - x;
    };

    const inExtent = function (y, m) {
        return y >= m.extentTop && y <= m.extentBottom;
    };


    /** True while a dialog is open. What is under the name may be an app's own, from before the library had it: then never. */
    const underDialog = function () {
        const dialog = ACEUIAppLoader.dialog;

        try {
            return Boolean(dialog) && typeof dialog.showing === "function" && dialog.showing() === true;
        } catch (e) {
            return false;
        }
    };

    /** The layers of the drawer and of its hint and zone box: under an open dialog, or their own. */
    const layers = function () {
        const under = underDialog();

        return { panel: under ? UNDER_DIALOG_Z_INDEX : Z_INDEX, hint: under ? UNDER_DIALOG_HINT_Z_INDEX : HINT_Z_INDEX };
    };

    const relayer = function () {
        const now = layers();

        [[state.panel, now.panel], [state.hint, now.hint], [state.zoneBox, now.hint]].forEach(function (pair) {
            if (pair[0] && pair[0].style.zIndex !== pair[1]) { pair[0].style.zIndex = pair[1]; }
        });

        // The tint a row draws over its app is far above the dialog's layer, and under a dialog nothing
        // would take it away again (the pointer cannot leave a row it can no longer reach): it goes now.
        if (now.panel === UNDER_DIALOG_Z_INDEX && highlight.pointed !== null) { pointAt(null); }
    };

    if (ACEUIAppLoader.dialog && typeof ACEUIAppLoader.dialog.watch === "function") { ACEUIAppLoader.dialog.watch(relayer); }

    /** Pointer coordinates are whole pixels; the boundaries are not (W / 3, rem multiples), so a hair of slack at each. */
    const EDGE_EPSILON_PX = 0.001;

    const inZone = function (x, y, m) {
        const mm = m || metrics();
        const d = edgeDistance(x, mm);

        return d >= -EDGE_EPSILON_PX && d <= mm.zonePx + EDGE_EPSILON_PX && inExtent(y, mm);
    };

    const nearZone = function (x, m) {
        const d = edgeDistance(x, m);

        return d >= 0 && d <= m.zonePx * HINT_REACH;
    };

    const inPanel = function (x, y, m) {
        const mm = m || metrics();
        const d = edgeDistance(x, mm);

        // the box as applyLook writes it, in whole pixels
        return d >= 0 && d <= Math.round(mm.widthPx) && y >= Math.round(mm.topPx) && y <= mm.H - Math.round(mm.bottomPx);
    };

    // ---- visibility ----------------------------------------------------------------

    /**
     * An app's root. The switches are applied on every page now, and on a menu page an app
     * that is not loaded there has no root: a stock element that happens to share its name
     * must not be hidden, so there only the element the loader made (its data-app) counts.
     */
    const rootOf = function (name, page) {
        const node = document.getElementById(name);
        const attr = ACEUIAppLoader.loader ? ACEUIAppLoader.loader.APP_ATTR : "data-app";

        if (!node || node.getAttribute(attr) === name) { return node; }

        return MENU_PAGES.indexOf(page || ACEUIAppLoader.page) >= 0 ? null : node;
    };

    /**
     * Whether this app calls itself a developer tool. The rows know once the drawer is
     * built, but the question is asked before that too -- the loader calls applyStored the
     * moment it creates an app's root, and the drawer is not built until every app has
     * loaded -- so the loader's own copy of the manifest answers until then.
     */
    const isDeveloper = function (name) {
        const loader = ACEUIAppLoader.loader;

        if (Object.prototype.hasOwnProperty.call(state.dev, name)) { return state.dev[name]; }

        return Boolean(loader && loader.isDeveloper(name));
    };

    /**
     * Is this app on? A developer app is also off while the developer switch is, and that
     * gate belongs here rather than in the code that flips switches: everything goes
     * through this one function -- applyVisibility, applyStored, refreshAll, and the
     * loader's own `enabled`, which decides whether an app is even started. So a developer
     * app cannot be started, shown, or brought back by its hotkey while the switch is off,
     * and its own switch is left exactly as the user last set it, ready for when it is on
     * again. That default is "on": flipping the developer switch should show the tools
     * working, not three rows that each need switching on as well.
     */
    /**
     * Where an app shows before the player has said anything about it: its app.json `show`
     * (loader.defaultShow), "on" when the loader does not know the app. It holds only while the
     * switch map has no entry for the app; the first change pins both the switch and the mode
     * (see `pin`), so a default changed in a later version of an app never moves a choice made.
     */
    const defaultPlace = function (name) {
        const loader = ACEUIAppLoader.loader;

        return loader && typeof loader.defaultShow === "function" ? loader.defaultShow(name) : PLACE_ON;
    };

    const untouched = function (name) {
        return typeof state.visible[name] !== "boolean";
    };

    /** An app's own switch: what is stored, else its default. */
    const isOn = function (name) {
        return untouched(name) ? defaultPlace(name) !== PLACE_OFF : state.visible[name];
    };

    /** The one HUD an app is limited to, or undefined for both: what is stored, else its default's. */
    const modeOf = function (name) {
        if (state.modes[name]) { return state.modes[name]; }

        const place = untouched(name) ? defaultPlace(name) : PLACE_ON;

        return MODES.indexOf(place) >= 0 ? place : undefined;
    };

    /** Write an app's default into the maps, before a change is made on top of it. */
    const pin = function (name) {
        if (!untouched(name)) { return; }

        const only = modeOf(name);

        state.visible[name] = isOn(name);

        if (only) { state.modes[name] = only; }
    };

    const isVisible = function (name) {
        if (!state.developer && isDeveloper(name)) { return false; }

        return isOn(name) && modeAllows(name);
    };

    /**
     * The HUD this page is, MODE_RACING or MODE_FREEROAM, or null: off the HUD, or before the
     * game has said (its UI state model arrives a moment after the page loads).
     */
    const currentMode = function () {
        const ui = window.ModelUIState;

        if (ACEUIAppLoader.page !== HUD_PAGE || !ui || typeof ui.gamemode !== "string") { return null; }

        return GAME_MODES[ui.gamemode] || null;
    };

    /** Whether an app's mode lets it show here: always off the HUD, and while the mode is not known. */
    const modeAllows = function (name) {
        const here = currentMode();
        const only = modeOf(name);

        return !here || !only || only === here;
    };

    /** An app's own switch, whatever the developer switch or the HUD says: on or off. */
    const switchOf = function (name) {
        return isOn(name);
    };

    /** Where an app shows, as the UI APPS tab offers it: one of PLACES. */
    const placeOf = function (name) {
        if (!isOn(name)) { return PLACE_OFF; }

        return modeOf(name) || PLACE_ON;
    };

    /**
     * The drawer is on one HUD, and its switch is for that HUD (the player's choice, 2026-12-13):
     * off here leaves an app on for the other HUD, on here adds this HUD to where it shows, so an
     * off-and-on in the drawer puts back exactly what UI APPS set. Fully off is UI APPS' to set;
     * off here on an app that shows only here is off. On here for an app that was off shows it
     * here only.
     */
    const setHere = function (name, on, here) {
        pin(name);

        const other = here === MODE_RACING ? MODE_FREEROAM : MODE_RACING;
        const only = state.modes[name];

        if (on) {
            if (state.visible[name] === false) {
                state.visible[name] = true;
                state.modes[name] = here;
            } else if (only === other) {
                delete state.modes[name];
            }

            return;
        }

        if (state.visible[name] === false || only === other) { return; }

        if (only === here) {
            state.visible[name] = false;
        } else {
            state.modes[name] = other;
        }
    };

    /** Put one app at a place (see PLACES): the switch and the mode together. False for a place that is not one. */
    const setPlace = function (name, place) {
        if (PLACES.indexOf(place) < 0) { return false; }

        pin(name);
        state.visible[name] = place !== PLACE_OFF;

        if (MODES.indexOf(place) >= 0) {
            state.modes[name] = place;
        } else if (place === PLACE_ON) {
            delete state.modes[name];
        }

        return true;
    };

    /**
     * Write every store: localStorage for the instant reload, the HUD store (on the HUD) and
     * the game's own storage (on every page) for disk.
     */
    const store = function () {
        persist.save(HUD_ID, STORE_KEY, state.visible);
        persist.save(DEV_HUD_ID, DEV_STORE_KEY, { on: state.developer });
        persist.writeLocal(MODES_STORE_KEY, state.modes);
        // only once the engine has filled the container from disk: a write before that would
        // make it look filled (adoption would take our partial record for the disk's), and its
        // save sends every key, which then would be only ours. adopt() writes it once it is real.
        if (persist.storeLoaded()) {
            persist.writeStore(GAME_STORE_KEY, { apps: state.visible, developer: state.developer, modes: state.modes });
        }
    };

    /**
     * Switch an app on or off for real.
     *
     * Hiding the root is not enough: a hidden app keeps its key handlers, its frame loop
     * and its sounds (DOOM still answered Insert and played music while "disabled"). So
     * the loader is asked to stop it through its own detach, and to start it again on
     * the way back. The root is hidden as well, which is the whole story for an app that
     * never gave the loader a detach.
     */
    // ---- where an app's widgets are ---------------------------------------------------
    //
    // Pointing at an app's row tints its widgets, so with a dozen apps on the HUD you can see
    // which is which without switching them off and on to find out (2026-12-19). The tint is a
    // box of the drawer's own laid over the game: nothing of the app's is touched, read or
    // restyled beyond asking where its element is.

    /** Under the drawer and its hint, over everything an app draws. */
    /**
     * An app's root element is tinted when the app has nothing else to tint, unless it spans this share of the
     * screen or more, either way. The loader's container stretches what is in it: a root the app never positioned
     * is as high as the HUD (measured in the game, 2026-12-23: 0 wide and 94% high for six apps with nothing of
     * their own on screen), so with content straight in it, it would be a strip down the whole screen. A root an
     * app positioned as its widget measured as that widget (RingMate's six, 8% to 30% wide); the largest panel of
     * any app that day was 47% high. For the ten apps whose panel IS their root, the root's box was the panel's
     * to the pixel; the area its children cover was not (2 of 10), nor the area of everything in it (1 of 10).
     */
    const ROOT_SPAN_MAX = 0.9;
    const HIGHLIGHT_Z_INDEX = "8998";
    /** Above the loader's windows (9100), for the tint over an options window. */
    const HIGHLIGHT_WINDOW_Z_INDEX = "9150";
    /** While the pointer is on a row the tint is worked out again this often, from how things are at that moment. */
    const HIGHLIGHT_FOLLOW_MS = 120;
    /** An app's own `me.widgets` function is its code, not ours: it is asked once in this many ticks (about once a second). */
    const HIGHLIGHT_ASK_EVERY = 8;
    /**
     * pointed: the row the pointer is on, or null. shown: how many boxes are up. boxes: every box
     * made so far, reused. timer: the follow tick, running only while a row is pointed at.
     * most / found: the most this pointing has found and what it was, for one log line when the
     * pointing ends. said: the apps already logged on this page.
     */
    const highlight = { pointed: null, shown: 0, boxes: [], timer: 0, most: -1, found: "", said: {}, named: [], namedByApp: false, asked: 0, askFailed: false };

    /**
     * What the app pointed at named through `me.widgets`. Asked when the pointing starts and
     * about once a second after (an app may build its widget a moment after it starts), not on
     * every tick; one that throws is not asked again until the pointer comes back, so a broken
     * app costs one log line per pointing, not eight a second.
     */
    const namedWidgets = function (name) {
        const loader = ACEUIAppLoader.loader;

        if (!loader || typeof loader.askWidgets !== "function" || highlight.askFailed) { return highlight.named; }

        if (highlight.asked % HIGHLIGHT_ASK_EVERY === 0) {
            const answer = loader.askWidgets(name);

            highlight.named = answer.nodes;
            highlight.askFailed = answer.failed;
            highlight.namedByApp = answer.asked === true;
        }

        highlight.asked += 1;

        return highlight.named;
    };

    /**
     * What there is to tint for `name` right now, `[{ node, window }]`:
     *   - its widgets, while it is on here: the panel the loader attached for it (`me.panel`),
     *     panels it attached itself under its own id (`me.hudId + "_gauges"`), and whatever it
     *     named through `me.widgets`; and where it has none of those and has not said what its
     *     widgets are, its own root element, when the app made that its widget (`root: true`);
     *   - its options window while that is open, on or off: it is as much "where is this app"
     *     as the widget is. Other loader windows are nobody's.
     */
    const highlightParts = function (name) {
        const loader = ACEUIAppLoader.loader;
        const hudPrefix = loader && loader.HUD_ID_PREFIX ? loader.HUD_ID_PREFIX : "hud_";
        const parts = [];
        const add = function (node, isWindow) {
            if (node && !parts.some(function (part) { return part.node === node; })) { parts.push({ node: node, window: isWindow }); }
        };
        /** `id` is `app`'s own HUD id, or one it made from it ("hud_app_gauges"). */
        const idOf = function (id, app) {
            return id === hudPrefix + app || id.indexOf(hudPrefix + app + "_") === 0;
        };

        // one of the game's own apps (its row says so with GAME_POINT_PREFIX): the widget itself, while the game has it on
        if (name.indexOf(GAME_POINT_PREFIX) === 0) {
            const id = name.slice(GAME_POINT_PREFIX.length);
            const node = gameAppOn(id) === true ? gameAppNode(id) : null;

            return node ? [{ node: node, window: false, game: true }] : [];
        }

        if (isVisible(name)) {
            ACEUIAppLoader.panel.attached().forEach(function (panel) {
                if (panel.window) { return; }

                if (panel.owner !== null) {
                    if (panel.owner === name) { add(panel.root, false); }

                    return;
                }

                const id = String(panel.hudId || "");

                // "hud_a_b_x" is a_b's, not a's: the longest app name that fits is the owner
                const longer = state.apps.some(function (other) { return other.name.length > name.length && idOf(id, other.name); });

                if (idOf(id, name) && !longer) { add(panel.root, false); }
            });

            namedWidgets(name).forEach(function (node) { add(node, false); });

            // An app with no panel of the loader's that has named nothing either: its own root, where the app
            // made that its widget (see ROOT_SPAN_MAX). Not for an app that has said what its widgets are, even
            // if that is nothing: `me.widgets` is the app's own answer, and an empty one may be meant.
            if (!parts.length && !highlight.namedByApp) {
                const root = rootOf(name);

                if (root) { parts.push({ node: root, window: false, root: true }); }
            }
        }

        const settings = ACEUIAppLoader.settings;
        const windows = ACEUIAppLoader.window;

        if (settings && windows && typeof settings.windowId === "function" && typeof windows.get === "function") {
            const open = windows.get(settings.windowId(name));

            if (open) { add(open.root, true); }
        }

        return parts;
    };

    /**
     * The layer an element is drawn on (its z-index), or 0 when it has none. The tint has to be
     * above what it tints: one drawn on a layer of its own above the drawer's (the Dev Console,
     * which is above everything) had the tint behind it, and only its edge showed round the
     * panel (player, 2026-12-28).
     */
    const layerOf = function (node) {
        let layer = NaN;

        try { layer = parseInt(window.getComputedStyle(node).zIndex, 10); } catch (ignore) { layer = NaN; }

        return isFinite(layer) ? layer : 0;
    };

    /** Where those are on screen, `[{ left, top, width, height, window, above }]` in whole px; nothing for one hidden or with no size. */
    const highlightRects = function (name) {
        return highlightParts(name).map(function (part) {
            const node = part.node;

            if (node.style && (node.style.display === "none" || node.style.visibility === "hidden")) { return null; }

            let r = node.getBoundingClientRect();

            // a game widget may be an element with no size of its own around what it draws: then what it holds
            if (part.game && !(r.width > 0 && r.height > 0) && node.firstElementChild) { r = node.firstElementChild.getBoundingClientRect(); }

            if (!(r.width > 0 && r.height > 0)) { return null; }

            if (part.root && (r.width >= window.innerWidth * ROOT_SPAN_MAX || r.height >= window.innerHeight * ROOT_SPAN_MAX)) { return null; }

            return { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height), window: part.window, above: layerOf(node) };
        }).filter(Boolean);
    };

    /** A box to tint with: one made earlier, or a new one beside the drawer. They are kept, so pointing at rows adds no elements. */
    const highlightBox = function (index) {
        if (highlight.boxes[index]) { return highlight.boxes[index]; }

        const box = div({
            position: "fixed",
            boxSizing: "border-box",
            background: THEME.highlightBg,
            border: THEME.highlightBorder,
            visibility: "hidden",
            pointerEvents: "none",
            zIndex: HIGHLIGHT_Z_INDEX
        });
        const label = css(document.createElement("span"), {
            position: "absolute",
            left: "0",
            top: "0",
            padding: "0.1em 0.4em",
            background: THEME.highlightLabelBg,
            color: THEME.ink,
            fontFamily: THEME.font,
            fontSize: "0.75rem",
            whiteSpace: "nowrap",
            pointerEvents: "none"
        });

        box.appendChild(label);
        box.label = label;
        box.drawn = "";
        (state.panel && state.panel.parentNode ? state.panel.parentNode : document.body).appendChild(box);
        highlight.boxes[index] = box;

        return box;
    };

    /**
     * Draw the tint for the row pointed at, from nothing but how things are now. It is the one
     * place the tint is decided, and it is safe to call at any moment and any number of times:
     * on entering a row, after a switch is flipped, and on every follow tick. So nothing has to
     * remember to tell it that an app started, a panel was placed or dragged, or an options
     * window opened or shut: the next tick sees it. (The first version was told of each such
     * change separately, and each one it was not told of was a bug found in game.)
     *
     * Nothing is drawn with no row pointed at, with the option off, or while the HUD is hidden.
     * A box is only written to when what it shows changed.
     */
    const renderHighlight = function () {
        const name = highlight.pointed;
        const active = name !== null && Boolean(state.panel) && options().highlight !== false && !ACEUIAppLoader.hudHidden();
        const rects = active ? highlightRects(name) : [];
        const app = active ? state.apps.filter(function (a) { return a.name === name; })[0] : null;
        const game = active && !app ? state.gameRows.filter(function (row) { return GAME_POINT_PREFIX + row.widget.id === name; })[0] : null;
        const title = app ? app.title : (game ? game.title : String(name));

        rects.forEach(function (r, index) {
            const box = highlightBox(index);
            // above what it tints, whatever layer that is on
            const layer = String(Math.max(Number(r.window ? HIGHLIGHT_WINDOW_Z_INDEX : HIGHLIGHT_Z_INDEX), r.above + 1));
            const drawn = [r.left, r.top, r.width, r.height, layer, title].join(",");

            if (box.drawn === drawn) { return; }

            box.drawn = drawn;
            css(box, {
                left: r.left + "px",
                top: r.top + "px",
                width: r.width + "px",
                height: r.height + "px",
                // a loader window is above the drawer: its tint has to be above the window, or it is drawn behind it
                zIndex: layer,
                visibility: "visible"
            });
            text(box.label, title);
        });
        highlight.boxes.slice(rects.length).forEach(function (box) {
            if (box.drawn !== "") {
                box.drawn = "";
                box.style.visibility = "hidden";
            }
        });
        highlight.shown = rects.length;

        if (active && rects.length > highlight.most) {
            highlight.most = rects.length;
            highlight.found = rects.map(function (r) { return r.width + "x" + r.height + " at " + r.left + "," + r.top + (r.window ? " (options)" : ""); }).join("; ");
        }

        return rects.length;
    };

    /** One log line per app per page, when the pointer leaves its row: the most that was found there, or that nothing was. */
    const logHighlight = function (name) {
        if (name === null || highlight.most < 0 || highlight.said[name]) { return; }

        highlight.said[name] = true;
        ACEUIAppLoader.log("[drawer] highlight " + name + ": " + (highlight.most > 0 ? highlight.found : "no widget to show"));
    };

    /** The pointer came onto `name`'s row, or left the rows (null). The follow tick runs only in between. */
    const pointAt = function (asked) {
        // under a dialog no row is pointed at: its tint would be drawn above the dialog (a row beside it can still be reached)
        const name = asked !== null && underDialog() ? null : asked;

        if (name !== highlight.pointed) {
            logHighlight(highlight.pointed);
            highlight.pointed = name;
            highlight.most = -1;
            highlight.found = "";
            highlight.named = [];
            highlight.namedByApp = false;
            highlight.asked = 0;
            highlight.askFailed = false;
        }

        if (name === null && highlight.timer) {
            window.clearInterval(highlight.timer);
            highlight.timer = 0;
        }

        if (name !== null && !highlight.timer) {
            highlight.timer = window.setInterval(function () {
                ACEUIAppLoader.safely("[drawer] highlight", renderHighlight);
            }, HIGHLIGHT_FOLLOW_MS);
        }

        return renderHighlight();
    };

    /** Shut the loader's options window of `name`, if it has one open. */
    const closeOptionsOf = function (name) {
        const settings = ACEUIAppLoader.settings;

        if (settings && typeof settings.isOpen === "function" && settings.isOpen(name)) {
            ACEUIAppLoader.safely("[drawer] closing " + name + " options", function () { settings.close(name); });
        }
    };

    const applyVisibility = function (name) {
        const root = rootOf(name);
        const on = isVisible(name);
        const loader = ACEUIAppLoader.loader;

        if (root) { root.style.display = on ? "" : "none"; }

        // an app whose attach throws is logged and left stopped: the throw must not reach build(),
        // setVisible() or refreshAll(), which would leave no drawer, or a switch half flipped
        // (second review, 2026-09-24: activate rethrows since a failed start clears its mark)
        if (loader) {
            if (on) {
                ACEUIAppLoader.safely("[drawer] starting " + name, function () { loader.activate(name); });
            } else {
                loader.deactivate(name);
            }
        }

        // a row click switches the app under the pointer: the tint is redrawn now rather than at the next tick
        ACEUIAppLoader.safely("[drawer] highlight", renderHighlight);

        return on;
    };

    /**
     * Called by the loader the instant it creates an app's root, before the app's scripts
     * run. Without this a switched-off app is visible from the moment its root exists
     * until the drawer is built -- and the drawer is built on ACEUIAppLoader.ready, which
     * only fires once *every* app has finished loading. With a large app in the queue
     * that is about a second of the app flashing on and then vanishing again after a
     * pause-menu reload, which is exactly what it looked like.
     */
    const applyStored = function (name) {
        return applyVisibility(name);
    };

    const paintSwitch = function (app) {
        const on = isVisible(app.name);

        css(app.box, {
            background: on ? THEME.on : "transparent",
            borderColor: on ? THEME.on : THEME.inkOff
        });
        app.label.style.color = on ? THEME.ink : THEME.inkOff;
        mark(app.holder, ATTR.on, on);
    };

    /**
     * Flip one app's switch. Returns whether it is actually on afterwards, which is not
     * always what was asked for: a developer app stays off while the developer switch is,
     * and `app().show(true)` says so in the log rather than leaving a panel unreachable.
     */
    const setVisible = function (name, on) {
        const here = currentMode();

        if (here) {
            setHere(name, Boolean(on), here);
        } else {
            pin(name);
            state.visible[name] = Boolean(on);
        }

        state.touched = true;
        state.touchedNames[name] = true;
        applyVisibility(name);

        // switched off by the player (its row, its hotkey, its own close button): its options window goes with
        // it, as the app's panels do (in game 2026-12-19 it stayed, an options window for nothing on the screen).
        // Only here, at the switch: an app that is off can still have its options opened from its row
        if (!isVisible(name)) {
            closeOptionsOf(name);
            ACEUIAppLoader.safely("[drawer] highlight", renderHighlight);
        }

        store();

        state.apps.forEach(function (app) {
            if (app.name === name) { paintSwitch(app); }
        });

        return isVisible(name);
    };

    /** Whether the drawer is listing the developer tools at all. */
    const developerShown = function () {
        return state.developer;
    };

    /** The list changed height: the scrollbar follows, and hides when everything fits. */
    const syncList = function () {
        if (!state.scroller || !state.list) { return; }

        state.scroller.invalidate();
        state.scroller.sync();

        if (state.track) { state.track.style.visibility = state.list.scrollHeight > state.list.clientHeight ? "" : "hidden"; }
    };

    /**
     * Show or hide the developer tools. This is a master switch, not a filter: an app it
     * hides is stopped as well, because an app drawn over the HUD with no row to reach it
     * is exactly the state the show/hide lifecycle exists to prevent. Their own switches
     * are untouched, so they come back as they were.
     */
    const setDeveloper = function (on) {
        state.developer = Boolean(on);
        state.touched = true;
        state.touchedDev = true;
        store();
        refreshRows();
        refreshAll();

        // hidden with their rows: a developer app's options window would be left with no row to shut it from
        if (!state.developer) {
            const loader = ACEUIAppLoader.loader;
            const names = Object.keys(state.dev).concat((loader ? loader.apps : []).map(function (entry) { return entry.name; }));

            // isDeveloper, not the rows: an app loaded after the drawer was built has no row yet and is one all the same
            names.forEach(function (name) {
                if (isDeveloper(name)) { closeOptionsOf(name); }
            });
        }

        return state.developer;
    };

    const toggleDeveloper = function () {
        return setDeveloper(!state.developer);
    };

    /** Rows on the screen: the developer ones are listed only while the switch is on. */
    const listedApps = function () {
        return state.apps.filter(function (app) { return state.developer || !app.developer; });
    };

    /**
     * What was stored of the folded groups, as a map with nothing inherited: only the names stored
     * as `true`. Anything else that could be in the store (a text, a list, a number) gives none,
     * and a pack named like something every object has ("constructor") is not folded by that.
     */
    const foldedOf = function (stored) {
        const folded = Object.create(null);

        // (a text or a list has keys too, its positions: none of them holds `true`)
        if (stored) {
            Object.keys(stored).forEach(function (name) {
                if (stored[name] === true) { folded[name] = true; }
            });
        }

        return folded;
    };

    /**
     * The "Show developer apps" row of the drawer's options says what the developer switch says. The
     * switch is where it always was (its own stores, `setDeveloper`, the UI APPS tab); until
     * 2026-12-26 the drawer had it as a row at its foot.
     */
    const syncDeveloper = function () {
        const settings = ACEUIAppLoader.settings;

        if (!settings || !settings.specs(DRAWER_APP).length || settings.get(DRAWER_APP, KEY.developer) === state.developer) { return; }

        state.devSyncing = true;
        settings.set(DRAWER_APP, KEY.developer, state.developer);
        state.devSyncing = false;
    };

    /** A group as it stands: its rows there or folded away, and how many it lists. */
    const paintGroup = function (group) {
        const folded = state.folded[group.name] === true;

        group.body.style.display = folded ? "none" : "";
        text(group.mark, folded ? FOLD_SHUT_MARK : FOLD_OPEN_MARK);
        text(group.count, String(group.apps.length));
        mark(group.holder, ATTR.folded, folded);
    };

    // ---- the game's own apps --------------------------------------------------------

    /**
     * The game's HUD widgets that its Settings has a switch for, listed under a title of their own
     * below the apps (2026-12-26). They are the game's switches, not ours: what is on is read from
     * the widget's record in the HUD's layout, where the game's Settings reads it, and a switch
     * here writes that record the way Settings does (`{ mode, visible }`). Nothing of it is kept
     * in the drawer's own stores. In the game (0.10.2, read from its script and measured):
     *   - a widget on the page takes `visible` at once, and `storeSettings()` writes its record;
     *     the HUD saves its layout when the game pauses, and is built again from it on resume
     *   - some widgets are on the page only at times (chat in multiplayer, the free roam timer
     *     during an activity): then only the record is written, and the widget reads it when made
     *   - the radar takes itself off the page when it starts switched off, so switched on here it
     *     is back only when the HUD is next built (`later`)
     *   - the track map has three states and shows itself from its record (`loadFromStorage`)
     *   - the chat is not hidden by `visible` alone (in game 2026-12-27: the pointer over where it was
     *     brought it back): it shows itself on its own events, and Enter opens its text box. The radar
     *     neither: its two side signs are made visible by a rule of their own, which a hidden radar
     *     does not stop (read from the game's stylesheet). Those two are hidden whole (`whole`): not
     *     drawn at all, and the chat's Enter key let go, as the game lets it go when it takes the chat
     *     off the page. Both come back at once
     *   - the delta and the radar keep the record they found when they started and go by it at every
     *     update. `storeSettings()` puts a new record in its place, so the one they hold is written
     *     as well: a delta that started off would otherwise hide itself again at once
     */
    const GAME_GROUP = "game apps";      // a space: no pack can have this name
    /** What a game widget's row points the highlight at: this and the widget's id. No app has a name with a colon. */
    const GAME_POINT_PREFIX = "game:";
    /** The developer tools' own section of the list, the last one, there while the developer switch is on. */
    const DEV_GROUP = "developer apps";
    const GAME_GROUP_TITLE = "Game apps";
    const GAME_STORE_PREFIX = "hud_";
    const GAME_TAG_PREFIX = "ks-";
    const GAME_ON = "optionOn";
    const GAME_OFF = "optionOff";
    const GAME_HIDDEN = "optionHidden";
    const GAME_MAP_ZOOMED = "optionZoomed";
    const GAME_MAP_FULL = "optionFull";
    const GAME_LATER_TEXT = "back after the next pause";
    const GAME_BOTH = [MODE_RACING, MODE_FREEROAM];
    /** In the order of the game's Settings; `label` is the game's own text for it, `title` ours when the game gives none. */
    const GAME_APPS = [
        { id: "damage", label: "lblHudDamageWidget", title: "Damage", huds: GAME_BOTH },
        { id: "delta", label: "lblHudDelta", title: "Delta", huds: GAME_BOTH },
        { id: "laptime", label: "lblHudLaptime", title: "Lap time", huds: [MODE_RACING] },
        { id: "laptime", label: "lblHudActivityTimer", title: "Activity timer", huds: [MODE_FREEROAM] },
        { id: "radar", label: "lblHudRadar", title: "Radar", huds: GAME_BOTH, later: true, whole: true },
        { id: "sessionbanner", label: "lblHudSessionBanner", title: "Session banner", huds: GAME_BOTH },
        { id: "speedoradial", label: "lblHudSpeedometer", title: "Speedometer", huds: GAME_BOTH },
        { id: "trackmap", label: "lblHudTrackMap", title: "Track map", huds: [MODE_RACING], map: true },
        { id: "minimap", label: "lblHudMiniMap", title: "Mini map", huds: [MODE_FREEROAM] },
        { id: "tyres", label: "lblHudTyresWidget", title: "Tyres", huds: GAME_BOTH },
        { id: "chat", label: "lblHudChatWidget", title: "Chat", huds: GAME_BOTH, later: true, whole: true }
    ];

    /**
     * The list is the game's own where it can be read (in game, 2026-12-28: it can, and it was the
     * list above). The game's Settings page is a component of its script, loaded on every page,
     * and its markup has a row for every HUD app it offers a switch for: the id, the HUDs it is
     * for (the row's classes), the text id of its name, and whether it has more than on and off.
     * One is made and never put on the page, so it never starts. An app the game adds is then
     * listed without this file being touched; what is known here of one (GAME_APPS: a name of
     * our own, how it is hidden) is kept, and one that is new is switched as most are, by its
     * own `visible`. Anything amiss, and the list above is used.
     */
    const GAME_SETTINGS_TAG = "ks-page-settings-gameplay-hud";
    const GAME_SETTINGS_ROW = new RegExp("<ks-slider([^>]*)data-widget=\\\\?\"([^\"\\\\]+)\\\\?\"([^>]*)>\\s*<div[^>]*data-l10n-id=\\\\?\"([^\"\\\\]+)", "g");
    const gameList = { read: false, apps: null, make: null };

    const readGameList = function () {
        const page = gameList.make ? gameList.make() : document.createElement(GAME_SETTINGS_TAG);
        const markup = page ? page.template : undefined;
        const found = [];

        if (typeof markup !== "string" || !markup) { return null; }

        GAME_SETTINGS_ROW.lastIndex = 0;

        let row = GAME_SETTINGS_ROW.exec(markup);

        while (row) {
            const attrs = row[1] + " " + row[3];
            const huds = GAME_BOTH.filter(function (hud) { return new RegExp("class=\\\\?\"[^\"]*\\b" + hud + "\\b").test(attrs); });

            if (row[2].indexOf(GAME_STORE_PREFIX) === 0) {
                const id = row[2].slice(GAME_STORE_PREFIX.length);
                // what is known of it here: the one of this id for the same HUD
                const known = GAME_APPS.filter(function (app) {
                    return app.id === id && (huds.length ? huds : GAME_BOTH).some(function (hud) { return app.huds.indexOf(hud) >= 0; });
                })[0];
                const app = { id: id, label: row[4], title: known ? known.title : id.charAt(0).toUpperCase() + id.slice(1), huds: huds.length ? huds : GAME_BOTH };

                if (attrs.indexOf(GAME_MAP_FULL) >= 0) { app.map = true; }

                if (known && known.later) { app.later = true; }

                if (known && known.whole) { app.whole = true; }

                found.push(app);
            }

            row = GAME_SETTINGS_ROW.exec(markup);
        }

        GAME_SETTINGS_ROW.lastIndex = 0;

        return found.length ? found : null;
    };

    /** The game's HUD apps: the game's own list, read once a page, or ours when it cannot be read. */
    const gameApps = function () {
        if (!gameList.read) {
            gameList.read = true;
            gameList.apps = ACEUIAppLoader.safely("[drawer] the game's list of its HUD apps", readGameList) || null;

            const added = (gameList.apps || []).filter(function (app) { return !GAME_APPS.some(function (own) { return own.id === app.id; }); });

            ACEUIAppLoader.log("[drawer] game apps: " + (gameList.apps ? gameList.apps.length + " in the game's own Settings"
                + (added.length ? ", new to this loader: " + added.map(function (app) { return app.id; }).join(", ") : "") : "the game's own list could not be read, the built-in " + GAME_APPS.length + " are used"));
        }

        return gameList.apps || GAME_APPS;
    };

    /**
     * Which HUD this is, for the game's apps: by the container the HUD itself keeps its layout
     * in, which is the one their records are in. The game's mode word says the same today and
     * is the fallback; a mode this loader does not know would otherwise list none.
     */
    const gameHud = function () {
        const container = persist.hudContainer();

        if (container) { return container.indexOf(MODE_FREEROAM) === 0 ? MODE_FREEROAM : MODE_RACING; }

        return currentMode();
    };

    /** The widgets of the HUD this is, or none when this is no HUD (or which one is not known yet). */
    const gameAppsHere = function () {
        const here = ACEUIAppLoader.page === HUD_PAGE ? gameHud() : null;

        return here ? gameApps().filter(function (widget) { return widget.huds.indexOf(here) >= 0; }) : [];
    };

    const gameAppOf = function (id) {
        return gameAppsHere().filter(function (widget) { return widget.id === id; })[0] || null;
    };

    /**
     * The game's own element for a widget, or null: there only when the game has made it, and never
     * an app's. Every element with the id is looked at: an app of the same name has a root with it.
     */
    const gameAppNode = function (id) {
        const found = document.querySelectorAll("[id=\"" + id + "\"]");

        return Array.prototype.filter.call(found, function (node) {
            return String(node.tagName).toLowerCase().indexOf(GAME_TAG_PREFIX) === 0;
        })[0] || null;
    };

    /** The game's text for a widget, in the player's language; ours when the game gives none. */
    const gameAppTitle = function (widget) {
        const bridge = window.engine;
        let said = "";

        try { said = bridge && typeof bridge.translate === "function" ? bridge.translate(widget.label) : ""; } catch (ignore) { said = ""; }

        if (typeof said !== "string" || !said || said === widget.label) { return widget.title; }

        // the game gives these in capitals ("TYRES STATUS") and its own screens set them smaller with a style; a
        // row is written as the apps' rows are. A text with no capitals to speak of is left as it is
        return said === said.toUpperCase() && said !== said.toLowerCase() ? said.toLowerCase().split(" ").map(function (word) {
            return word.charAt(0).toUpperCase() + word.slice(1);
        }).join(" ") : said;
    };

    /**
     * Whether the game has a widget switched on; null while the HUD's layout is not there. As the
     * game's Settings reads it, and for the map as the map itself does: it also hides for
     * "optionHidden", which Settings does not offer.
     */
    const gameAppOn = function (id) {
        const elements = persist.hudElements();
        const widget = gameAppOf(id);

        if (!elements || !widget) { return null; }

        const record = elements[GAME_STORE_PREFIX + id];
        const settings = record && record.settings;

        if (!settings) { return true; }

        return settings.visible !== false && !(widget.map && (settings.mode === GAME_OFF || settings.mode === GAME_HIDDEN));
    };

    const paintGameRow = function (row) {
        const on = gameAppOn(row.widget.id) !== false;

        css(row.box, {
            background: on ? THEME.on : "transparent",
            borderColor: on ? THEME.on : THEME.inkOff
        });
        row.label.style.color = on ? THEME.ink : THEME.inkOff;
        // switched on, and the game has taken it off the page: it is back when the HUD is next built
        row.note.style.display = on && row.widget.later && row.asked && !gameAppNode(row.widget.id) ? "" : "none";
        mark(row.holder, ATTR.on, on);
    };

    /**
     * Switch one of the game's widgets, as its Settings would. Returns whether it is on afterwards,
     * or null when there was nothing to switch (no HUD layout yet, or no such widget on this HUD).
     */
    const setGameApp = function (id, on) {
        const elements = persist.hudElements();
        const widget = gameAppOf(id);

        if (!elements || !widget) { return null; }

        const key = GAME_STORE_PREFIX + id;
        const node = gameAppNode(id);
        const shown = Boolean(on);
        const record = elements[key] && typeof elements[key] === "object" ? elements[key] : {};
        const stored = record.settings && typeof record.settings === "object" ? record.settings : {};

        // the map's size is in the same field as its being off: kept here while it is off, so it comes back as it was
        if (widget.map && !shown && (stored.mode === GAME_MAP_FULL || stored.mode === GAME_MAP_ZOOMED)) { state.mapMode = stored.mode; }

        const mode = shown ? (widget.map ? (state.mapMode || (node && node.isFullMap ? GAME_MAP_FULL : GAME_MAP_ZOOMED)) : GAME_ON) : GAME_OFF;

        if (node && node.settings && typeof node.storeSettings === "function") {
            // on the page: the widget's own switch, then its own way of writing its record
            node.settings.mode = mode;
            node.visible = shown;
            node.storeSettings();

            // the record it replaced is the one some widgets still hold and go by: it says the same
            stored.visible = shown;
            stored.mode = mode;

            if (typeof node.loadFromStorage === "function") { node.loadFromStorage(); }

            if (widget.whole) {
                // typing in it at this moment: let go of it first (its own blur gives the keyboard back to the car)
                if (!shown && document.activeElement && node.contains(document.activeElement)) { document.activeElement.blur(); }

                node.style.display = shown ? "" : "none";

                // the chat's own key listener (its field, the one it takes away itself when it leaves the page): with it
                // an Enter would open a text box nobody sees and take the keyboard from the car
                if (typeof node.inputListenerBound === "function") {
                    if (shown) { window.addEventListener("keydown", node.inputListenerBound); } else { window.removeEventListener("keydown", node.inputListenerBound); }
                }
            }
        } else {
            // not on the page now: the record alone, kept whole but for the two fields Settings writes
            const next = {};
            const settings = {};

            Object.keys(record).forEach(function (name) { next[name] = record[name]; });
            Object.keys(stored).forEach(function (name) { settings[name] = stored[name]; });
            settings.visible = shown;
            settings.mode = mode;
            next.settings = settings;
            elements[key] = next;
        }

        state.gameRows.forEach(function (row) {
            if (row.widget.id === id) {
                row.asked = true;
                paintGameRow(row);
            }
        });
        scheduleSync();
        ACEUIAppLoader.log("[drawer] game app " + id + " " + (shown ? "on" : "off") + (node ? "" : " (not on the page now: its record only)"));

        return gameAppOn(id);
    };

    const toggleGameApp = function (id) {
        const on = gameAppOn(id);

        return on === null ? null : setGameApp(id, !on);
    };

    /** Whether the player has the game's widgets listed (the drawer's own option; on unless switched off). */
    const gameAppsListed = function () {
        return options().gameApps !== false;
    };

    // ---- made one's own -----------------------------------------------------------------

    /**
     * Tell every function that asked (`onRow`) of a row: `{ kind, name, title, developer, holder,
     * row, box, label }`, `kind` "app" or "game", `name` the app's name or the game app's id.
     * A function that throws is said in the log and the others are still told.
     */
    const tellOfRow = function (made, only) {
        (only ? [only] : state.rowHooks.slice()).forEach(function (hook) {
            ACEUIAppLoader.safely("[drawer] onRow " + made.name, function () { hook(made); });
        });
    };

    const rowOfApp = function (app) {
        return { kind: "app", name: app.name, title: app.title, developer: app.developer, holder: app.holder, row: app.row, box: app.box, label: app.label };
    };

    const rowOfWidget = function (row) {
        return { kind: "game", name: row.widget.id, title: row.title, developer: false, holder: row.holder, row: row.row, box: row.box, label: row.label };
    };

    /**
     * Be told of every row of the drawer: the ones there now, at once, and each one made later (the
     * drawer is built again with every HUD, and when its theme changes). For adding to a row: an
     * icon, a class, a line of one's own. The switch's colours are the drawer's and are painted
     * again at every switch: those are `theme()`'s, or a stylesheet's. Returns a function that
     * stops the telling.
     */
    const onRow = function (hook) {
        if (typeof hook !== "function") { return function () {}; }

        // asked for twice (an app started again that did not stop its telling): told once all the same
        if (state.rowHooks.indexOf(hook) < 0) {
            state.rowHooks.push(hook);
            state.apps.forEach(function (app) { tellOfRow(rowOfApp(app), hook); });
            state.gameRows.forEach(function (row) { tellOfRow(rowOfWidget(row), hook); });
        }

        return function () {
            const at = state.rowHooks.indexOf(hook);

            if (at >= 0) { state.rowHooks.splice(at, 1); }
        };
    };

    /**
     * The drawer's colours and font, given as `{ key: value }` over what it has: `ink`, `inkDim`,
     * `inkOff`, `on`, `hoverBg`, `border`, `font`, and the drawer's own (THEME_OWN). Each a text,
     * as CSS writes it. A key the drawer does not have is left out and said in the log. The drawer
     * is built again with them at once when it is there. With nothing given, or after: a copy of
     * what it has now. `resetTheme()` puts back what it came with. Only the drawer changes.
     */
    /** The keys of a theme that are the drawer's, from `source`: a copy. */
    const themeOf = function (source) {
        const out = {};

        THEME_SHARED.concat(Object.keys(THEME_OWN)).forEach(function (key) { out[key] = source[key]; });

        return out;
    };

    const theme = function (values) {
        const given = values && typeof values === "object" ? Object.keys(values) : [];
        const taken = [];
        const refused = [];

        given.forEach(function (key) {
            const value = values[key];

            const known = THEME_SHARED.indexOf(key) >= 0 || Object.prototype.hasOwnProperty.call(THEME_OWN, key);
            const rgb = key === "panelRgb" || key === "headerRgb";

            if (!known || typeof value !== "string" || !value || (rgb && !THEME_RGB.test(value))) { refused.push(key); return; }

            if (THEME[key] !== value) {
                THEME[key] = value;
                taken.push(key);
            }
        });

        if (refused.length) { ACEUIAppLoader.log("[drawer] theme: not taken (no such key, or not a text): " + refused.join(", ")); }

        if (taken.length) {
            ACEUIAppLoader.log("[drawer] theme: " + taken.join(", "));

            if (state.building) {
                // from a row's hook, while the rows are being made: the drawer is built once more when this one is done,
                // so that no row keeps the colours from before
                state.rethemed = true;
            } else if (state.built && state.listedFrom) {
                // an open drawer stays open: a theme changed while it is looked at must not shut it under the pointer
                const wasOpen = state.open;

                build(state.listedFrom);

                if (wasOpen) { open(); }
            }
        }

        return themeOf(THEME);
    };

    const resetTheme = function () {
        return theme(themeOf(THEME_DEFAULT));
    };

    /** Fold a group's rows away, or bring them back. Only the list changes: the apps run as they did. */
    const setFolded = function (name, folded) {
        // read again first: asked before the drawer is built, what is stored of the other packs is kept
        if (!state.built) { state.folded = foldedOf(persist.readLocal(FOLD_STORE_KEY)); }

        if (folded) { state.folded[name] = true; } else { delete state.folded[name]; }

        persist.writeLocal(FOLD_STORE_KEY, state.folded);
        state.groups.forEach(function (group) {
            if (group.name === name) { paintGroup(group); }
        });
        // a row under the pointer may have gone with its group
        pointAt(null);
        scheduleSync();

        return state.folded[name] === true;
    };

    /**
     * Put the list in step with the developer switch: which rows are there, and the count
     * in the header, which says what is listed rather than what is loaded -- a count that
     * disagreed with the rows under it would just look like a bug.
     */
    const refreshRows = function () {
        state.apps.forEach(function (app) {
            app.holder.style.display = !app.developer || state.developer ? "" : "none";
        });
        state.groups.forEach(paintGroup);

        // the developer tools' title comes and goes with their rows
        if (state.devGroup) { state.devGroup.holder.style.display = state.developer ? "" : "none"; }

        if (state.count) { text(state.count, listedApps().length + " loaded"); }

        syncDeveloper();

        // measured once the rows' new layout exists: layout reads lag in this engine
        scheduleSync();
    };

    /** Re-apply every switch: after adopting the HUD store, apps may need hiding. */
    const refreshAll = function () {
        const apps = ACEUIAppLoader.apps || [];

        apps.forEach(function (entry) { applyVisibility(entry.name); });
        state.apps.forEach(function (app) {
            applyVisibility(app.name);
            paintSwitch(app);
        });
    };

    /**
     * Take switches read from disk -- the game's own storage or the HUD layout record, the
     * stores that survive a restart -- and mirror them into localStorage, so the *next* HUD
     * reload in this session hides switched-off apps instantly. A switch the user flipped in
     * the meantime wins: their intent is newer than anything on disk.
     *
     * Both containers appear a little after app scripts run, so this is called through
     * `persist.whenHudReady` / `whenStoreReady` rather than polling for them here.
     */
    const adopt = function (stored, dev, modes) {

        // A switch the user flipped before the store existed reached localStorage only,
        // and localStorage dies with the game: their choice is newer than anything on
        // disk, so rather than skipping, this is the moment to write it *to* disk. Only
        // the switches they flipped: the rest of the map on disk is still the truth (a
        // single early flip wrote the whole in-memory map, which after a restart is empty,
        // and wiped every other switch saved; second review, 2026-09-24)
        if (state.touched) {
            if (stored) {
                Object.keys(stored).forEach(function (name) {
                    if (!state.touchedNames[name]) { state.visible[name] = stored[name]; }
                });
            }

            if (dev && !state.touchedDev) { state.developer = developerOf(dev); }

            if (modes) {
                Object.keys(state.modes).forEach(function (name) {
                    if (!state.touchedNames[name]) { delete state.modes[name]; }
                });
                Object.keys(modes).forEach(function (name) {
                    if (!state.touchedNames[name]) { state.modes[name] = modes[name]; }
                });
            }

            state.touchedNames = {};
            state.touchedDev = false;
            store();
            refreshRows();
            refreshAll();

            return false;
        }

        let adopted = false;

        // the developer switch first, and on its own: `isVisible` consults it, and a
        // profile that has never touched an app switch still has one of these to restore
        if (dev) {
            state.developer = developerOf(dev);
            persist.writeLocal(DEV_STORE_KEY, { on: state.developer });
            adopted = true;
        }

        if (stored) {
            state.visible = stored;
            persist.writeLocal(STORE_KEY, stored);
            adopted = true;
        }

        if (modes) {
            state.modes = modes;
            persist.writeLocal(MODES_STORE_KEY, modes);
            adopted = true;
        }

        if (!adopted) { return false; }

        refreshRows();
        refreshAll();

        return true;
    };

    /**
     * The HUD layout record, unless the game's own storage has a record: that one is reachable
     * from every page, so it can be newer (a switch changed in Settings). While that storage
     * exists but has not been filled from disk yet, this waits for it (GAME_STORE_WAIT_MS)
     * rather than starting an app on the HUD record only to stop it a moment later.
     */
    const adoptHudStore = function () {
        if (persist.storePresent() && !persist.storeLoaded() && !state.waitingForStore) {
            state.waitingForStore = true;
            state.cancelStoreWait = persist.whenStoreReady(adoptHudStore, { waitMs: GAME_STORE_WAIT_MS, onTimeout: adoptHudStore });

            return false;
        }

        const game = gameRecord();

        if (game && (game.apps || game.dev)) {
            const taken = adopt(game.apps, game.dev, game.modes);

            // bring the HUD record up to date too: it is where an older loader looks
            persist.writeHud(HUD_ID, state.visible);
            persist.writeHud(DEV_HUD_ID, { on: state.developer });

            return taken;
        }

        const hud = hudSwitches();
        const adopted = adopt(hud.apps, hud.dev);

        // first run of this loader: carry the HUD record over into the game's storage
        if (adopted && persist.storeLoaded()) { store(); }

        return adopted;
    };

    /** The game's own storage was filled from disk: its record, where there is one, wins. */
    const adoptGameStore = function () {
        const game = gameRecord();

        if (game && (game.apps || game.dev)) { return adopt(game.apps, game.dev, game.modes); }

        // no record of ours yet: a player coming from a loader that kept the switches in the HUD
        // layout only. On the HUD, adoptHudStore carries them over; anywhere else (a menu page,
        // Settings > UI APPS before any drive) it is done here, from the layouts in the storage
        if (ACEUIAppLoader.page === HUD_PAGE) { return false; }

        const hud = hudSwitches();

        if (!hud.apps && !hud.dev) { return false; }

        const adopted = adopt(hud.apps, hud.dev);

        if (adopted && persist.storeLoaded()) {
            store();
            ACEUIAppLoader.log("[drawer] switches carried over from the HUD layout into the game's storage");
        }

        return adopted;
    };

    /**
     * Set several switches at once and write them once -- the UI APPS tab's Apply. `apps` maps
     * names to booleans, or to places (PLACES: off, on, or one HUD only); `developer` is the
     * developer switch, left alone when not a boolean.
     * Takes effect on this page at once (apps here are started or stopped), and on the HUD the
     * next time it loads. Returns whether the developer switch is on afterwards.
     */
    const setSwitches = function (apps, developer) {
        Object.keys(apps || {}).forEach(function (name) {
            if (typeof apps[name] === "boolean") {
                pin(name);
                state.visible[name] = apps[name];
            } else if (!setPlace(name, apps[name])) {
                return;
            }

            state.touchedNames[name] = true;
        });

        if (typeof developer === "boolean") {
            state.developer = developer;
            state.touchedDev = true;
        }

        state.touched = true;
        store();
        refreshRows();
        refreshAll();

        return state.developer;
    };

    // every page: the drawer's switches decide which apps run on it, not only the HUD's
    persist.whenStoreReady(adoptGameStore, { waitMs: HUD_WAIT_MS });

    /**
     * On the HUD an app limited to one mode is started like any other while the game has not
     * said which HUD this is; once it has, every switch is applied again, which stops the apps
     * that belong on the other one. Nothing to do when no app is limited.
     */
    const applyModeOnceKnown = function () {
        if (ACEUIAppLoader.page !== HUD_PAGE || state.modeWait) { return; }

        state.modeWait = persist.whenTrue(function () { return currentMode() !== null; }, function () {
            if (Object.keys(state.modes).length > 0) { refreshAll(); }
        }, { waitMs: HUD_WAIT_MS });
    };

    applyModeOnceKnown();

    const toggleApp = function (name) {
        setVisible(name, !isVisible(name));
    };

    // ---- options panes -------------------------------------------------------------

    const revealGear = function (name) {
        state.apps.forEach(function (app) {
            if (app.name === name) { app.gear.style.display = ""; }
        });
    };

    /**
     * What the OPTIONS button on an app's row should open. ACEUIAppLoader.settings calls
     * this for every app that declares settings, so most apps never call it themselves.
     */
    const registerOpener = function (name, open) {
        if (typeof open !== "function") { return; }

        state.openers[name] = open;
        revealGear(name);
    };

    // ---- opening and closing -------------------------------------------------------

    const cancelClose = function () {
        if (!state.closeTimer) { return; }

        window.clearTimeout(state.closeTimer);
        state.closeTimer = 0;
    };

    const cancelDwell = function () {
        if (!state.dwellTimer) { return; }

        window.clearTimeout(state.dwellTimer);
        state.dwellTimer = 0;
    };

    /** Where the panel parks when closed: just off its own edge. */
    const closedTransform = function () {
        return metrics().side === SIDE_LEFT ? "translateX(-100%)" : "translateX(100%)";
    };

    const setHint = function (alpha) {
        if (state.hint && state.hint.style.opacity !== alpha) { state.hint.style.opacity = alpha; }
    };

    /**
     * The hint's strength for this moment: nothing while the drawer is open or the HUD is
     * hidden; full while the pointer is near or for the intro after a build; the quiet
     * "always" level otherwise, if asked for.
     */
    const updateHint = function (near) {
        const mode = options().hint;

        if (mode === HINT_OFF || state.open || ACEUIAppLoader.hudHidden()) {
            setHint(HINT_ALPHA_OFF);
        } else if (near || state.intro) {
            setHint(HINT_ALPHA_NEAR);
        } else {
            setHint(mode === HINT_ALWAYS ? HINT_ALPHA_ALWAYS : HINT_ALPHA_OFF);
        }
    };

    const cancelPark = function () {
        if (!state.parkTimer) { return; }

        window.clearTimeout(state.parkTimer);
        state.parkTimer = 0;
    };

    /**
     * Measure the list for its scrollbar once the panel has stopped moving: a layout read at
     * the start of a slide is a stall in the slide's first frames, and at build the list
     * has no layout yet anyway.
     */
    const scheduleSync = function () {
        if (state.syncTimer) { window.clearTimeout(state.syncTimer); }

        state.syncTimer = window.setTimeout(function () {
            state.syncTimer = 0;
            syncList();
        }, SLIDE_MS);
    };

    const open = function () {
        cancelClose();
        cancelDwell();
        cancelPark();

        // never on a hidden HUD, whoever asks (a pinned build, the pin turned on while hidden)
        if (!state.panel || state.open || ACEUIAppLoader.hudHidden()) { return; }

        state.open = true;
        mark(state.panel, ATTR.open, true);
        // the game's widgets may have been switched in its Settings since: the rows say what its record says now
        ACEUIAppLoader.safely("[drawer] game apps", syncGameGroup);
        state.panel.style.visibility = "";
        // with a fade the transition names opacity only, so this move is instant: unparked, then faded in
        state.panel.style.transform = "translateX(0)";
        state.panel.style.opacity = "1";
        updateHint(false);
        scheduleSync();
    };

    const close = function () {
        cancelClose();
        cancelDwell();
        cancelPark();

        pointAt(null);

        if (!state.panel || !state.open) { return; }

        state.open = false;
        mark(state.panel, ATTR.open, false);
        state.visitPending = false;
        state.panel.style.opacity = "0";

        const motion = options().motion;
        const settle = motion === MOTION_SLIDE ? SLIDE_MS : (motion === MOTION_FADE ? FADE_MS : 0);
        // Once it has gone the panel is hidden as well as moved: parked by its own width, a panel set in from
        // the edge (Edge offset, Triple screen) still overlaps the screen, and at opacity 0 alone it would sit
        // there unseen, catching clicks meant for the HUD (full review, 2026-09-24). A fading panel is parked
        // only then too; parked at once, it would vanish rather than fade
        const park = function () {
            state.parkTimer = 0;

            if (!state.open && state.panel) {
                state.panel.style.transform = closedTransform();
                state.panel.style.visibility = "hidden";
            }
        };

        if (motion !== MOTION_FADE) { state.panel.style.transform = closedTransform(); }

        if (settle > 0) { state.parkTimer = window.setTimeout(park, settle); } else { park(); }

        updateHint(false);
    };

    /** The dwell is up: open only if the pointer is still in the zone, no button is held and the HUD is showing. */
    const dwellDone = function () {
        state.dwellTimer = 0;

        const last = state.last;

        if (ACEUIAppLoader.hudHidden() || state.buttonHeld || !last.known || !inZone(last.x, last.y, metrics())) { return; }

        open();
    };

    const closeSoon = function () {
        cancelClose();
        state.closeTimer = window.setTimeout(close, clamp(options().closeDelay, CLOSE_MIN_MS, CLOSE_MAX_MS));
    };

    const toggle = function () {
        if (state.open) { close(); } else { open(); }
    };

    const isPinned = function () {
        return Boolean(options().pinned);
    };

    /** The player's switch for a right-click on an app opening its options (ACEUIAppLoader.settings.rightClick asks). */
    const rightClickOn = function () {
        const settings = ACEUIAppLoader.settings;

        // apps attach as their scripts load and the drawer declares its settings in build(), once they all have:
        // until then the stored choice, not the default, or a player who switched it off is overruled meanwhile
        if (settings && !settings.specs(DRAWER_APP).length) { return settings.stored(DRAWER_APP)[KEY.rightClick] !== false; }

        return options().rightClick !== false;
    };

    /** The player's switch for the game's own widgets coming to the front when pressed (ACEUIAppLoader.loader asks). */
    const raiseGameOn = function () {
        const settings = ACEUIAppLoader.settings;

        // as rightClickOn: the stored choice until the drawer has declared its settings
        if (settings && !settings.specs(DRAWER_APP).length) { return settings.stored(DRAWER_APP)[KEY.raiseGame] !== false; }

        return options().raiseGame !== false;
    };

    const paintPin = function () {
        if (!state.pin) { return; }

        text(state.pin, isPinned() ? PINNED_TEXT : PIN_TEXT);
        state.pin.style.color = isPinned() ? THEME.on : THEME.inkDim;
        mark(state.panel, ATTR.pinned, isPinned());
    };

    const setPinned = function (on) {
        const settings = ACEUIAppLoader.settings;

        if (settings && settings.specs(DRAWER_APP).length) {
            settings.set(DRAWER_APP, KEY.pinned, Boolean(on));
        } else {
            options().pinned = Boolean(on);
            paintPin();
        }

        return isPinned();
    };

    /** Is the drawer's own settings pane open? While it is, the zone is drawn on screen. */
    const paneOpen = function () {
        const settings = ACEUIAppLoader.settings;

        return Boolean(settings && settings.specs(DRAWER_APP).length && settings.isOpen(DRAWER_APP));
    };

    /** Whether the drawer's own options were open when this page last went away: they are then about to come back. */
    const paneRemembered = function () {
        const settings = ACEUIAppLoader.settings;
        const windows = ACEUIAppLoader.window;
        const pages = windows && windows.remembered ? windows.remembered.pages : null;
        const here = pages ? pages[ACEUIAppLoader.page] : null;

        return Boolean(settings && typeof settings.windowId === "function" && here && here[settings.windowId(DRAWER_APP)] === true);
    };

    /** The settings that say where the zone is and what it does: the zone is drawn while the pointer is on one of their rows. */
    const ZONE_KEYS = [KEY.zone, KEY.extent, KEY.trigger, KEY.side, KEY.triple, KEY.offset];

    /**
     * Whether the zone is drawn now: the drawer's options are open and the pointer is on a setting
     * that concerns it. Not the whole time the options are open: a red band down the screen edge
     * while the look of the panel is being set says nothing (asked for by the player, 2026-12-27).
     */
    const zoneWanted = function () {
        const settings = ACEUIAppLoader.settings;

        return paneOpen() && typeof settings.pointed === "function" && ZONE_KEYS.indexOf(settings.pointed(DRAWER_APP)) >= 0;
    };

    const showZoneBox = function (on) {
        if (!state.zoneBox) { return; }

        const wanted = on ? "" : "hidden";

        if (state.zoneBox.style.visibility !== wanted) { state.zoneBox.style.visibility = wanted; }
    };

    const logJump = function (from, x, y) {
        if (state.jumpsLogged >= JUMP_LOG_MAX) { return; }

        state.jumpsLogged += 1;
        ACEUIAppLoader.log("[drawer] pointer jumped from " + from.x + "," + from.y + " to " + x + "," + y
            + ": not a movement, ignored" + (state.jumpsLogged === JUMP_LOG_MAX ? " (the last one logged)" : ""));
    };

    // ---- the trigger ---------------------------------------------------------------

    /**
     * The pointer moved. Everything the drawer does with the mouse starts here, and none
     * of it reads layout: the zone and the panel's box come from metrics(). A hidden HUD
     * closes the drawer and keeps it closed. A held button is a drag (an app panel on its
     * way to the edge), not a request to open. Only a real movement from a known position
     * can open it: not a jump (see JUMP_FRACTION), not a repeat of the last sample, and
     * not the first sample after a build.
     */
    const onMove = function (e) {
        if (!state.panel) { return; }

        const m = metrics();
        const x = e.clientX;
        const y = e.clientY;
        const last = state.last;
        const prevX = last.x;
        const moved = !last.known || x !== last.x || y !== last.y;
        // across against the width, down against the height (on a triple a quarter of the width is taller than the screen)
        const jump = last.known && (Math.abs(x - last.x) > m.W * JUMP_FRACTION || Math.abs(y - last.y) > m.H * JUMP_FRACTION);
        // the engine's report of a pointer that has left the window, whatever the distance (gameface-notes.md)
        const gone = x === 0 && y === 0;
        const arrived = last.known && moved && !jump && !gone;

        if ((jump || gone) && moved && last.known) {
            logJump(last, x, y);
            // the pointer went elsewhere and came back: a button released out there never reached us
            state.buttonHeld = false;
            state.leftDown = false;
        }

        last.x = x;
        last.y = y;
        last.known = true;

        showZoneBox(zoneWanted());

        if (ACEUIAppLoader.hudHidden()) {
            if (state.open) { close(); }

            cancelDwell();
            updateHint(false);

            return;
        }

        const zone = inZone(x, y, m);
        // an edge set in from the screen's (offset, triple) does not stop the pointer, and a fast hand can cross
        // its zone between two samples: from this side of the line to beyond it counts as reaching it, when
        // nothing asks the pointer to stay (a dwell is there to refuse a pass-through)
        const crossed = arrived && m.offsetPx > 0 && options().dwell <= 0 && inExtent(y, m) && edgeDistance(prevX, m) >= 0 && edgeDistance(x, m) < 0;

        // near the edge anywhere along it, not only within the extent: the line itself shows
        // which part of the edge opens the drawer. Only a movement lights it: a jump or a
        // repeated position is the engine talking, not the hand
        updateHint(arrived && nearZone(x, m));

        // pinned means on the screen: back as soon as the HUD is (a hidden HUD closed it)
        if (!state.open && isPinned()) {
            open();

            return;
        }

        if (!state.open) {
            if (arrived && triggerNow() === TRIGGER_HOVER && (zone || crossed) && !state.buttonHeld) {
                if (options().dwell > 0) {
                    if (!state.dwellTimer) { state.dwellTimer = window.setTimeout(dwellDone, clamp(options().dwell, 0, DWELL_MAX_MS)); }
                } else {
                    open();
                }
            } else if (moved) {
                // a repeat of the last sample is the engine talking, not the hand: it neither starts nor calls off a dwell
                cancelDwell();
            }

            return;
        }

        // its own settings pane is open: the Panel settings are being changed on it, so it stays to be seen
        if (isPinned() || paneOpen()) {
            cancelClose();

            return;
        }

        // the pointer gone (0,0) is in neither, whatever the geometry says: at the top of a left-hand
        // zone it kept the drawer open for as long as the pointer was on another monitor
        if (!gone && (zone || inPanel(x, y, m))) {
            state.visitPending = false;
            cancelClose();
        } else if (!state.visitPending && !state.closeTimer) {
            closeSoon();
        }
    };

    /**
     * A press: in the zone it opens the drawer when that is the trigger; outside the panel
     * it closes an open drawer (a click elsewhere on the HUD is the player moving on) unless
     * it is pinned or its own settings pane is open. Tracked either way, so a drag in
     * progress cannot open it, and a pending dwell is called off.
     */
    const onDown = function (e) {
        state.buttonHeld = true;

        if (!ACEUIAppLoader.otherButton(e)) { state.leftDown = true; }

        cancelDwell();

        if (!state.panel || ACEUIAppLoader.hudHidden()) { return; }

        const m = metrics();

        if (!state.open) {
            // a left click: a right-click there is an app's, a middle one nobody's
            if (triggerNow() === TRIGGER_CLICK && !ACEUIAppLoader.otherButton(e) && inZone(e.clientX, e.clientY, m)) { open(); }

            return;
        }

        // a press in the zone (above or below the panel, along a full-height zone) is at the drawer, not elsewhere:
        // closing there, the next move in the zone opened it again
        if (!inPanel(e.clientX, e.clientY, m) && !inZone(e.clientX, e.clientY, m) && !isPinned() && !paneOpen()) { close(); }
    };

    const onUp = function (e) {
        // a middle or right release while the left is still held (a panel being dragged) lets nothing go. The drawer's
        // own record of the left, which its jump and blur recovery clears, so a left release lost off screen does not
        // leave hover dead after the next right-click
        if (ACEUIAppLoader.otherButton(e) && state.leftDown) { return; }

        state.buttonHeld = false;
        state.leftDown = false;
    };

    /** The window lost focus (if the engine ever says so): the pointer is elsewhere. */
    const onBlur = function () {
        state.buttonHeld = false;
        state.leftDown = false;

        if (state.open && !isPinned()) { closeSoon(); }
    };

    const onHotkey = function (e) {
        if (!state.panel || ACEUIAppLoader.hudHidden()) { return; }

        // closing a pinned drawer unpins it, as its hint says: left pinned, the next pointer move brought it back
        if (state.open && isPinned()) { setPinned(false); }

        toggle();
        // opened from anywhere: the pointer may be a screen away, so no auto-close until it has reached the panel
        state.visitPending = state.open;
        e.preventDefault();
    };

    const currentKey = function () {
        return options().toggleKey || "";
    };

    /** The window listeners, once per page: build() may run again, the listeners must not. */
    const wire = function () {
        const dom = ACEUIAppLoader.dom;

        if (state.wired) { return; }

        state.wired = true;
        dom.on(window, "mousemove", onMove);
        dom.on(window, "mousedown", onDown, true);
        dom.on(window, "mouseup", onUp, true);
        dom.on(document, "mouseup", onUp, true);
        dom.on(window, "blur", onBlur);
        dom.on(window, "resize", function () { applyLook(); });

        if (ACEUIAppLoader.keys) { state.unbindKey = ACEUIAppLoader.keys.bind(currentKey, onHotkey); }
    };

    // ---- the look ------------------------------------------------------------------

    const rgba = function (rgb, alpha) {
        return "rgba(" + rgb + ", " + alpha + ")";
    };

    /**
     * Put the settings on the panel and the hint. Called on build, on every change and on
     * a window resize; it writes styles only, never rebuilds rows, so a change is instant.
     * Offsets, insets and the width are written in whole px (clamped against the viewport;
     * the width is rem worked out in px, as metrics() gives it), and the scale is one font-size in rem on the panel, everything inside
     * being in em.
     */
    const applyLook = function () {
        const opts = readOptions();
        const m = metrics();
        const left = m.side === SIDE_LEFT;
        const alpha = clamp(opts.opacity, OPACITY_MIN, OPACITY_MAX);
        const fade = "opacity " + FADE_MS + "ms ease-out";
        const slide = opts.motion === MOTION_SLIDE ? "transform " + SLIDE_MS + "ms ease-out, " + fade : (opts.motion === MOTION_FADE ? fade : "none");

        state.look = m;

        if (!state.panel) { return m; }

        mark(state.panel, ATTR.side, m.side);

        // the zone itself, drawn while the settings pane is open
        css(state.zoneBox, {
            left: left ? Math.round(m.offsetPx) + "px" : "auto",
            right: left ? "auto" : Math.round(m.offsetPx) + "px",
            top: Math.round(m.extentTop) + "px",
            bottom: Math.round(m.H - m.extentBottom) + "px",
            width: Math.round(m.zonePx) + "px"
        });
        showZoneBox(zoneWanted());

        // whole pixels: an edge at a fraction is antialiased into a hairline (see dom.snapToPixels)
        css(state.panel, {
            left: left ? Math.round(m.offsetPx) + "px" : "auto",
            right: left ? "auto" : Math.round(m.offsetPx) + "px",
            top: Math.round(m.topPx) + "px",
            bottom: Math.round(m.bottomPx) + "px",
            width: Math.round(m.widthPx) + "px",
            fontSize: clamp(opts.scale, SCALE_MIN, SCALE_MAX) + "rem",
            background: rgba(THEME.panelRgb, alpha),
            borderLeft: left ? "none" : THEME.border,
            borderRight: left ? THEME.border : "none",
            borderRadius: left ? "0 0.25em 0.25em 0" : "0.25em 0 0 0.25em",
            transition: slide,
            transform: state.open ? "translateX(0)" : closedTransform(),
            visibility: state.open || state.parkTimer ? "" : "hidden"
        });

        if (state.header) { state.header.style.background = rgba(THEME.headerRgb, alpha); }

        // a pack's title is a header too: it follows the player's Opacity as the header does
        state.headBg = rgba(THEME.headerRgb, alpha);
        state.groups.forEach(function (group) { group.head.style.background = state.headBg; });

        css(state.hint, {
            left: left ? Math.round(m.offsetPx) + "px" : "auto",
            right: left ? "auto" : Math.round(m.offsetPx) + "px",
            top: Math.round(m.extentTop) + "px",
            bottom: Math.round(m.H - m.extentBottom) + "px",
            width: HINT_LINE_REM + "rem",
            transition: opts.motion === MOTION_NONE ? "none" : "opacity " + HINT_FADE_MS + "ms ease-out"
        });

        paintPin();
        updateHint(false);
        // measured once the new sizes have a layout: layout reads lag in this engine
        scheduleSync();

        return m;
    };

    /** Is the pointer, as last seen, on the drawer or its zone? */
    const pointerHere = function () {
        const last = state.last;
        const m = metrics();

        return last.known && !(last.x === 0 && last.y === 0) && (inZone(last.x, last.y, m) || inPanel(last.x, last.y, m));
    };

    /**
     * The game update warning is the loader's option, in the loader's own store, where the UI APPS
     * tab sets it from the menus. The row in this pane shows that value and writes to it: read
     * into the pane once the option can be read for real, and after that the pane's changes go out.
     */
    const syncUpdateBar = function () {
        const settings = ACEUIAppLoader.settings;
        const loader = ACEUIAppLoader.loader;

        if (!settings || !loader || typeof loader.updateBarOn !== "function") { return; }

        if (typeof loader.optionsKnown === "function" && !loader.optionsKnown()) { return; }

        const on = loader.updateBarOn();

        state.barSynced = true;

        if (settings.get(DRAWER_APP, KEY.updateBar) !== on) {
            state.barSyncing = true;
            settings.set(DRAWER_APP, KEY.updateBar, on);
            state.barSyncing = false;
        }

        // the loader's other option, shown the same way
        if (typeof loader.togetherOn === "function" && settings.get(DRAWER_APP, KEY.fastLoad) !== loader.togetherOn()) {
            state.barSyncing = true;
            settings.set(DRAWER_APP, KEY.fastLoad, loader.togetherOn());
            state.barSyncing = false;
        }
    };

    const onSettingChange = function (key) {
        applyLook();

        // every key, so Reset to defaults brings the group back too
        if (state.built) { ACEUIAppLoader.safely("[drawer] game apps", syncGameGroup); }

        // the game's apps no longer come to the front: those that had are as the game draws them, at once
        if (ACEUIAppLoader.loader && typeof ACEUIAppLoader.loader.lowerWidgets === "function") { ACEUIAppLoader.loader.lowerWidgets(); }

        // the player flipped "Show developer apps" (not syncDeveloper filling it in): that is the developer switch
        if (key === KEY.developer && state.built && !state.devSyncing) {
            const shown = ACEUIAppLoader.settings.get(DRAWER_APP, KEY.developer) === true;

            if (shown !== state.developer) { setDeveloper(shown); }
        }

        // the player flipped the row (not syncUpdateBar filling it in, and not before the real value was read:
        // a Reset to defaults in that moment must not overwrite a choice the pane has not seen yet)
        if (key === KEY.updateBar && !state.barSyncing && state.barSynced) {
            const loader = ACEUIAppLoader.loader;
            const on = ACEUIAppLoader.settings.get(DRAWER_APP, KEY.updateBar) !== false;

            if (loader && loader.updateBarOn() !== on) {
                loader.setUpdateBar(on);
                ACEUIAppLoader.log("[drawer] game update warning " + (on ? "on" : "off"));
            }

            // switched off while the bar is on the screen: it goes now, not at the next reload
            if (loader && !on && typeof loader.hideMoved === "function") { loader.hideMoved(); }
        }

        if (key === KEY.fastLoad && !state.barSyncing && state.barSynced) {
            const loader = ACEUIAppLoader.loader;
            const on = ACEUIAppLoader.settings.get(DRAWER_APP, KEY.fastLoad) === true;

            if (loader && typeof loader.togetherOn === "function" && loader.togetherOn() !== on) {
                loader.setTogether(on, on ? undefined : "switched off in the drawer's options");
                ACEUIAppLoader.log("[drawer] load apps faster " + (on ? "on" : "off") + ", from the next screen on");
            }
        }

        // pinned means on the screen, now and after every reload, not "stays once you open it". Unpinned
        // (or every key notified by Reset to defaults), it goes as any open drawer goes: not while its pane
        // is open, not under the pointer, not before a hotkey visit; the next move away closes it
        // (second review, 2026-09-24: it closed under a still pointer, and with its own pane open)
        if (key === KEY.pinned) {
            if (isPinned()) {
                open();
            } else if (state.open && !paneOpen() && !state.visitPending && !pointerHere()) {
                closeSoon();
            }
        }
    };

    /**
     * Declare the drawer's settings. Every build declares them again (a redefine replaces
     * the schema and keeps the listeners), but the change listener is subscribed once.
     */
    const defineSettings = function () {
        const settings = ACEUIAppLoader.settings;

        if (!settings || typeof settings.define !== "function") { return false; }

        settings.define(DRAWER_APP, SPECS, { width: SETTINGS_WIDTH, hints: "footer", title: SETTINGS_TITLE });

        if (!state.unsubscribe) { state.unsubscribe = settings.onChange(DRAWER_APP, onSettingChange); }

        syncUpdateBar();

        // the game's storage fills a moment after the page loads; the value read before that may not be the saved one
        if (!state.barSynced && ACEUIAppLoader.persist && typeof ACEUIAppLoader.persist.whenStoreReady === "function") {
            ACEUIAppLoader.persist.whenStoreReady(syncUpdateBar, { onTimeout: syncUpdateBar });
        }

        return true;
    };

    const openSettings = function () {
        const settings = ACEUIAppLoader.settings;

        if (settings && settings.specs(DRAWER_APP).length) { settings.toggle(DRAWER_APP); }

        showZoneBox(zoneWanted());
    };

    /** Every drawer setting back to its default: the console escape hatch, documented in the README. */
    const resetSettings = function () {
        const settings = ACEUIAppLoader.settings;

        if (settings && settings.specs(DRAWER_APP).length) {
            settings.reset(DRAWER_APP);
        } else {
            state.opts = null;
        }

        return applyLook();
    };

    const logBuilt = function (m) {
        ACEUIAppLoader.log("[drawer] built: " + m.side + ", zone " + options().zone + "rem (" + Math.round(m.zonePx) + "px), 1rem = "
            + m.pxPerRem.toFixed(LOG_DECIMALS) + "px, viewport " + m.W + "x" + m.H + ", trigger " + triggerNow()
            + (currentKey() ? ", key " + currentKey() : "") + (isPinned() ? ", pinned" : ""));
    };

    // ---- building ------------------------------------------------------------------

    /** A small text button in the header: OPTIONS, PIN. */
    const headerButton = function (label, onClick) {
        const node = css(named(text(document.createElement("span"), label), PART.button), {
            flex: "0 0 auto",
            marginLeft: "0.5em",
            padding: "0 0.2em",
            color: THEME.inkDim,
            fontSize: "0.65em",
            cursor: "pointer"
        });

        node.addEventListener("click", function (e) {
            onClick();
            e.stopPropagation();
        });

        return node;
    };

    const buildRow = function (app, onToggle) {
        const row = named(div({
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            padding: "0.3em 0.6em",
            cursor: "pointer"
        }), PART.row);
        const box = div({
            flex: "0 0 auto",
            width: "0.6em",
            height: "0.6em",
            marginRight: "0.5em",
            border: "1px solid " + THEME.inkOff,
            borderRadius: "0.15em"
        });
        const label = css(text(document.createElement("span"), app.title), {
            flex: "1 1 auto",
            color: THEME.ink,
            fontSize: "0.75em",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap"
        });
        const gear = css(text(document.createElement("span"), OPTIONS_GLYPH), {
            flex: "0 0 auto",
            marginLeft: "0.4em",
            padding: "0 0.2em",
            color: THEME.inkDim,
            fontSize: "0.8em",
            display: state.openers[app.name] ? "" : "none"
        });

        const point = app.point || app.name;

        named(box, PART.box);
        named(label, PART.label);
        named(gear, PART.gear);
        row.appendChild(box);
        row.appendChild(label);
        row.appendChild(gear);

        row.addEventListener("mouseenter", function () {
            row.style.background = THEME.hoverBg;
            // a row that is nobody's app has no name; a game widget's row points at the widget
            if (point) { ACEUIAppLoader.safely("[drawer] highlight " + point, function () { pointAt(point); }); }
        });
        row.addEventListener("mouseleave", function () {
            row.style.background = "transparent";

            // leaving one row for the next fires this after the next row's enter in some engines: only the row left clears
            if (point && highlight.pointed === point) { pointAt(null); }
        });
        // A right press on the row is the OPTIONS button without having to aim at it: what the app registered
        // is opened, and for an app with loader settings shut again on the next (2026-12-19). A press and not a
        // click: this engine sends no click for the right button (measured 2026-09-25). The player's
        // "Right-click an app for its options" switch covers it, as it covers a right-click on the app itself
        row.addEventListener("mousedown", function (e) {
            if (e.button !== ACEUIAppLoader.RIGHT_BUTTON || state.leftDown) { return; }

            if (!app.name || !state.openers[app.name] || !rightClickOn()) { return; }

            ACEUIAppLoader.safely("[drawer] " + app.name + " options", state.openers[app.name]);
            e.preventDefault();
        });
        row.addEventListener("click", function (e) {
            if (e.target !== gear) {
                onToggle();
            } else if (state.openers[app.name]) {
                ACEUIAppLoader.safely("[drawer] " + app.name + " options", state.openers[app.name]);
            }

            e.stopPropagation();
        });

        app.row = row;
        app.box = box;
        app.label = label;
        app.gear = gear;

        return row;
    };

    /** An app that did not load gets a row that says why, rather than vanishing silently. */
    const buildStatus = function (app) {
        return css(named(text(document.createElement("div"), app.problem || app.status), PART.status), {
            padding: "0 0.6em 0.3em 1.7em",
            color: THEME.inkDim,
            fontSize: "0.6em"
        });
    };

    const buildApp = function (entry) {
        const info = entry.info || {};
        const app = {
            name: entry.name,
            title: info.title || entry.name,
            status: entry.status,
            // what the loader has to say of an app that did not start (a script of its own stopped)
            problem: typeof entry.problem === "string" ? entry.problem : "",
            developer: Boolean(info.developer)
        };
        const holder = named(div({ borderBottom: THEME.border }), PART.app);

        mark(holder, ATTR.app, app.name);
        mark(holder, ATTR.developer, app.developer);
        mark(holder, ATTR.status, app.status);
        holder.appendChild(buildRow(app, function () { toggleApp(app.name); }));

        if (entry.status !== LOADED_STATUS) { holder.appendChild(buildStatus(app)); }

        app.holder = holder;
        state.apps.push(app);
        state.dev[app.name] = app.developer;
        paintSwitch(app);
        tellOfRow(rowOfApp(app));

        return holder;
    };

    /**
     * The list and its scrollbar: Cohtml does not scroll an overflowing box, so the list is
     * a clipped box that ACEUIAppLoader.scroll drives from the wheel, with a thumb beside
     * it. With few apps the gutter is hidden; large scales and insets are what make it show.
     */
    const buildList = function () {
        const wrap = named(div({ flex: "1 1 auto", display: "flex", flexDirection: "row", minHeight: "0" }), PART.body);
        const list = named(div({ flex: "1 1 auto", overflow: "hidden" }), PART.list);
        const track = named(div({ flex: "0 0 auto", position: "relative", width: "0.3em", visibility: "hidden" }), PART.track);
        const thumb = named(div({ position: "absolute", top: "0", left: "0", width: "100%", background: THEME.inkOff, borderRadius: "0.15em" }), PART.thumb);

        track.appendChild(thumb);
        wrap.appendChild(list);
        wrap.appendChild(track);

        state.list = list;
        state.track = track;
        state.thumb = thumb;

        return wrap;
    };

    /**
     * The rows of one pack, under the pack's title: a section of the list. The title folds its
     * rows away and brings them back; nothing else about the apps changes. `group` is
     * `{ name, title }`; what comes back also holds the rows put into its `body`.
     */
    const buildGroup = function (group) {
        const built = {
            name: group.name,
            title: group.title,
            holder: named(div({ borderBottom: THEME.border }), PART.group),
            head: named(div({ display: "flex", flexDirection: "row", alignItems: "center", padding: "0.3em 0.6em", background: THEME.headerBg, cursor: "pointer" }), PART.groupHead),
            mark: css(named(document.createElement("span"), PART.groupMark), { flex: "0 0 auto", width: "1.1em", color: THEME.inkDim, fontSize: "0.65em" }),
            count: css(named(document.createElement("span"), PART.groupCount), { flex: "0 0 auto", marginLeft: "0.6em", color: THEME.inkDim, fontSize: "0.6em" }),
            body: named(div({}), PART.groupBody),
            apps: []
        };
        // capitals written out: this engine has no text-transform
        const title = css(named(text(document.createElement("span"), String(group.title).toUpperCase()), PART.groupTitle), {
            flex: "1 1 auto",
            color: THEME.inkDim,
            fontSize: "0.6em",
            fontWeight: "700",
            letterSpacing: "0.08em",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap"
        });

        mark(built.holder, ATTR.group, group.name);
        built.head.appendChild(built.mark);
        built.head.appendChild(title);
        built.head.appendChild(built.count);
        built.holder.appendChild(built.head);
        built.holder.appendChild(built.body);

        built.head.addEventListener("mouseenter", function () { built.head.style.background = THEME.hoverBg; });
        // the colour the look gave it (the player's Opacity), not the solid one
        built.head.addEventListener("mouseleave", function () { built.head.style.background = state.headBg || THEME.headerBg; });
        built.head.addEventListener("click", function (e) {
            setFolded(built.name, state.folded[built.name] !== true);
            e.stopPropagation();
        });

        state.groups.push(built);

        return built;
    };

    const buildGameRow = function (widget) {
        const app = { name: "", point: GAME_POINT_PREFIX + widget.id, title: gameAppTitle(widget) };
        const holder = named(div({ borderBottom: THEME.border }), PART.gameApp);
        const row = { widget: widget, holder: holder, title: app.title, asked: false };

        mark(holder, ATTR.gameApp, widget.id);
        holder.appendChild(buildRow(app, function () {
            ACEUIAppLoader.safely("[drawer] game app " + widget.id, function () { toggleGameApp(widget.id); });
        }));
        row.box = app.box;
        row.label = app.label;
        row.note = css(named(text(document.createElement("div"), GAME_LATER_TEXT), PART.note), {
            display: "none",
            padding: "0 0.6em 0.3em 1.7em",
            color: THEME.inkDim,
            fontSize: "0.6em"
        });
        holder.appendChild(row.note);
        row.row = app.row;
        tellOfRow(rowOfWidget(row));

        return row;
    };

    /**
     * The game's widgets as the last group of the list: there when the player has them listed, this
     * is a HUD and its layout is known; built when that becomes so, taken away when it stops being
     * so, and otherwise put in step with the game's record. Called when the drawer is built, when
     * it opens and when the option changes.
     */
    const syncGameGroup = function () {
        const wanted = Boolean(state.list) && gameAppsListed() && persist.hudElements() !== null && gameAppsHere().length > 0;

        if (!wanted) {
            if (state.gameGroup) {
                if (state.gameGroup.holder.parentNode) { state.gameGroup.holder.parentNode.removeChild(state.gameGroup.holder); }

                state.groups.splice(state.groups.indexOf(state.gameGroup), 1);
                state.gameGroup = null;
                state.gameRows = [];
                scheduleSync();
            }

            return false;
        }

        if (!state.gameGroup) {
            const built = buildGroup({ name: GAME_GROUP, title: GAME_GROUP_TITLE });

            // by the name on the row, as a list is read; the game's Settings has an order of its own
            state.gameRows = gameAppsHere().map(buildGameRow).sort(function (a, b) {
                const one = a.title.toLowerCase();
                const other = b.title.toLowerCase();

                return one < other ? -1 : (one > other ? 1 : 0);
            });
            state.gameRows.forEach(function (row) { built.body.appendChild(row.holder); });
            built.apps = state.gameRows;
            built.head.style.background = state.headBg || THEME.headerBg;
            // after the apps and the packs, before the developer tools: those are always the last
            state.list.insertBefore(built.holder, state.devGroup ? state.devGroup.holder : null);
            state.gameGroup = built;
            paintGroup(built);
            scheduleSync();
        }

        state.gameRows.forEach(paintGameRow);

        return true;
    };

    /**
     * Which of the listed apps go under a pack's title: `[{ name, title, entries }]`, by title, as
     * the UI APPS tab orders them (its `grouped`, so the two lists agree). A developer tool is
     * never listed under a pack: those rows come and go with the developer switch.
     */
    const packGroups = function (listed) {
        const uiapps = ACEUIAppLoader.uiapps;
        const loader = ACEUIAppLoader.loader;

        if (!uiapps || typeof uiapps.grouped !== "function" || !loader || !Array.isArray(loader.packs)) { return []; }

        const players = listed.filter(function (entry) { return !(entry.info && entry.info.developer); });

        return uiapps.grouped(players, loader.packs).filter(function (group) { return group.title; });
    };

    /** The loader's entries that get a row: all but the apps installed for other pages. */
    const rowsFor = function (apps) {
        return (apps || []).filter(function (entry) { return entry.status !== NOT_HERE_STATUS; });
    };

    const buildOnce = function (apps) {
        const selector = ACEUIAppLoader.loader ? ACEUIAppLoader.loader.CONTAINER_SELECTOR : "";
        const container = (selector && document.querySelector(selector)) || document.body;
        const found = storedSwitches();
        const stored = found.apps;
        const storedDev = found.dev;
        const panel = div({
            position: "fixed",
            display: "flex",
            flexDirection: "column",
            color: THEME.ink,
            fontFamily: THEME.font,
            zIndex: layers().panel,
            opacity: "0",
            overflow: "hidden"
        });
        const header = div({
            flex: "0 0 auto",
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            padding: "0.45em 0.6em"
        });
        // the count is pushed right by a spacer, not by text-align: in game the aligned span drew
        // its text straight after the title ("APPS7 loaded", 2026-09-23); a flex spacer needs no alignment
        const spacer = div({ flex: "1 1 auto" });
        const count = css(document.createElement("span"), { flex: "0 0 auto", marginLeft: "0.6em", color: THEME.inkDim, fontSize: "0.65em" });
        const hint = div({
            position: "fixed",
            background: THEME.edge,
            opacity: HINT_ALPHA_OFF,
            pointerEvents: "none",
            zIndex: layers().hint
        });
        const zoneBox = div({
            position: "fixed",
            background: THEME.zoneBg,
            border: THEME.zoneBorder,
            visibility: "hidden",
            pointerEvents: "none",
            zIndex: layers().hint
        });

        // building again replaces the drawer rather than stacking a second one on top
        [state.panel, state.hint, state.zoneBox].concat(highlight.boxes).forEach(function (node) {
            if (node && node.parentNode) { node.parentNode.removeChild(node); }
        });
        pointAt(null);
        highlight.boxes = [];

        if (state.scroller) { state.scroller.detach(); }

        if (state.syncTimer) { window.clearTimeout(state.syncTimer); }

        state.syncTimer = 0;
        cancelClose();
        cancelDwell();
        cancelPark();
        state.last.known = false;
        state.jumpsLogged = 0;
        state.apps = [];
        state.listedFrom = apps;
        state.groups = [];
        state.gameGroup = null;
        state.devGroup = null;
        state.gameRows = [];
        // the list of the drawer before this one is not a place to put the group, should a setting change on the way
        state.list = null;

        if (state.gameWait) { state.gameWait(); }

        state.gameWait = null;
        state.folded = foldedOf(persist.readLocal(FOLD_STORE_KEY));
        state.dev = {};
        // the panel below starts parked off-screen, so the flag has to agree: rebuilding
        // while it was open would otherwise leave `open()` thinking it already is
        state.open = false;

        if (stored && !state.touched) { state.visible = stored; }

        if (storedDev && !state.touched) { state.developer = developerOf(storedDev); }

        defineSettings();
        readOptions();

        named(panel, PART.panel);
        named(header, PART.header);
        named(count, PART.count);
        named(hint, PART.edge);
        named(zoneBox, PART.zone);
        mark(panel, ATTR.open, false);
        header.appendChild(css(named(text(document.createElement("span"), TITLE_TEXT), PART.title), {
            flex: "0 0 auto", color: THEME.title, fontSize: "0.75em", fontWeight: "700", letterSpacing: "0.08em"
        }));
        header.appendChild(spacer);
        header.appendChild(count);
        header.appendChild(headerButton(OPTIONS_GLYPH, openSettings));
        state.pin = headerButton(PIN_TEXT, function () { setPinned(!isPinned()); });
        header.appendChild(state.pin);
        panel.appendChild(header);
        panel.appendChild(buildList());

        const listed = rowsFor(apps);
        const groups = packGroups(listed);
        const packed = Object.create(null);

        groups.forEach(function (group) {
            group.entries.forEach(function (entry) { packed[entry.name] = true; });
        });
        const tools = listed.filter(function (entry) { return entry.info && entry.info.developer; });

        // the apps of no pack first, in the order they always had; then each pack's under its title; the developer
        // tools under theirs, the last of the list
        listed.forEach(function (entry) {
            if (packed[entry.name] || tools.indexOf(entry) >= 0) { return; }

            state.list.appendChild(buildApp(entry));
            applyVisibility(entry.name);
        });
        groups.forEach(function (group) {
            const built = buildGroup(group);

            group.entries.forEach(function (entry) {
                built.body.appendChild(buildApp(entry));
                built.apps.push(state.apps[state.apps.length - 1]);
                applyVisibility(entry.name);
            });
            state.list.appendChild(built.holder);
        });

        if (tools.length) {
            const built = buildGroup({ name: DEV_GROUP, title: DEV_TEXT });

            tools.forEach(function (entry) {
                built.body.appendChild(buildApp(entry));
                built.apps.push(state.apps[state.apps.length - 1]);
                applyVisibility(entry.name);
            });
            state.list.appendChild(built.holder);
            state.devGroup = built;
        }

        if (!listed.length) {
            state.list.appendChild(css(named(text(document.createElement("div"), EMPTY_TEXT), PART.empty), {
                padding: "0.5em 0.6em", color: THEME.inkDim, fontSize: "0.65em"
            }));
        }


        // a pointer on the panel never closes it, whatever the mousemove maths says
        panel.addEventListener("mouseenter", cancelClose);

        container.appendChild(zoneBox);
        container.appendChild(hint);
        container.appendChild(panel);

        state.panel = panel;
        // a right-click's click on a row would switch its app off: the click rule covers the drawer as it does a panel
        if (state.unguardClicks) { state.unguardClicks(); }
        state.unguardClicks = ACEUIAppLoader.panel ? ACEUIAppLoader.panel.guardClicks(panel) : null;
        state.header = header;
        state.count = count;
        state.hint = hint;
        state.zoneBox = zoneBox;
        state.built = true;
        state.scroller = ACEUIAppLoader.scroll ? ACEUIAppLoader.scroll.attach({ body: state.list, track: state.track, thumb: state.thumb }) : null;

        wire();
        applyLook();
        ACEUIAppLoader.safely("[drawer] game apps", syncGameGroup);

        // the HUD's layout and which HUD this is arrive a little after the drawer is built: the group follows
        // then, also for a pinned drawer, which is never opened again
        if (!state.gameGroup && ACEUIAppLoader.page === HUD_PAGE) {
            state.gameWait = persist.whenTrue(function () { return persist.hudElements() !== null && currentMode() !== null; }, function () {
                state.gameWait = null;
                ACEUIAppLoader.safely("[drawer] game apps", syncGameGroup);
            }, { waitMs: HUD_WAIT_MS });
        }

        refreshRows();
        scheduleSync();

        // a pinned drawer is on the screen from the start, not from the first time the pointer finds it
        if (isPinned()) { open(); }

        // Its own options stay open across a HUD reload (a pause and a resume), and while they are open the drawer
        // stays to be seen: so it is opened with them. They come back a moment after the drawer is built
        if (state.paneWait) { state.paneWait(); }

        state.paneWait = paneRemembered() ? persist.whenTrue(paneOpen, function () {
            state.paneWait = null;
            open();
        }, { waitMs: PANE_BACK_WAIT_MS }) : null;

        // the intro: the edge line at full strength for a moment, so the drawer can be found
        if (state.introTimer) { window.clearTimeout(state.introTimer); }

        state.intro = true;
        updateHint(false);
        state.introTimer = window.setTimeout(function () {
            state.intro = false;
            state.introTimer = 0;
            updateHint(false);
        }, HINT_INTRO_MS);

        logBuilt(state.look);

        return panel;
    };

    // the HUD store shows up shortly after this file runs; adopt it when it does
    persist.whenHudReady(adoptHudStore, { pollMs: HUD_POLL_MS, waitMs: HUD_WAIT_MS });

    /**
     * Build the drawer. A row's hook (`onRow`) runs while its row is made and may call `theme()`
     * or `build` itself: started from inside a build, a second one would put the rest of the
     * first one's rows into its own list and leave two drawers on the page. So that is noted,
     * and the drawer is built once more when the one in hand is done, a few times at most (two
     * hooks that each want another colour would otherwise go on for ever).
     */
    const build = function (apps) {
        if (state.building) {
            state.rebuildWith = apps;

            return state.panel;
        }

        let panel = null;
        let list = apps;
        let rounds = 0;

        state.building = true;

        try {
            do {
                state.rethemed = false;
                state.rebuildWith = null;
                panel = buildOnce(list);
                list = state.rebuildWith || list;
                rounds += 1;
            } while ((state.rethemed || state.rebuildWith) && rounds < BUILD_ROUNDS_MAX);

            if (state.rethemed || state.rebuildWith) { ACEUIAppLoader.log("[drawer] built " + rounds + " times over and a row's hook still changes it: left as it is"); }
        } finally {
            state.building = false;
        }

        return panel;
    };

    /** Whether this page gets a drawer at all; see HUD_PAGE. `page` defaults to this one. */
    const belongsOn = function (apps, page) {
        const here = page || ACEUIAppLoader.page;

        if (here === HUD_PAGE) { return true; }

        if (MENU_PAGES.indexOf(here) >= 0) { return false; }

        return (apps || []).some(function (entry) {
            return entry.status === LOADED_STATUS;
        });
    };

    /** Build once the loader knows what is installed, where anything is. */
    if (typeof ACEUIAppLoader.ready === "function") {
        ACEUIAppLoader.ready(function (apps) {
            if (state.built) { return; }

            if (!belongsOn(apps)) {
                ACEUIAppLoader.log("[drawer] not built: no app runs on this page");

                return;
            }

            build(apps);
        });
    }

    return {
        STORE_KEY: STORE_KEY,
        DRAWER_APP: DRAWER_APP,
        SPECS: SPECS,
        syncUpdateBar: syncUpdateBar,
        DEFAULTS: DEFAULTS,
        SLIDE_MS: SLIDE_MS,
        FADE_MS: FADE_MS,
        CLOSE_DELAY_MS: CLOSE_DELAY_MS,
        HINT_INTRO_MS: HINT_INTRO_MS,
        HINT_REACH: HINT_REACH,
        HINT_ALPHA_NEAR: HINT_ALPHA_NEAR,
        HINT_ALPHA_ALWAYS: HINT_ALPHA_ALWAYS,
        MIN_PANEL_HEIGHT_REM: MIN_PANEL_HEIGHT_REM,
        OFFSET_MAX_FRACTION: OFFSET_MAX_FRACTION,
        JUMP_FRACTION: JUMP_FRACTION,
        MOTION_SLIDE: MOTION_SLIDE,
        MOTION_FADE: MOTION_FADE,
        MOTION_NONE: MOTION_NONE,
        paneOpen: paneOpen,
        state: state,
        belongsOn: belongsOn,
        MENU_PAGES: MENU_PAGES,
        rowsFor: rowsFor,
        rootOf: rootOf,
        build: build,
        open: open,
        close: close,
        toggle: toggle,
        metrics: metrics,
        pxPerRem: pxPerRem,
        inZone: inZone,
        inPanel: inPanel,
        triggerNow: triggerNow,
        applyLook: applyLook,
        readOptions: readOptions,
        resetSettings: resetSettings,
        setPinned: setPinned,
        isPinned: isPinned,
        rightClickOn: rightClickOn,
        raiseGameOn: raiseGameOn,
        isVisible: isVisible,
        applyStored: applyStored,
        adoptHudStore: adoptHudStore,
        adoptGameStore: adoptGameStore,
        setSwitches: setSwitches,
        switchOf: switchOf,
        placeOf: placeOf,
        currentMode: currentMode,
        PLACES: PLACES,
        PLACE_OFF: PLACE_OFF,
        PLACE_ON: PLACE_ON,
        MODE_RACING: MODE_RACING,
        MODE_FREEROAM: MODE_FREEROAM,
        MODES_STORE_KEY: MODES_STORE_KEY,
        storedSwitches: storedSwitches,
        GAME_STORE_KEY: GAME_STORE_KEY,
        refreshAll: refreshAll,
        HUD_ID: HUD_ID,
        DEV_HUD_ID: DEV_HUD_ID,
        DEV_STORE_KEY: DEV_STORE_KEY,
        setVisible: setVisible,
        toggleApp: toggleApp,
        isDeveloper: isDeveloper,
        developerShown: developerShown,
        setDeveloper: setDeveloper,
        toggleDeveloper: toggleDeveloper,
        registerOpener: registerOpener,
        theme: theme,
        resetTheme: resetTheme,
        onRow: onRow,
        PART: PART,
        ATTR: ATTR,
        FOLD_STORE_KEY: FOLD_STORE_KEY,
        setFolded: setFolded,
        GAME_APPS: GAME_APPS,
        gameApps: gameApps,
        gameList: gameList,
        GAME_GROUP: GAME_GROUP,
        DEV_GROUP: DEV_GROUP,
        gameAppOn: gameAppOn,
        setGameApp: setGameApp,
        toggleGameApp: toggleGameApp,
        syncGameGroup: syncGameGroup,
        // for the tests: what the rows call, and what is tinted. Not for apps
        pointAt: pointAt,
        highlighted: function () { return highlight.shown > 0 ? highlight.pointed : null; }
    };
}());
