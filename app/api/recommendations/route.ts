import { NextRequest, NextResponse } from "next/server";
import { Type, type Schema } from "@google/genai";
import { GEMINI_MODEL, getGeminiClient } from "@/lib/gemini";
import type {
  AirQualityData,
  RecommendationsData,
  UserProfile,
} from "@/lib/types";

interface RecommendationsRequestBody {
  airQuality?: AirQualityData;
  profile?: UserProfile;
}

const RECOMMENDATIONS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    safeWindow: {
      type: Type.OBJECT,
      properties: {
        timeRange: { type: Type.STRING },
        reason: { type: Type.STRING },
      },
      required: ["timeRange", "reason"],
    },
    smogWindow: {
      type: Type.OBJECT,
      properties: {
        timeRange: { type: Type.STRING },
        reason: { type: Type.STRING },
      },
      required: ["timeRange", "reason"],
    },
    actions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            enum: [
              "Low-Emission Daily Routine",
              "Indoor Air Quality Hack",
              "Sustainable Alternative",
            ],
          },
          title: { type: Type.STRING },
          costBadge: {
            type: Type.STRING,
            enum: ["Zero-Cost", "Low-Cost", "Upgrade"],
          },
          steps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          directImpact: { type: Type.STRING },
          whyItWorks: { type: Type.STRING },
          communityImpact: { type: Type.STRING },
        },
        required: [
          "category",
          "title",
          "costBadge",
          "steps",
          "directImpact",
          "whyItWorks",
          "communityImpact",
        ],
      },
    },
    habits: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          label: { type: Type.STRING },
          description: { type: Type.STRING },
          pm25ReductionPct: { type: Type.NUMBER },
          co2SavedKg: { type: Type.NUMBER },
        },
        required: [
          "id",
          "label",
          "description",
          "pm25ReductionPct",
          "co2SavedKg",
        ],
      },
    },
  },
  required: ["safeWindow", "smogWindow", "actions", "habits"],
};

function formatHourlyForecast(airQuality: AirQualityData): string {
  return airQuality.hourlyPm25
    .map((point) => {
      const hourLabel = point.time.split("T")[1]?.slice(0, 5) || point.time;
      return `${hourLabel}: ${point.pm25} μg/m³`;
    })
    .join(", ");
}

export async function POST(request: NextRequest) {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      return NextResponse.json(
        {
          error:
            "GEMINI_API_KEY is not configured. Add GEMINI_API_KEY to .env.local to generate live AI recommendations.",
        },
        { status: 500 }
      );
    }

    const body = (await request.json()) as RecommendationsRequestBody;
    const { airQuality, profile } = body;

    if (!airQuality || !profile) {
      return NextResponse.json(
        { error: "Both live airQuality data and user profile are required." },
        { status: 400 }
      );
    }

    const hourlySummary = formatHourlyForecast(airQuality);

    const prompt = `You are the "Urban Air Quality Assistant" environmental health scientist and community sustainability advisor.
Analyze the following LIVE air quality and weather data alongside the user's household profile, and generate actionable, science-backed guidance tailored to severe winter smog and urban air pollution.

LIVE ENVIRONMENTAL DATA:
- City: ${airQuality.city}${airQuality.country ? `, ${airQuality.country}` : ""}
- US AQI: ${airQuality.usAqi}
- PM2.5: ${airQuality.pm25} ${airQuality.units.pm25}
- PM10: ${airQuality.pm10} ${airQuality.units.pm10}
- NO2: ${airQuality.no2} ${airQuality.units.no2}
- Wind Speed: ${airQuality.windSpeed} ${airQuality.units.windSpeed}
- Temperature: ${airQuality.temperature} ${airQuality.units.temperature}
- Timezone: ${airQuality.timezone}
- Next 24-Hour PM2.5 Forecast: ${hourlySummary}

USER PROFILE:
- Persona: ${profile.label}
- Household: ${profile.householdType}
- Budget Constraint: ${profile.budget}
- Daily Commute: ${profile.commute}

REQUIREMENTS:
1. safeWindow & smogWindow: Use the 24-hour PM2.5 forecast and wind/temperature thermal inversion physics to identify the best safe outdoor time window (timeRange like "2:00 PM - 4:30 PM") vs. the worst smog window (timeRange like "6:00 AM - 9:30 AM"), with concise reasons referencing the forecast values.
2. actions: Exactly 3 Action Cards in this exact order of categories:
   - Card 1 category: "Low-Emission Daily Routine"
   - Card 2 category: "Indoor Air Quality Hack"
   - Card 3 category: "Sustainable Alternative"
   Respect the user's budget (${profile.budget}). Every card must include:
   - costBadge: "Zero-Cost", "Low-Cost", or "Upgrade"
   - steps: 2 to 3 clear, practical, concrete steps
   - directImpact: a bold quantified metric (e.g., "-40% indoor PM2.5" or "-65% commute exposure")
   - whyItWorks: a crisp 1-2 sentence atmospheric/health science explanation
   - communityImpact: a concrete 1-sentence "1,000-Family Community Impact" projection (e.g., "If 1,000 families do this, ...")
3. habits: Exactly 4 interactive habit toggles tailored to this city & profile (e.g., wet mopping instead of dry sweeping, shifting a trip to metro/walking, sealing window gaps during inversion hours, avoiding solid-fuel/trash burning or idling). Each habit must have:
   - id: short kebab-case slug
   - label: concise 2-5 word title
   - description: 1 short sentence explaining the habit
   - pm25ReductionPct: realistic integer percentage (e.g. 8 to 28) representing personal PM2.5 exposure reduction when combined (total across all 4 should stay realistic, roughly 50-80%)
   - co2SavedKg: realistic kg of CO2 saved per household per week (number, e.g., 1.5 to 18)

Return strictly valid JSON matching the schema.`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        temperature: 0.4,
        responseMimeType: "application/json",
        responseSchema: RECOMMENDATIONS_SCHEMA,
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      return NextResponse.json(
        { error: "Gemini returned an empty recommendations response." },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as Omit<RecommendationsData, "generatedAt">;

    const result: RecommendationsData = {
      ...parsed,
      actions: (parsed.actions || []).slice(0, 3),
      habits: (parsed.habits || []).slice(0, 4),
      generatedAt: new Date().toISOString(),
    };

    return NextResponse.json(result, {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("Error in /api/recommendations:", error);
    const message =
      error instanceof Error
        ? error.message
        : "Failed to generate AI recommendations.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
