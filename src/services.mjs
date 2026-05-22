import {
  createPlaceholderImageDataUri,
  extractUrls,
  formatTimestamp,
  isYoutubeUrl,
  truncateText,
} from "./utils.mjs";

function buildHeaders(apiKey) {
  const headers = {
    "Content-Type": "application/json",
  };

  if (apiKey) {
    headers.Authorization = apiKey.startsWith("Bearer ") ? apiKey : `Bearer ${apiKey}`;
  }

  return headers;
}

async function postJson(endpoint, apiKey, payload) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: buildHeaders(apiKey),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const rawBody = await response.text();
    let message = rawBody || `Request failed with ${response.status}`;

    try {
      const parsed = JSON.parse(rawBody);
      message = parsed.error || parsed.message || message;
    } catch (error) {
      // Keep the raw text when the server does not return JSON.
    }

    const wrappedError = new Error(message);
    wrappedError.status = response.status;
    throw wrappedError;
  }

  return response.json();
}

function normalizeCitations(citations) {
  if (!Array.isArray(citations)) {
    return [];
  }

  return citations
    .map((citation) => {
      if (typeof citation === "string") {
        return {
          title: citation,
          url: citation,
        };
      }

      return {
        title: citation.title || citation.url || "Source",
        url: citation.url || "",
      };
    })
    .filter((citation) => citation.url);
}

function normalizeResponse(payload, fallbackContent) {
  return {
    content:
      payload.reply ??
      payload.message ??
      payload.content ??
      payload.text ??
      fallbackContent,
    tokensUsed: Number.parseInt(payload.tokensUsed ?? payload.totalTokens ?? payload.tokens ?? "0", 10) || 0,
    imageUrl: payload.imageUrl ?? payload.image ?? "",
    citations: normalizeCitations(payload.citations ?? payload.sources),
  };
}

async function callChatEndpoint({
  endpoint,
  apiKey,
  model,
  prompt,
  conversation,
  systemPrompt,
  languageLabel,
  memoryFacts,
  mode,
  attachments,
}) {
  const payload = await postJson(endpoint, apiKey, {
    mode,
    model,
    prompt,
    systemPrompt,
    language: languageLabel,
    memory: memoryFacts,
    attachments,
    messages: conversation.map((message) => ({
      role: message.role,
      content: message.content,
      imageUrl: message.imageUrl || "",
    })),
  });

  return normalizeResponse(payload, "The API responded without a text field.");
}

async function runLocalJavaScript(code) {
  const output = [];
  const proxyConsole = {
    log: (...values) => output.push(values.map(formatValue).join(" ")),
    error: (...values) => output.push(`ERROR ${values.map(formatValue).join(" ")}`),
    warn: (...values) => output.push(`WARN ${values.map(formatValue).join(" ")}`),
  };

  try {
    const runner = new Function(
      "console",
      `"use strict"; return (async () => {${code}\n})();`
    );
    const result = await runner(proxyConsole);

    if (typeof result !== "undefined") {
      output.push(`Return: ${formatValue(result)}`);
    }

    return {
      content:
        output.length > 0
          ? output.join("\n")
          : "JavaScript finished without console output.",
      tokensUsed: 0,
      citations: [],
      imageUrl: "",
    };
  } catch (error) {
    return {
      content: `Code runner error:\n${error.stack || error.message}`,
      tokensUsed: 0,
      citations: [],
      imageUrl: "",
    };
  }
}

function formatValue(value) {
  if (typeof value === "string") {
    return value;
  }

  try {
    return JSON.stringify(value);
  } catch (error) {
    return String(value);
  }
}

function buildDemoContent({ mode, prompt, languageLabel, memoryFacts, attachments, urls, codeLanguage }) {
  const memoryNote = memoryFacts.length
    ? `I still remember ${memoryFacts.slice(0, 3).join(" ")}`
    : "I do not have saved user facts yet.";
  const attachmentNote = attachments.length
    ? `I received ${attachments.length} attached file${attachments.length === 1 ? "" : "s"}.`
    : "No files are attached.";

  if (mode === "image") {
    return "Image generation is ready, but no image API is configured yet. Save an image endpoint in settings to turn prompts into real AI images.";
  }

  if (mode === "search") {
    return "Search mode is wired up, but it needs either a dedicated search endpoint or a chat API that supports web lookup. Save that in settings and this mode will start returning current information with sources.";
  }

  if (mode === "website") {
    return urls.length
      ? `Website summarizer is ready for ${urls[0]}, but there is no website summary endpoint configured yet. Add one in settings and I will fetch and summarize that page.`
      : "Paste a website URL and save a website summary endpoint in settings to activate this mode.";
  }

  if (mode === "youtube") {
    return urls.some((url) => isYoutubeUrl(url))
      ? "YouTube summarizer is ready, but there is no YouTube summary endpoint configured yet. Add one in settings and I will summarize the linked video."
      : "Paste a YouTube link in this mode and I will summarize it after you connect a YouTube endpoint.";
  }

  if (mode === "code") {
    if (codeLanguage === "javascript") {
      return "JavaScript code runs locally in your browser. Paste code in this mode and press Send.";
    }

    return `The ${codeLanguage} runner UI is ready, but you still need to save a remote code execution endpoint in settings.`;
  }

  return [
    `Demo mode is active right now, so there is no external model response yet.`,
    `I detected ${languageLabel}. ${memoryNote}`,
    attachmentNote,
    `Prompt preview: "${truncateText(prompt, 180)}"`,
    "To enable real replies, either configure the built-in backend in .env.local with OpenAI or Groq credentials, or save your own custom chat endpoint in settings.",
  ].join("\n\n");
}

export async function requestAssistantReply(options) {
  const {
    mode,
    prompt,
    conversation,
    systemPrompt,
    languageLabel,
    memoryFacts,
    attachments,
    apiConfig,
    codeLanguage,
  } = options;
  const urls = extractUrls(prompt);
  const chatConfig = {
    endpoint: apiConfig.chatEndpoint || "/api/chat",
    apiKey: apiConfig.chatApiKey,
  };

  if (mode === "image") {
    if (apiConfig.imageEndpoint) {
      const payload = await postJson(apiConfig.imageEndpoint, apiConfig.imageApiKey, {
        prompt,
        createdAt: formatTimestamp(new Date().toISOString()),
      });
      return normalizeResponse(payload, "The image API responded without an image.");
    }

    return {
      content: buildDemoContent({ mode, prompt, languageLabel, memoryFacts, attachments, urls, codeLanguage }),
      tokensUsed: 0,
      citations: [],
      imageUrl: createPlaceholderImageDataUri(prompt),
    };
  }

  if (mode === "website" && apiConfig.websiteEndpoint) {
    const payload = await postJson(apiConfig.websiteEndpoint, apiConfig.websiteApiKey, {
      prompt,
      url: urls[0] || "",
      systemPrompt,
      language: languageLabel,
    });
    return normalizeResponse(payload, "The website summary API returned no summary.");
  }

  if (mode === "youtube" && apiConfig.youtubeEndpoint) {
    const payload = await postJson(apiConfig.youtubeEndpoint, apiConfig.youtubeApiKey, {
      prompt,
      url: urls.find((url) => isYoutubeUrl(url)) || "",
      systemPrompt,
      language: languageLabel,
    });
    return normalizeResponse(payload, "The YouTube summary API returned no summary.");
  }

  if (mode === "search" && apiConfig.searchEndpoint) {
    const payload = await postJson(apiConfig.searchEndpoint, apiConfig.searchApiKey, {
      prompt,
      language: languageLabel,
      systemPrompt,
    });
    return normalizeResponse(payload, "The search API returned no answer.");
  }

  if (mode === "code") {
    if (codeLanguage === "javascript" && !apiConfig.codeEndpoint) {
      return runLocalJavaScript(prompt);
    }

    if (apiConfig.codeEndpoint) {
      const payload = await postJson(apiConfig.codeEndpoint, apiConfig.codeApiKey, {
        code: prompt,
        language: codeLanguage,
      });
      return normalizeResponse(payload, "The code runner returned no output.");
    }
  }

  try {
    return await callChatEndpoint({
      endpoint: chatConfig.endpoint,
      apiKey: chatConfig.apiKey,
      model: apiConfig.chatModel,
      prompt,
      conversation,
      systemPrompt,
      languageLabel,
      memoryFacts,
      mode,
      attachments,
    });
  } catch (error) {
    const isDefaultBuiltInEndpoint = !apiConfig.chatEndpoint;
    const isRouteMissing =
      error?.status === 404 ||
      /not found/i.test(error?.message || "") ||
      /failed to fetch/i.test(error?.message || "");
    const isBackendDisabled =
      /not configured yet/i.test(error?.message || "") ||
      /503/.test(error?.message || "");

    if (!isDefaultBuiltInEndpoint) {
      throw error;
    }

    if (!(isRouteMissing || isBackendDisabled)) {
      throw error;
    }

    return {
      content: buildDemoContent({
        mode,
        prompt,
        languageLabel,
        memoryFacts,
        attachments,
        urls,
        codeLanguage,
      }),
      tokensUsed: 0,
      citations: [],
      imageUrl: "",
    };
  }
}
