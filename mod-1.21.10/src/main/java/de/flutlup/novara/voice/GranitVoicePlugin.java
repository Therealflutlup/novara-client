package de.flutlup.novara.voice;

import de.maxhenkel.voicechat.api.VoicechatPlugin;
import de.maxhenkel.voicechat.api.events.ClientReceiveSoundEvent;
import de.maxhenkel.voicechat.api.events.ClientSoundEvent;
import de.maxhenkel.voicechat.api.events.EventRegistration;

/** Wird nur von Simple Voice Chat geladen (Einstieg "voicechat" in fabric.mod.json). */
public class GranitVoicePlugin implements VoicechatPlugin {
    @Override public String getPluginId() { return "granit"; }

    @Override public void registerEvents(EventRegistration reg) {
        GranitVoice.available = true;
        reg.registerEvent(ClientReceiveSoundEvent.EntitySound.class, e -> {
            if (GranitVoice.loud(e.getRawAudio())) GranitVoice.heard(e.getEntityId(), e.isWhispering());
        });
        reg.registerEvent(ClientReceiveSoundEvent.StaticSound.class, e -> {
            if (GranitVoice.loud(e.getRawAudio())) GranitVoice.heard(e.getId(), false);
        });
        reg.registerEvent(ClientSoundEvent.class, e -> {
            if (GranitVoice.loud(e.getRawAudio())) GranitVoice.self();
        });
    }
}
