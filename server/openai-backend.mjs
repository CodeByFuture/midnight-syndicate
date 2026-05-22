import { readFile } from "node:fs/promises";
import path from "node:path";

const ENV_FILENAMES = [".env.local", ".env"];

function parseEnvText(text) {
  return Object.fromEntries(
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#") && line.includes("="))
      .map((line) => {
        const separatorIndex = line.indexOf("=");
        const key = line.slice(0, separatorIndex).trim();
        let value = line.slice(separatorIndex + 1).trim();

        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
        }

        return [key, value];
      })
  );
}

async function loadEnvFiles(root) {
  const entries = {};

  for (const filename of ENV_FILENAMES) {
    try {
      const filePath = path.join(root, filename);
      const content = await readFile(filePath, "utf8");
      Object.assign(entries, parseEnvText(content));
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }
    }
  }

  return entries;
}

function json(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(payload));
}

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    request.on("data", (chunk) => {
      size += chunk.length;

      if (size > 1024 * 1024) {
        reject(new Error("Request body is too large."));
        request.destroy();
        return;
      }

      chunks.push(chunk);
    });

    request.on("end", () => {
      if (!chunks.length) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (error) {
        reject(new Error("Request body must be valid JSON."));
      }
    });

    request.on("error", reject);
  });
}

function composeAttachmentContext(attachments = []) {
  if (!Array.isArray(attachments) || !attachments.length) {
    return "";
  }

  const sections = attachments.map((attachment) => {
    const lines = [
      `File: ${attachment.name || "attachment.txt"}`,
      `Type: ${attachment.type || "text/plain"}`,
      `Size: ${attachment.size || 0} bytes`,
      "Content:",
      String(attachment.text || "").trim() || "(empty)",
    ];

    if (attachment.truncated) {
      lines.push("[Attachment content was truncated before upload.]");
    }

    return lines.join("\n");
  });

  return `\n\nAttached file context:\n\n${sections.join("\n\n---\n\n")}`;
}

function normalizeConversation(messages = [], attachments = []) {
  const recentMessages = Array.isArray(messages) ? messages.slice(-12) : [];
  const mapped = recentMessages
    .map((message) => ({
      role: message.role === "assistant" ? "assistant" : "user",
      content: String(message.content || ""),
    }))
    .filter((message) => message.content.trim());

  if (mapped.length && attachments.length) {
    const lastMessage = mapped[mapped.length - 1];

    if (lastMessage.role === "user") {
      lastMessage.content += composeAttachmentContext(attachments);
    }
  }

  return mapped;
}

function buildInstructions({ systemPrompt, memoryFacts = [], language, mode }) {
  const parts = [String(systemPrompt || "").trim()].filter(Boolean);

  if (memoryFacts.length) {
    parts.push(
      `Known facts about the user:\n${memoryFacts
        .slice(0, 12)
        .map((fact) => `- ${fact}`)
        .join("\n")}`
    );
  }

  if (language && language !== "Waiting for input") {
    parts.push(`Reply in ${language} unless the user asks you to switch languages.`);
  }

  if (mode === "search") {
    parts.push("If you are not using live web tools, clearly say when an answer may be out of date.");
  }

  return parts.join("\n\n").trim();
}

function extractOutputText(payload) {
  if (typeof payload.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text.trim();
  }

  if (!Array.isArray(payload.output)) {
    return "";
  }

  return payload.output
    .flatMap((item) => item.content || [])
    .filter((part) => part.type === "output_text" && typeof part.text === "string")
    .map((part) => part.text)
    .join("\n")
    .trim();
}

function getRuntimeConfig(env) {
  const requestedProvider = String(process.env.AI_PROVIDER || env.AI_PROVIDER || "")
    .trim()
    .toLowerCase();
  const openAiApiKey = process.env.OPENAI_API_KEY || env.OPENAI_API_KEY || "";
  const groqApiKey = process.env.GROQ_API_KEY || env.GROQ_API_KEY || "";
  const provider =
    requestedProvider === "groq"
      ? "groq"
      : requestedProvider === "openai"
        ? "openai"
        : groqApiKey && !openAiApiKey
          ? "groq"
          : "openai";

  if (provider === "groq") {
    return {
      provider,
      apiKey: groqApiKey,
      model:
        process.env.GROQ_MODEL ||
        env.GROQ_MODEL ||
        "llama-3.1-8b-instant",
      baseUrl:
        process.env.GROQ_BASE_URL ||
        env.GROQ_BASE_URL ||
        "https://api.groq.com/openai/v1",
      supportsStore: false,
    };
  }

  return {
    provider,
    apiKey: openAiApiKey,
    model:
      process.env.OPENAI_MODEL ||
      env.OPENAI_MODEL ||
      "gpt-5.4-mini",
    baseUrl:
      process.env.OPENAI_BASE_URL ||
      env.OPENAI_BASE_URL ||
      "https://api.openai.com/v1",
    supportsStore: true,
  };
}

function getProviderLabel(provider) {
  return provider === "groq" ? "Groq" : "OpenAI";
}

function resolveRequestedModel(requestedModel, config) {
  const value = String(requestedModel || "").trim();

  if (!value) {
    return config.model;
  }

  // Migrate older browser state that still defaults to the OpenAI model name.
  if (config.provider === "groq" && value === "gpt-5.4-mini") {
    return config.model;
  }

  return value;
}

export async function createApiHandler(root) {
  const fileEnv = await loadEnvFiles(root);

  return async function handleApi(request, response, requestUrl) {
    const config = getRuntimeConfig(fileEnv);

    if (request.method === "GET" && requestUrl.pathname === "/api/status") {
      json(response, 200, {
        chatAvailable: Boolean(config.apiKey),
        provider: config.apiKey ? config.provider : null,
        model: config.model,
      });
      return true;
    }

    if (!(request.method === "POST" && requestUrl.pathname === "/api/chat")) {
      return false;
    }

    if (!config.apiKey) {
      json(response, 503, {
        error:
          config.provider === "groq"
            ? "Groq is not configured yet. Add GROQ_API_KEY to .env.local or your shell, then restart the server."
            : "OpenAI is not configured yet. Add OPENAI_API_KEY to .env.local or your shell, then restart the server.",
      });
      return true;
    }

    try {
      const body = await readRequestBody(request);
      const model = resolveRequestedModel(body.model, config);
      const conversation = normalizeConversation(body.messages, body.attachments);
      const instructions = buildInstructions({
        systemPrompt: body.systemPrompt,
        memoryFacts: Array.isArray(body.memory) ? body.memory : [],
        language: body.language,
        mode: body.mode,
      });

      if (!conversation.length && !String(body.prompt || "").trim()) {
        json(response, 400, {
          error: "A prompt is required.",
        });
        return true;
      }

      const requestPayload = {
        model,
        instructions,
        input:
          conversation.length > 0
            ? conversation
            : [{ role: "user", content: String(body.prompt || "") }],
        text: {
          format: {
            type: "text",
          },
        },
      };

      if (config.supportsStore) {
        requestPayload.store = false;
      }

      const openAiResponse = await fetch(`${config.baseUrl}/responses`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestPayload),
      });

      const payload = await openAiResponse.json();

      if (!openAiResponse.ok) {
        json(response, openAiResponse.status, {
          error:
            payload.error?.message ||
            `${getProviderLabel(config.provider)} returned an error while creating the response.`,
        });
        return true;
      }

      json(response, 200, {
        reply: extractOutputText(payload) || "The model returned no text output.",
        tokensUsed: Number(payload.usage?.total_tokens || 0),
        model: payload.model || model,
        provider: config.provider,
      });
      return true;
    } catch (error) {
      json(response, 500, {
        error: error.message || "Server error",
      });
      return true;
    }
  };
}
