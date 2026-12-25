package com.yemzy.edge;

import android.app.Activity;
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

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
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
                int latestVersion = Integer.parseInt(versionMatcher.group(1));
                int installedVersion = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
                if (latestVersion <= installedVersion || isFinishing()) return;

                runOnUiThread(() -> new AlertDialog.Builder(MainActivity.this)
                    .setTitle("YEMZY EDGE update available")
                    .setMessage("A newer version of YEMZY EDGE is ready. Download the update to get the latest Android improvements.")
                    .setNegativeButton("Not now", (dialog, which) -> {})
                    .setPositiveButton("Download update", (dialog, which) -> {
                        Intent download = new Intent(Intent.ACTION_VIEW,
                            Uri.parse("https://opeyemi888.github.io/yemzy-edge/dev/download/"));
                        startActivity(download);
                    })
                    .show());
            } catch (Exception ignored) {
                // Update checks are optional; EDGE remains usable when offline or GitHub is unavailable.
            } finally {
                if (connection != null) connection.disconnect();
            }
        });
        updateCheck.setName("EDGE-Update-Check");
        updateCheck.start();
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
    }

    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }
}