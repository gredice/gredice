package com.gredice.dostava.data;

import android.os.Build;
import android.util.Log;

import com.gredice.dostava.BuildConfig;

/** Emits bounded operational fields without any stop or credential data. */
public final class LogcatDeliveryRouteTelemetry implements DeliveryRouteTelemetry {
    private static final String TAG = "GrediceDeliveryCar";
    private static final String VERSION = " app=" + BuildConfig.VERSION_NAME
            + " android=" + Build.VERSION.SDK_INT;

    @Override
    public void recordCarSession(int apiLevel) {
        Log.i(TAG, "event=car_session" + VERSION + " host=projected car_api=" + apiLevel
                + " library=" + BuildConfig.CAR_LIBRARY_VERSION);
    }

    @Override
    public void recordAuth(AuthAction action, AuthResult result) {
        Log.i(TAG, "event=auth" + VERSION + " action=" + action.name()
                + " result=" + result.name());
    }

    @Override
    public void recordTransition(
            DeliveryRouteStatus from,
            DeliveryRouteStatus to,
            LatencyBucket latency,
            Long routeRevision,
            CacheStatus cacheStatus,
            String errorCode
    ) {
        Log.i(TAG, "event=route_transition" + VERSION
                + " from=" + from.name()
                + " to=" + to.name()
                + " latency=" + latency.name()
                + " revision=" + value(routeRevision)
                + " cache=" + cacheStatus.name()
                + " error=" + safeErrorCode(errorCode));
    }

    @Override
    public void recordDisplayedRows(
            DeliveryRouteStatus status,
            Long routeRevision,
            int displayedRowCount
    ) {
        Log.i(TAG, "event=route_render" + VERSION
                + " state=" + status.name()
                + " revision=" + value(routeRevision)
                + " rows=" + Math.max(0, Math.min(5, displayedRowCount)));
    }

    @Override
    public void recordNavigationHandoff(
            long routeRevision,
            String kind,
            String resultCode
    ) {
        Log.i(TAG, "event=navigation_handoff" + VERSION
                + " revision=" + Math.max(0, routeRevision)
                + " kind=" + safeKind(kind)
                + " result=" + safeErrorCode(resultCode));
    }

    @Override
    public void recordQuickReturnNotification(
            QuickReturnEvent event,
            String errorCode
    ) {
        Log.i(TAG, "event=quick_return_notification" + VERSION
                + " action=" + event.name()
                + " error=" + safeErrorCode(errorCode));
    }

    private String safeErrorCode(String errorCode) {
        if (errorCode == null) return "NONE";
        // Never echo arbitrary backend strings, even if they look like codes.
        return switch (errorCode) {
            case "CHANNEL_CREATE_FAILED", "POST_FAILED", "POST_SECURITY_FAILED",
                    "NOTIFICATIONS_DISABLED", "CANCEL_FAILED", "CANCEL_SECURITY_FAILED",
                    "STATE_READ_FAILED", "NETWORK_UNAVAILABLE", "CACHE_RESTORED",
                    "CACHE_EXPIRED", "ROUTE_RESPONSE_UNSUPPORTED", "ROUTE_REFRESH_REJECTED",
                    "ANDROID_AUTO_DISABLED", "ROUTE_TEMPORARILY_UNAVAILABLE", "RATE_LIMITED",
                    "LAUNCHED", "SUPPRESSED", "INVALID_TARGET", "NO_HANDLER", "HOST_FAILURE",
                    "SECURITY_FAILURE", "STORAGE_FAILURE", "MALFORMED_URI", "UNEXPECTED_FAILURE"
                    -> errorCode;
            default -> "OTHER";
        };
    }

    private String safeKind(String kind) {
        return "pickup".equals(kind) || "delivery".equals(kind)
                ? kind
                : "invalid";
    }

    private String value(Long revision) {
        return revision == null ? "none" : Long.toString(Math.max(0, revision));
    }
}
