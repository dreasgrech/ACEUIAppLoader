/**
 * ACEUIAppLoader.notify -- a line of text in the game's own notifications.
 *
 *     me.notify("Lap saved");                               // "<the app's title>" above it
 *     me.notify("Fuel for 3 laps", { ms: 9000 });
 *     ACEUIAppLoader.notify.show("Lap saved", { label: "My App" });
 *
 * Every page of the game has one notification panel (`<ks-notificationpanel>`). The game's own
 * script shows a notice of its own ("vehicle repaired") by sending the engine event
 * "UINotification" with a small message of the type "UIInternalNotification_Simple", which the
 * panel hears; two apps by other authors do the same by hand (survey, 2026-12-20). What that
 * way costs, and what is done here instead:
 *
 *   - `engine.trigger` HANDS AN EVENT TO THE GAME ITSELF when no listener on the page took it
 *     (the engine's own script: `if (!this._trigger(...)) { this.TriggerEvent(...) }`). On a
 *     page with no panel, or before the panel listens, the message would go to the game as an
 *     event it never asked for. Here the message is handed to the panel's own function and
 *     nothing is sent anywhere.
 *   - THE PLAYER HAS A FILTER: a lowest priority to be shown, set in the game's settings. A
 *     message with no priority passes it whatever it is set to, and that is how the game sends
 *     its own notices of this type. A message with a priority below the player's is dropped by
 *     the panel without a word (measured in the game, 2026-12-21: a player set to "maximum",
 *     "normal" not shown on any page, no priority shown on every page). So no priority is the
 *     default here, as it is the game's; an app that wants the player's filter to count for its
 *     notice gives one. A priority the game does not know would pass the filter by accident
 *     (the panel compares with a number it looks up), so only the four names are taken.
 *   - THE PANEL KEEPS THE MESSAGE and puts its type on an element's class list, and the other
 *     types are the game's own, drawn from the game's data. So the message is built here, of
 *     this one type, from the text and the options; nothing of the caller's object reaches it.
 *   - A TIME UNDER A SECOND IS IGNORED by the game (it keeps its five seconds), so the time is
 *     held between MIN_MS and MAX_MS.
 *   - THE PANEL IS NOT THERE AT ONCE on a page that has just loaded: the game's script makes
 *     it, and its list a moment later. A notice given before that is held and handed over when
 *     the list is there, for WAIT_MS at most.
 *   - NOTHING STOPS A FLOOD in the game's panel. Here the same text twice within REPEAT_MS is
 *     shown once, and no more than MAX_IN_WINDOW notices are shown in WINDOW_MS, all apps
 *     together. What is over is dropped and said in the log once a page.
 *
 * Seen in the game with a test screen on the main menu, the pit menu and the HUD (2026-12-22):
 * the label stands on a line of its own above the text, in bold; a time of nine seconds is
 * kept; a notice given as the app starts is shown on every page; a notice with a priority under
 * the player's answers false and is not shown.
 *
 * `show` answers true when the panel took the notice (it counts its list before and after), or
 * when the notice is held for a panel that is not ready (it may then still go unshown: no
 * panel comes, or the player's filter drops it); false when it was refused here or the
 * player's filter dropped it. It never throws. The text is shown as text: markup in it is not read.
 */
ACEUIAppLoader.notify = (function () {
    const TYPE = "UIInternalNotification_Simple";
    const PANEL = "ks-notificationpanel";
    const PRIORITIES = {
        low: "UINotificationPriorityType_Low",
        normal: "UINotificationPriorityType_Normal",
        high: "UINotificationPriorityType_High",
        maximum: "UINotificationPriorityType_Maximum"
    };
    const DEFAULT_MS = 5000;        // the game's own, when no time is given
    const MIN_MS = 1500;
    const MAX_MS = 30000;
    const MAX_TEXT = 120;        // the game does not wrap a notice: at 300 it lay across the whole screen (seen in the game)
    const MAX_LABEL = 40;
    const WAIT_MS = 3000;
    const WAIT_STEP_MS = 100;
    const WINDOW_MS = 5000;
    const MAX_IN_WINDOW = 5;
    const REPEAT_MS = 1000;
    const log = ACEUIAppLoader.logger("[notify]");
    const state = {
        held: [],           // { message, until }
        timer: 0,
        taken: [],          // when each of the last notices was taken
        recent: [],         // { key, at }: what was taken or held within REPEAT_MS
        said: {}
    };

    const once = function (key, text) {
        if (state.said[key]) { return; }

        state.said[key] = true;
        log(text);
    };

    /** The game's panel on this page, once it can be handed a message; otherwise null. */
    const panel = function () {
        let found = null;

        try { found = document.querySelector(PANEL); } catch (e) { return null; }

        if (!found || typeof found.handleMessage !== "function") { return null; }

        const list = found.listNotifications;

        // its list comes with its template: without it the panel's own function throws. And a
        // list that is no longer on the page would take a notice nobody sees
        return list && list.nodeType === 1 && list.isConnected ? found : null;
    };

    const available = function () { return panel() !== null; };

    const cut = function (text, max) { return text.length > max ? text.slice(0, max - 1) + "\u2026" : text; };

    /** The message for the game's panel, or null (and a line in the log) when it cannot be made. */
    const build = function (text, options) {
        const given = options === undefined || options === null ? {} : options;

        if (typeof text !== "string" || !text.trim()) { once("text", "a notice needs a text; got " + (typeof text === "string" ? "an empty one" : typeof text)); return null; }

        if (typeof given !== "object") { once("options", "a notice's options are an object; got " + typeof given); return null; }

        const message = { type: TYPE, value: cut(text.trim(), MAX_TEXT) };

        if (given.label !== undefined && given.label !== null && given.label !== "") {
            if (typeof given.label !== "string") { once("label", "a notice's label is a text; got " + typeof given.label); return null; }

            if (given.label.trim()) { message.extra = cut(given.label.trim(), MAX_LABEL); }
        }

        if (given.priority !== undefined && given.priority !== null) {
            if (!Object.prototype.hasOwnProperty.call(PRIORITIES, given.priority)) {
                once("priority", "a notice's priority is one of " + Object.keys(PRIORITIES).join(", ") + "; got " + String(given.priority));

                return null;
            }

            message.priority = PRIORITIES[given.priority];
        }

        if (given.ms !== undefined && given.ms !== null) {
            if (typeof given.ms !== "number" || !isFinite(given.ms)) { once("ms", "a notice's time is a number of milliseconds; got " + String(given.ms)); return null; }

            message.time_to_hide = Math.round(ACEUIAppLoader.clamp(given.ms, MIN_MS, MAX_MS));
        }

        return message;
    };

    const keyOf = function (message) { return (message.extra || "") + "\n" + message.value; };

    /** A held notice still within its wait (and not held by a clock that has since gone back). */
    const fresh = function (entry, now) { return now < entry.until && entry.until - now <= WAIT_MS; };

    /** False when this notice is one too many: the same again at once, or more than the panel should be given. */
    const allowed = function (message, now) {
        const key = keyOf(message);

        state.recent = state.recent.filter(function (entry) { return now - entry.at >= 0 && now - entry.at < REPEAT_MS; });
        // what has waited its time out no longer waits, whether or not the timer has come round to say so
        state.held = state.held.filter(function (entry) { return fresh(entry, now); });

        // the same as one just shown, or as one that is waiting to be
        if (state.recent.some(function (entry) { return entry.key === key; })) { return false; }

        if (state.held.some(function (entry) { return keyOf(entry.message) === key; })) { return false; }

        state.taken = state.taken.filter(function (at) { return now - at >= 0 && now - at < WINDOW_MS; });

        if (state.taken.length + state.held.length >= MAX_IN_WINDOW) {
            once("flood", "more than " + MAX_IN_WINDOW + " notices in " + (WINDOW_MS / 1000) + " s on " + ACEUIAppLoader.page + ": the rest are not shown");

            return false;
        }

        return true;
    };

    /** Only a notice the panel took counts as said, from the moment it took it: one the player's filter dropped may be said again. */
    const said = function (message, now) { state.recent.push({ key: keyOf(message), at: now }); };

    /** Hand the panel one message. True when its list grew: the player's filter may drop it. */
    const hand = function (to, message) {
        const list = to.listNotifications;
        const before = list.children.length;

        try {
            to.handleMessage(message);
        } catch (e) {
            once("threw", "the game's notification panel threw on a notice: " + ACEUIAppLoader.errorText(e));

            return false;
        }

        if (list.children.length <= before) { return false; }

        state.taken.push(Date.now());

        return true;
    };

    const tick = function () {
        const now = Date.now();
        const to = panel();

        if (state.timer) { window.clearTimeout(state.timer); }

        state.timer = 0;

        // what has waited its time out is not shown late, whenever this runs
        state.held = state.held.filter(function (entry) { return fresh(entry, now); });

        if (to) {
            const waiting = state.held;

            state.held = [];
            waiting.forEach(function (entry) { if (hand(to, entry.message)) { said(entry.message, now); } });

            return;
        }

        if (!state.held.length) {
            once("nopanel", "no notification panel on " + ACEUIAppLoader.page + " after " + (WAIT_MS / 1000) + " s: a notice was not shown");

            return;
        }

        state.timer = window.setTimeout(tick, WAIT_STEP_MS);
    };

    const showUnguarded = function (text, options) {
        const message = build(text, options);

        if (!message) { return false; }

        const now = Date.now();

        if (!allowed(message, now)) { return false; }

        const to = panel();

        if (to) {
            // the panel became ready since the last look: what was held goes first, in its order
            if (state.held.length) { tick(); }

            if (!hand(to, message)) { return false; }

            said(message, now);

            return true;
        }

        state.held.push({ message: message, until: now + WAIT_MS });

        if (!state.timer) { state.timer = window.setTimeout(tick, WAIT_STEP_MS); }

        return true;
    };

    /** Never a throw into the caller, whatever it was given (an option that cannot be read or printed). */
    const show = function (text, options) {
        try {
            return showUnguarded(text, options);
        } catch (e) {
            once("failed", "a notice could not be made: " + ACEUIAppLoader.errorText(e));

            return false;
        }
    };

    return {
        show: show,
        available: available,
        PRIORITIES: Object.keys(PRIORITIES),
        DEFAULT_MS: DEFAULT_MS,
        MIN_MS: MIN_MS,
        MAX_MS: MAX_MS,
        MAX_TEXT: MAX_TEXT,
        MAX_LABEL: MAX_LABEL,
        WAIT_MS: WAIT_MS,
        WINDOW_MS: WINDOW_MS,
        MAX_IN_WINDOW: MAX_IN_WINDOW,
        REPEAT_MS: REPEAT_MS
    };
}());
