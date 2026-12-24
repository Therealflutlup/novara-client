package de.flutlup.novara.cosmetics;

import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.CapeModule;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.OverlayTexture;
import net.minecraft.client.render.RenderLayer;
import net.minecraft.client.render.VertexConsumer;
import net.minecraft.client.render.RenderLayers;
import net.minecraft.client.render.command.OrderedRenderCommandQueue;
import net.minecraft.client.render.entity.feature.FeatureRenderer;
import net.minecraft.client.render.entity.feature.FeatureRendererContext;
import net.minecraft.client.render.entity.model.PlayerEntityModel;
import net.minecraft.client.render.entity.state.PlayerEntityRenderState;
import net.minecraft.client.texture.NativeImage;
import net.minecraft.client.texture.NativeImageBackedTexture;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.entity.Entity;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.util.Identifier;
import net.minecraft.util.math.RotationAxis;

import java.util.List;
import java.util.UUID;
import de.flutlup.novara.emote.EmoteManager;

/** Zeichnet Huete und Fluegel an Spielern. */
public class CosmeticFeatureRenderer extends FeatureRenderer<PlayerEntityRenderState, PlayerEntityModel> {
    public static final Identifier WHITE = Identifier.of("novara", "white");
    private static boolean textureReady;
    // Handy, das beim Selfie-Emote vor dem Gesicht schwebt (Kopf-Raum, y nach unten, -z = vorne)
    private static final java.util.List<CosmeticRegistry.Box> PHONE = java.util.List.of(
        new CosmeticRegistry.Box(-2.6f, -6.4f, -9.7f, 2.6f, -0.9f, -8.5f, 0xFF3A3F4A),          // Gehaeuse (sichtbar)
        new CosmeticRegistry.Box(-2.1f, -5.9f, -8.55f, 2.1f, -1.4f, -8.45f, 0xFF8FE3FF, true),  // Bildschirm zum Gesicht (leuchtet)
        new CosmeticRegistry.Box(-1.5f, -5.2f, -9.85f, -0.1f, -3.8f, -9.7f, 0xFF20242E),        // Kamera-Modul (zur Cam)
        new CosmeticRegistry.Box(-1.1f, -4.9f, -9.95f, -0.5f, -4.3f, -9.85f, 0xFF59C2FF, true)); // Linse leuchtet (zur Cam)


    public CosmeticFeatureRenderer(FeatureRendererContext<PlayerEntityRenderState, PlayerEntityModel> context) {
        super(context);
    }

    /** Einfarbige weisse Textur – die Farbe kommt aus den Eckpunkten. */
    public static void initTexture() {
        if (textureReady) return;
        NativeImage img = new NativeImage(4, 4, true);
        for (int x = 0; x < 4; x++) for (int y = 0; y < 4; y++) img.setColorArgb(x, y, 0xFFFFFFFF);
        MinecraftClient.getInstance().getTextureManager().registerTexture(WHITE, new NativeImageBackedTexture(() -> "granit_white", img));
        textureReady = true;
    }

    @Override
    public void render(MatrixStack matrices, OrderedRenderCommandQueue queue, int light, PlayerEntityRenderState state,
                       float limbAngle, float limbDistance) {
        if (!textureReady || state.invisible) return;
        if (!ModuleManager.on(CapeModule.class)) return;
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc.world == null) return;
        Entity e = mc.world.getEntityById(state.id);
        if (!(e instanceof PlayerEntity player)) return;
        if (!ModuleManager.get(CapeModule.class).others.isOn() && player != mc.player) return;
        UUID id = player.getUuid();
        CosmeticsManager.UserInfo info = CosmeticsManager.getInfo(id);
        if (info == null) return;
        final int hatTint = de.flutlup.novara.social.Tint.parse(info.hatColor());
        final int wingTint = de.flutlup.novara.social.Tint.parse(info.wingsColor());

        RenderLayer layer = RenderLayers.entityTranslucent(WHITE);

        // Plueschis (Chibi-Figuren mit beliebigem Skin)
        java.util.List<PlushManager.Plush> plushes = PlushManager.get(id);
        if (plushes != null) {
            final float ptime = (System.currentTimeMillis() % 100000L) / 1000f + state.id * 0.37f;
            for (PlushManager.Plush p : plushes) {
                Identifier sk = CosmeticsManager.getSkinTexture(p.skin());
                if (sk == null) sk = net.minecraft.client.util.DefaultSkinHelper.getTexture();
                float[] a = PlushMesh.anchor(p.pos(), p.style(), ptime, p.sit());
                matrices.push();
                if (a[5] == 1) getContextModel().head.applyTransform(matrices);
                else if (a[5] == 2) getContextModel().body.applyTransform(matrices);
                matrices.translate(a[0] / 16f, a[1] / 16f, a[2] / 16f);
                matrices.scale(a[3], a[3], a[3]);
                if (a[4] == 1) matrices.multiply(RotationAxis.POSITIVE_Y.rotationDegrees(180f));
                final boolean slim = PlushManager.slim(p.skin());
                final String style = p.style();
                final boolean sit = p.sit();
                queue.submitCustom(matrices, RenderLayers.entityTranslucent(sk), (entry, vc) -> PlushMesh.body(skinEmit(vc, entry, light), style, slim, ptime, sit));
                final List<CosmeticRegistry.Box> ex = PlushMesh.extras(style);
                if (!ex.isEmpty()) queue.submitCustom(matrices, layer, (entry, vc) -> { for (CosmeticRegistry.Box b : ex) box(vc, entry, b, light, -1); });
                matrices.pop();
            }
        }

        // Guertel-Item
        PlushManager.Belt beltInfo = PlushManager.beltInfo(id);
        if (beltInfo != null) {
            final List<CosmeticRegistry.Box> belt = BeltItems.get(beltInfo);
            matrices.push();
            getContextModel().body.applyTransform(matrices);
            queue.submitCustom(matrices, layer, (entry, vc) -> { for (CosmeticRegistry.Box b : belt) box(vc, entry, b, light, -1); });
            matrices.pop();
        }

        // Hut
        List<CosmeticRegistry.Box> hat = info.hat() == null ? null : CosmeticRegistry.HATS.get(info.hat());
        if (hat != null) {
            matrices.push();
            getContextModel().head.applyTransform(matrices);
            float lift = state.equippedHeadStack.isEmpty() ? 0f : -1.2f;
            matrices.translate(0, lift / 16f, 0);
            final List<CosmeticRegistry.Box> boxes = hat;
            queue.submitCustom(matrices, layer, (entry, vc) -> { for (CosmeticRegistry.Box b : boxes) box(vc, entry, b, light, hatTint); });
            matrices.pop();
        }

        // Handy beim Selfie-Emote (vor dem Gesicht)
        Object[] emoteNow = EmoteManager.active(id);
        if (emoteNow != null && "selfie".equals(emoteNow[0])) {
            matrices.push();
            getContextModel().head.applyTransform(matrices);
            queue.submitCustom(matrices, layer, (entry, vc) -> { for (CosmeticRegistry.Box b : PHONE) box(vc, entry, b, light, -1); });
            matrices.pop();
        }

        // Fluegel
        List<CosmeticRegistry.Box> wings = info.wings() == null ? null : CosmeticRegistry.WINGS.get(info.wings());
        if (wings != null) {
            float t = (System.currentTimeMillis() % 1_000_000L) / 50f * 0.12f + state.id;
            float flap = state.isGliding ? 55f : 20f + (float) Math.sin(t) * 12f;
            for (int side = -1; side <= 1; side += 2) {
                matrices.push();
                getContextModel().body.applyTransform(matrices);
                matrices.translate(side * 1.5f / 16f, 2.5f / 16f, 2.6f / 16f);
                matrices.multiply(RotationAxis.POSITIVE_Y.rotationDegrees(side * -flap));
                matrices.multiply(RotationAxis.POSITIVE_Z.rotationDegrees(side * 12f));
                final int sd = side;
                final List<CosmeticRegistry.Box> wb = wings;
                queue.submitCustom(matrices, layer, (entry, vc) -> {
                    for (CosmeticRegistry.Box b : wb) {
                        CosmeticRegistry.Box m = sd > 0 ? b
                                : new CosmeticRegistry.Box(-b.x2(), b.y1(), b.z1(), -b.x1(), b.y2(), b.z2(), b.color(), b.glow());
                        box(vc, entry, m, light, wingTint);
                    }
                });
                matrices.pop();
            }
        }
    }

    /** Quader in Pixel-Einheiten zeichnen, mit einfacher Schattierung je Seite. */
    private static SkinMesh.Emit skinEmit(VertexConsumer vc, MatrixStack.Entry entry, int light) {
        return (x, y, z, u, v, nx, ny, nz) -> vc.vertex(entry, x, y, z).color(0xFFFFFFFF).texture(u, v)
                .overlay(OverlayTexture.DEFAULT_UV).light(light).normal(entry, nx, ny, nz);
    }

    static void box(VertexConsumer vc, MatrixStack.Entry e, CosmeticRegistry.Box b, int light, int tint) {
        float x1 = b.x1() / 16f, y1 = b.y1() / 16f, z1 = b.z1() / 16f;
        float x2 = b.x2() / 16f, y2 = b.y2() / 16f, z2 = b.z2() / 16f;
        int l = b.glow() ? 0xF000F0 : light;
        int c = de.flutlup.novara.social.Tint.apply(b.color(), tint);
        // oben (y1 ist oben, da y nach unten zeigt)
        quad(vc, e, shade(c, 1.0f), l, 0, -1, 0, x1, y1, z1, x2, y1, z1, x2, y1, z2, x1, y1, z2);
        quad(vc, e, shade(c, 0.55f), l, 0, 1, 0, x1, y2, z2, x2, y2, z2, x2, y2, z1, x1, y2, z1);
        quad(vc, e, shade(c, 0.8f), l, 0, 0, -1, x1, y2, z1, x2, y2, z1, x2, y1, z1, x1, y1, z1);
        quad(vc, e, shade(c, 0.8f), l, 0, 0, 1, x2, y2, z2, x1, y2, z2, x1, y1, z2, x2, y1, z2);
        quad(vc, e, shade(c, 0.68f), l, -1, 0, 0, x1, y2, z2, x1, y2, z1, x1, y1, z1, x1, y1, z2);
        quad(vc, e, shade(c, 0.68f), l, 1, 0, 0, x2, y2, z1, x2, y2, z2, x2, y1, z2, x2, y1, z1);
    }

    private static void quad(VertexConsumer vc, MatrixStack.Entry e, int color, int light, float nx, float ny, float nz,
                             float ax, float ay, float az, float bx, float by, float bz,
                             float cx, float cy, float cz, float dx, float dy, float dz) {
        vert(vc, e, ax, ay, az, 0, 0, color, light, nx, ny, nz);
        vert(vc, e, bx, by, bz, 1, 0, color, light, nx, ny, nz);
        vert(vc, e, cx, cy, cz, 1, 1, color, light, nx, ny, nz);
        vert(vc, e, dx, dy, dz, 0, 1, color, light, nx, ny, nz);
    }

    private static void vert(VertexConsumer vc, MatrixStack.Entry e, float x, float y, float z, float u, float v,
                             int color, int light, float nx, float ny, float nz) {
        vc.vertex(e, x, y, z).color(color).texture(u, v).overlay(OverlayTexture.DEFAULT_UV).light(light).normal(e, nx, ny, nz);
    }

    private static int shade(int argb, float f) {
        int a = argb >>> 24;
        int r = (int) (((argb >> 16) & 0xFF) * f);
        int g = (int) (((argb >> 8) & 0xFF) * f);
        int bl = (int) ((argb & 0xFF) * f);
        return (a << 24) | (r << 16) | (g << 8) | bl;
    }
}
