# 🌫️ Urban Air Quality Assistant

> **A GenAI-powered assistant helping families and communities navigate severe winter smog and urban air pollution through real-time meteorological data, budget-aware daily routines, and quantified community impact.**

🔗 **Live Demo:** [YOUR_LIVE_VERCEL_URL](https://YOUR_LIVE_VERCEL_URL)

---

## 🚨 The Problem
Standard weather and AQI apps only show a pollution number and tell people to *"stay indoors."* They fail to answer practical, everyday questions for urban households:
- **Lack of Personalization:** A hostel student on a zero-rupee budget needs very different advice than a daily car commuter or a family with an asthmatic grandparent.
- **Blind to Winter Meteorology:** Winter smog fluctuates dramatically across the day due to shallow planetary boundary layers and temperature inversions, yet people still jog or ventilate their homes during peak morning pollution.
- **Invisible Impact:** Residents rarely see how small household choices translate into measurable indoor $\text{PM}_{2.5}$ drops or collective neighborhood emission reductions.

---

## ✨ Key Features
- **📡 100% Real-Time AQI & Weather Engine:** Fetches live `US AQI`, $\text{PM}_{2.5}$, $\text{PM}_{10}$, $\text{NO}_2$, wind speed, and temperature for any city worldwide or via browser GPS (`navigator.geolocation`), complete with a live timestamp and inspectable raw JSON payload.
- **🌡️ Winter Inversion Safe-Window Analysis:** Analyzes 24-hour $\text{PM}_{2.5}$ trends to pinpoint safe afternoon thermal-mixing windows versus high-risk morning/night inversion peaks.
- **🧠 Context-Aware GenAI Action Cards:** Powered by **Gemini 2.5 Flash** using strict JSON schemas to generate tailored recommendations across three pillars:
  1. *Low-Emission Daily Routine*
  2. *Indoor Air Quality Hack*
  3. *Sustainable Alternative*
- **💸 Zero-Cost vs. Upgrade Awareness:** Respects household budget tiers—prioritizing zero-cost hacks (wet mopping, damp-towel draft sealing, timed cross-ventilation) for budget users rather than recommending expensive purifiers.
- **🏘️ Interactive Community Impact Simulator:** Toggle everyday habits to calculate real-time personal $\text{PM}_{2.5}$ exposure reduction alongside a **1,000-Household Neighborhood Multiplier** showing collective $\text{CO}_2$ avoided.
- **💬 Live Context-Aware Assistant:** Built-in chat grounded in the user's active city AQI, wind conditions, and household profile for instant Q&A.

---

## 🛠️ Tech Stack
- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS, Lucide Icons
- **GenAI Engine:** Google Gemini API (`@google/genai` — `gemini-2.5-flash` with Structured Outputs)
- **Live Data APIs:** Open-Meteo Geocoding API, Open-Meteo Air Quality API (CAMS), Open-Meteo Weather API
- **Deployment:** Vercel

---

## 🚀 Getting Started Locally

### 1. Clone the repository
```bash
git clone [https://github.com/titax03/urban-air-quality-assistant.git](https://github.com/titax03/urban-air-quality-assistant.git)
cd urban-air-quality-assistant
