package de.flutlup.novara.hud;

import com.google.gson.JsonObject;
import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.ColorSetting;
import de.flutlup.novara.module.setting.SliderSetting;
import java.util.List;
import net.minecraft.client.gui.GuiGraphicsExtractor;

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
    protected abstract void draw(GuiGraphicsExtractor ctx, boolean editor);

    /** Rechtsklick im HUD-Editor. true = Element hat sich gedreht. */
    public boolean rotate() { return false; }

    public int getScaledWidth() { return (int) Math.ceil(width * scale.get()); }
    public int getScaledHeight() { return (int) Math.ceil(height * scale.get()); }

    public int getX(GuiGraphicsExtractor ctx) {
        int x = (int) Math.round(xPct * ctx.guiWidth());
        return Math.max(0, Math.min(x, ctx.guiWidth() - getScaledWidth()));
    }

    public int getY(GuiGraphicsExtractor ctx) {
        int y = (int) Math.round(yPct * ctx.guiHeight());
        return Math.max(0, Math.min(y, ctx.guiHeight() - getScaledHeight()));
    }

    public void renderAt(GuiGraphicsExtractor ctx, boolean editor) {
        var m = ctx.pose();
        m.pushMatrix();
        m.translate(getX(ctx), getY(ctx));
        float s = scale.getFloat();
        m.scale(s, s);
        try {
            draw(ctx, editor);
        } catch (Exception ignored) {
        }
        m.popMatrix();
    }

    // ---- Hilfsfunktionen ----

    protected void textBox(GuiGraphicsExtractor ctx, String text) {
        int w = mc.font.width(text) + 8;
        width = Math.max(w, 20);
        height = 14;
        if (background.isOn()) ctx.fill(0, 0, width, height, 0x90000000);
        ctx.text(mc.font, text, (width - w) / 2 + 4, 3, textColor.color(), true);
    }

    protected void lines(GuiGraphicsExtractor ctx, List<String> lines) {
        int w = 20;
        for (String l : lines) w = Math.max(w, mc.font.width(l) + 8);
        width = w;
        height = Math.max(14, lines.size() * 10 + 4);
        if (background.isOn()) ctx.fill(0, 0, width, height, 0x90000000);
        int y = 3;
        for (String l : lines) {
            ctx.text(mc.font, l, 4, y, textColor.color(), true);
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
