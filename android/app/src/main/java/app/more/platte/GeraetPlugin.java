package app.more.platte;

import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.AlarmClock;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Kleine Dinge, die nur das Handy selbst kann: Wecker stellen, Widget fuettern. */
@CapacitorPlugin(name = "Geraet")
public class GeraetPlugin extends Plugin {

    static final String PREFS = "widget";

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
