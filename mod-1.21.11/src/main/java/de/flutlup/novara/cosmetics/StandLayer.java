package de.flutlup.novara.cosmetics;

import java.util.List;
import net.minecraft.client.render.command.OrderedRenderCommandQueue;
import net.minecraft.client.render.RenderLayers;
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
    public void render(MatrixStack m, OrderedRenderCommandQueue q, int light, ArmorStandEntityRenderState state, float limbAngle, float limbDistance) {
        java.util.UUID uuid = ((StandStateAccess) state).novara$standUuid();
        StandManager.Stand s = StandManager.get(uuid);
        if (s == null) return;
        Identifier skin = CosmeticsManager.getSkinTexture(s.skin);
        if (skin == null) skin = DefaultSkinHelper.getTexture();
        ArmorStandArmorEntityModel model = getContextModel();
        ModelPart[] parts = {model.head, model.body, model.leftArm, model.rightArm, model.leftLeg, model.rightLeg};
        RenderLayer rt = RenderLayers.entityTranslucent(skin);
        for (int i = 0; i < parts.length; i++) {
            final int part = i;
            m.push();
            parts[i].applyTransform(m);
            q.submitCustom(m, rt, (entry, vc) -> SkinMesh.part(emit(vc, entry, light), part, s.slim));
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
                q.submitCustom(m, RenderLayers.entityTranslucent(cape), (entry, vc) -> SkinMesh.cape(emit(vc, entry, light)));
                m.pop();
            }
        }
        RenderLayer white = RenderLayers.entityTranslucent(CosmeticFeatureRenderer.WHITE);
        List<CosmeticRegistry.Box> hat = s.hat == null ? null : CosmeticRegistry.HATS.get(s.hat);
        if (hat != null) {
            m.push();
            model.head.applyTransform(m);
            q.submitCustom(m, white, (entry, vc) -> { for (CosmeticRegistry.Box b : hat) CosmeticFeatureRenderer.box(vc, entry, b, light, -1); });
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
                q.submitCustom(m, white, (entry, vc) -> { for (CosmeticRegistry.Box b : wings) { CosmeticRegistry.Box mb = sd > 0 ? b : new CosmeticRegistry.Box(-b.x2(), b.y1(), b.z1(), -b.x1(), b.y2(), b.z2(), b.color(), b.glow()); CosmeticFeatureRenderer.box(vc, entry, mb, light, -1); } });
                m.pop();
            }
        }
    }

    private static SkinMesh.Emit emit(VertexConsumer vc, MatrixStack.Entry entry, int light) {
        return (x, y, z, u, v, nx, ny, nz) -> vc.vertex(entry, x, y, z).color(0xFFFFFFFF).texture(u, v)
                .overlay(OverlayTexture.DEFAULT_UV).light(light).normal(entry, nx, ny, nz);
    }
}
