import { readFileSync } from "node:fs";

const fixture = new URL("../apps/delivery-android/app/src/androidTest/assets/reviewer-route.json", import.meta.url);
const expected = JSON.parse(readFileSync(fixture, "utf8")).route.stops;

// Check synthetic snapshots in memory only. Do not retain, log or echo either payload.
// A matching snapshot cannot prove isolation between requests or protect other endpoints.
export function checkReviewerSnapshot({ dashboard, projection } = {}) {
    if (dashboard?.kind !== "driver" || dashboard.user?.role !== "driver") return "WRONG_ROLE";
    if (!Array.isArray(dashboard.batches) || dashboard.batches.length) return "DISPATCH_VISIBLE";
    const run = dashboard.activeRun;
    const route = projection?.route;
    if (projection?.schemaVersion !== 1 || run?.state !== "active" || route?.state !== "active" ||
        run.reroutePending !== false || route.reroutePending !== false ||
        !Number.isInteger(route.revision) || run.routeRevision !== route.revision ||
        run.location !== null || run.deliveryCount !== expected.length ||
        !Array.isArray(run.stops) || run.stops.length !== expected.length ||
        !Array.isArray(route.stops) || route.stops.length !== expected.length) return "UNEXPECTED_RUN";
    const seen = new Set();
    for (const [index, reference] of expected.entries()) {
        const stop = route.stops[index];
        const phone = run.stops[index];
        if (!stop || !phone || Object.keys(stop).length !== Object.keys(reference).length ||
            Object.keys(stop).some(key => !Object.hasOwn(reference, key)) ||
            typeof stop.navigationId !== "string" || !stop.navigationId || seen.has(stop.navigationId) ||
            (stop.navigationId === route.currentNavigationId) !== (index === 0) ||
            stop.kind !== reference.kind || stop.sequence !== reference.sequence ||
            stop.label !== reference.label || stop.actionState !== reference.actionState ||
            stop.address !== reference.address || stop.latitude !== reference.latitude ||
            stop.longitude !== reference.longitude || phone.address !== reference.address ||
            phone.isCurrent !== (index === 0) || phone.actionState !== reference.actionState ||
            phone.deliveryCount !== 1 || phone.deliveredAt !== null ||
            ![stop.travelSeconds, stop.distanceMeters].some(n => Number.isInteger(n) && n > 0)) {
            return "UNEXPECTED_STOP";
        }
        seen.add(stop.navigationId);
        if (!Array.isArray(phone.deliveries) || phone.deliveries.length !== 1 ||
            [phone, phone.deliveries[0]].some(item => !item ||
                item.contactName !== "Gredice test " + reference.sequence ||
                item.phone !== "-" || item.addressLabel !== "Test" ||
                item.requestNotes !== null || item.deliveryNotes !== null)) return "UNEXPECTED_CONTACT";
    }
    return "SNAPSHOT_MATCH";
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
