package de.flutlup.novara.gui;

import de.flutlup.novara.social.Granit;
import de.flutlup.novara.social.Platform;
import de.flutlup.novara.social.Tags;
import de.flutlup.novara.social.WorldShare;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Freunde: suchen und hinzufügen, Anfragen, Status (Spiel/Launcher/Welt), Server oder Welt beitreten, eigene Welt öffnen. */
public class FriendsScreen extends GranitScreen {
    private static final int GAME = 0xFF3DDC84, LAUNCHER = 0xFF60A5FA, WORLD = 0xFFFFC94A, OFF = 0xFF55575E;
    private static int tab = 0; // 0 = online, 1 = alle, 2 = Anfragen

    private Field nameField;
    private String removePending;
    private long removeAt;
    private boolean busy;
    private int ticks;

    public FriendsScreen(Screen parent) { super("Freunde", parent); }

    @Override
    protected void init() {
        layout(480, 310);
        nameField = field(px + 14, py + 30, pw - 28 - 96, "Name suchen oder hinzufügen …", 16);
        Granit.refreshFriends(null);
        if (Granit.incoming().size() > 0 && tab == 0 && Granit.friends().stream().noneMatch(Granit.Friend::online)) tab = 2;
    }

    @Override
    public void tick() {
        super.tick();
        if (++ticks % 100 == 0) Granit.refreshFriends(null); // alle 5 Sekunden, solange das Fenster offen ist
    }

    @Override
    protected void drawPanel(GuiGraphicsExtractor ctx, int mx, int my) {
        header(ctx, mx, my);
        int x = px + 14, w = pw - 28;
        button(ctx, x + w - 90, py + 30, 90, 16, "+ Hinzufügen", mx, my, 0xFF3A2A1F, this::add);

        List<Granit.Person> in = Granit.incoming();
        List<Granit.Friend> all = Granit.friends();
        long online = all.stream().filter(Granit.Friend::online).count();
        String q = nameField.get().trim().toLowerCase(Locale.ROOT);

        // Reiter
        int ty = py + 52;
        String[] labels = {"Online " + online, "Alle " + all.size(), "Anfragen" + (in.isEmpty() ? "" : " " + in.size())};
        int tx = x;
        for (int i = 0; i < labels.length; i++) {
            int tw2 = tw(labels[i]) + 16;
            boolean active = tab == i;
            final int idx = i;
            button(ctx, tx, ty, tw2, 15, labels[i], mx, my, active ? 0xFF3A2A1F : 0, () -> { tab = idx; scrollY = 0; });
            if (active) rect(ctx, tx + 4, ty + 15, tx + tw2 - 4, ty + 16, Theme.ACCENT);
            if (i == 2 && !in.isEmpty() && !active) rect(ctx, tx + tw2 - 5, ty + 2, tx + tw2 - 2, ty + 5, 0xFFE5484D);
            tx += tw2 + 4;
        }

        // Eigene Welt teilen
        int y = ty + 22;
        if (Platform.canHostWorld() || WorldShare.hosting()) {
            boolean on = WorldShare.hosting();
            card(ctx, x, y, w, 22, false, on ? WORLD : 0);
            txt(ctx, on ? "„" + fit(WorldShare.hostedWorld(), 170) + "“ ist für Freunde offen" : "Spiel mit Freunden in dieser Welt", x + 8, y + 7, on ? WORLD : Theme.TEXT);
            button(ctx, x + w - 110, y + 3, 106, 16, on ? "Schließen" : "Für Freunde öffnen", mx, my, on ? 0 : 0xFF3A3110, this::toggleWorld);
            y += 28;
        }

        int top = y, bottom = py + ph - 10;
        List<Granit.Friend> list = new ArrayList<>();
        for (Granit.Friend f : all) {
            if (tab == 0 && !f.online()) continue;
            if (!q.isEmpty() && !f.name().toLowerCase(Locale.ROOT).contains(q)) continue;
            list.add(f);
        }
        // Welten zuerst, dann im Spiel, dann Launcher
        list.sort((a, b) -> Integer.compare(rank(a), rank(b)));

        int rowH = 30;
        int content = tab == 2 ? Math.max(1, in.size()) * 26 + 20 + Granit.outgoing().size() * 14 : Math.max(1, list.size()) * rowH;
        scrollMax = Math.max(0, content - (bottom - top));
        if (scrollY > scrollMax) scrollY = scrollMax;
        clip(ctx, x - 2, top, x + w + 2, bottom);
        y -= (int) scrollY;
        boolean inView = my >= top && my < bottom;

        if (tab == 2) {
            drawRequests(ctx, x, y, w, mx, my, inView, in);
            unclip(ctx);
            return;
        }

        if (list.isEmpty()) {
            String empty = !Granit.connected() ? "Nicht mit Granit verbunden (" + de.flutlup.novara.cosmetics.CosmeticsManager.getStatusText() + ") – versucht es gleich erneut."
                    : !q.isEmpty() ? "Niemand mit „" + q + "“ – klick auf Hinzufügen, um eine Anfrage zu schicken."
                    : tab == 0 ? "Gerade ist keiner deiner Freunde online." : "Noch keine Freunde – gib oben einen Namen ein.";
            txt(ctx, fit(empty, w), x + 2, y + 8, Theme.MUTED);
        }

        String here = Platform.currentServer();
        String myVersion = Platform.mcVersion();
        for (Granit.Friend f : list) {
            boolean hover = inView && Theme.inside(mx, my, x, y, w, rowH - 4);
            card(ctx, x, y, w, rowH - 4, hover, 0);
            int dot = f.hostsWorld() ? WORLD : !f.online() ? OFF : f.inLauncher() ? LAUNCHER : GAME;
            rect(ctx, x + 7, y + 10, x + 13, y + 16, dot);
            String icon = f.icon() == null ? "G" : f.icon();
            txt(ctx, icon, x + 19, y + 5, f.vip() ? Tags.VIP_NAME : Tags.ICON);
            int nx = x + 19 + tw(icon) + 4;
            if (f.roleName() != null) {
                String r = "[" + f.roleName() + "]";
                txt(ctx, r, nx, y + 5, Theme.MUTED);
                nx += tw(r) + 4;
            }
            txt(ctx, f.name(), nx, y + 5, f.vip() ? Tags.VIP_NAME : Theme.TEXT);
            String sub;
            if (f.hostsWorld()) sub = (f.worldServer() ? "Server „" : "Welt „") + f.worldName() + "“" + (f.worldDesc() != null && !f.worldDesc().isEmpty() ? " – " + f.worldDesc() : "") + (f.worldPlayers() > 0 ? " · " + f.worldPlayers() + " Freunde drin" : "") + (f.worldVersion() != null ? " · " + f.worldVersion() : "");
            else if (!f.online()) sub = lastSeen(f.lastSeen());
            else if (f.inLauncher()) sub = "Im Launcher";
            else sub = f.server() != null ? "Spielt auf " + f.server() : "Im Spiel";
            int actionsW = 124;
            txt(ctx, fit(sub, w - 30 - actionsW), x + 19, y + 15, dot == OFF ? Theme.MUTED : dot);

            if (inView) {
                boolean rm = f.uuid().equals(removePending) && System.currentTimeMillis() - removeAt < 4000;
                int bx = x + w - 4;
                if (hover || rm) {
                    bx -= 54;
                    button(ctx, bx, y + 5, 54, 16, rm ? "Sicher?" : "Entfernen", mx, my, rm ? 0xFF7A1F1F : 0, () -> remove(f));
                }
                if (f.hostsWorld()) {
                    boolean same = f.worldServer() || f.worldVersion() == null || f.worldVersion().equals(myVersion);
                    bx -= 70;
                    button(ctx, bx, y + 5, 66, 16, same ? "Beitreten" : "Andere Version", mx, my, same ? 0xFF3A3110 : 0, same ? () -> joinWorld(f) : () -> say(f.name() + " spielt " + f.worldVersion() + ", du " + myVersion, true));
                } else if (f.online() && f.server() != null && !f.server().equalsIgnoreCase(here == null ? "" : here)) {
                    bx -= 70;
                    button(ctx, bx, y + 5, 66, 16, "Beitreten", mx, my, 0xFF1F3A26, () -> {
                        say("Verbinde zu " + f.server() + " …", false);
                        Platform.joinServer(f.server());
                    });
                }
            }
            y += rowH;
        }
        unclip(ctx);
    }

    private static int rank(Granit.Friend f) {
        if (f.hostsWorld()) return 0;
        if (f.online() && !f.inLauncher()) return 1;
        if (f.online()) return 2;
        return 3;
    }

    private void drawRequests(GuiGraphicsExtractor ctx, int x, int y, int w, int mx, int my, boolean inView, List<Granit.Person> in) {
        if (in.isEmpty()) { txt(ctx, "Keine offenen Anfragen.", x + 2, y + 8, Theme.MUTED); y += 26; }
        for (Granit.Person p : in) {
            card(ctx, x, y, w, 22, false, Theme.ACCENT);
            txt(ctx, p.name() + " möchte dein Freund sein", x + 8, y + 7, Theme.TEXT);
            if (inView) {
                button(ctx, x + w - 122, y + 3, 64, 16, "Annehmen", mx, my, 0xFF1F3A26, () -> act("accept", p.uuid(), p.name() + " ist jetzt dein Freund"));
                button(ctx, x + w - 54, y + 3, 50, 16, "Ablehnen", mx, my, 0xFF3A1F1F, () -> act("decline", p.uuid(), "Anfrage abgelehnt"));
            }
            y += 26;
        }
        List<Granit.Person> out = Granit.outgoing();
        if (!out.isEmpty()) {
            y += 6;
            txt(ctx, "Von dir gesendet", x, y, Theme.MUTED);
            y += 14;
            for (Granit.Person p : out) {
                txt(ctx, p.name(), x + 4, y, Theme.TEXT);
                if (inView) {
                    String c = "zurückziehen";
                    int cx = x + 14 + tw(p.name());
                    boolean h = Theme.inside(mx, my, cx, y - 2, tw(c), 12);
                    txt(ctx, c, cx, y, h ? Theme.ACCENT : 0xFF6A6C73);
                    regions.add(new Region(cx, y - 2, tw(c), 12, () -> act("cancel", p.uuid(), "Anfrage zurückgezogen")));
                }
                y += 14;
            }
        }
    }

    private void toggleWorld() {
        if (WorldShare.hosting()) {
            WorldShare.close();
            say("Freunde können nicht mehr beitreten", false);
            Granit.refreshFriends(null);
            return;
        }
        if (busy) return;
        busy = true;
        say("Öffne Welt …", false);
        WorldShare.open(err -> {
            busy = false;
            say(err != null ? err : "Offen! Deine Freunde sehen jetzt „Beitreten“", err != null);
        });
    }

    private void joinWorld(Granit.Friend f) {
        say("Verbinde mit der Welt von " + f.name() + " …", false);
        WorldShare.join(f.uuid(), f.name(), err -> { if (err != null) say(err, true); });
    }

    private static String lastSeen(long t) {
        if (t <= 0) return "Offline";
        long m = (System.currentTimeMillis() - t) / 60000;
        if (m < 60) return "Zuletzt vor " + Math.max(1, m) + " Min.";
        if (m < 1440) return "Zuletzt vor " + (m / 60) + " Std.";
        return "Zuletzt vor " + (m / 1440) + " Tagen";
    }

    private void add() {
        String n = nameField.get().trim();
        if (n.isEmpty()) { say("Gib einen Minecraft-Namen ein", true); return; }
        if (busy) return;
        busy = true;
        Granit.friendAction("add", n, err -> {
            busy = false;
            if (err != null) say(err, true);
            else { say("Anfrage an " + n + " gesendet", false); nameField.set(""); }
        });
    }

    private void remove(Granit.Friend f) {
        if (!f.uuid().equals(removePending) || System.currentTimeMillis() - removeAt > 4000) {
            removePending = f.uuid();
            removeAt = System.currentTimeMillis();
            return;
        }
        removePending = null;
        act("remove", f.uuid(), f.name() + " entfernt");
    }

    private void act(String action, String uuid, String ok) {
        if (busy) return;
        busy = true;
        Granit.friendAction(action, uuid, err -> {
            busy = false;
            say(err != null ? err : ok, err != null);
        });
    }

    @Override
    protected boolean onEnter() {
        if (nameField.get().isBlank()) return false;
        add();
        return true;
    }
}
