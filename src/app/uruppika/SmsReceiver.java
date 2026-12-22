package app.uruppika;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.provider.Telephony;
import android.telephony.SmsMessage;

/** Runs when an SMS arrives. Notes bank debits for the app to log, and shows what is left today. */
public final class SmsReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        try {
            if (intent == null || !Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) return;
            SmsMessage[] parts = Telephony.Sms.Intents.getMessagesFromIntent(intent);
            if (parts == null || parts.length == 0 || parts[0] == null) return;
            String from = parts[0].getDisplayOriginatingAddress();
            StringBuilder body = new StringBuilder();
            for (SmsMessage p : parts) if (p != null && p.getDisplayMessageBody() != null) body.append(p.getDisplayMessageBody());
            long now = System.currentTimeMillis();
            Store store = new Store(ctx.getFilesDir());
            // any SMS shows the phone lets the app hear them: the inbox check uses this time to tell a bank message that was missed
            store.write("smsrun.txt", String.valueOf(now));
            Heal.run(ctx);
            SmsParser.Txn t = Rules.apply(Rules.parse(store.read("fix.txt")), from, body.toString(), now, SmsParser.parse(from, body.toString(), now));
            if (t == null || t.type.equals("skip")) return;
            Logic.Status s = Logic.Status.parse(store.read("status.txt"));
            if (!s.autolog) return;
            if (!s.cur.equals("INR")) return;   // bank messages are in rupees: under another currency the app works them out at your rate when it is opened
            // the balance the bank states, kept for the morning check against bills that are due
            if (t.bal >= 0 && t.instKind.equals("acct") && !t.instId.isEmpty()) store.append("bal.txt", t.instId + "|" + SmsParser.num(t.bal) + "|" + now);
            boolean atm = t.type.equals("atm");
            if ((t.type.equals("spend") || atm) && t.amount > 0) {
                String pending = store.read("pending.txt");
                if (Logic.isDupPending(pending, now, t.amount)) return;
                String who = atm ? "" : t.who.replace('|', ' ').replace('\n', ' ');
                if (Logic.pairedOther(pending, now, t.amount, "s")) {
                    // a notification for this payment, from the payment app or the bank's app, came first and is already counted
                    store.append("pending.txt", now + "|" + SmsParser.num(t.amount) + "|9|" + who + "|s");
                    return;
                }
                int kind = Logic.kind(s, t.amount, atm, who, t.hint.equals("cardbill"));
                store.append("pending.txt", now + "|" + SmsParser.num(t.amount) + "|" + kind + "|" + who + "|s");
                LeftWidget.refresh(ctx);
                if (kind == 0 && !atm) CapAlert.afterPayee(ctx, store, s, who, t.amount, now);
                if (!s.nSpend) return;
                String[] note = Logic.spendNote(s, store.read("pending.txt"), Logic.day(now), t.amount, who, kind);
                boolean ask = kind == 1;
                if (kind == 0 && !atm) Notif.spend(ctx, note[0], note[1], now, t.amount);
                else Notif.show(ctx, ask ? Notif.REMIND : Notif.SPEND, ask ? Notif.ID_HELD : Notif.ID_SPEND, atm ? Logic.rs(t.amount) + " withdrawn. Count it as spending?" : note[0], note[1]);
            } else if (t.type.equals("stmt") && s.nDue) {
                String card = t.instId.isEmpty() ? "Card bill" : "Card ending " + t.instId;
                String due = t.due.isEmpty() ? "" : ", due " + t.due.substring(8) + "/" + t.due.substring(5, 7);
                Notif.show(ctx, Notif.REMIND, Notif.ID_BILL, card + ": " + Logic.rs(t.amount) + due, "Open Uruppika to track this bill.");
            } else {
                // not a payment to count: an upcoming debit, one that bounced, a low balance, a spend in foreign money, or money in
                if (t.type.equals("credit") && Logic.salSeen(s, t.amount)) store.write("salgot.txt", Logic.day(now));
                String[] extra = Logic.alertNote(s, t, store.read("bal.txt"));
                if (extra != null) Notif.show(ctx, Notif.REMIND, Notif.ID_ALERT, extra[0], extra[1]);
            }
        } catch (Throwable e) {
            Crash.note(ctx, e);
        }
    }
}
