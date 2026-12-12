import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { uploadInternal } from "./delivery-play-internal.mjs";

function fixture(options = {}) {
    const bundle = Buffer.from("synthetic bundle");
    const sha256 = createHash("sha256").update(bundle).digest("hex");
    const calls = [];
    let trackUpdate;
    let edit = 0;
    const track = options.track ?? "internal";
    const request = async (method, path, body) => {
        calls.push(method + " " + path);
        if (method === "DELETE") return;
        if (path.endsWith("/edits")) return { id: String(++edit) };
        if (path.endsWith("/tracks")) return { tracks: [
            { track, releases: [{ versionCodes: ["2"], status: options.status ?? "completed" }] },
            { track: "production", releases: [{ versionCodes: [options.production ?? "1"] }] },
        ] };
        if (path.endsWith("/bundles")) return { bundles: [{ versionCode: options.bundle ?? 2 }] };
        if (path.endsWith("/apks")) return { apks: [{ versionCode: options.apk ?? 1 }] };
        if (path.endsWith("?uploadType=media")) {
            assert.equal(body, bundle);
            return { versionCode: options.uploaded ?? 3, sha256: options.hash ?? sha256 };
        }
        if (method === "PUT") {
            assert.ok(path.endsWith("/tracks/" + track));
            trackUpdate = body;
            return body;
        }
        if (path.endsWith(":validate")) {
            if (options.invalid) throw new Error("validation failed");
            return {};
        }
        if (path.endsWith(":commit")) return {};
        if (path.endsWith("/tracks/" + track) && edit === 2) {
            return options.readback ?? trackUpdate;
        }
        throw new Error("Unexpected request");
    };
    return {
        calls,
        run: () => uploadInternal({ request, bundle, versionCode: options.candidate ?? "3", versionName: "0.2.0",
            highest: options.highest ?? "2", notes: "Dostava" }),
    };
}

test("only updates the selected internal track and reads it back in a fresh edit", async () => {
    for (const track of ["internal", "qa"]) {
        const { calls, run } = fixture({ track });
        const evidence = await run();
        assert.equal(evidence.track, track);
        assert.equal(evidence.reviewerOutcome, "unverified");
        assert.equal(calls.filter(s => s.startsWith("PUT ")).length, 1);
        assert.ok(calls.every(s => s.includes("/applications/com.gredice.dostava/edits")));
        assert.ok(calls.at(-4).endsWith(":commit"));
        assert.ok(calls.at(-2).endsWith("/2/tracks/" + track));
        assert.ok(calls.at(-1).startsWith("DELETE "));
    }
});

test("rejects regressions, missing inventory and non-internal tracks before uploading", async () => {
    for (const options of [{ highest: "3" }, { highest: "" }, { track: "alpha" },
        { status: "draft" }, { bundle: 3 }, { apk: 4 }, { production: "9" }]) {
        const { calls, run } = fixture(options);
        await assert.rejects(run);
        assert.ok(!calls.some(s => s.includes("/upload")));
        if (calls.length) assert.ok(calls.at(-1).startsWith("DELETE "));
    }
});

test("a bad digest, wrong version or validation error discards the edit", async () => {
    for (const options of [{ hash: "bad" }, { uploaded: 5 }, { invalid: true }]) {
        const { calls, run } = fixture(options);
        await assert.rejects(run);
        assert.ok(!calls.some(s => s.endsWith(":commit")));
        assert.ok(calls.at(-1).startsWith("DELETE "));
    }
});

test("failed committed readback is not reported as success or automatically retried", async () => {
    const { calls, run } = fixture({ readback: {} });
    await assert.rejects(run, /readback differs/);
    assert.equal(calls.filter(s => s.endsWith(":commit")).length, 1);
});

test("rollback requires a higher code even when restoring earlier source", async () => {
    const previous = { highest: "3", bundle: 3 };
    await assert.rejects(fixture(previous).run(), /historical Play version maximum/);
    const evidence = await fixture({ ...previous, candidate: "4", uploaded: 4 }).run();
    assert.equal(evidence.versionCode, 4);
    assert.equal(evidence.releaseName, "0.2.0 (4)");
});

test("CLI refuses non-dispatch runs, other refs and unconfirmed versions before reading inputs", () => {
    const entry = new URL("./delivery-play-internal.mjs", import.meta.url);
    for (const invalid of [{ GITHUB_REF: "refs/heads/feature" }, { GITHUB_EVENT_NAME: "push" },
        { CONFIRMED_CODE: "" }, { CONFIRMED_CODE: "2" }]) {
        const result = spawnSync(process.execPath, [entry.pathname], {
            encoding: "utf8",
            env: { GITHUB_REF: "refs/heads/main", GITHUB_EVENT_NAME: "workflow_dispatch",
                VERSION_CODE: "3", CONFIRMED_CODE: "3", ...invalid },
        });
        assert.equal(result.status, 1);
        assert.match(result.stderr, /Only explicit, version-confirmed main dispatches/);
    }
});
