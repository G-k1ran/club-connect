package com.clubconnect.campus;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.time.OffsetDateTime;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
public class ClubController {
    private final CampusService campus;

    public ClubController(CampusService campus) { this.campus = campus; }

    @GetMapping("/public/{institution}/clubs")
    List<CampusService.Club> clubs(@PathVariable String institution,
                                  @RequestParam(defaultValue="") @Size(max=120) String q,
                                  @RequestParam(defaultValue="") @Size(max=50) String category,
                                  @RequestParam(defaultValue="0") @Min(0) @Max(10000) int page) {
        return campus.clubs(campus.institution(institution),q,category,page);
    }

    @GetMapping("/public/{institution}/events")
    List<CampusService.Event> events(@PathVariable String institution) {
        return campus.publicEvents(campus.institution(institution));
    }

    @GetMapping("/management/clubs")
    List<CampusService.Club> managed(@AuthenticationPrincipal Jwt user) { return campus.managed(campus.account(user.getSubject())); }

    @GetMapping("/management/events")
    List<CampusService.Event> managedEvents(@AuthenticationPrincipal Jwt user) { return campus.managedEvents(campus.account(user.getSubject())); }

    @PostMapping("/management/events")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String, UUID> draft(@AuthenticationPrincipal Jwt user, @Valid @RequestBody EventForm input) {
        return Map.of("id",campus.draft(campus.account(user.getSubject()),input));
    }

    @PutMapping("/management/events/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void edit(@AuthenticationPrincipal Jwt user,@PathVariable UUID id,@Valid @RequestBody EventForm input) {
        campus.edit(campus.account(user.getSubject()),id,input);
    }

    @PostMapping("/management/events/{id}/{action}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void transition(@AuthenticationPrincipal Jwt user,@PathVariable UUID id,@PathVariable String action,
                    @Valid @RequestBody Decision input) {
        campus.transition(campus.account(user.getSubject()),id,action,input.note());
    }

    @PostMapping("/events/{id}/registration")
    CampusService.Booking register(@AuthenticationPrincipal Jwt user,@PathVariable UUID id) {
        return campus.book(campus.account(user.getSubject()),id);
    }

    @DeleteMapping("/events/{id}/registration")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void cancel(@AuthenticationPrincipal Jwt user,@PathVariable UUID id) { campus.cancel(campus.account(user.getSubject()),id); }

    @GetMapping("/me/registrations")
    List<CampusService.MyBooking> bookings(@AuthenticationPrincipal Jwt user) { return campus.bookings(campus.account(user.getSubject())); }

    @PostMapping("/clubs/{id}/membership")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void membership(@AuthenticationPrincipal Jwt user,@PathVariable UUID id) { campus.apply(campus.account(user.getSubject()),id); }

    @GetMapping("/me/memberships")
    List<CampusService.MyMembership> memberships(@AuthenticationPrincipal Jwt user) { return campus.memberships(campus.account(user.getSubject())); }

    @GetMapping("/management/memberships")
    List<CampusService.Application> applications(@AuthenticationPrincipal Jwt user) {
        return campus.applications(campus.account(user.getSubject()));
    }

    @PostMapping("/management/clubs/{club}/memberships/{student}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void membershipDecision(@AuthenticationPrincipal Jwt user,@PathVariable UUID club,@PathVariable UUID student,
                            @Valid @RequestBody MembershipDecision input) {
        campus.decideMembership(campus.account(user.getSubject()),club,student,input.approve());
    }

    @GetMapping("/me/notifications")
    List<CampusService.Notice> notices(@AuthenticationPrincipal Jwt user) { return campus.notices(campus.account(user.getSubject())); }

    @PostMapping("/me/notifications/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void read(@AuthenticationPrincipal Jwt user) { campus.readNotices(campus.account(user.getSubject())); }

    public record EventForm(@NotNull UUID clubId,@NotBlank @Size(max=150) String title,
                            @NotBlank @Size(max=4000) String description,@NotBlank @Size(max=160) String venue,
                            @NotBlank @Size(max=60) String category,@NotNull OffsetDateTime startsAt,
                            @NotNull OffsetDateTime endsAt,@NotNull OffsetDateTime deadline,
                            @Min(1) @Max(10000) int capacity,@Min(0) @Max(500) int points,boolean certificate) {}
    public record Decision(@Size(max=500) String note) {}
    public record MembershipDecision(boolean approve) {}
}
