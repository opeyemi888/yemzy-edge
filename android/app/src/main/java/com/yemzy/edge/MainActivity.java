package com.yemzy.edge;

import android.app.Activity;
import android.content.Intent;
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
                    activationPending = true;
                    Toast.makeText(MainActivity.this, "Allow YEMZY EDGE to display over other apps to activate Companion.", Toast.LENGTH_LONG).show();
                    Intent permission = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName()));
                    startActivityForResult(permission, OVERLAY_REQUEST);
                }
            });
        }

        @JavascriptInterface public void deactivateCompanion() {
            runOnUiThread(() -> stopService(new Intent(MainActivity.this, CompanionOverlayService.class)));
        }
    }

    private void startOverlay() {
        if (!Settings.canDrawOverlays(this)) return;
        activationPending = false;
        Intent service = new Intent(this, CompanionOverlayService.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(service);
        else startService(service);
        Toast.makeText(this, "YEMZY EDGE Companion activated.", Toast.LENGTH_SHORT).show();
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
