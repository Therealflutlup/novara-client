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

    // ---- Welt fuer Freunde oeffnen ----
    public static boolean canHostWorld() { return mc().hasSingleplayerServer() && mc().getSingleplayerServer() != null; }

    public static String worldName() {
        var s = mc().getSingleplayerServer();
        return s == null ? "Welt" : s.getWorldData().getLevelName();
    }

    public static String mcVersion() { return net.minecraft.SharedConstants.getCurrentVersion().name(); }

    /** Welt im LAN oeffnen; liefert den Port oder -1. */
    public static int openWorldToLan() {
        var s = mc().getSingleplayerServer();
        if (s == null) return -1;
        if (s.isPublished()) return s.getPort();
        int port = net.minecraft.util.HttpUtil.getAvailablePort();
        return s.publishServer(net.minecraft.server.MinecraftServer.MultiplayerScope.LAN, false, port) ? port : -1;
    }

    public static int worldPlayers() {
        var s = mc().getSingleplayerServer();
        return s == null ? 0 : s.getPlayerCount();
    }
}
