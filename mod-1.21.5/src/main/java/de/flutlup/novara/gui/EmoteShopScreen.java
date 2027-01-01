package de.flutlup.novara.gui;

import de.flutlup.novara.NovaraClient;
import de.flutlup.novara.cosmetics.CosmeticsManager;
import de.flutlup.novara.emote.EmoteManager;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.render.RenderLayer;
import net.minecraft.util.Identifier;

import java.util.List;

/** Emote-Shop: mit Coins Emotes kaufen und abspielen. */
public class EmoteShopScreen extends GranitScreen {
    private String confirm;
    private boolean busy;
    private int scroll;

    public EmoteShopScreen(Screen parent) { super("Emote-Shop", parent); }

    @Override
    protected void init() {
        layout(430, 280);
        EmoteManager.refreshShop(null);
    }

    static Identifier icon(String id) { return Identifier.of("novara", "textures/emotes/" + id + ".png"); }

    private static final java.util.Map<String, Boolean> ICON_EXISTS = new java.util.HashMap<>();
    /** Ist fuer dieses Emote eine Textur gebuendelt? (gecacht) */
    static boolean hasIcon(String id) {
        if (id == null) return false;
        return ICON_EXISTS.computeIfAbsent(id, k ->
            net.minecraft.client.MinecraftClient.getInstance().getResourceManager().getResource(icon(k)).isPresent());
    }
    /** Emote-Icon zeichnen; fehlt die Textur, eine saubere Kachel mit Initiale statt Pink/Schwarz. */
    static void drawIcon(DrawContext ctx, net.minecraft.client.font.TextRenderer tr, String id, String name, int x, int y, int size) {
        if (hasIcon(id)) {
            ctx.drawTexture(net.minecraft.client.render.RenderLayer::getGuiTextured, icon(id), x, y, 0f, 0f, size, size, 128, 128, 128, 128);
            return;
        }
        Theme.roundRect(ctx, x, y, size, size, 0xFF2A2B30);
        String s = name != null && !name.isBlank() ? name : (id != null ? id : "?");
        s = s.isEmpty() ? "?" : s.substring(0, 1).toUpperCase(java.util.Locale.ROOT);
        ctx.drawText(tr, s, x + size / 2 - tr.getWidth(s) / 2, y + size / 2 - 4, 0xFFBFC6D0, false);
    }

    @Override
    protected void drawPanel(DrawContext ctx, int mouseX, int mouseY) {
        // Coins oben rechts
        String c = EmoteManager.coins < 0 ? "…" : String.format("%,d", EmoteManager.coins).replace(',', '.');
        String label = c + " Coins";
        int cw = textRenderer.getWidth(label) + 22;
        int cx = px + pw - cw - 10;
        Theme.roundRect(ctx, cx, py + 8, cw, 16, 0xFF2A2116);
        ctx.fill(cx + 6, py + 12, cx + 14, py + 20, 0xFFF5B041);
        ctx.fill(cx + 8, py + 14, cx + 12, py + 18, 0xFFE8833A);
        ctx.drawText(textRenderer, label, cx + 18, py + 12, 0xFFF5C542, true);
        if (EmoteManager.admin) button(ctx, cx - 56, py + 8, 50, 16, "Admin", mouseX, mouseY, 0xFF3A2A1F, () -> client.setScreen(new TeamScreen(this)));
        button(ctx, cx - (EmoteManager.admin ? 56 : 0) - 92, py + 8, 86, 16, "◎ Kreis anpassen", mouseX, mouseY, 0, () -> open(new EmoteWheelEditScreen(this)));

        if (CosmeticsManager.getStatus() != CosmeticsManager.Status.CONNECTED) {
            ctx.drawText(textRenderer, "Nicht mit dem Granit-Dienst verbunden.", px + 12, py + 40, Theme.MUTED, false);
            return;
        }
        List<EmoteManager.ShopEntry> list = EmoteManager.shop();
        if (list.isEmpty()) { ctx.drawText(textRenderer, "Lade Shop …", px + 12, py + 40, Theme.MUTED, false); return; }

        int cols = Math.max(1, (pw - 20) / 80), cardW = (pw - 20 - (cols - 1) * 6) / cols, cardH = 74;
        int top = py + 32, bottom = py + ph - 30;
        ctx.enableScissor(px, top, px + pw, bottom);
        for (int i = 0; i < list.size(); i++) {
            EmoteManager.ShopEntry e = list.get(i);
            int x = px + 10 + (i % cols) * (cardW + 6);
            int y = top + (i / cols) * (cardH + 6) - scroll;
            boolean hover = Theme.inside(mouseX, mouseY, x, y, cardW, cardH) && mouseY >= top && mouseY < bottom;
            boolean conf = e.id().equals(confirm);
            Theme.roundRect(ctx, x, y - (hover ? 1 : 0), cardW, cardH, hover ? Theme.CARD_HOVER : Theme.CARD);
            if (e.owned()) ctx.fill(x, y + cardH - 2, x + cardW, y + cardH, Theme.ACCENT);
            drawIcon(ctx, textRenderer, e.id(), e.name(), x + (cardW - 36) / 2, y + 4 - (hover ? 1 : 0), 36);
            String n = e.name();
            ctx.drawText(textRenderer, n, x + (cardW - textRenderer.getWidth(n)) / 2, y + 43, Theme.TEXT, false);
            String sub = e.owned() ? "▶ Abspielen" : conf ? "Kaufen?" : e.price() == 0 ? "Gratis" : e.price() + " Coins";
            int col = e.owned() ? Theme.ACCENT : conf ? 0xFFF5C542 : EmoteManager.coins >= e.price() ? 0xFFF5C542 : 0xFFE5484D;
            ctx.drawText(textRenderer, sub, x + (cardW - textRenderer.getWidth(sub)) / 2, y + 57, col, false);
            if (y + cardH > top && y < bottom) regions.add(new Region(x, Math.max(y, top), cardW, Math.min(y + cardH, bottom) - Math.max(y, top), () -> click(e)));
        }
        ctx.disableScissor();
        ctx.drawText(textRenderer, "2 Coins pro Minute online • 100 Coins Tagesbonus • Emote-Rad: Taste "
                + NovaraClient.emoteKey.getBoundKeyLocalizedText().getString(), px + 12, py + ph - 14, Theme.MUTED, false);
    }

    private void click(EmoteManager.ShopEntry e) {
        if (busy) return;
        if (e.owned()) { client.setScreen(null); EmoteManager.play(e.id()); return; }
        if (!e.id().equals(confirm)) { confirm = e.id(); return; }
        busy = true;
        EmoteManager.buy(e.id(), err -> {
            busy = false;
            confirm = null;
            if (err != null) say(err, true);
            else say(e.name() + " gekauft!", false);
        });
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double h, double v) {
        scroll = Math.max(0, scroll - (int) (v * 20));
        return true;
    }
}
