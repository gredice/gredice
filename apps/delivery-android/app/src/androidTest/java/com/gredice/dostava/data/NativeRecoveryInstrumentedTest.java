package com.gredice.dostava.data;

import static org.junit.Assert.*;

import android.content.Context;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import com.gredice.dostava.auth.ApiFailure;
import com.gredice.dostava.auth.EncryptedNativeCredentialStore;
import com.gredice.dostava.auth.NativeAuthApi;
import com.gredice.dostava.auth.NativeAuthProtocol;
import com.gredice.dostava.auth.NativeSessionManager;
import com.gredice.dostava.auth.NativeTokenResponse;
import com.gredice.dostava.auth.PairingRequest;

import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.io.InputStream;
import java.util.Scanner;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/** Real Keystore and client state with a test-only API boundary. No network calls. */
@RunWith(AndroidJUnit4.class)
public final class NativeRecoveryInstrumentedTest {
    @Test
    public void pairedSessionRestoresAndRevalidatesOnlyItsOwnRoute() throws Exception {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        EncryptedNativeCredentialStore store = new EncryptedNativeCredentialStore(context);
        EncryptedDeliveryRouteCache cache = new EncryptedDeliveryRouteCache(context);
        String phase = InstrumentationRegistry.getArguments().getString("recovery", "both");
        ExecutorService worker = Executors.newSingleThreadExecutor();
        SyntheticAuth auth = new SyntheticAuth();
        if (!"restore".equals(phase)) {
            assertNull("Use an unpaired test emulator", store.getRefreshToken());
        } else {
            assertTrue("Expected a synthetic credential from the save phase",
                    "synthetic-refresh".equals(store.getRefreshToken()));
        }
        boolean leaveForNextProcess = false;
        try {
            if (!"restore".equals(phase)) {
                PairingRequest pairing = NativeAuthProtocol.createPairingRequest(1_000L);
                store.setPairingRequest(pairing);
                PairingRequest restored = new EncryptedNativeCredentialStore(context).getPairingRequest();
                assertEquals(pairing.getVerifier(), restored.getVerifier());
                assertEquals(pairing.getState(), restored.getState());
                assertFalse(raw(context, "delivery_native_session").contains(pairing.getVerifier()));
                NativeSessionManager first = new NativeSessionManager(store, auth);
                first.completePairing("synthetic-grant", restored.getVerifier());
                assertNull(store.getPairingRequest());
                assertFalse(raw(context, "delivery_native_session").contains("synthetic-refresh"));

                JSONObject payload;
                try (InputStream input = InstrumentationRegistry.getInstrumentation().getContext()
                        .getAssets().open("reviewer-route.json");
                     Scanner scanner = new Scanner(input, "UTF-8")) {
                    payload = new JSONObject(scanner.useDelimiter("\\A").next());
                }
                DeliveryRouteResponse projected = new DeliveryRoutePayloadParser()
                        .parse(payload, "\"reviewer\"", 1_000L);
                NativeDeliveryStopRepository repository = new NativeDeliveryStopRepository(
                        first, (access, etag) -> projected, cache, worker, () -> 1_000L
                );
                assertEquals(DeliveryRouteStatus.READY, refresh(repository).getStatus());
                assertFalse(raw(context, "delivery_native_route_cache").contains("Maksimir"));
                if ("save".equals(phase)) {
                    leaveForNextProcess = true;
                    return;
                }
            }

            NativeSessionManager recreated = new NativeSessionManager(
                    new EncryptedNativeCredentialStore(context), auth
            );
            String binding = recreated.getSessionBinding();
            assertNotNull(binding);
            EncryptedDeliveryRouteCache recovered = new EncryptedDeliveryRouteCache(context);
            assertEquals(2, recovered.read(binding).getStops().size());
            NativeDeliveryStopRepository repository = new NativeDeliveryStopRepository(
                    recreated, (access, etag) -> {
                        if (!"\"reviewer\"".equals(etag) || !"rotated".equals(access)) {
                            throw new ApiFailure(503, "TEST_RECOVERY_FAILED");
                        }
                        return DeliveryRouteResponse.notModified();
                    }, recovered, worker, () -> 200_000L
            );
            DeliveryRouteViewState state = refresh(repository);
            assertEquals(DeliveryRouteStatus.READY, state.getStatus());
            assertEquals("Zagrebački velesajam", state.getStops().get(0).getAddress());
            assertEquals("Park Maksimir", state.getStops().get(1).getAddress());
            assertEquals(binding, recreated.getSessionBinding());
            assertEquals(200_000L, recovered.read(binding).getVerifiedAtMillis());
            assertNull(recovered.read("another-session"));
            assertNull(recovered.read(binding));
            recreated.logout();
            repository.clear();
            assertTrue(auth.revoked);
            assertFalse(recreated.hasSession());
            assertFalse(repository.getViewState().allowsNavigation());
        } finally {
            worker.shutdownNow();
            if (!leaveForNextProcess) {
                store.clearSession();
                cache.clear();
            }
        }
    }

    private static String raw(Context context, String preferences) {
        return context.getSharedPreferences(preferences, Context.MODE_PRIVATE).getAll().toString();
    }

    private static DeliveryRouteViewState refresh(NativeDeliveryStopRepository repository)
            throws InterruptedException {
        CountDownLatch done = new CountDownLatch(1);
        repository.refresh(changed -> done.countDown());
        assertTrue(done.await(30, TimeUnit.SECONDS));
        return repository.getViewState();
    }

    private static final class SyntheticAuth implements NativeAuthApi {
        boolean revoked;

        public NativeTokenResponse exchange(String code, String verifier) {
            return new NativeTokenResponse("initial", 900, "synthetic-refresh");
        }

        public NativeTokenResponse refresh(String token) throws ApiFailure {
            if (!"synthetic-refresh".equals(token)) throw new ApiFailure(401, "REFRESH_INVALID");
            return new NativeTokenResponse("rotated", 900, "synthetic-replacement");
        }

        public void revoke(String token) {
            revoked = "synthetic-replacement".equals(token);
        }
    }
}
