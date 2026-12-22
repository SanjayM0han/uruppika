package app.uruppika;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import java.util.Calendar;

public final class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        try {
            int kind = intent == null ? 0 : intent.getIntExtra("kind", 0);
            Store store = new Store(ctx.getFilesDir());
            Logic.Status s = Logic.Status.parse(store.read("status.txt"));
            long now = System.currentTimeMillis();
            String today = Logic.day(now);
            store.write("beat.txt", String.valueOf(now));   // an alarm ran: the phone has not stopped them
            Heal.run(ctx);
            LeftWidget.refresh(ctx);
            if (kind == Alarms.DUE) {
                String[] sal = Logic.salNote(s, store.read("salgot.txt"), today);
                if (sal != null) Notif.show(ctx, Notif.REMIND, Notif.ID_SAL, sal[0], sal[1]);
                String[] low = Logic.balNote(s, store.read("bal.txt"), store.read("pending.txt"), today, now);
                if (low != null) Notif.show(ctx, Notif.REMIND, Notif.ID_BAL, low[0], low[1]);
                // special days and money to-dos have notes of their own when the morning brief, which names them, is off
                String[] days = Logic.dayNote(s, today, Logic.nextDay(now));
                if (days != null) Notif.show(ctx, Notif.REMIND, Notif.ID_DAY, days[0], days[1]);
                String[] todo = Logic.todoNote(s, today);
                if (todo != null) Notif.show(ctx, Notif.REMIND, Notif.ID_TODO, todo[0], todo[1]);
                if (!s.nDue && !s.nBrief) return;
                String[] note = s.nBrief ? Logic.briefNote(s, today, Logic.nextDay(now)) : Logic.dueNote(s, today, Logic.nextDay(now));
                if (note != null) Notif.show(ctx, Notif.REMIND, Notif.ID_DUE, note[0], note[1]);
            } else if (kind == Alarms.MIDNIGHT) {
                String[] r = Backup.run(ctx, store, false);
                if (r[0].equals("0") && !Backup.dirUri(store).isEmpty())
                    Notif.show(ctx, Notif.REMIND, Notif.ID_BACKUP, "The weekly backup didn't work", r[1]);
            } else if (kind == Alarms.WEEK) {
                Calendar cal = Calendar.getInstance();
                if (!s.nWeek || cal.get(Calendar.DAY_OF_WEEK) != Calendar.SUNDAY || today.equals(store.read("weeksent.txt").trim())) return;
                String[] note = Logic.weekNote(store.read("week.txt"), store.read("pending.txt"), today);
                store.write("weeksent.txt", today);
                if (note != null) Notif.show(ctx, Notif.REMIND, Notif.ID_WEEK, note[0], note[1]);
            } else if (kind == Alarms.NUDGE) {
                String[] hab = Logic.habNote(s, today);
                if (hab != null) Notif.show(ctx, Notif.REMIND, Notif.ID_HAB, hab[0], hab[1]);
                if (Logic.nudge(s, store.read("pending.txt"), today))
                    Notif.show(ctx, Notif.REMIND, Notif.ID_NUDGE, "Nothing logged today", "Add any cash spends, or mark it a no-spend day to keep your streak.");
            }
        } catch (Throwable e) {
            Crash.note(ctx, e);
        }
    }
}
