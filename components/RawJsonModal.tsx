"use client";

import { useState } from "react";
import { Check, Copy, X } from "lucide-react";
import type { AirQualityData } from "@/lib/types";

interface RawJsonModalProps {
  data: AirQualityData;
  onClose: () => void;
}

export function RawJsonModal({ data, onClose }: RawJsonModalProps) {
  const [copied, setCopied] = useState(false);
  const formatted = JSON.stringify(data, null, 2);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in some contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="raw-json-title"
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2
              id="raw-json-title"
              className="text-sm font-semibold text-slate-900"
            >
              Live Open-Meteo API Response (/api/air-quality)
            </h2>
            <p className="text-xs text-slate-500">
              Fetched at {new Date(data.fetchedAt).toLocaleString()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy JSON
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close raw JSON viewer"
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <pre className="overflow-auto bg-slate-950 p-5 font-mono text-xs leading-relaxed text-emerald-300">
          {formatted}
        </pre>
      </div>
    </div>
  );
}
