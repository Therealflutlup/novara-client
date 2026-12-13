package de.flutlup.novara.social;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.ConnectScreen;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.multiplayer.ServerData;
import net.minecraft.client.multiplayer.resolver.ServerAddress;
import net.minecraft.network.chat.Component;

/** Die wenigen Stellen, die je Minecraft-Version anders aussehen (hier: 26.3). */
public final class Platform {
    private Platform() {}

    private static Minecraft mc() { return Minecraft.getInstance(); }

    public static void runOnMain(Runnable r) { mc().execute(r); }

    public static String playerName() { return mc().getUser().getName(); }

    public static String playerUuid() {
        var id = mc().getUser().getProfileId();
        return id == null ? "" : id.toString();
    }

    /** Aktueller Server (nur Mehrspieler) oder null. */
    public static String currentServer() {
        if (mc().isLocalServer()) return null;
        ServerData d = mc().getCurrentServer();
        return d == null ? null : d.ip;
    }

    /** Einem Server beitreten (verlaesst vorher die aktuelle Welt). */
    public static void joinServer(String address) {
        Minecraft m = mc();
        m.execute(() -> {
            if (m.level != null) m.disconnectFromWorld(Component.literal("Wechsle Server …"));
            TitleScreen title = new TitleScreen();
            ConnectScreen.startConnecting(title, m, ServerAddress.parseString(address), new ServerData(address, address, ServerData.Type.OTHER), false, null);
        });
    }
}
