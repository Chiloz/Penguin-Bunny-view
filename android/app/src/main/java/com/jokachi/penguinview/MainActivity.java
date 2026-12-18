package com.jokachi.penguinview;

import android.app.PictureInPictureParams;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private FullscreenChromeClient fullscreenClient;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            WebSettings settings = webView.getSettings();
            // Watch parties: when the host presses play, everyone's video must start without a tap.
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setLoadWithOverviewMode(true);
            settings.setUseWideViewPort(true);

            fullscreenClient = new FullscreenChromeClient(getBridge(), this);
            webView.setWebChromeClient(fullscreenClient);
        }
    }

    /** Leaving the app while a video is fullscreen drops it into a floating window. */
    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && isVideoFullscreen()) {
            try {
                enterPictureInPictureMode(new PictureInPictureParams.Builder()
                        .setAspectRatio(new Rational(16, 9))
                        .build());
            } catch (IllegalStateException ignored) {
                // PiP disabled by the user or the device: just go to the background.
            }
        }
    }

    private boolean isVideoFullscreen() {
        return fullscreenClient != null && fullscreenClient.isShowingFullscreen();
    }

}
