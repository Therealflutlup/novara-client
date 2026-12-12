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

        LivingEntityRenderLayerRegistrationCallback.EVENT.register((entityType, entityRenderer, helper, context) -> {
            if (entityRenderer instanceof AvatarRenderer playerRenderer) {
                helper.register(new CosmeticFeatureRenderer(playerRenderer));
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
            if (mc.getDebugOverlay().showDebugScreen()) return;
            for (HudElement h : ModuleManager.huds()) {
                if (h.isEnabled()) h.renderAt(ctx, false);
            }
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
            CosmeticsManager.onDisconnect();
            ConfigManager.save();
        });
    }

    private static void tick(Minecraft mc) {
        if (!started) return;
        de.flutlup.novara.util.CombatTracker.tick();

        while (menuKey.consumeClick()) {
            if (mc.gui.screen() == null) mc.gui.setScreen(new ClickGuiScreen());
        }
        while (emoteKey.consumeClick()) {
            if (mc.gui.screen() == null && mc.player != null) mc.gui.setScreen(new de.flutlup.novara.gui.EmoteWheelScreen());
        }
        while (shopKey.consumeClick()) {
            if (mc.gui.screen() == null) mc.gui.setScreen(new de.flutlup.novara.gui.EmoteShopScreen(null));
        }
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
            CosmeticsManager.tick();
        }
        try {
            PetManager.tick();
            PetManager.tickAuras(++auraTick);
        } catch (Exception e) {
            LOGGER.error("Fehler bei Haustieren/Auren", e);
        }
    }
}
