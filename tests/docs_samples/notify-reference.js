/* The samples of docs/reference/notify-reference.md, run word for word (see kit.js). The panel is the stand-in of tests/lib/notify.html. */
(function () {
    const H = window.__harness, t = H.t, eq = H.eq, ok = H.ok;
    const S = window.__samples, run = window.__runSample;
    const VALUE = { UINotificationPriorityType_Low: 1, UINotificationPriorityType_Normal: 2, UINotificationPriorityType_High: 3, UINotificationPriorityType_Maximum: 4 };
    const realNow = Date.now;
    let clock = 5000000;

    const withPanel = function (lowest, body) {
        const panel = document.createElement("ks-notificationpanel");

        panel.Config = { min_priority: lowest };
        panel.listNotifications = document.createElement("div");
        panel.appendChild(panel.listNotifications);
        panel.handleMessage = function (message) {
            if (VALUE[message.priority] < VALUE[panel.Config.min_priority]) { return; }

            const item = document.createElement("div");

            item.Message = message;
            panel.listNotifications.insertBefore(item, panel.listNotifications.firstChild);
        };
        document.body.appendChild(panel);
        clock += 100000;
        Date.now = function () { return clock; };
        try {
            body(function () { return Array.prototype.map.call(panel.listNotifications.children, function (item) { return item.Message; }).reverse(); });
        } finally { Date.now = realNow; panel.remove(); }
    };

    t("notify reference, the simple example: the app's title as the label, and the same by the part itself", function () {
        withPanel("UINotificationPriorityType_Low", function (shown) {
            const me = ACEUIAppLoader.app("notifysample");

            run(S.simple, { me: me }, []);
            eq(shown().length, 2);
            eq(shown()[0].value, "Lap saved"); eq(shown()[0].extra, me.title, "the app's title above the text");
            eq(shown()[1].value, "Lap saved"); eq(shown()[1].extra, "My App");
        });
    });

    t("notify reference, the advanced example: longer, under a heading, one for the player's filter, several in one, and the fallback", function () {
        withPanel("UINotificationPriorityType_High", function (shown) {
            const banner = document.createElement("div");
            const got = run(S.advanced, { banner: banner }, ["tell", "summary", "fits"]);
            const list = shown();

            eq(list.length, 2, "the low one is below what this player lets through");
            eq(list[0].value, "Pit window opens in 2 laps"); eq(list[0].extra, "Strategy"); eq(list[0].time_to_hide, 12000); eq(list[0].priority, undefined);
            eq(list[1].value, "P3  -  gap +1.2  -  fuel for 3 laps"); eq(list[1].extra, undefined, "no label at all");
            eq(banner.textContent, "Tyres are up to temperature", "so it was said on the app's own panel");
            eq(got.fits(got.summary), true); eq(got.fits(new Array(200).join("x")), false);
            eq(got.tell("", {}), false, "a call that is wrong answers false and throws nothing");
        });

        // a player who lets everything through gets the low one as well
        withPanel("UINotificationPriorityType_Low", function (shown) {
            const banner = document.createElement("div");

            run(S.advanced, { banner: banner }, []);
            eq(shown().length, 3); eq(shown()[1].priority, "UINotificationPriorityType_Low"); eq(banner.textContent, "");
        });
    });

    H.finish([]);
}());
