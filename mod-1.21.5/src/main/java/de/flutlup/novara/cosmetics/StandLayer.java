package de.flutlup.novara.cosmetics;

import java.util.List;
import net.minecraft.client.render.VertexConsumerProvider;
import net.minecraft.client.model.ModelPart;
import net.minecraft.client.render.OverlayTexture;
import net.minecraft.client.render.RenderLayer;
import net.minecraft.client.render.VertexConsumer;
import net.minecraft.client.render.entity.feature.FeatureRenderer;
import net.minecraft.client.render.entity.feature.FeatureRendererContext;
import net.minecraft.client.render.entity.model.ArmorStandArmorEntityModel;
import net.minecraft.client.render.entity.state.ArmorStandEntityRenderState;
import net.minecraft.client.util.DefaultSkinHelper;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.util.Identifier;
import net.minecraft.util.math.RotationAxis;

/** Zeichnet eingerichtete Rüstungsständer als Spieler mit Skin, Cape, Hut und Flügeln. */
public class StandLayer extends FeatureRenderer<ArmorStandEntityRenderState, ArmorStandArmorEntityModel> {
    public StandLayer(FeatureRendererContext<ArmorStandEntityRenderState, ArmorStandArmorEntityModel> parent) { super(parent); }

    @Override
    public void render(MatrixStack m, VertexConsumerProvider q, int light, ArmorStandEntityRenderState state, float limbAngle, float limbDistance) {
        java.util.UUID uuid = ((StandStateAccess) state).novara$standUuid();
        StandManager.Stand s = StandManager.get(uuid);
        if (s == null) return;
        if (s.model != null) {
            ModelManager.Model md = ModelManager.get(s.model);
            if (md != null) { drawModel(m, q, light, s, md); return; }
        }
        Identifier skin = CosmeticsManager.getSkinTexture(s.skin);
        if (skin == null) skin = DefaultSkinHelper.getTexture();
        ArmorStandArmorEntityModel model = getContextModel();
        ModelPart[] parts = {model.head, model.body, model.leftArm, model.rightArm, model.leftLeg, model.rightLeg};
        RenderLayer rt = RenderLayer.getEntityTranslucent(skin);
        for (int i = 0; i < parts.length; i++) {
            final int part = i;
            m.push();
            parts[i].applyTransform(m);
            { VertexConsumer vc = q.getBuffer(rt); MatrixStack.Entry entry = m.peek(); SkinMesh.part(emit(vc, entry, light), part, s.slim); }
            m.pop();
        }
        if (s.cape != null) {
            Identifier cape = CosmeticsManager.getCapeTexture(s.cape);
            if (cape != null) {
                m.push();
                model.body.applyTransform(m);
                m.translate(0, 0, 2f / 16f);
                m.multiply(RotationAxis.POSITIVE_X.rotationDegrees(8f));
                m.multiply(RotationAxis.POSITIVE_Y.rotationDegrees(180f));
                { VertexConsumer vc = q.getBuffer(RenderLayer.getEntityTranslucent(cape)); MatrixStack.Entry entry = m.peek(); SkinMesh.cape(emit(vc, entry, light)); }
                m.pop();
            }
        }
        RenderLayer white = RenderLayer.getEntityTranslucent(CosmeticFeatureRenderer.WHITE);
        List<CosmeticRegistry.Box> hat = s.hat == null ? null : CosmeticRegistry.HATS.get(s.hat);
        if (hat != null) {
            m.push();
            model.head.applyTransform(m);
            { VertexConsumer vc = q.getBuffer(white); MatrixStack.Entry entry = m.peek(); { for (CosmeticRegistry.Box b : hat) CosmeticFeatureRenderer.box(vc, m, b, light, -1); }; }
            m.pop();
        }
        List<CosmeticRegistry.Box> wings = s.wings == null ? null : CosmeticRegistry.WINGS.get(s.wings);
        if (wings != null) {
            float t = (System.currentTimeMillis() % 1_000_000L) / 50f * 0.06f + (uuid.hashCode() & 1023);
            float flap = 22f + (float) Math.sin(t) * 6f;
            for (int side = -1; side <= 1; side += 2) {
                final int sd = side;
                m.push();
                model.body.applyTransform(m);
                m.translate(side * 1.5f / 16f, 2.5f / 16f, 2.6f / 16f);
                m.multiply(RotationAxis.POSITIVE_Y.rotationDegrees(side * -flap));
                m.multiply(RotationAxis.POSITIVE_Z.rotationDegrees(side * 12f));
                { VertexConsumer vc = q.getBuffer(white); MatrixStack.Entry entry = m.peek(); { for (CosmeticRegistry.Box b : wings) { CosmeticRegistry.Box mb = sd > 0 ? b : new CosmeticRegistry.Box(-b.x2(), b.y1(), b.z1(), -b.x1(), b.y2(), b.z2(), b.color(), b.glow()); CosmeticFeatureRenderer.box(vc, m, mb, light, -1); } }; }
                m.pop();
            }
        }
    }

    /** 3D-Model (Blockbench-Pixel, Mitte = 8/8) auf den Staender stellen. */
    private static void drawModel(MatrixStack m, VertexConsumerProvider q, int light, StandManager.Stand s, ModelManager.Model md) {
        m.push();
        m.translate(0, 1.501f, 0);
        float k = s.modelScale / 16f;
        m.scale(-k, -k, k);
        m.multiply(RotationAxis.POSITIVE_Y.rotationDegrees(s.modelRot));
        m.translate(-8f, s.modelY, -8f);
        for (int t = 0; t < md.textures().length; t++) {
            VertexConsumer vc = q.getBuffer(RenderLayer.getEntityTranslucent(md.textures()[t]));
            ModelManager.draw(md, t, emit(vc, m.peek(), light));
        }
        m.pop();
    }

    private static SkinMesh.Emit emit(VertexConsumer vc, MatrixStack.Entry entry, int light) {
        return (x, y, z, u, v, nx, ny, nz) -> vc.vertex(entry, x, y, z).color(0xFFFFFFFF).texture(u, v)
                .overlay(OverlayTexture.DEFAULT_UV).light(light).normal(entry, nx, ny, nz);
    }
}
