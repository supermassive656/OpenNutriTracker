package app.more.platte;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;

/** Startbildschirm: laufende Fastenzeit. Die Uhr tickt von selbst, ohne dass die App laeuft. */
public class FastenWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        draw(context, manager, ids);
    }

    static void draw(Context c, AppWidgetManager m, int[] ids) {
        SharedPreferences p = c.getSharedPreferences(GeraetPlugin.PREFS, Context.MODE_PRIVATE);
        boolean on = p.getBoolean("fastet", false);
        long start = p.getLong("start", 0L);
        int goal = p.getInt("ziel", 16);
        for (int id : ids) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.fasten_widget);
            if (on && start > 0) {
                long base = SystemClock.elapsedRealtime() - (System.currentTimeMillis() - start);
                v.setViewVisibility(R.id.w_uhr, View.VISIBLE);
                v.setViewVisibility(R.id.w_gross, View.GONE);
                v.setChronometer(R.id.w_uhr, base, null, true);
                long min = (System.currentTimeMillis() - start) / 60000L;
                v.setViewVisibility(R.id.w_balken, View.VISIBLE);
                v.setProgressBar(R.id.w_balken, goal * 60, (int) Math.min(goal * 60L, Math.max(0L, min)), false);
                v.setTextViewText(R.id.w_titel, c.getString(R.string.widget_fasten, goal));
            } else {
                v.setViewVisibility(R.id.w_uhr, View.GONE);
                v.setViewVisibility(R.id.w_balken, View.GONE);
                v.setViewVisibility(R.id.w_gross, View.VISIBLE);
                String line = p.getString("zeile", "");
                v.setTextViewText(R.id.w_gross, line.isEmpty() ? "\u041c\u043e\u0440\u0435" : line);
                v.setTextViewText(R.id.w_titel, c.getString(R.string.widget_essen));
            }
            v.setTextViewText(R.id.w_gewicht, p.getString("gewicht", ""));
            Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            v.setOnClickPendingIntent(R.id.w_alles, PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
            m.updateAppWidget(id, v);
        }
    }
}
