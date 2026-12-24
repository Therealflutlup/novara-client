package de.flutlup.novara.voice;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.Screen;

final class VoiceScreens {
    private VoiceScreens() {}
    static boolean show(Object s) {
        if (!(s instanceof Screen screen)) return false;
        MinecraftClient.getInstance().setScreen(screen);
        return true;
    }
}
