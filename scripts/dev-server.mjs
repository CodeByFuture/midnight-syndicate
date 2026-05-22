import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { createApiHandler } from "../server/openai-backend.mjs";

const root = process.cwd();
const port = Number.parseInt(process.env.PORT ?? "3000", 10);
const apiHandler = await createApiHandler(root);
const multiplayerState = {
  rooms: [],
  matches: {},
  updatedAt: new Date().toISOString(),
};

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  response.end(JSON.stringify(payload));
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";

    request.on("data", (chunk) => {
      body += chunk;

      if (body.length > 2_000_000) {
        reject(new Error("Request body too large"));
        request.destroy();
      }
    });

    request.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(error);
      }
    });
  });
}

function getLanUrls() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((network) => network && network.family === "IPv4" && !network.internal)
    .map((network) => `http://${network.address}:${port}`);
}

async function handleMultiplayerApi(request, response, requestUrl) {
  if (requestUrl.pathname === "/api/multiplayer/state" && request.method === "GET") {
    sendJson(response, 200, {
      ...multiplayerState,
      lanUrls: getLanUrls(),
    });
    return true;
  }

  if (requestUrl.pathname === "/api/multiplayer/sync" && request.method === "POST") {
    const payload = await readJsonBody(request);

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
    sendJson(response, 200, {
      ...multiplayerState,
      lanUrls: getLanUrls(),
    });
    return true;
  }

  if (requestUrl.pathname.startsWith("/api/multiplayer/") && request.method === "OPTIONS") {
    sendJson(response, 204, {});
    return true;
  }

  return false;
}

const server = http.createServer(async (request, response) => {
  try {
    const requestUrl = new URL(request.url, `http://${request.headers.host}`);

    if (await handleMultiplayerApi(request, response, requestUrl)) {
      return;
    }

    if (await apiHandler(request, response, requestUrl)) {
      return;
    }

    const requestedPath =
      requestUrl.pathname === "/" ? "/index.html" : requestUrl.pathname;
    const filePath = path.normalize(
      path.join(root, decodeURIComponent(requestedPath))
    );

    if (!filePath.startsWith(root)) {
      response.writeHead(403);
      response.end("Forbidden");
      return;
    }

    const file = await readFile(filePath);
    const extension = path.extname(filePath);
    const contentType = contentTypes[extension] ?? "application/octet-stream";

    response.writeHead(200, { "Content-Type": contentType });
    response.end(file);
  } catch (error) {
    response.writeHead(error.code === "ENOENT" ? 404 : 500, {
      "Content-Type": "text/plain; charset=utf-8",
    });
    response.end(error.code === "ENOENT" ? "Not found" : "Server error");
  }
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${port} is already in use. Open http://localhost:${port} or run: set PORT=3001 && npm.cmd start`);
    process.exit(1);
  }

  throw error;
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Midnight Syndicate available at http://localhost:${port}`);
  getLanUrls().forEach((url) => console.log(`LAN invite URL: ${url}`));
});
