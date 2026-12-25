package net.dimaskama.mcef.api;

import com.mojang.blaze3d.textures.GpuTexture;
import com.mojang.blaze3d.textures.GpuTextureView;
import net.minecraft.client.gui.Click;
import net.minecraft.client.input.CharInput;
import net.minecraft.client.input.KeyInput;

// STUB – nur zum Kompilieren. Wird per build.gradle aus der fertigen Jar ausgeschlossen.
// Zur Laufzeit liefert die installierte MCEF-Modern-Mod die echte Klasse mit identischen Signaturen.
public interface MCEFBrowser {

    GpuTexture getTexture();

    GpuTextureView getTextureView();

    void resize(int width, int height);

    void setFocus(boolean focus);

    void onMouseClicked(Click click, boolean doubled);

    void onMouseReleased(Click click);

    void onMouseScrolled(int mouseX, int mouseY, double amount);

    void onMouseMoved(int mouseX, int mouseY);

    void onKeyPressed(KeyInput input);

    void onKeyReleased(KeyInput input);

    void onCharTyped(CharInput input);

    void close();
}
