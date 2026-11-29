import { NextRequest, NextResponse } from "next/server";
import {
  generateWithFallback,
  getGeminiClient,
  isRetryableGeminiError,
} from "@/lib/gemini";
import type { AirQualityData, UserProfile } from "@/lib/types";

interface ChatRequestBody {
  question?: string;
  airQuality?: AirQualityData;
  profile?: UserProfile;
  history?: Array<{ role: "user" | "assistant"; text: string }>;
}

function enforceWordLimit(text: string, maxWords = 95): string {
  const words = text.trim().split(/\s+/);
  if (words.length <= maxWords) {
    return text.trim();
  }
  const clipped = words.slice(0, maxWords).join(" ");
  return clipped.replace(/[,:;—-]+$/, "") + "...";
}

export async function POST(request: NextRequest) {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      return NextResponse.json(
        {
          error:
            "GEMINI_API_KEY is not configured. Add GEMINI_API_KEY to .env.local to use the AI assistant chat.",
        },
        { status: 500 }
      );
    }

    const body = (await request.json()) as ChatRequestBody;
    const question = body.question?.trim();
    const { airQuality, profile, history = [] } = body;

    if (!question) {
      return NextResponse.json(
        { error: "Please enter a question." },
        { status: 400 }
      );
    }

    if (!airQuality || !profile) {
      return NextResponse.json(
        { error: "Live air quality data and user profile are required." },
        { status: 400 }
      );
    }

    const hourlyPreview = airQuality.hourlyPm25
      .slice(0, 12)
      .map((p) => `${p.time.split("T")[1]?.slice(0, 5) || p.time}=${p.pm25}`)
      .join(", ");

    const recentHistory = history
      .slice(-4)
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.text}`)
      .join("\n");

    const systemInstruction = `You are the Urban Air Quality Assistant.
Answer the user's question directly using their LIVE city air quality data and household profile.
CRITICAL RULE: Your entire response MUST be strictly under 100 words (aim for 55-85 words).
Be practical, specific to their budget/commute, and cite the exact AQI/PM2.5/wind or forecast numbers when relevant.`;

    const prompt = `LIVE DATA FOR ${airQuality.city}:
- US AQI: ${airQuality.usAqi}
- PM2.5: ${airQuality.pm25} ${airQuality.units.pm25}, PM10: ${airQuality.pm10} ${airQuality.units.pm10}, NO2: ${airQuality.no2} ${airQuality.units.no2}
- Wind: ${airQuality.windSpeed} ${airQuality.units.windSpeed}, Temp: ${airQuality.temperature} ${airQuality.units.temperature}
- Next 12h PM2.5 (μg/m³): ${hourlyPreview}

USER PROFILE:
- Persona: ${profile.label} (${profile.householdType})
- Budget: ${profile.budget}
- Commute: ${profile.commute}

${recentHistory ? `RECENT CONVERSATION:\n${recentHistory}\n` : ""}
USER QUESTION: ${question}`;

    const response = await generateWithFallback(ai, {
      contents: prompt,
      config: {
        systemInstruction,
        temperature: 0.35,
        maxOutputTokens: 1024,
      },
    });

    const rawAnswer = response.text?.trim();
    if (!rawAnswer) {
      return NextResponse.json(
        { error: "Gemini returned an empty answer." },
        { status: 502 }
      );
    }

    const answer = enforceWordLimit(rawAnswer, 98);

    return NextResponse.json(
      {
        answer,
        timestamp: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Error in /api/chat:", error);
    if (isRetryableGeminiError(error)) {
      return NextResponse.json(
        {
          error:
            "All Gemini models are temporarily experiencing high demand. Please retry in a few seconds.",
        },
        { status: 503 }
      );
    }
    const message =
      error instanceof Error ? error.message : "Failed to answer question.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
