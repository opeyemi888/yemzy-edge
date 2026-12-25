package com.yemzy.edge;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.IntentFilter;
import android.app.AlertDialog;
import android.content.Intent;
import android.Manifest;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class MainActivity extends Activity {
    private static final int OVERLAY_REQUEST = 4201;
    private static final int NOTIFICATION_REQUEST = 4202;
    private static final String EDGE_URL = "https://opeyemi888.github.io/yemzy-edge/dev/";
    private WebView webView;
    private View splashView;
    private boolean activationPending = false;
    private boolean installSettingsPending = false;
    private final BroadcastReceiver downloadReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if (!DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(intent.getAction())) return;
            long completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L);
            long expectedId = getSharedPreferences("edge_android_updates", MODE_PRIVATE).getLong("pending_download_id", -1L);
            if (completedId == expectedId) continueApkInstall(completedId);
        }
    };

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        IntentFilter downloadFilter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(downloadReceiver, downloadFilter, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(downloadReceiver, downloadFilter);
        getWindow().setStatusBarColor(Color.rgb(37, 32, 91));
        getWindow().setNavigationBarColor(Color.rgb(37, 32, 91));

        FrameLayout shell = new FrameLayout(this);
        webView = new WebView(this);
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setMediaPlaybackRequiresUserGesture(true);
        webView.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                if (splashView != null) {
                    shell.removeView(splashView);
                    splashView = null;
                    getWindow().setStatusBarColor(Color.rgb(245, 246, 252));
                    getWindow().setNavigationBarColor(Color.rgb(245, 246, 252));
                    if (Build.VERSION.SDK_INT >= 23) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
                }
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        webView.addJavascriptInterface(new EdgeBridge(), "EdgeAndroid");
        shell.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        splashView = createBrandedSplash();
        shell.addView(splashView, new FrameLayout.LayoutParams(-1, -1));
        setContentView(shell);
        webView.loadUrl(EDGE_URL);
        checkForAndroidUpdate();
    }

    private void checkForAndroidUpdate() {
        SharedPreferences updatePrefs = getSharedPreferences("edge_android_updates", MODE_PRIVATE);
        long lastCheck = updatePrefs.getLong("last_check_at", 0L);
        if (System.currentTimeMillis() - lastCheck < 6L * 60L * 60L * 1000L) return;
        updatePrefs.edit().putLong("last_check_at", System.currentTimeMillis()).apply();

        Thread updateCheck = new Thread(() -> {
            HttpURLConnection connection = null;
            try {
                URL url = new URL("https://api.github.com/repos/opeyemi888/yemzy-edge/releases/tags/android-latest");
                connection = (HttpURLConnection) url.openConnection();
                connection.setRequestMethod("GET");
                connection.setConnectTimeout(8000);
                connection.setReadTimeout(8000);
                connection.setRequestProperty("Accept", "application/vnd.github+json");
                connection.setRequestProperty("User-Agent", "YEMZY-EDGE-Android");
                if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) return;
                BufferedReader reader = new BufferedReader(new InputStreamReader(connection.getInputStream()));
                StringBuilder response = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) response.append(line);
                reader.close();

                JSONObject release = new JSONObject(response.toString());
                String releaseBody = release.optString("body", "");
                Matcher versionMatcher = Pattern.compile("(?m)^versionCode=(\\d+)\\s*$").matcher(releaseBody);
                if (!versionMatcher.find()) return;
                if (!Pattern.compile("(?m)^signing=stable\\s*$").matcher(releaseBody).find()) return;
                int latestVersion = Integer.parseInt(versionMatcher.group(1));
                String apkUrl = null;
                org.json.JSONArray assets = release.optJSONArray("assets");
                if (assets != null) {
                    for (int i = 0; i < assets.length(); i++) {
                        JSONObject asset = assets.optJSONObject(i);
                        if (asset != null && "yemzy-edge-android.apk".equals(asset.optString("name"))) {
                            apkUrl = asset.optString("browser_download_url", null);
                            break;
                        }
                    }
                }
                if (apkUrl == null) return;
                int installedVersion = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
                if (latestVersion <= installedVersion || isFinishing()) return;
                final String downloadUrl = apkUrl;
                runOnUiThread(() -> new AlertDialog.Builder(MainActivity.this)
                    .setTitle("YEMZY EDGE update available")
                    .setMessage("A newer Android version is ready. Tap Update to download it directly. Android will ask you to confirm the installation.")
                    .setNegativeButton("Not now", (dialog, which) -> {})
                    .setPositiveButton("Update", (dialog, which) -> downloadAndInstallApk(downloadUrl))
                    .show());
            } catch (Exception ignored) {
                // Updates are optional; EDGE remains usable when offline or GitHub is unavailable.
            } finally {
                if (connection != null) connection.disconnect();
            }
        });
        updateCheck.setName("EDGE-Update-Check");
        updateCheck.start();
    }

    private void downloadAndInstallApk(String apkUrl) {
        try {
            DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            if (manager == null) throw new IllegalStateException("Download service unavailable");
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(apkUrl));
            request.setTitle("YEMZY EDGE update");
            request.setDescription("Downloading the latest YEMZY EDGE Android app.");
            request.setMimeType("application/vnd.android.package-archive");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, "yemzy-edge-update.apk");
            long id = manager.enqueue(request);
            getSharedPreferences("edge_android_updates", MODE_PRIVATE).edit().putLong("pending_download_id", id).apply();
            Toast.makeText(this, "Downloading YEMZY EDGE update…", Toast.LENGTH_LONG).show();
        } catch (Exception error) {
            new AlertDialog.Builder(this)
                .setTitle("Couldn't start the update")
                .setMessage("Please check your internet connection and try again.")
                .setPositiveButton("OK", null).show();
        }
    }

    private void continueApkInstall(long downloadId) {
        DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
        if (manager == null) return;
        DownloadManager.Query query = new DownloadManager.Query().setFilterById(downloadId);
        android.database.Cursor cursor = manager.query(query);
        if (cursor == null) return;
        boolean successful = false;
        try {
            if (cursor.moveToFirst()) successful = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)) == DownloadManager.STATUS_SUCCESSFUL;
        } finally {
            cursor.close();
        }
        if (!successful) {
            Toast.makeText(this, "The update download did not complete. Please try again.", Toast.LENGTH_LONG).show();
            return;
        }

        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            getSharedPreferences("edge_android_updates", MODE_PRIVATE).edit().putLong("pending_download_id", downloadId).apply();
            installSettingsPending = true;
            new AlertDialog.Builder(this)
                .setTitle("Allow app updates")
                .setMessage("Android needs your permission to install updates downloaded by YEMZY EDGE. Allow installs for this app on the next screen, then return here.")
                .setNegativeButton("Not now", (dialog, which) -> {})
                .setPositiveButton("Continue", (dialog, which) -> {
                    Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()));
                    startActivity(settings);
                }).show();
            return;
        }

        Uri apkUri = manager.getUriForDownloadedFile(downloadId);
        if (apkUri == null) {
            Toast.makeText(this, "The downloaded update could not be opened.", Toast.LENGTH_LONG).show();
            return;
        }
        Intent install = new Intent(Intent.ACTION_VIEW);
        install.setDataAndType(apkUri, "application/vnd.android.package-archive");
        install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            startActivity(install);
        } catch (Exception error) {
            Toast.makeText(this, "Android couldn't open the installer. Please try again.", Toast.LENGTH_LONG).show();
        }
    }

    private void resumePendingApkInstall() {
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) return;
        long id = getSharedPreferences("edge_android_updates", MODE_PRIVATE).getLong("pending_download_id", -1L);
        if (id > 0) {
            installSettingsPending = false;
            continueApkInstall(id);
        }
    }

    @Override protected void onDestroy() {
        try { unregisterReceiver(downloadReceiver); } catch (Exception ignored) {}
        super.onDestroy();
    }

    private View createBrandedSplash() {
        FrameLayout background = new FrameLayout(this);
        background.setBackgroundColor(Color.rgb(37, 32, 91));
        LinearLayout identity = new LinearLayout(this);
        identity.setGravity(Gravity.CENTER);
        identity.setOrientation(LinearLayout.VERTICAL);
        ImageView mark = new ImageView(this);
        mark.setImageResource(R.drawable.edge_icon);
        mark.setScaleType(ImageView.ScaleType.FIT_CENTER);
        LinearLayout.LayoutParams markParams = new LinearLayout.LayoutParams(dp(104), dp(104));
        markParams.bottomMargin = dp(22);
        identity.addView(mark, markParams);

        LinearLayout wordmark = new LinearLayout(this);
        wordmark.setGravity(Gravity.CENTER);
        TextView yemzy = new TextView(this);
        yemzy.setText("YEMZY");
        yemzy.setTextColor(Color.WHITE);
        yemzy.setTextSize(21);
        yemzy.setLetterSpacing(0.13f);
        yemzy.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        TextView edge = new TextView(this);
        edge.setText("EDGE");
        edge.setTextColor(Color.rgb(53, 167, 255));
        edge.setTextSize(21);
        edge.setLetterSpacing(0.13f);
        edge.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        wordmark.addView(yemzy);
        TextView gap = new TextView(this); gap.setText(" "); wordmark.addView(gap);
        wordmark.addView(edge);
        identity.addView(wordmark);

        TextView tagline = new TextView(this);
        tagline.setText("TRADE WITH INTENTION");
        tagline.setTextColor(0xFFB9B8D5);
        tagline.setTextSize(10);
        tagline.setLetterSpacing(0.2f);
        LinearLayout.LayoutParams taglineParams = new LinearLayout.LayoutParams(-2, -2);
        taglineParams.topMargin = dp(13);
        identity.addView(tagline, taglineParams);

        FrameLayout.LayoutParams centered = new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER);
        background.addView(identity, centered);
        return background;
    }

    private int dp(int value) { return (int)(value * getResources().getDisplayMetrics().density + 0.5f); }

    private class EdgeBridge {
        @JavascriptInterface public void activateCompanion() {
            runOnUiThread(() -> {
                if (Settings.canDrawOverlays(MainActivity.this)) {
                    startOverlay();
                } else {
                    new AlertDialog.Builder(MainActivity.this)
                        .setTitle("Enable your floating Companion")
                        .setMessage("YEMZY EDGE needs permission to display its small draggable checklist bubble over other apps. It will only appear after you activate it, and you can stop it at any time.")
                        .setNegativeButton("Not now", (dialog, which) -> {})
                        .setPositiveButton("Continue", (dialog, which) -> {
                            activationPending = true;
                            Intent permission = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                Uri.parse("package:" + getPackageName()));
                            startActivityForResult(permission, OVERLAY_REQUEST);
                        }).show();
                }
            });
        }

        @JavascriptInterface public void deactivateCompanion() {
            runOnUiThread(() -> stopService(new Intent(MainActivity.this, CompanionOverlayService.class)));
        }
    }

    private void startOverlay() {
        if (!Settings.canDrawOverlays(this)) return;
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            SharedPreferences prefs = getSharedPreferences("edge_companion_permissions", MODE_PRIVATE);
            if (!prefs.getBoolean("notification_prompted", false)) {
                prefs.edit().putBoolean("notification_prompted", true).apply();
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATION_REQUEST);
                return;
            }
        }
        activationPending = false;
        Intent service = new Intent(this, CompanionOverlayService.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(service);
        else startService(service);
        Toast.makeText(this, "YEMZY EDGE Companion activated.", Toast.LENGTH_SHORT).show();
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == NOTIFICATION_REQUEST) startOverlay();
    }

    @Override protected void onResume() {
        super.onResume();
        if (activationPending && Settings.canDrawOverlays(this)) startOverlay();
        if (installSettingsPending) resumePendingApkInstall();
    }

    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }
}