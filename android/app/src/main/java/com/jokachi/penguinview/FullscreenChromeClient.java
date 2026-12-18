package com.jokachi.penguinview;

import android.app.Activity;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.FrameLayout;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;

/**
 * Capacitor's default chrome client refuses HTML5 fullscreen, which is useless for a movie app.
 * This one shows the fullscreen video over the whole screen, hides the system bars, lets the
 * phone rotate freely, and keeps the screen awake until fullscreen ends.
 */
public class FullscreenChromeClient extends BridgeWebChromeClient {

    private final Activity activity;
    private final Bridge bridge;
    private View customView;
    private CustomViewCallback customViewCallback;
    private FrameLayout container;
    private int previousOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;

    public FullscreenChromeClient(Bridge bridge, Activity activity) {
        super(bridge);
        this.bridge = bridge;
        this.activity = activity;
    }

    public boolean isShowingFullscreen() {
        return customView != null;
    }

    @Override
    public void onShowCustomView(View view, CustomViewCallback callback) {
        if (customView != null) {
            callback.onCustomViewHidden();
            return;
        }
        customView = view;
        customViewCallback = callback;
        previousOrientation = activity.getRequestedOrientation();

        ViewGroup decor = (ViewGroup) activity.getWindow().getDecorView();
        container = new FrameLayout(activity);
        container.setBackgroundColor(Color.BLACK);
        container.addView(view, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        decor.addView(container, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        bridge.getWebView().setVisibility(View.INVISIBLE);
        activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR);

        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(activity.getWindow(), activity.getWindow().getDecorView());
        controller.hide(WindowInsetsCompat.Type.systemBars());
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }

    @Override
    public void onHideCustomView() {
        if (customView == null) return;

        ViewGroup decor = (ViewGroup) activity.getWindow().getDecorView();
        if (container != null) {
            container.removeAllViews();
            decor.removeView(container);
        }
        container = null;
        customView = null;

        bridge.getWebView().setVisibility(View.VISIBLE);
        activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        activity.setRequestedOrientation(previousOrientation);

        WindowCompat.getInsetsController(activity.getWindow(), activity.getWindow().getDecorView())
                .show(WindowInsetsCompat.Type.systemBars());

        if (customViewCallback != null) {
            customViewCallback.onCustomViewHidden();
            customViewCallback = null;
        }
    }
}
