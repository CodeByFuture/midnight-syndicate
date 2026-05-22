const multiplayerState = globalThis.__midnightSyndicateState ?? {
  rooms: [],
  matches: {},
  updatedAt: new Date().toISOString(),
};

globalThis.__midnightSyndicateState = multiplayerState;

function setCors(response) {
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");
  response.setHeader("Cache-Control", "no-store");
}

export default function handler(request, response) {
  setCors(response);

  if (request.method === "OPTIONS") {
    response.status(204).end();
    return;
  }

  const route = String(request.query.route || "");

  if (request.method === "GET" && route === "state") {
    response.status(200).json({
      ...multiplayerState,
      lanUrls: [],
      hosted: true,
    });
    return;
  }

  if (request.method === "POST" && route === "sync") {
    const payload = typeof request.body === "object" && request.body ? request.body : {};

    if (Array.isArray(payload.rooms)) {
      multiplayerState.rooms = payload.rooms;
    }

    if (payload.roomId && Object.hasOwn(payload, "match")) {
      if (payload.match) {
        multiplayerState.matches[payload.roomId] = payload.match;
      } else {
        delete multiplayerState.matches[payload.roomId];
      }
    }

    multiplayerState.updatedAt = new Date().toISOString();
    response.status(200).json({
      ...multiplayerState,
      lanUrls: [],
      hosted: true,
    });
    return;
  }

  response.status(404).json({ error: "Not found" });
}
