package com.clubconnect.campus;

import com.clubconnect.auth.Account;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.io.*;
import java.security.MessageDigest;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
class CertificateService {
    private static final ZoneId CAMPUS = ZoneId.of("Asia/Kolkata");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d MMM uuuu", Locale.ENGLISH);
    private final JdbcClient sql;
    private final String origin;
    private final String signatory;

    CertificateService(JdbcClient sql, @Value("${clubconnect.public-url}") String origin,
                       @Value("${CERTIFICATE_SIGNATORY:}") String signatory) {
        this.sql=sql;
        this.origin=origin.replaceAll("/$","");
        this.signatory=signatory;
    }

    List<Summary> list(Account user) {
        return sql.sql("""
                select c.id,e.title,c.issued_at,c.revoked_at,c.sha256 from certificates c
                join events e on e.id=c.event_id where c.account_id=:a order by c.issued_at desc
                """).param("a",user.getId()).query(Summary.class).list();
    }

    Verification verify(UUID id) {
        return sql.sql("""
                select c.id,e.title,c.issued_at,c.revoked_at,c.sha256 from certificates c
                join events e on e.id=c.event_id where c.id=:id
                """).param("id",id).query((rs,row)->new Verification(
                        rs.getObject("id",UUID.class),rs.getString("title"),rs.getObject("issued_at",OffsetDateTime.class),
                        rs.getObject("revoked_at")==null,rs.getString("sha256")))
                .optional().orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Certificate not found."));
    }

    @Transactional
    byte[] download(Account user,UUID id) {
        var certificate=sql.sql("""
                select c.id,e.title,a.display_name,i.name as institution_name,cl.name as club_name,
                e.starts_at,c.issued_at,c.revoked_at,c.sha256,c.document from certificates c
                join events e on e.id=c.event_id join accounts a on a.id=c.account_id
                join institutions i on i.id=e.institution_id join clubs cl on cl.id=e.club_id
                where c.id=:id and c.account_id=:a for update of c
                """).param("id",id).param("a",user.getId()).query(Document.class).optional()
                .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Certificate not found."));
        if (certificate.revokedAt()!=null) throw new ResponseStatusException(HttpStatus.GONE,"Certificate was revoked.");
        byte[] bytes=certificate.document();
        if (bytes==null) {
            bytes=render(certificate);
            sql.sql("update certificates set document=:bytes,sha256=:sha where id=:id")
                    .param("bytes",bytes).param("sha",hash(bytes)).param("id",id).update();
        } else if (!hash(bytes).equals(certificate.sha256())) {
            throw new IllegalStateException("Stored certificate integrity check failed.");
        }
        sql.sql("insert into certificate_downloads(certificate_id,account_id) values(:id,:a)")
                .param("id",id).param("a",user.getId()).update();
        return bytes;
    }

    @Transactional
    void revoke(Account actor,UUID id) {
        if (actor.getRole()!=Account.Role.SUPER_ADMIN)
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Campus administration access is required.");
        int change=sql.sql("""
                update certificates c set revoked_at=coalesce(revoked_at,now()) from events e
                where c.id=:id and c.event_id=e.id and e.institution_id=:i and c.revoked_at is null
                """).param("id",id).param("i",actor.getInstitutionId()).update();
        if(change==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Active certificate not found.");
        sql.sql("insert into audit_logs(id,institution_id,actor_id,action,target_id,request_id) values(:id,:i,:a,'CERTIFICATE_REVOKED',:c,:requestId)")
                .param("id",UUID.randomUUID()).param("i",actor.getInstitutionId()).param("a",actor.getId()).param("c",id).param("requestId",org.slf4j.MDC.get("requestId")).update();
    }

    private byte[] render(Document value) {
        try(var pdf=new PDDocument();var bytes=new ByteArrayOutputStream();
            var fontFile=Objects.requireNonNull(getClass().getResourceAsStream("/fonts/NotoSans-Regular.ttf"))) {
            var page=new PDPage(new PDRectangle(842,595));
            var font=PDType0Font.load(pdf,fontFile);
            pdf.addPage(page);
            try(var draw=new PDPageContentStream(pdf,page)) {
                draw.setStrokingColor(0.23f,0.36f,0.65f);
                draw.setLineWidth(2);
                draw.addRect(26,26,790,543);
                draw.stroke();
                line(draw,font,value.institutionName(),17,70,502);
                line(draw,font,"Certificate of participation",34,70,443);
                line(draw,font,"Presented to",16,70,391);
                line(draw,font,value.displayName(),30,70,344);
                line(draw,font,"for verified attendance at",15,70,308);
                line(draw,font,value.title(),23,70,274);
                line(draw,font,value.clubName()+"  |  "+ date(value.startsAt()),16,70,237);
                line(draw,font,"Issued "+date(value.issuedAt()),13,70,158);
                if(!signatory.isBlank()) line(draw,font,signatory,13,70,130);
                line(draw,font,"Verification ID: "+value.id(),11,70,73);
                var png=Base64.getDecoder().decode(AttendanceService.image(origin+"/certificates/"+value.id()));
                draw.drawImage(PDImageXObject.createFromByteArray(pdf,png,"Verification QR"),665,62,110,110);
            }
            pdf.save(bytes);
            return bytes.toByteArray();
        } catch(IOException error) { throw new IllegalStateException("Certificate rendering failed.",error); }
    }

    private void line(PDPageContentStream draw,PDType0Font font,String text,int size,int x,int y) throws IOException {
        var safe=new StringBuilder();
        text.codePoints().filter(code->!Character.isISOControl(code)).forEach(code->{
            String glyph=new String(Character.toChars(code));
            try { font.encode(glyph); safe.append(glyph); }
            catch (IllegalArgumentException | IOException missing) { safe.append('?'); }
        });
        float width=font.getStringWidth(safe.toString())*size/1000;
        float fitted=width>690?size*690/width:size;
        draw.setNonStrokingColor(0.09f,0.15f,0.26f);
        draw.beginText();
        draw.setFont(font,fitted);
        draw.newLineAtOffset(x,y);
        draw.showText(safe.toString());
        draw.endText();
    }

    private static String date(OffsetDateTime time) {return time.atZoneSameInstant(CAMPUS).format(DATE);}
    private static String hash(byte[] bytes) {
        try {return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));}
        catch(java.security.NoSuchAlgorithmException error){throw new IllegalStateException(error);}
    }

    record Summary(UUID id,String title,OffsetDateTime issuedAt,OffsetDateTime revokedAt,String sha256) {}
    record Verification(UUID id,String title,OffsetDateTime issuedAt,boolean valid,String sha256) {}
    record Document(UUID id,String title,String displayName,String institutionName,String clubName,OffsetDateTime startsAt,
                    OffsetDateTime issuedAt,OffsetDateTime revokedAt,String sha256,byte[] document) {}
}
