package de.flutlup.novara;

import de.flutlup.novara.config.ConfigManager;
import de.flutlup.novara.cosmetics.CosmeticFeatureRenderer;
import de.flutlup.novara.cosmetics.CosmeticsManager;
import de.flutlup.novara.cosmetics.PetManager;
import de.flutlup.novara.gui.ClickGuiScreen;
import de.flutlup.novara.gui.HudEditorScreen;
import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.hud.impl.WaypointHud;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.AutoGGModule;
import de.flutlup.novara.module.impl.FullbrightModule;
import de.flutlup.novara.util.TpsTracker;
import de.flutlup.novara.waypoint.WaypointCommand;
import de.flutlup.novara.waypoint.WaypointManager;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.command.v2.ClientCommandRegistrationCallback;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientLifecycleEvents;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.fabricmc.fabric.api.client.message.v1.ClientReceiveMessageEvents;
import net.fabricmc.fabric.api.client.networking.v1.ClientPlayConnectionEvents;
import net.fabricmc.fabric.api.client.rendering.v1.hud.HudElementRegistry;
import net.fabricmc.fabric.api.client.rendering.v1.LivingEntityFeatureRendererRegistrationCallback;
import net.minecraft.client.render.entity.PlayerEntityRenderer;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.util.Identifier;
import net.minecraft.client.util.InputUtil;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;
import net.minecraft.util.math.BlockPos;
import org.lwjgl.glfw.GLFW;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.HashMap;
import java.util.Map;

public class NovaraClient implements ClientModInitializer {
    public static final String MOD_ID = "novara";
    public static final Logger LOGGER = LoggerFactory.getLogger("Novara");

    public static final KeyBinding.Category CATEGORY = KeyBinding.Category.create(Identifier.of("novara", "main"));
    public static KeyBinding menuKey;
    public static KeyBinding zoomKey;
    public static KeyBinding freelookKey;
    public static KeyBinding emoteKey;
    public static KeyBinding shopKey;
    public static KeyBinding plusKey;
    public static KeyBinding chatKey;
    public static KeyBinding photoKey;
    public static KeyBinding clipKey;
    private static boolean hudWasHidden;

    private static final Map<Module, Boolean> KEY_STATE = new HashMap<>();
    private static boolean started;
    private static boolean wasDead;
    private static int auraTick;

    @Override
    public void onInitializeClient() {
        ModuleManager.init();

        menuKey = KeyBindingHelper.registerKeyBinding(new KeyBinding("key.novara.gui", InputUtil.Type.KEYSYM, GLFW.GLFW_KEY_RIGHT_SHIFT, CATEGORY));
        zoomKey = KeyBindingHelper.registerKeyBinding(new KeyBinding("key.novara.zoom", InputUtil.Type.KEYSYM, GLFW.GLFW_KEY_C, CATEGORY));
        freelookKey = KeyBindingHelper.registerKeyBinding(new KeyBinding("key.novara.freelook", InputUtil.Type.KEYSYM, GLFW.GLFW_KEY_LEFT_ALT, CATEGORY));
        emoteKey = KeyBindingHelper.registerKeyBinding(new KeyBinding("key.novara.emotes", InputUtil.Type.KEYSYM, GLFW.GLFW_KEY_B, CATEGORY));
        shopKey = KeyBindingHelper.registerKeyBinding(new KeyBinding("key.novara.shop", InputUtil.Type.KEYSYM, GLFW.GLFW_KEY_N, CATEGORY));
        plusKey = KeyBindingHelper.registerKeyBinding(new KeyBinding("key.novara.plus", InputUtil.Type.KEYSYM, GLFW.GLFW_KEY_G, CATEGORY));
        chatKey = KeyBindingHelper.registerKeyBinding(new KeyBinding("key.novara.chat", InputUtil.Type.KEYSYM, GLFW.GLFW_KEY_K, CATEGORY));
        photoKey = KeyBindingHelper.registerKeyBinding(new KeyBinding("key.novara.photo", InputUtil.Type.KEYSYM, GLFW.GLFW_KEY_F6, CATEGORY));
        clipKey = KeyBindingHelper.registerKeyBinding(new KeyBinding("key.novara.clip", InputUtil.Type.KEYSYM, GLFW.GLFW_KEY_F7, CATEGORY));
        de.flutlup.novara.social.Media.onReady = () -> {
            MinecraftClient m = MinecraftClient.getInstance();
            if (m.currentScreen == null) m.setScreen(new de.flutlup.novara.gui.ChatScreen(null));
            else if (m.player != null) m.player.sendMessage(Text.literal("Foto/Clip bereit – öffne den Chat (K) zum Senden").formatted(Formatting.GRAY), true);
        };

        LivingEntityFeatureRendererRegistrationCallback.EVENT.register((entityType, entityRenderer, helper, context) -> {
            if (entityRenderer instanceof PlayerEntityRenderer playerRenderer) {
                helper.register(new CosmeticFeatureRenderer(playerRenderer));
            }
            if (entityRenderer instanceof net.minecraft.client.render.entity.ArmorStandEntityRenderer standRenderer) {
                helper.register(new de.flutlup.novara.cosmetics.StandLayer(standRenderer));
            }
        });

        ClientLifecycleEvents.CLIENT_STARTED.register(client -> {
            CosmeticFeatureRenderer.initTexture();
            ConfigManager.load();
            started = true;
            LOGGER.info("Granit Client gestartet – {} Module geladen", ModuleManager.all().size());
        });

        ClientLifecycleEvents.CLIENT_STOPPING.register(client -> {
            ConfigManager.save();
            // Helligkeit zuruecksetzen, damit options.txt gueltig bleibt
            FullbrightModule fb = ModuleManager.get(FullbrightModule.class);
            if (fb.isEnabled()) fb.onDisable();
        });

        ClientTickEvents.END_CLIENT_TICK.register(NovaraClient::tick);
        // Selbsttest fuer die Entwicklung: alle Mixins anwenden und danach beenden
        if (Boolean.getBoolean("granit.audit")) {
            ClientLifecycleEvents.CLIENT_STARTED.register(c -> {
                try {
                    org.spongepowered.asm.mixin.MixinEnvironment.getCurrentEnvironment().audit();
                    LOGGER.info("GRANIT-AUDIT-OK");
                } catch (Throwable t) {
                    LOGGER.error("GRANIT-AUDIT-FAILED", t);
                }
                c.scheduleStop();
            });
        }
        de.flutlup.novara.util.CombatTracker.init();

        HudElementRegistry.addLast(Identifier.of("novara", "hud"), (ctx, tickCounter) -> {
            MinecraftClient mc = MinecraftClient.getInstance();
            if (mc.options.hudHidden || mc.currentScreen instanceof HudEditorScreen) return;
            if (ModuleManager.on(de.flutlup.novara.module.impl.LowHealthModule.class))
                ModuleManager.get(de.flutlup.novara.module.impl.LowHealthModule.class).render(ctx);
            if (de.flutlup.novara.social.Media.recording()) {
                String t = String.format("REC %.1f s", de.flutlup.novara.social.Media.recSeconds());
                int x = mc.getWindow().getScaledWidth() - mc.textRenderer.getWidth(t) - 16;
                if ((System.currentTimeMillis() / 500) % 2 == 0) ctx.fill(x - 9, 7, x - 3, 13, 0xFFE5484D);
                ctx.drawText(mc.textRenderer, t, x, 6, 0xFFFFFFFF, true);
            }
            if (mc.debugHudEntryList.isF3Enabled()) return;
            for (HudElement h : ModuleManager.huds()) {
                if (h.isEnabled()) h.renderAt(ctx, false);
            }
        });

        // Rüstungsständer: Schleichen + Rechtsklick öffnet den Editor
        net.fabricmc.fabric.api.event.player.UseEntityCallback.EVENT.register((player, world, hand, entity, hit) -> {
            if (!world.isClient() || hand != net.minecraft.util.Hand.MAIN_HAND || !player.isSneaking()) return net.minecraft.util.ActionResult.PASS;
            if (!(entity instanceof net.minecraft.entity.decoration.ArmorStandEntity) || CosmeticsManager.token() == null) return net.minecraft.util.ActionResult.PASS;
            MinecraftClient.getInstance().setScreen(new de.flutlup.novara.gui.StandScreen(null, entity.getUuid()));
            return net.minecraft.util.ActionResult.FAIL;
        });

        // Web-Display: Schleichen + Rechtsklick auf Black Concrete öffnet den Browser (nur wenn MCEF installiert ist)
        net.fabricmc.fabric.api.event.player.UseBlockCallback.EVENT.register((player, world, hand, hit) -> {
            if (!world.isClient() || hand != net.minecraft.util.Hand.MAIN_HAND || !player.isSneaking()) return net.minecraft.util.ActionResult.PASS;
            if (world.getBlockState(hit.getBlockPos()).getBlock() != net.minecraft.block.Blocks.BLACK_CONCRETE) return net.minecraft.util.ActionResult.PASS;
            if (!de.flutlup.novara.gui.WebDisplay.available()) return net.minecraft.util.ActionResult.PASS;
            de.flutlup.novara.gui.WebScreenManager.get().onUse(world, hit);
            return net.minecraft.util.ActionResult.FAIL;
        });

        // Web-Bildschirme in der Welt zeichnen
        net.fabricmc.fabric.api.client.rendering.v1.WorldRenderEvents.AFTER_TRANSLUCENT.register(
                ctx -> de.flutlup.novara.gui.WebScreenManager.get().renderWorld(ctx));

        // ESC-Menü: Knopf zum Granit-Menü
        // Hauptmenue: Knopf zum Granit-Menue
        net.fabricmc.fabric.api.client.screen.v1.ScreenEvents.AFTER_INIT.register((client, screen, w, h) -> {
            if (!(screen instanceof net.minecraft.client.gui.screen.TitleScreen)) return;
            net.fabricmc.fabric.api.client.screen.v1.Screens.getButtons(screen).add(net.minecraft.client.gui.widget.ButtonWidget.builder(net.minecraft.text.Text.literal("Granit Client"),
                    b -> client.setScreen(new de.flutlup.novara.gui.GranitHubScreen(screen))).dimensions(6, 6, 100, 20).build());
        });
        net.fabricmc.fabric.api.client.screen.v1.ScreenEvents.AFTER_INIT.register((client, screen, w, h) -> {
            if (!(screen instanceof net.minecraft.client.gui.screen.GameMenuScreen gm) || !gm.shouldShowMenu()) return;
            var widgets = net.fabricmc.fabric.api.client.screen.v1.Screens.getButtons(screen);
            int top = Integer.MAX_VALUE;
            for (var wd : widgets) top = Math.min(top, wd.getY());
            if (top == Integer.MAX_VALUE) top = h / 4 + 8;
            boolean room = top - 24 >= 52;
            widgets.add(net.minecraft.client.gui.widget.ButtonWidget.builder(net.minecraft.text.Text.literal("Granit Client"),
                    b -> client.setScreen(new de.flutlup.novara.gui.GranitHubScreen(screen)))
                    .dimensions(room ? w / 2 - 102 : 6, room ? top - 24 : 6, room ? 204 : 110, 20).build());
        });

        // Neu verbinden nach Verbindungsabbruch
        ClientPlayConnectionEvents.JOIN.register((handler, sender, client) -> {
            var e = client.getCurrentServerEntry();
            de.flutlup.novara.module.impl.ReconnectModule.lastAddress = e != null && !client.isInSingleplayer() ? e.address : null;
        });
        net.fabricmc.fabric.api.client.screen.v1.ScreenEvents.AFTER_INIT.register((client, screen, w, h) -> {
            if (!(screen instanceof net.minecraft.client.gui.screen.DisconnectedScreen)) return;
            var rm = de.flutlup.novara.module.ModuleManager.get(de.flutlup.novara.module.impl.ReconnectModule.class);
            String addr = de.flutlup.novara.module.impl.ReconnectModule.lastAddress;
            if (rm == null || !rm.isEnabled() || addr == null) return;
            final long until = System.currentTimeMillis() + rm.delay.getInt() * 1000L;
            final boolean[] done = { false };
            var btn = net.minecraft.client.gui.widget.ButtonWidget.builder(net.minecraft.text.Text.literal("Neu verbinden"), b -> { done[0] = true; de.flutlup.novara.social.Platform.connect(addr); })
                    .dimensions(w / 2 - 100, h - 28, 200, 20).build();
            net.fabricmc.fabric.api.client.screen.v1.Screens.getButtons(screen).add(btn);
            if (rm.auto.isOn()) net.fabricmc.fabric.api.client.screen.v1.ScreenEvents.afterTick(screen).register(s -> {
                if (done[0]) return;
                long left = until - System.currentTimeMillis();
                if (left <= 0) { done[0] = true; de.flutlup.novara.social.Platform.connect(addr); }
                else btn.setMessage(net.minecraft.text.Text.literal("Neu verbinden in " + (left / 1000 + 1) + " s"));
            });
        });
        ClientCommandRegistrationCallback.EVENT.register((dispatcher, registryAccess) -> WaypointCommand.register(dispatcher));

        ClientReceiveMessageEvents.GAME.register((message, overlay) -> {
            if (!overlay) ModuleManager.get(AutoGGModule.class).onChat(message.getString());
        });
        ClientReceiveMessageEvents.CHAT.register((message, signedMessage, sender, params, receptionTimestamp) ->
                ModuleManager.get(AutoGGModule.class).onChat(message.getString()));

        ClientPlayConnectionEvents.JOIN.register((handler, sender, client) -> TpsTracker.reset());
        ClientPlayConnectionEvents.DISCONNECT.register((handler, client) -> {
            de.flutlup.novara.gui.WebScreenManager.get().closeAll();
            PetManager.clear();
            de.flutlup.novara.social.WorldShare.onWorldLeft();
            de.flutlup.novara.cosmetics.StandManager.onDisconnect();
            CosmeticsManager.onDisconnect();
            ConfigManager.save();
        });
    }

    private static int standTicks;
    private static boolean wasFocused = true;

    private static void tick(MinecraftClient mc) {
        // Fenster verlassen (Alt+Tab, Rausklicken): gedrueckte Tasten loslassen, damit nichts haengen bleibt
        boolean focusedNow = mc.isWindowFocused();
        if (wasFocused && !focusedNow) {
            try { net.minecraft.client.option.KeyBinding.unpressAll(); } catch (Throwable ignored) { }
            de.flutlup.novara.module.ModuleManager.get(de.flutlup.novara.module.impl.FreelookModule.class).reset();
        }
        wasFocused = focusedNow;
        if (!started) return;
        if (mc.world != null) de.flutlup.novara.gui.WebScreenManager.get().tick();
        if (mc.world != null && ++standTicks % 20 == 0) de.flutlup.novara.cosmetics.StandManager.tick();
        de.flutlup.novara.util.CombatTracker.tick();
        de.flutlup.novara.social.Platform.tick();
        de.flutlup.novara.social.PartyJoin.tick(mc.world != null, mc.currentScreen != null);

        while (menuKey.wasPressed()) {
            if (mc.currentScreen == null) mc.setScreen(de.flutlup.novara.social.Granit.ext("phone") ? new de.flutlup.novara.gui.PhoneScreen() : new ClickGuiScreen());
        }
        while (emoteKey.wasPressed()) {
            if (mc.currentScreen == null && mc.player != null) mc.setScreen(new de.flutlup.novara.gui.EmoteWheelScreen());
        }
        while (shopKey.wasPressed()) {
            if (mc.currentScreen == null) mc.setScreen(new de.flutlup.novara.gui.ShopScreen(null));
        }
        while (plusKey.wasPressed()) {
            if (mc.currentScreen != null || mc.player == null) continue;
            if (!de.flutlup.novara.social.Granit.ext("plus")) { de.flutlup.novara.plus.GPAdapter.I.say("Granit+ ist eine Erweiterung für VIP & Team – im Launcher unter Erweiterungen einschalten."); continue; }
            if (!de.flutlup.novara.plus.GPAdapter.I.allowed()) { de.flutlup.novara.plus.GPAdapter.I.say("Granit+ geht nur in Einzelspieler- und Granit-Welten, nicht auf fremden Servern."); continue; }
            mc.setScreen(new de.flutlup.novara.gui.CommanderScreen());
        }
        de.flutlup.novara.plus.Commander.tick();
        while (chatKey.wasPressed()) {
            if (mc.currentScreen == null) mc.setScreen(new de.flutlup.novara.gui.ChatScreen(null));
        }
        while (photoKey.wasPressed()) {
            if (mc.currentScreen == null && mc.world != null) de.flutlup.novara.social.Media.requestPhoto();
        }
        while (clipKey.wasPressed()) {
            if (mc.currentScreen != null || mc.world == null) continue;
            if (de.flutlup.novara.social.Media.recording()) de.flutlup.novara.social.Media.stopClip();
            else de.flutlup.novara.social.Media.clipRequested = true;
        }
        mediaTick(mc);
        de.flutlup.novara.emote.EmoteManager.tick();

        // Eigene Tasten der Module
        long window = mc.getWindow().getHandle();
        for (Module m : ModuleManager.all()) {
            if (m.getKey() < 0) continue;
            boolean down = mc.currentScreen == null && InputUtil.isKeyPressed(mc.getWindow(), m.getKey());
            boolean before = KEY_STATE.getOrDefault(m, false);
            if (down && !before) {
                m.toggle();
                if (mc.player != null) {
                    mc.player.sendMessage(Text.literal(m.getName() + ": ").formatted(Formatting.GRAY)
                            .append(m.isEnabled() ? Text.literal("AN").formatted(Formatting.GREEN) : Text.literal("AUS").formatted(Formatting.RED)), true);
                }
            }
            KEY_STATE.put(m, down);
        }

        for (Module m : ModuleManager.all()) {
            if (!m.isEnabled()) continue;
            try {
                m.onTick();
            } catch (Exception e) {
                LOGGER.error("Fehler im Modul {}", m.getName(), e);
            }
        }

        if (mc.player != null) {
            // Automatischer Todespunkt
            boolean dead = mc.player.isDead();
            if (dead && !wasDead && ModuleManager.get(WaypointHud.class).deathPoint.isOn()) {
                BlockPos p = mc.player.getBlockPos();
                WaypointManager.add("Tod", p.getX(), p.getY(), p.getZ());
                ConfigManager.save();
            }
            wasDead = dead;
        }
        CosmeticsManager.tick(); // verbindet sich auch im Hauptmenue neu
        try {
            PetManager.tick();
            PetManager.tickAuras(++auraTick);
        } catch (Exception e) {
            LOGGER.error("Fehler bei Haustieren/Auren", e);
        }
    }

    /** Fotos & Clips fuer den Granit-Chat aufnehmen. */
    private static void mediaTick(MinecraftClient mc) {
        if (mc.world == null) {
            de.flutlup.novara.social.Media.photoCountdown = 0;
            de.flutlup.novara.social.Media.clipRequested = false;
            if (de.flutlup.novara.social.Media.recording()) de.flutlup.novara.social.Media.stopClip();
            return;
        }
        if (de.flutlup.novara.social.Media.clipRequested && mc.currentScreen == null) {
            de.flutlup.novara.social.Media.clipRequested = false;
            de.flutlup.novara.social.Media.startClip();
            if (mc.player != null) mc.player.sendMessage(Text.literal("● Clip läuft (" + de.flutlup.novara.social.Media.CLIP_SECONDS + " s) – F7 stoppt früher").formatted(Formatting.RED), true);
        }
        if (de.flutlup.novara.social.Media.clipTick())
            de.flutlup.novara.gui.MediaTex.grab(de.flutlup.novara.social.Media.CLIP_W, de.flutlup.novara.social.Media::addFrame);
        if (de.flutlup.novara.social.Media.photoCountdown > 0 && mc.currentScreen == null) {
            int c = --de.flutlup.novara.social.Media.photoCountdown;
            if (c == 1) { hudWasHidden = mc.options.hudHidden; mc.options.hudHidden = true; }
            if (c == 0) {
                de.flutlup.novara.gui.MediaTex.grab(de.flutlup.novara.social.Media.PHOTO_W, img -> {
                    mc.options.hudHidden = hudWasHidden;
                    de.flutlup.novara.social.Media.setPhoto(img);
                });
            }
        }
    }
}
