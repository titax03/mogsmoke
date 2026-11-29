import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { DEMO_PERSONAS, calculateCommunityImpact } from "@/lib/constants";
import type { AirQualityData, HabitToggle } from "@/lib/types";

const { mockGenerateWithFallback } = vi.hoisted(() => ({
  mockGenerateWithFallback: vi.fn(),
}));

vi.mock("@/lib/gemini", () => ({
  GEMINI_MODEL: "gemini-3.8-flash",
  getGeminiClient: () => ({ models: {} }),
  generateWithFallback: mockGenerateWithFallback,
}));

import { POST } from "@/app/api/recommendations/route";

const SAMPLE_AIR_QUALITY: AirQualityData = {
  city: "New Delhi",
  country: "India",
  admin1: "Delhi",
  coordinates: { lat: 28.6139, lon: 77.209 },
  usAqi: 230,
  pm25: 180.5,
  pm10: 270.1,
  no2: 64.2,
  windSpeed: 4.8,
  temperature: 13.5,
  hourlyPm25: [
    { time: "2026-11-30T06:00", pm25: 220 },
    { time: "2026-11-30T07:00", pm25: 235 },
    { time: "2026-11-30T08:00", pm25: 215 },
    { time: "2026-11-30T13:00", pm25: 110 },
    { time: "2026-11-30T14:00", pm25: 95 },
    { time: "2026-11-30T15:00", pm25: 105 },
  ],
  timezone: "Asia/Kolkata",
  units: {
    pm25: "μg/m³",
    pm10: "μg/m³",
    no2: "μg/m³",
    windSpeed: "km/h",
    temperature: "°C",
  },
  fetchedAt: "2026-11-30T00:00:00.000Z",
};

describe("/api/recommendations fallback and validation", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    mockGenerateWithFallback.mockReset();
  });

  it("returns 400 when required airQuality or profile payload is missing", async () => {
    const req = new NextRequest("http://localhost:3000/api/recommendations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ airQuality: SAMPLE_AIR_QUALITY }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/required/i);
  });

  it("returns location-aware fallback with all 3 ActionCard categories when all Gemini models fail", async () => {
    mockGenerateWithFallback.mockRejectedValueOnce(
      Object.assign(new Error("503 UNAVAILABLE"), { status: 503 })
    );

    const budgetFamily = DEMO_PERSONAS[0];
    const req = new NextRequest("http://localhost:3000/api/recommendations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        airQuality: SAMPLE_AIR_QUALITY,
        profile: budgetFamily,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Recommendations-Fallback")).toBe("true");

    const data = await res.json();
    expect(data.safeWindow.timeRange).toContain("1:00 PM");
    expect(data.smogWindow.timeRange).toContain("6:00 AM");
    expect(data.actions).toHaveLength(3);
    expect(data.habits).toHaveLength(4);

    const categories = data.actions.map(
      (a: { category: string }) => a.category
    );
    expect(categories).toEqual([
      "Low-Emission Daily Routine",
      "Indoor Air Quality Hack",
      "Sustainable Alternative",
    ]);

    for (const card of data.actions) {
      expect(card.steps.length).toBeGreaterThanOrEqual(2);
      expect(card.directImpact).toBeTruthy();
      expect(card.whyItWorks).toBeTruthy();
      expect(card.communityImpact).toContain("1,000");
      expect(card.costBadge).toBe("Zero-Cost");
    }
  });

  it("respects Flexible budget constraints in fallback recommendations for Car Commuter", async () => {
    mockGenerateWithFallback.mockRejectedValueOnce(
      Object.assign(new Error("429 RESOURCE_EXHAUSTED"), { status: 429 })
    );

    const carCommuter = DEMO_PERSONAS[1];
    const req = new NextRequest("http://localhost:3000/api/recommendations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        airQuality: SAMPLE_AIR_QUALITY,
        profile: carCommuter,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.actions[1].costBadge).toBe("Upgrade");
    expect(data.actions[2].title).toMatch(/Metro|Carpool/i);
  });
});

describe("Community Impact Simulator calculations", () => {
  const sampleHabits: HabitToggle[] = [
    {
      id: "h1",
      label: "Wet Mop",
      description: "Wet mop daily",
      pm25ReductionPct: 30,
      co2SavedKg: 1.5,
    },
    {
      id: "h2",
      label: "Seal Windows",
      description: "Seal drafts",
      pm25ReductionPct: 35,
      co2SavedKg: 2.25,
    },
    {
      id: "h3",
      label: "Metro Commute",
      description: "Take metro",
      pm25ReductionPct: 35,
      co2SavedKg: 12.5,
    },
  ];

  it("caps personal PM2.5 reduction at 85% and multiplies household CO2 by 1,000", () => {
    expect(calculateCommunityImpact(sampleHabits, [])).toEqual({
      pm25ReductionPct: 0,
      communityCo2Kg: 0,
    });

    expect(calculateCommunityImpact(sampleHabits, ["h1", "h2"])).toEqual({
      pm25ReductionPct: 65,
      communityCo2Kg: 3750,
    });

    // Raw sum is 30 + 35 + 35 = 100%, which must cap at 85%
    expect(
      calculateCommunityImpact(sampleHabits, ["h1", "h2", "h3"])
    ).toEqual({
      pm25ReductionPct: 85,
      communityCo2Kg: 16250,
    });
  });
});
