package de.flutlup.novara.module.setting;

import com.google.gson.JsonElement;
import com.google.gson.JsonPrimitive;

public class ModeSetting extends Setting<String> {
    private final String[] modes;

    public ModeSetting(String name, String value, String... modes) {
        super(name, value);
        this.modes = modes;
    }

    public String[] getModes() { return modes; }
    public boolean is(String mode) { return value.equals(mode); }

    public void cycle(int dir) {
        int i = 0;
        for (int k = 0; k < modes.length; k++) if (modes[k].equals(value)) i = k;
        i = (i + dir + modes.length) % modes.length;
        value = modes[i];
    }

    @Override public JsonElement toJson() { return new JsonPrimitive(value); }
    @Override public void fromJson(JsonElement json) {
        if (json == null || !json.isJsonPrimitive()) return;
        String v = json.getAsString();
        for (String m : modes) if (m.equals(v)) value = v;
    }
}
