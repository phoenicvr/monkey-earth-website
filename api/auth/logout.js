"use strict";

// Forgets the signed in Meta user on this browser. Nothing is changed in
// PlayFab or on the Meta account.

const lib = require("../_lib");

module.exports = async function (request, response) {
  if (request.method !== "POST") {
    lib.sendJson(response, 405, { error: "Use POST." });
    return;
  }

  response.setHeader("Set-Cookie", lib.clearSessionCookie(lib.isSecure(request)));
  lib.sendJson(response, 200, { signedIn: false });
};
