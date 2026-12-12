package com.gredice.dostava.navigation;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.app.Notification;
import android.content.Context;
import android.content.Intent;

import androidx.car.app.notification.CarAppExtender;
import androidx.car.app.notification.CarNotificationManager;
import androidx.core.app.NotificationChannelCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public final class CarActiveRouteReturnNotifierInstrumentedTest {
    @Test
    public void notificationUsesStablePrivacySafeCarContract() {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        CarActiveRouteReturnNotifier notifier = new CarActiveRouteReturnNotifier(context);
        notifier.initializeChannel();

        Notification notification = notifier.createNotification();
        CarAppExtender car = new CarAppExtender(notification);
        NotificationChannelCompat channel = CarNotificationManager.from(context)
                .getNotificationChannel(QuickReturnNotificationSpec.CHANNEL_ID);

        assertNotNull(channel);
        assertEquals(NotificationManagerCompat.IMPORTANCE_LOW, channel.getImportance());
        assertEquals(QuickReturnNotificationSpec.CHANNEL_NAME, channel.getName());
        assertFalse(channel.shouldVibrate());
        assertFalse(channel.shouldShowLights());
        assertFalse(channel.canShowBadge());
        assertNull(channel.getSound());
        assertEquals(QuickReturnNotificationSpec.CHANNEL_ID, notification.getChannelId());
        assertEquals(
                QuickReturnNotificationSpec.TITLE,
                notification.extras.getCharSequence(Notification.EXTRA_TITLE)
        );
        assertEquals(
                QuickReturnNotificationSpec.TEXT,
                notification.extras.getCharSequence(Notification.EXTRA_TEXT)
        );
        assertTrue(CarAppExtender.isExtended(notification));
        assertEquals(QuickReturnNotificationSpec.CHANNEL_ID, car.getChannelId());
        assertEquals(NotificationManagerCompat.IMPORTANCE_LOW, car.getImportance());
        assertEquals(QuickReturnNotificationSpec.TITLE, car.getContentTitle());
        assertEquals(QuickReturnNotificationSpec.TEXT, car.getContentText());
        assertNotNull(car.getContentIntent());
        assertTrue((notification.flags & Notification.FLAG_ONLY_ALERT_ONCE) != 0);
    }

    @Test
    public void postsOneNotificationOrReportsPermissionDeniedAndCancelsAfterRecreation() {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        CarActiveRouteReturnNotifier notifier = new CarActiveRouteReturnNotifier(context);
        notifier.initializeChannel();
        notifier.cancel();
        boolean allowed = NotificationManagerCompat.from(context).areNotificationsEnabled();
        try {
            for (int attempt = 0; attempt < 2; attempt++) {
                assertEquals(allowed ? ActiveRouteReturnNotifier.PostResult.POSTED
                                : ActiveRouteReturnNotifier.PostResult.DISABLED,
                        notifier.postOrUpdate("synthetic-session", "synthetic-run"));
            }
            android.app.NotificationManager manager =
                    context.getSystemService(android.app.NotificationManager.class);
            // NotificationManager posts asynchronously on recent Android versions.
            for (int retry = 0; allowed && manager.getActiveNotifications().length == 0
                    && retry < 50; retry++) android.os.SystemClock.sleep(50);
            assertEquals(allowed ? 1 : 0, manager.getActiveNotifications().length);
            if (allowed) {
                assertEquals(QuickReturnNotificationSpec.NOTIFICATION_ID,
                        manager.getActiveNotifications()[0].getId());
            }
            assertEquals(allowed, new CarActiveRouteReturnNotifier(context).cancel());
            assertFalse(notifier.cancel());
        } finally {
            notifier.cancel();
        }
    }

    @Test
    public void carEntryIntentSurvivesRecreationWithoutRouteData() {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        Intent first = QuickReturnIntent.create(context);
        Intent recreated = new Intent(first);

        assertTrue(QuickReturnIntent.matches(recreated));
        assertEquals(QuickReturnNotificationSpec.CAR_ENTRY_URI, recreated.getDataString());
        assertNotNull(recreated.getComponent());
        assertTrue(recreated.getExtras() == null || recreated.getExtras().isEmpty());
    }

    @Test
    public void activeFlagSurvivesStoreRecreationAndClearsSynchronously() {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        SharedPreferencesActiveRouteReturnStateStore first =
                new SharedPreferencesActiveRouteReturnStateStore(context);
        first.clear();
        assertFalse(first.isActive());

        first.markActive("session:opaque", "route:opaque");
        SharedPreferencesActiveRouteReturnStateStore recreated =
                new SharedPreferencesActiveRouteReturnStateStore(context);
        assertTrue(recreated.isActive());
        assertTrue(recreated.matchesIdentity("session:opaque", "route:opaque"));
        assertTrue(recreated.matchesIdentity("session:opaque", null));
        assertFalse(recreated.matchesIdentity("another-session", "route:opaque"));
        assertFalse(recreated.matchesIdentity("session:opaque", "another-route"));
        assertFalse(context.getSharedPreferences(
                "active_route_return_notification",
                Context.MODE_PRIVATE
        ).getAll().containsValue("session:opaque"));
        assertFalse(context.getSharedPreferences(
                "active_route_return_notification",
                Context.MODE_PRIVATE
        ).getAll().containsValue("route:opaque"));

        recreated.clear();
        assertFalse(first.isActive());
    }
}
