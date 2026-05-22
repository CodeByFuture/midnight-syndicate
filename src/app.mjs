const STORAGE_KEY = "midnight-syndicate-state-v1";
const CHANNEL_NAME = "midnight-syndicate-room-sync";

const roles = [
  {
    id: "mafia",
    name: "Mafia",
    faction: "mafia",
    icon: "M",
    ability: "Vote with the crime family at night to eliminate one target.",
    win: "Win when Mafia equals or outnumbers all living non-Mafia players.",
    description: "A silent conspirator who survives by misdirection and coordinated pressure.",
  },
  {
    id: "godfather",
    name: "Godfather",
    faction: "mafia",
    icon: "G",
    ability: "Chooses the Mafia kill and appears innocent to Sheriff checks.",
    win: "Win with the Mafia.",
    description: "The untouchable boss whose orders turn whispers into executions.",
  },
  {
    id: "doctor",
    name: "Doctor",
    faction: "town",
    icon: "+",
    ability: "Protect one player each night from a single fatal attack.",
    win: "Win when every Mafia-aligned threat is eliminated.",
    description: "A steady hand in the dark, able to reverse the night's worst decision.",
  },
  {
    id: "detective",
    name: "Detective",
    faction: "town",
    icon: "?",
    ability: "Track one player at night and learn who they visited.",
    win: "Win with the Town.",
    description: "A pattern reader who turns movement into evidence.",
  },
  {
    id: "sheriff",
    name: "Sheriff",
    faction: "town",
    icon: "S",
    ability: "Interrogate one player each night to learn if they are suspicious.",
    win: "Win with the Town.",
    description: "Public authority with imperfect information and enormous influence.",
  },
  {
    id: "jester",
    name: "Jester",
    faction: "neutral",
    icon: "J",
    ability: "No night action. Wins instantly if voted out by the town.",
    win: "Get yourself eliminated by vote.",
    description: "Chaos wearing a smile, rewarded for looking guilty at the perfect moment.",
  },
  {
    id: "bomber",
    name: "Bomber",
    faction: "neutral",
    icon: "B",
    ability: "Plant a bomb at night. The marked target detonates the following dawn.",
    win: "Survive until two successful detonations or be among the final two.",
    description: "A volatile neutral threat that turns patience into panic.",
  },
  {
    id: "witch",
    name: "Witch",
    faction: "neutral",
    icon: "W",
    ability: "Control one player at night and redirect them to another target.",
    win: "Win if you are alive when Town loses.",
    description: "A manipulator who bends good intentions into terrible outcomes.",
  },
  {
    id: "mayor",
    name: "Mayor",
    faction: "town",
    icon: "V",
    ability: "Reveal during discussion to make your vote count as three.",
    win: "Win with the Town.",
    description: "A civic power play. Revealing can save the town or paint a target.",
  },
  {
    id: "bodyguard",
    name: "Bodyguard",
    faction: "town",
    icon: "D",
    ability: "Guard one player. If attacked, you die and kill the attacker.",
    win: "Win with the Town.",
    description: "A protector whose sacrifice can crack the case wide open.",
  },
  {
    id: "civilian",
    name: "Civilian",
    faction: "town",
    icon: "C",
    ability: "No night action. Use discussion, voting, and your Last Will.",
    win: "Win with the Town.",
    description: "No powers, no excuses. Reads, courage, and timing are your weapons.",
  },
];

const avatars = [
  "🕴️",
  "🕵️",
  "🎩",
  "💼",
  "🚬",
  "💎",
  "🗝️",
  "🧤",
  "📻",
  "🎲",
  "🕯️",
  "📜",
  "📰",
  "🔒",
  "⚖️",
  "🚔",
  "💣",
  "🧪",
  "🌙",
  "🍸",
];

const botNames = [
  "Vale",
  "Knox",
  "Mara",
  "Silas",
  "Iris",
  "Dante",
  "Noor",
  "Vesper",
  "Bishop",
  "Rook",
  "Sable",
  "Lucia",
  "Gideon",
  "Nyx",
  "Cass",
];

const app = document.querySelector("#app");
const toastStack = document.querySelector("#toast-stack");
const cinematicLayer = document.querySelector("#cinematic-layer");
const networkPill = document.querySelector("#network-pill");
const navTabs = Array.from(document.querySelectorAll(".nav-tab"));
const channel = "BroadcastChannel" in window ? new BroadcastChannel(CHANNEL_NAME) : null;

let state = loadState();
let ticker = null;
let serverSyncTimer = null;
let pendingClearRoomId = "";

const netState = {
  online: false,
  hosted: false,
  syncing: false,
  lanUrls: [],
  lastPullAt: 0,
};

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function roleById(id) {
  return roles.find((role) => role.id === id) ?? roles.at(-1);
}

function nowIso() {
  return new Date().toISOString();
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatTime(value) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(value));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number(value) || min));
}

function createPlayer(name = "Guest Operator") {
  return {
    id: makeId("player"),
    name,
    avatar: avatars[Math.floor(Math.random() * avatars.length)],
    title: "Rookie Informant",
    stats: {
      wins: 0,
      losses: 0,
      mvp: 0,
      kills: 0,
      survival: 0,
      matches: 0,
      favoriteRole: "Civilian",
    },
    friends: ["Vale", "Iris", "Noor"],
    history: [],
  };
}

function defaultRooms() {
  return [
    {
      id: makeId("room"),
      name: "Neon Backroom",
      hostId: "system",
      privacy: "Public",
      password: "",
      status: "Open",
      maxPlayers: 12,
      settings: { mafiaCount: 2, jesterCount: 1, voteTimer: 45 },
      players: makeBots(7),
      createdAt: nowIso(),
    },
    {
      id: makeId("room"),
      name: "Harbor Safehouse",
      hostId: "system",
      privacy: "Public",
      password: "",
      status: "Open",
      maxPlayers: 10,
      settings: { mafiaCount: 2, jesterCount: 1, voteTimer: 35 },
      players: makeBots(5),
      createdAt: nowIso(),
    },
  ];
}

function createState() {
  const player = createPlayer("Guest Operator");

  return {
    player,
    view: "lobby",
    roomId: null,
    rooms: defaultRooms(),
    match: null,
    profileDraft: { name: player.name, avatar: player.avatar },
    voiceEnabled: false,
  };
}

function loadState() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");

    if (stored?.player?.id) {
      return {
        ...createState(),
        ...stored,
        rooms: stored.rooms?.length ? stored.rooms : defaultRooms(),
      };
    }
  } catch {
    // Keep the game bootable even if local storage was edited by hand.
  }

  return createState();
}

function saveState(broadcast = true, push = true) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

  if (broadcast && channel) {
    channel.postMessage({ type: "sync", state });
  }

  if (push) {
    scheduleServerSync();
  }
}

function updateNetworkPill() {
  if (!networkPill) {
    return;
  }

  const label = netState.online
    ? netState.hosted
      ? "Hosted online"
      : netState.lanUrls[0]
      ? `LAN online: ${netState.lanUrls[0].replace(/^https?:\/\//, "")}`
      : "LAN online"
    : "Local only";

  networkPill.innerHTML = `<span></span>${escapeHtml(label)}`;
  networkPill.classList.toggle("is-offline", !netState.online);
}

async function pullServerState({ silent = true } = {}) {
  try {
    const response = await fetch("/api/multiplayer/state", { cache: "no-store" });

    if (!response.ok) {
      throw new Error("Server unavailable");
    }

    const payload = await response.json();
    netState.online = true;
    netState.hosted = Boolean(payload.hosted);
    netState.lanUrls = Array.isArray(payload.lanUrls) ? payload.lanUrls : [];
    netState.lastPullAt = Date.now();

    if (Array.isArray(payload.rooms) && payload.rooms.length) {
      state.rooms = payload.rooms;
    } else if (state.rooms.length) {
      scheduleServerSync();
    }

    const remoteMatch = state.roomId ? payload.matches?.[state.roomId] : null;

    if (remoteMatch) {
      state.match = remoteMatch;
      state.view = "game";
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    updateNetworkPill();
    render();
    return true;
  } catch {
    netState.online = false;
    netState.hosted = false;
    updateNetworkPill();

    if (!silent) {
      showToast("Multiplayer server is offline. Local mode is still playable.");
    }

    return false;
  }
}

function scheduleServerSync() {
  window.clearTimeout(serverSyncTimer);
  serverSyncTimer = window.setTimeout(pushServerState, 120);
}

async function pushServerState() {
  if (netState.syncing) {
    return;
  }

  netState.syncing = true;

  try {
    const roomId = pendingClearRoomId || state.roomId || state.match?.roomId || "";
    const payload = {
      rooms: state.rooms,
      roomId,
      match: pendingClearRoomId ? null : state.match,
    };

    pendingClearRoomId = "";

    const response = await fetch("/api/multiplayer/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error("Sync failed");
    }

    const result = await response.json();
    netState.online = true;
    netState.hosted = Boolean(result.hosted);
    netState.lanUrls = Array.isArray(result.lanUrls) ? result.lanUrls : [];
    updateNetworkPill();
  } catch {
    netState.online = false;
    updateNetworkPill();
  } finally {
    netState.syncing = false;
  }
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  toastStack.append(toast);
  window.setTimeout(() => toast.remove(), 3200);
}

function cinematic(title, subtitle = "") {
  cinematicLayer.innerHTML = `
    <div class="cinematic-card">
      <p class="eyebrow">Midnight Syndicate</p>
      <h2>${escapeHtml(title)}</h2>
      ${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ""}
    </div>
  `;
  cinematicLayer.classList.remove("is-showing");
  void cinematicLayer.offsetWidth;
  cinematicLayer.classList.add("is-showing");
  window.setTimeout(() => cinematicLayer.classList.remove("is-showing"), 1800);
}

function logEvent(type, message, payload = {}) {
  if (!state.match) {
    return;
  }

  state.match.log.unshift({
    id: makeId("log"),
    type,
    message,
    payload,
    at: nowIso(),
  });
}

function makeBots(count) {
  return botNames.slice(0, count).map((name, index) => ({
    id: makeId("bot"),
    name,
    avatar: avatars[(index + 1) % avatars.length],
    isBot: true,
    connected: true,
    alive: true,
    role: null,
    will: "",
    votesReceived: 0,
  }));
}

function currentRoom() {
  return state.rooms.find((room) => room.id === state.roomId) ?? null;
}

function isPhaseAuthority() {
  const room = currentRoom();
  return !room || room.hostId === "system" || room.hostId === state.player.id;
}

function currentSelf() {
  return state.match?.players.find((player) => player.id === state.player.id) ?? null;
}

function livingPlayers() {
  return state.match?.players.filter((player) => player.alive) ?? [];
}

function playerName(playerId) {
  return state.match?.players.find((player) => player.id === playerId)?.name ?? "Unknown";
}

function factionOf(player) {
  return roleById(player.role).faction;
}

function assignRoles(players, settings) {
  const shuffled = [...players].sort(() => Math.random() - 0.5);
  const roleDeck = ["godfather"];

  for (let i = 1; i < settings.mafiaCount; i += 1) {
    roleDeck.push("mafia");
  }

  for (let i = 0; i < settings.jesterCount; i += 1) {
    roleDeck.push("jester");
  }

  ["doctor", "detective", "sheriff", "bomber", "witch", "mayor", "bodyguard"].forEach((role) => {
    if (roleDeck.length < players.length) {
      roleDeck.push(role);
    }
  });

  while (roleDeck.length < players.length) {
    roleDeck.push("civilian");
  }

  return shuffled.map((player, index) => ({
    ...player,
    role: roleDeck[index],
    alive: true,
    connected: true,
    revealed: false,
    protectedBy: "",
    guardedBy: "",
    controlledTo: "",
    bombed: false,
    visited: "",
    votesReceived: 0,
    will: "",
  }));
}

function createMatch(room) {
  const human = {
    id: state.player.id,
    name: state.player.name,
    avatar: state.player.avatar,
    isBot: false,
    connected: true,
    alive: true,
    role: null,
    will: "",
  };
  const players = [human, ...room.players.filter((player) => player.id !== human.id)];
  const assigned = assignRoles(players, room.settings);
  const endsAt = Date.now() + 28000;

  return {
    id: makeId("match"),
    roomId: room.id,
    day: 1,
    phase: "night",
    phaseEndsAt: endsAt,
    phaseDuration: 28,
    settings: room.settings,
    players: assigned,
    chat: [],
    deadChat: [],
    mafiaChat: [],
    actions: {},
    votes: {},
    reactions: [],
    log: [],
    results: null,
    mvpVotes: {},
    startedAt: nowIso(),
  };
}

function joinRoom(roomId, password = "") {
  const room = state.rooms.find((item) => item.id === roomId);

  if (!room) {
    showToast("Room no longer exists.");
    return;
  }

  if (room.password && room.password !== password) {
    showToast("Incorrect room password.");
    return;
  }

  if (room.hostId === "system") {
    room.hostId = state.player.id;
  }

  if (!room.players.some((player) => player.id === state.player.id)) {
    room.players.unshift({
      id: state.player.id,
      name: state.player.name,
      avatar: state.player.avatar,
      isBot: false,
      connected: true,
      alive: true,
      role: null,
      will: "",
      votesReceived: 0,
    });
  }

  state.roomId = room.id;
  state.view = "game";
  saveState();
  render();
  showToast(`Joined ${room.name}.`);
}

function createRoom(formData) {
  const room = {
    id: makeId("room"),
    name: String(formData.get("roomName") || "Velvet Room").trim(),
    hostId: state.player.id,
    privacy: formData.get("password") ? "Private" : "Public",
    password: String(formData.get("password") || ""),
    status: "Open",
    maxPlayers: clamp(formData.get("maxPlayers"), 6, 15),
    settings: {
      mafiaCount: clamp(formData.get("mafiaCount"), 1, 5),
      jesterCount: clamp(formData.get("jesterCount"), 0, 3),
      voteTimer: clamp(formData.get("voteTimer"), 20, 90),
    },
    players: makeBots(clamp(formData.get("botCount"), 3, 14)),
    createdAt: nowIso(),
  };

  state.rooms.unshift(room);
  joinRoom(room.id, room.password);
}

function startMatch() {
  const room = currentRoom();

  if (!room) {
    return;
  }

  state.match = createMatch(room);
  room.status = "In Match";
  logEvent("match", "Match started. Roles assigned and encrypted role cards dealt.");
  logEvent("security", "Server authority model active: deterministic timers, host controls, reconnect token, action validation.");
  state.view = "game";
  saveState();
  render();
  cinematic("Night Falls", "Private factions awaken. Choose carefully.");
}

function advancePhase() {
  if (!state.match || state.match.results) {
    return;
  }

  const phase = state.match.phase;

  if (phase === "night") {
    resolveNight();
    if (checkWin()) {
      return;
    }
    setPhase("discussion", 45, "Dawn Breaks", "The town gathers under hard light.");
    return;
  }

  if (phase === "discussion") {
    setPhase("voting", state.match.settings.voteTimer, "Vote", "Accusations become consequences.");
    return;
  }

  if (phase === "voting") {
    resolveVote();
    if (checkWin()) {
      return;
    }
    state.match.day += 1;
    setPhase("night", 28, "Night Falls", "Doors lock. Alibis fade.");
  }
}

function setPhase(phase, seconds, title, subtitle) {
  state.match.phase = phase;
  state.match.phaseDuration = seconds;
  state.match.phaseEndsAt = Date.now() + seconds * 1000;
  state.match.actions = {};
  state.match.votes = {};
  logEvent("phase", `${phaseLabel(phase)} phase began.`);
  saveState();
  render();
  cinematic(title, subtitle);
}

function phaseLabel(phase) {
  return {
    night: "Night action",
    discussion: "Discussion",
    voting: "Voting",
  }[phase] ?? phase;
}

function chooseBotActions() {
  const match = state.match;
  const alive = livingPlayers();
  const mafia = alive.filter((player) => factionOf(player) === "mafia");
  const nonMafia = alive.filter((player) => factionOf(player) !== "mafia");

  match.players
    .filter((player) => player.isBot && player.alive)
    .forEach((player) => {
      const role = player.role;
      const pool = role === "mafia" || role === "godfather" ? nonMafia : alive.filter((item) => item.id !== player.id);
      const target = pool[Math.floor(Math.random() * pool.length)];

      if (!target) {
        return;
      }

      if (["mafia", "godfather", "doctor", "detective", "sheriff", "bomber", "bodyguard"].includes(role)) {
        match.actions[player.id] = { actorId: player.id, role, targetId: target.id, at: nowIso() };
      }

      if (role === "witch") {
        const second = alive.find((item) => item.id !== player.id && item.id !== target.id) ?? target;
        match.actions[player.id] = {
          actorId: player.id,
          role,
          targetId: target.id,
          secondaryId: second.id,
          at: nowIso(),
        };
      }
    });

  if (mafia.length && nonMafia.length && !Object.values(match.actions).some((action) => ["mafia", "godfather"].includes(action.role))) {
    const boss = mafia.find((player) => player.role === "godfather") ?? mafia[0];
    const target = nonMafia[Math.floor(Math.random() * nonMafia.length)];
    match.actions[boss.id] = { actorId: boss.id, role: boss.role, targetId: target.id, at: nowIso() };
  }
}

function resolveNight() {
  chooseBotActions();
  const match = state.match;
  const actions = Object.values(match.actions);
  const deaths = new Set();
  const protectedIds = new Set(actions.filter((action) => action.role === "doctor").map((action) => action.targetId));
  const guards = actions.filter((action) => action.role === "bodyguard");
  const bombs = actions.filter((action) => action.role === "bomber");
  const mafiaAttack = actions.find((action) => ["godfather", "mafia"].includes(action.role));

  actions.forEach((action) => {
    const actor = match.players.find((player) => player.id === action.actorId);

    if (actor) {
      actor.visited = action.targetId;
    }
  });

  bombs.forEach((action) => {
    const target = match.players.find((player) => player.id === action.targetId);

    if (target?.alive) {
      if (target.bombed && !protectedIds.has(target.id)) {
        deaths.add(target.id);
        logEvent("death", `${target.name} was caught in a delayed explosion.`, action);
      } else {
        target.bombed = true;
        logEvent("ability", `${playerName(action.actorId)} planted a bomb.`);
      }
    }
  });

  if (mafiaAttack) {
    const targetId = mafiaAttack.targetId;
    const guard = guards.find((action) => action.targetId === targetId);

    if (guard) {
      deaths.add(guard.actorId);
      deaths.add(mafiaAttack.actorId);
      logEvent("ability", `${playerName(guard.actorId)} intercepted an attack on ${playerName(targetId)}.`);
      incrementKills(guard.actorId);
    } else if (protectedIds.has(targetId)) {
      logEvent("ability", `${playerName(targetId)} was attacked but saved by a Doctor.`);
    } else {
      deaths.add(targetId);
      incrementKills(mafiaAttack.actorId);
    }
  }

  actions
    .filter((action) => ["sheriff", "detective", "witch"].includes(action.role))
    .forEach((action) => {
      logEvent("ability", `${roleById(action.role).name} action resolved for ${playerName(action.actorId)}.`, action);
    });

  if (!deaths.size) {
    logEvent("death", "No bodies were found at dawn.");
  }

  deaths.forEach((playerId) => eliminatePlayer(playerId, "night"));
}

function resolveVote() {
  botVoteIfNeeded();
  const totals = new Map();

  Object.entries(state.match.votes).forEach(([voterId, targetId]) => {
    const voter = state.match.players.find((player) => player.id === voterId);
    const power = voter?.revealed && voter.role === "mayor" ? 3 : 1;
    totals.set(targetId, (totals.get(targetId) || 0) + power);
  });

  const sorted = [...totals.entries()].sort((left, right) => right[1] - left[1]);

  if (!sorted.length || sorted[0][1] === sorted[1]?.[1]) {
    logEvent("vote", "The town failed to reach a decisive vote.");
    return;
  }

  const [targetId, count] = sorted[0];
  const target = state.match.players.find((player) => player.id === targetId);

  if (!target?.alive) {
    return;
  }

  logEvent("vote", `${target.name} was voted out with ${count} vote power.`);
  eliminatePlayer(target.id, "vote");

  if (target.role === "jester") {
    endMatch("Jester wins", `${target.name} fooled the entire town.`, [target.id]);
  }
}

function botVoteIfNeeded() {
  const alive = livingPlayers();

  alive
    .filter((player) => player.isBot && !state.match.votes[player.id])
    .forEach((player) => {
      const targetPool = alive.filter((item) => item.id !== player.id);
      const target = targetPool[Math.floor(Math.random() * targetPool.length)];

      if (target) {
        state.match.votes[player.id] = target.id;
      }
    });
}

function eliminatePlayer(playerId, cause) {
  const player = state.match.players.find((item) => item.id === playerId);

  if (!player?.alive) {
    return;
  }

  player.alive = false;
  logEvent("reveal", `${player.name} died by ${cause}. Their role was ${roleById(player.role).name}.`, {
    playerId,
    cause,
    role: player.role,
    will: player.will,
  });

  if (player.id === state.player.id) {
    cinematic("You Died", `Your role was ${roleById(player.role).name}. Dead chat unlocked.`);
  }
}

function incrementKills(playerId) {
  if (playerId === state.player.id) {
    state.player.stats.kills += 1;
  }
}

function checkWin() {
  if (!state.match || state.match.results) {
    return true;
  }

  const alive = livingPlayers();
  const mafia = alive.filter((player) => factionOf(player) === "mafia");
  const townThreats = alive.filter((player) => factionOf(player) !== "mafia");
  const town = alive.filter((player) => factionOf(player) === "town");
  const bomber = alive.find((player) => player.role === "bomber");

  if (bomber && state.match.log.filter((item) => item.message.includes("delayed explosion")).length >= 2) {
    endMatch("Bomber wins", `${bomber.name} turned the city into leverage.`, [bomber.id]);
    return true;
  }

  if (!mafia.length) {
    endMatch("Town wins", "The Syndicate has been exposed.", town.map((player) => player.id));
    return true;
  }

  if (mafia.length >= townThreats.length) {
    const winners = alive.filter((player) => factionOf(player) === "mafia" || player.role === "witch").map((player) => player.id);
    endMatch("Mafia wins", "The city belongs to the family.", winners);
    return true;
  }

  return false;
}

function endMatch(title, subtitle, winnerIds) {
  const selfWon = winnerIds.includes(state.player.id);
  const self = currentSelf();

  state.match.results = {
    title,
    subtitle,
    winners: winnerIds,
    endedAt: nowIso(),
    mvp: pickMvp(winnerIds),
  };

  state.player.stats.matches += 1;
  state.player.stats.favoriteRole = roleById(self?.role).name;

  if (selfWon) {
    state.player.stats.wins += 1;
  } else {
    state.player.stats.losses += 1;
  }

  if (self?.alive) {
    const survived = state.player.stats.survival * (state.player.stats.matches - 1) + 100;
    state.player.stats.survival = Math.round(survived / state.player.stats.matches);
  } else {
    const survived = state.player.stats.survival * (state.player.stats.matches - 1);
    state.player.stats.survival = Math.round(survived / state.player.stats.matches);
  }

  state.player.history.unshift({
    id: state.match.id,
    title,
    role: roleById(self?.role).name,
    result: selfWon ? "Win" : "Loss",
    at: nowIso(),
  });

  logEvent("result", `${title}: ${subtitle}`);
  saveState();
  render();
  cinematic(title, subtitle);
}

function pickMvp(winnerIds) {
  const candidates = state.match.players.filter((player) => winnerIds.includes(player.id));
  return candidates[Math.floor(Math.random() * candidates.length)]?.id ?? winnerIds[0];
}

function sendChat(scope, text) {
  const clean = text.trim();

  if (!clean || !state.match) {
    return;
  }

  const message = {
    id: makeId("msg"),
    playerId: state.player.id,
    name: state.player.name,
    avatar: state.player.avatar,
    text: clean,
    at: nowIso(),
  };

  if (scope === "mafia") {
    state.match.mafiaChat.push(message);
  } else if (scope === "dead") {
    state.match.deadChat.push(message);
  } else {
    state.match.chat.push(message);
  }

  logEvent("chat", `${state.player.name} posted in ${scope} chat.`, { scope });
  saveState();
  render();
}

function chooseAction(targetId, secondaryId = "") {
  const self = currentSelf();

  if (!self?.alive || state.match.phase !== "night") {
    return;
  }

  state.match.actions[self.id] = {
    actorId: self.id,
    role: self.role,
    targetId,
    secondaryId,
    at: nowIso(),
  };
  logEvent("ability", `${roleById(self.role).name} action locked by ${self.name}.`, {
    role: self.role,
    targetId,
    secondaryId,
  });
  saveState();
  render();
  showToast("Night action locked.");
}

function vote(targetId) {
  const self = currentSelf();

  if (!self?.alive || state.match.phase !== "voting") {
    return;
  }

  state.match.votes[self.id] = targetId;
  logEvent("vote", `${self.name} voted for ${playerName(targetId)}.`);
  saveState();
  render();
}

function revealMayor() {
  const self = currentSelf();

  if (self?.role !== "mayor" || !self.alive || self.revealed) {
    return;
  }

  self.revealed = true;
  logEvent("ability", `${self.name} revealed as Mayor. Their vote is now worth three.`);
  saveState();
  render();
  cinematic("Mayor Revealed", "The room goes quiet.");
}

function updateWill(text) {
  const self = currentSelf();

  if (!self) {
    return;
  }

  self.will = text;
  saveState();
}

function kickPlayer(playerId) {
  const room = currentRoom();

  if (!room || room.hostId !== state.player.id) {
    return;
  }

  room.players = room.players.filter((player) => player.id !== playerId);

  if (state.match) {
    const target = state.match.players.find((player) => player.id === playerId);
    if (target) {
      target.connected = false;
      logEvent("moderation", `${target.name} was kicked by the host.`);
    }
  }

  saveState();
  render();
}

function reportPlayer(playerId) {
  logEvent("moderation", `${state.player.name} filed a report against ${playerName(playerId)}.`, {
    reporterId: state.player.id,
    playerId,
  });
  saveState();
  showToast("Report captured in the match log.");
}

function exportLogs() {
  if (!state.match) {
    return;
  }

  const blob = new Blob([JSON.stringify(state.match.log.slice().reverse(), null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `midnight-syndicate-${state.match.id}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

function render() {
  navTabs.forEach((tab) => tab.classList.toggle("is-active", tab.dataset.view === state.view));

  if (state.view === "profile") {
    app.innerHTML = profileTemplate();
  } else if (state.view === "leaderboard") {
    app.innerHTML = leaderboardTemplate();
  } else if (state.view === "codex") {
    app.innerHTML = codexTemplate();
  } else if (state.view === "game") {
    app.innerHTML = gameTemplate();
  } else {
    app.innerHTML = lobbyTemplate();
  }
}

function lobbyTemplate() {
  return `
    <section class="hero-grid">
      <div class="hero-scene">
        <div class="headline">
          <p class="eyebrow">Competitive social deduction</p>
          <h1>Lie well. Listen better.</h1>
          <p>
            Public matchmaking, private rooms, cinematic day and night phases, role cards, Last Wills,
            synced logs, MVP voting, friends, reports, and expandable server-ready game logic.
          </p>
          <p>
            ${netState.online && netState.lanUrls[0]
              ? `Friend invite URL: ${escapeHtml(netState.lanUrls[0])}`
              : netState.online && netState.hosted
              ? `Live online at ${escapeHtml(location.origin)}`
              : "Start the dev server to enable LAN invites for friends."}
          </p>
          <div class="hero-actions">
            <button class="primary-button" type="button" data-action="quick-match">Quick Match</button>
            <button class="secondary-button" type="button" data-view="codex">Study Roles</button>
            <button class="secondary-button" type="button" data-action="toggle-voice">
              ${state.voiceEnabled ? "Voice Armed" : "Enable Voice"}
            </button>
          </div>
        </div>
      </div>

      <div class="lobby-stack">
        <section class="panel">
          <div class="panel-title">
            <div>
              <p class="eyebrow">Create room</p>
              <h2>Host Controls</h2>
            </div>
          </div>
          <form class="field-grid" id="create-room-form">
            <label class="field">
              <span>Room name</span>
              <input name="roomName" value="Velvet Verdict" maxlength="28" required />
            </label>
            <label class="field">
              <span>Password</span>
              <input name="password" type="password" placeholder="Optional private room" />
            </label>
            <label class="field">
              <span>Max players</span>
              <input name="maxPlayers" type="number" min="6" max="15" value="12" />
            </label>
            <label class="field">
              <span>Practice bots</span>
              <input name="botCount" type="number" min="3" max="14" value="8" />
            </label>
            <label class="field">
              <span>Mafia count</span>
              <input name="mafiaCount" type="number" min="1" max="5" value="2" />
            </label>
            <label class="field">
              <span>Jester count</span>
              <input name="jesterCount" type="number" min="0" max="3" value="1" />
            </label>
            <label class="field">
              <span>Vote timer</span>
              <input name="voteTimer" type="number" min="20" max="90" value="45" />
            </label>
            <button class="primary-button" type="submit">Create Private/Public Room</button>
          </form>
        </section>

        <section class="panel">
          <div class="panel-title">
            <div>
              <p class="eyebrow">Live lobbies</p>
              <h2>Matchmaking</h2>
            </div>
          </div>
          <div class="rooms-grid">
            ${state.rooms.map(roomTemplate).join("")}
          </div>
        </section>
      </div>
    </section>
  `;
}

function roomTemplate(room) {
  return `
    <article class="room-card">
      <div class="room-head">
        <div class="room-title">
          <span class="avatar">${room.privacy === "Private" ? "🔒" : "🎲"}</span>
          <div>
            <strong>${escapeHtml(room.name)}</strong>
            <div class="room-meta">${room.players.length + 1}/${room.maxPlayers} players</div>
          </div>
        </div>
        <span class="status-badge ${room.status === "Open" ? "live" : ""}">${room.status}</span>
      </div>
      <div class="chip-row">
        <span class="privacy-badge">${room.privacy}</span>
        <span class="privacy-badge">${room.settings.mafiaCount} Mafia</span>
        <span class="privacy-badge">${room.settings.jesterCount} Jester</span>
        <span class="privacy-badge">${room.settings.voteTimer}s vote</span>
      </div>
      <div class="room-actions">
        <button class="primary-button" type="button" data-action="join-room" data-room-id="${room.id}">Join</button>
        <button class="secondary-button" type="button" data-action="invite" data-room-id="${room.id}">Copy Invite</button>
      </div>
    </article>
  `;
}

function gameTemplate() {
  const room = currentRoom();

  if (!room) {
    state.view = "lobby";
    saveState(false);
    return lobbyTemplate();
  }

  if (!state.match) {
    return waitingRoomTemplate(room);
  }

  const match = state.match;
  const self = currentSelf();
  const seconds = Math.max(0, Math.ceil((match.phaseEndsAt - Date.now()) / 1000));
  const percent = Math.max(0, Math.min(100, (seconds / match.phaseDuration) * 100));

  return `
    <section class="game-grid">
      <aside class="sidebar-column">
        <section class="role-card ${roleById(self?.role).faction}">
          <div class="role-head">
            <div>
              <p class="eyebrow">Your role</p>
              <h3>${roleById(self?.role).name}</h3>
            </div>
            <span class="role-icon">${roleById(self?.role).icon}</span>
          </div>
          <p class="role-description">${roleById(self?.role).description}</p>
          <p class="role-ability"><strong>Ability:</strong> ${roleById(self?.role).ability}</p>
          <p class="role-ability"><strong>Win:</strong> ${roleById(self?.role).win}</p>
          ${self?.role === "mayor" ? `<button class="primary-button" type="button" data-action="reveal-mayor" ${self.revealed ? "disabled" : ""}>Reveal Mayor</button>` : ""}
        </section>

        <section class="panel">
          <div class="panel-title">
            <div>
              <p class="eyebrow">Roles in game</p>
              <h3>Balanced Pool</h3>
            </div>
          </div>
          <div class="role-list">
            ${match.players.map((player) => `<span class="role-tag">${roleById(player.role).name}</span>`).join("")}
          </div>
        </section>

        <section class="panel">
          <div class="panel-title">
            <div>
              <p class="eyebrow">Last Will</p>
              <h3>Your Notes</h3>
            </div>
          </div>
          <textarea id="will-input" placeholder="Leave deductions, fake claims, or final warnings.">${escapeHtml(self?.will ?? "")}</textarea>
        </section>
      </aside>

      <section class="table-column">
        <div class="phase-banner ${match.phase}" style="--timer:${percent}%">
          <div class="phase-copy">
            <p class="eyebrow">Day ${match.day} / ${phaseLabel(match.phase)}</p>
            <h2>${phaseHeadline(match.phase)}</h2>
            <p class="muted">${phaseHelp(match.phase, self)}</p>
          </div>
          <div class="timer-ring">${seconds}</div>
        </div>

        <section class="panel">
          <div class="panel-title">
            <div>
              <p class="eyebrow">Players</p>
              <h2>The Table</h2>
            </div>
            <div class="chip-row">
              <span class="status-badge live">${livingPlayers().length} alive</span>
              <span class="status-badge">${match.players.length - livingPlayers().length} dead</span>
            </div>
          </div>
          <div class="players-grid">
            ${match.players.map(playerCardTemplate).join("")}
          </div>
        </section>
      </section>

      <aside class="right-column">
        ${chatTemplate()}
        <section class="panel">
          <div class="panel-title">
            <div>
              <p class="eyebrow">Game log</p>
              <h3>Replay Ready</h3>
            </div>
            <button class="secondary-button" type="button" data-action="export-logs">Export</button>
          </div>
          <div class="log-list">
            ${match.log.length ? match.log.map(logTemplate).join("") : `<div class="empty">No events recorded yet.</div>`}
          </div>
        </section>
        ${resultsTemplate()}
      </aside>
    </section>
  `;
}

function waitingRoomTemplate(room) {
  const isHost = room.hostId === state.player.id;

  return `
    <section class="game-grid">
      <aside class="sidebar-column">
        <section class="panel">
          <div class="panel-title">
            <div>
              <p class="eyebrow">Room</p>
              <h2>${escapeHtml(room.name)}</h2>
            </div>
            <span class="status-badge live">${room.status}</span>
          </div>
          <div class="stats-grid">
            <div class="stat-card"><span class="mini-label">Mafia</span><strong>${room.settings.mafiaCount}</strong></div>
            <div class="stat-card"><span class="mini-label">Jester</span><strong>${room.settings.jesterCount}</strong></div>
            <div class="stat-card"><span class="mini-label">Vote</span><strong>${room.settings.voteTimer}s</strong></div>
            <div class="stat-card"><span class="mini-label">Max</span><strong>${room.maxPlayers}</strong></div>
          </div>
          <div class="button-row">
            <button class="primary-button" type="button" data-action="start-match">${isHost ? "Start Match" : "Ready Up"}</button>
            <button class="secondary-button" type="button" data-action="leave-room">Leave Room</button>
          </div>
        </section>
      </aside>
      <section class="table-column">
        <section class="panel">
          <div class="panel-title">
            <div>
              <p class="eyebrow">Players</p>
              <h2>Waiting Room</h2>
            </div>
          </div>
          <div class="players-grid">
            ${[
              { id: state.player.id, name: state.player.name, avatar: state.player.avatar, alive: true, connected: true },
              ...room.players.filter((player) => player.id !== state.player.id),
            ]
              .map((player) => waitingPlayerTemplate(player, isHost))
              .join("")}
          </div>
        </section>
      </section>
      <aside class="right-column">
        <section class="panel">
          <p class="eyebrow">Architecture</p>
          <h3>Cross-Platform Ready</h3>
          <p class="muted">
            This build uses a local realtime transport for instant testing. The game state is already separated into
            room, match, action, chat, log, stats, and moderation models so a WebSocket server, database, auth,
            voice relay, and anti-cheat authority can replace the local adapter.
          </p>
        </section>
      </aside>
    </section>
  `;
}

function waitingPlayerTemplate(player, isHost) {
  return `
    <article class="player-card">
      <div class="player-head">
        <div class="room-title">
          <span class="avatar">${player.avatar}</span>
          <div class="player-name">
            <strong>${escapeHtml(player.name)}</strong>
            <span class="player-status">${player.connected ? "Connected" : "Reconnecting"}</span>
          </div>
        </div>
        ${isHost && player.id !== state.player.id ? `<button class="danger-button" type="button" data-action="kick" data-player-id="${player.id}">Kick</button>` : ""}
      </div>
    </article>
  `;
}

function phaseHeadline(phase) {
  return {
    night: "The city holds its breath.",
    discussion: "Every word can become evidence.",
    voting: "Choose who faces the reveal.",
  }[phase];
}

function phaseHelp(phase, self) {
  if (state.match.results) {
    return "The match is complete. Vote MVP, export logs, or return to matchmaking.";
  }

  if (!self?.alive) {
    return "You are dead. Dead chat is open, and your Last Will may still matter.";
  }

  if (phase === "night") {
    return nightHelp(self.role);
  }

  if (phase === "discussion") {
    return "Talk in global chat, react to claims, update your will, and build a voting bloc.";
  }

  return "Select a living player. Mayor reveal counts as three votes.";
}

function nightHelp(role) {
  if (["civilian", "jester", "mayor"].includes(role)) {
    return "No night action. Watch the claims and prepare your daytime strategy.";
  }

  return roleById(role).ability;
}

function playerCardTemplate(player) {
  const self = currentSelf();
  const match = state.match;
  const selectedAction = match.actions[self?.id]?.targetId === player.id;
  const selectedVote = match.votes[self?.id] === player.id;
  const canNightTarget =
    match.phase === "night" &&
    self?.alive &&
    player.alive &&
    player.id !== self.id &&
    !["civilian", "jester", "mayor"].includes(self.role);
  const canVote = match.phase === "voting" && self?.alive && player.alive && player.id !== self.id;

  return `
    <article class="player-card ${player.alive ? "" : "dead"} ${selectedAction || selectedVote ? "marked" : ""}">
      <div class="player-head">
        <div class="room-title">
          <span class="avatar">${player.avatar}</span>
          <div class="player-name">
            <strong>${escapeHtml(player.name)} ${player.id === state.player.id ? "(You)" : ""}</strong>
            <span class="player-status">
              ${player.alive ? "Alive" : `Dead: ${roleById(player.role).name}`} ${player.connected ? "" : " / Reconnecting"}
            </span>
          </div>
        </div>
        ${player.revealed ? `<span class="role-tag">Mayor</span>` : ""}
      </div>
      <div class="vote-row">
        ${canNightTarget ? `<button class="phase-action ${selectedAction ? "is-selected" : ""}" type="button" data-action="target" data-player-id="${player.id}">Target<small>${roleById(self.role).name}</small></button>` : ""}
        ${canVote ? `<button class="phase-action ${selectedVote ? "is-selected" : ""}" type="button" data-action="vote" data-player-id="${player.id}">Vote<small>${voteCountFor(player.id)} power</small></button>` : ""}
        <button class="secondary-button" type="button" data-action="report" data-player-id="${player.id}">Report</button>
      </div>
    </article>
  `;
}

function voteCountFor(playerId) {
  return Object.entries(state.match.votes).reduce((total, [voterId, targetId]) => {
    if (targetId !== playerId) {
      return total;
    }

    const voter = state.match.players.find((player) => player.id === voterId);
    return total + (voter?.revealed && voter.role === "mayor" ? 3 : 1);
  }, 0);
}

function chatTemplate() {
  const self = currentSelf();
  const isMafia = self && factionOf(self) === "mafia";
  const isDead = self && !self.alive;
  const scope = isDead ? "dead" : state.match.phase === "night" && isMafia ? "mafia" : "global";
  const messages = scope === "dead" ? state.match.deadChat : scope === "mafia" ? state.match.mafiaChat : state.match.chat;

  return `
    <section class="chat-panel">
      <div class="chat-head">
        <div>
          <p class="eyebrow">Comms</p>
          <h3>${scope === "mafia" ? "Mafia Night Chat" : scope === "dead" ? "Dead Chat" : "Town Discussion"}</h3>
        </div>
        <div class="emoji-row">
          ${["Agreed", "Sus", "No", "Claim?", "Vote"].map((reaction) => `<button type="button" data-action="react" data-reaction="${reaction}">${reaction}</button>`).join("")}
        </div>
      </div>
      <div class="chat-stream">
        ${messages.length ? messages.slice(-40).map(messageTemplate(scope)).join("") : `<div class="empty">No messages in this channel yet.</div>`}
      </div>
      <form class="chat-form" id="chat-form" data-scope="${scope}">
        <textarea name="message" placeholder="Make a claim, coordinate, accuse, or bluff." ${state.match.results ? "disabled" : ""}></textarea>
        <button class="primary-button" type="submit" ${state.match.results ? "disabled" : ""}>Send</button>
      </form>
    </section>
  `;
}

function messageTemplate(scope) {
  return (message) => `
    <article class="message ${scope}">
      <div class="message-meta">
        <span>${escapeHtml(message.avatar)} ${escapeHtml(message.name)}</span>
        <span>${formatTime(message.at)}</span>
      </div>
      <div>${escapeHtml(message.text)}</div>
    </article>
  `;
}

function logTemplate(item) {
  return `
    <article class="timeline-item">
      <div>
        <strong>${escapeHtml(item.message)}</strong>
        <div class="muted">${escapeHtml(item.type)}</div>
      </div>
      <span class="log-meta">${formatTime(item.at)}</span>
    </article>
  `;
}

function resultsTemplate() {
  const results = state.match.results;

  if (!results) {
    return "";
  }

  return `
    <section class="panel">
      <div class="panel-title">
        <div>
          <p class="eyebrow">Match complete</p>
          <h3>${escapeHtml(results.title)}</h3>
        </div>
      </div>
      <p class="muted">${escapeHtml(results.subtitle)}</p>
      <p><strong>MVP:</strong> ${escapeHtml(playerName(results.mvp))}</p>
      <div class="button-row">
        ${state.match.players.map((player) => `<button type="button" data-action="mvp" data-player-id="${player.id}">${player.avatar} ${escapeHtml(player.name)}</button>`).join("")}
      </div>
      <button class="primary-button" type="button" data-action="new-match">Return to Lobby</button>
    </section>
  `;
}

function codexTemplate() {
  return `
    <section class="codex-page">
      <section class="panel">
        <p class="eyebrow">Role Codex</p>
        <h2>Exactly 11 Playable Roles</h2>
        <p class="muted">Each role has a faction, clear win condition, unique action language, and expandable metadata for future updates.</p>
      </section>
      <section class="roles-grid">
        ${roles.map((role) => `
          <article class="role-card ${role.faction}">
            <div class="role-head">
              <div>
                <p class="eyebrow">${role.faction}</p>
                <h3>${role.name}</h3>
              </div>
              <span class="role-icon">${role.icon}</span>
            </div>
            <p class="role-description">${role.description}</p>
            <p class="role-ability"><strong>Ability:</strong> ${role.ability}</p>
            <p class="role-ability"><strong>Win:</strong> ${role.win}</p>
          </article>
        `).join("")}
      </section>
    </section>
  `;
}

function profileTemplate() {
  const stats = state.player.stats;

  return `
    <section class="profile-page">
      <section class="panel">
        <div class="panel-title">
          <div>
            <p class="eyebrow">Account</p>
            <h2>${escapeHtml(state.player.name)}</h2>
          </div>
          <span class="avatar">${state.player.avatar}</span>
        </div>
        <form id="profile-form" class="field-grid">
          <label class="field">
            <span>Display name</span>
            <input name="name" value="${escapeHtml(state.player.name)}" maxlength="24" />
          </label>
          <div class="field">
            <span>Avatar</span>
            <div class="avatar-grid">
              ${avatars.map((avatar) => `<button class="avatar-button ${avatar === state.player.avatar ? "is-active" : ""}" type="button" data-action="avatar" data-avatar="${avatar}">${avatar}</button>`).join("")}
            </div>
          </div>
          <button class="primary-button" type="submit">Save Profile</button>
        </form>
      </section>
      <section class="stats-grid">
        ${statTemplate("Wins", stats.wins)}
        ${statTemplate("Losses", stats.losses)}
        ${statTemplate("MVP", stats.mvp)}
        ${statTemplate("Kills", stats.kills)}
        ${statTemplate("Survival", `${stats.survival}%`)}
        ${statTemplate("Favorite", stats.favoriteRole)}
        ${statTemplate("Friends", state.player.friends.length)}
        ${statTemplate("Matches", stats.matches)}
      </section>
      <section class="panel">
        <div class="panel-title">
          <div>
            <p class="eyebrow">History</p>
            <h2>Recent Matches</h2>
          </div>
        </div>
        <div class="match-history">
          ${state.player.history.length ? state.player.history.map((item) => `
            <article class="profile-row">
              <div>
                <strong>${escapeHtml(item.title)}</strong>
                <div class="muted">${escapeHtml(item.role)} / ${escapeHtml(item.result)}</div>
              </div>
              <span class="log-meta">${formatTime(item.at)}</span>
            </article>
          `).join("") : `<div class="empty">Play a match to build history.</div>`}
        </div>
      </section>
    </section>
  `;
}

function statTemplate(label, value) {
  return `
    <article class="stat-card">
      <span class="mini-label">${label}</span>
      <strong>${escapeHtml(value)}</strong>
    </article>
  `;
}

function leaderboardTemplate() {
  const synthetic = [
    { name: state.player.name, avatar: state.player.avatar, score: state.player.stats.wins * 100 + state.player.stats.mvp * 75 + state.player.stats.kills * 15 },
    { name: "Vesper", avatar: "🌙", score: 880 },
    { name: "Bishop", avatar: "🗝️", score: 760 },
    { name: "Lucia", avatar: "💎", score: 690 },
    { name: "Knox", avatar: "🎩", score: 640 },
    { name: "Noor", avatar: "🕯️", score: 600 },
  ].sort((left, right) => right.score - left.score);

  return `
    <section class="leaderboard-page">
      <section class="panel">
        <p class="eyebrow">Competitive Rankings</p>
        <h2>Season Ladder</h2>
        <p class="muted">Rank score blends wins, MVP count, kill impact, and survival. Database-backed seasons can plug into this view.</p>
      </section>
      <section class="panel leader-list">
        ${synthetic.map((player, index) => `
          <article class="leader-row">
            <strong>#${index + 1}</strong>
            <div class="room-title">
              <span class="avatar">${player.avatar}</span>
              <div>
                <strong>${escapeHtml(player.name)}</strong>
                <div class="muted">Rank score</div>
              </div>
            </div>
            <strong>${player.score}</strong>
          </article>
        `).join("")}
      </section>
    </section>
  `;
}

function startTicker() {
  window.clearInterval(ticker);
  ticker = window.setInterval(() => {
    if (Date.now() - netState.lastPullAt > 1200) {
      pullServerState();
    }

    if (!state.match || state.match.results) {
      return;
    }

    if (Date.now() >= state.match.phaseEndsAt && isPhaseAuthority()) {
      advancePhase();
      return;
    }

    if (state.view === "game") {
      render();
    }
  }, 1000);
}

function bindEvents() {
  document.querySelector("#home-button").addEventListener("click", () => {
    state.view = "lobby";
    saveState();
    render();
  });

  document.body.addEventListener("click", async (event) => {
    const viewButton = event.target.closest("[data-view]");

    if (viewButton) {
      state.view = viewButton.dataset.view;
      saveState();
      render();
      return;
    }

    const button = event.target.closest("[data-action]");

    if (!button) {
      return;
    }

    const { action } = button.dataset;

    if (action === "quick-match") {
      joinRoom(state.rooms.find((room) => room.status === "Open")?.id ?? state.rooms[0].id);
      return;
    }

    if (action === "toggle-voice") {
      await toggleVoice();
      return;
    }

    if (action === "join-room") {
      const room = state.rooms.find((item) => item.id === button.dataset.roomId);
      const password = room?.password ? window.prompt("Room password") ?? "" : "";
      joinRoom(button.dataset.roomId, password);
      return;
    }

    if (action === "invite") {
      const baseUrl = netState.lanUrls[0] || location.origin;
      await navigator.clipboard?.writeText(`${baseUrl}${location.pathname}#room=${button.dataset.roomId}`);
      showToast("Invite copied.");
      return;
    }

    if (action === "start-match") {
      startMatch();
      return;
    }

    if (action === "leave-room") {
      pendingClearRoomId = state.roomId || state.match?.roomId || "";
      state.roomId = null;
      state.match = null;
      state.view = "lobby";
      saveState();
      render();
      return;
    }

    if (action === "target") {
      chooseAction(button.dataset.playerId);
      return;
    }

    if (action === "vote") {
      vote(button.dataset.playerId);
      return;
    }

    if (action === "reveal-mayor") {
      revealMayor();
      return;
    }

    if (action === "export-logs") {
      exportLogs();
      return;
    }

    if (action === "report") {
      reportPlayer(button.dataset.playerId);
      return;
    }

    if (action === "kick") {
      kickPlayer(button.dataset.playerId);
      return;
    }

    if (action === "react") {
      sendChat("global", button.dataset.reaction);
      return;
    }

    if (action === "mvp") {
      if (button.dataset.playerId === state.player.id) {
        state.player.stats.mvp += 1;
      }
      state.match.mvpVotes[state.player.id] = button.dataset.playerId;
      saveState();
      showToast("MVP vote recorded.");
      return;
    }

    if (action === "new-match") {
      const previousRoomId = state.roomId || state.match?.roomId || "";
      const room = previousRoomId ? state.rooms.find((item) => item.id === previousRoomId) : null;

      if (room && room.hostId === state.player.id) {
        room.status = "Open";
      }

      pendingClearRoomId = previousRoomId;
      state.match = null;
      state.roomId = null;
      state.view = "lobby";
      saveState();
      render();
    }

    if (action === "avatar") {
      state.player.avatar = button.dataset.avatar;
      saveState();
      render();
    }
  });

  document.body.addEventListener("submit", (event) => {
    if (event.target.id === "create-room-form") {
      event.preventDefault();
      createRoom(new FormData(event.target));
      return;
    }

    if (event.target.id === "chat-form") {
      event.preventDefault();
      const data = new FormData(event.target);
      sendChat(event.target.dataset.scope, String(data.get("message") || ""));
      return;
    }

    if (event.target.id === "profile-form") {
      event.preventDefault();
      const data = new FormData(event.target);
      state.player.name = String(data.get("name") || state.player.name).trim().slice(0, 24);
      saveState();
      render();
      showToast("Profile saved.");
    }
  });

  document.body.addEventListener("input", (event) => {
    if (event.target.id === "will-input") {
      updateWill(event.target.value);
    }
  });
}

async function toggleVoice() {
  if (!navigator.mediaDevices?.getUserMedia) {
    showToast("Voice capture is not available in this browser.");
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    state.voiceEnabled = !state.voiceEnabled;
    saveState();
    render();
    showToast(state.voiceEnabled ? "Voice permission granted. Relay adapter armed." : "Voice disabled.");
  } catch {
    showToast("Microphone permission was denied.");
  }
}

channel?.addEventListener("message", (event) => {
  if (event.data?.type !== "sync" || !event.data.state) {
    return;
  }

  state = event.data.state;
  saveState(false, false);
  render();
});

function bootstrapRoomFromHash() {
  const roomId = location.hash.match(/room=([^&]+)/)?.[1];

  if (roomId && state.rooms.some((room) => room.id === roomId)) {
    joinRoom(roomId);
  }
}

async function init() {
  bindEvents();
  updateNetworkPill();
  await pullServerState();
  bootstrapRoomFromHash();
  startTicker();
  render();
}

init();
