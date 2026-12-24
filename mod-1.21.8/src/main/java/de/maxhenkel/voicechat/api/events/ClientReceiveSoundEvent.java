package de.maxhenkel.voicechat.api.events;

import java.util.UUID;

/** Nur zum Kompilieren (Simple Voice Chat): Stimme anderer Spieler. */
public interface ClientReceiveSoundEvent extends ClientEvent {
    UUID getId();
    short[] getRawAudio();

    interface EntitySound extends ClientReceiveSoundEvent {
        UUID getEntityId();
        boolean isWhispering();
    }

    interface StaticSound extends ClientReceiveSoundEvent {}
}
