import { NextRequest, NextResponse } from "next/server";
import type { AirQualityData, HourlyPm25Point } from "@/lib/types";

interface OpenMeteoGeocodingResult {
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  admin1?: string;
}

interface OpenMeteoGeocodingResponse {
  results?: OpenMeteoGeocodingResult[];
}

interface OpenMeteoAirQualityResponse {
  latitude: number;
  longitude: number;
  timezone: string;
  current?: {
    time: string;
    us_aqi: number;
    pm2_5: number;
    pm10: number;
    nitrogen_dioxide: number;
  };
  current_units?: {
    pm2_5?: string;
    pm10?: string;
    nitrogen_dioxide?: string;
  };
  hourly?: {
    time: string[];
    pm2_5: Array<number | null>;
  };
}

interface OpenMeteoWeatherResponse {
  current?: {
    time: string;
    temperature_2m: number;
    wind_speed_10m: number;
  };
  current_units?: {
    temperature_2m?: string;
    wind_speed_10m?: string;
  };
}

async function resolveLocationLabel(lat: number, lon: number): Promise<{
  city: string;
  country?: string;
  admin1?: string;
}> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    const reverseUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`;
    const res = await fetch(reverseUrl, {
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (res.ok) {
      const data = (await res.json()) as {
        city?: string;
        locality?: string;
        principalSubdivision?: string;
        countryName?: string;
      };
      const resolvedCity =
        data.city || data.locality || data.principalSubdivision;
      if (resolvedCity) {
        return {
          city: resolvedCity,
          admin1: data.principalSubdivision,
          country: data.countryName,
        };
      }
    }
  } catch {
    // Fall back cleanly to coordinates when reverse geocoding is unavailable
  }

  return {
    city: `Location (${lat.toFixed(2)}, ${lon.toFixed(2)})`,
  };
}

function extractNext24Hours(
  hourly: OpenMeteoAirQualityResponse["hourly"],
  currentTime?: string
): HourlyPm25Point[] {
  if (!hourly?.time?.length || !hourly?.pm2_5?.length) {
    return [];
  }

  let startIndex = 0;
  if (currentTime) {
    const currentHourPrefix = currentTime.slice(0, 13);
    const matchIndex = hourly.time.findIndex((t) =>
      t.startsWith(currentHourPrefix)
    );
    if (matchIndex >= 0) {
      startIndex = matchIndex;
    }
  }

  const sliceEnd = Math.min(startIndex + 24, hourly.time.length);
  const points: HourlyPm25Point[] = [];

  for (let i = startIndex; i < sliceEnd; i++) {
    const val = hourly.pm2_5[i];
    points.push({
      time: hourly.time[i],
      pm25: typeof val === "number" ? Number(val.toFixed(1)) : 0,
    });
  }

  return points;
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const cityParam = searchParams.get("city")?.trim();
  const latParam = searchParams.get("lat")?.trim();
  const lonParam = searchParams.get("lon")?.trim();

  try {

    let lat: number;
    let lon: number;
    let cityName: string;
    let country: string | undefined;
    let admin1: string | undefined;

    if (cityParam) {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        cityParam
      )}&count=1&language=en&format=json`;
      const geoRes = await fetch(geoUrl, { cache: "no-store" });

      if (!geoRes.ok) {
        return NextResponse.json(
          { error: "Failed to reach Open-Meteo Geocoding service." },
          { status: 502 }
        );
      }

      const geoData = (await geoRes.json()) as OpenMeteoGeocodingResponse;
      const topResult = geoData.results?.[0];

      if (!topResult) {
        return NextResponse.json(
          {
            error: `City "${cityParam}" was not found. Please check the spelling or try a nearby major city.`,
          },
          { status: 404 }
        );
      }

      lat = topResult.latitude;
      lon = topResult.longitude;
      cityName = topResult.name;
      country = topResult.country;
      admin1 = topResult.admin1;
    } else if (latParam && lonParam) {
      const parsedLat = Number(latParam);
      const parsedLon = Number(lonParam);

      if (
        !Number.isFinite(parsedLat) ||
        !Number.isFinite(parsedLon) ||
        parsedLat < -90 ||
        parsedLat > 90 ||
        parsedLon < -180 ||
        parsedLon > 180
      ) {
        return NextResponse.json(
          {
            error:
              "Invalid coordinates. Please provide valid lat (-90 to 90) and lon (-180 to 180).",
          },
          { status: 400 }
        );
      }

      lat = parsedLat;
      lon = parsedLon;
      const resolved = await resolveLocationLabel(lat, lon);
      cityName = resolved.city;
      country = resolved.country;
      admin1 = resolved.admin1;
    } else {
      return NextResponse.json(
        {
          error:
            "Missing location parameters. Provide either ?city=CityName or ?lat=..&lon=..",
        },
        { status: 400 }
      );
    }

    const airQualityUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5,pm10,nitrogen_dioxide&hourly=pm2_5&forecast_days=2&timezone=auto`;
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,wind_speed_10m&timezone=auto`;

    const [aqRes, weatherRes] = await Promise.all([
      fetch(airQualityUrl, { cache: "no-store" }),
      fetch(weatherUrl, { cache: "no-store" }),
    ]);

    if (!aqRes.ok || !weatherRes.ok) {
      return NextResponse.json(
        {
          error:
            "Failed to fetch live air quality or weather readings from Open-Meteo.",
        },
        { status: 502 }
      );
    }

    const [aqData, weatherData] = (await Promise.all([
      aqRes.json(),
      weatherRes.json(),
    ])) as [OpenMeteoAirQualityResponse, OpenMeteoWeatherResponse];

    if (!aqData.current || !weatherData.current) {
      return NextResponse.json(
        { error: "Incomplete live sensor data returned by Open-Meteo." },
        { status: 502 }
      );
    }

    const hourlyPm25 = extractNext24Hours(aqData.hourly, aqData.current.time);

    const payload: AirQualityData = {
      city: cityName,
      country,
      admin1,
      coordinates: {
        lat: Number(lat.toFixed(4)),
        lon: Number(lon.toFixed(4)),
      },
      usAqi: Math.round(aqData.current.us_aqi ?? 0),
      pm25: Number((aqData.current.pm2_5 ?? 0).toFixed(1)),
      pm10: Number((aqData.current.pm10 ?? 0).toFixed(1)),
      no2: Number((aqData.current.nitrogen_dioxide ?? 0).toFixed(1)),
      windSpeed: Number((weatherData.current.wind_speed_10m ?? 0).toFixed(1)),
      temperature: Number((weatherData.current.temperature_2m ?? 0).toFixed(1)),
      hourlyPm25,
      timezone: aqData.timezone || "UTC",
      units: {
        pm25: aqData.current_units?.pm2_5 || "μg/m³",
        pm10: aqData.current_units?.pm10 || "μg/m³",
        no2: aqData.current_units?.nitrogen_dioxide || "μg/m³",
        windSpeed: weatherData.current_units?.wind_speed_10m || "km/h",
        temperature: weatherData.current_units?.temperature_2m || "°C",
      },
      fetchedAt: new Date().toISOString(),
    };

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("Error in /api/air-quality:", error);
    return NextResponse.json(
      { error: "Unexpected error fetching live air quality data." },
      { status: 500 }
    );
  }
}
