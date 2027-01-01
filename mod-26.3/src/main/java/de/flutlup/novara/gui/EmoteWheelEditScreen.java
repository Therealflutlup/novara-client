package de.flutlup.novara.gui;

import de.flutlup.novara.emote.EmoteManager;
import de.flutlup.novara.emote.WheelConfig;
import java.util.ArrayList;
import java.util.List;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;

/** Emote-Kreis anpassen: Platz waehlen, dann ein Emote anklicken. */
public class EmoteWheelEditScreen extends GranitScreen {
    private int selected = 0;

    public EmoteWheelEditScreen(Screen parent) { super("Emote-Kreis anpassen", parent); }

    @Override
    protected void init() {
        layout(470, 300);
        if (EmoteManager.shop().isEmpty()) EmoteManager.refreshShop(null);
        if (!WheelConfig.configured()) WheelConfig.autoFill(ownedIds());
    }

    private List<EmoteManager.ShopEntry> owned() {
        return EmoteManager.shop().stream().filter(EmoteManager.ShopEntry::owned).toList();
    }

    private List<String> ownedIds() {
        List<String> ids = new ArrayList<>();
        for (EmoteManager.ShopEntry e : owned()) ids.add(e.id());
        return ids;
    }

    private String name(String id) {
        for (EmoteManager.ShopEntry e : EmoteManager.shop()) if (e.id().equals(id)) return e.name();
        return id;
    }

    @Override
    protected void drawPanel(GuiGraphicsExtractor ctx, int mouseX, int mouseY) {
        header(ctx, mouseX, mouseY);
        int n = WheelConfig.slots();
        if (selected >= n) selected = n - 1;

        // ---- Kreis links ----
        int wheelW = Math.min(190, pw / 2 - 10);
        int cx = px + 12 + wheelW / 2, cy = py + 34 + (ph - 74) / 2;
        float r = Math.min(wheelW / 2f - 20, (ph - 90) / 2f);
        ctx.fill(cx - 2, cy - 2, cx + 2, cy + 2, 0x80FFFFFF);
        for (int i = 0; i < n; i++) {
            double a = -Math.PI / 2 + i * Math.PI * 2 / n;
            float appear = Anim.to("ew.slot" + i, 1f, 10f + i);
            int x = cx + (int) (Math.cos(a) * r * appear), y = cy + (int) (Math.sin(a) * r * appear);
            boolean sel = i == selected;
            boolean hover = Theme.inside(mouseX, mouseY, x - 15, y - 15, 30, 30);
            float hv = Anim.to("ew.h" + i, hover || sel, 16f);
            int s = 22 + Math.round(6 * hv);
            Theme.roundRect(ctx, x - s / 2 - 3, y - s / 2 - 3, s + 6, s + 6, sel ? 0xF0E8833A : Theme.lerp(0xD01C1D21, 0xF026282D, hv));
            String id = WheelConfig.get(i);
            if (id != null) EmoteShopScreen.drawIcon(ctx, font, id, name(id), x - s / 2, y - s / 2, s);
            else txt(ctx, "+", x - tw("+") / 2, y - 4, Theme.MUTED);
            final int idx = i;
            regions.add(new Region(x - 15, y - 15, 30, 30, () -> selected = idx));
        }
        String slotName = WheelConfig.get(selected) == null ? "Platz " + (selected + 1) + ": leer" : "Platz " + (selected + 1) + ": " + name(WheelConfig.get(selected));
        txt(ctx, fit(slotName, wheelW), cx - Math.min(tw(slotName), wheelW) / 2, py + ph - 52, Theme.TEXT);

        // Anzahl der Plaetze
        int by = py + ph - 36;
        button(ctx, px + 12, by, 18, 16, "−", mouseX, mouseY, 0, () -> WheelConfig.setSlots(WheelConfig.slots() - 1));
        String cnt = n + " Plätze";
        txt(ctx, cnt, px + 36 + (60 - tw(cnt)) / 2, by + 4, Theme.TEXT);
        button(ctx, px + 100, by, 18, 16, "+", mouseX, mouseY, 0, () -> WheelConfig.setSlots(WheelConfig.slots() + 1));
        button(ctx, px + 124, by, Math.max(60, wheelW - 112), 16, "Platz leeren", mouseX, mouseY, 0, () -> WheelConfig.set(selected, null));

        // ---- Emotes rechts ----
        int gx = px + 24 + wheelW, gw = pw - (gx - px) - 12, top = py + 34, bottom = py + ph - 44;
        txt(ctx, "Deine Emotes – anklicken, um Platz " + (selected + 1) + " zu belegen", gx, top - 2, Theme.MUTED);
        List<EmoteManager.ShopEntry> list = owned();
        if (list.isEmpty()) {
            txt(ctx, "Du hast noch keine Emotes. Kauf welche im Shop!", gx, top + 20, Theme.MUTED);
        }
        int cols = Math.max(1, gw / 62), cardW = (gw - (cols - 1) * 5) / cols, cardH = 54;
        int gy = top + 12;
        scrollMax = Math.max(0, ((list.size() + cols - 1) / cols) * (cardH + 5) - (bottom - gy));
        clip(ctx, gx, gy, gx + gw, bottom);
        for (int i = 0; i < list.size(); i++) {
            EmoteManager.ShopEntry e = list.get(i);
            int x = gx + (i % cols) * (cardW + 5), y = gy + (i / cols) * (cardH + 5) - (int) scrollY;
            boolean hover = Theme.inside(mouseX, mouseY, x, y, cardW, cardH) && mouseY >= gy && mouseY < bottom;
            boolean onWheel = false;
            for (int k = 0; k < n; k++) if (e.id().equals(WheelConfig.get(k))) onWheel = true;
            float hv = Anim.to("ew.e" + e.id(), hover, 16f);
            card(ctx, x, y - Math.round(hv), cardW, cardH, hover, onWheel ? Theme.ACCENT : 0);
            EmoteShopScreen.drawIcon(ctx, font, e.id(), e.name(), x + (cardW - 32) / 2, y + 3 - Math.round(hv), 32);
            String nm = fit(e.name(), cardW - 6);
            txt(ctx, nm, x + (cardW - tw(nm)) / 2, y + 40, onWheel ? Theme.ACCENT_2 : Theme.TEXT);
            if (y + cardH > gy && y < bottom) {
                final String id = e.id();
                regions.add(new Region(x, Math.max(y, gy), cardW, Math.min(y + cardH, bottom) - Math.max(y, gy), () -> {
                    WheelConfig.set(selected, id);
                    selected = (selected + 1) % WheelConfig.slots();
                }));
            }
        }
        unclip(ctx);
        button(ctx, gx, py + ph - 36, 110, 16, "Automatisch füllen", mouseX, mouseY, 0, () -> WheelConfig.autoFill(ownedIds()));
        button(ctx, px + pw - 82, py + ph - 36, 70, 16, "Fertig", mouseX, mouseY, Theme.ACCENT, this::openParent);
    }
}
