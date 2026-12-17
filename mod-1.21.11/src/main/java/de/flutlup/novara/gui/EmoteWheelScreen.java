package de.flutlup.novara.gui;

import net.minecraft.client.util.InputUtil;
import de.flutlup.novara.NovaraClient;
import de.flutlup.novara.emote.EmoteManager;
import java.util.List;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.text.Text;

/** Emote-Rad: Taste gedrueckt halten, Richtung waehlen, loslassen. */
public class EmoteWheelScreen extends Screen {
    private List<EmoteManager.ShopEntry> owned;
    private List<String> slots = java.util.List.of();
    private int hovered = -1;
    private final long openedAt = System.currentTimeMillis();

    public EmoteWheelScreen() { super(Text.literal("Emotes")); }

    @Override
    protected void init() {
        reload();
        if (owned.isEmpty()) EmoteManager.refreshShop(this::reload);
    }

    private void reload() {
        owned = EmoteManager.shop().stream().filter(EmoteManager.ShopEntry::owned).toList();
        java.util.List<String> ids = new java.util.ArrayList<>();
        for (EmoteManager.ShopEntry e : owned) ids.add(e.id());
        slots = de.flutlup.novara.emote.WheelConfig.resolve(ids);
    }

    private String name(String id) {
        for (EmoteManager.ShopEntry e : owned) if (e.id().equals(id)) return e.name();
        return id;
    }

    @Override
    public void render(DrawContext ctx, int mouseX, int mouseY, float delta) {
        Anim.frame();
        float e = Theme.openEase(openedAt);
        int cx = width / 2, cy = height / 2;
        int n = slots.size();
        if (n == 0) {
            String t = "Noch keine Emotes – kauf welche im Emote-Shop!";
            ctx.drawText(textRenderer, t, cx - textRenderer.getWidth(t) / 2, cy, Theme.TEXT, true);
            return;
        }
        float r = 46 + n * 5;
        double ang = Math.atan2(mouseY - cy, mouseX - cx);
        double dist = Math.hypot(mouseX - cx, mouseY - cy);
        hovered = -1;
        if (dist > 20) {
            double step = Math.PI * 2 / n;
            double a = ang + Math.PI / 2 + step / 2;
            hovered = (int) Math.floor(((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / step);
        }
        // Ring im Hintergrund
        int ringA = Math.round(0x50 * e);
        for (int k = 0; k < 72; k++) {
            double a = k * Math.PI * 2 / 72;
            int x = cx + (int) (Math.cos(a) * r), y = cy + (int) (Math.sin(a) * r);
            ctx.fill(x - 1, y - 1, x + 1, y + 1, (ringA << 24) | 0xFFFFFF);
        }
        // Mitte: gewaehltes Emote gross
        String hid = hovered >= 0 && hovered < n ? slots.get(hovered) : null;
        float hc = Anim.to("wheel.center", hid != null, 14f);
        Theme.roundRect(ctx, cx - 24, cy - 24, 48, 48, Theme.lerp(0xA0111214, 0xE01C1D21, hc));
        if (hid != null) {
            int bs = 30 + Math.round(10 * hc);
            ctx.drawTexture(net.minecraft.client.gl.RenderPipelines.GUI_TEXTURED, EmoteShopScreen.icon(hid), cx - bs / 2, cy - bs / 2, 0f, 0f, bs, bs, 128, 128, 128, 128);
        } else {
            ctx.fill(cx - 3, cy - 3, cx + 3, cy + 3, 0xA0FFFFFF);
        }
        for (int i = 0; i < n; i++) {
            // nacheinander herausfliegen
            float t = Math.max(0f, Math.min(1f, (System.currentTimeMillis() - openedAt - i * 22) / 220f));
            float pop = 1f - (1f - t) * (1f - t) * (1f - t);
            double a = -Math.PI / 2 + i * Math.PI * 2 / n;
            int x = cx + (int) (Math.cos(a) * r * pop), y = cy + (int) (Math.sin(a) * r * pop);
            boolean h = i == hovered;
            float hv = Anim.to("wheel.h" + i, h, 18f);
            int s = Math.round((26 + 10 * hv) * (0.6f + 0.4f * pop));
            Theme.roundRect(ctx, x - s / 2 - 3, y - s / 2 - 3, s + 6, s + 6, Theme.lerp(0xD01C1D21, 0xF0E8833A, hv));
            String id = slots.get(i);
            if (id != null) ctx.drawTexture(net.minecraft.client.gl.RenderPipelines.GUI_TEXTURED, EmoteShopScreen.icon(id), x - s / 2, y - s / 2, 0f, 0f, s, s, 128, 128, 128, 128);
            else ctx.drawText(textRenderer, "+", x - textRenderer.getWidth("+") / 2, y - 4, Theme.MUTED, false);
        }
        if (hid != null) {
            String t = name(hid);
            ctx.drawText(textRenderer, t, cx - textRenderer.getWidth(t) / 2, cy + (int) r + 26, Theme.TEXT, true);
        }
        String hint = "Loslassen zum Abspielen  •  Rechtsklick: Kreis anpassen";
        ctx.drawText(textRenderer, hint, cx - textRenderer.getWidth(hint) / 2, cy - (int) r - 36, Theme.MUTED, true);
    }

    @Override
    public void tick() {
        // Taste losgelassen -> Emote abspielen
        long win = client.getWindow().getHandle();
        int key = InputUtil.fromTranslationKey(NovaraClient.emoteKey.getBoundKeyTranslationKey()).getCode();
        if (key > 0 && !InputUtil.isKeyPressed(client.getWindow(), key)) pick();
    }

    @Override
    public boolean mouseClicked(net.minecraft.client.gui.Click click, boolean doubled) {
        double mx = click.x(), my = click.y(); int button = click.button();
        if (button == 1) { client.setScreen(new EmoteWheelEditScreen(null)); return true; }
        pick(); return true; }

    private void pick() {
        if (hovered >= 0 && hovered < slots.size() && slots.get(hovered) != null) {
            String id = slots.get(hovered);
            client.setScreen(null);
            EmoteManager.play(id);
        } else client.setScreen(null);
    }

    @Override
    public boolean shouldPause() { return false; }
}
