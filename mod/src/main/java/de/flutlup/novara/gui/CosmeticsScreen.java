package de.flutlup.novara.gui;

import de.flutlup.novara.config.ConfigManager;
import de.flutlup.novara.cosmetics.CosmeticsManager;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.render.RenderLayer;
import net.minecraft.text.Text;
import net.minecraft.util.Identifier;

import java.util.ArrayList;
import java.util.List;

public class CosmeticsScreen extends Screen {
    private final Screen parent;
    private final List<int[]> boxes = new ArrayList<>();
    private final List<String> boxIds = new ArrayList<>();
    private String selected;

    public CosmeticsScreen(Screen parent) {
        super(Text.literal("Cosmetics"));
        this.parent = parent;
    }

    @Override public boolean shouldPause() { return false; }

    @Override
    protected void init() {
        if (CosmeticsManager.getStatus() == CosmeticsManager.Status.CONNECTED) CosmeticsManager.refreshCapeList();
        if (client != null && client.player != null) {
            Identifier own = CosmeticsManager.getCape(client.player.getUuid());
            selected = own == null ? "" : own.getPath().replace("capes/", "");
        }
    }

    @Override
    public void render(DrawContext ctx, int mouseX, int mouseY, float delta) {
        super.render(ctx, mouseX, mouseY, delta);
        boxes.clear();
        boxIds.clear();

        int w = Math.min(470, width - 20), h = Math.min(290, height - 20);
        int x = (width - w) / 2, y = (height - h) / 2;
        ctx.fill(x, y, x + w, y + h, Theme.BG);
        Theme.gradientH(ctx, x, y, w, 2, Theme.ACCENT, Theme.ACCENT_2);
        ctx.drawText(textRenderer, "✦ Cosmetics", x + 12, y + 12, Theme.TEXT, true);

        CosmeticsManager.Status st = CosmeticsManager.getStatus();
        int stColor = st == CosmeticsManager.Status.CONNECTED ? 0xFF4ADE80 : st == CosmeticsManager.Status.CONNECTING ? 0xFFFACC15 : 0xFFF87171;
        String info = CosmeticsManager.getStatusText();
        if (st == CosmeticsManager.Status.CONNECTED) info += " • " + CosmeticsManager.getOnlineCount() + " Novara-Spieler online";
        ctx.drawText(textRenderer, info, x + 12, y + 26, stColor, false);
        ctx.drawText(textRenderer, "Server: " + ConfigManager.backendUrl, x + 12, y + h - 14, Theme.MUTED, false);

        // Button "Neu verbinden"
        String rc = "Neu verbinden";
        int rw = textRenderer.getWidth(rc) + 14;
        boolean rh = Theme.inside(mouseX, mouseY, x + w - rw - 10, y + 10, rw, 16);
        Theme.roundRect(ctx, x + w - rw - 10, y + 10, rw, 16, rh ? 0xFF2A2140 : 0xFF1A1A24);
        ctx.drawText(textRenderer, rc, x + w - rw - 3, y + 14, Theme.TEXT, false);
        boxes.add(new int[]{x + w - rw - 10, y + 10, rw, 16});
        boxIds.add("#reconnect");

        if (st != CosmeticsManager.Status.CONNECTED) {
            ctx.drawText(textRenderer, "Capes sind verfügbar, sobald der Novara-Server erreichbar ist.", x + 12, y + 50, Theme.MUTED, false);
            return;
        }

        int cardW = 64, cardH = 92, gap = 10;
        int cx = x + 12, cy = y + 44;
        List<CosmeticsManager.CapeEntry> capes = new ArrayList<>();
        capes.add(new CosmeticsManager.CapeEntry("", "Kein Cape"));
        capes.addAll(CosmeticsManager.getCapes());
        for (CosmeticsManager.CapeEntry c : capes) {
            if (cx + cardW > x + w - 10) { cx = x + 12; cy += cardH + gap; }
            boolean sel = c.id().equals(selected);
            boolean hover = Theme.inside(mouseX, mouseY, cx, cy, cardW, cardH);
            Theme.roundRect(ctx, cx, cy, cardW, cardH, sel ? 0xFF2A2140 : hover ? Theme.CARD_HOVER : Theme.CARD);
            if (sel) ctx.drawBorder(cx, cy, cardW, cardH, Theme.ACCENT);
            if (!c.id().isEmpty()) {
                Identifier tex = CosmeticsManager.getCapeTexture(c.id());
                if (tex != null) {
                    // Rueckseite des Capes (10x16 Pixel bei u=1, v=1 in einer 64x32-Textur)
                    ctx.drawTexture(RenderLayer::getGuiTextured, tex, cx + 17, cy + 8, 1f, 1f, 30, 48, 10, 16, 64, 32);
                } else {
                    ctx.drawText(textRenderer, "lädt…", cx + 18, cy + 30, Theme.MUTED, false);
                }
            } else {
                ctx.drawText(textRenderer, "—", cx + 29, cy + 30, Theme.MUTED, false);
            }
            String name = c.name();
            while (textRenderer.getWidth(name) > cardW - 6 && name.length() > 3) name = name.substring(0, name.length() - 1);
            ctx.drawText(textRenderer, name, cx + (cardW - textRenderer.getWidth(name)) / 2, cy + cardH - 16, Theme.TEXT, false);
            boxes.add(new int[]{cx, cy, cardW, cardH});
            boxIds.add(c.id());
            cx += cardW + gap;
        }
    }

    @Override
    public boolean mouseClicked(double mx, double my, int button) {
        for (int i = 0; i < boxes.size(); i++) {
            int[] b = boxes.get(i);
            if (Theme.inside(mx, my, b[0], b[1], b[2], b[3])) {
                String id = boxIds.get(i);
                if (id.equals("#reconnect")) CosmeticsManager.connect();
                else { selected = id; CosmeticsManager.selectCape(id); }
                return true;
            }
        }
        return super.mouseClicked(mx, my, button);
    }

    @Override
    public void close() {
        if (client != null) client.setScreen(parent);
    }
}
