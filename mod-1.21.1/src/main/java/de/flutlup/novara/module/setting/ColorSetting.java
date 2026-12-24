package de.flutlup.novara.module.setting;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

/** Farbe ueber Farbton (0..1). Saettigung 0 = weiss. */
public class ColorSetting extends Setting<Integer> {
    private float hue;
    private float saturation;
    private boolean chroma;

    public ColorSetting(String name, float hue, float saturation) {
        super(name, 0xFFFFFFFF);
        this.hue = hue;
        this.saturation = saturation;
        update();
    }

    public float getHue() { return hue; }
    public float getSaturation() { return saturation; }
    public boolean isChroma() { return chroma; }

    public void setHue(float h) { hue = Math.max(0, Math.min(1, h)); if (saturation < 0.05f) saturation = 0.75f; update(); }
    public void setWhite() { saturation = 0; update(); }
    public void toggleChroma() { chroma = !chroma; }

    private void update() { value = hsb(hue, saturation, 1f); }

    /** Aktuelle Farbe (bei Chroma regenbogenartig animiert). */
    public int color() {
        if (chroma) {
            float h = (System.currentTimeMillis() % 4000L) / 4000f;
            return hsb(h, 0.75f, 1f);
        }
        return value;
    }

    public static int hsb(float h, float s, float b) {
        float r, g, bl;
        if (s <= 0f) { r = g = bl = b; }
        else {
            float hh = (h - (float) Math.floor(h)) * 6f;
            int i = (int) Math.floor(hh);
            float f = hh - i;
            float p = b * (1 - s), q = b * (1 - s * f), t = b * (1 - s * (1 - f));
            switch (i) {
                case 0 -> { r = b; g = t; bl = p; }
                case 1 -> { r = q; g = b; bl = p; }
                case 2 -> { r = p; g = b; bl = t; }
                case 3 -> { r = p; g = q; bl = b; }
                case 4 -> { r = t; g = p; bl = b; }
                default -> { r = b; g = p; bl = q; }
            }
        }
        return 0xFF000000 | ((int) (r * 255) << 16) | ((int) (g * 255) << 8) | (int) (bl * 255);
    }

    @Override public JsonElement toJson() {
        JsonObject o = new JsonObject();
        o.addProperty("hue", hue);
        o.addProperty("sat", saturation);
        o.addProperty("chroma", chroma);
        return o;
    }

    @Override public void fromJson(JsonElement json) {
        if (json == null || !json.isJsonObject()) return;
        JsonObject o = json.getAsJsonObject();
        if (o.has("hue")) hue = o.get("hue").getAsFloat();
        if (o.has("sat")) saturation = o.get("sat").getAsFloat();
        if (o.has("chroma")) chroma = o.get("chroma").getAsBoolean();
        update();
    }
}
