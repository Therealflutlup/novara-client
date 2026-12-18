package de.maxhenkel.voicechat.api;

import de.maxhenkel.voicechat.api.events.EventRegistration;

/** Nur zum Kompilieren – die echte Schnittstelle kommt aus Simple Voice Chat (wird nicht mitgepackt). */
public interface VoicechatPlugin {
    String getPluginId();
    default void initialize(VoicechatApi api) {}
    default void registerEvents(EventRegistration registration) {}
}
