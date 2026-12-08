package de.flutlup.novara.module.setting;

import com.google.gson.JsonElement;
import com.google.gson.JsonPrimitive;

public class SliderSetting extends Setting<Double> {
    private final double min, max, step;

    public SliderSetting(String name, double min, double max, double value, double step) {
        super(name, value);
        this.min = min; this.max = max; this.step = step;
    }

    public double getMin() { return min; }
    public double getMax() { return max; }
    public double getStep() { return step; }
    public int getInt() { return (int) Math.round(value); }
    public float getFloat() { return value.floatValue(); }

    @Override public void set(Double v) {
        double clamped = Math.max(min, Math.min(max, v));
        if (step > 0) clamped = Math.round(clamped / step) * step;
        this.value = Math.max(min, Math.min(max, clamped));
    }

    public void setFromPercent(double pct) { set(min + (max - min) * Math.max(0, Math.min(1, pct))); }
    public double getPercent() { return (value - min) / (max - min); }

    public String display() {
        if (step >= 1) return String.valueOf(Math.round(value));
        return String.format(java.util.Locale.ROOT, step >= 0.1 ? "%.1f" : "%.2f", value);
    }

    @Override public JsonElement toJson() { return new JsonPrimitive(value); }
    @Override public void fromJson(JsonElement json) {
        if (json != null && json.isJsonPrimitive()) set(json.getAsDouble());
    }
}
