"use strict";

const lib = require("../_lib");

function send(response, status, body) {
  lib.sendJson(response, status, body);
}

module.exports = async function (request, response) {
  if (request.method !== "GET") {
    send(response, 405, { error: "This endpoint is read-only. Update your name and colour in PlayFab." });
    return;
  }

  try {
    const session = lib.readSession(request);
    if (!session) {
      send(response, 401, { error: "Sign in with Meta to play MONKEY EARTH." });
      return;
    }

    const profile = await lib.loadProfile(session);
    if (!profile || !profile.linked || !profile.account || !profile.account.playFabId) {
      send(response, 403, {
        error: "This Meta account is not linked to a MONKEY EARTH player yet. Open MONKEY EARTH on your Quest once, then try again."
      });
      return;
    }

    // Check bans directly. A ban lookup failure must fail closed.
    const bansResult = await lib.playfab("Admin/GetUserBans", {
      PlayFabId: profile.account.playFabId
    });
    const bans = Array.isArray(bansResult.BanData) ? bansResult.BanData : [];
    const activeBan = bans.find(function (ban) { return ban && ban.Active === true; });
    if (activeBan) {
      send(response, 403, {
        code: "PLAYER_BANNED",
        error: "This PlayFab account is banned." +
          (activeBan.Reason ? " Reason: " + String(activeBan.Reason) : "") +
          (activeBan.Expires ? " Expires: " + String(activeBan.Expires) : " This ban is permanent.")
      });
      return;
    }

    response.setHeader("Cache-Control", "no-store");
    send(response, 200, profile);
  } catch (error) {
    send(response, (error && error.status) || 500, {
      error: (error && error.message) || "Account verification failed."
    });
  }
};
