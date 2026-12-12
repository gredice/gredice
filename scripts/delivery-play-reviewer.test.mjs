import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkReviewerSnapshot } from "./delivery-play-reviewer.mjs";

function snapshot() {
    const projection = JSON.parse(readFileSync(new URL(
        "../apps/delivery-android/app/src/androidTest/assets/reviewer-route.json", import.meta.url,
    ), "utf8"));
    const phoneStops = projection.route.stops.map(stop => ({
        sequence: stop.sequence, address: stop.address, minutes: Math.ceil(stop.travelSeconds / 60),
    }));
    return { projection, dashboardStatus: 403, phoneStops };
}

test("requires the restricted view, denied dashboard and matching native stops", () => {
    const data = snapshot();
    assert.equal(checkReviewerSnapshot(data), "SNAPSHOT_MATCH");
    data.dashboard = { kind: "driver", batches: [] };
    assert.equal(checkReviewerSnapshot(data), "UNRESTRICTED_DRIVER");
    data.dashboard.batches.push({ orders: [{ contactName: "PRIVATE_SENTINEL" }] });
    assert.equal(checkReviewerSnapshot(data), "DISPATCH_VISIBLE");
});

test("rejects broader access, mismatched stops, contact data and unexpected fields", () => {
    for (const corrupt of [
        data => { data.dashboardStatus = 200; },
        data => { data.dashboardStatus = 401; },
        data => { data.phoneStops[0].phone = "PRIVATE_SENTINEL"; },
        data => { data.phoneStops[1].minutes++; },
        data => { data.projection.route.stops.reverse(); },
        data => { data.projection.route.stops[1].latitude = 0; },
        data => { data.projection.route.stops[0].extra = "PRIVATE_SENTINEL"; },
        data => { data.projection.route.contact = "PRIVATE_SENTINEL"; },
        data => { data.projection.route.currentNavigationId = data.projection.route.stops[1].navigationId; },
    ]) {
        const data = snapshot();
        corrupt(data);
        assert.notEqual(checkReviewerSnapshot(data), "SNAPSHOT_MATCH");
    }
});

test("never echoes input on invalid JSON or a failed isolation check", () => {
    const entry = new URL("./delivery-play-reviewer.mjs", import.meta.url);
    const data = snapshot();
    data.dashboard = { batches: [{ orders: [{ contactName: "PRIVATE_SENTINEL" }] }] };
    for (const input of ["PRIVATE_SENTINEL", JSON.stringify(data)]) {
        const result = spawnSync(process.execPath, [entry.pathname], { input, encoding: "utf8" });
        assert.equal(result.status, 1);
        assert.match(result.stdout, /^(INVALID_INPUT|DISPATCH_VISIBLE)\n$/);
        assert.equal(result.stderr, "");
    }
});
