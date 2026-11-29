"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Code2,
  Compass,
  Droplets,
  Flame,
  FlaskConical,
  Home,
  Leaf,
  Loader2,
  MapPin,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Users,
  Wind,
} from "lucide-react";
import { RawJsonModal } from "@/components/RawJsonModal";
import { DEMO_PERSONAS, getAqiSeverity } from "@/lib/constants";
import type {
  ActionCard,
  AirQualityData,
  ChatMessage,
  RecommendationsData,
  UserProfile,
} from "@/lib/types";

const QUICK_CITIES = ["New Delhi", "Lahore", "Beijing", "London"];
const STARTER_QUESTIONS = [
  "Can I jog at 7 AM?",
  "Should I open windows this afternoon?",
  "What is the cheapest way to protect my lungs today?",
];

function getCostBadgeStyle(badge: ActionCard["costBadge"]): string {
  switch (badge) {
    case "Zero-Cost":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "Low-Cost":
      return "bg-sky-50 text-sky-700 border-sky-200";
    case "Upgrade":
      return "bg-violet-50 text-violet-700 border-violet-200";
  }
}

function getCategoryIcon(category: ActionCard["category"]) {
  switch (category) {
    case "Low-Emission Daily Routine":
      return <Clock className="h-4 w-4 text-sky-600" />;
    case "Indoor Air Quality Hack":
      return <Home className="h-4 w-4 text-emerald-600" />;
    case "Sustainable Alternative":
      return <Leaf className="h-4 w-4 text-teal-600" />;
  }
}

export default function UrbanAirQualityDashboard() {
  const [cityInput, setCityInput] = useState("New Delhi");
  const [selectedProfile, setSelectedProfile] = useState<UserProfile>(
    DEMO_PERSONAS[0]
  );

  const [airQuality, setAirQuality] = useState<AirQualityData | null>(null);
  const [aqiLoading, setAqiLoading] = useState(true);
  const [aqiError, setAqiError] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  const [recommendations, setRecommendations] =
    useState<RecommendationsData | null>(null);
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);

  const [activeHabitIds, setActiveHabitIds] = useState<string[]>([]);
  const [showRawJson, setShowRawJson] = useState(false);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const aqiRequestSeq = useRef(0);
  const recRequestSeq = useRef(0);

  const fetchRecommendations = useCallback(
    async (aqData: AirQualityData, profile: UserProfile) => {
      const seq = ++recRequestSeq.current;
      setRecLoading(true);
      setRecError(null);

      try {
        const res = await fetch("/api/recommendations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ airQuality: aqData, profile }),
        });
        const data = await res.json();

        if (seq !== recRequestSeq.current) return;

        if (!res.ok) {
          setRecommendations(null);
          setActiveHabitIds([]);
          setRecError(data.error || "Unable to generate AI recommendations.");
          return;
        }

        const recData = data as RecommendationsData;
        setRecommendations(recData);
        // Pre-enable the first habit so users immediately see live simulator math
        setActiveHabitIds(recData.habits?.[0] ? [recData.habits[0].id] : []);
      } catch {
        if (seq !== recRequestSeq.current) return;
        setRecommendations(null);
        setRecError("Network error while fetching AI recommendations.");
      } finally {
        if (seq === recRequestSeq.current) {
          setRecLoading(false);
        }
      }
    },
    []
  );

  const fetchAirQuality = useCallback(
    async (
      query: { city: string } | { lat: number; lon: number },
      profile: UserProfile
    ) => {
      const seq = ++aqiRequestSeq.current;
      setAqiLoading(true);
      setAqiError(null);

      const url =
        "city" in query
          ? `/api/air-quality?city=${encodeURIComponent(query.city)}`
          : `/api/air-quality?lat=${query.lat}&lon=${query.lon}`;

      try {
        const res = await fetch(url, { cache: "no-store" });
        const data = await res.json();

        if (seq !== aqiRequestSeq.current) return;

        if (!res.ok) {
          setAqiError(data.error || "Could not load air quality data.");
          setAqiLoading(false);
          return;
        }

        const aqData = data as AirQualityData;
        setAirQuality(aqData);
        setAqiLoading(false);
        setChatMessages([]);
        setChatError(null);
        void fetchRecommendations(aqData, profile);
      } catch {
        if (seq !== aqiRequestSeq.current) return;
        setAqiError("Network error contacting live air quality service.");
        setAqiLoading(false);
      }
    },
    [fetchRecommendations]
  );

  useEffect(() => {
    let active = true;
    const seq = ++aqiRequestSeq.current;

    fetch(`/api/air-quality?city=${encodeURIComponent("New Delhi")}`, {
      cache: "no-store",
    })
      .then(async (res) => ({ ok: res.ok, data: await res.json() }))
      .then(({ ok, data }) => {
        if (!active || seq !== aqiRequestSeq.current) return;
        if (!ok) {
          setAqiError(data.error || "Could not load air quality data.");
          setAqiLoading(false);
          return;
        }
        const aqData = data as AirQualityData;
        setAirQuality(aqData);
        setAqiLoading(false);
        void fetchRecommendations(aqData, DEMO_PERSONAS[0]);
      })
      .catch(() => {
        if (!active || seq !== aqiRequestSeq.current) return;
        setAqiError("Network error contacting live air quality service.");
        setAqiLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchRecommendations]);

  const handleCitySearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cityInput.trim();
    if (!trimmed) return;
    void fetchAirQuality({ city: trimmed }, selectedProfile);
  };

  const handleQuickCity = (city: string) => {
    setCityInput(city);
    void fetchAirQuality({ city }, selectedProfile);
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setAqiError("Geolocation is not supported by your browser.");
      return;
    }

    setGpsLoading(true);
    setAqiError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsLoading(false);
        const { latitude, longitude } = position.coords;
        setCityInput(`${latitude.toFixed(2)}, ${longitude.toFixed(2)}`);
        void fetchAirQuality(
          { lat: latitude, lon: longitude },
          selectedProfile
        );
      },
      (err) => {
        setGpsLoading(false);
        setAqiError(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied. Please search a city name instead."
            : "Could not determine your GPS coordinates. Try searching a city."
        );
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleSelectPersona = (persona: UserProfile) => {
    setSelectedProfile(persona);
    setChatMessages([]);
    setChatError(null);
    if (airQuality) {
      void fetchRecommendations(airQuality, persona);
    }
  };

  const toggleHabit = (id: string) => {
    setActiveHabitIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const simulatorTotals = useMemo(() => {
    if (!recommendations?.habits) {
      return { pm25ReductionPct: 0, communityCo2Kg: 0 };
    }
    const active = recommendations.habits.filter((h) =>
      activeHabitIds.includes(h.id)
    );
    const rawPct = active.reduce((sum, h) => sum + h.pm25ReductionPct, 0);
    const householdCo2 = active.reduce((sum, h) => sum + h.co2SavedKg, 0);
    return {
      pm25ReductionPct: Math.min(95, Math.round(rawPct)),
      communityCo2Kg: Math.round(householdCo2 * 1000),
    };
  }, [recommendations, activeHabitIds]);

  const sendChatQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || !airQuality || chatLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    setChatInput("");
    setChatLoading(true);
    setChatError(null);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          question: trimmed,
          airQuality,
          profile: selectedProfile,
          history: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setChatError(data.error || "Unable to get an answer right now.");
        return;
      }

      const assistantMsg: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        text: data.answer,
        timestamp: data.timestamp || new Date().toISOString(),
      };
      setChatMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setChatError("Network error while contacting the AI assistant.");
    } finally {
      setChatLoading(false);
    }
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendChatQuestion(chatInput);
  };

  const severity = airQuality ? getAqiSeverity(airQuality.usAqi) : null;
  const maxHourlyPm25 = useMemo(() => {
    if (!airQuality?.hourlyPm25?.length) return 1;
    return Math.max(...airQuality.hourlyPm25.map((p) => p.pm25), 10);
  }, [airQuality]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header & Controls */}
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur-sm">
        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
                <Wind className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                  Urban Air Quality Assistant
                </h1>
                <p className="text-sm text-slate-600">
                  Real-time winter smog intelligence & personalized community
                  action plans
                </p>
              </div>
            </div>

            {/* Search + GPS Controls */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <form
                onSubmit={handleCitySearch}
                className="flex flex-1 items-center gap-2 sm:w-72"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={cityInput}
                    onChange={(e) => setCityInput(e.target.value)}
                    placeholder="Search city (e.g. Delhi, Lahore)..."
                    aria-label="City search"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>
                <button
                  type="submit"
                  disabled={aqiLoading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {aqiLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Check"
                  )}
                </button>
              </form>

              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={gpsLoading || aqiLoading}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              >
                {gpsLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                ) : (
                  <Compass className="h-4 w-4 text-teal-600" />
                )}
                Use My Location
              </button>
            </div>
          </div>

          {/* Quick City Pills + 3 Demo Persona Buttons */}
          <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-medium text-slate-500">
                Try city:
              </span>
              {QUICK_CITIES.map((city) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => handleQuickCity(city)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-100"
                >
                  {city}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500">
                Demo Persona:
              </span>
              {DEMO_PERSONAS.map((persona) => {
                const isSelected = selectedProfile.id === persona.id;
                return (
                  <button
                    key={persona.id}
                    type="button"
                    onClick={() => handleSelectPersona(persona)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      isSelected
                        ? "border-teal-600 bg-teal-600 text-white shadow-xs"
                        : "border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50/50"
                    }`}
                  >
                    {persona.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
        {/* Error Alert for AQI */}
        {aqiError && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <p className="font-semibold">Unable to fetch live air quality</p>
              <p className="text-rose-800">{aqiError}</p>
            </div>
          </div>
        )}

        {/* Live AQI Banner */}
        {aqiLoading && !airQuality ? (
          <div className="flex h-48 items-center justify-center rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
              Fetching real-time Open-Meteo air quality & weather sensors...
            </div>
          </div>
        ) : (
          airQuality &&
          severity && (
            <section
              aria-label="Live Air Quality Status"
              className={`rounded-2xl border bg-gradient-to-br p-5 shadow-xs sm:p-6 ${severity.bannerClass}`}
            >
              {/* Top Bar: Location + Live Badge + Raw JSON */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" />
                    </span>
                    LIVE API
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                    <Clock className="h-3.5 w-3.5" />
                    Updated{" "}
                    {new Date(airQuality.fetchedAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>
                  <span className="hidden text-xs text-slate-400 sm:inline">
                    •
                  </span>
                  <span className="text-xs text-slate-500">
                    {airQuality.coordinates.lat}, {airQuality.coordinates.lon} (
                    {airQuality.timezone})
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void fetchAirQuality(
                        {
                          lat: airQuality.coordinates.lat,
                          lon: airQuality.coordinates.lon,
                        },
                        selectedProfile
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-white"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        aqiLoading ? "animate-spin" : ""
                      }`}
                    />
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRawJson(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs transition hover:bg-slate-50"
                  >
                    <Code2 className="h-3.5 w-3.5 text-teal-600" />
                    View Raw JSON
                  </button>
                </div>
              </div>

              {/* Main AQI Score & Metrics */}
              <div className="mt-5 grid gap-6 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-5">
                  <div className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                    <MapPin className="h-4 w-4 text-slate-500" />
                    <span>
                      {airQuality.city}
                      {airQuality.admin1 ? `, ${airQuality.admin1}` : ""}
                      {airQuality.country ? `, ${airQuality.country}` : ""}
                    </span>
                  </div>

                  <div className="mt-2 flex items-baseline gap-3">
                    <span
                      className={`text-5xl font-extrabold tracking-tight sm:text-6xl ${severity.accentTextClass}`}
                    >
                      {airQuality.usAqi}
                    </span>
                    <div>
                      <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                        US AQI
                      </span>
                      <span
                        className={`mt-0.5 inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${severity.badgeClass}`}
                      >
                        {severity.label}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-slate-700">
                    {severity.guidance}
                  </p>
                </div>

                {/* Live Pollutant & Weather Cards */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 lg:col-span-7">
                  <div className="rounded-xl border border-white/80 bg-white/80 p-3 shadow-2xs">
                    <div className="text-xs font-medium text-slate-500">
                      PM2.5
                    </div>
                    <div className="mt-1 text-lg font-bold text-slate-900">
                      {airQuality.pm25}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {airQuality.units.pm25}
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/80 bg-white/80 p-3 shadow-2xs">
                    <div className="text-xs font-medium text-slate-500">
                      PM10
                    </div>
                    <div className="mt-1 text-lg font-bold text-slate-900">
                      {airQuality.pm10}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {airQuality.units.pm10}
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/80 bg-white/80 p-3 shadow-2xs">
                    <div className="text-xs font-medium text-slate-500">
                      NO₂
                    </div>
                    <div className="mt-1 text-lg font-bold text-slate-900">
                      {airQuality.no2}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {airQuality.units.no2}
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/80 bg-white/80 p-3 shadow-2xs">
                    <div className="flex items-center gap-1 text-xs font-medium text-slate-500">
                      <Wind className="h-3.5 w-3.5" />
                      Wind
                    </div>
                    <div className="mt-1 text-lg font-bold text-slate-900">
                      {airQuality.windSpeed}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {airQuality.units.windSpeed}
                    </div>
                  </div>

                  <div className="col-span-2 rounded-xl border border-white/80 bg-white/80 p-3 shadow-2xs sm:col-span-1">
                    <div className="flex items-center gap-1 text-xs font-medium text-slate-500">
                      <Thermometer className="h-3.5 w-3.5" />
                      Temp
                    </div>
                    <div className="mt-1 text-lg font-bold text-slate-900">
                      {airQuality.temperature}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {airQuality.units.temperature}
                    </div>
                  </div>
                </div>
              </div>

              {/* 24-Hour PM2.5 Forecast Mini Bar Chart */}
              {airQuality.hourlyPm25.length > 0 && (
                <div className="mt-5 rounded-xl border border-white/80 bg-white/75 p-3.5">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">
                      Next 24-Hour PM2.5 Forecast (μg/m³)
                    </span>
                    <span className="text-slate-500">
                      Hover bars for hourly levels
                    </span>
                  </div>
                  <div className="flex h-16 items-end gap-1">
                    {airQuality.hourlyPm25.map((point) => {
                      const heightPct = Math.max(
                        12,
                        Math.round((point.pm25 / maxHourlyPm25) * 100)
                      );
                      const hour =
                        point.time.split("T")[1]?.slice(0, 5) || point.time;
                      return (
                        <div
                          key={point.time}
                          title={`${hour} — ${point.pm25} μg/m³`}
                          className="group relative flex h-full flex-1 flex-col justify-end"
                        >
                          <div
                            style={{
                              height: `${heightPct}%`,
                              backgroundColor: severity.barColor,
                            }}
                            className="w-full rounded-t-sm opacity-80 transition group-hover:opacity-100"
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-1.5 flex justify-between text-[10px] font-medium text-slate-500">
                    <span>
                      {airQuality.hourlyPm25[0]?.time.split("T")[1]?.slice(0, 5)}
                    </span>
                    <span>
                      {airQuality.hourlyPm25[
                        Math.floor(airQuality.hourlyPm25.length / 2)
                      ]?.time
                        .split("T")[1]
                        ?.slice(0, 5)}
                    </span>
                    <span>
                      {airQuality.hourlyPm25[
                        airQuality.hourlyPm25.length - 1
                      ]?.time
                        .split("T")[1]
                        ?.slice(0, 5)}
                    </span>
                  </div>
                </div>
              )}
            </section>
          )
        )}

        {/* Active Persona Summary Strip */}
        <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 font-semibold text-teal-800">
              <Users className="h-3.5 w-3.5" />
              {selectedProfile.label}
            </span>
            <span>{selectedProfile.householdType}</span>
            <span className="text-slate-300">•</span>
            <span>
              Budget: <strong>{selectedProfile.budget}</strong>
            </span>
            <span className="text-slate-300">•</span>
            <span>
              Commute: <strong>{selectedProfile.commute}</strong>
            </span>
          </div>
          <span className="text-slate-400">Powered by Gemini 3.8 Flash</span>
        </section>

        {/* Recommendations Section */}
        {recLoading ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <div className="inline-flex items-center gap-3 text-sm font-medium text-slate-700">
              <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
              Generating tailored winter smog action plan for{" "}
              {selectedProfile.label} in {airQuality?.city || "your city"}...
            </div>
          </section>
        ) : recError ? (
          <section className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <h2 className="text-sm font-semibold text-amber-950">
                  AI Recommendations Unavailable
                </h2>
                <p className="text-sm text-amber-900">{recError}</p>
              </div>
            </div>
            {airQuality && (
              <button
                type="button"
                onClick={() =>
                  void fetchRecommendations(airQuality, selectedProfile)
                }
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-amber-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Gemini
              </button>
            )}
          </section>
        ) : (
          recommendations && (
            <>
              {/* Best Safe Window vs Worst Smog Window */}
              <section
                aria-label="Outdoor Timing Windows"
                className="grid gap-4 md:grid-cols-2"
              >
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-800">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    Best Safe Outdoor Window
                  </div>
                  <div className="mt-1.5 text-lg font-bold text-emerald-950">
                    {recommendations.safeWindow.timeRange}
                  </div>
                  <p className="mt-1 text-sm text-emerald-900/90">
                    {recommendations.safeWindow.reason}
                  </p>
                </div>

                <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 sm:p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-800">
                    <Flame className="h-4 w-4 text-rose-600" />
                    Worst Smog Inversion Window
                  </div>
                  <div className="mt-1.5 text-lg font-bold text-rose-950">
                    {recommendations.smogWindow.timeRange}
                  </div>
                  <p className="mt-1 text-sm text-rose-900/90">
                    {recommendations.smogWindow.reason}
                  </p>
                </div>
              </section>

              {/* 3 Action Cards Grid */}
              <section aria-label="Personalized Action Plan">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                    <Sparkles className="h-5 w-5 text-teal-600" />
                    Your 3-Step Winter Smog Action Plan
                  </h2>
                  <span className="text-xs text-slate-500">
                    Tailored to {selectedProfile.budget} budget
                  </span>
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                  {recommendations.actions.map((card) => (
                    <article
                      key={card.category}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-teal-300 hover:shadow-md"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                            {getCategoryIcon(card.category)}
                            {card.category}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getCostBadgeStyle(
                              card.costBadge
                            )}`}
                          >
                            {card.costBadge}
                          </span>
                        </div>

                        <h3 className="mt-3 text-base font-bold text-slate-900">
                          {card.title}
                        </h3>

                        <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white">
                          <Droplets className="h-3.5 w-3.5 text-teal-300" />
                          Direct Impact: {card.directImpact}
                        </div>

                        <ol className="mt-4 space-y-2 text-sm text-slate-700">
                          {card.steps.map((step, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-teal-700">
                                {idx + 1}
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      </div>

                      <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4 text-xs">
                        <div className="rounded-xl bg-slate-50 p-3 text-slate-700">
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                            <FlaskConical className="h-3.5 w-3.5 text-teal-600" />
                            Why it works:
                          </span>{" "}
                          {card.whyItWorks}
                        </div>
                        <div className="rounded-xl bg-teal-50/70 p-3 text-teal-950">
                          <span className="inline-flex items-center gap-1 font-semibold text-teal-900">
                            <Users className="h-3.5 w-3.5 text-teal-700" />
                            1,000-Family Impact:
                          </span>{" "}
                          {card.communityImpact}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>

              {/* Interactive Community Impact Simulator */}
              <section
                aria-label="Community Impact Simulator"
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6"
              >
                <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Community Impact Simulator
                    </h2>
                    <p className="text-sm text-slate-600">
                      Toggle daily habits below to see your personal PM2.5
                      protection and collective 1,000-neighbor CO₂ savings.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center">
                    <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-700">
                        Personal PM2.5 Reduction
                      </div>
                      <div className="text-2xl font-extrabold text-teal-950">
                        -{simulatorTotals.pm25ReductionPct}%
                      </div>
                    </div>

                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                        1,000-Neighbor CO₂ Saved
                      </div>
                      <div className="text-2xl font-extrabold text-emerald-950">
                        {simulatorTotals.communityCo2Kg.toLocaleString()} kg
                        <span className="ml-1 text-xs font-medium text-emerald-700">
                          /wk
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mt-4">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-300"
                      style={{
                        width: `${simulatorTotals.pm25ReductionPct}%`,
                      }}
                    />
                  </div>
                </div>

                {/* 4 Interactive Habit Toggles */}
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {recommendations.habits.map((habit) => {
                    const enabled = activeHabitIds.includes(habit.id);
                    return (
                      <button
                        key={habit.id}
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        onClick={() => toggleHabit(habit.id)}
                        className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition ${
                          enabled
                            ? "border-teal-500 bg-teal-50/50 ring-1 ring-teal-500/30"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="text-sm font-semibold text-slate-900">
                            {habit.label}
                          </div>
                          <p className="text-xs text-slate-600">
                            {habit.description}
                          </p>
                          <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-semibold">
                            <span className="rounded-md bg-teal-100 px-2 py-0.5 text-teal-800">
                              -{habit.pm25ReductionPct}% PM2.5
                            </span>
                            <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-emerald-800">
                              +{habit.co2SavedKg} kg CO₂/wk
                            </span>
                          </div>
                        </div>

                        <div
                          className={`mt-0.5 flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition ${
                            enabled ? "bg-teal-600" : "bg-slate-300"
                          }`}
                        >
                          <div
                            className={`h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                              enabled ? "translate-x-5" : "translate-x-0"
                            }`}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          )
        )}

        {/* Chat Box at the Bottom */}
        <section
          aria-label="Ask Urban Air Quality Assistant"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6"
        >
          <div className="flex flex-col gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-teal-600" />
              <h2 className="text-base font-bold text-slate-900">
                Ask About Today&apos;s Air
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Concise answers (&lt;100 words) using{" "}
              {airQuality?.city || "your city"}&apos;s live AQI &amp;{" "}
              {selectedProfile.label} profile
            </span>
          </div>

          {/* Starter question chips */}
          <div className="mt-3 flex flex-wrap gap-2">
            {STARTER_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={!airQuality || chatLoading}
                onClick={() => void sendChatQuestion(q)}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 disabled:opacity-50"
              >
                {q}
                <ArrowRight className="h-3 w-3 text-slate-400" />
              </button>
            ))}
          </div>

          {/* Conversation messages */}
          {chatMessages.length > 0 && (
            <div className="mt-4 max-h-72 space-y-3 overflow-y-auto rounded-xl bg-slate-50 p-3.5">
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-slate-900 text-white"
                        : "border border-slate-200 bg-white text-slate-800 shadow-2xs"
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}
              {chatLoading && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
                    Checking live forecast &amp; profile...
                  </div>
                </div>
              )}
            </div>
          )}

          {chatError && (
            <p className="mt-3 text-xs font-medium text-rose-700">
              {chatError}
            </p>
          )}

          <form onSubmit={handleChatSubmit} className="mt-4 flex gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={
                airQuality
                  ? `Ask anything about ${airQuality.city}'s air (e.g. "Can I jog at 7 AM?")`
                  : "Loading live air quality..."
              }
              disabled={!airQuality || chatLoading}
              aria-label="Ask a follow-up question"
              className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100"
            />
            <button
              type="submit"
              disabled={!airQuality || chatLoading || !chatInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50"
            >
              {chatLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Ask
            </button>
          </form>
        </section>
      </main>

      {showRawJson && airQuality && (
        <RawJsonModal
          data={airQuality}
          onClose={() => setShowRawJson(false)}
        />
      )}
    </div>
  );
}
