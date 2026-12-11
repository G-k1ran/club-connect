package com.clubconnect.campus;

import com.clubconnect.security.AttemptLimiter;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Answers;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.server.ResponseStatusException;
import java.util.Optional;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ClubLogoDeliveryTest {
    @Mock CampusService campus;
    @Mock(answer = Answers.RETURNS_DEEP_STUBS) JdbcClient sql;
    @Mock FileStore store;
    @Mock AttemptLimiter limits;

    @Test
    void servesAnUploadedClubLogoToPublicDirectoryClients() throws Exception {
        UUID institution = UUID.randomUUID();
        UUID club = UUID.randomUUID();
        byte[] bytes = new byte[]{1, 2, 3};
        when(campus.institution("cbit")).thenReturn(institution);
        when(sql.sql(contains("select logo_data as data,logo_mime as mime from clubs"))
                .param("id", club).param("i", institution)
                .query(AttachmentController.ClubImage.class).optional())
                .thenReturn(Optional.of(new AttachmentController.ClubImage(bytes, "image/png")));

        var response = new AttachmentController(campus, sql, store, limits).publicClubLogo("cbit", club);

        assertEquals("image/png", response.getHeaders().getContentType().toString());
        assertTrue(response.getHeaders().getFirst("Content-Disposition").startsWith("inline;"));
        assertArrayEquals(bytes, response.getBody());
        verifyNoInteractions(store);
    }

    @Test
    void doesNotServeAClubLogoAcrossInstitutionScopes() throws Exception {
        UUID institution = UUID.randomUUID();
        UUID club = UUID.randomUUID();
        when(campus.institution("cbit")).thenReturn(institution);
        when(sql.sql(contains("select logo_data as data,logo_mime as mime from clubs"))
                .param("id", club).param("i", institution)
                .query(AttachmentController.ClubImage.class).optional()).thenReturn(Optional.empty());

        assertThrows(ResponseStatusException.class,
                () -> new AttachmentController(campus, sql, store, limits).publicClubLogo("cbit", club));
        verifyNoInteractions(store);
    }
}
