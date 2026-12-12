package de.flutlup.novara.gui;

import com.mojang.blaze3d.platform.InputConstants;
import de.flutlup.novara.config.ConfigManager;
import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.ColorSetting;
import de.flutlup.novara.module.setting.ModeSetting;
import de.flutlup.novara.module.setting.Setting;
import de.flutlup.novara.module.setting.SliderSetting;
import de.flutlup.novara.util.FpsBoost;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import net.minecraft.util.Util;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.function.Consumer;

/** Hauptmenue des Clients (Rechte Shift-Taste). */
public class ClickGuiScreen extends Screen {
    private static Category selected = Category.HUD;
    private static final Set<Module> EXPANDED = new HashSet<>();

    private final List<Region> regions = new ArrayList<>();
    private SliderSetting dragging;
    private ColorSetting draggingColor;
    private int dragX, dragW;
    private Module listening;
    private double scroll;
    private int contentHeight, viewHeight;
    private String toast;
    private long toastUntil;

    private record Region(int x, int y, int w, int h, Consumer<Integer> onClick) {}

    public ClickGuiScreen() { super(Component.literal("Granit Client")); }

    @Override public boolean isPauseScreen() { return false; }

    @Override
    public void extractRenderState(GuiGraphicsExtractor ctx, int mouseX, int mouseY, float delta) {
        super.extractRenderState(ctx, mouseX, mouseY, delta);
        float e = Theme.openEase(openedAt);
        var m = ctx.pose();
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

    private void renderPanel(GuiGraphicsExtractor ctx, int mouseX, int mouseY, float delta) {
        regions.clear();

        int w = Math.min(470, width - 20), h = Math.min(320, height - 20);
        int x = (width - w) / 2, y = (height - h) / 2;
        int side = 118;

        // Fenster
        ctx.fill(x - 1, y - 1, x + w + 1, y + h + 1, 0x60000000);
        ctx.fill(x, y, x + w, y + h, Theme.BG);
        ctx.fill(x, y, x + side, y + h, Theme.SIDEBAR);
        Theme.gradientH(ctx, x, y, w, 2, Theme.ACCENT, Theme.ACCENT_2);

        // Logo
        ctx.text(font, "GRANIT", x + 12, y + 12, Theme.ACCENT, true);
        ctx.text(font, "CLIENT", x + 12 + font.width("GRANIT "), y + 12, Theme.TEXT, true);

        // Kategorien
        int cy = y + 34;
        for (Category c : Category.values()) {
            boolean sel = c == selected;
            boolean hover = Theme.inside(mouseX, mouseY, x + 6, cy, side - 12, 18);
            if (sel) Theme.roundRect(ctx, x + 6, cy, side - 12, 18, 0xFF3A2A1F);
            else if (hover) Theme.roundRect(ctx, x + 6, cy, side - 12, 18, 0xFF1A1B1F);
            if (sel) ctx.fill(x + 6, cy + 3, x + 8, cy + 15, Theme.ACCENT);
            ctx.text(font, c.title, x + 14, cy + 5, sel ? Theme.TEXT : Theme.MUTED, false);
            final Category cat = c;
            regions.add(new Region(x + 6, cy, side - 12, 18, b -> { selected = cat; scroll = 0; }));
            cy += 21;
        }

        // Aktionen unten in der Seitenleiste
        int by = y + h - 4;
        by -= 20; sideButton(ctx, x + 6, by, side - 12, "Screenshots", mouseX, mouseY,
                () -> {
                    java.io.File dir = new java.io.File(minecraft.gameDirectory, "screenshots");
                    dir.mkdirs();
                    de.flutlup.novara.util.Files2.open(dir);
                });
        by -= 20; sideButton(ctx, x + 6, by, side - 12, "⚡ FPS-Boost", mouseX, mouseY, () -> {
            FpsBoost.apply();
            showToast("FPS-Boost angewendet");
        });
        by -= 20; sideButton(ctx, x + 6, by, side - 12, "Cosmetics", mouseX, mouseY, () -> minecraft.gui.setScreen(new CosmeticsScreen(this)));
        by -= 20; sideButton(ctx, x + 6, by, side - 12, "Emote-Shop", mouseX, mouseY, () -> minecraft.gui.setScreen(new EmoteShopScreen(this)));
        if (de.flutlup.novara.emote.EmoteManager.admin) {
            by -= 20; sideButton(ctx, x + 6, by, side - 12, "Admin-Panel", mouseX, mouseY, () -> minecraft.gui.setScreen(new AdminScreen(this)));
        }
        by -= 20; sideButton(ctx, x + 6, by, side - 12, "HUD bearbeiten", mouseX, mouseY, () -> minecraft.gui.setScreen(new HudEditorScreen(this)));

        // Inhalt
        int cx = x + side + 8, cw = w - side - 16;
        int top = y + 10;
        viewHeight = h - 20;
        ctx.enableScissor(cx, top, cx + cw, top + viewHeight);
        int ry = top - (int) scroll;
        for (Module m : ModuleManager.byCategory(selected)) {
            ry = drawModule(ctx, m, cx, ry, cw, mouseX, mouseY, top, top + viewHeight);
            ry += 4;
        }
        ctx.disableScissor();
        contentHeight = ry + (int) scroll - top;

        // Scrollbalken
        if (contentHeight > viewHeight) {
            int barH = Math.max(20, viewHeight * viewHeight / contentHeight);
            int barY = top + (int) ((viewHeight - barH) * (scroll / (contentHeight - viewHeight)));
            ctx.fill(x + w - 5, barY, x + w - 3, barY + barH, 0x80FFFFFF);
        }

        if (toast != null && System.currentTimeMillis() < toastUntil) {
            int tw = font.width(toast) + 16;
            Theme.roundRect(ctx, (width - tw) / 2, y + h + 6, tw, 16, Theme.ACCENT);
            ctx.text(font, toast, (width - tw) / 2 + 8, y + h + 10, Theme.TEXT, false);
        }
    }

    private void sideButton(GuiGraphicsExtractor ctx, int x, int y, int w, String label, int mx, int my, Runnable action) {
        boolean hover = Theme.inside(mx, my, x, y, w, 17);
        Theme.roundRect(ctx, x, y, w, 17, hover ? 0xFF3A2A1F : 0xFF1A1B1F);
        ctx.text(font, label, x + (w - font.width(label)) / 2, y + 5, Theme.TEXT, false);
        regions.add(new Region(x, y, w, 17, b -> action.run()));
    }

    private void showToast(String text) { toast = text; toastUntil = System.currentTimeMillis() + 2000; }

    private boolean visible(int y, int h, int top, int bottom) { return y + h > top && y < bottom; }

    private int drawModule(GuiGraphicsExtractor ctx, Module m, int x, int y, int w, int mx, int my, int top, int bottom) {
        boolean open = EXPANDED.contains(m);
        int headH = 30;
        boolean hover = Theme.inside(mx, my, x, y, w, headH) && my >= top && my < bottom;
        Theme.roundRect(ctx, x, y, w, headH, hover ? Theme.CARD_HOVER : Theme.CARD);
        ctx.text(font, m.getName(), x + 8, y + 6, m.isEnabled() ? Theme.TEXT : 0xFFD1D5DB, false);
        String desc = trim(m.getDescription(), w - 70);
        ctx.text(font, desc, x + 8, y + 18, Theme.MUTED, false);
        Theme.toggle(ctx, x + w - 30, y + 10, m.isEnabled());
        ctx.text(font, open ? "▾" : "▸", x + w - 42, y + 11, Theme.MUTED, false);
        if (visible(y, headH, top, bottom)) {
            regions.add(new Region(x + w - 34, y, 34, headH, b -> m.toggle()));
            regions.add(new Region(x, y, w - 34, headH, b -> {
                if (!EXPANDED.remove(m)) EXPANDED.add(m);
            }));
        }
        y += headH;
        if (!open) return y;

        // Einstellungen
        int sx = x + 10, sw = w - 20;
        int rowH = 16;
        ctx.fill(x, y, x + w, y + 2, Theme.CARD);
        y += 2;
        for (Setting<?> s : m.getSettings()) {
            ctx.fill(x, y, x + w, y + rowH, 0xFF17171F);
            ctx.text(font, s.getName(), sx, y + 4, 0xFFD1D5DB, false);
            boolean vis = visible(y, rowH, top, bottom);
            if (s instanceof BoolSetting b) {
                Theme.toggle(ctx, sx + sw - 22, y + 3, b.isOn());
                if (vis) regions.add(new Region(sx, y, sw, rowH, btn -> b.toggle()));
            } else if (s instanceof SliderSetting sl) {
                int tw = 110, tx = sx + sw - tw;
                ctx.text(font, sl.display(), tx - 6 - font.width(sl.display()), y + 4, Theme.MUTED, false);
                ctx.fill(tx, y + 7, tx + tw, y + 9, Theme.OFF);
                int kx = tx + (int) (sl.getPercent() * tw);
                ctx.fill(tx, y + 7, kx, y + 9, Theme.ACCENT);
                ctx.fill(kx - 2, y + 4, kx + 2, y + 12, 0xFFFFFFFF);
                if (vis) regions.add(new Region(tx - 3, y, tw + 6, rowH, btn -> {
                    dragging = sl; dragX = tx; dragW = tw;
                }));
            } else if (s instanceof ModeSetting md) {
                String label = "‹ " + md.get() + " ›";
                int lw = font.width(label);
                ctx.text(font, label, sx + sw - lw, y + 4, Theme.ACCENT_2, false);
                if (vis) regions.add(new Region(sx, y, sw, rowH, btn -> md.cycle(btn == com.mojang.blaze3d.platform.InputConstants.MOUSE_BUTTON_RIGHT ? -1 : 1)));
            } else if (s instanceof ColorSetting col) {
                int tw = 90, tx = sx + sw - tw - 40;
                for (int i = 0; i < tw; i++) {
                    ctx.fill(tx + i, y + 5, tx + i + 1, y + 11, ColorSetting.hsb(i / (float) tw, 0.8f, 1f));
                }
                int kx = tx + (int) (col.getHue() * tw);
                ctx.fill(kx - 1, y + 3, kx + 1, y + 13, 0xFFFFFFFF);
                ctx.fill(sx + sw - 34, y + 3, sx + sw - 22, y + 13, col.color());
                ctx.text(font, col.isChroma() ? "RGB" : "W", sx + sw - 18, y + 4, col.isChroma() ? Theme.ACCENT_2 : Theme.MUTED, false);
                if (vis) {
                    regions.add(new Region(tx, y, tw, rowH, btn -> { draggingColor = col; dragX = tx; dragW = tw; }));
                    regions.add(new Region(sx + sw - 20, y, 20, rowH, btn -> { if (btn == com.mojang.blaze3d.platform.InputConstants.MOUSE_BUTTON_RIGHT) col.setWhite(); else col.toggleChroma(); }));
                    regions.add(new Region(sx + sw - 34, y, 12, rowH, btn -> col.setWhite()));
                }
            }
            y += rowH;
        }
        // Tastenbelegung
        ctx.fill(x, y, x + w, y + rowH, 0xFF17171F);
        ctx.text(font, "Taste zum Umschalten", sx, y + 4, 0xFFD1D5DB, false);
        String keyName = listening == m ? "… Taste drücken" : (m.getKey() < 0 ? "keine" : keyName(m.getKey()));
        int kw = font.width("[" + keyName + "]");
        ctx.text(font, "[" + keyName + "]", sx + sw - kw, y + 4, listening == m ? Theme.ACCENT : Theme.ACCENT_2, false);
        if (visible(y, rowH, top, bottom)) {
            regions.add(new Region(sx, y, sw, rowH, btn -> {
                if (btn == com.mojang.blaze3d.platform.InputConstants.MOUSE_BUTTON_RIGHT) { m.setKey(-1); listening = null; }
                else listening = m;
            }));
        }
        y += rowH;
        ctx.fill(x, y, x + w, y + 2, 0xFF17171F);
        return y + 2;
    }

    private String keyName(int key) {
        try {
            return InputConstants.Type.KEYBOARD.getOrCreate(key).getDisplayName().getString().toUpperCase(Locale.ROOT);
        } catch (Exception e) {
            return "#" + key;
        }
    }

    private String trim(String s, int maxW) {
        if (font.width(s) <= maxW) return s;
        while (s.length() > 3 && font.width(s + "…") > maxW) s = s.substring(0, s.length() - 1);
        return s + "…";
    }

    @Override
    public boolean mouseClicked(net.minecraft.client.input.MouseButtonEvent click, boolean doubled) {
        double mx = click.x(), my = click.y(); int button = click.button();
        for (int i = regions.size() - 1; i >= 0; i--) {
            Region r = regions.get(i);
            if (Theme.inside(mx, my, r.x(), r.y(), r.w(), r.h())) {
                r.onClick().accept(button);
                if (dragging != null) dragging.setFromPercent((mx - dragX) / dragW);
                if (draggingColor != null) draggingColor.setHue((float) ((mx - dragX) / dragW));
                return true;
            }
        }
        return super.mouseClicked(click, doubled);
    }

    @Override
    public boolean mouseDragged(net.minecraft.client.input.MouseButtonEvent click, double dx, double dy) {
        double mx = click.x(), my = click.y(); int button = click.button();
        if (dragging != null) { dragging.setFromPercent((mx - dragX) / dragW); return true; }
        if (draggingColor != null) { draggingColor.setHue((float) ((mx - dragX) / dragW)); return true; }
        return super.mouseDragged(click, dx, dy);
    }

    @Override
    public boolean mouseReleased(net.minecraft.client.input.MouseButtonEvent click) {
        double mx = click.x(), my = click.y(); int button = click.button();
        dragging = null;
        draggingColor = null;
        return super.mouseReleased(click);
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double h, double v) {
        scroll = Math.max(0, Math.min(Math.max(0, contentHeight - viewHeight), scroll - v * 18));
        return true;
    }

    @Override
    public boolean keyPressed(net.minecraft.client.input.KeyEvent input) {
        int keyCode = input.key(), scanCode = input.keycode(), modifiers = input.modifiers();
        if (listening != null) {
            if (keyCode == InputConstants.KEY_ESCAPE || keyCode == InputConstants.KEY_BACKSPACE || keyCode == InputConstants.KEY_DELETE) listening.setKey(-1);
            else listening.setKey(keyCode);
            listening = null;
            return true;
        }
        return super.keyPressed(input);
    }

    @Override
    public void removed() {
        ConfigManager.save();
        super.removed();
    }
}
