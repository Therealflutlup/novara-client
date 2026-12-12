package de.flutlup.novara.gui;

import de.flutlup.novara.NovaraClient;
import de.flutlup.novara.emote.EmoteManager;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.render.RenderLayer;
import net.minecraft.client.util.InputUtil;
import net.minecraft.text.Text;
import net.minecraft.util.math.MathHelper;

import java.util.List;

/** Emote-Rad: Taste gedrueckt halten, Richtung waehlen, loslassen. */
public class EmoteWheelScreen extends Screen {
    private List<EmoteManager.ShopEntry> owned;
    private int hovered = -1;
    private final long openedAt = System.currentTimeMillis();

    public EmoteWheelScreen() { super(Text.literal("Emotes")); }

    @Override
    protected void init() {
        owned = EmoteManager.shop().stream().filter(EmoteManager.ShopEntry::owned).toList();
        if (owned.isEmpty()) EmoteManager.refreshShop(() -> owned = EmoteManager.shop().stream().filter(EmoteManager.ShopEntry::owned).toList());
    }

    @Override
    public void render(DrawContext ctx, int mouseX, int mouseY, float delta) {
        float e = Theme.openEase(openedAt);
        int cx = width / 2, cy = height / 2;
        int n = owned.size();
        if (n == 0) {
            String t = "Noch keine Emotes – kauf welche im Emote-Shop!";
            ctx.drawText(textRenderer, t, cx - textRenderer.getWidth(t) / 2, cy, Theme.TEXT, true);
            return;
        }
        float r = (40 + n * 5) * e;
        double ang = Math.atan2(mouseY - cy, mouseX - cx);
        double dist = Math.hypot(mouseX - cx, mouseY - cy);
        hovered = -1;
        if (dist > 18) {
            double step = Math.PI * 2 / n;
            double a = ang + Math.PI / 2 + step / 2;
            hovered = (int) Math.floor(((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / step);
        }
        ctx.fill(cx - 3, cy - 3, cx + 3, cy + 3, 0xA0FFFFFF);
        for (int i = 0; i < n; i++) {
            double a = -Math.PI / 2 + i * Math.PI * 2 / n;
            int x = cx + (int) (Math.cos(a) * r), y = cy + (int) (Math.sin(a) * r);
            boolean h = i == hovered;
            int s = h ? 34 : 28;
            Theme.roundRect(ctx, x - s / 2 - 3, y - s / 2 - 3, s + 6, s + 6, h ? 0xF0E8833A : 0xD01C1D21);
            ctx.drawTexture(net.minecraft.client.gl.RenderPipelines.GUI_TEXTURED, EmoteShopScreen.icon(owned.get(i).id()), x - s / 2, y - s / 2, 0f, 0f, s, s, 64, 64, 64, 64);
        }
        if (hovered >= 0 && hovered < n) {
            String t = owned.get(hovered).name();
            ctx.drawText(textRenderer, t, cx - textRenderer.getWidth(t) / 2, cy + (int) r + 26, Theme.TEXT, true);
        }
        String hint = "Loslassen zum Abspielen";
        ctx.drawText(textRenderer, hint, cx - textRenderer.getWidth(hint) / 2, cy - (int) r - 34, Theme.MUTED, true);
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
        double mx = click.x(), my = click.y(); int button = click.button(); pick(); return true; }

    private void pick() {
        if (hovered >= 0 && owned != null && hovered < owned.size()) {
            String id = owned.get(hovered).id();
            client.setScreen(null);
            EmoteManager.play(id);
        } else client.setScreen(null);
    }

    @Override
    public boolean shouldPause() { return false; }
}
