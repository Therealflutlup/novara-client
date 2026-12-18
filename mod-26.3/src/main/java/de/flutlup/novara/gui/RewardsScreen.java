package de.flutlup.novara.gui;

import de.flutlup.novara.social.Granit;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;

/** Tagesbelohnungen (7-Tage-Kalender) und Online-Belohnung (alle 30 Minuten). */
public class RewardsScreen extends GranitScreen {
    private boolean busy;

    public RewardsScreen(Screen parent) { super("Belohnungen", parent); }

    @Override
    protected void init() {
        layout(440, 280);
        Granit.refreshMe(null);
    }

    @Override
    protected void drawPanel(GuiGraphicsExtractor ctx, int mx, int my) {
        header(ctx, mx, my);
        int x = px + 14, y = py + 32;
        txtS(ctx, "Tagesbelohnung", x, y, Theme.TEXT);
        txt(ctx, "Jeden Tag abholen – wer einen Tag auslässt, fängt wieder bei Tag 1 an.", x, y + 12, Theme.MUTED);
        y += 28;

        int[] rewards = Granit.dailyRewards;
        int n = rewards.length;
        int gap = 5, cw = (pw - 28 - gap * (n - 1)) / n, ch = 66;
        int today = Granit.dailyNext;
        for (int d = 1; d <= n; d++) {
            int cx = x + (d - 1) * (cw + gap);
            boolean done = d < today || (d == today && Granit.dailyClaimed);
            boolean current = d == today && !Granit.dailyClaimed;
            int border = current ? Theme.ACCENT : d == n ? 0xFFFFC94A : 0;
            card(ctx, cx, y, cw, ch, current && Theme.inside(mx, my, cx, y, cw, ch), border);
            String dl = "Tag " + d;
            txt(ctx, dl, cx + (cw - tw(dl)) / 2, y + 6, done ? Theme.MUTED : Theme.TEXT);
            String amount = ("Zufall".equals(Granit.extra(d)) ? "~" : "+") + rewards[d - 1];
            txtS(ctx, amount, cx + (cw - tw(amount)) / 2, y + 22, done ? Theme.MUTED : d == n ? 0xFFFFD45A : Theme.ACCENT_2);
            String ex = Granit.extra(d);
            if (ex != null) {
                String el = "+ " + ex;
                int ec = done ? Theme.MUTED : switch (ex) { case "VIP" -> 0xFFFFD45A; case "Box" -> 0xFF5EEAD4; case "Emote" -> 0xFF60A5FA; default -> 0xFFC084FC; };
                txt(ctx, el, cx + (cw - tw(el)) / 2, y + 35, ec);
            }
            String st = done ? "✔" : current ? "heute" : "";
            txt(ctx, st, cx + (cw - tw(st)) / 2, y + 50, done ? 0xFF3DDC84 : Theme.ACCENT);
            if (current) regions.add(new Region(cx, y, cw, ch, this::claim));
        }
        y += ch + 8;
        String btn = Granit.dailyClaimed ? "✔ Heute abgeholt – morgen geht's weiter" : "Tag " + today + " abholen: +" + Granit.reward(today) + " Coins";
        button(ctx, x, y, pw - 28, 18, btn, mx, my, Granit.dailyClaimed ? Theme.OFF : 0xFF3A2A1F, Granit.dailyClaimed ? null : this::claim);
        if (Granit.dailyClaimed && Granit.dailyLastText != null) {
            String got = "Heute: " + Granit.dailyLastText;
            txt(ctx, got, x, y + 22, 0xFF3DDC84);
        } else txt(ctx, "Extras: Emotes, Cosmetics, VIP auf Probe und Mystery-Boxen", x, y + 22, Theme.MUTED);
        if (Granit.vip) { String v = "★ VIP: doppelte Coins"; txt(ctx, v, px + pw - 14 - tw(v), y + 22, 0xFFFFD45A); }
        y += 40;

        // Online-Belohnung
        txtS(ctx, "Online-Belohnung", x, y, Theme.TEXT);
        txt(ctx, "Alle 30 Minuten, die du spielst: +" + Granit.onlineReward + " Coins" + (Granit.vip ? " (VIP-Bonus)" : ""), x, y + 12, Theme.MUTED);
        y += 26;
        long left = Granit.nextCoinsInMs();
        float p = 1f - left / (float) Math.max(1, Granit.onlineStepMs);
        bar(ctx, x, y, pw - 28, 9, p);
        long sec = left / 1000;
        String time = Granit.connected() ? String.format("Noch %d:%02d Minuten", sec / 60, sec % 60) : "Nicht verbunden";
        txt(ctx, time, x, y + 14, Theme.ACCENT_2);
        String hint = "Zählt nur, solange das Spiel offen ist.";
        txt(ctx, hint, px + pw - 14 - tw(hint), y + 14, Theme.MUTED);
    }

    private void claim() {
        if (busy || Granit.dailyClaimed) return;
        busy = true;
        Granit.claimDaily(err -> {
            busy = false;
            if (err != null) say(err, true);
            else say("Abgeholt: " + (Granit.dailyLastText != null ? Granit.dailyLastText : Granit.coinsText() + " Coins"), false);
        });
    }
}
