import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const backend = process.env.SMOKE_API_URL ?? 'http://localhost:8090'
const mailpit = process.env.SMOKE_MAIL_URL ?? 'http://localhost:8025'
const password = process.env.DEMO_PASSWORD
assert.ok(password, 'Set DEMO_PASSWORD from the development environment.')
const unique = randomUUID().slice(0, 8)
const pass = 'Smoke-only-Long-Password-42'
const email = `smoke-${unique}@example.test`
const secondEmail = `smoke-${unique}-other@example.test`

async function call(path, { method = 'GET', data, access, cookie, expected = 200 } = {}) {
  const response = await fetch(backend + '/api/v1' + path, {
    method,
    headers: {
      'X-Club-Connect': '1', ...(data === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(access ? { Authorization: 'Bearer ' + access } : {}), ...(cookie ? { Cookie: cookie } : {}),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  })
  const result = await response.text()
  assert.equal(response.status, expected, `${method} ${path}: ${result}`)
  return { body: result ? JSON.parse(result) : null, cookie: response.headers.get('set-cookie')?.split(';')[0] }
}
const login=(email, password, expected=200)=>call('/auth/login',{method:'POST',data:{email,password},expected})
async function messageToken(recipient, subjectPattern) {
  for(let attempt=0; attempt<12; attempt++){
    const inbox=await fetch(mailpit+'/api/v1/messages').then(r=>r.json())
    const summary=inbox.messages.find(m=>m.To.some(to=>to.Address===recipient)&&subjectPattern.test(m.Subject))
    if(summary){
      const message=await fetch(mailpit+'/api/v1/message/'+summary.ID).then(r=>r.json())
      const token=message.Text.match(/#token=([A-Za-z0-9_-]{43})/)?.[1]
      assert.ok(token,'Expected a verification or reset email token.')
      return token
    }
    await new Promise(resolve=>setTimeout(resolve,300))
  }
  throw new Error('Expected email did not arrive in Mailpit.')
}
async function student(address){
  await call('/auth/register',{method:'POST',data:{institution:'demo',email:address,password:pass,name:'Workflow Tester',role:'SUPER_ADMIN'},expected:202})
  await login(address,pass,403)
  const token=await messageToken(address,/Verify/)
  await call('/auth/verify',{method:'POST',data:{token},expected:204})
  const session=await login(address,pass)
  assert.equal(session.body.profile.role,'STUDENT')
  return session
}

console.log('Verifying student signup and email delivery through Mailpit')
const one=await student(email)
const two=await student(secondEmail)
const head=await login('head@demo.clubconnect.test',password)
const faculty=await login('faculty@demo.clubconnect.test',password)
const admin=await login('admin@demo.clubconnect.test',password)
assert.equal(head.body.profile.role,'CLUB_HEAD')
assert.equal(faculty.body.profile.role,'FACULTY_COORDINATOR')
assert.equal(admin.body.profile.role,'SUPER_ADMIN')
const studentAccess=one.body.accessToken
const headAccess=head.body.accessToken
const facultyAccess=faculty.body.accessToken
const clubs=(await call('/management/clubs',{access:headAccess})).body
assert.equal(clubs.length,1)
const facultyClubs=(await call('/management/clubs',{access:facultyAccess})).body
const unauthorizedClub=facultyClubs.find(c=>c.id!==clubs[0].id)
assert.ok(unauthorizedClub)
const clubId=clubs[0].id
await call('/clubs/'+clubId+'/membership',{method:'POST',access:studentAccess,expected:204})
const applications=(await call('/management/memberships',{access:headAccess})).body
assert.ok(applications.some(x=>x.accountId===one.body.profile.id))
await call('/management/clubs/'+clubId+'/memberships/'+one.body.profile.id,{method:'POST',access:headAccess,data:{approve:true},expected:204})
assert.equal((await call('/me/memberships',{access:studentAccess})).body[0].status,'JOINED')
console.log('Verifying role assignments, scope, approvals and concurrent registration')
const inHours=(hours)=>new Date(Date.now()+hours*3600000).toISOString()
const draft={clubId,title:'Workflow '+unique,description:'Automated workflow test',venue:'Demo classroom',category:'Technical',startsAt:inHours(26),endsAt:inHours(28),deadline:inHours(24),capacity:1,points:5,certificate:true}
await call('/management/events',{method:'POST',access:studentAccess,data:draft,expected:403})
await call('/management/events',{method:'POST',access:headAccess,data:{...draft,clubId:unauthorizedClub.id},expected:403})
const {id}= (await call('/management/events',{method:'POST',access:headAccess,data:draft,expected:201})).body
const transition=(action,access,expected=204)=>call('/management/events/'+id+'/'+action,{method:'POST',access,data:{},expected})
await transition('submit',headAccess)
await transition('approve',headAccess,403)
await transition('approve',facultyAccess)
await transition('publish',headAccess)
assert.ok((await call('/public/demo/events')).body.some(e=>e.id===id))
const path='/events/'+id+'/registration'
const contenders=[studentAccess,two.body.accessToken]
const results=await Promise.all(contenders.map(access=>call(path,{method:'POST',access})))
assert.deepEqual(results.map(x=>x.body.status).sort(),['REGISTERED','WAITLISTED'])
const winner=results.findIndex(x=>x.body.status==='REGISTERED')
await call(path,{method:'DELETE',access:contenders[winner],expected:204})
const promoted=await call('/me/registrations',{access:contenders[1-winner]})
assert.equal(promoted.body.find(x=>x.eventId===id).status,'REGISTERED')
const repeated=await call(path,{method:'POST',access:contenders[1-winner]})
assert.equal(repeated.body.status,'REGISTERED')
await call(path,{method:'DELETE',access:contenders[1-winner],expected:204})
const notices=await call('/me/notifications',{access:studentAccess})
assert.ok(notices.body.length>=2)
await call('/me/notifications/read',{method:'POST',access:studentAccess,expected:204})
assert.ok((await call('/me/notifications',{access:studentAccess})).body.every(n=>n.readAt))
console.log('Verifying refresh rotation, logout and password reset')
const refreshed=await call('/auth/refresh',{method:'POST',cookie:one.cookie})
assert.notEqual(refreshed.cookie,one.cookie)
await call('/auth/refresh',{method:'POST',cookie:one.cookie,expected:401})
await call('/auth/logout',{method:'POST',cookie:refreshed.cookie,expected:204})
await call('/auth/me',{access:refreshed.body.accessToken,expected:401})
await call('/auth/forgot',{method:'POST',data:{email},expected:202})
const resetToken=await messageToken(email,/Reset/)
await call('/auth/reset',{method:'POST',data:{token:resetToken,password:pass+'x'},expected:204})
await call('/auth/reset',{method:'POST',data:{token:resetToken,password:pass+'y'},expected:400})
assert.equal((await login(email,pass+'x')).body.profile.role,'STUDENT')
console.log('Campus API smoke test passed.')

console.log('Verifying attendance, point award and PDF certificate issuance')
const start=Date.now()+22000
const live=(await call('/management/events',{
  method:'POST',access:headAccess,expected:201,
  data:{...draft,title:'Attendance '+unique,startsAt:new Date(start).toISOString(),endsAt:new Date(start+180000).toISOString(),deadline:new Date(start-1500).toISOString()}
})).body.id
for(const [action,access] of [['submit',headAccess],['approve',facultyAccess],['publish',headAccess]])
  await call('/management/events/'+live+'/'+action,{method:'POST',access,data:{},expected:204})
const attendee=two.body.accessToken
await call('/events/'+live+'/registration',{method:'POST',access:attendee})
const manage='/management/events/'+live
await call(manage+'/attendance/open',{method:'POST',access:headAccess,expected:409})
await new Promise(resolve=>setTimeout(resolve,Math.max(0,start-Date.now()+350)))
const attendance=(await call(manage+'/attendance/open',{method:'POST',access:headAccess})).body
assert.ok(attendance.image.length>100)
await call('/attendance/check-in',{method:'POST',access:attendee,data:{token:attendance.token+'X'},expected:400})
await call('/attendance/check-in',{method:'POST',access:attendee,data:{token:attendance.token},expected:204})
await call('/attendance/check-in',{method:'POST',access:attendee,data:{token:attendance.token},expected:409})
await call(manage+'/complete',{method:'POST',access:headAccess,expected:204})
await call(manage+'/complete',{method:'POST',access:headAccess,expected:204})
const progress=(await call('/me/participation',{access:attendee})).body
assert.equal(progress.totalPoints,5)
assert.equal(progress.attendance.find(x=>x.eventId===live).points,5)
const issued=(await call('/me/certificates',{access:attendee})).body.find(c=>c.title==='Attendance '+unique)
assert.ok(issued)
const download=await fetch(backend+'/api/v1/me/certificates/'+issued.id+'/download',{headers:{Authorization:'Bearer '+attendee}})
assert.equal(download.status,200)
const bytes=Buffer.from(await download.arrayBuffer())
assert.equal(bytes.subarray(0,4).toString(),'%PDF')
const digest=(await import('node:crypto')).createHash('sha256').update(bytes).digest('hex')
const verification=(await call('/public/certificates/'+issued.id)).body
assert.equal(verification.valid,true)
assert.equal(verification.sha256,digest)
assert.equal(Object.hasOwn(verification,'displayName'),false)
await call('/management/certificates/'+issued.id+'/revoke',{method:'POST',access:headAccess,expected:403})
await call('/management/certificates/'+issued.id+'/revoke',{method:'POST',access:admin.body.accessToken,expected:204})
assert.equal((await call('/public/certificates/'+issued.id)).body.valid,false)
await call('/me/certificates/'+issued.id+'/download',{access:attendee,expected:410})
console.log('Attendance, points, PDF integrity, verification and revocation passed.')

console.log('Verifying campus administration, search and recommendations')
const profilePatch={displayName:'Updated Workflow Student',department:'Computing',interests:'technical, software'}
await call('/me/profile',{method:'PUT',access:attendee,data:profilePatch})
assert.equal((await call('/me/profile',{access:attendee})).body.department,'Computing')
await call('/clubs/'+clubId+'/membership',{method:'POST',access:attendee,expected:204})
await call('/management/clubs/'+clubId+'/memberships/'+two.body.profile.id,{method:'POST',access:headAccess,data:{approve:true},expected:204})
const rec=(await call('/me/recommendations',{access:attendee})).body
assert.ok(rec.some(r=>r.score>0))
assert.ok(rec.every(r=>r.item.id!==clubId))
const search=(await call('/public/demo/search?q=Computing&type=club')).body
assert.ok(search.some(r=>r.id===clubId))
const answer=(await call('/assistant',{method:'POST',access:attendee,data:{question:'What technical clubs are available?'}})).body
assert.ok(answer.sources.some(r=>r.id===clubId))
assert.equal(answer.mode,'search')
const administrator=admin.body.accessToken
await call('/admin/accounts',{access:attendee,expected:403})
assert.ok((await call('/admin/accounts',{access:administrator})).body.some(account=>account.id===two.body.profile.id))
const audit=(await call('/admin/audit',{access:administrator})).body
assert.ok(audit.some(row=>row.action==='CERTIFICATE_REVOKED'))

console.log('Verifying scoped WebSocket delivery')
const connected=Promise.withResolvers()
const alert=Promise.withResolvers()
const socketPath='/api/v1/public/notifications/socket'
const ticket=(await call('/me/notifications/ticket',{method:'POST',access:attendee})).body.ticket
const ws=new WebSocket(backend.replace(/^http/,'ws')+socketPath+'?ticket='+ticket)
ws.addEventListener('message',event=>{
  const type=JSON.parse(event.data).type
  if(type==='notifications.connected')connected.resolve()
  if(type==='notifications.changed')alert.resolve()
})
ws.addEventListener('error',()=>connected.reject(new Error('WebSocket connection failed.')))
const within=(promise)=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error('WebSocket response timed out.')),5000)
  promise.then(value=>{clearTimeout(timer);resolve(value)},error=>{clearTimeout(timer);reject(error)})
})
try{
  await within(connected.promise)
  const demoEvent='b6929497-407b-4e5f-b125-e2537db21002'
  await call('/events/'+demoEvent+'/registration',{method:'POST',access:attendee})
  await within(alert.promise)
  await call('/events/'+demoEvent+'/registration',{method:'DELETE',access:attendee,expected:204})
}finally{ws.close()}
console.log('Administration, discovery and live notification verification passed.')

console.log('Verifying anonymous feedback and membership-only discussions')
const rating={rating:5,organization:4,quality:5,venue:4,anonymous:true,comment:'Helpful demo',suggestions:'Allow more practice'}
await call('/events/'+live+'/feedback',{method:'PUT',access:attendee,data:rating,expected:204})
await call('/events/'+live+'/feedback',{method:'PUT',access:studentAccess,data:rating,expected:401})
const report=(await call(manage+'/feedback',{access:headAccess})).body
assert.equal(report.statistics.responses,1)
assert.equal(report.comments[0].author,null)
assert.deepEqual(report.distribution,[{rating:5,total:1}])
const thread=(await call('/clubs/'+clubId+'/discussions',{method:'POST',access:attendee,data:{title:'Private thread '+unique,body:'Members only',publicVisible:false},expected:201})).body
await call('/discussions/'+thread.id+'/comments',{method:'POST',access:attendee,data:{body:'Test reply'},expected:204})
await call('/discussions/'+thread.id+'/reaction',{method:'PUT',access:attendee,data:{active:true},expected:204})
await call('/discussions/'+thread.id+'/pin',{method:'PUT',access:headAccess,data:{active:true},expected:204})
assert.equal((await call('/clubs/'+clubId+'/discussions',{access:headAccess})).body.find(p=>p.id===thread.id).reactions,1)
assert.equal((await call('/discussions/'+thread.id+'/comments',{access:attendee})).body.length,1)
await call('/discussions/'+thread.id+'/reports',{method:'POST',access:attendee,data:{reason:'Test moderation'},expected:204})
await call('/discussions/'+thread.id+'/post',{method:'DELETE',access:headAccess,expected:204})
await call('/discussions/'+thread.id+'/comments',{access:attendee,expected:404})

console.log('Verifying recruitment and budget workflows')
const opening=(await call('/management/recruitment',{method:'POST',access:headAccess,expected:201,data:{
  clubId,title:'Recruitment '+unique,description:'Test opening',skills:'Java',eligibility:'Students',questions:'Why join?',vacancies:1,deadline:inHours(48),
}})).body
assert.ok((await call('/public/demo/recruitment')).body.some(row=>row.id===opening.id))
const applied=(await call('/recruitment/'+opening.id+'/applications',{method:'POST',access:attendee,data:{answers:'I can help run workshops.'},expected:201})).body
const reviewPath='/management/recruitment/'+opening.id+'/applications'
await call(reviewPath,{access:attendee,expected:403})
await call(reviewPath+'/'+applied.id+'/decision',{method:'POST',access:headAccess,data:{status:'UNDER_REVIEW',note:'Private note'},expected:204})
await call(reviewPath+'/'+applied.id+'/decision',{method:'POST',access:headAccess,data:{status:'SHORTLISTED'},expected:204})
await call(reviewPath+'/'+applied.id+'/decision',{method:'POST',access:headAccess,data:{status:'INTERVIEW_SCHEDULED',interviewAt:inHours(12),interviewLocation:'Demo Lab'},expected:204})
const studentApplication=(await call('/me/recruitment',{access:attendee})).body.find(x=>x.id===applied.id)
assert.equal(studentApplication.status,'INTERVIEW_SCHEDULED')
assert.equal(studentApplication.interviewLocation,'Demo Lab')
assert.equal(Object.hasOwn(studentApplication,'reviewNote'),false)

const finance='/management/clubs/'+clubId+'/finance'
const year=2100
await call(finance+'/allocation',{method:'PUT',access:administrator,data:{year,amount:'999999.99'},expected:204})
const request=(await call(finance+'/requests',{method:'POST',access:headAccess,data:{year,title:'Equipment '+unique,category:'Supplies',amount:'95.75'},expected:201})).body
await call(finance+'/requests/'+request.id+'/decision',{method:'POST',access:headAccess,data:{approve:true},expected:403})
await call(finance+'/requests/'+request.id+'/decision',{method:'POST',access:facultyAccess,data:{approve:true},expected:204})
await call(finance+'/requests/'+request.id+'/expenses',{method:'POST',access:headAccess,data:{amount:'90.25',description:'Cables',spentOn:new Date(Date.now()-86400000).toISOString().slice(0,10)},expected:204})
await call(finance+'/requests/'+request.id+'/expenses',{method:'POST',access:headAccess,data:{amount:'6.00',description:'Over budget',spentOn:new Date(Date.now()-86400000).toISOString().slice(0,10)},expected:409})
const ledger=(await call(finance+'?year='+year,{access:administrator})).body
assert.equal(ledger.requests.find(r=>r.id===request.id).spent,90.25)
assert.equal((await fetch(backend+'/api/v1'+finance+'/csv?year='+year,{headers:{Authorization:'Bearer '+headAccess}})).headers.get('content-type').startsWith('text/csv'),true)
console.log('Community, recruitment, and finance verification passed.')

console.log('Verifying scoped uploads, analytics and account sessions')
const resume='/attachments/RESUME/'+applied.id
const invalid=new FormData()
invalid.append('file',new Blob(['MZ invalid file'],{type:'application/pdf'}),'resume.pdf')
const sendFile=(path,access,body)=>fetch(backend+'/api/v1'+path,{method:'PUT',headers:{Authorization:'Bearer '+access},body})
assert.equal((await sendFile(resume,attendee,invalid)).status,400)
const valid=new FormData()
valid.append('file',new Blob([bytes],{type:'application/pdf'}),'resume.pdf')
assert.equal((await sendFile(resume,attendee,valid)).status,200)
const resumeDownload=await fetch(backend+'/api/v1'+resume,{headers:{Authorization:'Bearer '+headAccess}})
assert.equal(resumeDownload.status,200)
assert.equal(Buffer.compare(Buffer.from(await resumeDownload.arrayBuffer()),bytes),0)
assert.equal((await fetch(backend+'/api/v1'+resume,{headers:{Authorization:'Bearer '+facultyAccess}})).status,403)
assert.ok((await call('/analytics/student',{access:attendee})).body.some(row=>row.points===5))
const analytics=(await call('/analytics/management?club='+clubId,{access:headAccess})).body
assert.ok(analytics.attendance>=1)
await call('/analytics/management',{access:attendee,expected:403})
const sessions=(await call('/auth/sessions',{access:attendee})).body
assert.equal(sessions.filter(row=>row.current).length,1)
const extra=await login(secondEmail,pass)
const extras=(await call('/auth/sessions',{access:attendee})).body
await call('/auth/sessions/'+extras.find(row=>!row.current).id,{method:'DELETE',access:attendee,expected:204})
await call('/auth/me',{access:extra.body.accessToken,expected:401})
await call('/auth/password',{method:'PUT',access:attendee,data:{current:pass,replacement:pass+'new'},expected:204})
await call('/auth/me',{access:attendee,expected:401})
assert.equal((await login(secondEmail,pass+'new')).body.profile.role,'STUDENT')
console.log('Upload validation, private downloads, analytics and session management passed.')

console.log('Verifying draft edits and event cancellation')
const cancelEvent=(await call('/management/events',{method:'POST',access:headAccess,expected:201,data:{...draft,title:'Before edit '+unique}})).body.id
const editedTitle='After edit '+unique
await call('/management/events/'+cancelEvent,{method:'PUT',access:headAccess,data:{...draft,title:editedTitle},expected:204})
assert.ok((await call('/management/events',{access:headAccess})).body.some(event=>event.id===cancelEvent&&event.title===editedTitle))
for(const [action,access] of [['submit',headAccess],['approve',facultyAccess],['publish',headAccess]])
  await call('/management/events/'+cancelEvent+'/'+action,{method:'POST',access,data:{},expected:204})
const reentered=(await login(secondEmail,pass+'new')).body.accessToken
await call('/events/'+cancelEvent+'/registration',{method:'POST',access:reentered})
await call('/management/events/'+cancelEvent+'/cancel',{method:'POST',access:headAccess,data:{note:'Venue unavailable'},expected:204})
const cancelled=(await call('/me/registrations',{access:reentered})).body.find(row=>row.eventId===cancelEvent)
assert.equal(cancelled.status,'CANCELLED')
assert.equal(cancelled.reason,'Venue unavailable')
assert.equal((await call('/public/demo/events')).body.some(event=>event.id===cancelEvent),false)
assert.ok((await call('/admin/audit',{access:administrator})).body.some(row=>row.action==='EVENT_CANCELLED'&&typeof row.requestId==='string'))
console.log('Event editing, cancellation, notification and audit correlation passed.')
