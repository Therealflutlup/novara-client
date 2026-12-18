package de.flutlup.novara.social;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.gui.screen.multiplayer.ConnectScreen;
import net.minecraft.client.network.ServerAddress;
import net.minecraft.client.network.ServerInfo;

/** Die wenigen Stellen, die je Minecraft-Version anders aussehen. */
public final class Platform {
    private Platform() {}

    private static MinecraftClient mc() { return MinecraftClient.getInstance(); }

    public static void runOnMain(Runnable r) { mc().execute(r); }

    public static String playerName() { return mc().getSession().getUsername(); }

    public static String playerUuid() {
        var id = mc().getSession().getUuidOrNull();
        return id == null ? "" : id.toString();
    }

    public static String currentServer() {
        if (mc().isInSingleplayer()) return null;
        ServerInfo d = mc().getCurrentServerEntry();
        return d == null ? null : d.address;
    }

    public static void joinServer(String address) {
        MinecraftClient m = mc();
        m.execute(() -> {
            if (m.world != null) m.disconnect(new TitleScreen(), false);
            TitleScreen title = new TitleScreen();
            ConnectScreen.connect(title, m, ServerAddress.parse(address), new ServerInfo(address, address, ServerInfo.ServerType.OTHER), false, null);
        });
    }

    // ---- Welt fuer Freunde oeffnen ----
    public static boolean canHostWorld() { return mc().isIntegratedServerRunning() && mc().getServer() != null; }

    public static String worldName() {
        var s = mc().getServer();
        return s == null ? "Welt" : s.getSaveProperties().getLevelName();
    }

    public static String mcVersion() { return net.minecraft.SharedConstants.getGameVersion().name(); }

    /** Welt im LAN oeffnen; liefert den Port oder -1. */
    public static int openWorldToLan() {
        var s = mc().getServer();
        if (s == null) return -1;
        if (s.isRemote()) return s.getServerPort();
        int port = net.minecraft.util.NetworkUtils.findLocalPort();
        var gm = mc().interactionManager != null ? mc().interactionManager.getCurrentGameMode() : net.minecraft.world.GameMode.SURVIVAL;
        return s.openToLan(gm, false, port) ? port : -1;
    }

    public static int worldPlayers() {
        var s = mc().getServer();
        return s == null ? 0 : s.getCurrentPlayerCount();
    }
}
