package de.flutlup.novara.plus;

import java.util.*;

/**
 * Granit+: Vogelperspektive wie in Minecraft Dungeons. Die Kamera schwebt ueber dem Spieler,
 * per Klick bekommt er Aufgaben (faellen, abbauen, angreifen, Haus bauen, hingehen) und erledigt sie selbst.
 * Versionsunabhaengig – alles Minecraft-Spezifische steckt in GPWorld.
 */
public final class Commander {
    private Commander() {}

    public enum Mode { CHOP, MINE, ATTACK, BUILD, WALK }

    // ---------- Zustand ----------
    private static boolean active = false;
    public static Mode mode = null; // nichts ausgewaehlt -> Klicks tun nichts
    public static String status = "";
    private static Task task = null;
    private static GPWorld W;

    // ---------- Kamera ----------
    public static float camYaw = 45f, camPitch = 55f;
    public static double dist = 16, panX = 0, panZ = 0;
    private static double fx, fy, fz;      // geglaettete Mitte
    public static double camX, camY, camZ;

    public static boolean active() { return active; }

    public static void start(GPWorld w) {
        W = w;
        active = true;
        panX = panZ = 0;
        fx = w.px(); fy = w.py(); fz = w.pz();
        mode = null;
        status = "";
        w.setCulling(false);
        updateCamera(1f);
    }

    public static void stop() {
        active = false;
        task = null;
        mode = null;
        if (W != null) { W.release(); W.stopMining(); W.setCulling(true); }
    }

    public static void cancelTask() {
        task = null;
        if (W != null) { W.release(); W.stopMining(); }
        status = "";
    }

    public static String taskName() { return task == null ? null : task.name(); }

    // ---------- Kamera ----------
    public static void updateCamera(float delta) {
        if (W == null) return;
        double tx = W.px() + panX, ty = W.py(), tz = W.pz() + panZ;
        double k = Math.min(1, 0.18 * Math.max(0.2, delta));
        fx += (tx - fx) * k; fy += (ty - fy) * k; fz += (tz - fz) * k;
        double[] f = forward();
        camX = fx - f[0] * dist; camY = fy + 1 - f[1] * dist; camZ = fz - f[2] * dist;
    }

    /** Blickrichtung der Kamera (Minecraft: yaw 0 = +Z). */
    public static double[] forward() {
        double yr = Math.toRadians(camYaw), pr = Math.toRadians(camPitch);
        return new double[]{-Math.sin(yr) * Math.cos(pr), -Math.sin(pr), Math.cos(yr) * Math.cos(pr)};
    }

    /** Bildschirmpunkt -> Strahl in die Welt. */
    public static double[] ray(double mx, double my, int w, int h) {
        double[] f = forward();
        double[] r = norm(new double[]{-f[2], 0, f[0]});
        double[] u = cross(r, f);
        double tanV = Math.tan(Math.toRadians(W.fov()) / 2);
        double nx = (2 * mx / w - 1) * tanV * ((double) w / h), ny = (1 - 2 * my / h) * tanV;
        return norm(new double[]{f[0] + r[0] * nx + u[0] * ny, f[1] + r[1] * nx + u[1] * ny, f[2] + r[2] * nx + u[2] * ny});
    }

    public static GPWorld.Hit pick(double mx, double my, int w, int h) {
        if (W == null) return GPWorld.Hit.NONE;
        double[] d = ray(mx, my, w, h);
        return W.pick(camX, camY, camZ, d[0], d[1], d[2], dist + 64);
    }

    public static void pan(double fwd, double side) {
        double yr = Math.toRadians(camYaw);
        double s = Math.max(0.3, dist / 24);
        panX += (-Math.sin(yr) * fwd - Math.cos(yr) * side) * s;
        panZ += (Math.cos(yr) * fwd - Math.sin(yr) * side) * s;
        double max = 48;
        panX = Math.max(-max, Math.min(max, panX)); panZ = Math.max(-max, Math.min(max, panZ));
    }

    // ---------- Klicks ----------
    public static void click(GPWorld.Hit hit) {
        if (W == null || hit == null || hit.kind() == 0 || mode == null) return;
        if (mode == Mode.ATTACK) { if (hit.kind() == 2) task = new Attack(hit.entity(), hit.name()); return; }
        if (hit.kind() != 1) return;
        int x = hit.x(), y = hit.y(), z = hit.z();
        switch (mode) {
            case CHOP -> { if (W.isLog(x, y, z)) task = new Chop(x, y, z); }
            case MINE -> { if (W.breakable(x, y, z)) task = new Mine(x, y, z); }
            case BUILD -> { if (W.solid(x, y, z)) task = new Build(x, y + 1, z); }
            case WALK -> { if (W.solid(x, y, z)) task = new Walk(x, y + 1, z); }
            default -> {}
        }
    }

    /** Werkzeug waehlen; nochmal druecken waehlt es wieder ab. */
    public static void select(Mode m) { mode = mode == m ? null : m; }

    /** Knopf ohne Ziel: naechsten Baum / Erz / Gegner suchen. */
    public static void nearest(Mode m) {
        if (W == null) return;
        int px = (int) Math.floor(W.px()), py = (int) Math.floor(W.py()), pz = (int) Math.floor(W.pz());
        if (m == Mode.ATTACK) {
            GPWorld.Ent best = null; double bd = 1e9;
            for (GPWorld.Ent e : W.entities(24)) if (e.hostile()) { double d = sq(e.x() - W.px(), e.y() - W.py(), e.z() - W.pz()); if (d < bd) { bd = d; best = e; } }
            if (best == null) { status = "Kein Monster in der Nähe"; return; }
            task = new Attack(best.id(), best.name());
            return;
        }
        int r = m == Mode.CHOP ? 24 : 12;
        int[] best = null; double bd = 1e9;
        for (int dx = -r; dx <= r; dx++) for (int dz = -r; dz <= r; dz++) for (int dy = -8; dy <= (m == Mode.CHOP ? 12 : 4); dy++) {
            int x = px + dx, y = py + dy, z = pz + dz;
            boolean ok = m == Mode.CHOP ? W.isLog(x, y, z) && !W.isLog(x, y - 1, z) : W.isOre(x, y, z);
            if (!ok) continue;
            double d = dx * dx + dz * dz + dy * dy * 2;
            if (d < bd) { bd = d; best = new int[]{x, y, z}; }
        }
        if (best == null) { status = m == Mode.CHOP ? "Kein Baum in der Nähe" : "Kein Erz in der Nähe zu sehen"; return; }
        task = m == Mode.CHOP ? new Chop(best[0], best[1], best[2]) : new Mine(best[0], best[1], best[2]);
    }

    public static void buildHere() {
        if (W == null) return;
        task = new Build((int) Math.floor(W.px()), (int) Math.floor(W.py() + 0.01), (int) Math.floor(W.pz()));
    }

    // ---------- Tick ----------
    public static void tick() {
        if (!active || W == null) return;
        if (!W.ready()) { stop(); return; }
        if (task == null) { W.release(); return; }
        try {
            if (!task.tick()) {
                if (task != null) status = task.doneText();
                task = null;
                W.release(); W.stopMining();
            }
        } catch (Exception e) {
            status = "Fehler: " + e.getMessage();
            task = null; W.release(); W.stopMining();
        }
    }

    // =====================================================================
    // Aufgaben
    // =====================================================================
    interface Task {
        boolean tick();
        String name();
        default String doneText() { return "Fertig"; }
    }

    // ---------- Laufen ueber einen Pfad ----------
    static final class Walker {
        List<int[]> path = null;
        int idx = 0, stuck = 0, repath = 0;
        double lastD = 1e9;
        boolean failed = false;

        void clear() { path = null; idx = 0; }

        /** Einen Schritt Richtung Ziel; true = angekommen. */
        boolean step(Goal goal, boolean dig) {
            if (goal.reached(W.px(), W.py(), W.pz())) { W.release(); clear(); return true; }
            if (path == null || ++repath > 200) {
                repath = 0;
                path = Path.find(goal, dig);
                idx = 0; stuck = 0; lastD = 1e9;
                if (path == null) { failed = true; W.release(); return false; }
            }
            if (idx >= path.size()) { clear(); return goal.reached(W.px(), W.py(), W.pz()); }
            int[] n = path.get(idx);
            // Bloecke im Weg abbauen (Kopf zuerst)
            for (int dy = 1; dy >= 0; dy--) {
                if (!W.passable(n[0], n[1] + dy, n[2])) {
                    if (!W.breakable(n[0], n[1] + dy, n[2])) { clear(); return false; }
                    W.move(false, false, false);
                    W.look(n[0] + 0.5, n[1] + dy + 0.5, n[2] + 0.5);
                    W.mine(n[0], n[1] + dy, n[2]);
                    return false;
                }
            }
            // ueber dem Kopf frei machen, wenn es nach oben geht
            int cx = (int) Math.floor(W.px()), cy = (int) Math.floor(W.py() + 0.01), cz = (int) Math.floor(W.pz());
            if (n[1] > cy && !W.passable(cx, cy + 2, cz) && W.breakable(cx, cy + 2, cz)) {
                W.move(false, false, false);
                W.look(cx + 0.5, cy + 2.5, cz + 0.5);
                W.mine(cx, cy + 2, cz);
                return false;
            }
            W.stopMining();
            double tx = n[0] + 0.5, tz = n[2] + 0.5;
            double dx = tx - W.px(), dz = tz - W.pz();
            double hd = Math.sqrt(dx * dx + dz * dz);
            if (hd < 0.3 && Math.abs(W.py() - n[1]) < 0.7) { idx++; stuck = 0; lastD = 1e9; return false; }
            W.look(tx, W.eyeY(), tz);
            boolean jump = n[1] > W.py() + 0.4 || (stuck > 10 && W.onGround());
            W.move(hd > 0.15, jump, hd > 3 && n[1] <= W.py() + 0.4);
            if (hd < lastD - 0.02) { lastD = hd; stuck = 0; } else if (++stuck > 50) { path = null; stuck = 0; }
            return false;
        }
    }

    interface Goal {
        boolean reached(double x, double y, double z);
        double h(int x, int y, int z);
    }

    /** Ziel: nah genug, um einen Block zu erreichen (abbauen/platzieren). */
    static Goal reachBlock(int bx, int by, int bz, double reach) {
        return new Goal() {
            public boolean reached(double x, double y, double z) {
                return sq(x - (bx + 0.5), y + 1.62 - (by + 0.5), z - (bz + 0.5)) <= reach * reach && W.onGround();
            }
            public double h(int x, int y, int z) { return Math.sqrt(sq(x + 0.5 - (bx + 0.5), y + 1.62 - (by + 0.5), z + 0.5 - (bz + 0.5))); }
        };
    }

    static Goal near(double tx, double ty, double tz, double r) {
        return new Goal() {
            public boolean reached(double x, double y, double z) { return sq(x - tx, (y - ty) * 0.5, z - tz) <= r * r; }
            public double h(int x, int y, int z) { return Math.sqrt(sq(x + 0.5 - tx, y - ty, z + 0.5 - tz)); }
        };
    }

    // ---------- A*-Wegsuche ----------
    static final class Path {
        record N(int x, int y, int z, double g, double f, N parent) {}

        static boolean standable(int x, int y, int z) {
            return W.passable(x, y, z) && W.passable(x, y + 1, z) && W.solid(x, y - 1, z) && !W.liquid(x, y, z);
        }

        static List<int[]> find(Goal goal, boolean dig) {
            int sx = (int) Math.floor(W.px()), sy = (int) Math.floor(W.py() + 0.01), sz = (int) Math.floor(W.pz());
            PriorityQueue<N> open = new PriorityQueue<>(Comparator.comparingDouble(N::f));
            Map<Long, Double> best = new HashMap<>();
            N start = new N(sx, sy, sz, 0, goal.h(sx, sy, sz), null);
            open.add(start);
            best.put(key(sx, sy, sz), 0.0);
            N bestEnd = start; double bestH = goal.h(sx, sy, sz);
            int budget = 6000;
            int[][] dirs = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
            while (!open.isEmpty() && budget-- > 0) {
                N c = open.poll();
                double hh = goal.h(c.x, c.y, c.z);
                if (hh < bestH) { bestH = hh; bestEnd = c; }
                if (goal.reached(c.x + 0.5, c.y, c.z + 0.5) && (c != start || true)) return build(c);
                for (int[] d : dirs) {
                    int nx = c.x + d[0], nz = c.z + d[1];
                    // gerade
                    if (standable(nx, c.y, nz)) add(open, best, goal, c, nx, c.y, nz, 1);
                    // hoch
                    else if (W.passable(c.x, c.y + 2, c.z) && standable(nx, c.y + 1, nz)) add(open, best, goal, c, nx, c.y + 1, nz, 2);
                    else {
                        // runter (bis 3)
                        boolean dropped = false;
                        if (W.passable(nx, c.y, nz) && W.passable(nx, c.y + 1, nz)) {
                            for (int k = 1; k <= 3; k++) {
                                if (standable(nx, c.y - k, nz)) { add(open, best, goal, c, nx, c.y - k, nz, 1 + k * 0.5); dropped = true; break; }
                                if (!W.passable(nx, c.y - k, nz)) break;
                            }
                        }
                        // graben
                        if (!dropped && dig && W.solid(nx, c.y - 1, nz) && !W.liquid(nx, c.y, nz) && !W.liquid(nx, c.y + 1, nz)) {
                            int cost = 0; boolean ok = true;
                            for (int dy = 0; dy <= 1; dy++) {
                                if (W.passable(nx, c.y + dy, nz)) continue;
                                if (!W.breakable(nx, c.y + dy, nz)) { ok = false; break; }
                                cost += 5;
                            }
                            if (ok && cost > 0 && !W.liquid(nx, c.y + 2, nz)) add(open, best, goal, c, nx, c.y, nz, 1 + cost);
                        }
                    }
                }
                // Treppe nach oben graben (raus aus Loechern)
                if (dig) for (int[] d : dirs) {
                    int nx = c.x + d[0], nz = c.z + d[1];
                    if (!W.solid(nx, c.y, nz) || W.liquid(nx, c.y + 1, nz) || W.liquid(nx, c.y + 2, nz) || W.liquid(c.x, c.y + 2, c.z)) continue;
                    int cost = 0; boolean ok = true;
                    for (int[] q : new int[][]{{nx, c.y + 1, nz}, {nx, c.y + 2, nz}, {c.x, c.y + 2, c.z}}) {
                        if (W.passable(q[0], q[1], q[2])) continue;
                        if (!W.breakable(q[0], q[1], q[2])) { ok = false; break; }
                        cost += 5;
                    }
                    if (ok && cost > 0) add(open, best, goal, c, nx, c.y + 1, nz, 2 + cost);
                }
                // senkrecht nach unten graben
                if (dig && W.breakable(c.x, c.y - 1, c.z) && W.solid(c.x, c.y - 2, c.z) && !W.liquid(c.x, c.y - 2, c.z)) {
                    add(open, best, goal, c, c.x, c.y - 1, c.z, 6);
                }
            }
            return bestEnd != start && bestH < goal.h(sx, sy, sz) - 1 ? build(bestEnd) : null;
        }

        static void add(PriorityQueue<N> open, Map<Long, Double> best, Goal goal, N c, int x, int y, int z, double cost) {
            double g = c.g + cost;
            long k = key(x, y, z);
            Double old = best.get(k);
            if (old != null && old <= g) return;
            best.put(k, g);
            open.add(new N(x, y, z, g, g + goal.h(x, y, z) * 1.2, c));
        }

        static List<int[]> build(N n) {
            LinkedList<int[]> out = new LinkedList<>();
            for (; n != null && n.parent != null; n = n.parent) out.addFirst(new int[]{n.x, n.y, n.z});
            return out;
        }

        static long key(int x, int y, int z) { return ((long) (x & 0x3FFFFFF) << 38) | ((long) (z & 0x3FFFFFF) << 12) | (y & 0xFFF); }
    }

    // ---------- Hingehen ----------
    static final class Walk implements Task {
        final int x, y, z; final Walker w = new Walker();
        Walk(int x, int y, int z) { this.x = x; this.y = y; this.z = z; status = "Gehe hin …"; }
        public boolean tick() {
            if (w.step(near(x + 0.5, y, z + 0.5, 1.0), false)) return false;
            if (w.failed) { status = "Da komme ich nicht hin"; task = null; return false; }
            return true;
        }
        public String name() { return "Hingehen"; }
        public String doneText() { return "Angekommen"; }
    }

    // ---------- Abbauen (Baum / Erz) ----------
    static abstract class Harvest implements Task {
        final List<int[]> blocks = new ArrayList<>();
        final Walker w = new Walker();
        int[] cur = null; int mineTicks = 0, collect = 0, done = 0, total;
        final boolean dig;
        Harvest(boolean dig) { this.dig = dig; }

        abstract boolean still(int[] b);

        public boolean tick() {
            blocks.removeIf(b -> !still(b));
            if (blocks.isEmpty()) return collectDrops();
            if (cur == null || !still(cur)) { cur = pickNext(); mineTicks = 0; W.stopMining(); }
            if (cur == null) return collectDrops();
            double reach = W.reach() - 0.3;
            if (sq(W.px() - (cur[0] + 0.5), W.eyeY() - (cur[1] + 0.5), W.pz() - (cur[2] + 0.5)) > reach * reach) {
                if (w.step(reachBlock(cur[0], cur[1], cur[2], reach), dig)) return true;
                if (w.failed) { blocks.remove(cur); cur = null; w.failed = false; w.clear(); }
                return true;
            }
            w.clear();
            W.move(false, false, false);
            W.look(cur[0] + 0.5, cur[1] + 0.5, cur[2] + 0.5);
            if (W.mine(cur[0], cur[1], cur[2])) { done++; cur = null; }
            else if (++mineTicks > 400) { blocks.remove(cur); cur = null; } // zu hart / geht nicht
            status = name() + " … " + done + "/" + total;
            return true;
        }

        int[] pickNext() {
            int[] best = null; double bd = 1e9;
            for (int[] b : blocks) {
                double d = sq(W.px() - (b[0] + 0.5), (W.eyeY() - (b[1] + 0.5)) * 1.5, W.pz() - (b[2] + 0.5)) + b[1] * 0.01;
                if (d < bd) { bd = d; best = b; }
            }
            return best;
        }

        /** Danach die herumliegenden Items einsammeln. */
        boolean collectDrops() {
            W.stopMining();
            if (++collect > 300) return false;
            GPWorld.Ent best = null; double bd = 1e9;
            for (GPWorld.Ent e : W.entities(10)) if (e.item()) { double d = sq(e.x() - W.px(), e.y() - W.py(), e.z() - W.pz()); if (d < bd) { bd = d; best = e; } }
            if (best == null) return false;
            status = "Sammle ein …";
            if (w.step(near(best.x(), best.y(), best.z(), 0.6), false)) w.clear();
            if (w.failed) return false;
            return true;
        }
    }

    static final class Chop extends Harvest {
        Chop(int x, int y, int z) {
            super(false);
            // ganzen Baum finden (zusammenhaengende Staemme, auch schraeg)
            ArrayDeque<int[]> q = new ArrayDeque<>();
            Set<Long> seen = new HashSet<>();
            q.add(new int[]{x, y, z});
            seen.add(Path.key(x, y, z));
            while (!q.isEmpty() && blocks.size() < 96) {
                int[] b = q.poll();
                blocks.add(b);
                for (int dx = -1; dx <= 1; dx++) for (int dy = -1; dy <= 1; dy++) for (int dz = -1; dz <= 1; dz++) {
                    int nx = b[0] + dx, ny = b[1] + dy, nz = b[2] + dz;
                    if (ny < y - 12 || !seen.add(Path.key(nx, ny, nz))) continue;
                    if (W.isLog(nx, ny, nz)) q.add(new int[]{nx, ny, nz});
                }
            }
            total = blocks.size();
            status = "Fälle Baum …";
        }
        boolean still(int[] b) { return W.isLog(b[0], b[1], b[2]); }
        public String name() { return "Baum fällen"; }
        public String doneText() { return "Baum gefällt (" + done + " Stämme)"; }
    }

    static final class Mine extends Harvest {
        final String id;
        Mine(int x, int y, int z) {
            super(true);
            id = W.blockId(x, y, z);
            boolean ore = W.isOre(x, y, z);
            ArrayDeque<int[]> q = new ArrayDeque<>();
            Set<Long> seen = new HashSet<>();
            q.add(new int[]{x, y, z});
            seen.add(Path.key(x, y, z));
            while (!q.isEmpty() && blocks.size() < (ore ? 32 : 1)) {
                int[] b = q.poll();
                blocks.add(b);
                if (!ore) break;
                for (int[] d : new int[][]{{1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}}) {
                    int nx = b[0] + d[0], ny = b[1] + d[1], nz = b[2] + d[2];
                    if (seen.add(Path.key(nx, ny, nz)) && id.equals(W.blockId(nx, ny, nz))) q.add(new int[]{nx, ny, nz});
                }
            }
            total = blocks.size();
            status = (ore ? "Baue Erz ab" : "Baue ab") + " …";
        }
        boolean still(int[] b) { return id.equals(W.blockId(b[0], b[1], b[2])); }
        public String name() { return "Abbauen"; }
        public String doneText() { return "Abgebaut (" + done + ")"; }
    }

    // ---------- Angreifen ----------
    static final class Attack implements Task {
        final int id; final String who; final Walker w = new Walker(); int t = 0, hits = 0;
        Attack(int id, String who) { this.id = id; this.who = who; status = "Greife " + who + " an …"; }
        public boolean tick() {
            GPWorld.Ent e = W.entity(id);
            if (e == null) return false;
            if (++t > 20 * 120) return false;
            double d = Math.sqrt(sq(e.x() - W.px(), e.y() - W.py(), e.z() - W.pz()));
            if (d > 2.8) {
                if (t % 15 == 0) w.clear();
                w.step(near(e.x(), e.y(), e.z(), 2.2), false);
                if (w.failed) { w.failed = false; w.clear(); W.look(e.x(), e.y() + e.h() * 0.6, e.z()); W.move(true, false, true); }
                return true;
            }
            w.clear();
            W.look(e.x(), e.y() + e.h() * 0.6, e.z());
            W.move(d > 2.0, false, false);
            if (W.attackReady()) { W.attack(id); hits++; }
            status = "Kämpfe gegen " + who + " (" + hits + " Treffer)";
            return true;
        }
        public String name() { return "Angreifen"; }
        public String doneText() { return who + " besiegt"; }
    }

    // ---------- Starterhaus 5x5 ----------
    static final class Build implements Task {
        final int ox, oy, oz;
        final List<int[]> plan = new ArrayList<>();
        final Walker w = new Walker();
        int phase = 0, placed = 0, fails = 0, cooldown = 0, total;
        Build(int x, int y, int z) {
            ox = x; oy = y; oz = z;
            // Tuer zur Seite, auf der der Spieler steht
            double ddx = W.px() - (x + 0.5), ddz = W.pz() - (z + 0.5);
            int doorX = 0, doorZ = 0;
            if (Math.abs(ddx) > Math.abs(ddz)) doorX = ddx > 0 ? 2 : -2; else doorZ = ddz >= 0 ? 2 : -2;
            for (int dy = 0; dy <= 2; dy++)
                for (int dx = -2; dx <= 2; dx++) for (int dz = -2; dz <= 2; dz++) {
                    if (Math.abs(dx) != 2 && Math.abs(dz) != 2) continue;
                    boolean door = dy <= 1 && ((doorX != 0 && dx == doorX && dz == 0) || (doorZ != 0 && dz == doorZ && dx == 0));
                    boolean window = dy == 1 && !door && ((dx == 0 && Math.abs(dz) == 2) || (dz == 0 && Math.abs(dx) == 2));
                    if (!door && !window) plan.add(new int[]{x + dx, y + dy, z + dz});
                }
            // Dach von aussen nach innen
            List<int[]> roof = new ArrayList<>();
            for (int dx = -2; dx <= 2; dx++) for (int dz = -2; dz <= 2; dz++) roof.add(new int[]{x + dx, y + 3, z + dz, Math.max(Math.abs(dx), Math.abs(dz))});
            roof.sort((a, b) -> b[3] - a[3]);
            for (int[] r : roof) plan.add(new int[]{r[0], r[1], r[2]});
            total = plan.size();
            status = "Baue Haus …";
        }
        public boolean tick() {
            if (W.buildBlocks() <= 0) { status = "Keine Blöcke mehr in der Hotbar (Holz, Bretter, Stein …)"; task = null; return false; }
            if (phase == 0) { // in die Mitte stellen
                if (w.step(near(ox + 0.5, oy, oz + 0.5, 0.5), true)) { phase = 1; W.release(); }
                else if (w.failed) { status = "Hier kann ich nicht bauen"; task = null; return false; }
                return true;
            }
            W.move(false, false, false);
            if (cooldown-- > 0) return true;
            plan.removeIf(p -> W.solid(p[0], p[1], p[2]));
            if (plan.isEmpty()) return false;
            double reach = W.reach() - 0.2;
            boolean any = false;
            for (int[] p : plan) {
                if (sq(W.px() - (p[0] + 0.5), W.eyeY() - (p[1] + 0.5), W.pz() - (p[2] + 0.5)) > reach * reach) continue;
                W.look(p[0] + 0.5, p[1] + 0.5, p[2] + 0.5);
                if (W.place(p[0], p[1], p[2])) { placed++; any = true; cooldown = 3; break; }
            }
            if (!any && ++fails > 40) { status = "Ein paar Blöcke kann ich nicht setzen – Haus fast fertig"; task = null; return false; }
            if (any) fails = 0;
            status = "Baue Haus … " + (total - plan.size()) + "/" + total;
            return true;
        }
        public String name() { return "Haus bauen"; }
        public String doneText() { return "Haus fertig!"; }
    }

    // ---------- Hilfen ----------
    static double sq(double a, double b, double c) { return a * a + b * b + c * c; }
    static double[] norm(double[] v) { double l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); return l == 0 ? v : new double[]{v[0] / l, v[1] / l, v[2] / l}; }
    static double[] cross(double[] a, double[] b) { return new double[]{a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]}; }
}
