import { NextRequest, NextResponse } from "next/server";
import { Type, type Schema } from "@google/genai";
import { generateWithFallback, getGeminiClient } from "@/lib/gemini";
import type {
  AirQualityData,
  HourlyPm25Point,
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

function formatHourAmPm(isoTime: string): string {
  const hourStr = isoTime.split("T")[1]?.slice(0, 2);
  const hour = Number(hourStr);
  if (!Number.isFinite(hour)) return isoTime;
  const period = hour >= 12 ? "PM" : "AM";
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display}:00 ${period}`;
}

function findWindowBounds(points: HourlyPm25Point[]) {
  if (points.length < 3) {
    return {
      safeRange: "1:00 PM - 4:00 PM",
      safeAvg: points[0]?.pm25 ?? 0,
      smogRange: "6:00 AM - 9:00 AM",
      smogAvg: points[0]?.pm25 ?? 0,
    };
  }

  let bestStart = 0;
  let bestSum = Infinity;
  let worstStart = 0;
  let worstSum = -Infinity;

  for (let i = 0; i <= points.length - 3; i++) {
    const sum = points[i].pm25 + points[i + 1].pm25 + points[i + 2].pm25;
    if (sum < bestSum) {
      bestSum = sum;
      bestStart = i;
    }
    if (sum > worstSum) {
      worstSum = sum;
      worstStart = i;
    }
  }

  const endIdxSafe = Math.min(bestStart + 3, points.length - 1);
  const endIdxSmog = Math.min(worstStart + 3, points.length - 1);

  return {
    safeRange: `${formatHourAmPm(points[bestStart].time)} - ${formatHourAmPm(
      points[endIdxSafe].time
    )}`,
    safeAvg: Number((bestSum / 3).toFixed(1)),
    smogRange: `${formatHourAmPm(points[worstStart].time)} - ${formatHourAmPm(
      points[endIdxSmog].time
    )}`,
    smogAvg: Number((worstSum / 3).toFixed(1)),
  };
}

function buildLocationAwareFallback(
  airQuality: AirQualityData,
  profile: UserProfile
): RecommendationsData {
  const windows = findWindowBounds(airQuality.hourlyPm25);
  const isSevere = airQuality.usAqi > 150;
  const isFlexible = profile.budget === "Flexible";
  const isLowCost = profile.budget === "Low-Cost";

  const indoorBadge = isFlexible
    ? "Upgrade"
    : isLowCost
      ? "Low-Cost"
      : "Zero-Cost";
  const commuteBadge = isFlexible ? "Low-Cost" : "Zero-Cost";

  return {
    safeWindow: {
      timeRange: windows.safeRange,
      reason: `Lowest forecast PM2.5 in ${airQuality.city} (~${windows.safeAvg} μg/m³) when daytime warming and ${airQuality.windSpeed} km/h winds help disperse trapped particulates.`,
    },
    smogWindow: {
      timeRange: windows.smogRange,
      reason: `Peak PM2.5 (~${windows.smogAvg} μg/m³) driven by cooler boundary-layer thermal inversion (${airQuality.temperature}°C) and concentrated local emissions.`,
    },
    actions: [
      {
        category: "Low-Emission Daily Routine",
        title: `Shift ${airQuality.city} Errands to Peak Dispersion Hours`,
        costBadge: "Zero-Cost",
        steps: [
          `Schedule outdoor walks, groceries, and school pickup inside ${windows.safeRange}.`,
          `Keep windows latched and skip outdoor cardio during ${windows.smogRange} when AQI sits near ${airQuality.usAqi}.`,
          "Turn off vehicle or generator idling completely during waiting stops.",
        ],
        directImpact: "-35% peak PM2.5 inhalation",
        whyItWorks:
          "Ventilation rates rise during exercise and shallow morning boundary layers trap fine particles near street breathing height.",
        communityImpact:
          "If 1,000 families eliminate morning idling and shift trips off peak inversion hours, neighborhood roadside NO2 and soot drop measurably.",
      },
      {
        category: "Indoor Air Quality Hack",
        title: isFlexible
          ? "HEPA Recirculation + Positive Door Sealing"
          : "Wet-Mop Dust Lock & Damp-Towel Draft Seal",
        costBadge: indoorBadge,
        steps: [
          isFlexible
            ? "Run a HEPA purifier on medium-high in the primary sleeping room with doors shut."
            : "Place rolled damp towels along outer window and balcony door gaps during smog peaks.",
          "Wet-mop hard floors daily instead of dry sweeping so settled soot does not re-suspend.",
          "Run the kitchen exhaust hood (or crack a leeward window briefly) only while cooking.",
        ],
        directImpact: isFlexible
          ? "-65% indoor PM2.5"
          : "-40% indoor PM2.5",
        whyItWorks:
          "Dry sweeping re-aerosolizes settled PM2.5 into the breathing zone, while wet wiping and gap sealing block outdoor smog infiltration.",
        communityImpact:
          "If 1,000 households adopt wet cleaning and sealed rooms instead of burning incense or coils indoors, acute winter respiratory flare-ups fall sharply.",
      },
      {
        category: "Sustainable Alternative",
        title:
          profile.id === "car-commuter"
            ? "Swap 2 Solo Car Trips/Week for Metro or Carpool"
            : "Batch Local Trips & Choose Zero-Smoke Cooking/Transit",
        costBadge: commuteBadge,
        steps: [
          profile.id === "car-commuter"
            ? "Replace two weekly solo petrol commutes with metro rail or a 3-person carpool and set car HVAC to recirculate."
            : `Combine ${profile.commute.toLowerCase()} errands into one midday loop during ${windows.safeRange}.`,
          "Wear a snug-fitting N95/KF94 mask whenever PM2.5 exceeds 55 μg/m³ outdoors.",
          "Use electric kettles/induction or covered-pot pressure cooking to cut indoor fuel combustion.",
        ],
        directImpact:
          profile.id === "car-commuter"
            ? "-50% commute emissions"
            : isSevere
              ? "-55% inhaled soot"
              : "-30% daily emissions",
        whyItWorks:
          "Consolidating combustion trips cuts tailpipe PM2.5 and NO2 precursors, while N95 electrostatic melt-blown fibers capture >95% of fine aerosols.",
        communityImpact:
          "If 1,000 commuters shift two car trips weekly to transit or carpools, the neighborhood prevents over 6 metric tons of CO2 and local tailpipe soot each week.",
      },
    ],
    habits: [
      {
        id: "wet-mopping-daily",
        label: "Wet Mop Instead of Sweeping",
        description:
          "Trap settled indoor soot and dust with a damp mop rather than dry brooms.",
        pm25ReductionPct: 18,
        co2SavedKg: 1.5,
      },
      {
        id: "seal-inversion-windows",
        label: "Seal Windows in Smog Peak",
        description: `Close and seal exterior drafts during ${windows.smogRange} and vent only mid-afternoon.`,
        pm25ReductionPct: 22,
        co2SavedKg: 2.0,
      },
      {
        id: "low-emission-commute",
        label: "Transit, Walk, or Carpool",
        description:
          "Replace solo fuel trips with metro, bus, cycling, or shared rides.",
        pm25ReductionPct: 16,
        co2SavedKg: 11.5,
      },
      {
        id: "zero-burn-household",
        label: "Zero Incense & Trash Burning",
        description:
          "Avoid burning garden waste, candles, mosquito coils, or solid fuels.",
        pm25ReductionPct: 20,
        co2SavedKg: 4.5,
      },
    ],
    generatedAt: new Date().toISOString(),
  };
}

export async function POST(request: NextRequest) {
  let airQuality: AirQualityData | undefined;
  let profile: UserProfile | undefined;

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
    airQuality = body.airQuality;
    profile = body.profile;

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

    const response = await generateWithFallback(ai, {
      contents: prompt,
      config: {
        temperature: 0.4,
        responseMimeType: "application/json",
        responseSchema: RECOMMENDATIONS_SCHEMA,
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      throw new Error("Gemini returned an empty recommendations response.");
    }

    const parsed = JSON.parse(rawText) as Omit<
      RecommendationsData,
      "generatedAt"
    >;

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

    if (airQuality && profile) {
      const fallback = buildLocationAwareFallback(airQuality, profile);
      return NextResponse.json(fallback, {
        status: 200,
        headers: {
          "Cache-Control": "no-store, max-age=0",
          "X-Recommendations-Fallback": "true",
        },
      });
    }

    const message =
      error instanceof Error
        ? error.message
        : "Failed to generate AI recommendations.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
