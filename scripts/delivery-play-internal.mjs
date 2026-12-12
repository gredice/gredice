import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const packageName = "com.gredice.dostava";
const root = "/androidpublisher/v3/applications/" + packageName + "/edits";
const host = "https://androidpublisher.googleapis.com";

function requireValue(condition, message) {
    if (!condition) throw new Error(message);
}

function code(value) {
    requireValue(/^[1-9]\d*$/.test(String(value)) && Number(value) <= 2100000000,
        "Expected a positive Play version code.");
    return Number(value);
}

function api(token) {
    requireValue(token, "Missing scoped Play access token.");
    return async (method, path, body) => {
        const upload = Buffer.isBuffer(body);
        const response = await fetch(host + path, {
            method,
            redirect: "error",
            signal: AbortSignal.timeout(upload ? 240000 : 30000),
            headers: {
                Authorization: "Bearer " + token,
                "Content-Type": upload ? "application/octet-stream" : "application/json",
            },
            body: upload ? body : JSON.stringify(body),
        });
        // Provider errors can contain private edit details. Do not copy bodies into CI.
        requireValue(response.ok, "Play " + method + " returned HTTP " + response.status);
        if (method !== "DELETE" && response.status !== 204) return response.json();
    };
}

async function edit(request, run) {
    const { id } = await request("POST", root, {});
    requireValue(typeof id === "string" && id.length, "Missing Play edit.");
    const path = root + "/" + encodeURIComponent(id);
    let committed = false;
    try {
        return await run(path, async () => {
            await request("POST", path + ":commit", {});
            committed = true;
        });
    } finally {
        if (!committed) await request("DELETE", path);
    }
}

export async function uploadInternal({ request, bundle, versionCode, versionName, highest, notes }) {
    const candidate = code(versionCode);
    const floor = code(highest);
    requireValue(candidate > floor && floor >= 2, "Check the historical Play version maximum.");
    requireValue(/^\d+\.\d+\.\d+$/.test(versionName), "Invalid Delivery version name.");
    requireValue(notes && [...notes].length <= 500, "Missing or invalid Croatian release notes.");
    const sha256 = createHash("sha256").update(bundle).digest("hex");
    const release = {
        name: versionName + " (" + candidate + ")",
        versionCodes: [String(candidate)],
        status: "completed",
        releaseNotes: [{ language: "hr-HR", text: notes }],
    };

    const track = await edit(request, async (path, commit) => {
        const { tracks } = await request("GET", path + "/tracks");
        const { bundles } = await request("GET", path + "/bundles");
        const { apks = [] } = await request("GET", path + "/apks");
        requireValue(Array.isArray(tracks) && Array.isArray(bundles) && bundles.length,
            "Missing existing Delivery inventory.");
        // Accept only the internal testing identifier returned by Play.
        const internal = tracks.filter(t => t.track === "internal" || t.track === "qa");
        requireValue(internal.length === 1, "Ambiguous internal track.");
        const { track, releases } = internal[0];
        requireValue(releases?.length === 1 && releases[0].status === "completed",
            "Reconcile the current internal release before replacing it.");
        const versions = [
            ...bundles.map(b => b.versionCode),
            ...apks.map(a => a.versionCode),
            ...tracks.flatMap(t => t.releases?.flatMap(r => r.versionCodes) ?? []),
        ];
        requireValue(versions.every(v => code(v) <= floor),
            "Play inventory exceeds the protected maximum. Reconcile all tracks first.");

        const uploaded = await request("POST", "/upload" + path + "/bundles?uploadType=media", bundle);
        requireValue(code(uploaded.versionCode) === candidate && uploaded.sha256 === sha256,
            "Play bundle version or digest mismatch.");
        await request("PUT", path + "/tracks/" + track, { track, releases: [release] });
        await request("POST", path + ":validate", {});
        await commit();
        return track;
    });

    // Read through a new edit. The write response alone is not a committed readback.
    await edit(request, async path => {
        const result = await request("GET", path + "/tracks/" + track);
        const actual = result.releases?.[0];
        requireValue(result.track === track && result.releases?.length === 1 &&
            actual.status === release.status && actual.name === release.name &&
            actual.versionCodes?.length === 1 && code(actual.versionCodes[0]) === candidate,
            "Commit sent but readback differs. Check Play before retrying.");
    });
    return { packageName, versionName, versionCode: candidate, sha256, track,
        releaseName: release.name, status: release.status, userFraction: null,
        reviewerOutcome: "unverified" };
}

if (import.meta.main) {
    const env = process.env;
    requireValue(env.GITHUB_REF === "refs/heads/main" &&
        env.GITHUB_EVENT_NAME === "workflow_dispatch" && env.CONFIRMED_CODE === env.VERSION_CODE,
        "Only explicit, version-confirmed main dispatches may upload.");
    const directory = "apps/delivery-android/store/google-play/hr-HR/release-notes/";
    const evidence = await uploadInternal({
        request: api(env.PLAY_ACCESS_TOKEN),
        bundle: readFileSync(process.argv[2]),
        versionCode: env.VERSION_CODE,
        versionName: env.VERSION_NAME,
        highest: env.PLAY_HIGHEST_VERSION_CODE,
        notes: readFileSync(directory + code(env.VERSION_CODE) + ".txt", "utf8").trim(),
    });
    writeFileSync("play-readback.json", JSON.stringify({
        ...evidence, commit: env.GITHUB_SHA, run: env.GITHUB_RUN_ID, attempt: env.GITHUB_RUN_ATTEMPT,
        readAt: new Date().toISOString(),
    }, null, 2) + "\n");
}
