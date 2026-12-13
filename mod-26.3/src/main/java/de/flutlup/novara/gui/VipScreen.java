package de.flutlup.novara.gui;

import de.flutlup.novara.social.Granit;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;

import java.util.Locale;

/** VIP-Pass: 30 Tage oder lebenslang, bezahlt mit Coins. */
public class VipScreen extends GranitScreen {
    private static final String[] PERKS = {
            "Goldener Name und ★-Abzeichen über dem Kopf",
            "Alle Nametag-Logos frei, dazu das VIP-Logo ✪",
            "Exklusives animiertes VIP-Cape",
            "+50 % Online-Coins (150 statt 100 pro halbe Stunde)",
            "Doppelte Tagesbelohnungen",
    };
    private String pending;
    private long pendingAt;
    private boolean busy;

    public VipScreen(Screen parent) { super("★ VIP-Pass", parent); }

    @Override
    protected void init() {
        layout(420, 270);
        Granit.refreshMe(null);
    }

    @Override
    protected void drawPanel(GuiGraphicsExtractor ctx, int mx, int my) {
        header(ctx, mx, my);
        int x = px + 14, y = py + 32;

        // Status
        int stc = Granit.vip ? 0xFF4A3A12 : Theme.CARD;
        Theme.roundRect(ctx, x, y, pw - 28, 24, stc);
        txtS(ctx, Granit.vip ? "★ " + Granit.vipText() : "Du hast noch kein VIP", x + 8, y + 8, Granit.vip ? 0xFFFFD45A : Theme.TEXT);
        y += 32;

        txt(ctx, "Das bekommst du:", x, y, Theme.MUTED);
        y += 12;
        for (String p : PERKS) {
            txt(ctx, "✔", x + 2, y, 0xFFFFD45A);
            txt(ctx, p, x + 14, y, Theme.TEXT);
            y += 12;
        }
        y += 8;

        // Kaufkarten
        int cw = (pw - 28 - 10) / 2, ch = 64;
        drawOffer(ctx, x, y, cw, ch, "30 Tage", Granit.vip30Price, "30d", mx, my,
                Granit.vip && !Granit.vipLifetime ? "verlängert um 30 Tage" : "monatlich, verlängerbar");
        drawOffer(ctx, x + cw + 10, y, cw, ch, "Lebenslang", Granit.vipLifetimePrice, "lifetime", mx, my, "einmal zahlen, für immer");
        txt(ctx, "Coins verdienst du mit Tagesbelohnungen und Online-Zeit.", x, py + ph - 14, Theme.MUTED);
    }

    private void drawOffer(GuiGraphicsExtractor ctx, int x, int y, int w, int h, String title, int price, String id, int mx, int my, String sub) {
        boolean hover = Theme.inside(mx, my, x, y, w, h);
        boolean disabled = Granit.vipLifetime;
        card(ctx, x, y, w, h, hover && !disabled, id.equals("lifetime") ? 0xFFFFC94A : Theme.ACCENT);
        txtS(ctx, title, x + 8, y + 7, id.equals("lifetime") ? 0xFFFFD45A : Theme.TEXT);
        txt(ctx, sub, x + 8, y + 19, Theme.MUTED);
        boolean confirm = id.equals(pending) && System.currentTimeMillis() - pendingAt < 4000;
        String label = disabled ? "✔ Hast du schon" : confirm ? "Wirklich kaufen?" : "● " + String.format(Locale.GERMANY, "%,d", price) + " Coins";
        int bc = disabled ? Theme.OFF : confirm ? 0xFF7A3E12 : Granit.coins >= price ? 0xFF3A2A1F : 0xFF2A1A1A;
        button(ctx, x + 8, y + h - 24, w - 16, 17, label, mx, my, bc, disabled ? null : () -> buy(id, price, title));
    }

    private void buy(String id, int price, String title) {
        if (busy) return;
        if (Granit.coins < price) { say("Dir fehlen " + String.format(Locale.GERMANY, "%,d", price - Granit.coins) + " Coins", true); return; }
        if (!id.equals(pending) || System.currentTimeMillis() - pendingAt > 4000) {
            pending = id;
            pendingAt = System.currentTimeMillis();
            say("Nochmal klicken: VIP " + title + " für " + price + " Coins", false);
            return;
        }
        pending = null;
        busy = true;
        Granit.buy("vip", id, err -> {
            busy = false;
            if (err != null) say(err, true);
            else { say("Willkommen im VIP-Club! ★", false); Granit.notify("VIP aktiviert", "Danke! Alle VIP-Vorteile sind freigeschaltet."); }
        });
    }
}
