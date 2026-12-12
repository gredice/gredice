package com.gredice.dostava;

import android.content.Context;

import com.gredice.dostava.auth.DeliveryNativeApiClient;
import com.gredice.dostava.auth.EncryptedNativeCredentialStore;
import com.gredice.dostava.auth.NativeCredentialStore;
import com.gredice.dostava.auth.NativeSessionManager;
import com.gredice.dostava.data.EncryptedDeliveryRouteCache;
import com.gredice.dostava.data.DeliveryRouteTelemetry;
import com.gredice.dostava.data.LogcatDeliveryRouteTelemetry;
import com.gredice.dostava.data.NativeDeliveryStopRepository;
import com.gredice.dostava.navigation.ActiveRouteReturnController;
import com.gredice.dostava.navigation.CarActiveRouteReturnNotifier;
import com.gredice.dostava.navigation.NavigationHandoffStore;
import com.gredice.dostava.navigation.SharedPreferencesNavigationHandoffStore;

import java.util.Set;
import java.util.concurrent.CopyOnWriteArraySet;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** One process-wide refresh coordinator shared by phone and car surfaces. */
public final class DeliveryNativeServices {
    private static volatile DeliveryNativeServices instance;

    private final NativeCredentialStore credentialStore;
    private final NativeSessionManager sessionManager;
    private final NativeDeliveryStopRepository stopRepository;
    private final DeliveryRouteTelemetry routeTelemetry;
    private final NavigationHandoffStore navigationHandoffStore;
    private final ActiveRouteReturnController quickReturnController;
    private final ExecutorService executor;
    private final Executor main;
    private final Set<Runnable> sessionListeners = new CopyOnWriteArraySet<>();

    private DeliveryNativeServices(Context context) {
        main = context.getMainExecutor();
        credentialStore = new EncryptedNativeCredentialStore(context);
        routeTelemetry = new LogcatDeliveryRouteTelemetry();
        DeliveryNativeApiClient apiClient = new DeliveryNativeApiClient(routeTelemetry);
        sessionManager = new NativeSessionManager(credentialStore, apiClient);
        executor = Executors.newCachedThreadPool();
        navigationHandoffStore = new SharedPreferencesNavigationHandoffStore(context);
        quickReturnController = new ActiveRouteReturnController(
                new CarActiveRouteReturnNotifier(context),
                routeTelemetry
        );
        quickReturnController.initialize();
        stopRepository = new NativeDeliveryStopRepository(
                sessionManager,
                apiClient,
                new EncryptedDeliveryRouteCache(context),
                executor,
                System::currentTimeMillis,
                routeTelemetry
        );
    }

    public static DeliveryNativeServices get(Context context) {
        DeliveryNativeServices current = instance;
        if (current != null) return current;
        synchronized (DeliveryNativeServices.class) {
            if (instance == null) {
                instance = new DeliveryNativeServices(context.getApplicationContext());
            }
            return instance;
        }
    }

    public NativeCredentialStore getCredentialStore() {
        return credentialStore;
    }

    public NativeSessionManager getSessionManager() {
        return sessionManager;
    }

    public NativeDeliveryStopRepository getStopRepository() {
        return stopRepository;
    }

    public DeliveryRouteTelemetry getRouteTelemetry() {
        return routeTelemetry;
    }

    public NavigationHandoffStore getNavigationHandoffStore() {
        return navigationHandoffStore;
    }

    public ActiveRouteReturnController getQuickReturnController() {
        return quickReturnController;
    }

    public ExecutorService getExecutor() {
        return executor;
    }

    public void addSessionListener(Runnable listener) {
        sessionListeners.add(listener);
    }

    public void removeSessionListener(Runnable listener) {
        sessionListeners.remove(listener);
    }

    public void onPhoneSessionChanged() {
        stopRepository.clear();
        main.execute(() -> sessionListeners.forEach(Runnable::run));
    }

    public void logout() {
        sessionManager.logout(() -> {
            onPhoneSessionChanged();
            quickReturnController.cancelForLogout();
            try {
                navigationHandoffStore.clear();
            } catch (RuntimeException ignored) {
                // Storage failure must not prevent server revocation.
            }
        });
    }
}
