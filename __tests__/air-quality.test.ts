import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/air-quality/route";
import { getAqiSeverity } from "@/lib/constants";

describe("AQI severity classification", () => {
  it("maps US AQI ranges across all severity tiers accurately", () => {
    expect(getAqiSeverity(0).label).toBe("Good");
    expect(getAqiSeverity(50).label).toBe("Good");

    expect(getAqiSeverity(51).label).toBe("Moderate");
    expect(getAqiSeverity(100).label).toBe("Moderate");

    expect(getAqiSeverity(101).label).toBe("Unhealthy for Sensitive Groups");
    expect(getAqiSeverity(150).label).toBe("Unhealthy for Sensitive Groups");

    expect(getAqiSeverity(151).label).toBe("Unhealthy");
    expect(getAqiSeverity(200).label).toBe("Unhealthy");

    expect(getAqiSeverity(201).label).toBe("Very Unhealthy");
    expect(getAqiSeverity(300).label).toBe("Very Unhealthy");

    expect(getAqiSeverity(301).label).toBe("Hazardous");
    expect(getAqiSeverity(450).label).toBe("Hazardous");
  });
});

describe("/api/air-quality route validation and Open-Meteo integration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 400 when location parameters are missing, empty, or invalid", async () => {
    const missingRes = await GET(
      new NextRequest("http://localhost:3000/api/air-quality")
    );
    expect(missingRes.status).toBe(400);
    const missingBody = await missingRes.json();
    expect(missingBody.error).toMatch(/missing location parameters/i);

    const emptyCityRes = await GET(
      new NextRequest("http://localhost:3000/api/air-quality?city=%20%20")
    );
    expect(emptyCityRes.status).toBe(400);

    const invalidCoordsRes = await GET(
      new NextRequest("http://localhost:3000/api/air-quality?lat=120&lon=77.2")
    );
    expect(invalidCoordsRes.status).toBe(400);
    const invalidCoordsBody = await invalidCoordsRes.json();
    expect(invalidCoordsBody.error).toMatch(/invalid coordinates/i);
  });

  it("returns 404 when Open-Meteo geocoding finds no matching city", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ results: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const res = await GET(
      new NextRequest("http://localhost:3000/api/air-quality?city=AtlantisXYZ")
    );
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toContain("AtlantisXYZ");
  });

  it("returns structured live air quality metrics and 24-hour PM2.5 array", async () => {
    const hourlyTimes = Array.from({ length: 30 }, (_, idx) => {
      const day = idx < 24 ? "2026-11-30" : "2026-12-01";
      const hour = String(idx % 24).padStart(2, "0");
      return `${day}T${hour}:00`;
    });
    const hourlyPm25 = Array.from({ length: 30 }, (_, idx) => 120 + idx);

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("geocoding-api.open-meteo.com")) {
        return new Response(
          JSON.stringify({
            results: [
              {
                name: "New Delhi",
                latitude: 28.6139,
                longitude: 77.209,
                country: "India",
                admin1: "Delhi",
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes("air-quality-api.open-meteo.com")) {
        return new Response(
          JSON.stringify({
            latitude: 28.6139,
            longitude: 77.209,
            timezone: "Asia/Kolkata",
            current: {
              time: "2026-11-30T03:00",
              us_aqi: 225,
              pm2_5: 175.4,
              pm10: 260.2,
              nitrogen_dioxide: 68.5,
            },
            hourly: {
              time: hourlyTimes,
              pm2_5: hourlyPm25,
            },
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          current: {
            time: "2026-11-30T03:00",
            temperature_2m: 14.2,
            wind_speed_10m: 5.4,
          },
        }),
        { status: 200 }
      );
    });

    const res = await GET(
      new NextRequest("http://localhost:3000/api/air-quality?city=New%20Delhi")
    );
    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.city).toBe("New Delhi");
    expect(data.usAqi).toBe(225);
    expect(data.pm25).toBe(175.4);
    expect(data.windSpeed).toBe(5.4);
    expect(data.temperature).toBe(14.2);
    expect(data.hourlyPm25).toHaveLength(24);
    expect(data.hourlyPm25[0].time).toBe("2026-11-30T03:00");
    expect(typeof data.fetchedAt).toBe("string");
  });
});
