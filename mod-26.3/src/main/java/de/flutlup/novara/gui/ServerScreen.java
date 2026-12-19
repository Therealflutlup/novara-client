package de.flutlup.novara.gui;

import de.flutlup.novara.social.Granit;
import de.flutlup.novara.social.Platform;
import de.flutlup.novara.social.WorldShare;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;

import java.util.ArrayList;
import java.util.List;

/** Server: offene Server und Welten deiner Freunde (über Granit, ohne Portfreigabe) + Server, auf denen Freunde spielen. */
public class ServerScreen extends GranitScreen {
    private static final int SERVER = 0xFFFFC94A, WORLD = 0xFF60A5FA, PLAYING = 0xFF3DDC84;
    private int ticks;

    public ServerScreen(Screen parent) { super("Server", parent); }

    @Override
    protected void init() {
        layout(460, 300);
        Granit.refreshFriends(null);
    }

    @Override
    public void tick() {
        super.tick();
        if (++ticks % 100 == 0) Granit.refreshFriends(null);
    }

    @Override
    protected void drawPanel(GuiGraphicsExtractor ctx, int mx, int my) {
        header(ctx, mx, my);
        int x = px + 14, w = pw - 28;
        int y = py + 30;

        List<Granit.Friend> hosts = new ArrayList<>(), playing = new ArrayList<>();
        String here = Platform.currentServer();
        for (Granit.Friend f : Granit.friends()) {
            if (f.hostsWorld()) hosts.add(f);
            else if (f.online() && !f.inLauncher() && f.server() != null && !f.server().equalsIgnoreCase(here == null ? "" : here)) playing.add(f);
        }
        hosts.sort((a, b) -> Boolean.compare(b.worldServer(), a.worldServer()));

        // Eigener Server: Hinweis
        card(ctx, x, y, w, 24, false, 0);
        txt(ctx, "Eigenen Server hosten: im Granit Launcher unter „Server“", x + 8, y + 4, Theme.TEXT);
        txt(ctx, fit("Paper, Plugins, eigenes Bild & Text – Freunde treten hier ohne Portfreigabe bei.", w - 16), x + 8, y + 14, Theme.MUTED);
        y += 30;

        int top = y, bottom = py + ph - 10, rowH = 30;
        int content = 14 + Math.max(1, hosts.size()) * rowH + (playing.isEmpty() ? 0 : 18 + playing.size() * rowH);
        scrollMax = Math.max(0, content - (bottom - top));
        if (scrollY > scrollMax) scrollY = scrollMax;
        clip(ctx, x - 2, top, x + w + 2, bottom);
        y -= (int) scrollY;
        boolean inView = my >= top && my < bottom;

        txt(ctx, "Offene Server & Welten deiner Freunde", x, y, Theme.MUTED);
        y += 14;
        if (hosts.isEmpty()) {
            String empty = !Granit.connected() ? "Nicht mit Granit verbunden – versucht es gleich erneut." : "Gerade hat keiner deiner Freunde einen Server oder eine Welt offen.";
            txt(ctx, fit(empty, w), x + 2, y + 8, Theme.MUTED);
            y += rowH;
        }
        String myVersion = Platform.mcVersion();
        for (Granit.Friend f : hosts) {
            boolean hover = inView && Theme.inside(mx, my, x, y, w, rowH - 4);
            int color = f.worldServer() ? SERVER : WORLD;
            card(ctx, x, y, w, rowH - 4, hover, 0);
            rect(ctx, x, y + 4, x + 2, y + rowH - 8, color);
            String title = f.worldName() + (f.worldServer() ? "" : " (Welt)");
            txt(ctx, fit(title, w - 100), x + 10, y + 5, Theme.TEXT);
            String sub = "von " + f.name() + (f.worldDesc() != null && !f.worldDesc().isEmpty() ? " – " + f.worldDesc() : "")
                    + " · " + f.worldPlayers() + (f.worldPlayers() == 1 ? " Spieler" : " Spieler") + (f.worldVersion() != null ? " · " + f.worldVersion() : "");
            txt(ctx, fit(sub, w - 100), x + 10, y + 15, Theme.MUTED);
            boolean same = f.worldServer() || f.worldVersion() == null || f.worldVersion().equals(myVersion);
            if (inView) button(ctx, x + w - 80, y + 5, 74, 16, same ? "Beitreten" : "Andere Version", mx, my, same ? 0xFF3A3110 : 0,
                    same ? () -> { say("Verbinde mit " + f.worldName() + " …", false); WorldShare.join(f.uuid(), f.name(), err -> { if (err != null) say(err, true); }); }
                         : () -> say(f.name() + " spielt " + f.worldVersion() + ", du " + myVersion, true));
            y += rowH;
        }

        if (!playing.isEmpty()) {
            y += 4;
            txt(ctx, "Freunde spielen gerade auf", x, y, Theme.MUTED);
            y += 14;
            for (Granit.Friend f : playing) {
                boolean hover = inView && Theme.inside(mx, my, x, y, w, rowH - 4);
                card(ctx, x, y, w, rowH - 4, hover, 0);
                rect(ctx, x, y + 4, x + 2, y + rowH - 8, PLAYING);
                txt(ctx, fit(f.server(), w - 100), x + 10, y + 5, Theme.TEXT);
                txt(ctx, fit(f.name(), w - 100), x + 10, y + 15, Theme.MUTED);
                if (inView) button(ctx, x + w - 80, y + 5, 74, 16, "Beitreten", mx, my, 0xFF1F3A26, () -> {
                    say("Verbinde zu " + f.server() + " …", false);
                    Platform.joinServer(f.server());
                });
                y += rowH;
            }
        }
        unclip(ctx);
    }
}
