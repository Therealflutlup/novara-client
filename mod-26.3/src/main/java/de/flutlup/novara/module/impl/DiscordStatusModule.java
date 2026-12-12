package de.flutlup.novara.module.impl;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import de.flutlup.novara.discord.DiscordRpc;
import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.BoolSetting;
import net.minecraft.SharedConstants;
import net.minecraft.client.multiplayer.ServerData;

/** Zeigt im Discord-Profil, wo du gerade spielst. */
public class DiscordStatusModule extends Module {
    public final BoolSetting showServer = add(new BoolSetting("Server-Adresse zeigen", true));
    public final BoolSetting showDimension = add(new BoolSetting("Dimension zeigen", true));
    private String last = "";
    private String where = "";
    private long since = System.currentTimeMillis() / 1000;
    private int tick;

    public DiscordStatusModule() {
        super("Discord-Status", "Zeigt in Discord, wo du spielst (Rich Presence)", Category.UTILITY);
        setEnabled(true);
    }

    @Override public void onEnable() { last = ""; DiscordRpc.start(); }
    @Override public void onDisable() { DiscordRpc.setActivity(null); last = ""; }

    @Override public void onTick() {
        if (++tick % 20 != 0) return;
        DiscordRpc.start();
        String details, small, smallText;
        if (mc.level == null) {
            details = "Im Hauptmenü"; small = "play"; smallText = "Hauptmenü";
        } else if (mc.isLocalServer()) {
            String name = mc.getSingleplayerServer() != null ? mc.getSingleplayerServer().getWorldData().getLevelName() : "Welt";
            details = "Einzelspieler: " + name; small = "play"; smallText = "Einzelspieler";
        } else {
            ServerData si = mc.getCurrentServer();
            String srv = si == null ? "Mehrspieler" : showServer.isOn() ? si.ip : si.name;
            details = "Spielt auf " + srv; small = "server"; smallText = srv;
        }
        if (!details.equals(where)) { where = details; since = System.currentTimeMillis() / 1000; }
        String state = "Minecraft " + SharedConstants.getCurrentVersion().name() + " • Granit Client";
        if (mc.level != null && showDimension.isOn()) {
            String dim = mc.level.dimension().identifier().getPath();
            if (dim.equals("the_nether")) state = "Im Nether • Granit Client";
            else if (dim.equals("the_end")) state = "Im End • Granit Client";
        }
        String key = details + "|" + state + "|" + since;
        if (key.equals(last)) return;
        last = key;

        JsonObject a = new JsonObject();
        a.addProperty("details", details);
        a.addProperty("state", state);
        JsonObject ts = new JsonObject();
        ts.addProperty("start", since);
        a.add("timestamps", ts);
        JsonObject assets = new JsonObject();
        assets.addProperty("large_image", "logo");
        assets.addProperty("large_text", "Granit Client");
        assets.addProperty("small_image", small);
        assets.addProperty("small_text", smallText);
        a.add("assets", assets);
        JsonArray buttons = new JsonArray();
        JsonObject b = new JsonObject();
        b.addProperty("label", "Granit Launcher holen");
        b.addProperty("url", "https://github.com/Therealflutlup/novara-client/releases/latest");
        buttons.add(b);
        a.add("buttons", buttons);
        DiscordRpc.setActivity(a);
    }
}
