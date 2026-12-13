package de.flutlup.novara.gui;

import de.flutlup.novara.config.ConfigManager;
import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.BadgeModule;
import de.flutlup.novara.social.Bridge;
import de.flutlup.novara.social.Granit;
import de.flutlup.novara.social.Platform;
import de.flutlup.novara.social.Tags;
import de.flutlup.novara.social.Tint;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;

import java.util.List;

/** Mein Profil: Nametag-Logo, Cosmetics einfärben, Haustier-Name, Einstellungen und Konto-Wechsel. */
public class AccountScreen extends GranitScreen {
    private static int tab; // 0 = Nametag, 1 = Anpassen, 2 = Konto
    private Field petField;
    private volatile List<Bridge.Account> accounts;
    private volatile String accountError;
    private boolean busy;

    public AccountScreen(Screen parent) { super("Mein Profil", parent); }

    @Override
    protected void init() {
        layout(440, 300);
        petField = field(-500, -500, 120, "Name für dein Haustier", 20);
        if (Granit.petName != null) petField.set(Granit.petName);
        Granit.refreshShop(null);
        Granit.refreshMe(null);
        loadAccounts();
    }

    private void loadAccounts() {
        accountError = null;
        Bridge.accounts().thenAccept(l -> accounts = l).exceptionally(e -> {
            Throwable c = e.getCause() != null ? e.getCause() : e;
            accountError = c.getMessage();
            return null;
        });
    }

    @Override
    protected void drawPanel(GuiGraphicsExtractor ctx, int mx, int my) {
        header(ctx, mx, my);
        int x = px + 14, w = pw - 28;
        String[] tabs = {"Nametag", "Cosmetics anpassen", "Konto"};
        int tx = x;
        for (int i = 0; i < tabs.length; i++) {
            int bw = tw(tabs[i]) + 14;
            final int t = i;
            button(ctx, tx, py + 30, bw, 15, tabs[i], mx, my, tab == i ? 0xFF3A2A1F : Theme.CARD, () -> { tab = t; scrollY = 0; });
            if (tab == i) rect(ctx, tx + 3, py + 44, tx + bw - 3, py + 45, Theme.ACCENT);
            tx += bw + 4;
        }
        petField.move(tab == 1 ? x + 92 : -500, tab == 1 ? py + 196 : -500, 150);
        int y = py + 54;
        if (tab == 0) drawNametag(ctx, x, y, w, mx, my);
        else if (tab == 1) drawCustomize(ctx, x, y, w, mx, my);
        else drawAccount(ctx, x, y, w, mx, my);
    }

    // ---------------- Nametag ----------------
    private void drawNametag(GuiGraphicsExtractor ctx, int x, int y, int w, int mx, int my) {
        // Vorschau
        Theme.roundRect(ctx, x, y, w, 26, 0xFF0B0C0D);
        String role = Granit.roleName != null ? "[" + Granit.roleName + "] " : "";
        String icon = (Granit.iconGlyph == null ? "⛏" : Granit.iconGlyph) + " ";
        String name = playerName();
        int total = tw(role) + tw(icon) + tw(name);
        int sx = x + (w - total) / 2;
        Theme.roundRect(ctx, sx - 6, y + 6, total + 12, 14, 0x60000000);
        if (!role.isEmpty()) { txtS(ctx, role, sx, y + 9, Tags.roleColor(Granit.role)); sx += tw(role); }
        txtS(ctx, icon, sx, y + 9, Granit.vip ? Tags.VIP_NAME : Tags.ICON); sx += tw(icon);
        txtS(ctx, name, sx, y + 9, Granit.vip ? Tags.VIP_NAME : Theme.TEXT);
        y += 32;
        txt(ctx, "So sehen dich andere Granit-Spieler. Wähle dein Logo:", x, y, Theme.MUTED);
        y += 12;

        Granit.Category icons = Granit.shop().stream().filter(c -> c.id().equals("icons")).findFirst().orElse(null);
        if (icons == null) { txt(ctx, "Lade …", x, y + 6, Theme.MUTED); }
        else {
            int cs = 34, gap = 5, cols = Math.max(1, (w + gap) / (cs + gap));
            int i = 0;
            for (Granit.Item it : icons.items()) {
                int cx = x + (i % cols) * (cs + gap), cy = y + (i / cols) * (cs + 13 + gap);
                boolean hover = Theme.inside(mx, my, cx, cy, cs, cs);
                boolean sel = it.id().equals(Granit.icon);
                card(ctx, cx, cy, cs, cs, hover, sel ? Theme.ACCENT : 0);
                String g = it.glyph() == null ? "?" : it.glyph();
                txtS(ctx, g, cx + (cs - tw(g)) / 2, cy + 13, it.owned() ? (it.vipOnly() ? 0xFFFFD45A : 0xFFFFAA00) : 0xFF55575E);
                String sub = it.owned() ? (sel ? "✔" : "") : it.vipOnly() ? "VIP" : String.valueOf(it.price());
                txt(ctx, sub, cx + (cs - tw(sub)) / 2, cy + cs + 2, it.owned() ? Theme.ACCENT : Theme.MUTED);
                regions.add(new Region(cx, cy, cs, cs, () -> pickIcon(it)));
                i++;
            }
        }
        // Einstellungen
        BadgeModule b = ModuleManager.get(BadgeModule.class);
        int by = py + ph - 22;
        toggleRow(ctx, x, by, "Eigenes Nametag sehen", b.self.isOn(), mx, my, () -> { b.self.toggle(); ConfigManager.save(); });
        toggleRow(ctx, x + w / 2, by, "Rollen anzeigen", b.roles.isOn(), mx, my, () -> { b.roles.toggle(); ConfigManager.save(); });
    }

    private void pickIcon(Granit.Item it) {
        if (!it.owned()) {
            if (it.vipOnly()) open(new VipScreen(this));
            else open(new ShopScreen(this, "icons"));
            return;
        }
        if (busy) return;
        busy = true;
        Granit.setIcon(it.id(), err -> { busy = false; say(err != null ? err : "Logo geändert: " + it.glyph(), err != null); });
    }

    // ---------------- Anpassen ----------------
    private void drawCustomize(GuiGraphicsExtractor ctx, int x, int y, int w, int mx, int my) {
        txt(ctx, "Färbe deinen Hut und deine Flügel ein – alle Granit-Spieler sehen es.", x, y, Theme.MUTED);
        y += 16;
        y = colorRow(ctx, x, y, w, "Hut-Farbe", Granit.hatColor, "hatColor", mx, my);
        y = colorRow(ctx, x, y, w, "Flügel-Farbe", Granit.wingsColor, "wingsColor", mx, my);
        y += 6;
        txt(ctx, "Haustier-Name", x, y + 4, Theme.TEXT);
        button(ctx, x + 248, y, 70, 16, "Speichern", mx, my, 0xFF3A2A1F, () -> custom("petName", petField.get().trim(), "Name gespeichert"));
        button(ctx, x + 322, y, 60, 16, "Löschen", mx, my, 0, () -> { petField.set(""); custom("petName", "", "Name entfernt"); });
        y += 26;
        txt(ctx, "Der Name schwebt über deinem Haustier.", x, y, Theme.MUTED);
        y += 22;
        button(ctx, x, y, w, 18, "Cosmetics auswählen (Vorschau) →", mx, my, 0, () -> open(new CosmeticsScreen(this)));
        button(ctx, x, y + 22, w, 18, "Mehr Cosmetics im Shop →", mx, my, 0, () -> open(new ShopScreen(this, "hats")));
    }

    private int colorRow(GuiGraphicsExtractor ctx, int x, int y, int w, String label, String current, String key, int mx, int my) {
        txt(ctx, label, x, y + 5, Theme.TEXT);
        List<String> colors = Granit.colors.isEmpty() ? List.of("", "#E8833A", "#E5484D", "#5B8CFF", "#3DDC84", "#FFFFFF") : Granit.colors;
        int cx = x + 92, s = 16, gap = 4;
        for (String c : colors) {
            boolean sel = (c.isEmpty() && current == null) || c.equalsIgnoreCase(current == null ? "" : current);
            boolean hover = Theme.inside(mx, my, cx, y, s, s);
            if (sel || hover) Theme.roundRect(ctx, cx - 2, y - 2, s + 4, s + 4, sel ? Theme.ACCENT : 0xFF55575E);
            if (c.isEmpty()) {
                Theme.roundRect(ctx, cx, y, s, s, 0xFF2A2B30);
                txt(ctx, "∅", cx + (s - tw("∅")) / 2, y + 4, Theme.MUTED);
            } else Theme.roundRect(ctx, cx, y, s, s, Tint.argb(c, 0xFFFFFFFF));
            final String val = c;
            regions.add(new Region(cx, y, s, s, () -> custom(key, val, val.isEmpty() ? label + ": Original" : label + " geändert")));
            cx += s + gap;
        }
        return y + s + 10;
    }

    private void custom(String key, String value, String ok) {
        if (busy) return;
        busy = true;
        Granit.setCustom(key, value, err -> { busy = false; say(err != null ? err : ok, err != null); });
    }

    // ---------------- Konto ----------------
    private void drawAccount(GuiGraphicsExtractor ctx, int x, int y, int w, int mx, int my) {
        card(ctx, x, y, w, 40, false, 0);
        txtS(ctx, playerName(), x + 8, y + 7, Granit.vip ? Tags.VIP_NAME : Theme.TEXT);
        String info = (Granit.roleName != null ? Granit.roleName + " · " : "") + Granit.vipText() + " · " + Granit.coinsText() + " Coins";
        txt(ctx, info, x + 8, y + 22, Theme.MUTED);
        y += 48;

        toggleRow(ctx, x, y, "Freunde sehen, auf welchem Server ich bin", Granit.showServer, mx, my,
                () -> custom("showServer", String.valueOf(!Granit.showServer), "Gespeichert"));
        y += 24;

        txtS(ctx, "Konto wechseln", x, y, Theme.TEXT);
        y += 14;
        List<Bridge.Account> list = accounts;
        if (list == null) {
            String msg = accountError != null
                    ? (Bridge.launcherRunning() ? accountError : "Konto-Wechsel geht, wenn du über den Granit Launcher spielst.")
                    : "Frage den Launcher …";
            txt(ctx, fit(msg, w), x, y + 2, Theme.MUTED);
            y += 16;
        } else {
            for (Bridge.Account a : list) {
                boolean me = a.name().equalsIgnoreCase(playerName());
                card(ctx, x, y, w, 20, false, me ? Theme.ACCENT : 0);
                txt(ctx, a.name(), x + 8, y + 6, Theme.TEXT);
                if (me) txt(ctx, "aktiv", x + w - 8 - tw("aktiv"), y + 6, Theme.ACCENT);
                else button(ctx, x + w - 78, y + 2, 74, 16, "Wechseln", mx, my, 0xFF3A2A1F, () -> switchTo(a));
                y += 24;
            }
        }
        button(ctx, x, y + 2, 150, 16, "+ Konto hinzufügen", mx, my, 0, () -> {
            if (!Bridge.launcherRunning()) { say("Öffne den Granit Launcher, um Konten hinzuzufügen", true); return; }
            Bridge.showLauncher("accounts");
            say("Im Launcher-Fenster anmelden – danach hier wechseln", false);
        });
        button(ctx, x + 154, y + 2, 80, 16, "Neu laden", mx, my, 0, this::loadAccounts);
    }

    private void switchTo(Bridge.Account a) {
        if (busy) return;
        busy = true;
        say("Wechsle zu " + a.name() + " – das Spiel startet neu …", false);
        Bridge.switchTo(a.uuid()).thenAccept(msg -> Platform.runOnMain(() -> { busy = false; say(msg, false); }))
                .exceptionally(e -> {
                    Throwable c = e.getCause() != null ? e.getCause() : e;
                    Platform.runOnMain(() -> { busy = false; say(c.getMessage(), true); });
                    return null;
                });
    }

    private void toggleRow(GuiGraphicsExtractor ctx, int x, int y, String label, boolean on, int mx, int my, Runnable r) {
        Theme.toggle(ctx, x, y + 2, on);
        txt(ctx, label, x + 28, y + 4, Theme.TEXT);
        regions.add(new Region(x, y, 28 + tw(label), 15, r));
    }
}
