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

    private static volatile String pendingJoin;
    private static long pendingSince;

    /** Einem Server beitreten. Laeuft gerade eine (Einzelspieler-)Welt, wird sie erst sauber gespeichert und geschlossen. */
    public static void joinServer(String address) {
        Minecraft m = mc();
        m.execute(() -> {
            if (m.level == null && !m.hasSingleplayerServer()) { connect(address); return; }
            pendingJoin = address;
            pendingSince = System.currentTimeMillis();
            if (m.level != null) m.disconnectFromWorld(Component.literal("Wechsle in die Welt deines Freundes …"));
        });
    }

    /** Jeden Tick: wartet, bis die alte Welt komplett zu ist, und verbindet dann. */
    public static void tick() {
        String a = pendingJoin;
        if (a == null) return;
        Minecraft m = mc();
        boolean closed = m.level == null && (m.getSingleplayerServer() == null || m.getSingleplayerServer().isStopped());
        if (closed || System.currentTimeMillis() - pendingSince > 30_000) {
            pendingJoin = null;
            connect(a);
        }
    }

    private static void connect(String address) {
        Minecraft m = mc();
        ConnectScreen.startConnecting(new TitleScreen(), m, ServerAddress.parseString(address), new ServerData(address, address, ServerData.Type.OTHER), false, null);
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
