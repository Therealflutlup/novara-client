package de.flutlup.novara.gui;

import net.minecraft.block.Blocks;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Direction;
import net.minecraft.util.math.Vec3d;
import net.minecraft.world.World;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

// Erkennt eine zusammenhaengende, rechteckige Black-Concrete-Flaeche als "Bildschirm".
// facing = die angeklickte Seite (auf dieser Flaeche wird gerendert).
// Gespeichert wird die Bounding-Box der Flaeche (in der facing-Ebene ist min==max entlang der facing-Achse).
public final class WebPanel {
    public final int minX, minY, minZ, maxX, maxY, maxZ;
    public final Direction facing;
    public final int w; // Breite in Bloecken (erste In-Ebene-Achse)
    public final int h; // Hoehe in Bloecken (zweite In-Ebene-Achse)

    private static final int MAX = 32;
    private static final double OUT = 0.02; // leichte Verschiebung nach aussen gegen Z-Fighting

    private WebPanel(int minX, int minY, int minZ, int maxX, int maxY, int maxZ, Direction facing, int w, int h) {
        this.minX = minX; this.minY = minY; this.minZ = minZ;
        this.maxX = maxX; this.maxY = maxY; this.maxZ = maxZ;
        this.facing = facing; this.w = w; this.h = h;
    }

    // Stabiler Schluessel: gleiche Ebene + Blickrichtung => gleicher Bildschirm.
    public String key() {
        int plane = switch (facing.getAxis()) { case X -> minX; case Y -> minY; case Z -> minZ; };
        return facing.getId() + "@" + plane + ":" + minX + "," + minY + "," + minZ + "/" + maxX + "," + maxY + "," + maxZ;
    }

    public int texWidth() { return Math.min(2048, Math.max(256, w * 160)); }
    public int texHeight() { return Math.min(2048, Math.max(160, h * 160)); }

    // Mittelpunkt der Flaeche (fuer Entfernungspruefung / Blickerkennung)
    public Vec3d center() {
        Vec3d[] c = corners();
        return c[0].add(c[2]).multiply(0.5);
    }

    // Normale der Flaeche (nach aussen)
    public Vec3d normal() {
        return new Vec3d(facing.getOffsetX(), facing.getOffsetY(), facing.getOffsetZ());
    }

    // Vier Weltkoordinaten-Ecken in Reihenfolge TL, BL, BR, TR (aus Sicht eines Betrachters von vorne),
    // passend zu UV (0,0),(0,1),(1,1),(1,0). Orientierung ggf. per FLIP justierbar.
    public Vec3d[] corners() {
        double pStart, pEnd; // In-Ebene-Achse 1 (Breite)
        double qStart, qEnd; // In-Ebene-Achse 2 (Hoehe)
        double plane;
        Vec3d tl, bl, br, tr;

        switch (facing) {
            case NORTH -> { // -Z, Ebene z = minZ; Breite entlang X, Hoehe entlang Y
                plane = minZ - OUT;
                // Betrachter steht im Norden (kleineres z) und schaut nach Sueden: rechts = +X? Wir mappen X aufsteigend -> u aufsteigend.
                tl = new Vec3d(maxX + 1, maxY + 1, plane);
                bl = new Vec3d(maxX + 1, minY,     plane);
                br = new Vec3d(minX,     minY,     plane);
                tr = new Vec3d(minX,     maxY + 1, plane);
            }
            case SOUTH -> { // +Z, Ebene z = maxZ+1
                plane = maxZ + 1 + OUT;
                tl = new Vec3d(minX,     maxY + 1, plane);
                bl = new Vec3d(minX,     minY,     plane);
                br = new Vec3d(maxX + 1, minY,     plane);
                tr = new Vec3d(maxX + 1, maxY + 1, plane);
            }
            case WEST -> { // -X, Ebene x = minX; Breite entlang Z, Hoehe entlang Y
                plane = minX - OUT;
                tl = new Vec3d(plane, maxY + 1, minZ);
                bl = new Vec3d(plane, minY,     minZ);
                br = new Vec3d(plane, minY,     maxZ + 1);
                tr = new Vec3d(plane, maxY + 1, maxZ + 1);
            }
            case EAST -> { // +X, Ebene x = maxX+1
                plane = maxX + 1 + OUT;
                tl = new Vec3d(plane, maxY + 1, maxZ + 1);
                bl = new Vec3d(plane, minY,     maxZ + 1);
                br = new Vec3d(plane, minY,     minZ);
                tr = new Vec3d(plane, maxY + 1, minZ);
            }
            case UP -> { // +Y, Ebene y = maxY+1; flach, Breite entlang X, Hoehe entlang Z
                plane = maxY + 1 + OUT;
                tl = new Vec3d(minX,     plane, minZ);
                bl = new Vec3d(minX,     plane, maxZ + 1);
                br = new Vec3d(maxX + 1, plane, maxZ + 1);
                tr = new Vec3d(maxX + 1, plane, minZ);
            }
            default -> { // DOWN, -Y, Ebene y = minY
                plane = minY - OUT;
                tl = new Vec3d(minX,     plane, maxZ + 1);
                bl = new Vec3d(minX,     plane, minZ);
                br = new Vec3d(maxX + 1, plane, minZ);
                tr = new Vec3d(maxX + 1, plane, maxZ + 1);
            }
        }
        return new Vec3d[] { tl, bl, br, tr };
    }

    // Sucht die groesste zusammenhaengende Black-Concrete-Flaeche in der facing-Ebene,
    // deren facing-Seite frei (Luft) ist. Rendert spaeter ueber die Bounding-Box.
    public static WebPanel detect(World world, BlockPos start, Direction facing) {
        if (world.getBlockState(start).getBlock() != Blocks.BLACK_CONCRETE) return null;
        if (!exposed(world, start, facing)) return null;
        Direction.Axis axis = facing.getAxis();

        List<Direction> inPlane = new ArrayList<>();
        for (Direction d : Direction.values()) if (d.getAxis() != axis) inPlane.add(d);

        Set<BlockPos> seen = new HashSet<>();
        ArrayDeque<BlockPos> queue = new ArrayDeque<>();
        BlockPos s = start.toImmutable();
        queue.add(s); seen.add(s);

        int minX = start.getX(), maxX = start.getX();
        int minY = start.getY(), maxY = start.getY();
        int minZ = start.getZ(), maxZ = start.getZ();

        while (!queue.isEmpty() && seen.size() <= MAX * MAX) {
            BlockPos p = queue.poll();
            minX = Math.min(minX, p.getX()); maxX = Math.max(maxX, p.getX());
            minY = Math.min(minY, p.getY()); maxY = Math.max(maxY, p.getY());
            minZ = Math.min(minZ, p.getZ()); maxZ = Math.max(maxZ, p.getZ());
            for (Direction d : inPlane) {
                BlockPos n = p.offset(d);
                if (seen.contains(n)) continue;
                if (world.getBlockState(n).getBlock() != Blocks.BLACK_CONCRETE) continue;
                if (!exposed(world, n, facing)) continue;
                seen.add(n.toImmutable());
                queue.add(n.toImmutable());
            }
        }

        int w, h;
        switch (axis) {
            case X -> { w = (maxZ - minZ) + 1; h = (maxY - minY) + 1; }
            case Y -> { w = (maxX - minX) + 1; h = (maxZ - minZ) + 1; }
            default -> { w = (maxX - minX) + 1; h = (maxY - minY) + 1; }
        }
        w = Math.min(MAX, Math.max(1, w));
        h = Math.min(MAX, Math.max(1, h));
        return new WebPanel(minX, minY, minZ, maxX, maxY, maxZ, facing, w, h);
    }

    private static boolean exposed(World world, BlockPos p, Direction facing) {
        return world.getBlockState(p.offset(facing)).isAir();
    }
}
