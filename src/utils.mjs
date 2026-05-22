export const MODE_DETAILS = {
  chat: {
    label: "Chat",
    placeholder: "Ask anything. The assistant will reply in your language.",
  },
  search: {
    label: "Search",
    placeholder: "Ask for current information from the web.",
  },
  image: {
    label: "Image",
    placeholder: "Describe the image you want to generate.",
  },
  website: {
    label: "Website",
    placeholder: "Paste a URL and ask for a website summary.",
  },
  youtube: {
    label: "YouTube",
    placeholder: "Paste a YouTube link and ask for a summary.",
  },
  code: {
    label: "Code",
    placeholder: "Write code to run locally in JavaScript or send to your runner API.",
  },
};

const SCRIPT_PATTERNS = [
  ["Arabic", /[\u0600-\u06ff]/],
  ["Cyrillic", /[\u0400-\u04ff]/],
  ["Japanese", /[\u3040-\u30ff]/],
  ["Chinese", /[\u4e00-\u9fff]/],
  ["Korean", /[\uac00-\ud7af]/],
  ["Hebrew", /[\u0590-\u05ff]/],
  ["Devanagari", /[\u0900-\u097f]/],
  ["Thai", /[\u0e00-\u0e7f]/],
];

const YOUTUBE_PATTERN =
  /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([a-z0-9_-]+)/i;

export function makeId(prefix = "id") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function estimateTokens(text = "") {
  const trimmed = text.trim();

  if (!trimmed) {
    return 0;
  }

  return Math.max(1, Math.ceil(trimmed.length / 4));
}

export function formatNumber(value) {
  return new Intl.NumberFormat().format(value);
}

export function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function formatTimestamp(value) {
  const date = new Date(value);

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatRelative(value) {
  const then = new Date(value).getTime();
  const now = Date.now();
  const diffMinutes = Math.round((then - now) / 60000);
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

  if (Math.abs(diffMinutes) < 60) {
    return formatter.format(diffMinutes, "minute");
  }

  const diffHours = Math.round(diffMinutes / 60);

  if (Math.abs(diffHours) < 48) {
    return formatter.format(diffHours, "hour");
  }

  const diffDays = Math.round(diffHours / 24);
  return formatter.format(diffDays, "day");
}

export function truncateText(text, maxLength = 88) {
  const compact = String(text ?? "").replace(/\s+/g, " ").trim();

  if (compact.length <= maxLength) {
    return compact;
  }

  return `${compact.slice(0, maxLength - 1).trimEnd()}…`;
}

export function deriveChatTitle(text, fallback = "New conversation") {
  const cleaned = truncateText(text, 52);
  return cleaned || fallback;
}

export function detectLanguage(text = "") {
  const content = text.trim();

  if (!content) {
    return "Waiting for input";
  }

  const match = SCRIPT_PATTERNS.find(([, pattern]) => pattern.test(content));

  if (match) {
    return match[0];
  }

  return "English / Latin script";
}

export function extractUrls(text = "") {
  return Array.from(text.matchAll(/https?:\/\/[^\s)]+/gi), (match) => match[0]);
}

export function isYoutubeUrl(value = "") {
  return YOUTUBE_PATTERN.test(value);
}

export function extractMemoryFacts(text = "") {
  const patterns = [
    /\bmy name is ([^.!,\n]+)/i,
    /\bcall me ([^.!,\n]+)/i,
    /\bi live in ([^.!,\n]+)/i,
    /\bi am from ([^.!,\n]+)/i,
    /\bi work as an? ([^.!,\n]+)/i,
    /\bi work as ([^.!,\n]+)/i,
    /\bi like ([^.!,\n]+)/i,
    /\bmy favorite ([a-z ]+) is ([^.!,\n]+)/i,
  ];

  const facts = [];

  patterns.forEach((pattern) => {
    const match = text.match(pattern);

    if (!match) {
      return;
    }

    if (match.length === 3) {
      facts.push(`Favorite ${match[1].trim()} is ${match[2].trim()}.`);
      return;
    }

    facts.push(match[0].replace(/\s+/g, " ").trim());
  });

  return Array.from(new Set(facts.map((fact) => fact.replace(/\.$/, ""))))
    .filter(Boolean)
    .map((fact) => `${fact}.`);
}

export function formatFileSize(size) {
  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function escapeHtml(text = "") {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function bytesToBase64(bytes) {
  if (typeof btoa === "function") {
    let binary = "";

    bytes.forEach((byte) => {
      binary += String.fromCharCode(byte);
    });

    return btoa(binary);
  }

  return Buffer.from(bytes).toString("base64");
}

function base64ToBytes(base64) {
  if (typeof atob === "function") {
    const binary = atob(base64);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  }

  return Uint8Array.from(Buffer.from(base64, "base64"));
}

export function encodeSharePayload(payload) {
  const encoder = new TextEncoder();
  return bytesToBase64(encoder.encode(JSON.stringify(payload)));
}

export function decodeSharePayload(base64) {
  const decoder = new TextDecoder();
  return JSON.parse(decoder.decode(base64ToBytes(base64)));
}

export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function looksLikeTextFile(file) {
  const knownExtensions = [
    ".txt",
    ".md",
    ".json",
    ".js",
    ".mjs",
    ".ts",
    ".tsx",
    ".jsx",
    ".html",
    ".css",
    ".csv",
    ".log",
    ".py",
    ".java",
    ".c",
    ".cpp",
    ".rs",
    ".go",
    ".php",
    ".rb",
    ".xml",
    ".yml",
    ".yaml",
  ];

  return (
    file.type.startsWith("text/") ||
    knownExtensions.some((extension) => file.name.toLowerCase().endsWith(extension))
  );
}

export function createPlaceholderImageDataUri(prompt) {
  const safePrompt = escapeHtml(truncateText(prompt || "AI image", 96));
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="768" height="512" viewBox="0 0 768 512">
      <defs>
        <linearGradient id="orbit" x1="0%" x2="100%" y1="0%" y2="100%">
          <stop offset="0%" stop-color="#ff7a59" />
          <stop offset="50%" stop-color="#f4c95d" />
          <stop offset="100%" stop-color="#74d4ff" />
        </linearGradient>
      </defs>
      <rect width="768" height="512" rx="42" fill="#16111f" />
      <circle cx="612" cy="124" r="78" fill="rgba(116, 212, 255, 0.22)" />
      <circle cx="168" cy="396" r="110" fill="rgba(255, 122, 89, 0.18)" />
      <rect x="38" y="38" width="692" height="436" rx="28" fill="url(#orbit)" opacity="0.22" />
      <text x="64" y="118" fill="#fef7f0" font-family="Segoe UI, Arial, sans-serif" font-size="26">Orbit Chatbot Studio</text>
      <text x="64" y="178" fill="#ffffff" font-family="Segoe UI, Arial, sans-serif" font-size="42" font-weight="700">Image Placeholder</text>
      <foreignObject x="64" y="214" width="620" height="188">
        <div xmlns="http://www.w3.org/1999/xhtml" style="font-family: Segoe UI, Arial, sans-serif; color: #fff5ef; font-size: 28px; line-height: 1.4;">
          ${safePrompt}
        </div>
      </foreignObject>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function hexToRgba(hex, alpha) {
  const normalized = hex.replace("#", "");

  if (normalized.length !== 6) {
    return `rgba(255, 122, 89, ${alpha})`;
  }

  const red = Number.parseInt(normalized.slice(0, 2), 16);
  const green = Number.parseInt(normalized.slice(2, 4), 16);
  const blue = Number.parseInt(normalized.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

export function buildTextTranscript(session) {
  const lines = [
    session.title,
    "",
    `Exported ${formatTimestamp(new Date().toISOString())}`,
    "",
  ];

  session.messages.forEach((message) => {
    lines.push(
      `${message.role === "assistant" ? "Assistant" : "You"} (${formatTimestamp(
        message.createdAt
      )})`
    );
    lines.push(message.content || "");

    if (message.imageUrl) {
      lines.push(`Image: ${message.imageUrl}`);
    }

    if (message.attachments?.length) {
      lines.push(
        `Attachments: ${message.attachments
          .map((attachment) => `${attachment.name} (${formatFileSize(attachment.size)})`)
          .join(", ")}`
      );
    }

    lines.push("");
  });

  return lines.join("\n");
}
