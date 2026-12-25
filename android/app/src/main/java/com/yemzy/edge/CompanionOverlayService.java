package com.yemzy.edge;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.IBinder;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

public class CompanionOverlayService extends Service {
    private static final String CHANNEL = "edge_companion_active";
    private static final int NOTIFICATION_ID = 8042;
    private static final String COMPANION_URL = "https://opeyemi888.github.io/yemzy-edge/dev/companion";
    private WindowManager windowManager;
    private View bubble;
    private View panel;
    private WindowManager.LayoutParams bubbleParams;
    private boolean expanded = false;

    @Override public void onCreate() {
        super.onCreate();
        if (!Settings.canDrawOverlays(this)) { stopSelf(); return; }
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        createNotificationChannel();
        startForeground(NOTIFICATION_ID, buildNotification());
        showBubble();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && "STOP".equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Companion is active", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Persistent control for the YEMZY EDGE floating Companion.");
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(channel);
        }
    }

    private Notification buildNotification() {
        Intent stop = new Intent(this, CompanionOverlayService.class).setAction("STOP");
        PendingIntent stopPending = PendingIntent.getService(this, 1, stop,
            PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent openPending = PendingIntent.getActivity(this, 2, open,
            PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        builder.setSmallIcon(android.R.drawable.ic_menu_info_details)
            .setContentTitle("YEMZY EDGE Companion is active")
            .setContentText("Your floating checklist is ready.")
            .setContentIntent(openPending)
            .setOngoing(true)
            .addAction(android.R.drawable.ic_media_pause, "Stop Companion", stopPending);
        return builder.build();
    }

    private GradientDrawable shape(int color, int radius) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(color);
        drawable.setCornerRadius(radius);
        return drawable;
    }

    private TextView text(String value, int size, int color) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(color);
        return view;
    }

    private WindowManager.LayoutParams overlayParams(int width, int height, int gravity) {
        int type = Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE;
        WindowManager.LayoutParams params = new WindowManager.LayoutParams(width, height, type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT);
        params.gravity = gravity;
        return params;
    }

    private void showBubble() {
        ImageView chip = new ImageView(this);
        chip.setImageResource(R.drawable.edge_icon);
        chip.setScaleType(ImageView.ScaleType.FIT_CENTER);
        chip.setContentDescription("Open YEMZY EDGE Companion");
        chip.setElevation(dp(5));
        chip.setOnTouchListener(new View.OnTouchListener() {
            private int startX, startY;
            private float downX, downY;
            private boolean moved;
            @Override public boolean onTouch(View view, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        startX = bubbleParams.x; startY = bubbleParams.y;
                        downX = event.getRawX(); downY = event.getRawY(); moved = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        int dx = (int)(event.getRawX() - downX);
                        int dy = (int)(event.getRawY() - downY);
                        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
                        bubbleParams.x = Math.max(0, startX + dx);
                        bubbleParams.y = Math.max(0, startY + dy);
                        if (bubble != null) windowManager.updateViewLayout(bubble, bubbleParams);
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (moved) {
                            int screenWidth = getResources().getDisplayMetrics().widthPixels;
                            bubbleParams.x = bubbleParams.x < screenWidth / 2 ? dp(4) : Math.max(dp(4), screenWidth - dp(40));
                            bubbleParams.y = Math.max(dp(48), Math.min(bubbleParams.y, getResources().getDisplayMetrics().heightPixels - dp(100)));
                            if (bubble != null) windowManager.updateViewLayout(bubble, bubbleParams);
                        } else togglePanel();
                        return true;
                }
                return false;
            }
        });
        bubble = chip;
        bubbleParams = overlayParams(dp(36), dp(36), Gravity.TOP | Gravity.START);
        bubbleParams.x = dp(4); bubbleParams.y = dp(180);
        windowManager.addView(bubble, bubbleParams);
    }

    private void togglePanel() {
        if (expanded) { hidePanel(); return; }
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackground(shape(Color.WHITE, dp(18)));
        root.setElevation(18);
        root.setClipToOutline(true);

        LinearLayout header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(14), dp(10), dp(8), dp(10));
        header.setBackgroundColor(Color.rgb(37, 32, 91));
        TextView title = text("YEMZY EDGE · COMPANION", 13, Color.WHITE);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        header.addView(title, new LinearLayout.LayoutParams(0, dp(42), 1));
        Button minimize = new Button(this); minimize.setText("−"); minimize.setMinWidth(dp(44));
        minimize.setOnClickListener(v -> hidePanel());
        Button stop = new Button(this); stop.setText("×"); stop.setMinWidth(dp(44));
        stop.setOnClickListener(v -> stopSelf());
        header.addView(minimize); header.addView(stop);
        root.addView(header);

        WebView content = new WebView(this);
        content.getSettings().setJavaScriptEnabled(true);
        content.getSettings().setDomStorageEnabled(true);
        content.setBackgroundColor(Color.WHITE);
        content.setWebViewClient(new WebViewClient());
        content.setWebChromeClient(new WebChromeClient());
        content.loadUrl(COMPANION_URL);
        root.addView(content, new LinearLayout.LayoutParams(-1, 0, 1));

        panel = root;
        int screenWidth = getResources().getDisplayMetrics().widthPixels;
        int screenHeight = getResources().getDisplayMetrics().heightPixels;
        int panelWidth = Math.max(dp(220), Math.min(dp(280), screenWidth - dp(48)));
        int panelHeight = Math.max(dp(180), Math.min(dp(420), screenHeight - dp(120)));
        int panelGravity = bubbleParams.x < screenWidth / 2
            ? Gravity.TOP | Gravity.END
            : Gravity.TOP | Gravity.START;
        WindowManager.LayoutParams params = overlayParams(panelWidth, panelHeight, panelGravity);
        params.x = dp(8); params.y = dp(88);
        final WindowManager.LayoutParams movableParams = params;
        title.setOnTouchListener(new View.OnTouchListener() {
            private float downX, downY;
            private int originX, originY;
            @Override public boolean onTouch(View view, MotionEvent event) {
                if (event.getAction() == MotionEvent.ACTION_DOWN) {
                    downX = event.getRawX(); downY = event.getRawY();
                    originX = movableParams.x; originY = movableParams.y; return true;
                }
                if (event.getAction() == MotionEvent.ACTION_MOVE) {
                    movableParams.x = Math.max(0, originX - (int)(event.getRawX() - downX));
                    movableParams.y = Math.max(0, originY + (int)(event.getRawY() - downY));
                    if (panel != null) windowManager.updateViewLayout(panel, movableParams);
                    return true;
                }
                return event.getAction() == MotionEvent.ACTION_UP;
            }
        });
        windowManager.addView(panel, params);
        expanded = true;
    }

    private void hidePanel() {
        if (panel != null) {
            try { windowManager.removeView(panel); } catch (Exception ignored) {}
            panel = null;
        }
        expanded = false;
    }

    private int dp(int value) { return (int)(value * getResources().getDisplayMetrics().density + 0.5f); }

    @Override public void onDestroy() {
        hidePanel();
        if (bubble != null) {
            try { windowManager.removeView(bubble); } catch (Exception ignored) {}
            bubble = null;
        }
        stopForeground(true);
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
