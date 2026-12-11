package com.clubconnect.campus;

import com.clubconnect.auth.Account;
import com.clubconnect.security.AttemptLimiter;
import org.springframework.http.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import javax.imageio.ImageIO;
import java.io.*;
import java.nio.file.NoSuchFileException;
import java.nio.charset.StandardCharsets;
import java.util.*;

@RestController
@RequestMapping("/api/v1/attachments")
class AttachmentController {
    private final CampusService campus;
    private final JdbcClient sql;
    private final FileStore store;
    private final AttemptLimiter limits;

    AttachmentController(CampusService campus,JdbcClient sql,FileStore store,AttemptLimiter limits) {
        this.campus=campus;this.sql=sql;this.store=store;this.limits=limits;
    }

    @PutMapping(path="/{kind}/{target}",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    Metadata save(@AuthenticationPrincipal Jwt jwt,@PathVariable Kind kind,@PathVariable UUID target,
                  @RequestParam MultipartFile file) throws IOException {
        var user=campus.account(jwt.getSubject());
        authorize(user,kind,target,true);
        limits.check("upload",user.getId().toString(),10);
        if(file.isEmpty()||file.getSize()>5*1024*1024)throw error(HttpStatus.BAD_REQUEST,"Choose a nonempty file up to 5 MiB.");
        byte[] body=file.getBytes();
        String mime=check(kind,body,file.getContentType());
        Metadata old=find(kind,target,true).orElse(null);
        var id=UUID.randomUUID();
        boolean persistentLogo=kind==Kind.CLUB_LOGO;
        if(!persistentLogo)store.put(id,body);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCompletion(int status) {
                UUID remove=persistentLogo?null:(status==STATUS_COMMITTED?(old==null?null:old.id()):id);
                if(remove!=null)try{store.remove(remove);}catch(IOException e){
                    org.slf4j.LoggerFactory.getLogger(AttachmentController.class).warn("Could not clean attachment object {}",remove);
                }
            }
        });
        if(old!=null)sql.sql("delete from file_metadata where id=:id").param("id",old.id()).update();
        sql.sql("""
                insert into file_metadata(id,institution_id,owner_id,target_id,kind,mime,bytes) values(:id,:i,:o,:t,:k,:m,:b)
                """).param("id",id).param("i",user.getInstitutionId()).param("o",user.getId()).param("t",target)
                .param("k",kind.name()).param("m",mime).param("b",body.length).update();
        if(persistentLogo){
            int updated=sql.sql("update clubs set logo_data=:data,logo_mime=:mime where id=:id and institution_id=:i")
                    .param("data",body).param("mime",mime).param("id",target).param("i",user.getInstitutionId()).update();
            if(updated!=1)throw error(HttpStatus.NOT_FOUND,"Club not found.");
        }
        return new Metadata(id,mime,body.length);
    }

    @GetMapping("/{kind}/{target}")
    ResponseEntity<byte[]> download(@AuthenticationPrincipal Jwt jwt,@PathVariable Kind kind,@PathVariable UUID target) throws IOException {
        Account user=campus.account(jwt.getSubject());
        authorize(user,kind,target,false);
        if(kind==Kind.CLUB_LOGO){
            ClubImage logo=clubImage(user.getInstitutionId(),target).orElseThrow(()->error(HttpStatus.NOT_FOUND,"No file has been uploaded."));
            String extension="image/png".equals(logo.mime())?"png":"jpg";
            return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM).cacheControl(CacheControl.noStore())
                    .header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=\"club-logo."+extension+"\"").body(logo.data());
        }
        var metadata=find(kind,target,false).orElseThrow(()->error(HttpStatus.NOT_FOUND,"No file has been uploaded."));
        String ext=switch(metadata.mime()){case "image/png" -> "png";case "image/jpeg" -> "jpg";default -> "pdf";};
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=\""+kind.name().toLowerCase(Locale.ROOT)+"."+ext+"\"")
                .body(store.get(metadata.id()));
    }

    @GetMapping("/public/{slug}/clubs/{target}/logo")
    ResponseEntity<byte[]> publicClubLogo(@PathVariable String slug,@PathVariable UUID target) throws IOException {
        UUID institution=campus.institution(slug);
        var logo=clubImage(institution,target).orElseThrow(()->error(HttpStatus.NOT_FOUND,"Club logo not found."));
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(logo.mime())).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION,"inline; filename=\"club-logo\"")
                .body(logo.data());
    }

    private Optional<ClubImage> clubImage(UUID institution,UUID target) throws IOException {
        var logo=sql.sql("select logo_data as data,logo_mime as mime from clubs where id=:id and institution_id=:i and logo_data is not null")
                .param("id",target).param("i",institution).query(ClubImage.class).optional();
        if(logo.isPresent())return logo;
        var legacy=find(Kind.CLUB_LOGO,target,false);
        if(legacy.isEmpty())return Optional.empty();
        try{return Optional.of(new ClubImage(store.get(legacy.get().id()),legacy.get().mime()));}
        catch(NoSuchFileException missing){return Optional.empty();}
    }

    private Optional<Metadata> find(Kind kind,UUID target,boolean lock) {
        return sql.sql("select id,mime,bytes from file_metadata where kind=:k and target_id=:t"+(lock?" for update":""))
                .param("k",kind.name()).param("t",target).query(Metadata.class).optional();
    }

    private void authorize(Account user,Kind kind,UUID target,boolean upload) {
        if(kind==Kind.AVATAR){
            if(user.getId().equals(target))return;
            if(!upload){
                boolean visible=sql.sql("select exists(select 1 from accounts where id=:id and institution_id=:i and enabled and verified)")
                        .param("id",target).param("i",user.getInstitutionId()).query(Boolean.class).single();
                if(visible)return;
            }
            throw error(HttpStatus.NOT_FOUND,"Attachment not found.");
        }
        String lookup=switch(kind){
            case RESUME -> """
                    select o.club_id,a.account_id from recruitment_applications a join recruitment_opportunities o on o.id=a.opportunity_id
                    where a.id=:id and a.institution_id=:i
                    """;
            case RECEIPT -> "select club_id,null::uuid as account_id from budget_requests where id=:id and institution_id=:i and status='APPROVED'";
            case EVENT_BANNER -> "select club_id,null::uuid as account_id from events where id=:id and institution_id=:i";
            case CLUB_LOGO,CLUB_COVER -> "select id as club_id,null::uuid as account_id from clubs where id=:id and institution_id=:i";
            case AVATAR -> throw new IllegalStateException("Avatar is handled separately.");
        };
        var scope=sql.sql(lookup).param("id",target).param("i",user.getInstitutionId()).query(Scope.class).optional()
                .orElseThrow(()->error(HttpStatus.NOT_FOUND,"Attachment target not found."));
        if(kind==Kind.RESUME&&user.getId().equals(scope.accountId()))return;
        if(kind==Kind.RESUME&&upload)throw error(HttpStatus.FORBIDDEN,"Only the applicant can upload a resume.");
        if(user.getRole()==Account.Role.SUPER_ADMIN&&Set.of(Kind.EVENT_BANNER,Kind.CLUB_LOGO,Kind.CLUB_COVER).contains(kind))return;
        if(kind==Kind.RECEIPT&&!upload&&user.getRole()==Account.Role.SUPER_ADMIN)return;
        if(kind==Kind.RECEIPT&&!upload&&user.getRole()==Account.Role.FACULTY_COORDINATOR){
            campus.assigned(user,scope.clubId(),Account.Role.FACULTY_COORDINATOR);return;
        }
        campus.assigned(user,scope.clubId(),Account.Role.CLUB_HEAD);
    }

    static String check(Kind kind,byte[] content,String declared) {
        boolean document=kind==Kind.RESUME||kind==Kind.RECEIPT;
        if(document&&"application/pdf".equals(declared)){
            String first=new String(content,0,Math.min(content.length,16),StandardCharsets.US_ASCII);
            if(first.matches("(?s)^%PDF-[12]\\.[0-9].*"))return declared;
        }
        if(kind!=Kind.RESUME&&("image/png".equals(declared)||"image/jpeg".equals(declared))){
            boolean png=content.length>=8&&Arrays.equals(Arrays.copyOf(content,8),new byte[]{(byte)137,80,78,71,13,10,26,10});
            boolean jpeg=content.length>=3&&(content[0]&255)==255&&(content[1]&255)==216&&(content[2]&255)==255;
            if((png&&"image/png".equals(declared)||jpeg&&"image/jpeg".equals(declared))&&validImage(content))return declared;
        }
        throw error(HttpStatus.BAD_REQUEST,"The file type, MIME type, or signature is invalid.");
    }

    private static boolean validImage(byte[] bytes){
        try(var image=ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))){
            var readers=ImageIO.getImageReaders(image);
            if(!readers.hasNext())return false;
            var reader=readers.next();
            try{
                reader.setInput(image,true,true);
                int width=reader.getWidth(0),height=reader.getHeight(0);
                return width>0&&width<=4096&&height>0&&height<=4096&&reader.read(0)!=null;
            }finally{reader.dispose();}
        }catch(IOException|RuntimeException e){return false;}
    }
    private static ResponseStatusException error(HttpStatus status,String detail){return new ResponseStatusException(status,detail);}
    enum Kind { RESUME,RECEIPT,AVATAR,CLUB_LOGO,CLUB_COVER,EVENT_BANNER }
    record Metadata(UUID id,String mime,int bytes) {}
    record ClubImage(byte[] data,String mime) {}
    record Scope(UUID clubId,UUID accountId) {}
}
