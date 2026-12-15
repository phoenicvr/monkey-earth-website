// MONKEY EARTH — account page: Meta sign in answer, session, read only profile.
(function () {
  "use strict";

  var statusBox = document.getElementById("account-status");
  var loginPanel = document.getElementById("account-login");
  var profilePanel = document.getElementById("account-profile");
  var unlinkedPanel = document.getElementById("account-unlinked");

  if (!statusBox || !loginPanel || !profilePanel || !unlinkedPanel) return;

  var el = {
    name: document.getElementById("profile-name"),
    meta: document.getElementById("profile-meta"),
    swatch: document.getElementById("profile-swatch"),
    playfab: document.getElementById("profile-playfab"),
    colour: document.getElementById("profile-colour"),
    role: document.getElementById("profile-role"),
    itemsCount: document.getElementById("profile-items-count"),
    created: document.getElementById("profile-created"),
    lastSeen: document.getElementById("profile-lastseen"),
    items: document.getElementById("profile-items"),
    itemsNote: document.getElementById("profile-items-note"),
    ban: document.getElementById("profile-ban"),
    banText: document.getElementById("profile-ban-text"),
    unlinkedText: document.getElementById("account-unlinked-text"),
    unlinkedMeta: document.getElementById("account-unlinked-meta")
  };

  var PANELS = [loginPanel, profilePanel, unlinkedPanel];

  function show(panel) {
    PANELS.forEach(function (item) {
      item.hidden = item !== panel;
    });
  }

  function busy(text) {
    statusBox.hidden = !text;
    statusBox.textContent = text || "";
  }

  function setText(node, text) {
    if (node) node.textContent = text;
  }

  function api(path, options) {
    var settings = Object.assign({
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" }
    }, options || {});

    return fetch(path, settings).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (body) {
        if (!response.ok) {
          var error = new Error((body && body.error) || (body && body.message) || "The server did not accept the request.");
          error.status = response.status;
          error.body = body;
          throw error;
        }
        return body;
      });
    });
  }

  function dateText(value) {
    if (!value) return "—";
    var date = new Date(value);
    if (isNaN(date.getTime())) return String(value);
    return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  function emptyText(value) {
    return value ? String(value) : "Not set";
  }

  function renderBan(profile) {
    if (!el.ban) return;

    if (!profile.banned) {
      el.ban.hidden = true;
      return;
    }

    var ban = profile.activeBan || {};
    var text = "This account is banned.";
    if (ban.expires) text = "This account is banned until " + dateText(ban.expires) + ".";
    else text = "This account is banned permanently.";
    if (ban.reason) text += " Reason: " + ban.reason;

    el.banText.textContent = text;
    el.ban.hidden = false;
  }

  function renderItems(profile) {
    if (!el.items) return;
    el.items.textContent = "";

    var items = profile.items || [];
    el.itemsNote.hidden = items.length > 0;

    items.forEach(function (item) {
      var row = document.createElement("li");
      row.className = "item-row";

      var count = document.createElement("span");
      count.className = "item-count";
      count.textContent = "x" + (item.count || 0);

      var name = document.createElement("span");
      name.className = "item-name";
      name.textContent = item.name;

      row.appendChild(count);
      row.appendChild(name);

      if (item.itemClass) {
        var kind = document.createElement("span");
        kind.className = "item-kind";
        kind.textContent = item.itemClass;
        row.appendChild(kind);
      }

      if (item.description) {
        var description = document.createElement("span");
        description.className = "item-desc";
        description.textContent = item.description;
        row.appendChild(description);
      }

      if (item.acquiredAt) {
        var acquired = document.createElement("span");
        acquired.className = "item-date";
        acquired.textContent = "Added " + dateText(item.acquiredAt);
        row.appendChild(acquired);
      }

      el.items.appendChild(row);
    });
  }

  function renderProfile(profile) {
    if (!profile || !profile.linked) {
      var meta = profile && profile.meta ? profile.meta : {};
      setText(el.unlinkedMeta, meta.id || "—");
      setText(el.unlinkedText, (profile && profile.message) ||
        "Start MONKEY EARTH on your Quest once, then come back to this page.");
      show(unlinkedPanel);
      return;
    }

    var account = profile.account || {};
    var colour = profile.colour;
    var meta = profile.meta || {};

    setText(el.name, account.name || "Unnamed player");
    setText(el.meta, "Meta ID " + (meta.id || "—") + (meta.alias ? " · " + meta.alias : ""));
    setText(el.playfab, account.playFabId || "—");
    setText(el.colour, colour ? colour.hex.toUpperCase() + "  (R " + colour.r + ", G " + colour.g + ", B " + colour.b + ")" : "Not set");
    setText(el.role, emptyText(account.role));
    setText(el.itemsCount, String((profile.items || []).length));
    setText(el.created, dateText(account.created));
    setText(el.lastSeen, dateText(account.lastLogin));

    if (el.swatch) {
      el.swatch.style.backgroundColor = colour ? colour.hex : "transparent";
      el.swatch.classList.toggle("is-empty", !colour);
    }

    renderBan(profile);
    renderItems(profile);
    show(profilePanel);
  }

  function renderError(error) {
    var message = (error && error.message) || "Something went wrong.";

    if (error && (error.status === 401 || error.status === 404)) {
      show(loginPanel);
      busy("");
      return;
    }

    // A copy of the site without the API (for example GitHub Pages).
    if (!error || error instanceof TypeError) {
      show(loginPanel);
      busy("Sign in needs the Vercel copy of this site. This copy is static.");
      return;
    }

    show(loginPanel);
    busy(message);
  }

  function returnToRequestedPage(profile) {
    var target = new URLSearchParams(window.location.search).get("return");
    try {
      if (!target) target = window.sessionStorage.getItem("me_return_after_meta");
    } catch (error) {}
    if (!target || !profile || !profile.signedIn || !profile.linked) return;
    // Only allow same-origin relative paths, never an external redirect.
    if (target.charAt(0) !== "/" || target.slice(0, 2) === "//") return;
    try { window.sessionStorage.removeItem("me_return_after_meta"); } catch (error) {}
    window.location.replace(target);
  }

  function loadProfile() {
    busy("Checking your Meta sign in…");

    api("/api/profile").then(function (profile) {
      busy("");
      renderProfile(profile);
      returnToRequestedPage(profile);
    }).catch(function (error) {
      busy("");
      renderError(error);
    });
  }

  // Meta sends the answer in the URL fragment: #<base64 JSON>.
  function submitSsoAnswer(payload) {
    busy("Signing you in with Meta…");

    api("/api/auth/meta/callback", {
      method: "POST",
      body: JSON.stringify({ payload: payload })
    }).then(function (profile) {
      // Drop the sign in code from the address bar.
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      }
      busy("");
      renderProfile(profile);
      returnToRequestedPage(profile);
    }).catch(function (error) {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, "", window.location.pathname);
      }
      busy("");
      renderError(error);
    });
  }

  function signOut() {
    busy("Signing out…");
    api("/api/auth/logout", { method: "POST" }).then(function () {
      busy("");
      show(loginPanel);
    }).catch(function (error) {
      busy("");
      renderError(error);
    });
  }

  var logout = document.getElementById("account-logout");
  if (logout) logout.addEventListener("click", signOut);

  var signout = document.getElementById("account-signout");
  if (signout) signout.addEventListener("click", signOut);

  var retry = document.getElementById("account-retry");
  if (retry) retry.addEventListener("click", loadProfile);

  // Preserve the game destination while Meta redirects back to /account.
  var requestedReturn = new URLSearchParams(window.location.search).get("return");
  if (requestedReturn && requestedReturn.charAt(0) === "/" && requestedReturn.slice(0, 2) !== "//") {
    try { window.sessionStorage.setItem("me_return_after_meta", requestedReturn); } catch (error) {}
  }

  var hash = window.location.hash || "";
  if (hash.length > 8) {
    submitSsoAnswer(hash.slice(1));
    return;
  }

  var params = new URLSearchParams(window.location.search);
  if (params.get("error")) {
    busy("Meta sign in did not finish. Please try again.");
  }

  loadProfile();
})();
