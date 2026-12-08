package de.flutlup.novara.waypoint;

public class Waypoint {
    public String name;
    public int x, y, z;
    public String dimension;
    public String world;
    public int color;

    public Waypoint(String name, int x, int y, int z, String dimension, String world, int color) {
        this.name = name; this.x = x; this.y = y; this.z = z;
        this.dimension = dimension; this.world = world; this.color = color;
    }

    public double distanceSq(double px, double pz) {
        double dx = x + 0.5 - px, dz = z + 0.5 - pz;
        return dx * dx + dz * dz;
    }
}
