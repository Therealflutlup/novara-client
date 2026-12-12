package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.SliderSetting;
import de.flutlup.novara.waypoint.Waypoint;
import de.flutlup.novara.waypoint.WaypointManager;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.core.BlockPos;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.chunk.ChunkAccess;
import net.minecraft.world.level.levelgen.Heightmap;
import net.minecraft.world.level.material.MapColor;

public class MinimapHud extends HudElement {
    public final SliderSetting size = add(new SliderSetting("Kartengröße", 60, 160, 96, 4));
    public final SliderSetting zoom = add(new SliderSetting("Blöcke pro Punkt", 1, 4, 1, 1));
    public final BoolSetting players = add(new BoolSetting("Spieler anzeigen", true));
    public final BoolSetting waypoints = add(new BoolSetting("Wegpunkte anzeigen", true));

    private static final int CELL = 2;
    private int[] colors = new int[0];
    private int cells, centerX, centerZ, cachedZoom;
    private long lastUpdate;

    public MinimapHud() { super("Minimap", "Kleine Karte der Umgebung", 0.82, 0.01, true); }

    @Override
    protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        int s = size.getInt();
        width = s + 4;
        height = s + 14;
        ctx.fill(0, 0, width, s + 4, 0xFF101018);
        ctx.fill(1, 1, width - 1, s + 3, 0xFF2A2A3A);

        if (mc.player == null || mc.level == null) {
            ctx.text(mc.font, "Minimap", 6, s / 2, 0xFFAAAAAA, true);
            return;
        }

        int z = zoom.getInt();
        int n = s / CELL;
        long now = System.currentTimeMillis();
        BlockPos pp = mc.player.blockPosition();
        if (n != cells || z != cachedZoom || now - lastUpdate > 300) {
            rebuild(n, z, pp.getX(), pp.getZ());
            lastUpdate = now;
        }

        for (int i = 0; i < n; i++) {
            for (int j = 0; j < n; j++) {
                int c = colors[i * n + j];
                if (c == 0) continue;
                ctx.fill(2 + i * CELL, 2 + j * CELL, 2 + i * CELL + CELL, 2 + j * CELL + CELL, c);
            }
        }

        int mid = 2 + s / 2;
        double px = mc.player.getX(), pz = mc.player.getZ();

        if (waypoints.isOn()) {
            for (Waypoint w : WaypointManager.forCurrentWorld()) {
                int wx = mid + (int) ((w.x + 0.5 - px) / z * CELL);
                int wy = mid + (int) ((w.z + 0.5 - pz) / z * CELL);
                wx = Math.max(3, Math.min(s, wx));
                wy = Math.max(3, Math.min(s, wy));
                ctx.fill(wx - 2, wy - 2, wx + 2, wy + 2, 0xFF000000);
                ctx.fill(wx - 1, wy - 1, wx + 1, wy + 1, w.color);
            }
        }

        if (players.isOn()) {
            for (Player other : mc.level.players()) {
                if (other == mc.player) continue;
                int ox = mid + (int) ((other.getX() - px) / z * CELL);
                int oy = mid + (int) ((other.getZ() - pz) / z * CELL);
                if (ox < 3 || oy < 3 || ox > s || oy > s) continue;
                ctx.fill(ox - 1, oy - 1, ox + 2, oy + 2, 0xFFFF5555);
            }
        }

        // Spieler-Pfeil
        double yaw = Math.toRadians(mc.player.getYRot());
        double dx = -Math.sin(yaw), dz = Math.cos(yaw);
        for (int k = 0; k <= 5; k++) {
            int ax = mid + (int) Math.round(dx * k);
            int ay = mid + (int) Math.round(dz * k);
            ctx.fill(ax - 1, ay - 1, ax + 1, ay + 1, 0xFFFFFFFF);
        }
        ctx.fill(mid - 2, mid - 2, mid + 2, mid + 2, 0xFF000000);
        ctx.fill(mid - 1, mid - 1, mid + 1, mid + 1, 0xFFFFFFFF);

        ctx.text(mc.font, "N", mid - 2, 3, 0xFFFF5555, true);
        String coords = pp.getX() + ", " + pp.getY() + ", " + pp.getZ();
        ctx.text(mc.font, coords, (width - mc.font.width(coords)) / 2, s + 5, textColor.color(), true);
    }

    private void rebuild(int n, int z, int cx, int cz) {
        cells = n;
        cachedZoom = z;
        centerX = cx;
        centerZ = cz;
        if (colors.length != n * n) colors = new int[n * n];
        BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();
        int[] heights = new int[n * n];
        for (int i = 0; i < n; i++) {
            for (int j = 0; j < n; j++) {
                int bx = cx + (i - n / 2) * z;
                int bz = cz + (j - n / 2) * z;
                int idx = i * n + j;
                colors[idx] = 0;
                if (!mc.level.getChunkSource().hasChunk(bx >> 4, bz >> 4)) continue;
                ChunkAccess chunk = mc.level.getChunk(bx >> 4, bz >> 4);
                int y = chunk.getHeight(Heightmap.Types.WORLD_SURFACE, bx & 15, bz & 15);
                pos.set(bx, y, bz);
                BlockState state = mc.level.getBlockState(pos);
                int tries = 0;
                while (state.isAir() && tries++ < 6 && y > mc.level.getMinY()) {
                    y--;
                    pos.set(bx, y, bz);
                    state = mc.level.getBlockState(pos);
                }
                heights[idx] = y;
                MapColor mapColor = state.getMapColor(mc.level, pos);
                if (mapColor == null || mapColor == MapColor.NONE) continue;
                colors[idx] = mapColor.col;
            }
        }
        // Schattierung nach Hoehenunterschied
        for (int i = 0; i < n; i++) {
            for (int j = 0; j < n; j++) {
                int idx = i * n + j;
                int c = colors[idx];
                if (c == 0) continue;
                float f = 1f;
                if (j > 0 && colors[i * n + j - 1] != 0) {
                    int diff = heights[idx] - heights[i * n + j - 1];
                    f = diff > 0 ? 1.12f : diff < 0 ? 0.82f : 1f;
                }
                int r = Math.min(255, (int) (((c >> 16) & 0xFF) * f));
                int g = Math.min(255, (int) (((c >> 8) & 0xFF) * f));
                int b = Math.min(255, (int) ((c & 0xFF) * f));
                colors[idx] = 0xFF000000 | (r << 16) | (g << 8) | b;
            }
        }
    }
}
