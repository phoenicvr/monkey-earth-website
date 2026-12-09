"use strict";

// Sends the browser to the Meta sign in page. Meta sends the user back to the
// registered SSO URI (the account page) with a code in the URL fragment.

const lib = require("../../_lib");

module.exports = async function (request, response) {
  try {
    const url = lib.metaAuthorizeUrl(lib.originOf(request));
    response.statusCode = 302;
    response.setHeader("Location", url);
    response.setHeader("Cache-Control", "no-store");
    response.end();
  } catch (error) {
    lib.sendError(response, error);
  }
};
