package app.panelka.haus;

import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.AlarmClock;
import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;

/** Kleine Dinge, die nur das Handy selbst kann: Wecker stellen, Widget fuettern. */
@CapacitorPlugin(name = "Geraet")
public class GeraetPlugin extends Plugin {

    static final String PREFS = "widget";

    @Override
    public void load() {
        shared(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        shared(intent);
    }

    /** Text oder Textdatei, die ueber "Teilen" aus einer anderen App kommt. */
    private void shared(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        JSObject o = new JSObject();
        CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        Uri file = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if (file != null) {
            String content = read(file);
            if (content == null) return;
            o.put("text", content);
            o.put("datei", true);
        } else if (text != null && text.length() > 0) {
            o.put("text", text.toString());
            o.put("datei", false);
        } else return;
        // Nur einmal verwenden, auch wenn Android die App neu aufbaut.
        intent.removeExtra(Intent.EXTRA_TEXT);
        intent.removeExtra(Intent.EXTRA_STREAM);
        notifyListeners("geteilt", o, true);
    }

    private String read(Uri file) {
        try (InputStream in = getContext().getContentResolver().openInputStream(file)) {
            if (in == null) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > 12_000_000) return null;
            }
            try {
                return StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(out.toByteArray())).toString();
            } catch (CharacterCodingException e) {
                return new String(out.toByteArray(), Charset.forName("windows-1252")); // FDDB exportiert so
            }
        } catch (IOException | SecurityException e) {
            return null;
        }
    }

    @PluginMethod
    public void wecker(PluginCall call) {
        Integer hour = call.getInt("hour");
        Integer minute = call.getInt("minute");
        if (hour == null || minute == null) {
            call.reject("Uhrzeit fehlt");
            return;
        }
        Intent intent = new Intent(AlarmClock.ACTION_SET_ALARM)
            .putExtra(AlarmClock.EXTRA_HOUR, hour)
            .putExtra(AlarmClock.EXTRA_MINUTES, minute)
            .putExtra(AlarmClock.EXTRA_MESSAGE, call.getString("label", ""))
            .putExtra(AlarmClock.EXTRA_SKIP_UI, call.getBoolean("quiet", true));
        try {
            getActivity().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("Keine Uhr-App gefunden");
        } catch (SecurityException e) {
            call.reject("Die Uhr-App laesst das nicht zu");
        }
    }

    /** Haelt den Bildschirm an, solange ein Training laeuft. */
    @PluginMethod
    public void wach(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("an", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    /** Android fragt nach und legt die Fasten-Uhr auf den Startbildschirm. */
    @PluginMethod
    public void anheften(PluginCall call) {
        AppWidgetManager m = AppWidgetManager.getInstance(getContext());
        if (m.isRequestPinAppWidgetSupported() && m.requestPinAppWidget(new ComponentName(getContext(), FastenWidget.class), null, null)) call.resolve();
        else call.reject("Dein Startbildschirm kann das nicht von hier aus. Lang auf eine freie Stelle dr\u00fccken, dann Widgets.");
    }

    @PluginMethod
    public void widget(PluginCall call) {
        Context c = getContext();
        SharedPreferences.Editor e = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        JSObject d = call.getData();
        e.putBoolean("fastet", d.optBoolean("fastet", false));
        e.putLong("start", d.optLong("start", 0L));
        e.putInt("ziel", d.optInt("ziel", 16));
        e.putString("zeile", d.optString("zeile", ""));
        e.putString("gewicht", d.optString("gewicht", ""));
        e.apply();
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, FastenWidget.class));
        FastenWidget.draw(c, m, ids);
        call.resolve();
    }
}
