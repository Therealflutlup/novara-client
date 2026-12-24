package de.flutlup.novara.voice;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/** Wer gerade im Simple Voice Chat spricht (für die Granit-Anzeige). */
public final class GranitVoice {
    private GranitVoice() {}
    public static volatile boolean available;
    private static final Map<UUID, Long> TALK = new ConcurrentHashMap<>();
    private static final Map<UUID, Boolean> WHISPER = new ConcurrentHashMap<>();
    private static volatile long selfAt;
    public static final long HOLD_MS = 350;

    public static boolean installed() {
        try { return net.fabricmc.loader.api.FabricLoader.getInstance().isModLoaded("voicechat"); } catch (Throwable t) { return false; }
    }

    static boolean loud(short[] pcm) {
        if (pcm == null || pcm.length == 0) return false;
        long sum = 0;
        for (int i = 0; i < pcm.length; i += 4) sum += Math.abs(pcm[i]);
        return sum / Math.max(1, pcm.length / 4) > 180; // leises Rauschen ignorieren
    }
    static void heard(UUID id, boolean whisper) { if (id != null) { TALK.put(id, System.currentTimeMillis()); WHISPER.put(id, whisper); } }
    static void self() { selfAt = System.currentTimeMillis(); }

    public static boolean selfTalking() { return System.currentTimeMillis() - selfAt < HOLD_MS; }
    public static boolean talking(UUID id) { Long t = TALK.get(id); return t != null && System.currentTimeMillis() - t < HOLD_MS; }
    public static boolean whispering(UUID id) { return Boolean.TRUE.equals(WHISPER.get(id)); }

    /** Alle, die gerade sprechen (neueste zuerst). */
    public static List<UUID> speakers() {
        long now = System.currentTimeMillis();
        List<Map.Entry<UUID, Long>> list = new ArrayList<>();
        for (Map.Entry<UUID, Long> e : TALK.entrySet()) {
            if (now - e.getValue() < HOLD_MS) list.add(e);
            else if (now - e.getValue() > 60_000) { TALK.remove(e.getKey()); WHISPER.remove(e.getKey()); }
        }
        list.sort((a, b) -> Long.compare(b.getValue(), a.getValue()));
        List<UUID> out = new ArrayList<>();
        for (Map.Entry<UUID, Long> e : list) out.add(e.getKey());
        return out;
    }

    /** Öffnet das Menü von Simple Voice Chat. Gibt false zurück, wenn das nicht klappt. */
    public static boolean openMenu() {
        if (!installed()) return false;
        for (String cls : new String[]{"de.maxhenkel.voicechat.gui.VoiceChatScreen", "de.maxhenkel.voicechat.gui.VoiceChatSettingsScreen"}) {
            try {
                Object screen = Class.forName(cls).getDeclaredConstructor().newInstance();
                return VoiceScreens.show(screen);
            } catch (Throwable ignored) { /* naechste Klasse */ }
        }
        return false;
    }
}
