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

    if (!link || !link.code || !link.orgScopedId) {
      lib.sendJson(response, 400, { error: "The Meta sign in answer could not be read. Please sign in again." });
      return;
    }

    const meta = await lib.exchangeMetaCode(link.code, link.orgScopedId);
    const session = { id: meta.id, alias: meta.alias };

    response.setHeader("Set-Cookie", lib.sessionCookie(session, lib.isSecure(request)));

    const profile = await lib.loadProfile(session);
    lib.sendJson(response, 200, profile);
  } catch (error) {
    lib.sendError(response, error);
  }
};
