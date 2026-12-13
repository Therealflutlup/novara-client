package de.flutlup.novara.gui;

import de.flutlup.novara.config.ConfigManager;
import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.module.ModuleManager;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** HUD-Elemente per Maus verschieben, Mausrad = Groesse, Rechtsklick = aus/an. */
public class HudEditorScreen extends Screen {
    private final Screen parent;
    private HudElement dragging;
    private double offX, offY;

    public HudEditorScreen(Screen parent) {
        super(Component.literal("HUD-Editor"));
        this.parent = parent;
    }

    @Override public boolean isPauseScreen() { return false; }

    @Override
    public void extractRenderState(GuiGraphicsExtractor ctx, int mouseX, int mouseY, float delta) {
        super.extractRenderState(ctx, mouseX, mouseY, delta);
        // Hilfslinien
        ctx.fill(width / 2, 0, width / 2 + 1, height, 0x30FFFFFF);
        ctx.fill(0, height / 2, width, height / 2 + 1, 0x30FFFFFF);

        for (HudElement h : ModuleManager.huds()) {
            if (!h.isEnabled()) continue;
            h.renderAt(ctx, true);
            int x = h.getX(ctx), y = h.getY(ctx);
            int w = Math.max(10, h.getScaledWidth()), hh = Math.max(10, h.getScaledHeight());
            boolean hover = Theme.inside(mouseX, mouseY, x, y, w, hh);
            int c = h == dragging ? Theme.ACCENT_2 : hover ? Theme.ACCENT : 0x60FFFFFF;
            ctx.outline(x - 1, y - 1, w + 2, hh + 2, c);
            if (hover && dragging == null) {
                ctx.text(font, h.getName(), x, Math.max(0, y - 10), Theme.ACCENT, true);
            }
        }

        String help = "Ziehen = verschieben  •  Mausrad = Größe  •  Rechtsklick = drehen  •  Shift+Rechtsklick = ausblenden  •  ESC = fertig";
        int tw = font.width(help) + 12;
        ctx.fill((width - tw) / 2, height - 22, (width + tw) / 2, height - 8, 0xC0000000);
        ctx.text(font, help, (width - tw) / 2 + 6, height - 19, 0xFFFFFFFF, false);
    }

    private HudElement at(double mx, double my) {
        var list = ModuleManager.huds();
        for (int i = list.size() - 1; i >= 0; i--) {
            HudElement h = list.get(i);
            if (!h.isEnabled()) continue;
            int x = (int) Math.round(h.xPct * width), y = (int) Math.round(h.yPct * height);
            x = Math.max(0, Math.min(x, width - h.getScaledWidth()));
            y = Math.max(0, Math.min(y, height - h.getScaledHeight()));
            if (Theme.inside(mx, my, x, y, Math.max(10, h.getScaledWidth()), Math.max(10, h.getScaledHeight()))) return h;
        }
        return null;
    }

    @Override
    public boolean mouseClicked(net.minecraft.client.input.MouseButtonEvent click, boolean doubled) {
        double mx = click.x(), my = click.y(); int button = click.button();
        HudElement h = at(mx, my);
        if (h != null) {
            if (button == com.mojang.blaze3d.platform.InputConstants.MOUSE_BUTTON_RIGHT) { if (shiftDown()) h.setEnabled(false); else if (h.rotate()) de.flutlup.novara.config.ConfigManager.save(); return true; }
            dragging = h;
            int x = Math.max(0, Math.min((int) Math.round(h.xPct * width), width - h.getScaledWidth()));
            int y = Math.max(0, Math.min((int) Math.round(h.yPct * height), height - h.getScaledHeight()));
            offX = mx - x;
            offY = my - y;
            return true;
        }
        return super.mouseClicked(click, doubled);
    }

    @Override
    public boolean mouseDragged(net.minecraft.client.input.MouseButtonEvent click, double dx, double dy) {
        double mx = click.x(), my = click.y(); int button = click.button();
        if (dragging != null) {
            double nx = mx - offX, ny = my - offY;
            // Einrasten an der Mitte
            double cx = nx + dragging.getScaledWidth() / 2.0;
            if (Math.abs(cx - width / 2.0) < 4) nx = width / 2.0 - dragging.getScaledWidth() / 2.0;
            dragging.xPct = Math.max(0, Math.min(1, nx / width));
            dragging.yPct = Math.max(0, Math.min(1, ny / height));
            return true;
        }
        return super.mouseDragged(click, dx, dy);
    }

    @Override
    public boolean mouseReleased(net.minecraft.client.input.MouseButtonEvent click) {
        double mx = click.x(), my = click.y(); int button = click.button();
        dragging = null;
        return super.mouseReleased(click);
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double h, double v) {
        HudElement el = at(mx, my);
        if (el != null) {
            el.scale.set(el.scale.get() + (v > 0 ? 0.05 : -0.05));
            return true;
        }
        return false;
    }

    @Override
    public void onClose() {
        ConfigManager.save();
        if (minecraft != null) minecraft.gui.setScreen(parent);
    }

    private static boolean shiftDown() {
        return com.mojang.blaze3d.platform.InputConstants.isKeyDown(340)
                || com.mojang.blaze3d.platform.InputConstants.isKeyDown(344);
    }
}
