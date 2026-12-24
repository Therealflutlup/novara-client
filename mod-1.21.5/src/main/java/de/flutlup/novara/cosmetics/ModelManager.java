package de.flutlup.novara.cosmetics;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import de.flutlup.novara.NovaraClient;
import net.minecraft.client.texture.NativeImage;
import net.minecraft.util.Identifier;

import java.io.ByteArrayInputStream;
import java.util.Base64;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/** 3D-Models (aus Blockbench, im Launcher umgerechnet) fuer Ruestungsstaender – laedt und zeichnet sie. */
public final class ModelManager {
    private ModelManager() {}

    /** quads: je 20 Werte (4 Ecken x,y,z,u,v in Blockbench-Pixeln), normals: je 3, tex: Texturnummer je Viereck. */
    public record Model(Identifier[] textures, int[] tex, float[] quads, float[] normals) {}

    private static final Map<String, Model> MODELS = new ConcurrentHashMap<>();
    private static final Set<String> LOADING = ConcurrentHashMap.newKeySet();
    private static final Map<String, Long> FAILED = new ConcurrentHashMap<>();

    public static Model get(String id) {
        if (id == null || !id.matches("[0-9a-f]{12}")) return null;
        Model m = MODELS.get(id);
        if (m != null) return m;
        Long f = FAILED.get(id);
        if (f != null && System.currentTimeMillis() - f < 60_000) return null;
        if (LOADING.add(id)) load(id);
        return null;
    }

    private static void load(String id) {
        BackendClient.get("/api/models/" + id, CosmeticsManager.token()).thenAccept(res -> {
            try {
                JsonArray tx = res.getAsJsonArray("textures");
                NativeImage[] imgs = new NativeImage[tx.size()];
                for (int i = 0; i < imgs.length; i++) {
                    String s = tx.get(i).getAsString();
                    byte[] png = Base64.getDecoder().decode(s.substring(s.indexOf(',') + 1));
                    imgs[i] = NativeImage.read(new ByteArrayInputStream(png));
                }
                JsonArray qs = res.getAsJsonArray("quads");
                int n = qs.size();
                int[] tex = new int[n];
                float[] quads = new float[n * 20], normals = new float[n * 3];
                for (int q = 0; q < n; q++) {
                    JsonObject o = qs.get(q).getAsJsonObject();
                    tex[q] = o.get("t").getAsInt();
                    JsonArray v = o.getAsJsonArray("v");
                    for (int k = 0; k < 20; k++) quads[q * 20 + k] = v.get(k).getAsFloat();
                    JsonArray nn = o.getAsJsonArray("n");
                    for (int k = 0; k < 3; k++) normals[q * 3 + k] = nn.get(k).getAsFloat();
                }
                net.minecraft.client.MinecraftClient.getInstance().execute(() -> {
                    Identifier[] ids = new Identifier[imgs.length];
                    for (int i = 0; i < imgs.length; i++) ids[i] = CosmeticsManager.registerImage("models/" + id + "_" + i, imgs[i]);
                    MODELS.put(id, new Model(ids, tex, quads, normals));
                    LOADING.remove(id);
                });
            } catch (Exception e) {
                NovaraClient.LOGGER.warn("[Granit] 3D-Model {} ging nicht: {}", id, e.toString());
                FAILED.put(id, System.currentTimeMillis());
                LOADING.remove(id);
            }
        }).exceptionally(e -> { FAILED.put(id, System.currentTimeMillis()); LOADING.remove(id); return null; });
    }

    /** Alle Vierecke einer Textur ausgeben (Koordinaten in Blockbench-Pixeln, UV 0..1). */
    public static void draw(Model m, int texture, SkinMesh.Emit e) {
        for (int q = 0; q < m.tex.length; q++) {
            if (m.tex[q] != texture) continue;
            float nx = m.normals[q * 3], ny = m.normals[q * 3 + 1], nz = m.normals[q * 3 + 2];
            int b = q * 20;
            for (int k = 0; k < 4; k++) {
                int o = b + k * 5;
                e.vertex(m.quads[o], m.quads[o + 1], m.quads[o + 2], m.quads[o + 3], m.quads[o + 4], nx, ny, nz);
            }
        }
    }

    /** Liste der eigenen Models (fuer die Auswahl am Ruestungsstaender). */
    public record Info(String id, String name) {}
    public static java.util.concurrent.CompletableFuture<java.util.List<Info>> mine() {
        return BackendClient.get("/api/models/mine", CosmeticsManager.token()).thenApply(res -> {
            java.util.List<Info> l = new java.util.ArrayList<>();
            if (res.has("models")) for (JsonElement el : res.getAsJsonArray("models")) {
                JsonObject o = el.getAsJsonObject();
                l.add(new Info(o.get("id").getAsString(), o.get("name").getAsString()));
            }
            return l;
        });
    }
}
