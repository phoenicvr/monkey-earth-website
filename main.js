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
(function () {
  "use strict";

  var timer = document.querySelector("[data-countdown]");
  if (!timer) return;

  var bar = timer.closest(".countdown");
  var label = bar ? bar.querySelector(".countdown-label") : null;
  var target = new Date("2026-12-11T10:00:00-07:00").getTime();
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
