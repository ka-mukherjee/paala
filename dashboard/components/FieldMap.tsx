"use client";

import { useEffect, useMemo, useRef } from "react";
import maplibregl, { type GeoJSONSource, type Map as MapLibreMap } from "maplibre-gl";
import { t, type Lang } from "@/lib/i18n";
import type { FieldDecision } from "@/lib/types";
import { RISK_STYLE, riskLevel, type RiskLevel } from "./RiskBadge";

const KEY = process.env.NEXT_PUBLIC_LOCATION_KEY;
const REGION = process.env.NEXT_PUBLIC_AWS_REGION ?? "ap-south-1";
// Amazon Location (Maps v2) when the stack's API key is configured; OpenFreeMap otherwise, no key needed.
const STYLE_URL = KEY
  ? `https://maps.geo.${REGION}.amazonaws.com/v2/styles/Monochrome/descriptor?key=${KEY}&color-scheme=Light`
  : "https://tiles.openfreemap.org/styles/positron";

type Props = { fields: FieldDecision[]; selected: string | null; onSelect: (id: string) => void; lang: Lang };

export default function FieldMap({ fields, selected, onSelect, lang }: Props) {
  const d = t(lang);
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const select = useRef(onSelect);
  select.current = onSelect;

  const located = useMemo(() => fields.filter((f) => f.lat !== null && f.lon !== null), [fields]);
  const geojson = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(() => ({
    type: "FeatureCollection",
    features: located.map((f) => {
      const level = riskLevel(f);
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [f.lon!, f.lat!] },
        properties: {
          fieldId: f.fieldId, color: RISK_STYLE[level].dot, rank: { high: 2, watch: 1, low: 0 }[level],
          label: `${f.village} · ${d.crop(f.crop)} · ${Math.round(f.pFrost * 100)}% · ${d.risk[level]}`,
        },
      };
    }),
  }), [located, d]);

  useEffect(() => {
    if (!box.current || map.current) return;
    const m = new maplibregl.Map({ container: box.current, style: STYLE_URL, attributionControl: { compact: true } });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10 });

    m.on("load", () => {
      m.addSource("fields", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      // Higher risk draws on top; a 2px white ring keeps overlapping dots apart.
      m.addLayer({
        id: "fields", type: "circle", source: "fields",
        layout: { "circle-sort-key": ["get", "rank"] },
        paint: { "circle-radius": 7, "circle-color": ["get", "color"], "circle-stroke-width": 2, "circle-stroke-color": "#ffffff" },
      });
      m.addLayer({
        id: "selected", type: "circle", source: "fields", filter: ["==", ["get", "fieldId"], ""],
        paint: { "circle-radius": 11, "circle-color": ["get", "color"], "circle-stroke-width": 3, "circle-stroke-color": "#191919" },
      });
      m.on("click", "fields", (e) => {
        const id = e.features?.[0]?.properties?.fieldId;
        if (id) select.current(String(id));
      });
      m.on("mousemove", "fields", (e) => {
        m.getCanvas().style.cursor = "pointer";
        const f = e.features?.[0];
        if (f) popup.setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number])
          .setText(String(f.properties?.label)).addTo(m);
      });
      m.on("mouseleave", "fields", () => { m.getCanvas().style.cursor = ""; popup.remove(); });
      m.fire("paala:ready");
    });
    return () => { m.remove(); map.current = null; };
  }, []);

  // Push data and fit the view whenever the night changes.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const apply = () => {
      (m.getSource("fields") as GeoJSONSource | undefined)?.setData(geojson);
      if (located.length) {
        const b = new maplibregl.LngLatBounds();
        located.forEach((f) => b.extend([f.lon!, f.lat!]));
        m.fitBounds(b, { padding: 40, maxZoom: 10, duration: 0 });
      }
    };
    if (m.getSource("fields")) apply(); else m.once("paala:ready", apply);
  }, [geojson, located]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const apply = () => m.getLayer("selected") && m.setFilter("selected", ["==", ["get", "fieldId"], selected ?? ""]);
    if (m.getLayer("selected")) apply(); else m.once("paala:ready", apply);
  }, [selected]);

  const counts = located.reduce<Record<RiskLevel, number>>((c, f) => ({ ...c, [riskLevel(f)]: c[riskLevel(f)] + 1 }),
    { high: 0, watch: 0, low: 0 });

  return (
    <div className="relative h-[300px] overflow-hidden rounded-lg border border-slate-200 md:h-[420px] dark:border-slate-700">
      <div ref={box} className="h-full w-full" aria-label={d.map.aria} role="region" />
      {/* Top-left on phones, where the attribution bar spans the bottom edge. */}
      <div className="absolute left-2 top-2 rounded-md bg-white/95 px-3 py-2 text-xs text-slate-700 shadow-sm md:bottom-2 md:top-auto">
        {(["high", "watch", "low"] as RiskLevel[]).map((l) => (
          <div key={l} className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-full ring-2 ring-white" style={{ background: RISK_STYLE[l].dot }} />
            <span>{d.risk[l]}</span>
            <span className="ml-auto pl-3 tabular-nums text-slate-500">{counts[l]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
