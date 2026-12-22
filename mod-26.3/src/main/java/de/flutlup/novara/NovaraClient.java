package de.flutlup.novara;

import com.mojang.blaze3d.platform.InputConstants;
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
import net.fabricmc.fabric.api.client.keymapping.v1.KeyMappingHelper;
import net.fabricmc.fabric.api.client.message.v1.ClientReceiveMessageEvents;
import net.fabricmc.fabric.api.client.networking.v1.ClientPlayConnectionEvents;
import net.fabricmc.fabric.api.client.rendering.v1.hud.HudElementRegistry;
import net.minecraft.ChatFormatting;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.entity.player.AvatarRenderer;
import net.minecraft.core.BlockPos;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.fabricmc.fabric.api.client.rendering.v1.LivingEntityRenderLayerRegistrationCallback;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.HashMap;
import java.util.Map;

public class NovaraClient implements ClientModInitializer {
    public static final String MOD_ID = "novara";
    public static final Logger LOGGER = LoggerFactory.getLogger("Novara");

    public static final KeyMapping.Category CATEGORY = KeyMapping.Category.register(Identifier.fromNamespaceAndPath("novara", "main"));
    public static KeyMapping menuKey;
    public static KeyMapping zoomKey;
    public static KeyMapping freelookKey;
    public static KeyMapping emoteKey;
    public static KeyMapping shopKey;
    public static KeyMapping plusKey;
    public static KeyMapping chatKey;
    public static KeyMapping photoKey;
    public static KeyMapping clipKey;
    private static boolean hudHiddenByUs;

    private static final Map<Module, Boolean> KEY_STATE = new HashMap<>();
    private static boolean started;
    private static boolean wasDead;
    private static int auraTick;

    @Override
    public void onInitializeClient() {
        ModuleManager.init();

        menuKey = KeyMappingHelper.registerKeyMapping(new KeyMapping("key.novara.gui", InputConstants.Type.KEYBOARD, InputConstants.KEY_RSHIFT, CATEGORY));
        zoomKey = KeyMappingHelper.registerKeyMapping(new KeyMapping("key.novara.zoom", InputConstants.Type.KEYBOARD, InputConstants.KEY_C, CATEGORY));
        freelookKey = KeyMappingHelper.registerKeyMapping(new KeyMapping("key.novara.freelook", InputConstants.Type.KEYBOARD, InputConstants.KEY_LALT, CATEGORY));
        emoteKey = KeyMappingHelper.registerKeyMapping(new KeyMapping("key.novara.emotes", InputConstants.Type.KEYBOARD, InputConstants.KEY_B, CATEGORY));
        shopKey = KeyMappingHelper.registerKeyMapping(new KeyMapping("key.novara.shop", InputConstants.Type.KEYBOARD, InputConstants.KEY_N, CATEGORY));
        plusKey = KeyMappingHelper.registerKeyMapping(new KeyMapping("key.novara.plus", InputConstants.Type.KEYBOARD, InputConstants.KEY_G, CATEGORY));
        chatKey = KeyMappingHelper.registerKeyMapping(new KeyMapping("key.novara.chat", InputConstants.Type.KEYBOARD, InputConstants.KEY_K, CATEGORY));
        photoKey = KeyMappingHelper.registerKeyMapping(new KeyMapping("key.novara.photo", InputConstants.Type.KEYBOARD, InputConstants.KEY_F6, CATEGORY));
        clipKey = KeyMappingHelper.registerKeyMapping(new KeyMapping("key.novara.clip", InputConstants.Type.KEYBOARD, InputConstants.KEY_F7, CATEGORY));
        de.flutlup.novara.social.Media.onReady = () -> {
            Minecraft m = Minecraft.getInstance();
            if (m.gui.screen() == null) m.gui.setScreen(new de.flutlup.novara.gui.ChatScreen(null));
            else if (m.player != null) m.player.sendOverlayMessage(Component.literal("Foto/Clip bereit – öffne den Chat (K) zum Senden").withStyle(ChatFormatting.GRAY));
        };

        LivingEntityRenderLayerRegistrationCallback.EVENT.register((entityType, entityRenderer, helper, context) -> {
            if (entityRenderer instanceof AvatarRenderer playerRenderer) {
                helper.register(new CosmeticFeatureRenderer(playerRenderer));
            }
            if (entityRenderer instanceof net.minecraft.client.renderer.entity.ArmorStandRenderer standRenderer) {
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
                c.stop();
            });
        }
        de.flutlup.novara.util.CombatTracker.init();

        HudElementRegistry.addLast(Identifier.fromNamespaceAndPath("novara", "hud"), (ctx, tickCounter) -> {
            Minecraft mc = Minecraft.getInstance();
            if (mc.gui.hud.isHidden() || mc.gui.screen() instanceof HudEditorScreen) return;
            if (ModuleManager.on(de.flutlup.novara.module.impl.LowHealthModule.class))
                ModuleManager.get(de.flutlup.novara.module.impl.LowHealthModule.class).render(ctx);
            if (de.flutlup.novara.social.Media.recording()) {
                String t = String.format("REC %.1f s", de.flutlup.novara.social.Media.recSeconds());
                int x = mc.getWindow().getGuiScaledWidth() - mc.font.width(t) - 16;
                if ((System.currentTimeMillis() / 500) % 2 == 0) ctx.fill(x - 9, 7, x - 3, 13, 0xFFE5484D);
                ctx.text(mc.font, t, x, 6, 0xFFFFFFFF, true);
            }
            if (mc.debugEntries.isOverlayVisible()) return;
            for (HudElement h : ModuleManager.huds()) {
                if (h.isEnabled()) h.renderAt(ctx, false);
            }
        });

        // Rüstungsständer: Schleichen + Rechtsklick öffnet den Editor
        net.fabricmc.fabric.api.event.player.UseEntityCallback.EVENT.register((player, world, hand, entity, hit) -> {
            if (!world.isClientSide() || hand != net.minecraft.world.InteractionHand.MAIN_HAND || !player.isShiftKeyDown()) return net.minecraft.world.InteractionResult.PASS;
            if (!(entity instanceof net.minecraft.world.entity.decoration.ArmorStand) || CosmeticsManager.token() == null) return net.minecraft.world.InteractionResult.PASS;
            Minecraft.getInstance().gui.setScreen(new de.flutlup.novara.gui.StandScreen(null, entity.getUUID()));
            return net.minecraft.world.InteractionResult.FAIL;
        });

        // ESC-Menü: Knopf zum Granit-Menü
        // Hauptmenue: Knopf zum Granit-Menue
        net.fabricmc.fabric.api.client.screen.v1.ScreenEvents.AFTER_INIT.register((client, screen, w, h) -> {
            if (!(screen instanceof net.minecraft.client.gui.screens.TitleScreen)) return;
            net.fabricmc.fabric.api.client.screen.v1.Screens.getWidgets(screen).add(net.minecraft.client.gui.components.Button.builder(net.minecraft.network.chat.Component.literal("Granit Client"),
                    b -> client.gui.setScreen(new de.flutlup.novara.gui.GranitHubScreen(screen))).bounds(6, 6, 100, 20).build());
        });
        net.fabricmc.fabric.api.client.screen.v1.ScreenEvents.AFTER_INIT.register((client, screen, w, h) -> {
            if (!(screen instanceof net.minecraft.client.gui.screens.PauseScreen ps) || !ps.showsPauseMenu()) return;
            var widgets = net.fabricmc.fabric.api.client.screen.v1.Screens.getWidgets(screen);
            int top = Integer.MAX_VALUE;
            for (var wd : widgets) top = Math.min(top, wd.getY());
            if (top == Integer.MAX_VALUE) top = h / 4 + 8;
            boolean room = top - 24 >= 52;
            widgets.add(net.minecraft.client.gui.components.Button.builder(net.minecraft.network.chat.Component.literal("Granit Client"),
                    b -> client.gui.setScreen(new de.flutlup.novara.gui.GranitHubScreen(screen)))
                    .bounds(room ? w / 2 - 102 : 6, room ? top - 24 : 6, room ? 204 : 110, 20).build());
        });

        // Neu verbinden nach Verbindungsabbruch
        ClientPlayConnectionEvents.JOIN.register((handler, sender, client) -> {
            var e = client.getCurrentServer();
            de.flutlup.novara.module.impl.ReconnectModule.lastAddress = e != null && !client.isLocalServer() ? e.ip : null;
        });
        net.fabricmc.fabric.api.client.screen.v1.ScreenEvents.AFTER_INIT.register((client, screen, w, h) -> {
            if (!(screen instanceof net.minecraft.client.gui.screens.DisconnectedScreen)) return;
            var rm = de.flutlup.novara.module.ModuleManager.get(de.flutlup.novara.module.impl.ReconnectModule.class);
            String addr = de.flutlup.novara.module.impl.ReconnectModule.lastAddress;
            if (rm == null || !rm.isEnabled() || addr == null) return;
            final long until = System.currentTimeMillis() + rm.delay.getInt() * 1000L;
            final boolean[] done = { false };
            var btn = net.minecraft.client.gui.components.Button.builder(net.minecraft.network.chat.Component.literal("Neu verbinden"), b -> { done[0] = true; de.flutlup.novara.social.Platform.connect(addr); })
                    .bounds(w / 2 - 100, h - 28, 200, 20).build();
            net.fabricmc.fabric.api.client.screen.v1.Screens.getWidgets(screen).add(btn);
            if (rm.auto.isOn()) net.fabricmc.fabric.api.client.screen.v1.ScreenEvents.afterTick(screen).register(s -> {
                if (done[0]) return;
                long left = until - System.currentTimeMillis();
                if (left <= 0) { done[0] = true; de.flutlup.novara.social.Platform.connect(addr); }
                else btn.setMessage(net.minecraft.network.chat.Component.literal("Neu verbinden in " + (left / 1000 + 1) + " s"));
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
            PetManager.clear();
            de.flutlup.novara.social.WorldShare.onWorldLeft();
            de.flutlup.novara.cosmetics.StandManager.onDisconnect();
            CosmeticsManager.onDisconnect();
            ConfigManager.save();
        });
    }

    private static int standTicks;
    private static boolean wasFocused = true;

    private static void tick(Minecraft mc) {
        // Fenster verlassen (Alt+Tab, Rausklicken): gedrueckte Tasten loslassen, damit nichts haengen bleibt
        boolean focusedNow = mc.isWindowActive();
        if (wasFocused && !focusedNow) {
            try { net.minecraft.client.KeyMapping.releaseAll(); } catch (Throwable ignored) { }
            de.flutlup.novara.module.ModuleManager.get(de.flutlup.novara.module.impl.FreelookModule.class).reset();
        }
        wasFocused = focusedNow;
        if (!started) return;
        de.flutlup.novara.util.CombatTracker.tick();
        de.flutlup.novara.social.Platform.tick();
        de.flutlup.novara.social.PartyJoin.tick(mc.level != null, mc.gui.screen() != null);
        if (mc.level != null && ++standTicks % 20 == 0) de.flutlup.novara.cosmetics.StandManager.tick();

        while (menuKey.consumeClick()) {
            if (mc.gui.screen() == null) mc.gui.setScreen(de.flutlup.novara.social.Granit.ext("phone") ? new de.flutlup.novara.gui.PhoneScreen() : new ClickGuiScreen());
        }
        while (emoteKey.consumeClick()) {
            if (mc.gui.screen() == null && mc.player != null) mc.gui.setScreen(new de.flutlup.novara.gui.EmoteWheelScreen());
        }
        while (shopKey.consumeClick()) {
            if (mc.gui.screen() == null) mc.gui.setScreen(new de.flutlup.novara.gui.ShopScreen(null));
        }
        while (plusKey.consumeClick()) {
            if (mc.gui.screen() != null || mc.player == null) continue;
            if (!de.flutlup.novara.social.Granit.ext("plus")) { de.flutlup.novara.plus.GPAdapter.I.say("Granit+ ist eine Erweiterung für VIP & Team – im Launcher unter Erweiterungen einschalten."); continue; }
            if (!de.flutlup.novara.plus.GPAdapter.I.allowed()) { de.flutlup.novara.plus.GPAdapter.I.say("Granit+ geht nur in Einzelspieler- und Granit-Welten, nicht auf fremden Servern."); continue; }
            mc.gui.setScreen(new de.flutlup.novara.gui.CommanderScreen());
        }
        de.flutlup.novara.plus.Commander.tick();
        while (chatKey.consumeClick()) {
            if (mc.gui.screen() == null) mc.gui.setScreen(new de.flutlup.novara.gui.ChatScreen(null));
        }
        while (photoKey.consumeClick()) {
            if (mc.gui.screen() == null && mc.level != null) de.flutlup.novara.social.Media.requestPhoto();
        }
        while (clipKey.consumeClick()) {
            if (mc.gui.screen() != null || mc.level == null) continue;
            if (de.flutlup.novara.social.Media.recording()) de.flutlup.novara.social.Media.stopClip();
            else de.flutlup.novara.social.Media.clipRequested = true;
        }
        mediaTick(mc);
        de.flutlup.novara.emote.EmoteManager.tick();

        // Eigene Tasten der Module
        long window = mc.getWindow().handle();
        for (Module m : ModuleManager.all()) {
            if (m.getKey() < 0) continue;
            boolean down = mc.gui.screen() == null && InputConstants.isKeyDown(m.getKey());
            boolean before = KEY_STATE.getOrDefault(m, false);
            if (down && !before) {
                m.toggle();
                if (mc.player != null) {
                    mc.player.sendOverlayMessage(Component.literal(m.getName() + ": ").withStyle(ChatFormatting.GRAY)
                            .append(m.isEnabled() ? Component.literal("AN").withStyle(ChatFormatting.GREEN) : Component.literal("AUS").withStyle(ChatFormatting.RED)));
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
            boolean dead = mc.player.isDeadOrDying();
            if (dead && !wasDead && ModuleManager.get(WaypointHud.class).deathPoint.isOn()) {
                BlockPos p = mc.player.blockPosition();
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
    private static void mediaTick(Minecraft mc) {
        if (mc.level == null) {
            de.flutlup.novara.social.Media.photoCountdown = 0;
            de.flutlup.novara.social.Media.clipRequested = false;
            if (de.flutlup.novara.social.Media.recording()) de.flutlup.novara.social.Media.stopClip();
            return;
        }
        if (de.flutlup.novara.social.Media.clipRequested && mc.gui.screen() == null) {
            de.flutlup.novara.social.Media.clipRequested = false;
            de.flutlup.novara.social.Media.startClip();
            if (mc.player != null) mc.player.sendOverlayMessage(Component.literal("● Clip läuft (" + de.flutlup.novara.social.Media.CLIP_SECONDS + " s) – F7 stoppt früher").withStyle(ChatFormatting.RED));
        }
        if (de.flutlup.novara.social.Media.clipTick())
            de.flutlup.novara.gui.MediaTex.grab(de.flutlup.novara.social.Media.CLIP_W, de.flutlup.novara.social.Media::addFrame);
        if (de.flutlup.novara.social.Media.photoCountdown > 0 && mc.gui.screen() == null) {
            int c = --de.flutlup.novara.social.Media.photoCountdown;
            if (c == 1) { hudHiddenByUs = !mc.gui.hud.isHidden(); if (hudHiddenByUs) mc.gui.hud.toggle(); }
            if (c == 0) {
                de.flutlup.novara.gui.MediaTex.grab(de.flutlup.novara.social.Media.PHOTO_W, img -> {
                    if (hudHiddenByUs && mc.gui.hud.isHidden()) mc.gui.hud.toggle();
                    hudHiddenByUs = false;
                    de.flutlup.novara.social.Media.setPhoto(img);
                });
            }
        }
    }
}
