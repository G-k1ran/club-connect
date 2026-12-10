package com.clubconnect.campus;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
class AttendanceController {
    private final CampusService campus;
    private final AttendanceService attendance;
    private final CertificateService certificates;

    AttendanceController(CampusService campus,AttendanceService attendance,CertificateService certificates) {
        this.campus=campus;this.attendance=attendance;this.certificates=certificates;
    }

    @PostMapping("/management/events/{id}/attendance/open")
    AttendanceService.AttendanceCode open(@AuthenticationPrincipal Jwt actor,@PathVariable UUID id) {
        return attendance.open(campus.account(actor.getSubject()),id);
    }

    @PostMapping("/management/events/{id}/attendance/close")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void close(@AuthenticationPrincipal Jwt actor,@PathVariable UUID id) {
        attendance.close(campus.account(actor.getSubject()),id);
    }

    @GetMapping("/management/events/{id}/attendance")
    List<AttendanceService.RosterEntry> roster(@AuthenticationPrincipal Jwt actor,@PathVariable UUID id) {
        return attendance.roster(campus.account(actor.getSubject()),id);
    }

    @PostMapping("/management/events/{id}/attendance/{student}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void manual(@AuthenticationPrincipal Jwt actor,@PathVariable UUID id,@PathVariable UUID student) {
        attendance.manual(campus.account(actor.getSubject()),id,student);
    }

    @PostMapping("/attendance/check-in")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void checkIn(@AuthenticationPrincipal Jwt student,@Valid @RequestBody CheckIn input) {
        attendance.checkIn(campus.account(student.getSubject()),input.token());
    }

    @PostMapping("/management/events/{id}/complete")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void complete(@AuthenticationPrincipal Jwt actor,@PathVariable UUID id) {
        attendance.complete(campus.account(actor.getSubject()),id);
    }

    @GetMapping("/me/participation")
    Participation participation(@AuthenticationPrincipal Jwt actor) {
        var user=campus.account(actor.getSubject());
        return new Participation(attendance.points(user),attendance.participation(user));
    }

    @GetMapping("/me/certificates")
    List<CertificateService.Summary> mine(@AuthenticationPrincipal Jwt actor) {
        return certificates.list(campus.account(actor.getSubject()));
    }

    @GetMapping("/me/certificates/{id}/download")
    ResponseEntity<byte[]> download(@AuthenticationPrincipal Jwt actor,@PathVariable UUID id) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=\"club-connect-"+id+".pdf\"")
                .body(certificates.download(campus.account(actor.getSubject()),id));
    }

    @GetMapping("/public/certificates/{id}")
    CertificateService.Verification verify(@PathVariable UUID id) {
        return certificates.verify(id);
    }

    @PostMapping("/management/certificates/{id}/revoke")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revoke(@AuthenticationPrincipal Jwt actor,@PathVariable UUID id) {
        certificates.revoke(campus.account(actor.getSubject()),id);
    }

    record CheckIn(@NotBlank @Size(max=140) String token) {}
    record Participation(long totalPoints,List<AttendanceService.Participation> attendance) {}
}
