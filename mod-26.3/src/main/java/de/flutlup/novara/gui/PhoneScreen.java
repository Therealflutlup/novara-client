package de.flutlup.novara.gui;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.social.Chat;
import de.flutlup.novara.social.Granit;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;

import java.time.LocalTime;
import java.util.List;

/** Erweiterung "Handy-Menü": die Modul-Auswahl als Handy in der Hand (unten rechts, Spiel bleibt sichtbar). */
public class PhoneScreen extends GranitScreen {
    private static final int FRAME = 0xFF0B0C0E, SCREEN = 0xFF15161A, SKIN = 0xFFE0AC7E, SKIN_DARK = 0xFFC48A5C, SLEEVE = 0xFF2B4A7A;
    private static final int[] APP_COLORS = {0xFF3B82F6, 0xFF8B5CF6, 0xFFE5484D, 0xFF22C55E, 0xFFEC4899};
    private final long opened = System.currentTimeMillis();
    private Category cat; // null = Startbildschirm

    public PhoneScreen() { super("Granit", null); }

    @Override protected boolean frameless() { return true; }
    @Override public boolean isPauseScreen() { return false; }

    @Override
    protected void init() {
        ph = Math.min(280, height - 24);
        pw = Math.round(ph * 0.52f);
        px = width - pw - 28;
        py = height - ph - 10;
    }

    private float ease() {
        float t = Math.min(1f, (System.currentTimeMillis() - opened) / 220f);
        float e = 1 - (1 - t) * (1 - t) * (1 - t);
        return e;
    }

    @Override
    protected void drawPanel(GuiGraphicsExtractor ctx, int mx, int my) {
        int off = Math.round((1 - ease()) * (ph + 40));
        int x = px, y = py + off, w = pw, h = ph;

        // Hand (hinter dem Handy): Aermel, Handflaeche, Daumen
        rect(ctx, x + w / 2 - 22, y + h - 30, x + w / 2 + 40, height + 4, SLEEVE);
        Theme.roundRect(ctx, x - 6, y + h - 92, w + 12, 86, SKIN);
        rect(ctx, x - 6, y + h - 20, x + w + 6, y + h - 6, SKIN_DARK);

        // Gehaeuse + Bildschirm
        Theme.roundRect(ctx, x, y, w, h, FRAME);
        int sx = x + 5, sy = y + 6, sw = w - 10, sh = h - 12;
        Theme.roundRect(ctx, sx, sy, sw, sh, SCREEN);
        Theme.gradientH(ctx, sx, sy, sw, 2, Theme.ACCENT, Theme.ACCENT_2);
        rect(ctx, x + w / 2 - 14, y + 2, x + w / 2 + 14, y + 4, 0xFF222428); // Lautsprecher

        // Statusleiste
        LocalTime t = LocalTime.now();
        txt(ctx, String.format("%02d:%02d", t.getHour(), t.getMinute()), sx + 6, sy + 5, Theme.TEXT);
        String right = "● " + Granit.coins;
        txt(ctx, right, sx + sw - tw(right) - 6, sy + 5, 0xFFFFC94A);

        int top = sy + 18;
        if (cat == null) home(ctx, mx, my, sx, top, sw, sy + sh - 18);
        else list(ctx, mx, my, sx, top, sw, sy + sh - 18);

        // Home-Leiste
        int hb = sy + sh - 9;
        boolean hov = Theme.inside(mx, my, sx + sw / 2 - 24, hb - 4, 48, 10);
        rect(ctx, sx + sw / 2 - 20, hb, sx + sw / 2 + 20, hb + 2, hov ? Theme.TEXT : 0xFF6A6C72);
        regions.add(new Region(sx + sw / 2 - 24, hb - 4, 48, 10, () -> { if (cat != null) { cat = null; scrollY = 0; } else open(null); }));

        // Daumen vor dem Handy
        Theme.roundRect(ctx, x - 10, y + h - 70, 16, 44, SKIN);
        rect(ctx, x - 10, y + h - 30, x + 6, y + h - 26, SKIN_DARK);

        if (message != null && System.currentTimeMillis() - messageAt < 3000) {
            int bw = Math.min(sw - 8, tw(message) + 12);
            Theme.roundRect(ctx, sx + (sw - bw) / 2, top + 2, bw, 14, messageError ? 0xFF5A1D20 : 0xFF2A2B30);
            txt(ctx, fit(message, bw - 8), sx + (sw - bw) / 2 + 6, top + 5, Theme.TEXT);
        }
    }

    private void home(GuiGraphicsExtractor ctx, int mx, int my, int sx, int top, int sw, int bottom) {
        txtS(ctx, "Granit", sx + 8, top + 4, Theme.TEXT);
        txt(ctx, Granit.vip ? "VIP" : "", sx + sw - 24, top + 4, 0xFFFFC94A);
        int cols = 3, gap = 8;
        int size = (sw - 16 - gap * (cols - 1)) / cols;
        int y = top + 20, i = 0;
        Category[] cats = Category.values();
        Object[][] apps = new Object[cats.length + 5][];
        for (int c = 0; c < cats.length; c++) {
            Category cc = cats[c];
            long on = ModuleManager.byCategory(cc).stream().filter(Module::isEnabled).count();
            apps[c] = new Object[]{cc.title, APP_COLORS[c % APP_COLORS.length], on > 0 ? on + " an" : "", (Runnable) () -> { cat = cc; scrollY = 0; }};
        }
        int un = Chat.unreadTotal();
        apps[cats.length] = new Object[]{"Chat", 0xFF60A5FA, un > 0 ? String.valueOf(un) : "", (Runnable) () -> open(new ChatScreen(this))};
        apps[cats.length + 1] = new Object[]{"Freunde", 0xFF3DDC84, "", (Runnable) () -> open(new FriendsScreen(this))};
        apps[cats.length + 2] = new Object[]{"Server", 0xFFFFC94A, "", (Runnable) () -> open(new ServerScreen(this))};
        apps[cats.length + 3] = new Object[]{"Granit", Theme.ACCENT, "", (Runnable) () -> open(new GranitHubScreen(null))};
        apps[cats.length + 4] = new Object[]{"Alle", 0xFF6B7280, "", (Runnable) () -> open(new ClickGuiScreen())};
        for (Object[] a : apps) {
            int ax = sx + 8 + (i % cols) * (size + gap), ay = y + (i / cols) * (size + 18);
            if (ay + size > bottom) break;
            boolean hover = Theme.inside(mx, my, ax, ay, size, size);
            int col = (int) a[1];
            Theme.roundRect(ctx, ax, ay, size, size, hover ? lighten(col) : col);
            String label = (String) a[0];
            String letter = label.substring(0, 1);
            txtS(ctx, letter, ax + (size - tw(letter)) / 2, ay + (size - 8) / 2, Theme.TEXT);
            String badge = (String) a[2];
            if (!badge.isEmpty()) {
                int bw = tw(badge) + 6;
                Theme.roundRect(ctx, ax + size - bw + 3, ay - 3, bw, 10, 0xFFE5484D);
                txt(ctx, badge, ax + size - bw + 6, ay - 2, Theme.TEXT);
            }
            String l = fit(label, size + gap - 2);
            txt(ctx, l, ax + (size - tw(l)) / 2, ay + size + 3, 0xFFD0D2D8);
            regions.add(new Region(ax, ay, size, size, (Runnable) a[3]));
            i++;
        }
    }

    private void list(GuiGraphicsExtractor ctx, int mx, int my, int sx, int top, int sw, int bottom) {
        button(ctx, sx + 6, top + 1, 16, 13, "←", mx, my, 0, () -> { cat = null; scrollY = 0; });
        txtS(ctx, cat.title, sx + 27, top + 4, Theme.TEXT);
        List<Module> mods = ModuleManager.byCategory(cat);
        int y0 = top + 20, rowH = 20;
        scrollMax = Math.max(0, mods.size() * rowH - (bottom - y0));
        if (scrollY > scrollMax) scrollY = scrollMax;
        clip(ctx, sx, y0, sx + sw, bottom);
        int y = y0 - (int) scrollY;
        for (Module m : mods) {
            boolean vis = y + rowH > y0 && y < bottom;
            boolean hover = vis && Theme.inside(mx, my, sx + 4, y, sw - 8, rowH - 2);
            card(ctx, sx + 4, y, sw - 8, rowH - 2, hover, 0);
            txt(ctx, fit(m.getName(), sw - 44), sx + 9, y + 5, m.isEnabled() ? Theme.TEXT : 0xFFB8BAC0);
            // Schalter
            int swx = sx + sw - 30, swy = y + 5;
            Theme.roundRect(ctx, swx, swy, 20, 8, m.isEnabled() ? Theme.ACCENT : Theme.OFF);
            int knob = m.isEnabled() ? swx + 12 : swx + 1;
            Theme.roundRect(ctx, knob, swy + 1, 7, 6, Theme.TEXT);
            if (vis) regions.add(new Region(sx + 4, Math.max(y, y0), sw - 8, Math.min(rowH - 2, bottom - Math.max(y, y0)), m::toggle));
            y += rowH;
        }
        unclip(ctx);
        if (mods.isEmpty()) txt(ctx, "Keine Module", sx + 9, y0 + 4, Theme.MUTED);
    }

    private static int lighten(int c) {
        int r = Math.min(255, ((c >> 16) & 0xFF) + 25), g = Math.min(255, ((c >> 8) & 0xFF) + 25), b = Math.min(255, (c & 0xFF) + 25);
        return 0xFF000000 | (r << 16) | (g << 8) | b;
    }
}
