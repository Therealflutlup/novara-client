package de.maxhenkel.voicechat.api.events;

import java.util.function.Consumer;

/** Nur zum Kompilieren (Simple Voice Chat). */
public interface EventRegistration {
    <T extends Event> void registerEvent(Class<T> eventClass, Consumer<T> onEvent, int priority);
    <T extends Event> void registerEvent(Class<T> eventClass, Consumer<T> onEvent);
}
