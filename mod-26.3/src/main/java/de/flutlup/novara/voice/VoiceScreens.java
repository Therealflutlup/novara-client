package de.flutlup.novara.voice;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;

final class VoiceScreens {
    private VoiceScreens() {}
    static boolean show(Object s) {
        if (!(s instanceof Screen screen)) return false;
        Minecraft.getInstance().gui.setScreen(screen);
        return true;
    }
}
