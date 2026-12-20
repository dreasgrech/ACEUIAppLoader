/**
 * ACEUIAppLoader.game -- asking the game something and getting its answer.
 *
 *     ACEUIAppLoader.game.request("GameModeSelectionClientRequestTrackList", { mode: "ClientCommandsMode_SINGLEPLAYER" })
 *         .then(function (answer) {
 *             if (!ACEUIAppLoader.game.ok(answer)) { return; }
 *             // answer.tracks ...
 *         })
 *         .catch(function (error) { me.log("no track list (" + error.code + "): " + error.message); });
 *
 * The game's pages talk to the game over one channel: a command goes out with
 * `engine.trigger("OnUICommand", name, payload)` and its answer comes back as an engine
 * event of its own name, by convention the command's with "Request" turned into "Response".
 * Seven apps by other authors each wrote this by hand, thirteen times between them (survey,
 * 2026-12-20), and each met the same things on the way. They are dealt with here once:
 *
 *   - the engine is not ready at once. A command sent before its bindings are is lost, so
 *     this waits for `engine.whenReady`;
 *   - an answer may never come. Every request has a time limit, counted FROM THE CALL
 *     (DEFAULT_TIMEOUT_MS unless told otherwise): the promise is settled, one way or the
 *     other, within that time and one short look more, whatever it was waiting for. The
 *     stock helpers (`ksUI.request`, `SOMETHING.Client.request`) have none;
 *   - AN ANSWER CARRIES NO MARK OF WHICH QUESTION IT BELONGS TO. Every listener for a name
 *     hears every answer of that name (measured in the game with the Capabilities Probe,
 *     2026-12-20: asked twice, both listeners heard both answers). So of the requests made
 *     THROUGH THIS MODULE, only one with a given answer name is out at a time, and the next
 *     waits its turn: two apps that ask for the same list at the same moment each get their
 *     own answer, in the order they asked;
 *   - a listener left behind hears the next answer of its name. This takes its listener off
 *     on every path: an answer, a time limit, an engine that throws. It does so a turn
 *     after the answer, not while the engine is handing the answer round: taken off there,
 *     the listener next to it (the game's own page's, another app's) would be skipped;
 *   - an answer can come late. When a request ends with an answer still owed -- it ran out
 *     of time, or it asked twice and one answer came -- the name is kept quiet for DRAIN_MS,
 *     with a listener that throws answers away, before the next request in line is sent, so
 *     that one does not take the late answer for its own.
 *
 * What it cannot do:
 *
 *   - see a question asked some other way. The game's own page, an app with its own helper,
 *     or `send` below can ask the same question at the same moment, and its answer is then
 *     heard here as well: there is nothing to tell the two apart. `request` makes this
 *     module's requests safe from one another, not from the rest of the page;
 *   - know the game's protocol. A FIELD OF THE WRONG TYPE IN A PAYLOAD CRASHES THE GAME
 *     OUTRIGHT; three authors found that independently. Send only fields whose type is
 *     known; enums go as their full name in text ("ClientCommandsMode_SINGLEPLAYER", not 0);
 *     a value the game handed over goes back as the type it came in (its big numbers are
 *     BigInt: keep them BigInt). A command that changes something must not be sent twice,
 *     so `resend` is for questions only. The order of commands can matter to the game.
 *
 * The payload is copied when `request` or `send` is called, one level deep, and `__Type` is
 * set on the copy to the command's name, which is what the stock script sends. The object
 * handed in is never changed, and giving its fields other values afterwards changes nothing
 * that is sent. What a field holds (a list, an object) is not copied: leave that alone
 * until the answer is in.
 */
ACEUIAppLoader.game = (function () {

    const log = ACEUIAppLoader.log;

    const CHANNEL = "OnUICommand";
    const REQUEST_WORD = "Request";
    const RESPONSE_WORD = "Response";
    /** How long a request may take unless the caller says otherwise. The game answers in milliseconds (3 to 4 ms measured). */
    const DEFAULT_TIMEOUT_MS = 4000;
    /** The longest a caller may ask for: one app's patience with a dead command holds up every request of that name behind it. */
    const MAX_TIMEOUT_MS = 60000;
    /**
     * A wait is counted in steps of this length, with one short look more at the end, for
     * the reason the loader's own file wait is (ACEUIAppLoader.loader, LOAD_STEP_MS): a page
     * that stood still fires every timer that came due the moment it moves again, and may do
     * that before it hands over the answers that were waiting just as long.
     */
    const STEP_MS = 1000;
    const LAST_LOOK_MS = 100;
    /** How long an answer's name is kept quiet, when an answer is still owed, before the next request of that name is sent. */
    const DRAIN_MS = 1000;
    /** With `resend`, a question that is out and unanswered when this part of the time limit has gone by is asked a second time. */
    const RESEND_AT = 0.5;
    /**
     * What "it worked" is called in text: every verdict of the game's that ends in "OK", and
     * no other. Read from the game's protocol (0.10.2): "OK", the family names ending in
     * "_OK", "RESPONSEOK" and "GameModePauseOK", all of them the value 0 of their enum; no
     * verdict that means anything else ends in those two letters.
     */
    const OK_NAME = /OK$/;
    const OK_NUMBER = 0;
    /** The field of an answer that carries its verdict: 234 answers in the game's protocol (0.10.2) have it, each of a type with an OK. */
    const VERDICT_FIELD = "response";

    /** What `error.code` is on a failed request: the text of the message may change, these do not. */
    const CODE_BAD_NAME = "bad-name";
    const CODE_NO_ENGINE = "no-engine";
    const CODE_NOT_SENT = "not-sent";
    const CODE_TIMEOUT = "timeout";
    const CODE_ENGINE = "engine";

    /** answer name -> the requests waiting on it, the one that is out first. No prototype: a name is any text. */
    const lines = Object.create(null);

    const bridge = function () {
        const engine = window.engine;

        return engine && typeof engine.on === "function" && typeof engine.trigger === "function" ? engine : null;
    };

    /** Whether this page has an engine to ask. */
    const available = function () {
        return bridge() !== null;
    };

    /** The name the answer to `name` comes under by the game's convention: its first "Request" turned into "Response". */
    const responseName = function (name) {
        return String(name).replace(REQUEST_WORD, RESPONSE_WORD);
    };

    /** A time limit that is a length of time, no longer than the longest allowed; anything else is the default. */
    const waitOf = function (timeoutMs) {
        if (typeof timeoutMs !== "number" || !(timeoutMs > 0) || !isFinite(timeoutMs)) { return DEFAULT_TIMEOUT_MS; }

        return Math.min(timeoutMs, MAX_TIMEOUT_MS);
    };

    const fail = function (code, message) {
        const error = new Error(message);

        error.code = code;

        return error;
    };

    /** `onLate()` after `ms`, counted in steps (see STEP_MS), with `onLastLook()` when only the short last look is left; returns the function that calls it off. */
    const patiently = function (ms, onLate, onLastLook) {
        const steps = Math.max(1, Math.ceil(ms / STEP_MS));
        const stepMs = ms / steps;
        let left = steps;
        let lastLook = false;
        let off = false;
        let timer = 0;
        const step = function () {
            if (off) { return; }

            left -= 1;

            if (left > 0) {
                timer = window.setTimeout(step, stepMs);

                return;
            }

            if (!lastLook) {
                lastLook = true;

                if (onLastLook) { onLastLook(); }

                timer = window.setTimeout(step, LAST_LOOK_MS);

                return;
            }

            off = true;
            onLate();
        };

        timer = window.setTimeout(step, stepMs);

        return function () {
            off = true;
            window.clearTimeout(timer);
        };
    };

    /** What goes out: a copy of the caller's payload, one level deep, named as the stock script names it. */
    const bodyOf = function (name, payload) {
        const body = Object.assign({}, payload && typeof payload === "object" ? payload : {});

        body.__Type = name;

        return body;
    };

    /** A listener on `eventName`; returns the function that takes it off, by its handle or, without one, by name and function. */
    const listen = function (engine, eventName, handler) {
        const handle = engine.on(eventName, handler);

        return function () {
            try {
                if (handle && typeof handle.clear === "function") {
                    handle.clear();
                } else if (typeof engine.off === "function") {
                    engine.off(eventName, handler);
                }
            } catch (e) {
                log("[game] taking the listener for " + eventName + " off threw: " + ACEUIAppLoader.errorText(e));
            }
        };
    };

    /** Put a request in its answer's line; it starts at once when nothing is ahead of it. */
    const join = function (answer, entry) {
        if (!lines[answer]) { lines[answer] = []; }

        lines[answer].push(entry);

        if (lines[answer].length === 1) { entry.start(); }
    };

    /** Take a request out of its answer's line, wherever it stands; when it was at the head, the one behind it starts. */
    const depart = function (answer, entry) {
        const line = lines[answer];
        const at = line ? line.indexOf(entry) : -1;

        if (at < 0) { return; }

        line.splice(at, 1);

        if (!line.length) {
            delete lines[answer];

            return;
        }

        if (at === 0) { line[0].start(); }
    };

    /**
     * Ask the game `name` with `payload` and get a promise of its answer.
     *
     * options:
     *   timeoutMs  the time limit, from this call, in milliseconds: a number above 0, at most
     *              MAX_TIMEOUT_MS (a longer one is cut to that); anything else is
     *              DEFAULT_TIMEOUT_MS. It covers everything: waiting for the engine, waiting
     *              behind another request of the same answer name, and the answer itself
     *   response   the name the answer comes under, when it is not the command's with
     *              "Request" turned into "Response" (the game has such commands)
     *   resend     true to ask a second time when half the time limit has gone by, if the
     *              question is out by then and unanswered. ONLY for a question that changes
     *              nothing: a command that sets or starts something must never be sent twice
     *
     * The promise is fulfilled with the game's answer, as it came. It fails with an Error
     * whose `code` says why:
     *   "bad-name"   no command name, or the answer's name cannot be told from it
     *   "no-engine"  this page has no engine
     *   "not-sent"   the command was NOT sent: the time limit ran out first (the engine was
     *                not ready, or a request of the same answer name was still ahead)
     *   "timeout"    the command was sent and no answer came in time
     *   "engine"     the engine threw, on the first ask or the second
     */
    const request = function (name, payload, options) {
        const opts = options && typeof options === "object" ? options : {};

        return new Promise(function (resolve, reject) {
            const engine = bridge();
            const waitMs = waitOf(opts.timeoutMs);

            if (typeof name !== "string" || !name) { reject(fail(CODE_BAD_NAME, "a request needs the command's name")); return; }

            if (!engine) { reject(fail(CODE_NO_ENGINE, "no engine on this page")); return; }

            const answer = typeof opts.response === "string" && opts.response ? opts.response : responseName(name);

            if (answer === name) {
                reject(fail(CODE_BAD_NAME, "the answer to \"" + name + "\" would come under the command's own name: a name with \"" + REQUEST_WORD
                    + "\" in it has its answer told from it, any other needs options.response"));

                return;
            }

            // copied now: what the caller does to the fields of its object after this call changes nothing that is sent
            const body = bodyOf(name, payload);
            const entry = { start: null };
            let done = false;
            let started = false;
            let closing = false;    // the limit is in its last look: too late to send anything
            let sent = 0;           // how many times the command went out
            let heard = 0;          // how many answers came while this request was listening
            let unlisten = null;
            let cancelLimit = null;
            let cancelResend = null;
            const hearNoMore = function () {
                if (unlisten) { unlisten(); unlisten = null; }
            };
            const leave = function () {
                hearNoMore();
                depart(answer, entry);
            };
            /**
             * Leave the line, in a turn of its own and never in this one. This can be running
             * inside the engine's delivery of the answer, which goes through the name's listeners
             * as a list: taking this request's listener off right now would make the engine skip
             * the listener after it (the game's own page's, another app's), and starting the
             * request behind would put its listener where the engine looks next, to be handed this
             * answer as its own. So the listener stays on, deaf, until the turn is over. A timer,
             * not a promise: a promise could run between two listeners.
             *
             * With an answer still owed, that deaf listener stays for DRAIN_MS more and the name
             * is kept quiet meanwhile.
             */
            const release = function () {
                if (sent <= heard) {
                    window.setTimeout(leave, 0);

                    return;
                }

                if (!unlisten) {
                    try {
                        unlisten = listen(engine, answer, function () { return undefined; });
                    } catch (e) {
                        log("[game] could not listen for a late " + answer + ": " + ACEUIAppLoader.errorText(e));
                    }
                }

                patiently(DRAIN_MS, leave);
            };
            const settle = function (how, value) {
                if (done) { return; }

                done = true;

                if (cancelLimit) { cancelLimit(); cancelLimit = null; }

                if (cancelResend) { cancelResend(); cancelResend = null; }

                how(value);
                release();
            };
            const ask = function () {
                if (done) { return; }

                if (closing) {
                    // a command sent now would be done by the game and reported here as failed
                    settle(reject, fail(CODE_NOT_SENT, name + " was not sent within " + waitMs + " ms: its turn came with no time left to hear the answer"));

                    return;
                }

                try {
                    // a listener of its own for every ask: the one from the ask before may no longer be on
                    hearNoMore();
                    unlisten = listen(engine, answer, function (response) {
                        if (done) { return; }

                        heard += 1;
                        settle(resolve, response);
                    });
                    // counted before it goes: an engine may answer before `trigger` returns
                    sent += 1;

                    try {
                        engine.trigger(CHANNEL, name, Object.assign({}, body));
                    } catch (e) {
                        sent -= 1;

                        throw e;
                    }
                } catch (e) {
                    settle(reject, fail(CODE_ENGINE, ACEUIAppLoader.errorText(e)));
                }
            };

            entry.start = function () {
                if (done || started) { return; }

                started = true;

                try {
                    const ready = engine.whenReady;

                    if (ready && typeof ready.then === "function") {
                        // a promise that fails still means "go": the ask itself says what is wrong
                        ready.then(ask, ask);
                    } else {
                        ask();
                    }
                } catch (e) {
                    settle(reject, fail(CODE_ENGINE, ACEUIAppLoader.errorText(e)));
                }
            };

            cancelLimit = patiently(waitMs, function () {
                cancelLimit = null;

                if (sent > 0) {
                    settle(reject, fail(CODE_TIMEOUT, "no " + answer + " within " + waitMs + " ms"));

                    return;
                }

                settle(reject, fail(CODE_NOT_SENT, name + " was not sent within " + waitMs + " ms: "
                    + (started ? "the engine was not ready" : "a request for " + answer + " was still ahead of it")));
            }, function () { closing = true; });

            if (opts.resend === true) {
                cancelResend = patiently(waitMs * RESEND_AT, function () {
                    cancelResend = null;

                    // only a question that is out, once, and unanswered is asked again, and not in the limit's last moments
                    if (done || closing || sent !== 1) { return; }

                    log("[game] no " + answer + " yet; asking again");
                    ask();
                });
            }

            join(answer, entry);
        });
    };

    /**
     * Send the game a command that has no answer, or whose answer is not wanted. Returns
     * whether there was an engine to hand it to; it goes out once the engine is ready, and
     * an engine that then refuses it is said in the log. It stands in no line: where the
     * command has an answer and something else is waiting for one of that name, use `request`.
     */
    const send = function (name, payload) {
        const engine = bridge();

        if (!engine || typeof name !== "string" || !name) { return false; }

        const body = bodyOf(name, payload);
        const go = function () {
            try {
                engine.trigger(CHANNEL, name, body);
            } catch (e) {
                log("[game] sending " + name + " threw: " + ACEUIAppLoader.errorText(e));
            }
        };

        try {
            const ready = engine.whenReady;

            if (ready && typeof ready.then === "function") { ready.then(go, go); } else { go(); }
        } catch (e) {
            log("[game] sending " + name + " threw: " + ACEUIAppLoader.errorText(e));
        }

        return true;
    };

    /**
     * Whether an answer says it worked.
     *
     * Given an answer, it reads the verdict in its `response` field; given anything else,
     * that is the verdict. A verdict is OK when it is text ending in "OK"
     * ("ClientCommandsResponse_OK", "RESPONSEOK", "GameModePauseOK", plain "OK": the game has
     * a spelling for every family of commands) or the number 0, which is what every one of
     * those is underneath.
     *
     * An answer with no `response` field has no verdict this can read, and counts as one
     * that worked, since it came. No answer at all (null, undefined) does not.
     *
     * It knows `response` and the OK spellings, and nothing else. The few answers that keep
     * a verdict under another name spell success another way as well
     * ("ConnectToServerResult_Success", where 0 means "nothing yet"): compare those yourself.
     */
    const ok = function (answer) {
        if (answer === null || answer === undefined) { return false; }

        let verdict = answer;

        if (typeof answer === "object") {
            if (answer[VERDICT_FIELD] === undefined) { return true; }

            verdict = answer[VERDICT_FIELD];
        }

        if (typeof verdict === "string") { return OK_NAME.test(verdict); }

        if (typeof verdict === "number") { return verdict === OK_NUMBER; }

        return typeof verdict === "bigint" && verdict === BigInt(OK_NUMBER);
    };

    /**
     * How many requests are in a line, over all names: out, waiting their turn, or ended and
     * keeping their name quiet for a moment. For tests and the dev console.
     */
    const pending = function () {
        return Object.keys(lines).reduce(function (sum, answer) { return sum + lines[answer].length; }, 0);
    };

    return {
        DEFAULT_TIMEOUT_MS: DEFAULT_TIMEOUT_MS,
        MAX_TIMEOUT_MS: MAX_TIMEOUT_MS,
        available: available,
        responseName: responseName,
        request: request,
        send: send,
        ok: ok,
        pending: pending
    };
}());
