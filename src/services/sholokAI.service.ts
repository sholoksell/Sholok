// SHOLOK AI Service — Gemini 1.5 Flash for intent detection + answer generation
// Real data comes from SHOLOK APIs; Gemini handles understanding and responding

const GEMINI_KEY = import.meta.env.VITE_GEMINI_API_KEY ?? "";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_KEY}`;

export type SholokIntent =
  | "shopping" | "news" | "blog" | "weather" | "translate" | "dictionary"
  | "cafe" | "realestate" | "finance" | "jobs" | "videos" | "smartstore"
  | "knowledge" | "general";

export interface AiMessage {
  role: "user" | "assistant";
  content: string;
  intent?: SholokIntent;
  timestamp: number;
}

export interface AiResponse {
  answer: string;
  intent: SholokIntent;
  searchQuery: string;
  language: "BN" | "EN";
  serviceUrl: string;
  followUpSuggestions: string[];
}

const SYSTEM_PROMPT = `You are SHOLOK AI — the intelligent assistant for SHOLOK (sholok.com), Bangladesh's all-in-one digital portal.

SHOLOK Services available:
- shopping: Products, prices, comparisons, deals at shopping.sholok.com
- news: Bangladesh & world news at news.sholok.com
- blog: Articles, guides, lifestyle content at blog.sholok.com
- cafe: Community discussions at /cafe
- smartstore: Multi-vendor marketplace at /smart-store
- jobs: Job listings at /job-portal
- videos: Video content at /tv
- realestate: Property listings at /realestate
- finance: Market data at /finance
- weather: Bangladesh weather at /weather
- translate: Translation at /translate
- dictionary: Word definitions at /dictionary
- knowledge: Learning, tutorials, educational content
- general: General questions, advice, help

Respond ONLY with valid JSON in this exact format (no markdown, no extra text):
{
  "intent": "<one of the service keys above>",
  "language": "<BN or EN>",
  "searchQuery": "<optimized search query for SHOLOK APIs, in English>",
  "answer": "<your helpful response in the SAME language as the user — Bangla for Bangla/Banglish, English for English>",
  "serviceUrl": "<relative path like /news or /shopping, or empty string>",
  "followUpSuggestions": ["<short suggestion 1>", "<short suggestion 2>", "<short suggestion 3>"]
}

Important rules:
- Respond in Bangla for Bangla or Banglish queries
- Respond in English for English queries
- NEVER fabricate prices, news events, or stock availability — mention that real data is being fetched
- For shopping queries: extract budget (টাকা/BDT), product category, features
- For weather: default city is Dhaka unless user specifies
- For news: mention topic/category being searched
- Keep answers concise (2-4 sentences max), friendly, and useful
- Use emojis sparingly for Bangla responses`;

export const sholokAIService = {
  async chat(messages: AiMessage[], userQuery: string): Promise<AiResponse> {
    if (!GEMINI_KEY) {
      return {
        answer: "AI service is not configured. Please add VITE_GEMINI_API_KEY to your .env file.",
        intent: "general",
        searchQuery: userQuery,
        language: "EN",
        serviceUrl: "",
        followUpSuggestions: [],
      };
    }

    const history = messages.slice(-10).map(m => ({
      role: m.role === "user" ? "user" : "model",
      parts: [{ text: m.content }],
    }));

    const body = {
      system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [
        ...history,
        { role: "user", parts: [{ text: userQuery }] },
      ],
      generationConfig: {
        temperature: 0.5,
        maxOutputTokens: 1024,
        responseMimeType: "application/json",
      },
    };

    const res = await fetch(GEMINI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Gemini API ${res.status}: ${errText.slice(0, 200)}`);
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";

    let parsed: Partial<AiResponse> = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { answer: rawText, intent: "general" };
    }

    return {
      answer: String(parsed.answer ?? "দুঃখিত, উত্তর তৈরি করতে সমস্যা হয়েছে।"),
      intent: (parsed.intent as SholokIntent) ?? "general",
      searchQuery: String(parsed.searchQuery ?? userQuery),
      language: (parsed.language as "BN" | "EN") ?? "BN",
      serviceUrl: String(parsed.serviceUrl ?? ""),
      followUpSuggestions: Array.isArray(parsed.followUpSuggestions)
        ? (parsed.followUpSuggestions as string[]).slice(0, 3)
        : [],
    };
  },
};
