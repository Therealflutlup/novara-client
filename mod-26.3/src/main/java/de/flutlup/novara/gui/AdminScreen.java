package de.flutlup.novara.gui;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import de.flutlup.novara.cosmetics.BackendClient;
import de.flutlup.novara.cosmetics.CosmeticsManager;
import de.flutlup.novara.emote.EmoteManager;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** Admin-Panel (nur fuer Admins wie StarCometX2): Spieler, Coins, Emotes, Durchsagen, News. */
public class AdminScreen extends GranitScreen {
    private record User(String uuid, String name, int coins, int emotes, boolean online, String discord, boolean admin) {}

    private final List<User> users = new ArrayList<>();
    private int online, total, scroll;
    private EditBox target, amount, broadcast, newsTitle, newsText;
    private boolean loading;

    public AdminScreen(Screen parent) { super("Admin-Panel", parent); }

    @Override
    protected void init() {
        layout(470, 300);
        int rx = px + pw - 196, y = py + 40;
        target = field(rx, y, 186, "Spielername");
        amount = field(rx, y + 40, 60, "Menge");
        amount.setValue("100");
        broadcast = field(rx, y + 104, 186, "Durchsage an alle");
        newsTitle = field(rx, y + 168, 186, "News-Titel");
        newsText = field(rx, y + 190, 186, "News-Text");
        load();
    }

    private EditBox field(int x, int y, int w, String hint) {
        EditBox f = new EditBox(font, x, y, w, 16, Component.literal(hint));
        f.setHint(Component.literal(hint));
        f.setMaxLength(200);
        addRenderableWidget(f);
        return f;
    }

    private String token() { return CosmeticsManager.token(); }

    private void load() {
        if (token() == null || loading) return;
        loading = true;
        BackendClient.get("/api/admin/users", token()).thenAccept(res -> minecraft.execute(() -> {
            users.clear();
            for (JsonElement e : res.getAsJsonArray("users")) {
                JsonObject o = e.getAsJsonObject();
                users.add(new User(o.get("uuid").getAsString(), o.get("name").getAsString(), o.get("coins").getAsInt(), o.get("emotes").getAsInt(),
                        o.get("online").getAsBoolean(), o.has("discord") && !o.get("discord").isJsonNull() ? o.get("discord").getAsString() : null, o.get("admin").getAsBoolean()));
            }
            online = res.get("online").getAsInt();
            total = res.get("total").getAsInt();
        })).whenComplete((r, e) -> { loading = false; if (e != null) minecraft.execute(() -> say("Fehler: " + cause(e), true)); });
    }

    private static String cause(Throwable e) { return (e.getCause() != null ? e.getCause() : e).getMessage(); }

    private void post(String path, JsonObject body, String ok) {
        CompletableFuture<JsonObject> f = BackendClient.post(path, body, token());
        f.thenAccept(res -> minecraft.execute(() -> {
            say(ok + (res.has("coins") ? " (" + res.get("name").getAsString() + ": " + res.get("coins").getAsInt() + " Coins)" : ""), false);
            load();
            EmoteManager.refreshShop(null);
        })).exceptionally(e -> { minecraft.execute(() -> say(cause(e), true)); return null; });
    }

    private void coins(String who, int amt, String mode) {
        if (who.isBlank()) { say("Spielername eingeben oder links anklicken", true); return; }
        JsonObject b = new JsonObject();
        b.addProperty("target", who);
        b.addProperty("amount", amt);
        b.addProperty("mode", mode);
        post("/api/admin/coins", b, mode.equals("set") ? "Coins gesetzt" : "Coins vergeben");
    }

    private int amountValue() {
        try { return Integer.parseInt(amount.getValue().trim()); } catch (Exception e) { return 0; }
    }

    @Override
    protected void drawPanel(GuiGraphics ctx, int mouseX, int mouseY) {
        ctx.drawString(font, online + " online • " + total + " Spieler", px + 100, py + 12, Theme.MUTED, false);
        button(ctx, px + pw - 70, py + 8, 60, 16, "Aktualisieren", mouseX, mouseY, 0, this::load);

        // Spielerliste links
        int lx = px + 10, lw = pw - 220, top = py + 32, bottom = py + ph - 10;
        ctx.drawString(font, "SPIELER", lx, top, Theme.MUTED, false);
        ctx.enableScissor(lx, top + 12, lx + lw, bottom);
        int y = top + 14 - scroll;
        for (User u : users) {
            boolean sel = u.name().equalsIgnoreCase(target.getValue().trim());
            boolean hover = Theme.inside(mouseX, mouseY, lx, y, lw, 22) && mouseY > top + 12 && mouseY < bottom;
            Theme.roundRect(ctx, lx, y, lw, 22, sel ? 0xFF3A2A1F : hover ? Theme.CARD_HOVER : Theme.CARD);
            ctx.fill(lx + 6, y + 8, lx + 11, y + 13, u.online() ? 0xFF3DDC84 : 0xFF4A4C52);
            ctx.drawString(font, u.name() + (u.admin() ? " ★" : ""), lx + 16, y + 3, Theme.TEXT, false);
            String sub = u.coins() + " Coins • " + u.emotes() + " Emotes" + (u.discord() != null ? " • @" + u.discord() : "");
            ctx.drawString(font, sub, lx + 16, y + 13, Theme.MUTED, false);
            final String name = u.name();
            if (y + 22 > top + 12 && y < bottom) regions.add(new Region(lx, Math.max(y, top + 12), lw, 22, () -> target.setValue(name)));
            y += 24;
        }
        ctx.disableScissor();
        if (users.isEmpty()) ctx.drawString(font, loading ? "Lade …" : "Keine Spieler", lx, top + 18, Theme.MUTED, false);

        // Aktionen rechts
        int rx = px + pw - 196;
        ctx.drawString(font, "SPIELER & COINS", rx, py + 30, Theme.MUTED, false);
        int by = py + 60;
        button(ctx, rx + 66, by + 20, 58, 16, "Geben", mouseX, mouseY, 0xFF3A2A1F, () -> coins(target.getValue(), amountValue(), "add"));
        button(ctx, rx + 128, by + 20, 58, 16, "Setzen", mouseX, mouseY, 0, () -> coins(target.getValue(), amountValue(), "set"));
        button(ctx, rx, by + 42, 90, 16, "+1000 Coins", mouseX, mouseY, 0, () -> coins(target.getValue(), 1000, "add"));
        button(ctx, rx + 96, by + 42, 90, 16, "Alle Emotes", mouseX, mouseY, 0, () -> {
            JsonObject b = new JsonObject();
            b.addProperty("target", target.getValue());
            b.addProperty("emote", "*");
            post("/api/admin/grant", b, "Alle Emotes freigeschaltet");
        });
        ctx.drawString(font, "DURCHSAGE", rx, py + 132, Theme.MUTED, false);
        button(ctx, rx, by + 106, 186, 16, "An alle senden", mouseX, mouseY, 0xFF3A2A1F, () -> {
            if (broadcast.getValue().isBlank()) return;
            JsonObject b = new JsonObject();
            b.addProperty("text", broadcast.getValue());
            post("/api/admin/broadcast", b, "Durchsage gesendet");
            broadcast.setValue("");
        });
        ctx.drawString(font, "NEWS IM LAUNCHER", rx, py + 196, Theme.MUTED, false);
        button(ctx, rx, by + 192, 186, 16, "News veröffentlichen", mouseX, mouseY, 0xFF3A2A1F, () -> {
            if (newsTitle.getValue().isBlank()) { say("Titel fehlt", true); return; }
            JsonObject b = new JsonObject();
            b.addProperty("title", newsTitle.getValue());
            b.addProperty("text", newsText.getValue());
            post("/api/news", b, "News veröffentlicht");
            newsTitle.setValue("");
            newsText.setValue("");
        });
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double h, double v) {
        scroll = Math.max(0, Math.min(Math.max(0, users.size() * 24 - (ph - 56)), scroll - (int) (v * 20)));
        return true;
    }
}
