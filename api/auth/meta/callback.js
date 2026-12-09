"use strict";

// Takes the fragment Meta sent to the account page, swaps it for the Meta user
// id, keeps that in a signed cookie, and answers with the player's read only
// profile.

const lib = require("../../_lib");

module.exports = async function (request, response) {
  if (request.method !== "POST") {
    lib.sendJson(response, 405, { error: "Use POST." });
    return;
  }

  try {
    const payload = lib.bodyOf(request).payload;
    const link = lib.parseSsoPayload(payload);

    // The code is required. The user id comes from the answer, or from /me.
    if (!link || !link.code) {
      lib.sendJson(response, 400, { error: "The Meta sign in answer could not be read. Please sign in again." });
      return;
    }

    const meta = await lib.exchangeMetaCode(link.code, link.orgScopedId);
    const session = { id: meta.id, alias: meta.alias };

    response.setHeader("Set-Cookie", lib.sessionCookie(session, lib.isSecure(request)));

    try {
      const profile = await lib.loadProfile(session);
      lib.sendJson(response, 200, profile);
    } catch (error) {
      // The sign in worked and the cookie is set. Only the game data is missing,
      // so the page can ask again without a new Meta sign in.
      console.error("[account] profile read after sign in failed:", error && error.message);
      lib.sendJson(response, 200, {
        signedIn: true,
        linked: false,
        reason: "profile_failed",
        message: "Meta signed you in, but the player data could not be read: " +
          ((error && error.message) || "no answer") + " Use Check again.",
        meta: meta
      });
    }
  } catch (error) {
    lib.sendError(response, error);
  }
};
