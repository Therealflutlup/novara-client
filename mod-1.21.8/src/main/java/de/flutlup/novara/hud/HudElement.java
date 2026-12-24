package de.flutlup.novara.hud;

import com.google.gson.JsonObject;
import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.ColorSetting;
import de.flutlup.novara.module.setting.SliderSetting;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.util.math.MatrixStack;

import java.util.List;

public abstract class HudElement extends Module {
    public double xPct, yPct;
    protected int width = 40, height = 12;

    public final SliderSetting scale = add(new SliderSetting("Größe", 0.5, 2.0, 1.0, 0.05));
    public final BoolSetting background = add(new BoolSetting("Hintergrund", true));
    public final ColorSetting textColor = add(new ColorSetting("Textfarbe", 0f, 0f));

    protected HudElement(String name, String description, double defaultX, double defaultY, boolean enabledByDefault) {
        super(name, description, Category.HUD);
        this.xPct = defaultX;
        this.yPct = defaultY;
        if (enabledByDefault) setEnabled(true);
    }

    /** Zeichnet das Element bei (0,0). Muss width/height setzen. */
    protected abstract void draw(DrawContext ctx, boolean editor);

    /** Rechtsklick im HUD-Editor. true = Element hat sich gedreht. */
    public boolean rotate() { return false; }

    public int getScaledWidth() { return (int) Math.ceil(width * scale.get()); }
    public int getScaledHeight() { return (int) Math.ceil(height * scale.get()); }

    public int getX(DrawContext ctx) {
        int x = (int) Math.round(xPct * ctx.getScaledWindowWidth());
        return Math.max(0, Math.min(x, ctx.getScaledWindowWidth() - getScaledWidth()));
    }

    public int getY(DrawContext ctx) {
        int y = (int) Math.round(yPct * ctx.getScaledWindowHeight());
        return Math.max(0, Math.min(y, ctx.getScaledWindowHeight() - getScaledHeight()));
    }

    public void renderAt(DrawContext ctx, boolean editor) {
        MatrixStack m = ctx.getMatrices();
        m.push();
        m.translate(getX(ctx), getY(ctx), 0);
        float s = scale.getFloat();
        m.scale(s, s, 1f);
        try {
            draw(ctx, editor);
        } catch (Exception ignored) {
        }
        m.pop();
    }

    // ---- Hilfsfunktionen ----

    protected void textBox(DrawContext ctx, String text) {
        int w = mc.textRenderer.getWidth(text) + 8;
        width = Math.max(w, 20);
        height = 14;
        if (background.isOn()) ctx.fill(0, 0, width, height, 0x90000000);
        ctx.drawText(mc.textRenderer, text, (width - w) / 2 + 4, 3, textColor.color(), true);
    }

    protected void lines(DrawContext ctx, List<String> lines) {
        int w = 20;
        for (String l : lines) w = Math.max(w, mc.textRenderer.getWidth(l) + 8);
        width = w;
        height = Math.max(14, lines.size() * 10 + 4);
        if (background.isOn()) ctx.fill(0, 0, width, height, 0x90000000);
        int y = 3;
        for (String l : lines) {
            ctx.drawText(mc.textRenderer, l, 4, y, textColor.color(), true);
            y += 10;
        }
    }

    @Override
    public void writeExtra(JsonObject json) {
        json.addProperty("x", xPct);
        json.addProperty("y", yPct);
    }

    @Override
    public void readExtra(JsonObject json) {
        if (json.has("x")) xPct = json.get("x").getAsDouble();
        if (json.has("y")) yPct = json.get("y").getAsDouble();
    }
}
