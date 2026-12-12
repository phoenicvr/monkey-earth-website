"use strict";

// Shared server helpers for the account pages.
//   Meta account linking .... https://auth.oculus.com/sso -> graph.oculus.com
//   PlayFab ................. Admin API with the title secret key
// The browser never sees the secret key or the Meta app secret.

const crypto = require("crypto");

const SESSION_COOKIE = "me_account";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

// PlayFab error codes that mean "no account holds this id yet".
const NO_ACCOUNT_CODES = [1001, 1322];

// Player Read-Only Data keys. The game writes them through CloudScript only.
const KEYS = {
  metaId: "MetaId",
  metaLoginPrefix: "meta_",
  legacyMetaIndexPrefix: "MetaId_",
  role: "Player_Role",
  inventory: "Player_Inventory",
  catalog: "Catalog",
  colours: ["Player_Colour", "Player_Color", "PlayerColor", "Colour"]
};

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw httpError(500, "The server is missing the " + name + " setting.");
  return value;
}

async function readJson(response) {
  try {
    return await response.json();
  } catch (error) {
    return null;
  }
}

// ---------------------------------------------------------------- PlayFab

// One Admin API call. PlayFab answers with code 200 on success and an error
// code (HTTP 4xx) on failure.
async function playfab(api, body) {
  const titleId = requireEnv("PLAYFAB_TITLE_ID");
  const secretKey = requireEnv("PLAYFAB_SECRET_KEY");

  const response = await fetch("https://" + titleId + ".playfabapi.com/" + api, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-SecretKey": secretKey
    },
    body: JSON.stringify(body || {})
  });

  const json = await readJson(response);
  if (!response.ok || !json || (json.code !== undefined && json.code !== 200)) {
    const message = (json && (json.errorMessage || json.error)) ||
      ("PlayFab " + api + " failed with HTTP " + response.status);
    const error = httpError(502, message);
    error.playfabCode = json && json.errorCode;
    throw error;
  }

  return json.data || {};
}

// A request whose failure must not stop the page (ban list, catalog, ...).
async function soft(promise) {
  try {
    return await promise;
  } catch (error) {
    console.warn("[account] optional request failed:", error && error.message);
    return null;
  }
}

// The game's CloudScript puts a Server Custom ID "meta_<meta id>" on the
// PlayFab account and writes the same id as Read-Only Data "MetaId". PlayFab
// keeps the id on the account, so the lookup needs no Title Data keys: a
// server login with the id answers with the PlayFab id.
async function loginPlayFabId(metaId) {
  try {
    const result = await playfab("Server/LoginWithServerCustomId", {
      ServerCustomId: KEYS.metaLoginPrefix + metaId,
      CreateAccount: false
    });
    return result && result.PlayFabId ? String(result.PlayFabId) : "";
  } catch (error) {
    // No account holds this Meta id yet. That is not a server failure.
    if (error && NO_ACCOUNT_CODES.indexOf(error.playfabCode) >= 0) return "";
    throw error;
  }
}

// A game build from before the login id wrote one Title Data key per Meta id:
// "MetaId_<meta id>" -> PlayFab id. Such a key still finds the account until
// the player starts the game once more. New links write no Title Data.
async function titleDataPlayFabId(metaId) {
  const key = KEYS.legacyMetaIndexPrefix + metaId;
  const result = await playfab("Admin/GetTitleData", { Keys: [key] });
  const value = result && result.Data ? result.Data[key] : "";
  return value ? String(value) : "";
}

async function findPlayFabId(metaId) {
  if (!metaId) return "";

  const login = await soft(loginPlayFabId(metaId));
  if (login) return login;

  return (await soft(titleDataPlayFabId(metaId))) || "";
}

// ---------------------------------------------------------------- Meta

// The login URL. The redirect URI must be registered in the Developer
// Dashboard (Team > SSO).
function metaAuthorizeUrl(origin) {
  const organizationId = requireEnv("META_ORGANIZATION_ID");
  const redirectUri = process.env.META_SSO_REDIRECT_URI || origin + "/account";

  const query = new URLSearchParams({
    redirect_uri: redirectUri,
    organization_id: organizationId
  });

  return "https://auth.oculus.com/sso/?" + query.toString();
}

// Meta sends the code and the org-scoped id back in the URL fragment as
// base64 JSON. The docs show a short number in front of the JSON, so every
// offset is tried until one decodes to an object with a code.
function parseSsoPayload(raw) {
  const text = String(raw || "").replace(/^#/, "").trim();
  if (!text) return null;

  const limit = Math.min(text.length, 64);
  for (let offset = 0; offset < limit; offset++) {
    const slice = text.slice(offset).replace(/-/g, "+").replace(/_/g, "/");
    const padded = slice + "=".repeat((4 - (slice.length % 4)) % 4);

    let value = null;
    try {
      value = JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
    } catch (error) {
      continue;
    }

    if (value && typeof value === "object" && value.code) {
      return {
        code: String(value.code),
        orgScopedId: String(value["org-scoped_id"] || value.org_scoped_id || ""),
        userId: String(value["user_id"] || value.userId || ""),
        appScopedId: String(value["app_scoped_id"] || value.app_scoped_id || ""),
        fields: Object.keys(value)
      };
    }
  }

  return null;
}

// The error text of a Meta answer, or an empty string.
function metaMessage(body) {
  if (!body) return "";
  if (body.error_description) return String(body.error_description);
  if (body.error && typeof body.error === "string") return body.error;
  if (body.error && body.error.message) return String(body.error.message);
  if (body.error && body.error.type) return String(body.error.type);
  return "";
}

// One token request to Meta. The user id is optional.
async function requestMetaToken(appToken, code, orgScopedId) {
  const query = new URLSearchParams({
    code: code,
    access_token: appToken
  });
  if (orgScopedId) query.set("org_scoped_id", orgScopedId);

  const response = await fetch("https://graph.oculus.com/sso_authorize_code?" + query.toString(), {
    method: "POST"
  });
  const body = await readJson(response);
  const accessToken = body ? (body.oauth_token || body.access_token || "") : "";

  return {
    accessToken: accessToken,
    message: metaMessage(body) || ("HTTP " + response.status)
  };
}

// The org-scoped id of a user, read with the app credentials.
// Meta needs the User ID feature from the Data Use Checkup for this call.
async function lookupOrgScopedId(appToken, userId) {
  if (!userId) return { id: "", error: "no user id" };

  try {
    const query = new URLSearchParams({ access_token: appToken, fields: "org_scoped_id" });
    const response = await fetch("https://graph.oculus.com/" + encodeURIComponent(userId) + "?" + query.toString());
    const body = await readJson(response);

    if (response.ok && body && body.org_scoped_id) return { id: String(body.org_scoped_id), error: "" };

    const reason = metaMessage(body) || ("HTTP " + response.status);
    console.warn("[account] org-scoped id lookup failed:", reason, JSON.stringify(body));
    return { id: "", error: reason };
  } catch (error) {
    console.warn("[account] org-scoped id lookup failed:", error && error.message);
    return { id: "", error: (error && error.message) || "no answer" };
  }
}

// The id and alias of the user behind an OAuth token. Both are optional.
async function readMetaMe(accessToken) {
  try {
    const query = new URLSearchParams({ access_token: accessToken, fields: "id,alias" });
    const response = await fetch("https://graph.oculus.com/me?" + query.toString());
    const me = await readJson(response);

    if (response.ok && me && !me.error) {
      return {
        id: me.id !== undefined && me.id !== null ? String(me.id) : "",
        alias: me.alias ? String(me.alias) : (me.name ? String(me.name) : "")
      };
    }

    console.warn("[account] Meta /me failed:",
      metaMessage(me) || ("HTTP " + response.status), JSON.stringify(me));
  } catch (error) {
    console.warn("[account] Meta /me failed:", error && error.message);
  }

  return { id: "", alias: "" };
}

// Code -> OAuth token -> the user's org-scoped id and alias.
//
// The org-scoped id is the id the game saves as MetaId, so it is the id that
// must come back here. Meta can refuse the id from the sign in answer, so each
// id in the answer is tried, then the org-scoped id of each of them.
async function exchangeMetaCode(code, ids) {
  const appId = requireEnv("META_APP_ID");
  const appSecret = requireEnv("META_APP_SECRET");
  const appToken = "OC|" + appId + "|" + appSecret;

  const list = (Array.isArray(ids) ? ids : [ids])
    .map(function (id) { return String(id || "").trim(); })
    .filter(Boolean);

  const tried = [];
  const reasons = [];

  let accessToken = "";
  let acceptedId = "";

  async function tryId(id) {
    if (!id || tried.indexOf(id) >= 0) return false;
    tried.push(id);

    const answer = await requestMetaToken(appToken, code, id);
    if (answer.accessToken) {
      accessToken = answer.accessToken;
      acceptedId = id;
      return true;
    }

    reasons.push(id + ": " + answer.message);
    return false;
  }

  // 1. Every id in the sign in answer: org-scoped, user, app-scoped.
  for (let i = 0; i < list.length && !accessToken; i++) {
    await tryId(list[i]);
  }

  // 2. The org-scoped id of each of those users, read with the app credentials.
  for (let i = 0; i < list.length && !accessToken; i++) {
    const lookup = await lookupOrgScopedId(appToken, list[i]);
    if (lookup.id) {
      await tryId(lookup.id);
    } else if (lookup.error) {
      reasons.push("user lookup " + list[i] + ": " + lookup.error);
    }
  }

  // 3. No id at all. Meta answers that the id is required, which is still a reason.
  if (!accessToken) {
    const last = await requestMetaToken(appToken, code, "");
    if (last.accessToken) accessToken = last.accessToken;
    else reasons.push("no id: " + last.message);
  }

  if (!accessToken) {
    const message = reasons.join("; ");
    console.error("[account] Meta token exchange failed:", message);
    throw httpError(502, "Meta did not accept the sign in code. (" + message + ")");
  }

  const me = await readMetaMe(accessToken);
  let id = acceptedId;

  // Without an id from the token step, the org-scoped id of /me is used.
  if (!id) {
    const lookup = await lookupOrgScopedId(appToken, me.id);
    id = lookup.id || me.id;
  }

  if (!id) {
    console.error("[account] Meta returned no user id.");
    throw httpError(502, "Meta returned no user id. Check META_APP_ID, META_APP_SECRET and META_ORGANIZATION_ID in Vercel.");
  }

  return { id: String(id), alias: me.alias };
}

// ---------------------------------------------------------------- session

function sessionSecret() {
  return requireEnv("ACCOUNT_SESSION_SECRET");
}

function signSession(data) {
  const body = Buffer.from(JSON.stringify(data)).toString("base64url");
  const mac = crypto.createHmac("sha256", sessionSecret()).update(body).digest("base64url");
  return body + "." + mac;
}

function verifySession(token) {
  const text = String(token || "");
  const dot = text.lastIndexOf(".");
  if (dot < 1) return null;

  const body = text.slice(0, dot);
  const mac = text.slice(dot + 1);
  const expected = crypto.createHmac("sha256", sessionSecret()).update(body).digest("base64url");

  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return data && data.id ? data : null;
  } catch (error) {
    return null;
  }
}

function readCookie(request, name) {
  const header = (request.headers && request.headers.cookie) || "";
  const parts = header.split(";");

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }

  return "";
}

function isSecure(request) {
  const proto = String((request.headers && request.headers["x-forwarded-proto"]) || "").split(",")[0];
  const host = String((request.headers && request.headers.host) || "");
  return proto === "https" || (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) && host.length > 0);
}

function sessionCookie(data, secure) {
  return SESSION_COOKIE + "=" + signSession(data) +
    "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + SESSION_MAX_AGE +
    (secure ? "; Secure" : "");
}

function clearSessionCookie(secure) {
  return SESSION_COOKIE + "=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" + (secure ? "; Secure" : "");
}

function readSession(request) {
  return verifySession(readCookie(request, SESSION_COOKIE));
}

// ---------------------------------------------------------------- profile

function recordValue(records, key) {
  const record = records ? records[key] : null;
  if (!record) return "";
  if (typeof record === "string") return record;
  return record.Value ? String(record.Value) : "";
}

function channel(value) {
  const number = Number(value);
  if (!isFinite(number)) return null;
  const scaled = number <= 1 ? number * 255 : number;
  return Math.max(0, Math.min(255, Math.round(scaled)));
}

function toHex(r, g, b) {
  return "#" + [r, g, b].map(function (part) {
    return part.toString(16).padStart(2, "0");
  }).join("");
}

// Colour is saved by the game as Unity JSON: {"r":1,"g":0.5,"b":0.2,"a":1}.
// Hex and "r,g,b" are accepted too.
function parseColour(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;

  let r = null;
  let g = null;
  let b = null;

  if (/^#?[0-9a-f]{6}$/i.test(text)) {
    const hex = text.replace("#", "");
    r = parseInt(hex.slice(0, 2), 16);
    g = parseInt(hex.slice(2, 4), 16);
    b = parseInt(hex.slice(4, 6), 16);
  } else {
    let value = null;
    try {
      value = JSON.parse(text);
    } catch (error) {
      value = null;
    }

    if (value && typeof value === "object") {
      r = channel(value.r);
      g = channel(value.g);
      b = channel(value.b);
    } else {
      const parts = text.split(",");
      if (parts.length >= 3) {
        r = channel(parts[0]);
        g = channel(parts[1]);
        b = channel(parts[2]);
      }
    }
  }

  if (r === null || g === null || b === null) return null;

  return { hex: toHex(r, g, b), r: r, g: g, b: b };
}

function buildItems(inventoryJson, titleData) {
  let inventory = null;
  try {
    inventory = JSON.parse(inventoryJson || "");
  } catch (error) {
    inventory = null;
  }

  let catalog = null;
  try {
    catalog = JSON.parse((titleData && titleData[KEYS.catalog]) || "");
  } catch (error) {
    catalog = null;
  }

  const byId = new Map();
  const definitions = catalog && Array.isArray(catalog.items) ? catalog.items : [];
  definitions.forEach(function (item) {
    if (item && item.id) byId.set(String(item.id).toLowerCase(), item);
  });

  const entries = inventory && Array.isArray(inventory.items) ? inventory.items : [];

  return entries
    .filter(function (entry) { return entry && entry.itemId; })
    .map(function (entry) {
      const definition = byId.get(String(entry.itemId).toLowerCase()) || {};
      return {
        id: String(entry.itemId),
        name: definition.displayName ? String(definition.displayName) : String(entry.itemId),
        description: definition.description ? String(definition.description) : "",
        itemClass: definition.itemClass ? String(definition.itemClass) : "",
        count: Number(entry.count) || 0,
        acquiredAt: entry.acquiredAt ? String(entry.acquiredAt) : ""
      };
    })
    .sort(function (a, b) { return a.name.localeCompare(b.name); });
}

function buildBans(banData) {
  const bans = Array.isArray(banData) ? banData : [];

  return bans.map(function (ban) {
    return {
      active: ban.Active === true,
      reason: ban.Reason ? String(ban.Reason) : "",
      created: ban.Created ? String(ban.Created) : "",
      expires: ban.Expires ? String(ban.Expires) : ""
    };
  }).sort(function (a, b) {
    return String(b.created).localeCompare(String(a.created));
  });
}

// Reads the account behind the signed in Meta user. Read only: no write
// call is made from the website.
async function loadProfile(session) {
  const meta = { id: String(session.id), alias: session.alias ? String(session.alias) : "" };
  const playFabId = await findPlayFabId(meta.id);

  if (!playFabId) {
    return {
      signedIn: true,
      linked: false,
      reason: "no_account",
      message: "No game account is linked to this Meta account yet. Start MONKEY EARTH on your Quest once, then sign in here again.",
      meta: meta
    };
  }

  const results = await Promise.all([
    soft(playfab("Admin/GetUserAccountInfo", { PlayFabId: playFabId })),
    soft(playfab("Admin/GetUserReadOnlyData", {
      PlayFabId: playFabId,
      Keys: [KEYS.metaId, KEYS.role, KEYS.inventory].concat(KEYS.colours)
    })),
    soft(playfab("Admin/GetUserBans", { PlayFabId: playFabId })),
    soft(playfab("Admin/GetTitleData", { Keys: [KEYS.catalog] }))
  ]);

  const info = results[0];
  const readOnly = results[1];
  const banResult = results[2];
  const catalogResult = results[3];

  const records = readOnly ? readOnly.Data : null;
  const dataMetaId = recordValue(records, KEYS.metaId);

  // The Read-Only MetaId is the source of truth. The login id on the account
  // alone is not enough to show an account.
  if (!dataMetaId || dataMetaId !== meta.id) {
    return {
      signedIn: true,
      linked: false,
      reason: "meta_id_missing",
      message: "The game has not saved this Meta account yet. Start MONKEY EARTH on your Quest once, then sign in here again.",
      meta: meta
    };
  }

  const user = info && info.UserInfo ? info.UserInfo : {};
  const titleInfo = user.TitleInfo || {};

  let colour = null;
  for (let i = 0; i < KEYS.colours.length && !colour; i++) {
    const raw = recordValue(records, KEYS.colours[i]);
    if (raw) colour = parseColour(raw);
  }

  const items = buildItems(recordValue(records, KEYS.inventory), catalogResult ? catalogResult.Data : null);
  const bans = buildBans(banResult ? banResult.BanData : null);
  const activeBan = bans.find(function (ban) { return ban.active; }) || null;

  return {
    signedIn: true,
    linked: true,
    meta: meta,
    account: {
      playFabId: playFabId,
      name: titleInfo.DisplayName ? String(titleInfo.DisplayName) : "",
      role: recordValue(records, KEYS.role),
      created: user.Created ? String(user.Created) : "",
      lastLogin: user.LastLogin ? String(user.LastLogin) : ""
    },
    colour: colour,
    banned: !!activeBan,
    activeBan: activeBan,
    bans: bans,
    items: items,
    itemCount: items.reduce(function (total, item) { return total + item.count; }, 0)
  };
}

// ---------------------------------------------------------------- handler

function sendJson(response, status, body) {
  response.status(status);
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.end(JSON.stringify(body));
}

function sendError(response, error) {
  const status = (error && error.status) || 500;
  const message = (error && error.message) || "Something went wrong.";
  if (status >= 500) console.error("[account]", message);
  sendJson(response, status, { error: message });
}

function bodyOf(request) {
  if (!request.body) return {};
  if (typeof request.body === "string") {
    try {
      return JSON.parse(request.body);
    } catch (error) {
      return {};
    }
  }
  return request.body;
}

function originOf(request) {
  const proto = String((request.headers && request.headers["x-forwarded-proto"]) || "https").split(",")[0];
  const host = String((request.headers && request.headers.host) || "");
  return proto + "://" + host;
}

module.exports = {
  KEYS: KEYS,
  playfab: playfab,
  findPlayFabId: findPlayFabId,
  metaAuthorizeUrl: metaAuthorizeUrl,
  parseSsoPayload: parseSsoPayload,
  exchangeMetaCode: exchangeMetaCode,
  signSession: signSession,
  verifySession: verifySession,
  sessionCookie: sessionCookie,
  clearSessionCookie: clearSessionCookie,
  readSession: readSession,
  isSecure: isSecure,
  loadProfile: loadProfile,
  sendJson: sendJson,
  sendError: sendError,
  bodyOf: bodyOf,
  originOf: originOf
};
