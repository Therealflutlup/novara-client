package de.flutlup.novara.plus;

import java.util.List;

/** Alles, was Granit+ von Minecraft braucht – je Minecraft-Version einmal umgesetzt (GPAdapter). */
public interface GPWorld {
    record Ent(int id, String name, double x, double y, double z, double h, boolean hostile, boolean player, boolean item) {}
    record Hit(int kind, int x, int y, int z, int entity, String name, double hx, double hy, double hz) {
        public static final Hit NONE = new Hit(0, 0, 0, 0, -1, "", 0, 0, 0);
    }

    boolean ready();
    boolean allowed();

    boolean solid(int x, int y, int z);
    boolean passable(int x, int y, int z);
    boolean liquid(int x, int y, int z);
    boolean breakable(int x, int y, int z);
    boolean replaceable(int x, int y, int z);
    String blockId(int x, int y, int z);
    String blockName(int x, int y, int z);
    boolean isLog(int x, int y, int z);
    boolean isOre(int x, int y, int z);

    double px(); double py(); double pz(); double eyeY();
    boolean onGround();
    void look(double x, double y, double z);
    void move(boolean forward, boolean jump, boolean sprint);
    void release();

    boolean mine(int x, int y, int z);
    void stopMining();
    boolean place(int x, int y, int z);
    int buildBlocks();
    double reach();

    List<Ent> entities(double range);
    Ent entity(int id);
    boolean attackReady();
    void attack(int id);

    Hit pick(double ox, double oy, double oz, double dx, double dy, double dz, double range);
    float fov();
    boolean keyDown(int glfwKey);
    void say(String text);
    void setCulling(boolean on);
}
