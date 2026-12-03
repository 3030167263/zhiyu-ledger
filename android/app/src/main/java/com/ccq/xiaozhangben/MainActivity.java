package com.ccq.xiaozhangben;

import android.os.Bundle;
import android.content.res.Configuration;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private EdgeToEdgeController edgeController;
    private SystemSplashHandoff splashHandoff;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        splashHandoff = new SystemSplashHandoff(this);
        splashHandoff.installBeforeCreate();
        registerPlugin(com.ccq.xiaozhangben.legacy.LegacyReviewPlugin.class);
        registerPlugin(com.ccq.xiaozhangben.voice.ZhiyuSpeechPlugin.class);
        super.onCreate(savedInstanceState);
        if (getBridge() != null) {
            splashHandoff.connect(getBridge());
            edgeController = new EdgeToEdgeController(this, getBridge());
            edgeController.install();
        }
    }

    @Override public void onDestroy() {
        if (splashHandoff != null) splashHandoff.release();
        super.onDestroy();
    }

    @Override
    public void onResume() {
        super.onResume();
        if (edgeController != null) edgeController.refresh();
    }

    @Override
    public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        if (edgeController != null) edgeController.refresh();
    }
}
