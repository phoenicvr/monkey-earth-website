// MONKEY EARTH — small site script: header state, mobile menu, scroll reveal.
(function () {
  "use strict";

  var header = document.getElementById("site-header");
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("site-nav");

  function closeNav() {
    if (!header) return;
    header.classList.remove("nav-open");
    if (toggle) {
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Open menu");
    }
  }

  if (header) {
    var onScroll = function () {
      header.classList.toggle("is-scrolled", window.scrollY > 8);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  if (toggle && nav && header) {
    toggle.addEventListener("click", function () {
      var open = header.classList.toggle("nav-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });

    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) closeNav();
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeNav();
    });
  }

  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  var items = document.querySelectorAll(".reveal");
  if (!items.length) return;

  if (!("IntersectionObserver" in window)) {
    items.forEach(function (el) { el.classList.add("is-visible"); });
    return;
  }

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });

  items.forEach(function (el) { observer.observe(el); });
})();

// Countdown to the Meta submission: December 11, 2026, 10:00 AM at UTC-7.
// REVIEW_STATUS is the single switch for the banner on every page:
//   "pending"  = yellow, counting down to COUNTDOWN_TARGET (default)
//   "approved" = green, stopped, label "Approved: Getting Released.."
//   "denied"   = red, stopped, label "Denied: Getting Re-Submitted.."
//   "released" = green, stopped, label "Released: Out now on Meta Quest",
//                and the Meta store buttons become visible again
// Muse's email watcher flips only REVIEW_STATUS when Meta's review
// email arrives. When Zaven says the game is re-submitted, Muse sets
// REVIEW_STATUS back to "pending" and COUNTDOWN_TARGET to 1.6 days
// after that moment. The Meta store buttons ("Play in VR", "Play on
// Meta Quest", "See it on Meta") stay hidden until "released".
var REVIEW_STATUS = "pending";
var COUNTDOWN_TARGET = "2026-12-11T10:00:00-07:00";

// Hide the Meta store buttons until the game is released.
(function () {
  "use strict";
  if (REVIEW_STATUS === "released") return;
  document.querySelectorAll('a[href*="/experiences/monkey-earth/"]').forEach(function (el) {
    el.style.display = "none";
  });
})();

(function () {
  "use strict";

  var timer = document.querySelector("[data-countdown]");
  if (!timer) return;

  var bar = timer.closest(".countdown");
  var label = bar ? bar.querySelector(".countdown-label") : null;
  var target = new Date(COUNTDOWN_TARGET).getTime();
  var fields = {
    days: timer.querySelector('[data-cd="days"]'),
    hours: timer.querySelector('[data-cd="hours"]'),
    minutes: timer.querySelector('[data-cd="minutes"]'),
    seconds: timer.querySelector('[data-cd="seconds"]')
  };

  function pad(value) {
    return value < 10 ? "0" + value : String(value);
  }

  function set(name, value) {
    if (fields[name]) fields[name].textContent = pad(value);
  }

  // Decided states: coloured banner, timer stopped at zero, no counting.
  if (REVIEW_STATUS === "approved" || REVIEW_STATUS === "denied" || REVIEW_STATUS === "released") {
    var decidedLabel = REVIEW_STATUS === "approved"
      ? "Approved: Getting Released.."
      : REVIEW_STATUS === "denied"
        ? "Denied: Getting Re-Submitted.."
        : "Released: Out now on Meta Quest";
    if (label) label.textContent = decidedLabel;
    if (bar) {
      bar.classList.add(REVIEW_STATUS === "denied" ? "is-red" : "is-green");
      bar.setAttribute("aria-label", "Submission status: " + decidedLabel + " Open the status page.");
    }
    ["days", "hours", "minutes", "seconds"].forEach(function (name) { set(name, 0); });
    return;
  }

  function tick() {
    var left = target - Date.now();

    if (left <= 0) {
      ["days", "hours", "minutes", "seconds"].forEach(function (name) { set(name, 0); });
      if (label) label.textContent = "Submitted to Meta";
      if (bar) bar.classList.add("is-done");
      clearInterval(handle);
      return;
    }

    var total = Math.floor(left / 1000);
    set("days", Math.floor(total / 86400));
    set("hours", Math.floor((total % 86400) / 3600));
    set("minutes", Math.floor((total % 3600) / 60));
    set("seconds", total % 60);
  }

  tick();
  var handle = setInterval(tick, 1000);
})();
