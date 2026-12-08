// Reports errors from a visitor's browser to the site's OWN server, which
// keeps them for the Blueprint hub (CONTRACT.md, "Erori din browser").
// Optional. Include it once, as early as possible, on every page:
//
//   <script src="/browser-reporter.js" defer></script>
//
// or paste the body into the front-end's entry file. Nothing is stored on the
// device and nothing identifies the visitor: the error text, the script and
// line it came from and the path of the page. At most three reports per page
// load; a failed report is dropped, never retried.
(function () {
  "use strict";
  var ENDPOINT = "/api/monitor/browser-error";
  var LIMIT = 3;
  var sent = 0;

  function report(message, source, line, column) {
    if (!message || sent >= LIMIT || typeof fetch !== "function") return;
    sent += 1;
    try {
      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        keepalive: true,
        body: JSON.stringify({
          message: String(message).slice(0, 300),
          source: source,
          line: line,
          column: column,
          path: window.location.pathname,
        }),
      }).catch(function () {});
    } catch (_error) {
      // Reporting must never break the page further.
    }
  }

  window.addEventListener("error", function (event) {
    // Failed images and scripts raise plain Events without a message.
    if (event && event.message)
      report(event.message, event.filename, event.lineno, event.colno);
  });
  window.addEventListener("unhandledrejection", function (event) {
    var reason = event && event.reason;
    var text =
      reason && reason.name && reason.message
        ? reason.name + ": " + reason.message
        : typeof reason === "string"
          ? reason
          : "Unhandled rejection";
    var found = /(https?:\/\/[^\s)]+?):(\d+):(\d+)/.exec((reason && reason.stack) || "");
    report(text, found && found[1], found && Number(found[2]), found && Number(found[3]));
  });
})();
