"use strict";

const lib = require("../_lib");

function send(response, status, body) {
  lib.sendJson(response, status, body);
}

function activeBanFor(playFabId) {
  return lib.playfab("Admin/GetUserBans", { PlayFabId: playFabId }).then(function (result) {
    const bans = Array.isArray(result.BanData) ? result.BanData : [];
    return bans.find(function (ban) { return ban && ban.Active === true; }) || null;
  });
}

async function getAuthorizedProfile(request) {
  const session = lib.readSession(request);
  if (!session) {
    const error = new Error("Sign in with Meta to play MONKEY EARTH.");
    error.status = 401;
    throw error;
  }

  const profile = await lib.loadProfile(session);
  if (!profile || !profile.linked || !profile.account || !profile.account.playFabId) {
    const error = new Error("This Meta account is not linked to a MONKEY EARTH player yet. Open the game on your Quest once, then try again.");
    error.status = 403;
    throw error;
  }

  // Do not use the account page's optional/soft ban result for game access.
  const ban = await activeBanFor(profile.account.playFabId);
  if (ban) {
    const error = new Error("This PlayFab account is banned." + (ban.Reason ? " Reason: " + String(ban.Reason) : "") + (ban.Expires ? " Expires: " + String(ban.Expires) : " This ban is permanent."));
    error.status = 403;
    error.code = "PLAYER_BANNED";
    throw error;
  }

  return profile;
}

module.exports = async function (request, response) {
  if (request.method !== "GET" && request.method !== "POST") {
    send(response, 405, { error: "Use GET or POST." });
    return;
  }

  try {
    const profile = await getAuthorizedProfile(request);
    if (request.method === "GET") {
      send(response, 200, profile);
      return;
    }

    const body = lib.bodyOf(request);
    const playFabId = profile.account.playFabId;
    const updates = {};
    const result = {};

    if (Object.prototype.hasOwnProperty.call(body, "name")) {
      const name = String(body.name || "").trim();
      if (!/^[A-Za-z0-9 _-]{1,14}$/.test(name)) {
        send(response, 400, { error: "Player names must be 1–14 letters, numbers, spaces, underscores or hyphens." });
        return;
      }
      await lib.playfab("Admin/UpdateUserTitleDisplayName", {
        PlayFabId: playFabId,
        DisplayName: name
      });
      result.name = name;
    }

    if (Object.prototype.hasOwnProperty.call(body, "colour")) {
      const colour = String(body.colour || "").toLowerCase();
      if (!/^#[0-9a-f]{6}$/.test(colour)) {
        send(response, 400, { error: "Colour must be a six-digit hex value." });
        return;
      }
      updates.Player_Colour = JSON.stringify({
        r: parseInt(colour.slice(1, 3), 16) / 255,
        g: parseInt(colour.slice(3, 5), 16) / 255,
        b: parseInt(colour.slice(5, 7), 16) / 255,
        a: 1
      });
      await lib.playfab("Admin/UpdateUserReadOnlyData", {
        PlayFabId: playFabId,
        Data: updates,
        Permission: "Public"
      });
      result.colour = colour;
    }

    send(response, 200, { saved: true, ...result });
  } catch (error) {
    send(response, (error && error.status) || 500, {
      error: (error && error.message) || "Account verification failed.",
      code: error && error.code ? error.code : undefined
    });
  }
};
