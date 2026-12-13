package de.flutlup.novara.gui;

import de.flutlup.novara.social.Granit;
import de.flutlup.novara.social.Platform;
import de.flutlup.novara.social.Tags;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;

import java.util.List;

/** Freundesliste: hinzufügen, Anfragen annehmen, sehen wer online ist und Server beitreten. */
public class FriendsScreen extends GranitScreen {
    private Field nameField;
    private String removePending;
    private long removeAt;
    private boolean busy;

    public FriendsScreen(Screen parent) { super("Freunde", parent); }

    @Override
    protected void init() {
        layout(440, 300);
        nameField = field(px + 14, py + 32, pw - 28 - 96, "Minecraft-Name eingeben …", 16);
        Granit.refreshFriends(null);
    }

    @Override
    protected void drawPanel(GuiGraphicsExtractor ctx, int mx, int my) {
        header(ctx, mx, my);
        int x = px + 14, w = pw - 28;
        button(ctx, x + w - 90, py + 32, 90, 16, "+ Hinzufügen", mx, my, 0xFF3A2A1F, this::add);
        int y = py + 54;

        List<Granit.Person> in = Granit.incoming();
        List<Granit.Friend> friends = Granit.friends();
        List<Granit.Person> out = Granit.outgoing();
        long online = friends.stream().filter(Granit.Friend::online).count();

        int top = y, bottom = py + ph - 10;
        // Inhalt berechnen (Anfragen + Freunde + gesendete)
        int content = (in.isEmpty() ? 0 : 14 + in.size() * 24 + 6) + 14 + Math.max(1, friends.size()) * 28 + (out.isEmpty() ? 0 : 20 + out.size() * 14);
        scrollMax = Math.max(0, content - (bottom - top));
        if (scrollY > scrollMax) scrollY = scrollMax;
        clip(ctx, x - 2, top, x + w + 2, bottom);
        y -= (int) scrollY;
        boolean inView = my >= top && my < bottom;

        if (!in.isEmpty()) {
            txt(ctx, "Anfragen (" + in.size() + ")", x, y, Theme.ACCENT_2);
            y += 14;
            for (Granit.Person p : in) {
                card(ctx, x, y, w, 20, false, Theme.ACCENT);
                txt(ctx, p.name() + " möchte dein Freund sein", x + 8, y + 6, Theme.TEXT);
                if (inView) {
                    button(ctx, x + w - 112, y + 2, 54, 16, "✔ Annehmen", mx, my, 0xFF1F3A26, () -> act("accept", p.uuid(), p.name() + " ist jetzt dein Freund"));
                    button(ctx, x + w - 54, y + 2, 50, 16, "✖ Nein", mx, my, 0xFF3A1F1F, () -> act("decline", p.uuid(), "Anfrage abgelehnt"));
                }
                y += 24;
            }
            y += 6;
        }

        txt(ctx, "Freunde · " + online + " online / " + friends.size(), x, y, Theme.MUTED);
        y += 14;
        if (friends.isEmpty()) {
            txt(ctx, Granit.connected() ? "Noch keine Freunde – füge oben jemanden hinzu, der auch Granit nutzt." : "Nicht mit Granit verbunden.", x, y + 6, Theme.MUTED);
            y += 28;
        }
        String here = Platform.currentServer();
        for (Granit.Friend f : friends) {
            boolean hover = inView && Theme.inside(mx, my, x, y, w, 24);
            card(ctx, x, y, w, 24, hover, 0);
            rect(ctx, x + 6, y + 9, x + 12, y + 15, f.online() ? 0xFF3DDC84 : 0xFF55575E);
            String icon = f.icon() == null ? "⛏" : f.icon();
            txt(ctx, icon, x + 18, y + 4, f.vip() ? Tags.VIP_NAME : Tags.ICON);
            int nx = x + 18 + tw(icon) + 4;
            if (f.roleName() != null) {
                String r = "[" + f.roleName() + "]";
                txt(ctx, r, nx, y + 4, Theme.MUTED);
                nx += tw(r) + 4;
            }
            txt(ctx, f.name(), nx, y + 4, f.vip() ? Tags.VIP_NAME : Theme.TEXT);
            String sub = f.online() ? (f.server() != null ? "spielt auf " + f.server() : "online") : lastSeen(f.lastSeen());
            txt(ctx, fit(sub, w - 160), x + 18, y + 14, f.online() ? 0xFF3DDC84 : Theme.MUTED);
            if (inView) {
                boolean rm = f.uuid().equals(removePending) && System.currentTimeMillis() - removeAt < 4000;
                button(ctx, x + w - 58, y + 4, 54, 16, rm ? "Sicher?" : "Entfernen", mx, my, rm ? 0xFF7A1F1F : 0, () -> remove(f));
                if (f.online() && f.server() != null && !f.server().equalsIgnoreCase(here == null ? "" : here)) {
                    button(ctx, x + w - 120, y + 4, 58, 16, "Beitreten", mx, my, 0xFF1F3A26, () -> {
                        say("Verbinde zu " + f.server() + " …", false);
                        Platform.joinServer(f.server());
                    });
                }
            }
            y += 28;
        }

        if (!out.isEmpty()) {
            y += 6;
            txt(ctx, "Gesendete Anfragen", x, y, Theme.MUTED);
            y += 14;
            for (Granit.Person p : out) {
                txt(ctx, "… " + p.name(), x + 4, y, Theme.MUTED);
                if (inView) {
                    String c = "zurückziehen";
                    boolean h = Theme.inside(mx, my, x + 10 + tw("… " + p.name()), y - 2, tw(c), 12);
                    txt(ctx, c, x + 10 + tw("… " + p.name()), y, h ? Theme.ACCENT : 0xFF6A6C73);
                    regions.add(new Region(x + 10 + tw("… " + p.name()), y - 2, tw(c), 12, () -> act("cancel", p.uuid(), "Anfrage zurückgezogen")));
                }
                y += 14;
            }
        }
        unclip(ctx);
    }

    private static String lastSeen(long t) {
        if (t <= 0) return "offline";
        long m = (System.currentTimeMillis() - t) / 60000;
        if (m < 60) return "zuletzt vor " + Math.max(1, m) + " Min.";
        if (m < 1440) return "zuletzt vor " + (m / 60) + " Std.";
        return "zuletzt vor " + (m / 1440) + " Tagen";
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
