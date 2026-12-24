package de.flutlup.novara.gui;

import de.flutlup.novara.cosmetics.CosmeticsManager;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.render.RenderLayer;
import net.minecraft.text.Text;
import net.minecraft.util.Identifier;

import java.util.ArrayList;
import java.util.List;

/** Cosmetics-Auswahl mit Reitern: Capes, Huete, Fluegel, Haustiere, Auren. */
public class CosmeticsScreen extends Screen {
    private static final java.util.Map<String, Identifier> ICONS = new java.util.HashMap<>();

    /** Eigenes Icon aus assets/novara/textures/cosmetics/<slot>/<id>.png, falls vorhanden. */
    private static Identifier iconFor(String slot, String id) {
        return ICONS.computeIfAbsent(slot + "/" + id, k -> {
            Identifier i = Identifier.of("novara", "textures/cosmetics/" + k + ".png");
            return MinecraftClient.getInstance().getResourceManager().getResource(i).isPresent() ? i : null;
        });
    }

    private static final String[] SLOTS = {"cape", "hat", "wings", "pet", "aura", "trail"};
    private static final String[] TITLES = {"Capes", "Hüte", "Flügel", "Haustiere", "Auren", "Spuren"};
    private static final int[] ICON_COLORS = {0xFF3DDC84, 0xFFF5C542, 0xFFE3E8F0, 0xFFF97316, 0xFFF472B6, 0xFF38BDF8};

    private static int tab;
    private final Screen parent;
    private final List<int[]> boxes = new ArrayList<>();
    private final List<String> actions = new ArrayList<>();
    private double scroll;

    public CosmeticsScreen(Screen parent) {
        super(Text.literal("Cosmetics"));
        this.parent = parent;
    }

    @Override public boolean shouldPause() { return false; }

    @Override
    protected void init() {
        if (CosmeticsManager.getStatus() == CosmeticsManager.Status.CONNECTED) CosmeticsManager.refreshCapeList();
    }

    private void click(int x, int y, int w, int h, String action) {
        boxes.add(new int[]{x, y, w, h});
        actions.add(action);
    }

    @Override
    public void render(DrawContext ctx, int mouseX, int mouseY, float delta) {
        super.render(ctx, mouseX, mouseY, delta);
        float e = Theme.openEase(openedAt);
        var m = ctx.getMatrices();
        m.pushMatrix();
        m.translate(width / 2f, height / 2f + (1 - e) * 14f);
        m.scale(0.94f + 0.06f * e, 0.94f + 0.06f * e);
        m.translate(-width / 2f, -height / 2f);
        try {
            renderPanel(ctx, mouseX, mouseY, delta);
        } finally {
            m.popMatrix();
        }
    }

    private final long openedAt = System.currentTimeMillis();

    private void renderPanel(DrawContext ctx, int mouseX, int mouseY, float delta) {
        boxes.clear();
        actions.clear();

        int w = Math.min(500, width - 20), h = Math.min(300, height - 20);
        int x = (width - w) / 2, y = (height - h) / 2;
        ctx.fill(x, y, x + w, y + h, Theme.BG);
        Theme.gradientH(ctx, x, y, w, 2, Theme.ACCENT, Theme.ACCENT_2);
        ctx.drawText(textRenderer, "Cosmetics", x + 12, y + 12, Theme.TEXT, true);

        CosmeticsManager.Status st = CosmeticsManager.getStatus();
        String info = switch (st) {
            case CONNECTED -> "Verbunden • " + CosmeticsManager.getOnlineCount() + " Granit-Spieler online";
            case CONNECTING -> "Verbinde …";
            default -> "Nicht verbunden – " + CosmeticsManager.getStatusText().replaceFirst("^Fehler: ", "");
        };
        while (textRenderer.getWidth(info) > w - 140 && info.length() > 10) info = info.substring(0, info.length() - 2);
        int stColor = st == CosmeticsManager.Status.CONNECTED ? 0xFF4ADE80 : st == CosmeticsManager.Status.CONNECTING ? 0xFFFACC15 : 0xFFF87171;
        ctx.drawText(textRenderer, info, x + 12, y + 25, stColor, false);

        String rc = "Neu verbinden";
        int rw = textRenderer.getWidth(rc) + 14;
        boolean rh = Theme.inside(mouseX, mouseY, x + w - rw - 10, y + 10, rw, 16);
        Theme.roundRect(ctx, x + w - rw - 10, y + 10, rw, 16, rh ? 0xFF3A2A1F : 0xFF1A1B1F);
        ctx.drawText(textRenderer, rc, x + w - rw - 3, y + 14, Theme.TEXT, false);
        click(x + w - rw - 10, y + 10, rw, 16, "#reconnect");

        // Reiter
        int tx = x + 12, ty = y + 40;
        for (int i = 0; i < SLOTS.length; i++) {
            int tw = textRenderer.getWidth(TITLES[i]) + 16;
            boolean sel = i == tab;
            Theme.roundRect(ctx, tx, ty, tw, 16, sel ? 0xFF3A2A1F : Theme.inside(mouseX, mouseY, tx, ty, tw, 16) ? 0xFF222327 : 0xFF16171A);
            if (sel) ctx.fill(tx + 3, ty + 14, tx + tw - 3, ty + 16, Theme.ACCENT);
            ctx.drawText(textRenderer, TITLES[i], tx + 8, ty + 4, sel ? Theme.TEXT : Theme.MUTED, false);
            click(tx, ty, tw, 16, "#tab" + i);
            tx += tw + 4;
        }

        if (st != CosmeticsManager.Status.CONNECTED) {
            ctx.drawText(textRenderer, "Cosmetics sind verfügbar, sobald die Verbindung steht.", x + 12, y + 70, Theme.MUTED, false);
            return;
        }

        String slot = SLOTS[tab];
        List<String[]> items = new ArrayList<>();
        items.add(new String[]{"", "Nichts"});
        if (slot.equals("cape")) {
            for (CosmeticsManager.CapeEntry c : CosmeticsManager.getCapes()) items.add(new String[]{c.id(), c.name()});
        } else {
            for (CosmeticsManager.CatalogEntry c : CosmeticsManager.getCatalog()) {
                if (c.slot().equals(slot)) items.add(new String[]{c.id(), c.name()});
            }
        }
        String own = CosmeticsManager.getOwn(slot);
        if (own == null) own = "";

        int top = y + 64, bottom = y + h - 10;
        int cardW = 74, cardH = slot.equals("cape") ? 92 : 64, gap = 8;
        int cols = Math.max(1, (w - 24 + gap) / (cardW + gap));
        int rows = (items.size() + cols - 1) / cols;
        int contentH = rows * (cardH + gap);
        scroll = Math.max(0, Math.min(scroll, Math.max(0, contentH - (bottom - top))));

        ctx.enableScissor(x, top, x + w, bottom);
        for (int i = 0; i < items.size(); i++) {
            int cx = x + 12 + (i % cols) * (cardW + gap);
            int cy = top + (i / cols) * (cardH + gap) - (int) scroll;
            if (cy + cardH < top || cy > bottom) continue;
            String id = items.get(i)[0], name = items.get(i)[1];
            boolean sel = id.equals(own);
            boolean hover = Theme.inside(mouseX, mouseY, cx, cy, cardW, cardH) && mouseY >= top && mouseY < bottom;
            Theme.roundRect(ctx, cx, cy, cardW, cardH, sel ? 0xFF3A2A1F : hover ? Theme.CARD_HOVER : Theme.CARD);
            if (sel) ctx.drawStrokedRectangle(cx, cy, cardW, cardH, ((int) (120 + 135 * Theme.pulse(0.8f)) << 24) | (Theme.ACCENT & 0xFFFFFF));

            if (slot.equals("cape") && !id.isEmpty()) {
                Identifier tex = CosmeticsManager.getCapeTexture(id);
                if (tex != null) {
                    ctx.drawTexture(net.minecraft.client.gl.RenderPipelines.GUI_TEXTURED, tex, cx + 22, cy + 8, 1f, 1f, 30, 48, 10, 16, 64, 32);
                } else {
                    ctx.drawText(textRenderer, "lädt…", cx + 22, cy + 30, Theme.MUTED, false);
                }
            } else if (!id.isEmpty()) {
                Identifier icon = iconFor(slot, id);
                if (icon != null) {
                    int sz = 40, ix = cx + (cardW - sz) / 2, iy = cy + 4 - (hover ? 2 : 0);
                    ctx.drawTexture(net.minecraft.client.gl.RenderPipelines.GUI_TEXTURED, icon, ix, iy, 0f, 0f, sz, sz, 64, 64, 64, 64);
                } else {
                    int ic = ICON_COLORS[tab];
                    ctx.fill(cx + cardW / 2 - 10, cy + 8, cx + cardW / 2 + 10, cy + 28, ic);
                    String letter = name.substring(0, 1).toUpperCase();
                    ctx.drawText(textRenderer, letter, cx + cardW / 2 - textRenderer.getWidth(letter) / 2, cy + 14, Theme.TEXT, true);
                }
            } else {
                ctx.drawText(textRenderer, "—", cx + cardW / 2 - 3, cy + (cardH - 24) / 2, Theme.MUTED, false);
            }
            String n = name;
            while (textRenderer.getWidth(n) > cardW - 6 && n.length() > 3) n = n.substring(0, n.length() - 1);
            ctx.drawText(textRenderer, n, cx + (cardW - textRenderer.getWidth(n)) / 2, cy + cardH - 14, Theme.TEXT, false);
            if (cy >= top - cardH && cy + cardH <= bottom + cardH) click(cx, Math.max(cy, top), cardW, Math.min(cy + cardH, bottom) - Math.max(cy, top), "sel:" + id);
        }
        ctx.disableScissor();
        ctx.drawText(textRenderer, "Alle Granit-Spieler sehen deine Auswahl.", x + 12, y + h - 9, Theme.MUTED, false);
    }

    @Override
    public boolean mouseClicked(net.minecraft.client.gui.Click click, boolean doubled) {
        double mx = click.x(), my = click.y(); int button = click.button();
        for (int i = boxes.size() - 1; i >= 0; i--) {
            int[] b = boxes.get(i);
            if (b[3] <= 0 || !Theme.inside(mx, my, b[0], b[1], b[2], b[3])) continue;
            String a = actions.get(i);
            if (a.equals("#reconnect")) CosmeticsManager.connect();
            else if (a.startsWith("#tab")) { tab = Integer.parseInt(a.substring(4)); scroll = 0; }
            else if (a.startsWith("sel:")) CosmeticsManager.select(SLOTS[tab], a.substring(4));
            return true;
        }
        return super.mouseClicked(click, doubled);
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double h, double v) {
        scroll = Math.max(0, scroll - v * 20);
        return true;
    }

    @Override
    public void close() {
        if (client != null) client.setScreen(parent);
    }
}
