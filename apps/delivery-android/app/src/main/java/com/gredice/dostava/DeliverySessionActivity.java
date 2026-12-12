package com.gredice.dostava;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import androidx.browser.customtabs.CustomTabsIntent;
import androidx.core.app.NotificationChannelCompat;
import androidx.core.app.NotificationManagerCompat;

import com.gredice.dostava.auth.NativeAuthProtocol;
import com.gredice.dostava.auth.PairingRequest;
import com.gredice.dostava.navigation.QuickReturnNotificationSpec;

/** Small native pairing/logout shell; operational delivery work remains in the TWA. */
public final class DeliverySessionActivity extends Activity {
    private static final int NOTIFICATION_PERMISSION_REQUEST = 4_365;

    private DeliveryNativeServices services;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        services = DeliveryNativeServices.get(this);
        render();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (services != null) render();
    }

    private void render() {
        boolean paired = services.getSessionManager().hasSession();
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER_HORIZONTAL);
        content.setPadding(dp(24), dp(48), dp(24), dp(48));

        TextView title = new TextView(this);
        title.setText(R.string.native_shell_title);
        title.setTextSize(26);
        title.setTextColor(Color.rgb(5, 46, 22));
        title.setGravity(Gravity.CENTER);
        title.setMinHeight(dp(72));
        content.addView(title, matchWidth());

        TextView status = new TextView(this);
        status.setText(paired ? R.string.native_paired : R.string.native_unpaired);
        status.setTextSize(17);
        status.setTextColor(Color.DKGRAY);
        status.setGravity(Gravity.CENTER);
        status.setMinHeight(dp(48));
        content.addView(status, matchWidth());

        Button web = button(R.string.open_delivery_web);
        web.setOnClickListener(view -> startActivity(
                new Intent(this, DeliveryLauncherActivity.class)
        ));
        content.addView(web, matchWidth());

        if (paired) {
            if (!notificationsEnabled()) {
                Button quickReturn = button(R.string.native_enable_quick_return);
                quickReturn.setOnClickListener(view -> enableQuickReturn());
                content.addView(quickReturn, matchWidth());
            }

            Button logout = button(R.string.native_logout);
            logout.setOnClickListener(view -> {
                logout.setEnabled(false);
                services.getExecutor().execute(() -> {
                    services.logout();
                    runOnUiThread(this::render);
                });
            });
            content.addView(logout, matchWidth());
        } else {
            Button pair = button(R.string.native_pair);
            pair.setId(R.id.pair_android_auto);
            pair.setOnClickListener(view -> beginPairing());
            content.addView(pair, matchWidth());
        }

        Button privacy = button(R.string.privacy_and_deletion);
        privacy.setId(R.id.account_help);
        privacy.setOnClickListener(view -> {
            Uri url = Uri.parse(getString(R.string.launchUrl)).buildUpon()
                    .appendPath("privatnost").build();
            if (!openBrowser(url)) showHelp(R.string.privacy_offline);
        });
        content.addView(privacy, matchWidth());

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.rgb(248, 251, 248));
        scroll.addView(content);
        setContentView(scroll);
    }

    @Override
    public void onRequestPermissionsResult(
            int requestCode,
            String[] permissions,
            int[] grantResults
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == NOTIFICATION_PERMISSION_REQUEST) render();
    }

    private boolean notificationsEnabled() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        NotificationManagerCompat manager = NotificationManagerCompat.from(this);
        if (!manager.areNotificationsEnabled()) return false;
        NotificationChannelCompat channel = manager.getNotificationChannelCompat(
                QuickReturnNotificationSpec.CHANNEL_ID
        );
        return channel == null
                || channel.getImportance() != NotificationManagerCompat.IMPORTANCE_NONE;
    }

    private void enableQuickReturn() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    NOTIFICATION_PERMISSION_REQUEST
            );
            return;
        }
        startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
    }

    private void beginPairing() {
        PairingRequest request = NativeAuthProtocol.createPairingRequest(
                System.currentTimeMillis()
        );
        services.getCredentialStore().setPairingRequest(request);
        if (!openBrowser(Uri.parse(NativeAuthProtocol.authorizationUrl(request)))) {
            services.getCredentialStore().clearPairingRequest();
            showHelp(R.string.pairing_browser_required);
        }
    }

    private boolean openBrowser(Uri url) {
        try {
            new CustomTabsIntent.Builder().build().launchUrl(this, url);
            return true;
        } catch (ActivityNotFoundException | SecurityException unavailable) {
            return false;
        }
    }

    private void showHelp(int message) {
        new AlertDialog.Builder(this)
                .setMessage(message)
                .setPositiveButton(android.R.string.ok, null)
                .show();
    }

    private Button button(int label) {
        Button button = new Button(this);
        button.setText(label);
        button.setMinHeight(dp(56));
        button.setAllCaps(false);
        return button;
    }

    private LinearLayout.LayoutParams matchWidth() {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        params.setMargins(0, dp(8), 0, dp(8));
        return params;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
