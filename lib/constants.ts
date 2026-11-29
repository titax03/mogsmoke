import type { HabitToggle, UserProfile } from "./types";

export const DEMO_PERSONAS: UserProfile[] = [
  {
    id: "budget-family",
    label: "Budget Family",
    householdType: "Family of 4 (2 children, 1 elderly parent) in an apartment",
    budget: "Zero-Cost",
    commute: "Walking & local public bus",
    summary: "Prioritizes zero/low-cost indoor protection for kids and seniors.",
  },
  {
    id: "car-commuter",
    label: "Car Commuter",
    householdType: "Working couple in a suburban home",
    budget: "Flexible",
    commute: "45-min daily solo petrol car commute in peak traffic",
    summary: "Can shift commute modes, optimize cabin air, and invest in upgrades.",
  },
  {
    id: "hostel-student",
    label: "Hostel Student",
    householdType: "University student living in a shared dorm room",
    budget: "Low-Cost",
    commute: "Bicycle & metro rail to campus",
    summary: "Small shared room, tight budget, outdoor campus movement.",
  },
];

export interface AqiSeverity {
  label: string;
  guidance: string;
  badgeClass: string;
  bannerClass: string;
  accentTextClass: string;
  barColor: string;
}

export function getAqiSeverity(usAqi: number): AqiSeverity {
  if (usAqi <= 50) {
    return {
      label: "Good",
      guidance: "Air quality is satisfactory with minimal health risk.",
      badgeClass: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30",
      bannerClass:
        "from-emerald-50 via-teal-50/70 to-white border-emerald-200",
      accentTextClass: "text-emerald-700",
      barColor: "#10b981",
    };
  }
  if (usAqi <= 100) {
    return {
      label: "Moderate",
      guidance: "Acceptable air; unusually sensitive groups should limit prolonged exertion.",
      badgeClass: "bg-amber-500/15 text-amber-800 border-amber-500/30",
      bannerClass:
        "from-amber-50 via-yellow-50/70 to-white border-amber-200",
      accentTextClass: "text-amber-700",
      barColor: "#f59e0b",
    };
  }
  if (usAqi <= 150) {
    return {
      label: "Unhealthy for Sensitive Groups",
      guidance: "Children, seniors, and asthma sufferers should reduce outdoor exertion.",
      badgeClass: "bg-orange-500/15 text-orange-800 border-orange-500/30",
      bannerClass:
        "from-orange-50 via-amber-50/60 to-white border-orange-200",
      accentTextClass: "text-orange-700",
      barColor: "#f97316",
    };
  }
  if (usAqi <= 200) {
    return {
      label: "Unhealthy",
      guidance: "Everyone may experience health effects; shift workouts indoors and wear N95 outdoors.",
      badgeClass: "bg-rose-500/15 text-rose-800 border-rose-500/30",
      bannerClass: "from-rose-50 via-orange-50/60 to-white border-rose-200",
      accentTextClass: "text-rose-700",
      barColor: "#ef4444",
    };
  }
  if (usAqi <= 300) {
    return {
      label: "Very Unhealthy",
      guidance: "Health alert: avoid outdoor exercise, seal drafty windows, and filter indoor air.",
      badgeClass: "bg-purple-500/15 text-purple-800 border-purple-500/30",
      bannerClass:
        "from-purple-50 via-rose-50/60 to-white border-purple-200",
      accentTextClass: "text-purple-700",
      barColor: "#9333ea",
    };
  }
  return {
    label: "Hazardous",
    guidance: "Emergency smog conditions: stay indoors, run filtration, and avoid all outdoor exertion.",
    badgeClass: "bg-red-900/15 text-red-950 border-red-900/30",
    bannerClass: "from-red-100 via-rose-50 to-white border-red-300",
    accentTextClass: "text-red-900",
    barColor: "#7f1d1d",
  };
}

export interface CommunityImpactSummary {
  pm25ReductionPct: number;
  communityCo2Kg: number;
}

export const MAX_PM25_REDUCTION_PCT = 85;
export const COMMUNITY_NEIGHBOR_COUNT = 1000;

/**
 * Computes combined personal PM2.5 reduction (capped at 85%) and
 * collective 1,000-household weekly CO2 savings for active habits.
 */
export function calculateCommunityImpact(
  habits: HabitToggle[],
  activeHabitIds: string[]
): CommunityImpactSummary {
  if (!habits.length || !activeHabitIds.length) {
    return { pm25ReductionPct: 0, communityCo2Kg: 0 };
  }

  const activeSet = new Set(activeHabitIds);
  const active = habits.filter((h) => activeSet.has(h.id));
  const rawPct = active.reduce((sum, h) => sum + h.pm25ReductionPct, 0);
  const householdCo2 = active.reduce((sum, h) => sum + h.co2SavedKg, 0);

  return {
    pm25ReductionPct: Math.min(MAX_PM25_REDUCTION_PCT, Math.round(rawPct)),
    communityCo2Kg: Math.round(householdCo2 * COMMUNITY_NEIGHBOR_COUNT),
  };
}
