package de.maxhenkel.voicechat.api.events;

/** Nur zum Kompilieren (Simple Voice Chat): eigenes Mikrofon. */
public interface ClientSoundEvent extends ClientEvent {
    short[] getRawAudio();
}
