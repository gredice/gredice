package com.gredice.dostava;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.ScrollView;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.Test;
import org.junit.runner.RunWith;

import java.util.concurrent.FutureTask;
import java.util.concurrent.atomic.AtomicReference;

@RunWith(AndroidJUnit4.class)
public final class DeliverySessionActivityInstrumentedTest {
    @Test
    public void accountHelpDoesNotForwardLaunchParametersOrRequirePairing() throws Exception {
        Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
        AtomicReference<Intent> opened = new AtomicReference<>();
        Instrumentation.ActivityMonitor monitor = new Instrumentation.ActivityMonitor() {
            @Override
            public Instrumentation.ActivityResult onStartActivity(Intent intent) {
                if (!Intent.ACTION_VIEW.equals(intent.getAction())) return null;
                opened.set(intent);
                return new Instrumentation.ActivityResult(Activity.RESULT_CANCELED, null);
            }
        };
        clickWithMonitor(instrumentation, monitor, R.id.account_help);
        assertNotNull(opened.get());
        assertEquals("https://dostava.gredice.com/privatnost", opened.get().getDataString());
        assertFalse(opened.get().hasExtra("code"));
        assertFalse(opened.get().hasExtra("url"));
    }

    @Test
    public void missingBrowserDoesNotLeaveAPendingGrantOrCrashHelp() throws Exception {
        Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
        Instrumentation.ActivityMonitor unavailable = new Instrumentation.ActivityMonitor() {
            @Override
            public Instrumentation.ActivityResult onStartActivity(Intent intent) {
                if (Intent.ACTION_VIEW.equals(intent.getAction())) throw new ActivityNotFoundException();
                return null;
            }
        };
        clickWithMonitor(instrumentation, unavailable, R.id.account_help);
        clickWithMonitor(instrumentation, unavailable, R.id.pair_android_auto);
        assertNull(DeliveryNativeServices.get(instrumentation.getTargetContext())
                .getCredentialStore().getPairingRequest());
    }

    private void clickWithMonitor(
            Instrumentation instrumentation,
            Instrumentation.ActivityMonitor monitor,
            int buttonId
    ) throws Exception {
        Intent launch = new Intent(instrumentation.getTargetContext(), DeliverySessionActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK)
                .putExtra("url", "https://example.invalid/another-destination")
                .putExtra("code", "PRIVATE_SENTINEL");
        Activity activity = instrumentation.startActivitySync(launch);
        instrumentation.addMonitor(monitor);
        try {
            FutureTask<Boolean> click = new FutureTask<>(() -> {
                ViewGroup root = activity.findViewById(android.R.id.content);
                assertTrue(root.getChildAt(0) instanceof ScrollView);
                Button button = activity.findViewById(buttonId);
                assertNotNull(button);
                return button.performClick();
            });
            instrumentation.runOnMainSync(click);
            assertTrue(click.get());
        } finally {
            instrumentation.removeMonitor(monitor);
            instrumentation.runOnMainSync(activity::finish);
            instrumentation.waitForIdleSync();
        }
    }
}
