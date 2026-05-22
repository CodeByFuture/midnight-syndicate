import { deriveChatTitle, getLocalDateKey, makeId } from "./utils.mjs";

export const STORAGE_KEY = "orbit-chatbot-studio-state-v1";

export function defaultApiConfig() {
  return {
    chatEndpoint: "",
    chatApiKey: "",
    chatModel: "",
    searchEndpoint: "",
    searchApiKey: "",
    imageEndpoint: "",
    imageApiKey: "",
    websiteEndpoint: "",
    websiteApiKey: "",
    youtubeEndpoint: "",
    youtubeApiKey: "",
    codeEndpoint: "",
    codeApiKey: "",
  };
}

export function defaultUserSettings() {
  return {
    theme: "dark",
    accentColor: "#ff7a59",
    autoSpeak: false,
    systemPrompt:
      "You are Orbit, a helpful AI assistant. Be accurate, structured, and warm. When the user writes in a different language, reply in that same language.",
    apiConfig: defaultApiConfig(),
  };
}

export function defaultUsage() {
  return {
    totalMessages: 0,
    totalReplies: 0,
    totalTokens: 0,
    totalImages: 0,
    totalShares: 0,
    totalFilesRead: 0,
    daily: {
      date: getLocalDateKey(),
      messages: 0,
    },
  };
}

export function createWelcomeMessage() {
  return {
    id: makeId("msg"),
    role: "assistant",
    createdAt: new Date().toISOString(),
    tokenEstimate: 39,
    content:
      "Orbit Chatbot Studio is ready. Start a new chat, save your own AI personality, attach files, switch modes, and plug in your APIs from the settings panel whenever you are ready.",
  };
}

export function createChat(title = "New conversation") {
  return {
    id: makeId("chat"),
    title,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    messages: [createWelcomeMessage()],
  };
}

export function createUserAccount({ name, email, passwordHash, isAdmin = false }) {
  const starterChat = createChat("Welcome");

  return {
    id: makeId("user"),
    name,
    email,
    passwordHash,
    isAdmin,
    isGuest: false,
    createdAt: new Date().toISOString(),
    settings: defaultUserSettings(),
    usage: defaultUsage(),
    memory: [],
    chats: [starterChat],
    activeChatId: starterChat.id,
  };
}

export function createState() {
  return {
    version: 1,
    activeUserId: null,
    admin: {
      dailyMessageLimit: 0,
    },
    users: [],
  };
}

function normalizeUser(user) {
  return {
    ...user,
    settings: {
      ...defaultUserSettings(),
      ...(user.settings ?? {}),
      apiConfig: {
        ...defaultApiConfig(),
        ...(user.settings?.apiConfig ?? {}),
      },
    },
    usage: {
      ...defaultUsage(),
      ...(user.usage ?? {}),
      daily: {
        ...defaultUsage().daily,
        ...(user.usage?.daily ?? {}),
      },
    },
    memory: Array.isArray(user.memory) ? user.memory : [],
    chats: Array.isArray(user.chats) && user.chats.length ? user.chats : [createChat()],
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return createState();
    }

    const parsed = JSON.parse(raw);

    return {
      ...createState(),
      ...parsed,
      admin: {
        ...createState().admin,
        ...(parsed.admin ?? {}),
      },
      users: Array.isArray(parsed.users) ? parsed.users.map(normalizeUser) : [],
    };
  } catch (error) {
    return createState();
  }
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function ensureActiveChat(user) {
  if (!user.chats.length) {
    const starter = createChat();
    user.chats.push(starter);
    user.activeChatId = starter.id;
    return starter;
  }

  if (!user.chats.some((chat) => chat.id === user.activeChatId)) {
    user.activeChatId = user.chats[0].id;
  }

  return user.chats.find((chat) => chat.id === user.activeChatId);
}

export function getUserById(state, userId) {
  return state.users.find((user) => user.id === userId) ?? null;
}

export function getCurrentUser(state) {
  return getUserById(state, state.activeUserId);
}

export function getCurrentChat(state) {
  const user = getCurrentUser(state);

  if (!user) {
    return null;
  }

  return ensureActiveChat(user);
}

export function bumpDailyUsage(usage) {
  const today = getLocalDateKey();

  if (usage.daily.date !== today) {
    usage.daily = {
      date: today,
      messages: 0,
    };
  }
}

export function pushMemoryFacts(user, facts, sourceMessageId) {
  const existing = new Set(user.memory.map((item) => item.text.toLowerCase()));

  facts.forEach((fact) => {
    const normalized = fact.toLowerCase();

    if (existing.has(normalized)) {
      return;
    }

    existing.add(normalized);
    user.memory.unshift({
      id: makeId("memory"),
      text: fact,
      sourceMessageId,
      createdAt: new Date().toISOString(),
    });
  });
}

export function createUserMessage({
  content,
  mode,
  language,
  attachments = [],
  codeLanguage = "",
}) {
  return {
    id: makeId("msg"),
    role: "user",
    createdAt: new Date().toISOString(),
    content,
    tokenEstimate: 0,
    mode,
    meta: {
      language,
      codeLanguage,
    },
    attachments,
  };
}

export function createAssistantMessage({
  content,
  tokensUsed = 0,
  mode,
  imageUrl = "",
  citations = [],
  error = false,
}) {
  return {
    id: makeId("msg"),
    role: "assistant",
    createdAt: new Date().toISOString(),
    content,
    tokenEstimate: tokensUsed,
    mode,
    imageUrl,
    citations,
    error,
  };
}

export function touchChat(chat, fallbackTitle) {
  chat.updatedAt = new Date().toISOString();

  if (chat.messages.length <= 2 && fallbackTitle) {
    chat.title = deriveChatTitle(fallbackTitle, chat.title);
  }
}
