package com.ccq.xiaozhangben;

import android.os.Build;
import android.net.Uri;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.window.SplashScreenView;
import com.getcapacitor.Bridge;
import com.getcapacitor.WebViewListener;

/** Android 12+ system-owned splash only. No new view, Activity, dwell timer or ledger access. */
final class SystemSplashHandoff {
    private final MainActivity activity;
    private SplashScreenView systemSplash;
    private boolean welcomeVisible;

    SystemSplashHandoff(MainActivity activity) { this.activity = activity; }

    void installBeforeCreate() {
        if (Build.VERSION.SDK_INT >= 31) {
            activity.getSplashScreen().setOnExitAnimationListener(view -> {
                systemSplash = view;
                if (welcomeVisible) release();
            });
        }
    }

    void connect(Bridge bridge) {
        if (Build.VERSION.SDK_INT < 31) return;
        WebView webView = bridge.getWebView();
        webView.addJavascriptInterface(new WelcomeFrame(webView), "ZhiyuWelcomeFrame");
        bridge.addWebViewListener(new WebViewListener() {
            @Override public void onPageCommitVisible(WebView view, String url) {
                // Also covers a page loaded just before bridge/interface registration.
                view.evaluateJavascript("if(performance.getEntriesByName('welcome-assets-painted').length){window.ZhiyuWelcomeFrame?.painted();}", null);
            }
            @Override public void onReceivedError(WebView view) { release(); }
        });
    }

    final class WelcomeFrame {
        private final WebView webView;
        WelcomeFrame(WebView webView) { this.webView = webView; }
        @JavascriptInterface public void painted() {
            activity.runOnUiThread(() -> {
                // A presentation-only signal cannot access preferences or ledger data.
                Uri url = Uri.parse(webView.getUrl() == null ? "" : webView.getUrl());
                if (!"localhost".equals(url.getHost()) || (!"http".equals(url.getScheme()) && !"https".equals(url.getScheme()))) return;
                webView.postVisualStateCallback(18, new WebView.VisualStateCallback() {
                    @Override public void onComplete(long requestId) { welcomeVisible = true; release(); }
                });
            });
        }
    }

    void release() {
        if (Build.VERSION.SDK_INT >= 31 && systemSplash != null) {
            systemSplash.remove();
            systemSplash = null;
        }
    }
}
