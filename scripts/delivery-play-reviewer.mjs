import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

const fixture = new URL("../apps/delivery-android/app/src/androidTest/assets/reviewer-route.json", import.meta.url);
const expected = JSON.parse(readFileSync(fixture, "utf8"));

// Compare only synthetic data in memory. An empty dispatch queue is never proof
// of isolation. Require an authenticated denial and a separate read-only view.
export function checkReviewerSnapshot(input) {
    if (!input || typeof input !== "object") return "INVALID_INPUT";
    if ("dashboard" in input) {
        return input.dashboard?.batches?.length ? "DISPATCH_VISIBLE" : "UNRESTRICTED_DRIVER";
    }
    const { dashboardStatus, phoneStops, projection } = input;
    if (dashboardStatus !== 403 || Object.keys(input).length !== 3) return "NOT_RESTRICTED";
    const route = projection?.route;
    if (!Number.isFinite(Date.parse(projection?.generatedAt)) ||
        typeof route?.id !== "string" || !/^route:[\w-]{32}$/.test(route.id) ||
        !Number.isSafeInteger(route.revision) || route.revision < 0 ||
        !Array.isArray(route.stops) || route.stops.length !== expected.route.stops.length ||
        !Array.isArray(phoneStops) || phoneStops.length !== route.stops.length) return "UNEXPECTED_RUN";

    // Preserve all fields for strict comparison. Only opaque identifiers,
    // revision, generation time and positive route estimates may vary.
    const normalized = structuredClone(expected);
    normalized.generatedAt = projection.generatedAt;
    normalized.route.id = route.id;
    normalized.route.revision = route.revision;
    const seen = new Set();
    for (const [index, reference] of normalized.route.stops.entries()) {
        const stop = route.stops[index];
        if (typeof stop?.navigationId !== "string" || !/^delivery:[\w-]{24}$/.test(stop.navigationId) ||
            seen.has(stop.navigationId) ||
            ![stop.travelSeconds, stop.distanceMeters].every(n => Number.isSafeInteger(n) && n > 0) ||
            !isDeepStrictEqual(phoneStops[index], {
                sequence: reference.sequence,
                address: reference.address,
                minutes: Math.ceil(stop.travelSeconds / 60),
            })) return "UNEXPECTED_STOP";
        seen.add(stop.navigationId);
        reference.navigationId = stop.navigationId;
        reference.travelSeconds = stop.travelSeconds;
        reference.distanceMeters = stop.distanceMeters;
    }
    normalized.route.currentNavigationId = normalized.route.stops[0].navigationId;
    return isDeepStrictEqual(projection, normalized) ? "SNAPSHOT_MATCH" : "UNEXPECTED_PROJECTION";
}

if (import.meta.main) {
    let result = "INVALID_INPUT";
    try {
        result = checkReviewerSnapshot(JSON.parse(readFileSync(0, "utf8")));
    } catch {
        // Syntax errors can include excerpts of private input.
    }
    console.log(result);
    if (result !== "SNAPSHOT_MATCH") process.exitCode = 1;
}
