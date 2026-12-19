package de.flutlup.novara.gui;

import de.flutlup.novara.social.Chat;
import de.flutlup.novara.social.Granit;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;

/** Granit-Chat im Spiel: globaler Chat + Privatchats mit Freunden (derselbe Chat wie im Launcher). */
public class ChatScreen extends GranitScreen {
    private static final int ONLINE = 0xFF3DDC84, OFF = 0xFF55575E;
    private static String sel = "global";
    private static final SimpleDateFormat HM = new SimpleDateFormat("HH:mm");

    private Field input;
    private boolean sending, stick = true;
    private int lastCount = -1;
    private double sideScroll;
    private int sideMax;

    public ChatScreen(Screen parent) { super("Chat", parent); }
    public ChatScreen(Screen parent, String conv) { this(parent); if (conv != null) sel = conv; }

    @Override
    protected void init() {
        layout(500, 330);
        int sideW = sideW();
        input = field(px + 14 + sideW + 8, py + ph - 26, pw - 28 - sideW - 8 - 60, "Nachricht …", 240);
        Granit.refreshFriends(null);
        openConv(sel);
    }

    private int sideW() { return Math.min(130, pw / 3); }

    private void openConv(String c) {
        sel = c;
        Chat.openConv = c;
        Chat.markRead(c);
        if (!Chat.loaded(c)) Chat.load(c);
        stick = true;
        lastCount = -1;
    }

    @Override
    public void removed() {
        Chat.openConv = null;
        super.removed();
    }

    @Override
    protected boolean onEnter() { send(); return true; }

    private void send() {
        String t = input.get().trim();
        if (t.isEmpty() || sending) return;
        sending = true;
        Chat.send(sel, t, err -> {
            sending = false;
            if (err != null) say(err, true);
            else { input.set(""); stick = true; }
        });
    }

    private record Conv(String id, String name, boolean online, boolean friend) {}

    private List<Conv> convs() {
        List<Conv> l = new ArrayList<>();
        l.add(new Conv("global", "Granit-Chat", true, false));
        List<Granit.Friend> fs = new ArrayList<>(Granit.friends());
        fs.sort((a, b) -> {
            int ua = Chat.unread(a.uuid()), ub = Chat.unread(b.uuid());
            if (ua != ub) return Integer.compare(ub, ua);
            if (a.online() != b.online()) return a.online() ? -1 : 1;
            return a.name().compareToIgnoreCase(b.name());
        });
        for (Granit.Friend f : fs) l.add(new Conv(f.uuid(), f.name(), f.online(), true));
        return l;
    }

    @Override
    protected void drawPanel(GuiGraphicsExtractor ctx, int mx, int my) {
        header(ctx, mx, my);
        int sideW = sideW();
        int x = px + 14, top = py + 30, bottom = py + ph - 10;

        // ---- Unterhaltungen ----
        List<Conv> list = convs();
        int rowH = 24;
        sideMax = Math.max(0, list.size() * rowH - (bottom - top));
        sideScroll = Math.max(0, Math.min(sideMax, sideScroll));
        clip(ctx, x, top, x + sideW, bottom);
        int y = top - (int) sideScroll;
        for (Conv c : list) {
            boolean active = c.id().equals(sel);
            boolean hover = my >= top && my < bottom && Theme.inside(mx, my, x, y, sideW, rowH - 2);
            card(ctx, x, y, sideW, rowH - 2, hover, active ? Theme.ACCENT : 0);
            int dot = c.friend() ? (c.online() ? ONLINE : OFF) : Theme.ACCENT;
            if (c.friend()) rect(ctx, x + 6, y + 9, x + 10, y + 13, dot);
            else txt(ctx, "G", x + 5, y + 4, Theme.ACCENT);
            int un = Chat.unread(c.id());
            String badge = un > 0 ? (un > 99 ? "99+" : String.valueOf(un)) : null;
            int bw = badge == null ? 0 : tw(badge) + 6;
            txt(ctx, fit(c.name(), sideW - 20 - bw), x + 14, y + 4, active ? Theme.TEXT : 0xFFD0D2D8);
            Chat.Msg last = Chat.last(c.id());
            String sub = last != null ? (last.mine() ? "Du: " : "global".equals(c.id()) ? last.name() + ": " : "") + last.text() : "global".equals(c.id()) ? "Alle Granit-Spieler" : "";
            txt(ctx, fit(sub, sideW - 20), x + 14, y + 13, Theme.MUTED);
            if (badge != null) {
                Theme.roundRect(ctx, x + sideW - bw - 4, y + 4, bw, 10, Theme.ACCENT);
                txt(ctx, badge, x + sideW - bw - 1, y + 5, 0xFF0E1110);
            }
            final String id = c.id();
            if (my >= top && my < bottom) regions.add(new Region(x, y, sideW, rowH - 2, () -> openConv(id)));
            y += rowH;
        }
        unclip(ctx);

        // ---- Nachrichten ----
        int cx = x + sideW + 8, cw = pw - 28 - sideW - 8;
        int mTop = top, mBottom = py + ph - 32;
        card(ctx, cx, mTop, cw, mBottom - mTop, false, 0);
        String head = "global".equals(sel) ? "Granit-Chat · alle sehen das" : nameOf(sel) + " · privat";
        txt(ctx, fit(head, cw - 12), cx + 6, mTop + 5, Theme.MUTED);
        int listTop = mTop + 17, listBottom = mBottom - 3;

        List<Chat.Msg> msgs = Chat.messages(sel);
        Chat.markRead(sel);
        // Zeilen bauen (Kopf + umbrochener Text)
        List<Object[]> lines = new ArrayList<>(); // {text, color, indent}
        int textW = cw - 20;
        for (Chat.Msg m : msgs) {
            String role = m.role() == null ? "" : " [" + roleShort(m.role()) + "]";
            lines.add(new Object[]{m.name() + role + "  " + HM.format(new Date(m.at())), m.mine() ? Theme.ACCENT : 0xFFB8BAC0, 0});
            for (String w : wrap(m.text(), textW - 6)) lines.add(new Object[]{w, Theme.TEXT, 6});
            lines.add(new Object[]{"", 0, 0});
        }
        int lh = 10;
        int content = lines.size() * lh;
        int view = listBottom - listTop;
        int newMax = Math.max(0, content - view);
        if (stick || msgs.size() != lastCount && scrollY >= scrollMax - 4) scrollY = newMax;
        scrollMax = newMax;
        if (scrollY > scrollMax) scrollY = scrollMax;
        lastCount = msgs.size();
        stick = false;

        clip(ctx, cx + 2, listTop, cx + cw - 2, listBottom);
        int ly = listTop - (int) scrollY;
        if (!Chat.loaded(sel)) txt(ctx, Granit.connected() ? "Lade …" : "Nicht mit Granit verbunden", cx + 8, ly + 4, Theme.MUTED);
        else if (msgs.isEmpty()) txt(ctx, "Noch keine Nachrichten – schreib die erste!", cx + 8, ly + 4, Theme.MUTED);
        for (Object[] l : lines) {
            if (ly + lh >= listTop && ly <= listBottom && !((String) l[0]).isEmpty()) txt(ctx, (String) l[0], cx + 8 + (int) l[2], ly, (int) l[1]);
            ly += lh;
        }
        unclip(ctx);

        // ---- Eingabe ----
        String mu = Chat.muted();
        if (mu != null) txt(ctx, fit(mu, cw - 66), cx + 2, py + ph - 38 + 0, 0xFFE5484D);
        input.move(cx, py + ph - 26, cw - 60);
        button(ctx, cx + cw - 56, py + ph - 26, 56, 16, sending ? "…" : "Senden", mx, my, 0xFF3A2A1F, this::send);
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double h, double v) {
        if (mx < px + 14 + sideW()) { sideScroll = Math.max(0, Math.min(sideMax, sideScroll - v * 18)); return true; }
        return super.mouseScrolled(mx, my, h, v);
    }

    private String nameOf(String uuid) {
        for (Granit.Friend f : Granit.friends()) if (f.uuid().equals(uuid)) return f.name();
        return "?";
    }

    private static String roleShort(String r) {
        return switch (r) { case "owner" -> "Inhaber"; case "admin" -> "Admin"; case "mod" -> "Mod"; case "supporter" -> "Support"; default -> r; };
    }

    private List<String> wrap(String s, int w) {
        List<String> out = new ArrayList<>();
        StringBuilder line = new StringBuilder();
        for (String word : s.split(" ")) {
            while (tw(word) > w && word.length() > 1) { // sehr lange Woerter hart umbrechen
                int i = word.length();
                while (i > 1 && tw(word.substring(0, i)) > w) i--;
                if (line.length() > 0) { out.add(line.toString()); line.setLength(0); }
                out.add(word.substring(0, i));
                word = word.substring(i);
            }
            String test = line.length() == 0 ? word : line + " " + word;
            if (tw(test) > w && line.length() > 0) { out.add(line.toString()); line.setLength(0); line.append(word); }
            else { line.setLength(0); line.append(test); }
        }
        if (line.length() > 0) out.add(line.toString());
        return out;
    }
}
