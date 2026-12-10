# User guide

Use **Sign in** for any role. Students create their own accounts. Campus administrators grant club-head and faculty access to verified accounts. **More** in the public navigation contains Calendar, Search, Recruitment, and Event check-in.

1. Register as a student and verify your email. On the local development stack, open Mailpit for the link.
2. Browse clubs and apply for membership. Review decisions from the student dashboard.
3. Open Events to search by event, club, or venue. Sign in from an event card to return to that card, then register or join its waitlist. Visit **My event registrations** on the dashboard to see your status.
4. The assigned club head creates and submits an event. The assigned faculty member approves or rejects it. The club head publishes approved events.
5. During the event, the organizer opens a QR attendance session. Scan the code or enter its token. The organizer can also mark a registered student manually.
6. After the organizer completes the event, check attendance points and download an eligible certificate. Its QR leads to a public verification page.

```mermaid
flowchart LR
  Organizer[Open attendance] --> QR[Short-lived signed QR]
  QR --> Student[Authenticated student check-in]
  Student --> Server[Validate event and registration]
  Server --> Attendance[(Unique attendance record)]
  Attendance --> Complete[Complete event]
  Complete --> Award[Points and certificate record]
  Award --> PDF[PDF on first download]
  PDF --> Verify[Public ID and fingerprint verification]
```

The administration page can create clubs, change student or staff access, assign leaders and faculty, and review audit history. Certificate revocation currently uses the protected administration API.
