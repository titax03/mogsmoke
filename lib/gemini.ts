import { GoogleGenAI } from "@google/genai";

export const GEMINI_FALLBACK_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.7-flash",
] as const;

export const GEMINI_MODEL = GEMINI_FALLBACK_MODELS[0];

export type GenerateContentParamsWithoutModel = Omit<
  Parameters<GoogleGenAI["models"]["generateContent"]>[0],
  "model"
>;

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      timeout: 30000,
      retryOptions: {
        attempts: 1,
      },
    },
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isRetryableGeminiError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const errObj = error as { status?: unknown; message?: unknown };
  if (errObj.status === 503 || errObj.status === 429 || errObj.status === 504) {
    return true;
  }
  const msg = typeof errObj.message === "string" ? errObj.message : String(error);
  const upper = msg.toUpperCase();
  return (
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("504") ||
    upper.includes("UNAVAILABLE") ||
    upper.includes("DEADLINE_EXCEEDED")
  );
}

export async function generateWithFallback(
  ai: GoogleGenAI,
  params: GenerateContentParamsWithoutModel
) {
  let lastError: unknown;

  for (let i = 0; i < GEMINI_FALLBACK_MODELS.length; i++) {
    const model = GEMINI_FALLBACK_MODELS[i];
    try {
      return await ai.models.generateContent({
        ...params,
        model,
      });
    } catch (error) {
      lastError = error;
      const hasNextModel = i < GEMINI_FALLBACK_MODELS.length - 1;
      if (isRetryableGeminiError(error) && hasNextModel) {
        console.warn(
          `Gemini model "${model}" failed with retryable error; waiting 800ms before trying "${GEMINI_FALLBACK_MODELS[i + 1]}".`
        );
        await sleep(800);
        continue;
      }
      throw error;
    }
  }

  throw lastError;
}
