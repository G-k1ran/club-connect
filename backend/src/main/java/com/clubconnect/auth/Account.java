package com.clubconnect.auth;

import jakarta.persistence.*;
import java.util.UUID;

@Entity
@Table(name = "accounts")
public class Account {
    @Id private UUID id;
    private UUID institutionId;
    private String email;
    private String displayName;
    private String passwordHash;
    @Enumerated(EnumType.STRING) private Role role;
    private boolean verified;
    private boolean enabled;

    protected Account() {}

    public Account(UUID institutionId, String email, String displayName, String passwordHash, Role role, boolean verified) {
        id = UUID.randomUUID();
        this.institutionId = institutionId;
        this.email = email;
        this.displayName = displayName;
        this.passwordHash = passwordHash;
        this.role = role;
        this.verified = verified;
        enabled = true;
    }

    public UUID getId() { return id; }
    public UUID getInstitutionId() { return institutionId; }
    public String getEmail() { return email; }
    public String getDisplayName() { return displayName; }
    public String getPasswordHash() { return passwordHash; }
    public Role getRole() { return role; }
    public boolean isVerified() { return verified; }
    public boolean isEnabled() { return enabled; }
    public void verifyEmail() { verified = true; }
    public void changePassword(String hash) { passwordHash = hash; }
    public void rename(String name) { displayName = name; }

    public enum Role { STUDENT, CLUB_HEAD, FACULTY_COORDINATOR, SUPER_ADMIN }
}
