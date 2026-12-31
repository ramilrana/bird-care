package dev.pages.birdcaregarden;

import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

import androidx.browser.customtabs.CustomTabsCallback;

import com.google.androidbrowserhelper.trusted.TwaLauncher;
import com.google.androidbrowserhelper.trusted.TwaProviderPicker;

/** Opens the online game full screen. The first time it needs the internet, and says so in plain words. */
public class LauncherActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {
    private static final String OPENED = "opened";
    private static final String BROWSER = "browser";
    private static final String CHROME = "com.android.chrome";
    private AlertDialog question;
    private boolean waits;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // On Android 8.0 and older, a see-through screen that asks for a direction crashes.
        setRequestedOrientation(Build.VERSION.SDK_INT > Build.VERSION_CODES.O
                ? ActivityInfo.SCREEN_ORIENTATION_USER_LANDSCAPE
                : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        if (waits && !isFinishing()) ask();
    }

    /** Asked once by the class above, before it opens the game. */
    @Override
    protected boolean shouldLaunchImmediately() {
        waits = !canOpen();
        return !waits;
    }

    private boolean canOpen() {
        if (isOnline()) {
            notes().edit().putBoolean(OPENED, true).apply();
            return true;
        }
        return notes().getBoolean(OPENED, false);
    }

    private void ask() {
        question = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("Bird Care needs the internet once")
                .setMessage("Turn on Wi-Fi or mobile data to get the game. After that you can play without it.")
                .setPositiveButton("Try again", (d, which) -> {
                    if (canOpen()) launchTwa();
                    else ask();
                })
                // The browser may already have the game.
                .setNegativeButton("Open anyway", (d, which) -> launchTwa())
                .setOnCancelListener((d) -> finish())
                .create();
        question.setCanceledOnTouchOutside(false);
        question.show();
    }

    /** Always the garden, whatever link was tapped. */
    @Override
    protected Uri getLaunchingUrl() {
        return Uri.parse(getString(R.string.launchUrl));
    }

    /**
     * The browser keeps the saved game, so the app stays with the one it began with, also when the player
     * chooses another browser for the web later. It begins with Chrome, where most have played before.
     */
    @Override
    protected TwaLauncher createTwaLauncher() {
        String browser = notes().getString(BROWSER, null);
        if (!canShow(browser)) browser = CHROME;
        if (!canShow(browser)) {
            TwaProviderPicker.Action other = TwaProviderPicker.pickProvider(getPackageManager());
            browser = other.launchMode == TwaProviderPicker.LaunchMode.TRUSTED_WEB_ACTIVITY ? other.provider : null;
        }
        if (browser == null) return super.createTwaLauncher();
        notes().edit().putString(BROWSER, browser).apply();
        return new TwaLauncher(this, browser, getTaskId());
    }

    /** Whether that browser is there and can show the game full screen. */
    private boolean canShow(String browser) {
        if (browser == null) return false;
        Intent service = new Intent("android.support.customtabs.action.CustomTabsService")
                .addCategory("androidx.browser.trusted.category.TrustedWebActivities")
                .setPackage(browser);
        return getPackageManager().resolveService(service, 0) != null;
    }

    /** The class above would close the app when a page is missing, as without internet. The browser says it better. */
    @Override
    protected CustomTabsCallback getCustomTabsCallback() {
        return new CustomTabsCallback();
    }

    @Override
    protected void onDestroy() {
        if (question != null) question.dismiss();
        super.onDestroy();
    }

    private SharedPreferences notes() {
        return getSharedPreferences("bird-care", Context.MODE_PRIVATE);
    }

    /** Real internet, not only a Wi-Fi without it. */
    private boolean isOnline() {
        ConnectivityManager net = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        NetworkCapabilities now = net == null ? null : net.getNetworkCapabilities(net.getActiveNetwork());
        return now != null && now.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }
}
