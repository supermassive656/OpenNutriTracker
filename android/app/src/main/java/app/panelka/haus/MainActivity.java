package app.panelka.haus;

import android.os.Bundle;
import android.webkit.WebSettings;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(GeraetPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Große Systemschrift gilt auch hier, aber nur so weit, wie die Seiten sie tragen.
        WebSettings settings = getBridge().getWebView().getSettings();
        settings.setTextZoom(Math.min(118, settings.getTextZoom()));
    }
}
