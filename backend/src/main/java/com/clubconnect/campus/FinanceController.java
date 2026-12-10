package com.clubconnect.campus;

import com.clubconnect.auth.Account;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/v1/management/clubs/{club}/finance")
class FinanceController {
    private final JdbcClient sql;
    private final CampusService campus;

    FinanceController(JdbcClient sql,CampusService campus) {this.sql=sql;this.campus=campus;}

    @GetMapping
    FinanceBook report(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID club,@RequestParam @Min(2000) @Max(2200) int year) {
        scope(jwt,club);
        return book(club,year);
    }

    @GetMapping(value="/csv",produces="text/csv")
    ResponseEntity<String> csv(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID club,@RequestParam @Min(2000) @Max(2200) int year) {
        scope(jwt,club);
        var report=book(club,year);
        var text=new StringBuilder("Title,Category,Requested INR,Status,Spent INR\r\n");
        for (var line:report.requests()) text.append(cell(line.title())).append(',').append(cell(line.category()))
                .append(',').append(line.amount()).append(',').append(line.status()).append(',').append(line.spent()).append("\r\n");
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=\"club-budget-"+year+".csv\"")
                .cacheControl(CacheControl.noStore()).body(text.toString());
    }

    @PutMapping("/allocation")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void allocation(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID club,@Valid @RequestBody Allocation input) {
        var actor=scope(jwt,club);
        if(actor.getRole()!=Account.Role.SUPER_ADMIN)throw error(HttpStatus.FORBIDDEN,"Only campus administrators allocate budgets.");
        sql.sql("""
                insert into club_budgets(institution_id,club_id,year,allocation) values(:i,:c,:y,0)
                on conflict do nothing
                """).param("i",actor.getInstitutionId()).param("c",club).param("y",input.year()).update();
        var current=lockBudget(club,input.year());
        if(committed(club,input.year()).compareTo(input.amount())>0)
            throw error(HttpStatus.CONFLICT,"The new budget is below the amount already approved.");
        if(current.compareTo(input.amount())==0)return;
        sql.sql("update club_budgets set allocation=:a where club_id=:c and year=:y")
                .param("a",input.amount()).param("c",club).param("y",input.year()).update();
        audit(actor,"BUDGET_ALLOCATION_CHANGED",club);
    }

    @PostMapping("/requests")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    Map<String,UUID> request(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID club,@Valid @RequestBody Request input) {
        var actor=scope(jwt,club);
        require(actor,Account.Role.CLUB_HEAD);
        lockBudget(club,input.year());
        if(input.eventId()!=null&&!sql.sql("select exists(select 1 from events where id=:e and club_id=:c)")
                .param("e",input.eventId()).param("c",club).query(Boolean.class).single())
            throw error(HttpStatus.BAD_REQUEST,"Choose an event belonging to the club.");
        UUID id=UUID.randomUUID();
        sql.sql("""
                insert into budget_requests(id,institution_id,club_id,event_id,year,title,category,amount,status)
                values(:id,:i,:c,:e,:y,:t,:k,:a,'PENDING')
                """).param("id",id).param("i",actor.getInstitutionId()).param("c",club).param("e",input.eventId())
                .param("y",input.year()).param("t",input.title()).param("k",input.category()).param("a",input.amount()).update();
        return Map.of("id",id);
    }

    @PostMapping("/requests/{id}/decision")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void decide(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID club,@PathVariable UUID id,@Valid @RequestBody Decision input) {
        var actor=scope(jwt,club);
        require(actor,Account.Role.FACULTY_COORDINATOR);
        var original=budgetRequest(club,id,false);
        BigDecimal limit=lockBudget(club,original.year());
        var request=budgetRequest(club,id,true);
        if(!"PENDING".equals(request.status()))throw error(HttpStatus.CONFLICT,"The request has already been decided.");
        if(input.approve()&&committed(club,request.year()).add(request.amount()).compareTo(limit)>0)
            throw error(HttpStatus.CONFLICT,"The proposed approval exceeds the remaining allocation.");
        if(!input.approve()&&(input.note()==null||input.note().isBlank()))
            throw error(HttpStatus.BAD_REQUEST,"Provide a rejection reason.");
        String status=input.approve()?"APPROVED":"REJECTED";
        sql.sql("update budget_requests set status=:s,decision_note=:n where id=:id")
                .param("s",status).param("n",input.note()).param("id",id).update();
        audit(actor,"BUDGET_"+status,id);
    }

    @PostMapping("/requests/{id}/expenses")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void expense(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID club,@PathVariable UUID id,@Valid @RequestBody Expense input) {
        var actor=scope(jwt,club);
        require(actor,Account.Role.CLUB_HEAD);
        var request=budgetRequest(club,id,true);
        if(!"APPROVED".equals(request.status()))throw error(HttpStatus.CONFLICT,"Expenses require an approved request.");
        BigDecimal spent=sql.sql("select coalesce(sum(amount),0) from club_expenses where request_id=:r")
                .param("r",id).query(BigDecimal.class).single();
        if(spent.add(input.amount()).compareTo(request.amount())>0)
            throw error(HttpStatus.CONFLICT,"This expense exceeds the approved request amount.");
        sql.sql("insert into club_expenses(id,request_id,amount,description,spent_on) values(:id,:r,:a,:d,:s)")
                .param("id",UUID.randomUUID()).param("r",id).param("a",input.amount())
                .param("d",input.description()).param("s",input.spentOn()).update();
        audit(actor,"EXPENSE_RECORDED",id);
    }

    private FinanceBook book(UUID club,int year) {
        BigDecimal total=sql.sql("select allocation from club_budgets where club_id=:c and year=:y")
                .param("c",club).param("y",year).query(BigDecimal.class).optional().orElse(BigDecimal.ZERO);
        var requests=sql.sql("""
                select r.id,r.title,r.category,r.amount,r.status,r.decision_note,
                coalesce((select sum(amount) from club_expenses s where s.request_id=r.id),0) as spent
                from budget_requests r where r.club_id=:c and r.year=:y order by r.created_at desc
                """).param("c",club).param("y",year).query(RequestRow.class).list();
        BigDecimal spent=requests.stream().map(RequestRow::spent).reduce(BigDecimal.ZERO,BigDecimal::add);
        BigDecimal remaining=total.subtract(committed(club,year));
        return new FinanceBook(total,remaining,spent,requests);
    }

    private Account scope(Jwt jwt,UUID club) {
        Account actor=campus.account(jwt.getSubject());
        boolean same=sql.sql("select exists(select 1 from clubs where id=:id and institution_id=:i)")
                .param("id",club).param("i",actor.getInstitutionId()).query(Boolean.class).single();
        if(!same)throw error(HttpStatus.NOT_FOUND,"Club not found.");
        if(actor.getRole()!=Account.Role.SUPER_ADMIN){
            if(actor.getRole()==Account.Role.STUDENT)throw error(HttpStatus.FORBIDDEN,"Management access is required.");
            campus.assigned(actor,club,actor.getRole());
        }
        return actor;
    }

    private BudgetRequest budgetRequest(UUID club,UUID request,boolean lock) {
        return sql.sql("select year,amount,status from budget_requests where id=:id and club_id=:c"+(lock?" for update":""))
                .param("id",request).param("c",club).query(BudgetRequest.class).optional()
                .orElseThrow(()->error(HttpStatus.NOT_FOUND,"Budget request not found."));
    }

    private BigDecimal lockBudget(UUID club,int year) {
        return sql.sql("select allocation from club_budgets where club_id=:c and year=:y for update")
                .param("c",club).param("y",year).query(BigDecimal.class).optional()
                .orElseThrow(()->error(HttpStatus.CONFLICT,"Ask a campus administrator to allocate a budget first."));
    }

    private BigDecimal committed(UUID club,int year) {
        return sql.sql("select coalesce(sum(amount),0) from budget_requests where club_id=:c and year=:y and status='APPROVED'")
                .param("c",club).param("y",year).query(BigDecimal.class).single();
    }

    private void audit(Account actor,String action,UUID target) {
        sql.sql("insert into audit_logs(id,institution_id,actor_id,action,target_id,request_id) values(:id,:i,:a,:s,:t,:requestId)")
                .param("id",UUID.randomUUID()).param("i",actor.getInstitutionId()).param("a",actor.getId())
                .param("s",action).param("t",target).param("requestId",org.slf4j.MDC.get("requestId")).update();
    }

    private static String cell(String value) {
        String safe=value.stripLeading();
        if(!safe.isEmpty()&&"=+-@".indexOf(safe.charAt(0))>=0)safe="'"+safe;
        return "\""+safe.replace("\"","\"\"")+"\"";
    }
    private static void require(Account actor,Account.Role role){
        if(actor.getRole()!=role)throw error(HttpStatus.FORBIDDEN,"This finance action is outside your role.");
    }
    private static ResponseStatusException error(HttpStatus status,String detail){return new ResponseStatusException(status,detail);}
    record FinanceBook(BigDecimal allocation,BigDecimal remaining,BigDecimal spent,List<RequestRow> requests) {}
    record RequestRow(UUID id,String title,String category,BigDecimal amount,String status,String decisionNote,BigDecimal spent) {}
    record BudgetRequest(int year,BigDecimal amount,String status) {}
    record Allocation(@Min(2000) @Max(2200) int year,@NotNull @DecimalMin("0.00") @Digits(integer=10,fraction=2) BigDecimal amount) {}
    record Request(@Min(2000) @Max(2200) int year,UUID eventId,@NotBlank @Size(max=140) String title,@NotBlank @Size(max=60) String category,
                   @NotNull @DecimalMin("0.01") @Digits(integer=10,fraction=2) BigDecimal amount) {}
    record Decision(@NotNull Boolean approve,@Size(max=500) String note) {}
    record Expense(@NotNull @DecimalMin("0.01") @Digits(integer=10,fraction=2) BigDecimal amount,
                   @NotBlank @Size(max=500) String description,@NotNull @PastOrPresent LocalDate spentOn) {}
}
