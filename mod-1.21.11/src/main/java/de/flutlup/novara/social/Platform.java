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
}
