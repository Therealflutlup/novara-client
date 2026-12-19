package de.flutlup.novara.cosmetics;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import com.mojang.math.Axis;
import java.util.List;
import net.minecraft.client.model.geom.ModelPart;
import net.minecraft.client.model.object.armorstand.ArmorStandArmorModel;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.client.renderer.entity.RenderLayerParent;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import net.minecraft.client.renderer.entity.state.ArmorStandRenderState;
import net.minecraft.client.renderer.rendertype.RenderType;
import net.minecraft.client.renderer.rendertype.RenderTypes;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.client.resources.DefaultPlayerSkin;
import net.minecraft.resources.Identifier;

/** Zeichnet eingerichtete Rüstungsständer als Spieler mit Skin, Cape, Hut und Flügeln. */
public class StandLayer extends RenderLayer<ArmorStandRenderState, ArmorStandArmorModel> {
    public StandLayer(RenderLayerParent<ArmorStandRenderState, ArmorStandArmorModel> parent) { super(parent); }

    @Override
    public void submit(PoseStack m, SubmitNodeCollector q, int light, ArmorStandRenderState state, float limbAngle, float limbDistance) {
        java.util.UUID uuid = ((StandStateAccess) state).novara$standUuid();
        StandManager.Stand s = StandManager.get(uuid);
        if (s == null) return;
        if (s.model != null) {
            ModelManager.Model md = ModelManager.get(s.model);
            if (md != null) { drawModel(m, q, light, s, md); return; }
        }
        Identifier skin = CosmeticsManager.getSkinTexture(s.skin);
        if (skin == null) skin = DefaultPlayerSkin.getDefaultTexture();
        ArmorStandArmorModel model = getParentModel();
        ModelPart[] parts = {model.head, model.body, model.leftArm, model.rightArm, model.leftLeg, model.rightLeg};
        RenderType rt = RenderTypes.entityTranslucent(skin);
        for (int i = 0; i < parts.length; i++) {
            final int part = i;
            m.pushPose();
            parts[i].translateAndRotate(m);
            q.submitCustomGeometry(m, rt, (entry, vc) -> SkinMesh.part(emit(vc, entry, light), part, s.slim));
            m.popPose();
        }
        if (s.cape != null) {
            Identifier cape = CosmeticsManager.getCapeTexture(s.cape);
            if (cape != null) {
                m.pushPose();
                model.body.translateAndRotate(m);
                m.translate(0, 0, 2f / 16f);
                m.rotateDegrees(Axis.XP, 8f);
                m.rotateDegrees(Axis.YP, 180f);
                q.submitCustomGeometry(m, RenderTypes.entityTranslucent(cape), (entry, vc) -> SkinMesh.cape(emit(vc, entry, light)));
                m.popPose();
            }
        }
        RenderType white = RenderTypes.entityTranslucent(CosmeticFeatureRenderer.WHITE);
        List<CosmeticRegistry.Box> hat = s.hat == null ? null : CosmeticRegistry.HATS.get(s.hat);
        if (hat != null) {
            m.pushPose();
            model.head.translateAndRotate(m);
            q.submitCustomGeometry(m, white, (entry, vc) -> { for (CosmeticRegistry.Box b : hat) CosmeticFeatureRenderer.box(vc, entry, b, light, -1); });
            m.popPose();
        }
        List<CosmeticRegistry.Box> wings = s.wings == null ? null : CosmeticRegistry.WINGS.get(s.wings);
        if (wings != null) {
            float t = (System.currentTimeMillis() % 1_000_000L) / 50f * 0.06f + (uuid.hashCode() & 1023);
            float flap = 22f + (float) Math.sin(t) * 6f;
            for (int side = -1; side <= 1; side += 2) {
                final int sd = side;
                m.pushPose();
                model.body.translateAndRotate(m);
                m.translate(side * 1.5f / 16f, 2.5f / 16f, 2.6f / 16f);
                m.rotateDegrees(Axis.YP, side * -flap);
                m.rotateDegrees(Axis.ZP, side * 12f);
                q.submitCustomGeometry(m, white, (entry, vc) -> {
                    for (CosmeticRegistry.Box b : wings) {
                        CosmeticRegistry.Box mb = sd > 0 ? b : new CosmeticRegistry.Box(-b.x2(), b.y1(), b.z1(), -b.x1(), b.y2(), b.z2(), b.color(), b.glow());
                        CosmeticFeatureRenderer.box(vc, entry, mb, light, -1);
                    }
                });
                m.popPose();
            }
        }
    }


    /** 3D-Model (Blockbench-Pixel, Mitte = 8/8) auf den Staender stellen. */
    private static void drawModel(PoseStack m, SubmitNodeCollector q, int light, StandManager.Stand s, ModelManager.Model md) {
        m.pushPose();
        m.translate(0, 1.501f, 0);
        float k = s.modelScale / 16f;
        m.scale(-k, -k, k);
        m.rotateDegrees(Axis.YP, s.modelRot);
        m.translate(-8f, s.modelY, -8f);
        for (int t = 0; t < md.textures().length; t++) {
            final int ti = t;
            q.submitCustomGeometry(m, RenderTypes.entityTranslucent(md.textures()[t]), (entry, vc) -> ModelManager.draw(md, ti, emit(vc, entry, light)));
        }
        m.popPose();
    }

    private static SkinMesh.Emit emit(VertexConsumer vc, PoseStack.Pose entry, int light) {
        return (x, y, z, u, v, nx, ny, nz) -> vc.addVertex(entry, x, y, z).setColor(0xFFFFFFFF).setUv(u, v)
                .setOverlay(OverlayTexture.NO_OVERLAY).setLight(light).setNormal(entry, nx, ny, nz);
    }
}
