import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import net.minecraft.client.model.geom.LayerDefinitions;
import net.minecraft.client.model.geom.ModelLayerLocation;
import net.minecraft.client.model.geom.ModelLayers;
import net.minecraft.client.model.geom.ModelPart;
import net.minecraft.client.model.geom.builders.LayerDefinition;
import java.util.*;
import java.nio.file.*;

public class PetExport {
    static final class Cap implements VertexConsumer {
        final List<float[]> v = new ArrayList<>();
        float[] cur;
        public VertexConsumer addVertex(float x, float y, float z) { cur = new float[]{x, y, z, 0, 0, 0, 0, 0}; v.add(cur); return this; }
        public VertexConsumer setColor(int r, int g, int b, int a) { return this; }
        public VertexConsumer setColor(int c) { return this; }
        public VertexConsumer setUv(float u, float vv) { cur[3] = u; cur[4] = vv; return this; }
        public VertexConsumer setUv1(int a, int b) { return this; }
        public VertexConsumer setUv2(int a, int b) { return this; }
        public VertexConsumer setUv3(float a, float b) { return this; }
        public VertexConsumer setNormal(float x, float y, float z) { cur[5] = x; cur[6] = y; cur[7] = z; return this; }
        public VertexConsumer setLineWidth(float w) { return this; }
        @Override public void addVertex(float x, float y, float z, int color, float u, float vv, int overlay, int light, float nx, float ny, float nz) {
            v.add(new float[]{x, y, z, u, vv, nx, ny, nz});
        }
    }

    public static void main(String[] a) throws Exception {
        Map<ModelLayerLocation, LayerDefinition> roots = LayerDefinitions.createRoots();
        String[][] pets = {
            {"dog", "WOLF_BABY"}, {"cat", "CAT_BABY"}, {"fox", "FOX_BABY"}, {"parrot", "PARROT"}, {"axolotl", "AXOLOTL_BABY"},
            {"bee", "BEE"}, {"allay", "ALLAY"}, {"frog", "FROG"}, {"rabbit", "RABBIT_BABY"}, {"panda", "PANDA_BABY"},
            {"sheep", "SHEEP_BABY"}, {"sheep_wool", "SHEEP_BABY_WOOL"}, {"pig", "PIG_BABY"}, {"chicken", "CHICKEN_BABY"}, {"turtle", "TURTLE_BABY"},
            {"armadillo", "ARMADILLO_BABY"}, {"sniffer", "SNIFFER_BABY"}, {"ocelot", "OCELOT_BABY"}, {"mooshroom", "MOOSHROOM_BABY"},
            {"goat", "GOAT_BABY"}, {"camel", "CAMEL_BABY"}, {"strider", "STRIDER_BABY"}, {"snowgolem", "SNOW_GOLEM"}, {"bat", "BAT"},
            {"vex", "VEX"}, {"minigolem", "IRON_GOLEM"},
        };
        StringBuilder sb = new StringBuilder("{");
        boolean first = true;
        for (String[] p : pets) {
            ModelLayerLocation loc = (ModelLayerLocation) ModelLayers.class.getField(p[1]).get(null);
            LayerDefinition def = roots.get(loc);
            if (def == null) { System.err.println("fehlt: " + p[1]); continue; }
            ModelPart root = def.bakeRoot();
            Cap cap = new Cap();
            root.render(new PoseStack(), cap, 0xF000F0, 0);
            if (!first) sb.append(',');
            first = false;
            sb.append('"').append(p[0]).append("\":[");
            for (int i = 0; i < cap.v.size(); i++) {
                float[] q = cap.v.get(i);
                if (i > 0) sb.append(',');
                sb.append(String.format(Locale.ROOT, "%.4f,%.4f,%.4f,%.5f,%.5f", q[0], q[1], q[2], q[3], q[4]));
            }
            sb.append(']');
            System.err.println(p[0] + ": " + cap.v.size() / 4 + " Flaechen");
        }
        sb.append('}');
        Files.writeString(Path.of("pets.json"), sb.toString());
    }
}
