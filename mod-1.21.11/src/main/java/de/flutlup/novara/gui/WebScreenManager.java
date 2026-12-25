package de.flutlup.novara.gui;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.OverlayTexture;
import net.minecraft.client.render.RenderLayer;
import net.minecraft.client.render.RenderLayers;
import net.minecraft.client.render.VertexConsumer;
import net.minecraft.client.render.VertexConsumerProvider;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.util.hit.BlockHitResult;
import net.minecraft.util.math.Vec3d;
import net.minecraft.world.World;

import java.util.LinkedHashMap;
import java.util.Map;

// Verwaltet alle Web-Bildschirme in der Welt (nur Client): anlegen, rendern, steuern, aufraeumen.
public final class WebScreenManager {
    private static final WebScreenManager INSTANCE = new WebScreenManager();
    public static WebScreenManager get() { return INSTANCE; }

    private final Map<String, WebScreen> screens = new LinkedHashMap<>();

    private WebScreenManager() {}

    // Schleichen + Rechtsklick auf Black Concrete: Bildschirm anlegen (falls neu) und Steuerung oeffnen.
    public void onUse(World world, BlockHitResult hit) {
        WebPanel panel = WebPanel.detect(world, hit.getBlockPos(), hit.getSide());
        if (panel == null) return;
        WebScreen screen = screens.get(panel.key());
        if (screen == null) {
            screen = new WebScreen(panel, "https://www.google.com/");
            screens.put(panel.key(), screen);
        }
        MinecraftClient.getInstance().setScreen(new WebDisplayScreen(screen));
    }

    public void remove(WebScreen screen) {
        screens.remove(screen.panel.key());
        screen.close();
    }

    public void tick() {
        World world = MinecraftClient.getInstance().world;
        java.util.Iterator<Map.Entry<String, WebScreen>> it = screens.entrySet().iterator();
        while (it.hasNext()) {
            WebScreen s = it.next().getValue();
            // Bildschirm entfernen, wenn die Flaeche nicht mehr aus Black Concrete besteht (Block abgebaut)
            if (world == null || world.getBlockState(new net.minecraft.util.math.BlockPos(s.panel.minX, s.panel.minY, s.panel.minZ)).getBlock() != net.minecraft.block.Blocks.BLACK_CONCRETE) {
                s.close();
                it.remove();
                continue;
            }
            s.ensure();
        }
    }

    public void closeAll() {
        for (WebScreen s : screens.values()) s.close();
        screens.clear();
    }

    // Rendert jeden fertigen Bildschirm als Quad auf seine Panel-Flaeche.
    // Aufgerufen aus dem WorldRenderer-Mixin am Ende des Welt-Renderings.
    public void renderWorld() {
        if (screens.isEmpty()) return;
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc.player == null) return;
        VertexConsumerProvider.Immediate consumers = mc.getBufferBuilders().getEntityVertexConsumers();
        // Kamerabezug ueber die Augenposition des Spielers (in Egoperspektive deckungsgleich mit der Kamera).
        Vec3d cam = mc.player.getEyePos();
        MatrixStack ms = new MatrixStack();
        ms.translate(-cam.x, -cam.y, -cam.z);
        MatrixStack.Entry e = ms.peek();

        for (WebScreen s : screens.values()) {
            if (!s.ready()) continue;
            RenderLayer layer = RenderLayers.entityTranslucent(s.texId);
            VertexConsumer vc = consumers.getBuffer(layer);
            Vec3d[] c = s.panel.corners(); // TL, BL, BR, TR
            // Normale nach oben luegen -> maximale (gleichmaessige) Helligkeit, Bildschirm wirkt emissiv.
            put(vc, e, c[0], 0f, 0f);
            put(vc, e, c[1], 0f, 1f);
            put(vc, e, c[2], 1f, 1f);
            put(vc, e, c[3], 1f, 0f);
        }
        consumers.draw();
    }

    private static void put(VertexConsumer vc, MatrixStack.Entry e, Vec3d p, float u, float v) {
        vc.vertex(e, (float) p.x, (float) p.y, (float) p.z)
                .color(0xFFFFFFFF)
                .texture(u, v)
                .overlay(OverlayTexture.DEFAULT_UV)
                .light(0xF000F0)
                .normal(e, 0f, 1f, 0f);
    }
}
