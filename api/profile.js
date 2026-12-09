"use strict";

// Fresh read only profile for the signed in Meta user.

const lib = require("./_lib");

module.exports = async function (request, response) {
  if (request.method !== "GET") {
    lib.sendJson(response, 405, { error: "Use GET." });
    return;
  }

  const session = lib.readSession(request);
  if (!session) {
    lib.sendJson(response, 401, {
      signedIn: false,
      message: "Sign in with Meta to see your player data."
    });
    return;
  }

  try {
    const profile = await lib.loadProfile(session);
    lib.sendJson(response, 200, profile);
  } catch (error) {
    lib.sendError(response, error);
  }
};
