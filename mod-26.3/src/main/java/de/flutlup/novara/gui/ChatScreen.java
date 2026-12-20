package de.flutlup.novara.gui;

import de.flutlup.novara.social.Chat;
import de.flutlup.novara.social.Granit;
import de.flutlup.novara.social.Media;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;

/** Granit-Chat im Spiel: globaler Chat + Privatchats mit Freunden, mit Fotos & Clips aus dem Spiel. */
public class ChatScreen extends GranitScreen {
    private static final int ONLINE = 0xFF3DDC84, OFF = 0xFF55575E;
    private static final int THUMB_W = 150, THUMB_H = 84;
    private static String sel = "global";
    private static final SimpleDateFormat HM = new SimpleDateFormat("HH:mm");

    private Field input;
    private boolean sending, stick = true;
    private int lastCount = -1;
    private double sideScroll;
    private int sideMax;
    /** Grosse Ansicht: Chat.Att oder Media.Pending (null = keine). */
    private Object viewing;

    public ChatScreen(Screen parent) { super("Chat", parent); }
    public ChatScreen(Screen parent, String conv) { this(parent); if (conv != null) sel = conv; }

    @Override
    protected void init() {
        layout(500, 330);
        int sideW = sideW();
        input = field(px + 14 + sideW + 8, py + ph - 26, pw - 28 - sideW - 8 - 130, "Nachricht …", 240);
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
        MediaTex.clear();
        super.removed();
    }

    @Override
    protected boolean onEnter() { send(); return true; }

    @Override
    public void onClose() {
        if (viewing != null) { viewing = null; return; }
        super.onClose();
    }

    private void send() {
        String t = input.get().trim();
        Media.Pending p = Media.pending;
        if ((t.isEmpty() && p == null) || sending) return;
        sending = true;
        java.util.function.Consumer<String> done = err -> {
            sending = false;
            if (err != null) say(err, true);
            else { input.set(""); stick = true; if (p != null && Media.pending == p) Media.discard(); }
        };
        if (p != null) Media.send(p, sel, t, done);
        else Chat.send(sel, t, done);
    }

    private void takePhoto() { Media.requestPhoto(); minecraft.gui.setScreen(null); }
    private void takeClip() { Media.clipRequested = true; minecraft.gui.setScreen(null); }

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

    // ---------------------------------------------------------------- Bilder

    /** Textur fuer ein Bild eines empfangenen Fotos/Clips (null = noch nicht da). */
    private MediaTex.Tex attTex(Chat.Att a, int frame) {
        Media.View v = Media.view(a.id());
        if (v.state != 1 || v.frames.isEmpty()) return null;
        int f = Math.min(frame, v.frames.size() - 1);
        return MediaTex.get(a.id() + "_" + f, () -> Media.decode(v.frames.get(f)));
    }

    private MediaTex.Tex pendingTex(Media.Pending p, int frame) {
        if (!p.isClip()) return MediaTex.get(p.key(), p::shown);
        int f = Math.min(frame, p.clip.size() - 1);
        return MediaTex.get(p.key() + "_" + f, () -> Media.decode(p.clip.get(f)));
    }

    private int clipFrame(int frames, int fps) {
        if (frames <= 1 || fps <= 0) return 0;
        return (int) ((System.currentTimeMillis() * fps / 1000) % frames);
    }

    /** Bild in Box einpassen und zeichnen; liefert die tatsaechliche Groesse {w,h}. */
    private int[] fitDraw(GuiGraphicsExtractor ctx, MediaTex.Tex t, int x, int y, int maxW, int maxH, float aspect) {
        int w = maxW, h = Math.round(maxW / aspect);
        if (h > maxH) { h = maxH; w = Math.round(maxH * aspect); }
        if (t == null) rect(ctx, x, y, x + w, y + h, 0xFF1C1D21);
        else mediaTex(ctx, t, x, y, w, h);
        return new int[]{w, h};
    }

    private static float aspect(Chat.Att a) { return a.h() <= 0 ? 16f / 9f : Math.max(0.3f, Math.min(4f, a.w() / (float) a.h())); }

    private static float aspect(Media.Pending p) {
        if (!p.isClip() && p.photo != null) return p.photo.w() / (float) p.photo.h();
        return 16f / 9f;
    }

    private static int thumbH(float aspect) { return Math.min(THUMB_H, Math.round(THUMB_W / aspect)); }

    // ---------------------------------------------------------------- Zeichnen

    @Override
    protected void drawPanel(GuiGraphicsExtractor ctx, int mx, int my) {
        if (viewing != null) { mx = -1000; my = -1000; } // darunter nichts hovern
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
            String sub = last != null ? (last.mine() ? "Du: " : "global".equals(c.id()) ? last.name() + ": " : "") + last.preview() : "global".equals(c.id()) ? "Alle Granit-Spieler" : "";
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
        Media.Pending pend = Media.pending;
        int pendH = pend != null ? 54 : 0;
        int cx = x + sideW + 8, cw = pw - 28 - sideW - 8;
        int mTop = top, mBottom = py + ph - 32 - pendH;
        card(ctx, cx, mTop, cw, mBottom - mTop, false, 0);
        String head = "global".equals(sel) ? "Granit-Chat · alle sehen das" : nameOf(sel) + " · privat";
        txt(ctx, fit(head, cw - 12), cx + 6, mTop + 5, Theme.MUTED);
        int listTop = mTop + 17, listBottom = mBottom - 3;

        List<Chat.Msg> msgs = Chat.messages(sel);
        Chat.markRead(sel);
        // Zeilen bauen: {text, color, indent, height, Chat.Att|null}
        List<Object[]> lines = new ArrayList<>();
        int textW = cw - 20;
        int lh = 10;
        for (Chat.Msg m : msgs) {
            String role = m.role() == null ? "" : " [" + roleShort(m.role()) + "]";
            lines.add(new Object[]{m.name() + role + "  " + HM.format(new Date(m.at())), m.mine() ? Theme.ACCENT : 0xFFB8BAC0, 0, lh, null});
            if (m.media() != null) lines.add(new Object[]{"", 0, 6, thumbH(aspect(m.media())) + 3, m.media()});
            if (m.text() != null && !m.text().isEmpty()) for (String w : wrap(m.text(), textW - 6)) lines.add(new Object[]{w, Theme.TEXT, 6, lh, null});
            lines.add(new Object[]{"", 0, 0, lh, null});
        }
        int content = 0;
        for (Object[] l : lines) content += (int) l[3];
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
            int h = (int) l[3];
            boolean visible = ly + h >= listTop && ly <= listBottom;
            if (visible && l[4] instanceof Chat.Att a) {
                int bx = cx + 8 + (int) l[2];
                boolean hover = my >= listTop && my < listBottom && Theme.inside(mx, my, bx, ly, THUMB_W, h - 3);
                Media.View v = Media.view(a.id());
                int frame = a.clip() && hover ? clipFrame(v.frames.size(), v.fps) : 0;
                int[] sz = fitDraw(ctx, attTex(a, frame), bx, ly, THUMB_W, THUMB_H, aspect(a));
                if (v.state == 0) txt(ctx, "Lädt …", bx + 6, ly + 6, Theme.MUTED);
                else if (v.state == 2) txt(ctx, "Nicht verfügbar", bx + 6, ly + 6, Theme.MUTED);
                if (a.clip()) { rect(ctx, bx + 3, ly + 3, bx + 3 + tw("▶ Clip") + 6, ly + 14, 0xB0000000); txt(ctx, "▶ Clip", bx + 6, ly + 5, Theme.TEXT); }
                if (hover) rect(ctx, bx, ly, bx + sz[0], ly + sz[1], 0x22FFFFFF);
                if (my >= listTop && my < listBottom && v.state == 1) regions.add(new Region(bx, ly, sz[0], sz[1], () -> viewing = a));
            } else if (visible && !((String) l[0]).isEmpty()) txt(ctx, (String) l[0], cx + 8 + (int) l[2], ly, (int) l[1]);
            ly += h;
        }
        unclip(ctx);

        // ---- Anhang (vor dem Senden) ----
        if (pend != null) {
            int sy = mBottom + 4;
            card(ctx, cx, sy, cw, pendH - 6, false, Theme.ACCENT);
            int frame = pend.isClip() ? clipFrame(pend.frames(), pend.fps) : 0;
            int[] sz = fitDraw(ctx, pendingTex(pend, frame), cx + 4, sy + 3, 76, pendH - 12, aspect(pend));
            regions.add(new Region(cx + 4, sy + 3, sz[0], sz[1], () -> viewing = pend));
            int tx = cx + 4 + sz[0] + 8;
            txt(ctx, pend.isClip() ? "Clip · " + Math.round(pend.frames() / (float) pend.fps) + " s" : "Foto", tx, sy + 5, Theme.TEXT);
            if (!pend.isClip()) {
                int bx = tx;
                for (int i = 0; i < Media.FILTERS.length; i++) {
                    String f = Media.FILTERS[i];
                    int w = tw(f) + 10;
                    final int fi = i;
                    button(ctx, bx, sy + 26, w, 14, f, mx, my, pend.filter == i ? 0xFF3A2A1F : 0, () -> pend.filter = fi);
                    if (pend.filter == i) rect(ctx, bx + 2, sy + 40, bx + w - 2, sy + 41, Theme.ACCENT);
                    bx += w + 4;
                }
            } else txt(ctx, "Klick aufs Bild = abspielen", tx, sy + 29, Theme.MUTED);
            button(ctx, cx + cw - 64, sy + 5, 60, 14, "Entfernen", mx, my, 0xFF3A1F22, Media::discard);
        }

        // ---- Eingabe ----
        String mu = Chat.muted();
        if (mu != null) txt(ctx, fit(mu, cw - 66), cx + 2, py + ph - 38 - pendH, 0xFFE5484D);
        input.move(cx, py + ph - 26, cw - 130);
        int bx = cx + cw - 126;
        button(ctx, bx, py + ph - 26, 34, 16, "Foto", mx, my, 0, this::takePhoto);
        button(ctx, bx + 36, py + ph - 26, 30, 16, "Clip", mx, my, 0, this::takeClip);
        button(ctx, cx + cw - 56, py + ph - 26, 56, 16, sending ? "…" : "Senden", mx, my, 0xFF3A2A1F, this::send);

    }

    /** Grosse Ansicht ueber dem ganzen Fenster; Klick irgendwo schliesst sie. */
    @Override
    protected void drawOverlay(GuiGraphicsExtractor ctx, int mouseX, int mouseY) {
        if (viewing == null) return;
        rect(ctx, 0, 0, width, height, 0xE6000000);
        int maxW = width - 40, maxH = height - 50;
        MediaTex.Tex t;
        float aspect;
        String cap;
        if (viewing instanceof Media.Pending p) {
            t = pendingTex(p, p.isClip() ? clipFrame(p.frames(), p.fps) : 0);
            aspect = aspect(p);
            cap = p.isClip() ? "Dein Clip (noch nicht gesendet)" : "Dein Foto · Filter: " + Media.FILTERS[p.filter];
        } else {
            Chat.Att a = (Chat.Att) viewing;
            Media.View v = Media.view(a.id());
            t = attTex(a, a.clip() ? clipFrame(v.frames.size(), v.fps) : 0);
            aspect = aspect(a);
            cap = a.clip() ? "Clip" : "Foto";
        }
        int w = maxW, h = Math.round(maxW / aspect);
        if (h > maxH) { h = maxH; w = Math.round(maxH * aspect); }
        int x = (width - w) / 2, y = 20 + (maxH - h) / 2;
        if (t != null) mediaTex(ctx, t, x, y, w, h);
        else txt(ctx, "Lädt …", width / 2 - tw("Lädt …") / 2, height / 2, Theme.MUTED);
        String hint = cap + "  ·  Klicken oder Esc zum Schließen";
        txt(ctx, hint, (width - tw(hint)) / 2, height - 22, 0xFFD0D2D8);
    }

    @Override
    protected boolean overlayClick() {
        if (viewing == null) return false;
        viewing = null;
        return true;
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double h, double v) {
        if (viewing != null) return true;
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
