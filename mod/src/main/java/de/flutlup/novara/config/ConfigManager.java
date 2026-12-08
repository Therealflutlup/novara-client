package de.flutlup.novara.config;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import de.flutlup.novara.NovaraClient;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.setting.Setting;
import de.flutlup.novara.waypoint.Waypoint;
import de.flutlup.novara.waypoint.WaypointManager;
import net.fabricmc.loader.api.FabricLoader;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;

public final class ConfigManager {
    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
    public static final String DEFAULT_BACKEND = "https://linux-therealflutlup.tailafcfe1.ts.net:8443";

    /** Adresse des Cosmetics-Servers (wird vom Launcher gesetzt). */
    public static String backendUrl = DEFAULT_BACKEND;

    private ConfigManager() {}

    private static Path dir() { return FabricLoader.getInstance().getConfigDir().resolve("novara"); }
    private static Path file() { return dir().resolve("config.json"); }

    public static void load() {
        try {
            Path f = file();
            if (!Files.exists(f)) { save(); return; }
            JsonObject root = JsonParser.parseString(Files.readString(f, StandardCharsets.UTF_8)).getAsJsonObject();
            if (root.has("backendUrl")) backendUrl = root.get("backendUrl").getAsString();

            JsonObject mods = root.has("modules") ? root.getAsJsonObject("modules") : new JsonObject();
            for (Module m : ModuleManager.all()) {
                if (!mods.has(m.getName())) continue;
                JsonObject o = mods.getAsJsonObject(m.getName());
                if (o.has("key")) m.setKey(o.get("key").getAsInt());
                if (o.has("settings")) {
                    JsonObject s = o.getAsJsonObject("settings");
                    for (Setting<?> setting : m.getSettings()) {
                        if (s.has(setting.getName())) setting.fromJson(s.get(setting.getName()));
                    }
                }
                m.readExtra(o);
                if (o.has("enabled")) m.setEnabled(o.get("enabled").getAsBoolean());
            }

            WaypointManager.ALL.clear();
            if (root.has("waypoints")) {
                for (JsonElement e : root.getAsJsonArray("waypoints")) {
                    JsonObject w = e.getAsJsonObject();
                    WaypointManager.ALL.add(new Waypoint(w.get("name").getAsString(), w.get("x").getAsInt(), w.get("y").getAsInt(),
                            w.get("z").getAsInt(), w.get("dim").getAsString(), w.get("world").getAsString(), w.get("color").getAsInt()));
                }
            }
        } catch (Exception e) {
            NovaraClient.LOGGER.error("Konfiguration konnte nicht geladen werden – Sicherung wird angelegt", e);
            try {
                Files.copy(file(), dir().resolve("config-defekt.json"), StandardCopyOption.REPLACE_EXISTING);
            } catch (Exception ignored) {}
        }
    }

    public static synchronized void save() {
        try {
            JsonObject root = new JsonObject();
            root.addProperty("backendUrl", backendUrl);
            JsonObject mods = new JsonObject();
            for (Module m : ModuleManager.all()) {
                JsonObject o = new JsonObject();
                o.addProperty("enabled", m.isEnabled());
                o.addProperty("key", m.getKey());
                JsonObject s = new JsonObject();
                for (Setting<?> setting : m.getSettings()) s.add(setting.getName(), setting.toJson());
                o.add("settings", s);
                m.writeExtra(o);
                mods.add(m.getName(), o);
            }
            root.add("modules", mods);

            JsonArray wps = new JsonArray();
            for (Waypoint w : WaypointManager.ALL) {
                JsonObject o = new JsonObject();
                o.addProperty("name", w.name);
                o.addProperty("x", w.x);
                o.addProperty("y", w.y);
                o.addProperty("z", w.z);
                o.addProperty("dim", w.dimension);
                o.addProperty("world", w.world);
                o.addProperty("color", w.color);
                wps.add(o);
            }
            root.add("waypoints", wps);

            Files.createDirectories(dir());
            Path tmp = dir().resolve("config.json.tmp");
            Files.writeString(tmp, GSON.toJson(root), StandardCharsets.UTF_8);
            Files.move(tmp, file(), StandardCopyOption.REPLACE_EXISTING);
        } catch (Exception e) {
            NovaraClient.LOGGER.error("Konfiguration konnte nicht gespeichert werden", e);
        }
    }
}
