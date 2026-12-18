package de.flutlup.novara.gui;

import de.flutlup.novara.emote.EmoteManager;
import de.flutlup.novara.social.Granit;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Shop mit Kategorien: Emotes, Capes, Hüte, Flügel, Haustiere, Auren, Spuren, Nametag-Logos und VIP. */
public class ShopScreen extends GranitScreen {
    private static String category = "emotes";
    private static boolean onlyMine;
    private String pending;
    private long pendingAt;
    private boolean busy;

    public ShopScreen(Screen parent) { this(parent, null); }

    public ShopScreen(Screen parent, String startCategory) {
        super("Shop", parent);
        if (startCategory != null) category = startCategory;
    }

    @Override
    protected void init() {
        layout(480, 310);
        Granit.refreshShop(null);
    }

    @Override
    protected void drawPanel(GuiGraphicsExtractor ctx, int mx, int my) {
        header(ctx, mx, my);
        List<Granit.Category> cats = Granit.shop();

        // Kategorie-Leiste
        int tx = px + 10, ty = py + 30;
        List<String[]> tabs = new ArrayList<>();
        for (Granit.Category c : cats) tabs.add(new String[]{c.id(), c.name()});
        tabs.add(new String[]{"vip", "★ VIP"});
        for (String[] t : tabs) {
            String label = t[1];
            int w = tw(label) + 12;
            if (tx + w > px + pw - 10) { tx = px + 10; ty += 18; }
            boolean sel = t[0].equals(category);
            boolean vipTab = t[0].equals("vip");
            final String id = t[0];
            button(ctx, tx, ty, w, 15, label, mx, my, sel ? 0xFF3A2A1F : vipTab ? 0xFF4A3A12 : Theme.CARD,
                    () -> { if (id.equals("vip")) open(new VipScreen(this)); else { category = id; scrollY = 0; pending = null; } });
            if (sel) rect(ctx, tx + 3, ty + 14, tx + w - 3, ty + 15, Theme.ACCENT);
            tx += w + 4;
        }
        int top = ty + 22;

        // Filter
        String filter = (onlyMine ? "☑" : "☐") + " Nur Gekauftes";
        button(ctx, px + pw - tw(filter) - 22, top - 2, tw(filter) + 12, 14, filter, mx, my, 0, () -> { onlyMine = !onlyMine; scrollY = 0; });
        String cc = Granit.creatorCode != null ? "Creator: " + Granit.creatorCode + " (−" + Granit.creatorDiscount + " %)" : "Creator-Code";
        button(ctx, px + pw - tw(filter) - tw(cc) - 40, top - 2, tw(cc) + 12, 14, cc, mx, my, Granit.creatorCode != null ? 0xFF1F3A26 : 0, () -> open(new CreatorCodeScreen(this)));

        Granit.Category cat = cats.stream().filter(c -> c.id().equals(category)).findFirst().orElse(null);
        if (cat == null) {
            txt(ctx, Granit.connected() ? "Lade Shop …" : "Nicht mit Granit verbunden – Shop ist offline.", px + 12, top + 20, Theme.MUTED);
            return;
        }
        List<Granit.Item> items = new ArrayList<>();
        for (Granit.Item i : cat.items()) if (!onlyMine || i.owned()) items.add(i);
        long owned = cat.items().stream().filter(Granit.Item::owned).count();
        txt(ctx, cat.name() + "  ·  " + owned + "/" + cat.items().size() + " freigeschaltet", px + 12, top, Theme.MUTED);

        // Raster
        int gx = px + 10, gy = top + 14, gw = pw - 20, gh = py + ph - gy - 8;
        int cw = 84, ch = 80, gap = 6;
        int cols = Math.max(1, (gw + gap) / (cw + gap));
        int rows = (items.size() + cols - 1) / cols;
        scrollMax = Math.max(0, rows * (ch + gap) - gh);
        if (scrollY > scrollMax) scrollY = scrollMax;
        int offX = gx + (gw - (cols * (cw + gap) - gap)) / 2;

        clip(ctx, gx, gy, gx + gw, gy + gh);
        for (int i = 0; i < items.size(); i++) {
            Granit.Item it = items.get(i);
            int x = offX + (i % cols) * (cw + gap);
            int y = gy + (i / cols) * (ch + gap) - (int) scrollY;
            if (y + ch < gy || y > gy + gh) continue;
            boolean visible = my >= gy && my < gy + gh;
            boolean hover = visible && Theme.inside(mx, my, x, y, cw, ch);
            int border = it.equipped() ? Theme.ACCENT : it.vipOnly() ? 0xFF8A6A1A : 0;
            card(ctx, x, y, cw, ch, hover, border);
            drawIcon(ctx, it, x + (cw - 34) / 2, y + 5, hover);
            txt(ctx, fit(it.name(), cw - 8), x + (cw - Math.min(tw(it.name()), cw - 8)) / 2, y + 44, Theme.TEXT);

            // Status / Preis
            String key = it.category() + ":" + it.id();
            boolean confirm = key.equals(pending) && System.currentTimeMillis() - pendingAt < 4000;
            String label;
            int color;
            if (it.owned()) {
                if (it.category().equals("emotes")) { label = "▶ Abspielen"; color = 0xFF2E3A2E; }
                else if (it.equipped()) { label = "✔ Angelegt"; color = 0xFF3A2A1F; }
                else { label = "Anlegen"; color = Theme.CARD_HOVER; }
            } else if (it.vipOnly()) { label = "★ Nur VIP"; color = 0xFF4A3A12; }
            else if (confirm) { label = "Kaufen?"; color = 0xFF7A3E12; }
            else { label = "● " + String.format(Locale.GERMANY, "%,d", it.price()); color = Granit.coins >= it.price() ? 0xFF2A2116 : 0xFF2A1A1A; }
            int bx = x + 6, by = y + ch - 20, bw = cw - 12;
            Theme.roundRect(ctx, bx, by, bw, 15, color);
            int lc = !it.owned() && !it.vipOnly() && Granit.coins < it.price() ? 0xFFE5484D : !it.owned() && !it.vipOnly() ? Theme.ACCENT_2 : Theme.TEXT;
            txt(ctx, label, bx + (bw - tw(label)) / 2, by + 4, lc);
            if (visible) regions.add(new Region(x, y, cw, ch, () -> click(it)));
        }
        unclip(ctx);
        if (scrollMax > 0) {
            int barH = Math.max(18, gh * gh / (gh + scrollMax));
            int barY = gy + (int) ((gh - barH) * (scrollY / scrollMax));
            rect(ctx, px + pw - 5, barY, px + pw - 3, barY + barH, 0x80FFFFFF);
        }
    }

    private void drawIcon(GuiGraphicsExtractor ctx, Granit.Item it, int x, int y, boolean hover) {
        int lift = hover ? 1 : 0;
        switch (it.category()) {
            case "emotes" -> image(ctx, "textures/emotes/" + it.id() + ".png", x, y - lift, 34);
            case "capes" -> capeImage(ctx, it.id(), x + 7, y - lift, 20, 32);
            case "icons" -> {
                Theme.roundRect(ctx, x + 2, y + 2 - lift, 30, 30, 0xFF15161A);
                String g = it.glyph() == null ? "?" : it.glyph();
                txtS(ctx, g, x + 17 - tw(g) / 2, y + 13 - lift, it.vipOnly() ? 0xFFFFD45A : 0xFFFFAA00);
            }
            default -> {
                String slot = switch (it.category()) {
                    case "hats" -> "hat";
                    case "pets" -> "pet";
                    case "auras" -> "aura";
                    case "trails" -> "trail";
                    default -> "wings";
                };
                image(ctx, "textures/cosmetics/" + slot + "/" + it.id() + ".png", x, y - lift, 34);
            }
        }
        if (!it.owned() && it.vipOnly()) txtS(ctx, "★", x + 30, y - 2, 0xFFFFD45A);
    }

    private void click(Granit.Item it) {
        if (busy) return;
        if (it.owned()) {
            if (it.category().equals("emotes")) {
                open(null);
                EmoteManager.play(it.id());
                return;
            }
            busy = true;
            Granit.equip(it, err -> {
                busy = false;
                if (err != null) say(err, true);
                else say(it.equipped() ? it.name() + " abgelegt" : it.name() + " angelegt", false);
            });
            return;
        }
        if (it.vipOnly()) { open(new VipScreen(this)); return; }
        if (Granit.coins < it.price()) { say("Dir fehlen " + (it.price() - Granit.coins) + " Coins", true); return; }
        String key = it.category() + ":" + it.id();
        if (!key.equals(pending) || System.currentTimeMillis() - pendingAt > 4000) {
            pending = key;
            pendingAt = System.currentTimeMillis();
            say("Nochmal klicken zum Kaufen: " + it.name() + " für " + it.price() + " Coins", false);
            return;
        }
        pending = null;
        busy = true;
        Granit.buy(it.category(), it.id(), err -> {
            busy = false;
            if (err != null) say(err, true);
            else say("Gekauft: " + it.name() + " – klick zum Anlegen", false);
        });
    }
}
