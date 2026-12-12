import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkReviewerSnapshot } from "./delivery-play-reviewer.mjs";

function snapshot() {
    const projection = JSON.parse(readFileSync(new URL(
        "../apps/delivery-android/app/src/androidTest/assets/reviewer-route.json", import.meta.url,
    ), "utf8"));
    const stops = projection.route.stops.map(stop => {
        const contact = { contactName: "Gredice test " + stop.sequence, phone: "-",
            addressLabel: "Test", requestNotes: null, deliveryNotes: null };
        return { ...contact, address: stop.address, isCurrent: stop.actionState === "current",
            actionState: stop.actionState, deliveryCount: 1, deliveredAt: null, deliveries: [contact] };
    });
    return { projection, dashboard: { kind: "driver", user: { role: "driver" }, batches: [],
        activeRun: { state: "active", location: null, deliveryCount: 2, routeRevision: 1,
            reroutePending: false, stops } } };
}

test("a synthetic route alone does not establish isolated phone access", () => {
    const data = snapshot();
    assert.equal(checkReviewerSnapshot(data), "SNAPSHOT_MATCH");
    data.dashboard.batches.push({ orders: [{ contactName: "PRIVATE_SENTINEL" }] });
    assert.equal(checkReviewerSnapshot(data), "DISPATCH_VISIBLE");
});

test("rejects broader roles, different or stale stops, contact data and unexpected fields", () => {
    for (const corrupt of [
        data => { data.dashboard.user.role = "admin"; },
        data => { data.dashboard.activeRun.location = {}; },
        data => { data.dashboard.activeRun.stops[1].deliveries[0].phone = "PRIVATE_SENTINEL"; },
        data => { data.projection.route.revision++; },
        data => { data.projection.route.stops.reverse(); },
        data => { data.projection.route.stops[1].latitude = 0; },
        data => { data.projection.route.stops[0].extra = "PRIVATE_SENTINEL"; },
    ]) {
        const data = snapshot();
        corrupt(data);
        assert.notEqual(checkReviewerSnapshot(data), "SNAPSHOT_MATCH");
    }
});

test("never echoes input on invalid JSON or a failed isolation check", () => {
    const entry = new URL("./delivery-play-reviewer.mjs", import.meta.url);
    const data = snapshot();
    data.dashboard.batches.push({ orders: [{ contactName: "PRIVATE_SENTINEL" }] });
    for (const input of ["PRIVATE_SENTINEL", JSON.stringify(data)]) {
        const result = spawnSync(process.execPath, [entry.pathname], { input, encoding: "utf8" });
        assert.equal(result.status, 1);
        assert.match(result.stdout, /^(INVALID_INPUT|DISPATCH_VISIBLE)\n$/);
        assert.equal(result.stderr, "");
    }
});
