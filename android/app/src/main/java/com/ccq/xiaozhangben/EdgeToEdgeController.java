package com.ccq.xiaozhangben;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.WebViewListener;
import java.util.Locale;

/** Render-only single owner of system/cutout/IME insets. No ledger or preferences access. */
final class EdgeToEdgeController {
    private final MainActivity activity;
    private final Bridge bridge;
    private final View container;
    private Insets safeArea = Insets.NONE;

    EdgeToEdgeController(MainActivity activity, Bridge bridge) {
        this.activity = activity;
        this.bridge = bridge;
        this.container = (View) bridge.getWebView().getParent();
    }

    void install() {
        styleWindow();
        ViewCompat.setOnApplyWindowInsetsListener(container, (view, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            boolean keyboard = insets.isVisible(WindowInsetsCompat.Type.ime());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            // Only IME shrinks the native WebView; system/cutout safety belongs to CSS.
            view.setPadding(0, 0, 0, keyboard ? ime.bottom : 0);
            safeArea = Insets.of(bars.left, bars.top, bars.right, keyboard ? 0 : bars.bottom);
            publishInsets();
            // Do not let WebView env/IME handling apply the same space a second time.
            return new WindowInsetsCompat.Builder(insets)
                .setInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime(), Insets.NONE)
                .build();
        });
        bridge.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageCommitVisible(WebView webView, String url) {
                publishInsets();
                ViewCompat.requestApplyInsets(container);
            }
        });
        bridge.getWebView().setBackgroundColor(Color.rgb(244, 242, 255));
        refresh();
    }

    void refresh() {
        styleWindow();
        ViewCompat.requestApplyInsets(container);
    }

    @SuppressWarnings("deprecation")
    private void styleWindow() {
        Window window = activity.getWindow();
        WindowCompat.enableEdgeToEdge(window);
        window.setBackgroundDrawable(new ColorDrawable(Color.rgb(244, 242, 255)));
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams params = window.getAttributes();
            params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(params);
        }
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
        controller.setAppearanceLightStatusBars(true);
        controller.setAppearanceLightNavigationBars(true);
        controller.show(WindowInsetsCompat.Type.systemBars());
        if (Build.VERSION.SDK_INT >= 29) window.setNavigationBarContrastEnforced(false);
        // Android 7 cannot render dark navigation icons: keep a readable theme-colour scrim.
        if (Build.VERSION.SDK_INT < 26) window.setNavigationBarColor(Color.rgb(98, 88, 234));
    }

    private void publishInsets() {
        float density = activity.getResources().getDisplayMetrics().density;
        String script = String.format(Locale.US,
            "document.documentElement.dataset.nativeEdge='true';" +
            "document.documentElement.style.setProperty('--app-native-safe-top','%.3fpx');" +
            "document.documentElement.style.setProperty('--app-native-safe-right','%.3fpx');" +
            "document.documentElement.style.setProperty('--app-native-safe-bottom','%.3fpx');" +
            "document.documentElement.style.setProperty('--app-native-safe-left','%.3fpx');",
            safeArea.top / density, safeArea.right / density, safeArea.bottom / density, safeArea.left / density);
        bridge.executeOnMainThread(() -> bridge.getWebView().evaluateJavascript(script, null));
    }
}
