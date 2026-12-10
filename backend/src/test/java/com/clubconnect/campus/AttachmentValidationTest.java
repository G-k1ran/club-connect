package com.clubconnect.campus;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import static org.junit.jupiter.api.Assertions.*;

class AttachmentValidationTest {
    @Test
    void rejectsExecutableDisguisedAsPdf() {
        var executable="MZ fake binary".getBytes(StandardCharsets.US_ASCII);
        assertThrows(ResponseStatusException.class,()->AttachmentController.check(AttachmentController.Kind.RESUME,executable,"application/pdf"));
    }
    @Test
    void validatesImageSignatureAndDecodedContent() throws Exception {
        var bytes=new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(4,4,BufferedImage.TYPE_INT_RGB),"png",bytes);
        assertEquals("image/png",AttachmentController.check(AttachmentController.Kind.AVATAR,bytes.toByteArray(),"image/png"));
        assertThrows(ResponseStatusException.class,()->AttachmentController.check(AttachmentController.Kind.AVATAR,bytes.toByteArray(),"image/jpeg"));
        assertThrows(ResponseStatusException.class,()->AttachmentController.check(AttachmentController.Kind.RESUME,bytes.toByteArray(),"image/png"));
    }
}
