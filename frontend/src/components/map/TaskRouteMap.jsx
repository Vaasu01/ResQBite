import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { DEFAULT_MAP_CENTER } from "@utils/constants.js";
import { GoogleMap, MarkerF, PolylineF } from "@react-google-maps/api";
import { useMap, GOOGLE_MAPS_DARK_STYLE } from "@contexts/MapContext.jsx";
import { ErrorBoundary } from "@components/ui/ErrorBoundary.jsx";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { lockRouteDistance } from "@utils/distanceUtils.js";

/** Haversine distance in metres */
function distMetres(a, b) {
  if (!a || !b) return 0;
  const R = 6_371_000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Generate a smooth quadratic Bézier arc between two lat/lng points.
 * Used only for the last-mile dotted connector when a pin is truly off-road.
 */
function bezierArc(from, to, steps = 12) {
  const midLat = (from.lat + to.lat) / 2;
  const midLng = (from.lng + to.lng) / 2;
  const dLat   = to.lat - from.lat;
  const dLng   = to.lng - from.lng;
  const ctrl   = { lat: midLat - dLng * 0.2, lng: midLng + dLat * 0.2 };
  const pts    = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    pts.push({
      lat: u * u * from.lat + 2 * u * t * ctrl.lat + t * t * to.lat,
      lng: u * u * from.lng + 2 * u * t * ctrl.lng + t * t * to.lng,
    });
  }
  return pts;
}

/**
 * TaskRouteMap
 *
 * Strategy
 * ─────────
 * 1. Compute the main road-following route via Google Directions (primary) or
 *    OSRM (fallback). Single route, no alternatives.
 *
 * 2. After receiving the route geometry, check whether the polyline's terminal
 *    endpoints reach each pin (pickup / dropoff). A "gap" exists when the
 *    nearest polyline point to a pin is more than GAP_THRESHOLD metres away
 *    AND is a terminal point (first or last).
 *
 * 3. For each gap:
 *    a. FORCE the route path to include the exact pin coordinate — this extends
 *       the solid blue line directly to the pin over whatever terrain exists.
 *       The segment from the route endpoint to the pin is drawn as a solid line.
 *    b. If the gap is very large (>150 m, pin is clearly unreachable by road),
 *       draw the last segment as a curved dotted arc instead.
 *
 * This guarantees the blue line always visually reaches each pin.
 *
 * Routing states (controlled by volunteer.status)
 * ──────────────────────────────────────────────
 * No volunteer (null) or terminal  → Pickup → Dropoff (frozen static display)
 * assigned                         → Vol(live) → Pickup   (live, recalculates on move >30m)
 * picked_up                        → Vol(live) → Dropoff  (live, recalculates on move >30m)
 *
 * The frozen acceptance-time route (initialLat/Lng) is used ONLY for the
 * distance/stipend calculation via onRouteCalculated — never shown on the map.
 * The displayed route is always computed from the volunteer's current live position.
 */

// Minimum volunteer movement (metres) before the live route recalculates.
const LIVE_ROUTE_THRESHOLD = 30;

export function TaskRouteMap({
  pickup,
  delivery,
  volunteer,
  height = "420px",
  onRouteCalculated,
  routeFrozen = false,   // true when DB already has totalTripDistance — never call onRouteCalculated
}) {
  const { isLoaded, loadError } = useMap();
  const [mapRef,     setMapRef]     = useState(null);
  const [solidPaths, setSolidPaths] = useState([]); // array of {lat,lng}[] — all solid segments
  const [dottedArcs, setDottedArcs] = useState([]); // array of {lat,lng}[] — dotted connectors

  // ── Live route state (separate from the frozen acceptance-time route) ─────
  // Used only for assigned / picked_up statuses.
  // Does not affect onRouteCalculated or any distance/stipend logic.
  const [liveSolidPaths, setLiveSolidPaths] = useState([]);
  const [liveDottedArcs, setLiveDottedArcs] = useState([]);
  // Tracks the volunteer position at which the live route was last fetched.
  const liveRouteCalcPosRef = useRef(null);
  const liveRouteKeyRef     = useRef(null);

  const lastKeyRef  = useRef(null);
  const timerRef    = useRef(null);
  const reportedRef = useRef(false);
  // Keep onRouteCalculated in a ref so the routing effect never depends on it —
  // without this, a new function reference (caused by parent re-render) would
  // re-run the routing effect and cause an infinite route-recompute loop.
  const onRouteCalculatedRef = useRef(onRouteCalculated);
  useEffect(() => { onRouteCalculatedRef.current = onRouteCalculated; }, [onRouteCalculated]);

  const isDark =
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("dark");

  // ── Normalise inputs ─────────────────────────────────────────────────────
  const pLat = pickup?.lat    != null ? Number(pickup.lat)    : null;
  const pLng = pickup?.lng    != null ? Number(pickup.lng)    : null;
  const dLat = delivery?.lat  != null ? Number(delivery.lat)  : null;
  const dLng = delivery?.lng  != null ? Number(delivery.lng)  : null;

  // Live volunteer position — used ONLY for the marker, not for routing
  const vLat = volunteer?.lat != null ? Number(volunteer.lat) : null;
  const vLng = volunteer?.lng != null ? Number(volunteer.lng) : null;

  // Acceptance-time volunteer position — used for the FROZEN route geometry.
  // Falls back to live position if initialLat/Lng are not provided.
  const riLat = volunteer?.initialLat != null ? Number(volunteer.initialLat)
               : volunteer?.lat       != null ? Number(volunteer.lat)       : null;
  const riLng = volunteer?.initialLng != null ? Number(volunteer.initialLng)
               : volunteer?.lng       != null ? Number(volunteer.lng)       : null;

  const hasP  = pLat  != null && !isNaN(pLat)  && pLng  != null && !isNaN(pLng);
  const hasD  = dLat  != null && !isNaN(dLat)  && dLng  != null && !isNaN(dLng);
  const hasRI = riLat != null && !isNaN(riLat) && riLng != null && !isNaN(riLng);

  const status     = (volunteer?.status || "").toLowerCase();
  const TERMINAL   = ["delivered", "rejected", "rejected_at_pickup", "ngo_rejected", "cancelled", "expired"];
  const isTerminal = TERMINAL.includes(status);

  // hasV: true only when volunteer has valid coords AND delivery is still active.
  // Terminal states → hide yellow marker and remove volunteer leg from route.
  const hasV = vLat != null && !isNaN(vLat) && vLng != null && !isNaN(vLng) && !isTerminal;

  // ── Map centre ────────────────────────────────────────────────────────────
  // Stable center based on fixed task endpoints — live volunteer position excluded
  // so live GPS updates never cause @react-google-maps/api to call setCenter()
  const mapCenter = useMemo(() => {
    if (hasP && hasD) return { lat: (pLat + dLat) / 2, lng: (pLng + dLng) / 2 };
    if (hasP)  return { lat: pLat, lng: pLng };
    if (hasD)  return { lat: dLat, lng: dLng };
    if (hasRI) return { lat: riLat, lng: riLng };
    return DEFAULT_MAP_CENTER;
  }, [hasP, pLat, pLng, hasD, dLat, dLng, hasRI, riLat, riLng]);

  const hasFittedRef = useRef(false);
  const hasFittedRouteRef = useRef(false);
  const userInteractedRef = useRef(false);

  // Reset flags if task endpoints change
  const routeKey = `${pLat},${pLng}|${dLat},${dLng}`;
  const prevRouteKeyRef = useRef(routeKey);
  if (prevRouteKeyRef.current !== routeKey) {
    prevRouteKeyRef.current = routeKey;
    hasFittedRef.current = false;
    hasFittedRouteRef.current = false;
    userInteractedRef.current = false;
  }

  const fitBoundsToRoute = useCallback((mapInstance, paths = solidPaths) => {
    const targetMap = mapInstance || mapRef;
    if (!targetMap || !window.google?.maps) return;
    const b = new window.google.maps.LatLngBounds();
    let n = 0;
    if (hasP) { b.extend({ lat: pLat, lng: pLng }); n++; }
    if (hasD) { b.extend({ lat: dLat, lng: dLng }); n++; }
    if (hasRI) { b.extend({ lat: riLat, lng: riLng }); n++; }
    paths.forEach((seg) => seg.forEach((pt) => { b.extend(pt); n++; }));
    if (n > 0) {
      targetMap.fitBounds(b, { top: 60, right: 60, bottom: 60, left: 60 });
      hasFittedRef.current = true;
    }
  }, [mapRef, hasP, pLat, pLng, hasD, dLat, dLng, hasRI, riLat, riLng, solidPaths]);

  // Fit bounds immediately on map load to avoid flash at zoom 13 before jumping
  const onMapLoad = useCallback((m) => {
    setMapRef(m);
    if (!hasFittedRef.current) {
      fitBoundsToRoute(m);
    }
  }, [fitBoundsToRoute]);

  // ── Fit bounds once when the polyline route geometry is computed ───────────
  // Note: live volunteer coords (vLat, vLng) are deliberately excluded.
  // When volunteer moves, only their pin moves — map camera and zoom are preserved.
  useEffect(() => {
    if (!mapRef || !window.google?.maps || userInteractedRef.current) return;
    if (solidPaths.length > 0 && !hasFittedRouteRef.current) {
      fitBoundsToRoute(mapRef, solidPaths);
      hasFittedRouteRef.current = true;
    }
  }, [mapRef, solidPaths, fitBoundsToRoute]);

  // ── Waypoints for routing ─────────────────────────────────────────────────
  // The route is FROZEN at acceptance time and never changes.
  // Status changes (pickup done, delivered) only move the volunteer marker —
  // they never alter the route geometry.
  //
  //   No volunteer (unassigned / delivered) → Pickup → Dropoff
  //   Volunteer present (any active status) → Vol → Pickup → Dropoff
  //
  // Vol → Pickup → Dropoff is always the full acceptance-time route shown on
  // all maps. The volunteer marker simply moves along it as delivery progresses.
  const buildWaypoints = useCallback(() => {
    if (!hasP || !hasD) return null;
    if (!hasRI)
      // No assigned volunteer: show only the static pickup→dropoff leg
      return [{ lat: pLat, lng: pLng }, { lat: dLat, lng: dLng }];
    // Volunteer present: always show full Vol(acceptance) → Pickup → Dropoff
    return [
      { lat: riLat, lng: riLng },
      { lat: pLat,  lng: pLng  },
      { lat: dLat,  lng: dLng  },
    ];
  // NOTE: riLat/riLng are the FROZEN acceptance coords — they don't change.
  // vLat/vLng (live position) deliberately excluded from deps so live movement
  // never triggers a route recompute.
  }, [hasP, hasD, hasRI, pLat, pLng, dLat, dLng, riLat, riLng]);

  // ── Gap analysis & path completion ───────────────────────────────────────
  /**
   * Given the raw route polyline and the original waypoint pins, extend the
   * path so every pin is actually reached.
   *
   * Returns:
   *   solidPaths — array of coordinate arrays to render as solid lines
   *   dottedArcs — array of coordinate arrays to render as dotted arcs
   */
  const closePinGaps = (routePath, pins) => {
    const GAP_SOLID  = 150;  // metres: below this, extend solid line to pin
    const GAP_DOTTED = 20;   // metres: below this, no connector needed at all

    const solids  = [routePath]; // start with the main route
    const dotteds = [];

    for (const pin of pins) {
      // Find nearest point on the current combined solid path
      let allPts = solids.flat();
      let minD = Infinity, closest = allPts[0], closestIdx = 0, isFirst = false;

      allPts.forEach((pt, i) => {
        const d = distMetres(pt, pin);
        if (d < minD) { minD = d; closest = pt; closestIdx = i; }
      });

      isFirst = closestIdx === 0;
      const isLast = closestIdx === allPts.length - 1;

      // Gap is negligible — already there
      if (minD <= GAP_DOTTED) continue;

      // Only act on terminal endpoints
      if (!isFirst && !isLast) continue;

      if (minD <= GAP_SOLID) {
        // Small-to-medium gap: extend solid blue line straight to the pin
        // (this draws through whatever terrain exists — road or otherwise)
        if (isLast) {
          solids.push([closest, pin]);
        } else {
          solids.unshift([pin, closest]);
        }
      } else {
        // Large gap: pin is clearly unreachable by road — curved dotted arc
        dotteds.push(bezierArc(closest, pin));
      }
    }

    return { solids, dotteds };
  };

  // ── Routing effect ────────────────────────────────────────────────────────
  useEffect(() => {
    const wpts = buildWaypoints();
    if (!wpts) return;

    const key = wpts.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join("|");
    if (key === lastKeyRef.current) return;
    lastKeyRef.current  = key;
    reportedRef.current = false;

    setSolidPaths([]);
    setDottedArcs([]);
    if (timerRef.current) clearTimeout(timerRef.current);

    // The pins we need to guarantee are reached
    const pins = [
      hasP ? { lat: pLat, lng: pLng } : null,
      hasD ? { lat: dLat, lng: dLng } : null,
    ].filter(Boolean);

    const commit = (routePath, totalKm) => {
      const { solids, dotteds } = closePinGaps(routePath, pins);
      setSolidPaths(solids);
      setDottedArcs(dotteds);

      // If the route is already frozen in the DB, never call onRouteCalculated.
      // This prevents the map re-computing a different distance on each page open.
      if (routeFrozen || reportedRef.current) return;
      reportedRef.current = true;
      for (let i = 0; i < wpts.length - 1; i++) {
        lockRouteDistance(
          wpts[i].lat, wpts[i].lng,
          wpts[i + 1].lat, wpts[i + 1].lng,
          Math.round((totalKm / (wpts.length - 1)) * 10) / 10
        );
      }
      timerRef.current = setTimeout(
        () => onRouteCalculatedRef.current?.({ totalTripKm: totalKm }),
        400
      );
    };

    // ── OSRM (primary — always returns shortest driving distance) ─────────
    // OSRM is used as primary because it explicitly optimises for shortest
    // distance, giving a consistent result every time for the same waypoints.
    // Google Directions defaults to fastest time which can vary with traffic.
    const fetchOsrm = async () => {
      try {
        const coordStr = wpts.map((p) => `${p.lng},${p.lat}`).join(";");
        const res = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${coordStr}` +
          `?overview=full&geometries=geojson&alternatives=false`
        );
        if (!res.ok) throw new Error(`OSRM ${res.status}`);
        const data  = await res.json();
        const route = data?.routes?.[0];
        if (!route?.geometry?.coordinates?.length) throw new Error("No route geometry");
        const path = route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng }));
        commit(path, Math.round((route.distance / 1000) * 10) / 10);
        return true; // success
      } catch (_) {
        return false; // fall through to Google
      }
    };

    // ── Google Directions (fallback when OSRM fails) ───────────────────────
    const fetchGoogle = () => {
      const origin   = wpts[0];
      const dest     = wpts[wpts.length - 1];
      const midStops = wpts.slice(1, -1).map((p) => ({ location: p, stopover: true }));

      new window.google.maps.DirectionsService().route(
        {
          origin,
          destination:              dest,
          waypoints:                midStops,
          travelMode:               window.google.maps.TravelMode.DRIVING,
          provideRouteAlternatives: false,
        },
        (result, status) => {
          if (status !== window.google.maps.DirectionsStatus.OK || !result?.routes?.[0]) return;
          const route = result.routes[0];
          const path  = (route.overview_path || []).map((pt) => ({
            lat: pt.lat(), lng: pt.lng(),
          }));
          if (!path.length) return;
          const totalMeters = route.legs.reduce((s, l) => s + l.distance.value, 0);
          commit(path, Math.round((totalMeters / 1000) * 10) / 10);
        }
      );
    };

    // Always try OSRM first for consistent shortest route.
    // Fall back to Google if OSRM fails (network issue, server down).
    fetchOsrm().then((ok) => {
      if (!ok && isLoaded && window.google?.maps) {
        fetchGoogle();
      }
    });

    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [buildWaypoints, isLoaded, routeFrozen]);

  // ── Live route effect ─────────────────────────────────────────────────────
  // Runs independently of the frozen route effect above.
  // Only active when status is "assigned" or "picked_up" AND volunteer has live coords.
  // Determines destination: "assigned" → Pickup, "picked_up" → Dropoff.
  // Recalculates only when volunteer moves more than LIVE_ROUTE_THRESHOLD metres.
  // Never touches onRouteCalculated, routeFrozen, or any distance/stipend logic.
  useEffect(() => {
    const liveStatus = (volunteer?.status || "").toLowerCase();
    const isLiveActive = liveStatus === "assigned" || liveStatus === "picked_up";

    if (!isLiveActive || !hasV) {
      // Clear live paths when not in an active live-route status
      setLiveSolidPaths([]);
      setLiveDottedArcs([]);
      liveRouteCalcPosRef.current = null;
      liveRouteKeyRef.current     = null;
      return;
    }

    // Volunteer live position
    const volPos = { lat: vLat, lng: vLng };

    // Destination: Pickup when assigned (heading to collect food),
    //              Dropoff when picked_up (heading to deliver food).
    const dest = liveStatus === "assigned"
      ? (hasP ? { lat: pLat, lng: pLng } : null)
      : (hasD ? { lat: dLat, lng: dLng } : null);

    if (!dest) return;

    // Threshold check: skip recalculation if volunteer hasn't moved enough
    const lastCalcPos = liveRouteCalcPosRef.current;
    if (lastCalcPos) {
      const moved = distMetres(lastCalcPos, volPos);
      if (moved < LIVE_ROUTE_THRESHOLD) return;
    }

    // Deduplication key — recalculate only when vol position changes meaningfully
    const liveKey = `${vLat.toFixed(4)},${vLng.toFixed(4)}|${dest.lat.toFixed(4)},${dest.lng.toFixed(4)}`;
    if (liveKey === liveRouteKeyRef.current) return;

    // Record position and key before fetching to prevent duplicate calls
    liveRouteCalcPosRef.current = volPos;
    liveRouteKeyRef.current     = liveKey;

    const wpts = [volPos, dest];
    const pins = [volPos, dest];

    const commitLive = (routePath) => {
      const { solids, dotteds } = closePinGaps(routePath, pins);
      setLiveSolidPaths(solids);
      setLiveDottedArcs(dotteds);
    };

    // OSRM primary — shortest driving route, no alternatives
    const fetchLiveOsrm = async () => {
      try {
        const coordStr = wpts.map((p) => `${p.lng},${p.lat}`).join(";");
        const res = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${coordStr}` +
          `?overview=full&geometries=geojson&alternatives=false`
        );
        if (!res.ok) throw new Error(`OSRM ${res.status}`);
        const data  = await res.json();
        const route = data?.routes?.[0];
        if (!route?.geometry?.coordinates?.length) throw new Error("No route geometry");
        const path = route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng }));
        commitLive(path);
        return true;
      } catch (_) {
        return false;
      }
    };

    // Google Directions fallback
    const fetchLiveGoogle = () => {
      if (!isLoaded || !window.google?.maps) return;
      new window.google.maps.DirectionsService().route(
        {
          origin:                   wpts[0],
          destination:              wpts[1],
          waypoints:                [],
          travelMode:               window.google.maps.TravelMode.DRIVING,
          provideRouteAlternatives: false,
        },
        (result, status) => {
          if (status !== window.google.maps.DirectionsStatus.OK || !result?.routes?.[0]) return;
          const route = result.routes[0];
          const path  = (route.overview_path || []).map((pt) => ({
            lat: pt.lat(), lng: pt.lng(),
          }));
          if (!path.length) return;
          commitLive(path);
        }
      );
    };

    fetchLiveOsrm().then((ok) => {
      if (!ok && isLoaded && window.google?.maps) {
        fetchLiveGoogle();
      }
    });
  // vLat/vLng drive recalculation — that's intentional for live tracking.
  // pLat/pLng/dLat/dLng are stable task endpoints that don't change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volunteer?.status, vLat, vLng, hasV, hasP, pLat, pLng, hasD, dLat, dLng, isLoaded]);

  // ── Error state ───────────────────────────────────────────────────────────
  if (loadError) {
    return (
      <div className="bg-red-50 text-red-700 p-4 rounded-xl text-xs border border-red-200">
        Error loading Google Maps. Please check your API key.
      </div>
    );
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <ErrorBoundary>
      <div
        className="h-[300px] sm:h-[420px] rounded-xl overflow-hidden border border-gray-300 shadow-sm relative z-0"
      >
        {!isLoaded ? (
          <div className="w-full h-full bg-gray-100 dark:bg-dark-surface flex items-center justify-center text-xs text-gray-500">
            <ArrowPathIcon className="w-5 h-5 animate-spin mr-2" />
            Loading Route Map…
          </div>
        ) : (
          <GoogleMap
            mapContainerStyle={{ width: "100%", height: "100%" }}
            center={mapCenter}
            zoom={13}
            onLoad={onMapLoad}
            onDragStart={() => { userInteractedRef.current = true; }}
            options={{
              styles:            isDark ? GOOGLE_MAPS_DARK_STYLE : [],
              fullscreenControl: false,
              streetViewControl: false,
              mapTypeControl:    false,
              gestureHandling:   "greedy",
            }}
          >
            {/* ── Route polylines ──────────────────────────────────────────
                Live route (assigned / picked_up): Vol → Pickup or Vol → Dropoff.
                Static route (all other states):   Pickup → Dropoff.
                Only one set is shown at a time — never both simultaneously.    */}

            {(() => {
              const liveStatus = (volunteer?.status || "").toLowerCase();
              const showLive   = (liveStatus === "assigned" || liveStatus === "picked_up") && hasV;
              const activeSolids = showLive ? liveSolidPaths : solidPaths;
              const activeDotted = showLive ? liveDottedArcs : dottedArcs;
              return (
                <>
                  {/* ── Solid route segments ── */}
                  {activeSolids.map((seg, i) => (
                    <PolylineF
                      key={`solid-${i}`}
                      path={seg}
                      options={{ strokeColor: "#2563eb", strokeOpacity: 0.9, strokeWeight: 5 }}
                    />
                  ))}

                  {/* ── Curved dotted arcs (only for truly unreachable pins) ── */}
                  {activeDotted.map((pts, i) => (
                    <PolylineF
                      key={`dot-${i}`}
                      path={pts}
                      options={{
                        strokeColor:   "#2563eb",
                        strokeOpacity: 0,
                        strokeWeight:  1,
                        icons: [{
                          icon: {
                            path:          window.google?.maps?.SymbolPath?.CIRCLE ?? 0,
                            fillColor:     "#2563eb",
                            fillOpacity:   0.85,
                            strokeColor:   "#ffffff",
                            strokeWeight:  1,
                            scale:         3,
                          },
                          offset: "0%",
                          repeat: "14px",
                        }],
                      }}
                    />
                  ))}
                </>
              );
            })()}

            {/* ── Pickup — green ── */}
            {hasP && (
              <MarkerF
                position={{ lat: pLat, lng: pLng }}
                icon={window.google?.maps?.SymbolPath?.CIRCLE != null ? {
                  path: window.google.maps.SymbolPath.CIRCLE, scale: 10,
                  fillColor: "#16a34a", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3,
                } : undefined}
              />
            )}

            {/* ── Dropoff — blue ── */}
            {hasD && (
              <MarkerF
                position={{ lat: dLat, lng: dLng }}
                icon={window.google?.maps?.SymbolPath?.CIRCLE != null ? {
                  path: window.google.maps.SymbolPath.CIRCLE, scale: 10,
                  fillColor: "#2563eb", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3,
                } : undefined}
              />
            )}

            {/* ── Volunteer — amber ── */}
            {hasV && (
              <MarkerF
                position={{ lat: vLat, lng: vLng }}
                icon={window.google?.maps?.SymbolPath?.CIRCLE != null ? {
                  path: window.google.maps.SymbolPath.CIRCLE, scale: 11,
                  fillColor: "#f59e0b", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3,
                } : undefined}
              />
            )}
          </GoogleMap>
        )}
      </div>
    </ErrorBoundary>
  );
}

export default TaskRouteMap;
