export interface HourlyPm25Point {
  time: string;
  pm25: number;
}

export interface AirQualityData {
  city: string;
  country?: string;
  admin1?: string;
  coordinates: {
    lat: number;
    lon: number;
  };
  usAqi: number;
  pm25: number;
  pm10: number;
  no2: number;
  windSpeed: number;
  temperature: number;
  hourlyPm25: HourlyPm25Point[];
  timezone: string;
  units: {
    pm25: string;
    pm10: string;
    no2: string;
    windSpeed: string;
    temperature: string;
  };
  fetchedAt: string;
}

export interface UserProfile {
  id: string;
  label: string;
  householdType: string;
  budget: "Zero-Cost" | "Low-Cost" | "Flexible";
  commute: string;
  summary: string;
}

export interface ActionCard {
  category:
    | "Low-Emission Daily Routine"
    | "Indoor Air Quality Hack"
    | "Sustainable Alternative";
  title: string;
  costBadge: "Zero-Cost" | "Low-Cost" | "Upgrade";
  steps: string[];
  directImpact: string;
  whyItWorks: string;
  communityImpact: string;
}

export interface HabitToggle {
  id: string;
  label: string;
  description: string;
  pm25ReductionPct: number;
  co2SavedKg: number;
}

export interface RecommendationsData {
  safeWindow: {
    timeRange: string;
    reason: string;
  };
  smogWindow: {
    timeRange: string;
    reason: string;
  };
  actions: ActionCard[];
  habits: HabitToggle[];
  generatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: string;
}
