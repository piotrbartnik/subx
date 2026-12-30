const { translate: bingTranslate } = require("bing-translate-api");
const { translate: googleTranslate } = require("@vitalets/google-translate-api");

const SUPPORTED_PROVIDERS = ["bing", "google", "deepl", "openai"];

const bingProvider = () => ({
  name: "bing",
  defaultChunkSize: 900,
  defaultDelayMs: 600,
  async translate(text, from, to) {
    const source = !from || from === "auto-detect" ? null : from;
    const res = await bingTranslate(text, source, to);
    if (!res || typeof res.translation !== "string") {
      throw new Error("Empty response from Bing Translate API");
    }
    return res.translation;
  },
});

const googleProvider = () => ({
  name: "google",
  defaultChunkSize: 900,
  defaultDelayMs: 800,
  async translate(text, from, to) {
    const options = { to };
    if (from && from !== "auto-detect") {
      options.from = from;
    }
    const res = await googleTranslate(text, options);
    if (!res || typeof res.text !== "string") {
      throw new Error("Empty response from Google Translate API");
    }
    return res.text;
  },
});

const deeplProvider = (config = {}) => {
  const apiKey = config.apiKey || process.env.DEEPL_API_KEY;
  if (!apiKey) {
    throw new Error(
      "DeepL provider requires an API key via --api-key or DEEPL_API_KEY env var"
    );
  }
  const baseUrl = apiKey.endsWith(":fx")
    ? "https://api-free.deepl.com/v2/translate"
    : "https://api.deepl.com/v2/translate";

  return {
    name: "deepl",
    defaultChunkSize: 2500,
    defaultDelayMs: 300,
    async translate(text, from, to) {
      const body = {
        text: [text],
        target_lang: to.toUpperCase(),
      };
      if (from && from !== "auto-detect") {
        body.source_lang = from.split("-")[0].toUpperCase();
      }

      const response = await fetch(baseUrl, {
        method: "POST",
        headers: {
          Authorization: `DeepL-Auth-Key ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`DeepL API error (${response.status}): ${errText}`);
      }

      const data = await response.json();
      const translated = data?.translations?.[0]?.text;
      if (typeof translated !== "string") {
        throw new Error("Empty response from DeepL API");
      }
      return translated;
    },
  };
};

const openaiProvider = (config = {}) => {
  const apiKey = config.apiKey || process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "OpenAI provider requires an API key via --api-key or OPENAI_API_KEY env var"
    );
  }
  const baseUrl = (
    config.baseUrl ||
    process.env.OPENAI_BASE_URL ||
    "https://api.openai.com/v1"
  ).replace(/\/+$/, "");
  const model = config.model || process.env.OPENAI_MODEL || "gpt-4o-mini";

  return {
    name: "openai",
    defaultChunkSize: 2500,
    defaultDelayMs: 300,
    async translate(text, from, to) {
      const sourceDesc =
        from && from !== "auto-detect" ? `from ${from} ` : "";
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          messages: [
            {
              role: "system",
              content:
                `You are a professional subtitle translator. Translate the movie subtitles ${sourceDesc}into "${to}". ` +
                "Preserve every [#N#] cue marker on its own line in the exact same order, preserve any HTML/subtitle formatting tags, keep dialogue natural and concise for subtitles, and return ONLY the translated text with no extra commentary.",
            },
            {
              role: "user",
              content: text,
            },
          ],
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`OpenAI API error (${response.status}): ${errText}`);
      }

      const data = await response.json();
      const translated = data?.choices?.[0]?.message?.content;
      if (typeof translated !== "string" || !translated.trim()) {
        throw new Error("Empty response from OpenAI-compatible API");
      }
      return translated.trim();
    },
  };
};

const createProvider = (providerName = "bing", config = {}) => {
  const name = String(providerName).toLowerCase();
  switch (name) {
    case "bing":
      return bingProvider(config);
    case "google":
      return googleProvider(config);
    case "deepl":
      return deeplProvider(config);
    case "openai":
      return openaiProvider(config);
    default:
      throw new Error(
        `Unsupported provider "${providerName}". Choose one of: ${SUPPORTED_PROVIDERS.join(", ")}`
      );
  }
};

module.exports = {
  SUPPORTED_PROVIDERS,
  createProvider,
};
