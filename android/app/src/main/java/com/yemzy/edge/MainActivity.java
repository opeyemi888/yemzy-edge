package com.yemzy.edge;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.Manifest;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

public class MainActivity extends Activity {
    private static final int OVERLAY_REQUEST = 4201;
    private static final String EDGE_URL = "https://opeyemi888.github.io/yemzy-edge/dev/companion";
    private WebView webView;
    private boolean activationPending = false;
    private static final int NOTIFICATION_REQUEST = 4202;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        webView = new WebView(this);
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setMediaPlaybackRequiresUserGesture(true);
        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient());
        webView.addJavascriptInterface(new EdgeBridge(), "EdgeAndroid");
        setContentView(webView);
        webView.loadUrl(EDGE_URL);
    }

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
