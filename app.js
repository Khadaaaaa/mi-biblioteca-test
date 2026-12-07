/* Mi Biblioteca — interfaz inicial */
const SUPABASE_URL = "https://rqztuxfmjbbaqhihofvx.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_fKFQoF9IzYtEqew47r5BVg_TX6bTkUz";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const app = document.getElementById("app");
const modal = document.getElementById("modal");
const modalContent = document.getElementById("modal-content");
const toastEl = document.getElementById("toast");
const colors = ["#FADADD","#F8CFE0","#F7D6E8","#EADCF8","#DCCFF5","#D7DDFB","#D6E8FF","#CDEBF7","#C9F0EA","#D5F2D5","#E5F2C9","#F8F0C9","#FFE4C7","#FFD9B8","#F6D5C8","#E8DCCB","#DCE3E8","#E6D9F2"];
function pastelColor(hex){const n=hex.replace("#","");const rgb=[0,2,4].map(i=>parseInt(n.slice(i,i+2),16));return "#"+rgb.map(v=>Math.round(v+(255-v)*0.62).toString(16).padStart(2,"0")).join("").toUpperCase()}
const savedSortMode = localStorage.getItem("miBibliotecaSortMode");
const savedFolderSortMode = localStorage.getItem("miBibliotecaFolderSortMode");
const validFolderSortModes = ["az-numeric","za","newest","oldest"];
const savedSidebarState = localStorage.getItem("miBibliotecaSidebarCollapsed_v2");
const validSortModes = ["newest","oldest","az-numeric","za"];
let adminSortMode="role", adminUserSearch="", activityLogs=[];
let currentUser = null, currentProfile = null, isAdmin = false, isCreator = false, adminUsers = [], subjects = [], summaries = [], academicYearGroups = [], academicSemesterGroups = [], favoriteSummaryIds = new Set(), favoriteSubjectIds = new Set(), subjectProgressById = new Map(), academicRecords = [], activeSubject = null, viewMode = "grid", searchTerm = "", sortMode = validSortModes.includes(savedSortMode) ? savedSortMode : "az-numeric", folderSortMode = validFolderSortModes.includes(savedFolderSortMode) ? savedFolderSortMode : "az-numeric", statusFilter = "", fileTypeFilter = "", tagFilter = "", showTrash = false, currentSection = "library", sidebarCollapsed = savedSidebarState === null ? true : savedSidebarState === "true";
let calendarCursor = new Date(new Date().getFullYear(),new Date().getMonth(),1), selectedCalendarDate = new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate());
let googleCalendarStatus={loaded:false,connected:false,google_email:null,loading:false};
let calendarEvents=[], calendarPeriods=[], calendarEventCopies=[], calendarNotifications=[], calendarStatusFilter="all", calendarScopeFilter="all", calendarPeriodFilter="", calendarSearchTerm="", calendarPeriodSearchTerm="";
let toastTimer;
let notificationsRealtimeChannel=null;
let notificationSelectionMode=false, selectedNotificationIds=new Set();

function toast(message){toastEl.textContent=message;toastEl.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastEl.classList.remove("show"),2800)}
function esc(value=""){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function userPreferenceKey(key){return "miBiblioteca_"+key+"_"+(currentUser?.id||"guest")}
function getHomeSectionState(){try{return JSON.parse(localStorage.getItem(userPreferenceKey("homeSections"))||"{}")}catch{return {}}}
function setHomeSectionState(section,expanded){const state=getHomeSectionState();state[section]=expanded;localStorage.setItem(userPreferenceKey("homeSections"),JSON.stringify(state))}
function homeSectionOpen(section){return getHomeSectionState()[section]===true}
function getAcademicGroupState(){try{return JSON.parse(localStorage.getItem(userPreferenceKey("academicGroups"))||"{}")}catch{return {}}}
function academicGroupOpen(type,id){return getAcademicGroupState()[type+":"+id]===true}
function setAcademicGroupState(type,id,expanded){const state=getAcademicGroupState();state[type+":"+id]=expanded;localStorage.setItem(userPreferenceKey("academicGroups"),JSON.stringify(state))}
function naturalNameSort(a,b){return String(a.name||"").localeCompare(String(b.name||""),"es",{numeric:true,sensitivity:"base"})}
function sortFolders(items){return [...items].sort((a,b)=>folderSortMode==="za"?naturalNameSort(b,a):folderSortMode==="newest"?new Date(b.created_at||0)-new Date(a.created_at||0):folderSortMode==="oldest"?new Date(a.created_at||0)-new Date(b.created_at||0):naturalNameSort(a,b))}
function dateLabel(value){return new Intl.DateTimeFormat("es-UY",{day:"2-digit",month:"short",year:"numeric"}).format(new Date(value))}
function calendarDateKey(date){const y=date.getFullYear(),m=String(date.getMonth()+1).padStart(2,"0"),d=String(date.getDate()).padStart(2,"0");return `${y}-${m}-${d}`}
function calendarMonthTitle(date){return new Intl.DateTimeFormat("es-UY",{month:"long",year:"numeric"}).format(date).replace(/^./,c=>c.toLocaleUpperCase("es-UY"))}
function calendarTodayKey(){return calendarDateKey(new Date())}
function calendarMaxDateKey(){const now=new Date();return now.getMonth()>=10?`${now.getFullYear()+1}-04-30`:`${now.getFullYear()}-12-31`}
function calendarDateFromKey(value){const [y,m,d]=value.split("-").map(Number);return new Date(y,m-1,d)}
function calendarFormatDate(value,opts={day:"2-digit",month:"short",year:"numeric"}){return new Intl.DateTimeFormat("es-UY",opts).format(calendarDateFromKey(value))}
function calendarEventMatchesFilters(event){
  const today=calendarTodayKey(),q=calendarSearchTerm.trim().toLocaleLowerCase("es");
  if(calendarStatusFilter==="pending"&&event.ends_on<today)return false;
  if(calendarStatusFilter==="past"&&event.ends_on>=today)return false;
  if(calendarScopeFilter!=="all"&&event.scope!==calendarScopeFilter)return false;
  if(calendarPeriodFilter){const period=calendarPeriods.find(p=>p.id===calendarPeriodFilter);if(!period||event.starts_on<period.starts_on||event.ends_on>period.ends_on)return false}
  if(q&&!([event.title,event.description,event.category].join(" ").toLocaleLowerCase("es").includes(q)))return false;
  return true;
}
function calendarGridMarkup(date){
  const year=date.getFullYear(),month=date.getMonth(),first=new Date(year,month,1),days=new Date(year,month+1,0).getDate(),offset=(first.getDay()+6)%7,rows=Math.ceil((offset+days)/7),todayKey=calendarTodayKey(),selectedKey=calendarDateKey(selectedCalendarDate),weekdays=["L","M","X","J","V","S","D"];
  let html=`<div class="calendar-weekdays">${weekdays.map(d=>`<span>${d}</span>`).join("")}</div><div class="calendar-days">`;
  for(let i=0;i<rows*7;i++){
    const day=i-offset+1;
    if(day<1||day>days){html+='<span class="calendar-day-empty" aria-hidden="true"></span>';continue}
    const key=calendarDateKey(new Date(year,month,day)),classes=["calendar-day"],dayEvents=calendarEvents.filter(e=>calendarEventMatchesFilters(e)&&e.starts_on<=key&&e.ends_on>=key),dayPeriods=calendarPeriods.filter(p=>p.starts_on<=key&&p.ends_on>=key),primaryPeriod=dayPeriods[0];
    if(key===todayKey)classes.push("is-today");
    if(key===selectedKey)classes.push("is-selected");
    if(primaryPeriod)classes.push("has-period");
    const periodStyle=primaryPeriod?`--period-day-color:${pastelColor(primaryPeriod.color||"#DCCFF5")};--period-edge-color:${primaryPeriod.color||"#DCCFF5"}`:"";
    const periodTitle=dayPeriods.map(p=>p.name).join(", ");
    html+=`<button type="button" class="${classes.join(" ")}" style="${periodStyle}" data-calendar-day="${key}" title="${esc(periodTitle)}" aria-label="${day} de ${calendarMonthTitle(date)}${periodTitle?", período: "+esc(periodTitle):""}" aria-pressed="${key===selectedKey}"><span>${day}</span><span class="calendar-day-indicators">${dayPeriods.slice(0,3).map(p=>`<i style="--period-dot-color:${esc(p.color||"#DCCFF5")}" title="${esc(p.name)}"></i>`).join("")}</span>${dayEvents.length?`<i class="calendar-day-marker" aria-label="${dayEvents.length} eventos">${dayEvents.length>3?"3+":dayEvents.length}</i>`:""}</button>`;
  }
  return html+"</div>";
}
function calendarEventCardMarkup(event){
  const scopeLabel=event.scope==="global"?"Global · Mi Biblioteca":"Personal",isPast=event.ends_on<calendarTodayKey(),matchingPeriods=calendarPeriods.filter(p=>event.starts_on>=p.starts_on&&event.ends_on<=p.ends_on),eventCopy=calendarEventCopies.find(c=>c.global_event_id===event.id&&c.user_id===currentUser.id);
  const canManage=event.scope==="personal"||isAdmin||isCreator,canEdit=canManage&&!isPast;
  return `<article class="calendar-event-card" style="--event-color:${esc(event.color||"#DCCFF5")}"><div class="calendar-event-accent"></div><div class="calendar-event-copy"><div class="calendar-event-meta"><span>${esc(event.category)}</span><span>${scopeLabel}</span><span class="calendar-event-status ${isPast?"is-past":"is-pending"}">${isPast?"Pasado":"Pendiente"}</span>${eventCopy?'<span class="calendar-event-period-tag">Agendado por vos</span>':""}${matchingPeriods.map(p=>`<span class="calendar-event-period-tag">${esc(p.name)}</span>`).join("")}</div><strong>${esc(event.title)}</strong><p>${calendarFormatDate(event.starts_on)}${event.ends_on!==event.starts_on?" – "+calendarFormatDate(event.ends_on):""}${!event.all_day&&event.starts_at?" · "+String(event.starts_at).slice(0,5)+(event.ends_at?" – "+String(event.ends_at).slice(0,5):""):" · Todo el día"}</p>${event.description?`<p class="calendar-event-description">${esc(event.description)}</p>`:""}</div><div class="calendar-event-actions">${event.scope==="global"&&!eventCopy?`<button type="button" class="btn secondary" data-copy-global-event="${event.id}">Agendar en mi calendario</button>`:""}${canManage?`${canEdit?`<button type="button" class="btn ghost" data-edit-calendar-event="${event.id}">Editar</button>`:""}<button type="button" class="btn ghost" data-delete-calendar-event="${event.id}">Eliminar</button>`:""}</div></article>`;
}
function calendarPeriodDialog(period=null){
  const editing=!!period,today=calendarTodayKey(),minDate=(()=>{const d=new Date();d.setDate(d.getDate()+1);return calendarDateKey(d)})(),maxDate=calendarMaxDateKey();
  showModal(`<div class="modal-box"><span class="eyebrow">Organización académica</span><h2>${editing?"Editar período":"Nuevo período"}</h2><p class="muted">Elegí el nombre y las fechas que delimitan este período. Puede ser un semestre, trimestre, curso o etapa de exámenes.</p><form id="calendar-period-form"><div class="field"><label>Nombre</label><input name="name" maxlength="80" required value="${esc(period?.name||"")}" placeholder="Ej. Primer trimestre"></div><div class="field"><label>Fecha de inicio</label><input name="starts_on" type="date" min="${minDate}" max="${maxDate}" required value="${period?.starts_on||minDate}"></div><div class="field"><label>Fecha de fin</label><input name="ends_on" type="date" min="${minDate}" max="${maxDate}" required value="${period?.ends_on||minDate}"></div><div class="field"><label>Color del período</label><div class="calendar-period-color-control"><input name="color" type="color" value="${period?.color||"#DCCFF5"}"><span class="muted">Este color identificará los días del período en el calendario.</span></div></div><div class="modal-actions"><button type="button" class="btn ghost" id="cancel-calendar-period">Cancelar</button><button class="btn" type="submit">Guardar período</button></div></form></div>`);
  const form=document.getElementById("calendar-period-form");document.getElementById("cancel-calendar-period").onclick=closeModal;
  form.onsubmit=async e=>{e.preventDefault();const data={owner_id:currentUser.id,name:form.elements.name.value.trim(),starts_on:form.elements.starts_on.value,ends_on:form.elements.ends_on.value,color:form.elements.color.value,updated_at:new Date().toISOString()};if(!data.name)return toast("Ingresá un nombre para el período.");if(data.starts_on<minDate||data.ends_on<minDate||data.starts_on>maxDate||data.ends_on>maxDate)return toast("Las fechas del período deben estar entre mañana y "+calendarFormatDate(maxDate)+".");if(data.ends_on<data.starts_on)return toast("La fecha de fin no puede ser anterior al inicio.");const button=form.querySelector('button[type="submit"]');button.disabled=true;const result=editing?await db.from("calendar_periods").update(data).eq("id",period.id):await db.from("calendar_periods").insert(data);if(result.error){button.disabled=false;return toast(result.error.message)}closeModal();toast(editing?"Período actualizado":"Período creado");await refresh()};
}
function calendarEventDialog(event=null,defaultDate=null){
  const editing=!!event,canGlobal=isAdmin||isCreator,today=calendarTodayKey(),maxDate=calendarMaxDateKey(),tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);const tomorrowKey=calendarDateKey(tomorrow),suggested=defaultDate&&defaultDate>today&&defaultDate<=maxDate?defaultDate:tomorrowKey;
  const startValue=event?.starts_on||suggested,endValue=event?.ends_on||startValue,globalScope=event?.scope==="global";
  if(editing&&globalScope&&!canGlobal)return;
  showModal(`<div class="modal-box"><span class="eyebrow">Calendario</span><h2>${editing?"Editar evento":"Nuevo evento"}</h2><form id="calendar-event-form"><div class="field"><label>Título</label><input name="title" maxlength="120" required value="${esc(event?.title||"")}" placeholder="Ej. Parcial de programación"></div><div class="field"><label>Tipo de evento</label><select name="category"><option>Parcial</option><option>Examen</option><option>Entrega</option><option>Clase</option><option>Reunión</option><option>Otro</option></select></div><div class="field"><label>Visibilidad</label><select name="scope" ${editing?"disabled":""}><option value="personal">Personal</option>${canGlobal?'<option value="global">Global · Mi Biblioteca</option>':""}</select><small class="muted">${canGlobal?"Los eventos globales son visibles para todos los usuarios.":"Los eventos personales solo los ves vos."}</small></div><div class="calendar-form-date-row"><div class="field"><label>Desde</label><input name="starts_on" type="date" min="${tomorrowKey}" max="${maxDate}" required value="${startValue}"></div><div class="field"><label>Hasta</label><input name="ends_on" type="date" min="${tomorrowKey}" max="${maxDate}" required value="${endValue}"></div></div><label class="calendar-all-day"><input name="all_day" type="checkbox" ${event?.all_day===false?"":"checked"}> Todo el día</label><div class="calendar-form-date-row calendar-time-fields" ${event?.all_day===false?"":"hidden"}><div class="field"><label>Hora de inicio</label><input name="starts_at" type="time" value="${event?.starts_at?String(event.starts_at).slice(0,5):""}"></div><div class="field"><label>Hora de fin</label><input name="ends_at" type="time" value="${event?.ends_at?String(event.ends_at).slice(0,5):""}"></div></div><div class="field"><label>Descripción (opcional)</label><textarea name="description" rows="2" maxlength="500" placeholder="Detalles del evento…">${esc(event?.description||"")}</textarea></div><div class="modal-actions"><button type="button" class="btn ghost" id="cancel-calendar-event">Cancelar</button><button class="btn" type="submit">Guardar evento</button></div></form></div>`);
  const form=document.getElementById("calendar-event-form");form.elements.category.value=event?.category||"Otro";form.elements.scope.value=event?.scope||"personal";
  const allDay=form.elements.all_day,timeFields=form.querySelector(".calendar-time-fields");allDay.onchange=()=>{timeFields.hidden=allDay.checked};
  document.getElementById("cancel-calendar-event").onclick=closeModal;
  form.onsubmit=async e=>{e.preventDefault();const data={scope:editing?event.scope:form.elements.scope.value,owner_id:(editing?event.scope:form.elements.scope.value)==="global"?null:currentUser.id,title:form.elements.title.value.trim(),category:form.elements.category.value,starts_on:form.elements.starts_on.value,ends_on:form.elements.ends_on.value,all_day:allDay.checked,starts_at:allDay.checked?null:(form.elements.starts_at.value||null),ends_at:allDay.checked?null:(form.elements.ends_at.value||null),description:form.elements.description.value.trim()||null,updated_at:new Date().toISOString()};if(!data.title)return toast("Ingresá un título.");if(data.starts_on<=today)return toast("Los eventos deben comenzar a partir de mañana.");if(data.ends_on<data.starts_on)return toast("La fecha de fin no puede ser anterior al inicio.");if(data.ends_on>maxDate)return toast("La fecha supera el límite de planificación: "+calendarFormatDate(maxDate)+".");if(!data.all_day&&data.starts_on===data.ends_on&&data.starts_at&&data.ends_at&&data.ends_at<=data.starts_at)return toast("La hora de fin debe ser posterior a la de inicio.");const button=form.querySelector('button[type="submit"]');button.disabled=true;const result=editing?await db.from("calendar_events").update(data).eq("id",event.id):await db.from("calendar_events").insert({...data,created_by:currentUser.id}).select("id").single();if(result.error){button.disabled=false;return toast(result.error.message)}const savedEventId=editing?event.id:result.data?.id;if(data.scope==="personal"&&savedEventId)await syncGoogleCalendarEvent(savedEventId,"upsert");closeModal();toast(editing?"Evento actualizado":"Evento creado");await refresh()};
}
async function syncGoogleCalendarEvent(eventId,action="upsert",silent=false){
  try{
    const {data,error}=await db.functions.invoke("google-calendar-sync",{body:{event_id:eventId,action}});
    if(error)throw error;
    if(data?.error)throw new Error(data.error);
    return data||{synced:false};
  }catch(error){
    console.error("Google Calendar sync:",error);
    if(!silent)toast("El evento se guardó en Mi Biblioteca, pero no se pudo sincronizar con Google Calendar.");
    return {synced:false,error:error.message||"Error de sincronización"};
  }
}
async function syncAllPersonalCalendarEvents(){
  if(!currentUser||!googleCalendarStatus.connected)return;
  const {data,error}=await db.from("calendar_events").select("id").eq("scope","personal").eq("owner_id",currentUser.id);
  if(error){console.error("No se pudieron cargar los eventos para sincronizar:",error);return}
  let failures=0;
  for(const event of data||[]){const result=await syncGoogleCalendarEvent(event.id,"upsert",true);if(result.error)failures++}
  if(failures)toast("Google Calendar: no se pudieron sincronizar "+failures+" eventos. Revisá tu conexión.");
}
async function calendarDeleteEvent(id){const event=calendarEvents.find(e=>e.id===id);if(!event||!await confirmAction("¿Eliminar el evento \""+event.title+"\"?",{title:"Eliminar evento",confirmText:"Eliminar",danger:true}))return;if(event.scope==="personal"){const sync=await syncGoogleCalendarEvent(id,"delete");if(sync.error)return}const {error}=await db.from("calendar_events").delete().eq("id",id);if(error)return toast(error.message);toast("Evento eliminado");await refresh()}
async function calendarCopyGlobalEvent(id){
  const source=calendarEvents.find(e=>e.id===id);
  if(!source||source.scope!=="global")return;
  if(calendarEventCopies.some(c=>c.global_event_id===id&&c.user_id===currentUser.id))return toast("Ya agendaste este evento.");
  const personal={scope:"personal",owner_id:currentUser.id,created_by:currentUser.id,title:source.title,description:source.description,category:source.category,starts_on:source.starts_on,ends_on:source.ends_on,starts_at:source.starts_at,ends_at:source.ends_at,all_day:source.all_day,color:source.color,updated_at:new Date().toISOString()};
  const {data:created,error:createError}=await db.from("calendar_events").insert(personal).select("id").single();
  if(createError)return toast(createError.message);
  const {error:linkError}=await db.from("calendar_event_copies").insert({user_id:currentUser.id,global_event_id:source.id,personal_event_id:created.id,follow_global:true});
  if(linkError){await db.from("calendar_events").delete().eq("id",created.id);return toast(linkError.message)}
  await syncGoogleCalendarEvent(created.id,"upsert");
  toast("Evento agregado a tu calendario personal.");
  await refresh();
}

function updateNotificationsRealtimeUI(){
  const unread=unreadNotificationsCount();
  const badge=document.querySelector("#notifications-center-button .top-notification-count");
  if(badge){badge.textContent=unread;badge.hidden=!unread}
  const calendarButton=document.querySelector("#calendar-notifications");
  if(calendarButton){
    const count=unreadNotificationsCount("calendar");
    calendarButton.innerHTML="Notificaciones "+(count?'<span class="notification-count">'+count+'</span>':"");
  }
  if(modalContent?.querySelector(".calendar-notifications-box")){
    const filter=modalContent.querySelector("#show-all-notifications")?"calendar":"all";
    notificationsCenterDialog(filter);
  }
}
function subscribeToNotifications(){
  if(!currentUser)return;
  if(notificationsRealtimeChannel){void db.removeChannel(notificationsRealtimeChannel);notificationsRealtimeChannel=null}
  const userId=currentUser.id;
  let channel=db.channel("notifications-"+userId)
    .on("postgres_changes",{event:"*",schema:"public",table:"notifications",filter:"user_id=eq."+userId},payload=>{
      if(currentUser?.id!==userId)return;
      const row=payload.eventType==="DELETE"?payload.old:payload.new;
      if(!row?.id)return;
      const index=calendarNotifications.findIndex(n=>n.id===row.id);
      if(payload.eventType==="DELETE"){
        if(index>=0)calendarNotifications.splice(index,1);
      }else if(row.user_id===userId){
        if(index>=0)calendarNotifications[index]={...calendarNotifications[index],...row};
        else calendarNotifications.unshift(row);
        calendarNotifications.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
      }
      updateNotificationsRealtimeUI();
    });
  if(isAdmin){
    channel=channel.on("postgres_changes",{event:"UPDATE",schema:"public",table:"notifications",filter:"sent_by=eq."+userId},()=>{
      if(currentUser?.id===userId&&document.getElementById("admin-broadcast-history"))void adminBroadcastCenterPanel();
    });
  }
  notificationsRealtimeChannel=channel.subscribe();
}
function unsubscribeFromNotifications(){
  if(notificationsRealtimeChannel){void db.removeChannel(notificationsRealtimeChannel);notificationsRealtimeChannel=null}
}

function notificationIsCalendar(n){return String(n?.type||"").startsWith("calendar_global_event_")}
function unreadNotificationsCount(filter="all"){return calendarNotifications.filter(n=>!n.read_at&&(filter==="all"||notificationIsCalendar(n))).length}
async function adminBroadcastCenterPanel(){
 if(!isAdmin)return;const host=document.getElementById("admin-broadcast-center-panel");if(!host)return;
 host.innerHTML='<div class="admin-broadcast-head"><div><strong>Notificaciones grupales</strong><p class="muted">Mensajes enviados a varios usuarios.</p></div><button type="button" class="btn" id="open-admin-broadcast">Notificar a Todos</button></div><div id="admin-broadcast-history" class="admin-broadcast-history"><p class="muted">Cargando historial…</p></div>';
 document.getElementById("open-admin-broadcast").onclick=adminBroadcastDialog;
 const {data,error}=await db.from("notifications").select("id,user_id,title,message,data,read_at,created_at,sent_by").eq("type","admin_message").eq("sent_by",currentUser.id).order("created_at",{ascending:false}).limit(500);
 const history=document.getElementById("admin-broadcast-history");if(!history)return;if(error){history.textContent=error.message;return}
 const batches=new Map();(data||[]).filter(n=>n.data?.batch_id).forEach(n=>{if(!batches.has(n.data.batch_id))batches.set(n.data.batch_id,[]);batches.get(n.data.batch_id).push(n)});
 const groups=[...batches.values()].sort((x,y)=>new Date(y[0].created_at)-new Date(x[0].created_at));
 history.innerHTML=groups.length?groups.map(g=>{const f=g[0],read=g.filter(n=>n.read_at).length;return `<details class="admin-broadcast-history-item"><summary><span><strong>${esc(f.title)}</strong><small>${esc(f.data?.audience_label||"Grupo")} · ${g.length} destinatarios · ${read} leídas · ${g.length-read} sin leer</small></span><time>${new Intl.DateTimeFormat("es-UY",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}).format(new Date(f.created_at))}</time></summary><p>${esc(f.message)}</p><div class="admin-broadcast-recipients">${g.map(n=>{const u=adminUsers.find(x=>x.id===n.user_id),name=u?([u.first_name,u.last_name].filter(Boolean).join(" ")||u.email):"Usuario";return `<span>${esc(name)} · ${n.read_at?"Leída":"No leída"}${n.read_at?" · "+new Intl.DateTimeFormat("es-UY",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}).format(new Date(n.read_at)):""}</span>`}).join("")}</div></details>`}).join(""):'<p class="muted">Todavía no enviaste notificaciones grupales.</p>';
}
async function adminBroadcastDialog(){
 if(!isAdmin)return;const recipients=adminUsers.filter(u=>u.is_active&&u.role!=="admin"),students=recipients.filter(u=>u.role==="student"),creators=recipients.filter(u=>u.role==="creator");
 showModal(`<div class="modal-box admin-notification-modal"><span class="eyebrow">Administración · Mensaje grupal</span><h2>Nueva notificación grupal</h2><form id="admin-broadcast-form"><div class="field"><label for="admin-broadcast-audience">Destinatarios</label><select id="admin-broadcast-audience" class="toolbar-select"><option value="all">Todos los usuarios activos (${recipients.length})</option><option value="student">Estudiantes (${students.length})</option><option value="creator">Creadores (${creators.length})</option></select></div><div class="field"><label for="admin-broadcast-title">Título</label><input id="admin-broadcast-title" maxlength="100" required placeholder="Ej. Aviso importante"></div><div class="field"><label for="admin-broadcast-message">Mensaje</label><textarea id="admin-broadcast-message" rows="4" maxlength="1500" required placeholder="Escribí el mensaje para los destinatarios…"></textarea><small class="muted">Máximo 1500 caracteres.</small></div><p id="admin-broadcast-count" class="muted"></p><div class="modal-actions"><button type="button" class="btn ghost" id="cancel-admin-broadcast">Cancelar</button><button type="submit" class="btn" id="send-admin-broadcast">Enviar notificación</button></div></form></div>`);
 const audience=document.getElementById("admin-broadcast-audience"),count=document.getElementById("admin-broadcast-count"),send=document.getElementById("send-admin-broadcast");
 const chosen=()=>audience.value==="all"?recipients:audience.value==="student"?students:creators;
 const update=()=>{const n=chosen().length;count.textContent=n+" destinatario"+(n===1?"":"s")+" recibirán esta notificación.";send.disabled=!n};audience.onchange=update;update();
 document.getElementById("cancel-admin-broadcast").onclick=()=>{closeModal();notificationsCenterDialog("all")};
 document.getElementById("admin-broadcast-form").onsubmit=async e=>{e.preventDefault();const title=document.getElementById("admin-broadcast-title").value.trim(),message=document.getElementById("admin-broadcast-message").value.trim(),list=chosen();if(!title||!message||!list.length)return;
 if(!await confirmAction("Se enviará esta notificación a "+list.length+" usuarios. ¿Querés continuar?",{title:"Confirmar envío grupal",confirmText:"Enviar"}))return;
 send.disabled=true;send.textContent="Enviando…";const batchId=crypto.randomUUID(),audienceLabel=audience.value==="all"?"Todos los usuarios activos":audience.value==="student"?"Estudiantes":"Creadores";
 const rows=list.map(u=>({user_id:u.id,type:"admin_message",title,message,data:{source:"admin_broadcast",batch_id:batchId,audience_label:audienceLabel},sent_by:currentUser.id}));
 const {error}=await db.from("notifications").insert(rows);if(error){send.disabled=false;send.textContent="Enviar notificación";return toast(error.message)}
 toast("Notificación enviada a "+list.length+" usuarios.");closeModal();notificationsCenterDialog("all");
 };
}
function notificationsCenterDialog(filter="all"){
  const visible=calendarNotifications.filter(n=>filter==="all"||notificationIsCalendar(n));
  const rows=visible.map(n=>{
    const isCalendar=notificationIsCalendar(n),deleted=n.type==="calendar_global_event_deleted"||n.data?.deleted,old=n.data?.old_event||{},next=n.data?.new_event||{};
    const dateText=v=>v?.starts_on?calendarFormatDate(v.starts_on)+(v.ends_on&&v.ends_on!==v.starts_on?" – "+calendarFormatDate(v.ends_on):""):"";
    const calendarActions=isCalendar&&!n.read_at?`<div class="calendar-event-actions"><button type="button" class="btn secondary" data-calendar-notification-action="accept" data-notification-id="${n.id}">${deleted?"Eliminar mi copia":"Actualizar evento"}</button><button type="button" class="btn ghost" data-calendar-notification-action="keep" data-notification-id="${n.id}">${deleted?"Conservar mi copia":"Mantener el mío"}</button></div>`:"";
    const genericAction=!isCalendar&&!n.read_at&&!notificationSelectionMode?`<button type="button" class="btn ghost" data-mark-notification-read="${n.id}">Marcar como leída</button>`:"";
    const selection=notificationSelectionMode?`<label class="notification-select-control" aria-label="Seleccionar notificación"><input type="checkbox" data-notification-select="${n.id}" ${selectedNotificationIds.has(n.id)?"checked":""}></label>`:"";
    return `<article class="calendar-notification-card ${n.read_at?"is-read":"is-unread"}"><div class="notification-card-heading">${selection}<strong>${esc(n.title)}</strong><span class="notification-unread-dot" ${n.read_at?'hidden':""}></span></div><p>${esc(n.message)}</p>${isCalendar&&!deleted?`<p class="muted">Antes: ${esc(dateText(old))} · Ahora: ${esc(dateText(next))}</p>`:""}<span class="notification-card-date">${esc(dateLabel(n.created_at))}</span>${notificationSelectionMode?"":(calendarActions||genericAction)}</article>`;
  }).join("");
  const unread=unreadNotificationsCount(filter);
  const selectedCount=visible.filter(n=>selectedNotificationIds.has(n.id)).length;
  const toolbar=notificationSelectionMode
    ? `<div class="notification-selection-tools"><label class="notification-select-all"><input type="checkbox" id="select-all-notifications" ${visible.length&&selectedCount===visible.length?"checked":""} ${!visible.length?"disabled":""}> Seleccionar todas</label><div class="notification-selection-actions"><button type="button" class="btn danger" id="delete-selected-notifications" ${selectedCount?"":"disabled"}>Eliminar seleccionadas (${selectedCount})</button><button type="button" class="btn ghost" id="cancel-notification-selection">Cancelar</button></div></div>`
    : `<div class="calendar-notifications-toolbar">${visible.length?'<button type="button" class="btn danger" id="start-notification-selection">Eliminar</button>':""}${filter==="all"?`<button type="button" class="btn ghost" id="mark-all-notifications-read" ${unread?"":"disabled"}>Marcar todas como leídas</button>`:'<button type="button" class="btn ghost" id="show-all-notifications">Ver todas las notificaciones</button>'}</div>`;
  showModal(`<div class="modal-box calendar-notifications-box"><span class="eyebrow">Mi Biblioteca</span><h2>Centro de notificaciones</h2><p class="muted">${unread?unread+" notificación"+(unread===1?" sin leer":"es sin leer"):"Estás al día."}</p>${isAdmin?'<div id="admin-broadcast-center-panel"></div>':""}<div class="calendar-notifications-list">${rows||'<p class="muted">Todavía no tenés notificaciones.</p>'}</div>${toolbar}</div>`);
  if(isAdmin)adminBroadcastCenterPanel();
  const allButton=document.getElementById("show-all-notifications");if(allButton)allButton.onclick=()=>notificationsCenterDialog("all");
  const markAll=document.getElementById("mark-all-notifications-read");if(markAll)markAll.onclick=markAllNotificationsRead;
  const startSelection=document.getElementById("start-notification-selection");if(startSelection)startSelection.onclick=()=>{notificationSelectionMode=true;selectedNotificationIds.clear();notificationsCenterDialog(filter)};
  const cancelSelection=document.getElementById("cancel-notification-selection");if(cancelSelection)cancelSelection.onclick=()=>{notificationSelectionMode=false;selectedNotificationIds.clear();notificationsCenterDialog(filter)};
  const selectAll=document.getElementById("select-all-notifications");if(selectAll)selectAll.onchange=()=>{selectedNotificationIds=new Set(selectAll.checked?visible.map(n=>n.id):[]);notificationsCenterDialog(filter)};
  document.querySelectorAll("[data-notification-select]").forEach(input=>input.onchange=()=>{if(input.checked)selectedNotificationIds.add(input.dataset.notificationSelect);else selectedNotificationIds.delete(input.dataset.notificationSelect);notificationsCenterDialog(filter)});
  const deleteSelected=document.getElementById("delete-selected-notifications");if(deleteSelected)deleteSelected.onclick=()=>deleteSelectedNotifications(filter);
  document.querySelectorAll("[data-calendar-notification-action]").forEach(button=>button.onclick=()=>calendarResolveNotification(button.dataset.notificationId,button.dataset.calendarNotificationAction));
  document.querySelectorAll("[data-mark-notification-read]").forEach(button=>button.onclick=()=>markNotificationRead(button.dataset.markNotificationRead));
}
async function deleteSelectedNotifications(filter="all"){
  const ids=[...selectedNotificationIds].filter(id=>calendarNotifications.some(n=>n.id===id&& (filter==="all"||notificationIsCalendar(n))));
  if(!ids.length)return toast("Seleccioná al menos una notificación.");
  const confirmed=await confirmAction("Se eliminarán definitivamente "+ids.length+" notificación"+(ids.length===1?"":"es")+". Esta acción no se puede deshacer.",{title:"Eliminar notificaciones",confirmText:"Eliminar",danger:true});
  if(!confirmed){notificationsCenterDialog(filter);return}
  const {error}=await db.from("notifications").delete().in("id",ids).eq("user_id",currentUser.id);
  if(error){notificationSelectionMode=true;return toast("No se pudieron eliminar las notificaciones: "+error.message)}
  calendarNotifications=calendarNotifications.filter(n=>!ids.includes(n.id));
  selectedNotificationIds.clear();notificationSelectionMode=false;
  toast(ids.length===1?"Notificación eliminada.":ids.length+" notificaciones eliminadas.");
  notificationsCenterDialog(filter);
  updateNotificationsRealtimeUI();
}
function calendarNotificationsDialog(){notificationsCenterDialog("calendar")}
async function markNotificationRead(id){
  const {error}=await db.from("notifications").update({read_at:new Date().toISOString()}).eq("id",id).eq("user_id",currentUser.id);
  if(error)return toast(error.message);
  await refresh();notificationsCenterDialog("all");
}
async function markAllNotificationsRead(){
  const unread=calendarNotifications.filter(n=>!n.read_at&&!notificationIsCalendar(n)).map(n=>n.id);if(!unread.length)return;
  const {error}=await db.from("notifications").update({read_at:new Date().toISOString()}).in("id",unread).eq("user_id",currentUser.id);
  if(error)return toast(error.message);
  await refresh();notificationsCenterDialog("all");
}
async function calendarResolveNotification(notificationId,action){
  const notification=calendarNotifications.find(n=>n.id===notificationId);
  if(!notification)return;
  const data=notification.data||{},personalId=data.personal_event_id,deleted=notification.type==="calendar_global_event_deleted"||data.deleted;
  if(action==="accept"&&!deleted){
    const next=data.new_event||{};
    const {error}=await db.from("calendar_events").update({title:next.title,category:next.category,starts_on:next.starts_on,ends_on:next.ends_on,starts_at:next.starts_at,ends_at:next.ends_at,all_day:next.all_day,description:next.description,updated_at:new Date().toISOString()}).eq("id",personalId).eq("owner_id",currentUser.id);
    if(error)return toast(error.message);
    await syncGoogleCalendarEvent(personalId,"upsert");
  }else if(action==="accept"&&deleted){
    const sync=await syncGoogleCalendarEvent(personalId,"delete");if(sync.error)return;
    const {error}=await db.from("calendar_events").delete().eq("id",personalId).eq("owner_id",currentUser.id);
    if(error)return toast(error.message);
  }else{
    const {error}=await db.from("calendar_event_copies").update({follow_global:false}).eq("user_id",currentUser.id).eq("personal_event_id",personalId);
    if(error)return toast(error.message);
  }
  const {error:readError}=await db.from("notifications").update({read_at:new Date().toISOString()}).eq("id",notificationId).eq("user_id",currentUser.id);
  if(readError)return toast(readError.message);
  toast(action==="accept"?(deleted?"Tu copia personal fue eliminada.":"Tu evento personal fue actualizado."):"Se conservó tu versión personal.");
  closeModal();
  await refresh();
}
async function calendarDeletePeriod(id){const period=calendarPeriods.find(p=>p.id===id);if(!period||!await confirmAction("¿Eliminar el período \""+period.name+"\"? Los eventos no se eliminarán.",{title:"Eliminar período",confirmText:"Eliminar",danger:true}))return;const {error}=await db.from("calendar_periods").delete().eq("id",id);if(error)return toast(error.message);if(calendarPeriodFilter===id)calendarPeriodFilter="";toast("Período eliminado");await refresh()}
async function loadGoogleCalendarStatus(force=false){
 if(googleCalendarStatus.loading||(!force&&googleCalendarStatus.loaded))return googleCalendarStatus;
 googleCalendarStatus.loading=true;
 try{const {data,error}=await db.functions.invoke("google-calendar-status",{body:{}});if(error)throw error;if(data?.error)throw new Error(data.error);googleCalendarStatus={loaded:true,loading:false,connected:!!data.connected,google_email:data.google_email||null};}
 catch(error){googleCalendarStatus={...googleCalendarStatus,loaded:true,loading:false,error:error.message||"No se pudo consultar la conexión."};}
 return googleCalendarStatus;
}
async function startGoogleCalendarConnect(button){
 button.disabled=true;button.textContent="Conectando…";
 try{const {data,error}=await db.functions.invoke("google-calendar-connect",{body:{}});if(error)throw error;if(data?.error)throw new Error(data.error);if(!data?.authorization_url)throw new Error("Google no devolvió el enlace de autorización.");window.location.href=data.authorization_url;}
 catch(error){toast(error.message||"No se pudo iniciar la conexión.");button.disabled=false;button.textContent="Conectar Google Calendar";}
}
async function disconnectGoogleCalendar(button){
 if(!await confirmAction("¿Desconectar tu cuenta de Google Calendar? Los eventos ya existentes no se borrarán de ninguna de las dos plataformas.",{title:"Desconectar Google Calendar",confirmText:"Desconectar",danger:true}))return;
 button.disabled=true;button.textContent="Desconectando…";
 try{const {data,error}=await db.functions.invoke("google-calendar-disconnect",{body:{}});if(error)throw error;if(data?.error)throw new Error(data.error);googleCalendarStatus={loaded:true,connected:false,google_email:null,loading:false};toast("Google Calendar desconectado.");renderShell();}
 catch(error){toast(error.message||"No se pudo desconectar.");button.disabled=false;button.textContent="Desconectar";}
}
function calendarPageMarkup(){
  const year=calendarCursor.getFullYear(),month=calendarCursor.getMonth(),today=calendarTodayKey(),maxDate=calendarMaxDateKey(),selectedKey=calendarDateKey(selectedCalendarDate);
  const maxYear=Number(maxDate.slice(0,4)),maxMonth=Number(maxDate.slice(5,7))-1,years=[...new Set([year,...calendarEvents.flatMap(e=>[Number(e.starts_on.slice(0,4)),Number(e.ends_on.slice(0,4))]),...calendarPeriods.flatMap(p=>[Number(p.starts_on.slice(0,4)),Number(p.ends_on.slice(0,4))]),new Date().getFullYear(),maxYear])].filter(y=>y<=maxYear).sort((a,b)=>a-b),lastVisibleMonth=year===maxYear?maxMonth:11;
  const filtered=calendarEvents.filter(calendarEventMatchesFilters),selectedEvents=filtered.filter(e=>e.starts_on<=selectedKey&&e.ends_on>=selectedKey).sort((a,b)=>a.starts_on.localeCompare(b.starts_on)),selectedPeriod=calendarPeriods.find(p=>p.starts_on<=selectedKey&&p.ends_on>=selectedKey),activePeriod=calendarPeriods.find(p=>p.id===calendarPeriodFilter),periodEvents=activePeriod?filtered.filter(e=>e.starts_on>=activePeriod.starts_on&&e.ends_on<=activePeriod.ends_on).sort((a,b)=>a.starts_on.localeCompare(b.starts_on)):[ ];
  const periodOptions=calendarPeriods.slice().sort((a,b)=>a.starts_on.localeCompare(b.starts_on)).map(p=>`<option value="${p.id}" ${calendarPeriodFilter===p.id?"selected":""}>${esc(p.name)}</option>`).join("");
  const visiblePeriods=calendarPeriods.filter(p=>!calendarPeriodSearchTerm||p.name.toLocaleLowerCase("es").includes(calendarPeriodSearchTerm.toLocaleLowerCase("es"))).sort((a,b)=>a.starts_on.localeCompare(b.starts_on));
  const periodsMarkup=visiblePeriods.length?visiblePeriods.map(p=>`<article class="calendar-period-card" style="--period-card-color:${esc(p.color||"#DCCFF5")}"><div class="calendar-period-color-swatch" aria-label="Color del período"></div><div><strong>${esc(p.name)}</strong><span>${calendarFormatDate(p.starts_on)} – ${calendarFormatDate(p.ends_on)}</span></div><div class="calendar-period-actions"><button type="button" class="btn ghost" data-filter-calendar-period="${p.id}">Ver eventos</button><button type="button" class="btn ghost" data-edit-calendar-period="${p.id}">Editar</button><button type="button" class="btn ghost" data-delete-calendar-period="${p.id}">Eliminar</button></div></article>`).join(""):`<p class="muted calendar-no-periods">${calendarPeriodSearchTerm?"No hay períodos que coincidan con esa búsqueda.":"Todavía no creaste períodos académicos."}</p>`;
  return `<section class="calendar-page"><div class="section-head"><div><span class="eyebrow">Organización académica</span><h1>Calendario</h1><p class="muted">Organizá eventos, exámenes, entregas y períodos de estudio.</p></div><div class="calendar-header-actions"><button class="btn secondary" id="calendar-notifications">Notificaciones ${unreadNotificationsCount("calendar")?'<span class="notification-count">'+unreadNotificationsCount("calendar")+'</span>':""}</button><button class="btn" id="new-calendar-event">Nuevo evento</button></div></div><div class="calendar-filter-bar"><input class="search-input" id="calendar-search" type="search" placeholder="Buscar eventos por título o descripción…" value="${esc(calendarSearchTerm)}"><select class="toolbar-select" id="calendar-status-filter"><option value="all" ${calendarStatusFilter==="all"?"selected":""}>Todos los eventos</option><option value="pending" ${calendarStatusFilter==="pending"?"selected":""}>Pendientes</option><option value="past" ${calendarStatusFilter==="past"?"selected":""}>Pasados</option></select><select class="toolbar-select" id="calendar-scope-filter"><option value="all" ${calendarScopeFilter==="all"?"selected":""}>Personales y globales</option><option value="personal" ${calendarScopeFilter==="personal"?"selected":""}>Personales</option><option value="global" ${calendarScopeFilter==="global"?"selected":""}>Globales</option></select><select class="toolbar-select" id="calendar-period-filter"><option value="">Todos los períodos</option>${periodOptions}</select></div><div class="calendar-main-card"><div class="calendar-main-toolbar"><div><span class="eyebrow">Vista mensual</span><h2>${calendarMonthTitle(calendarCursor)}</h2></div><div class="calendar-date-jump"><button class="btn secondary" type="button" id="calendar-prev-month" aria-label="Mes anterior">‹</button><label><span>Mes</span><select id="calendar-month-select" aria-label="Elegir mes">${Array.from({length:lastVisibleMonth+1},(_,i)=>`<option value="${i}" ${i===month?"selected":""}>${new Intl.DateTimeFormat("es-UY",{month:"long"}).format(new Date(2020,i,1)).replace(/^./,c=>c.toLocaleUpperCase("es-UY"))}</option>`).join("")}</select></label><label><span>Año</span><select id="calendar-year-select" aria-label="Elegir año">${years.map(y=>`<option value="${y}" ${y===year?"selected":""}>${y}</option>`).join("")}</select></label><button class="btn secondary" type="button" id="calendar-next-month" aria-label="Mes siguiente" ${year===maxYear&&month===maxMonth?"disabled":""}>›</button><button class="btn secondary" type="button" data-calendar-month="0">Hoy</button></div></div>${calendarGridMarkup(calendarCursor)}<div class="calendar-selection"><strong>Fecha seleccionada</strong><span>${new Intl.DateTimeFormat("es-UY",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(selectedCalendarDate)}</span>${selectedPeriod?`<strong class="calendar-selection-period-label">Período</strong><span class="calendar-selection-period">${esc(selectedPeriod.name)}</span>`:""}</div><div class="calendar-events-section"><div class="section-head"><h3>Eventos de este día</h3><div class="calendar-day-event-actions"><span class="muted">${selectedEvents.length} eventos</span>${selectedKey>today&&selectedKey<=maxDate?'<button type="button" class="btn secondary calendar-day-add-event" id="new-calendar-event-selected">Nuevo evento</button>':""}</div></div>${selectedEvents.map(calendarEventCardMarkup).join("")||'<div class="calendar-empty-state"><strong>No hay eventos para esta fecha</strong><p>Elegí otro día o creá un evento nuevo.</p></div>'}</div></div>${activePeriod?`<section class="calendar-period-results"><div class="section-head"><div><span class="eyebrow">Período seleccionado</span><h2>${esc(activePeriod.name)}</h2><p class="muted">${calendarFormatDate(activePeriod.starts_on)} – ${calendarFormatDate(activePeriod.ends_on)} · ${periodEvents.length} eventos</p></div><button type="button" class="btn ghost" id="clear-calendar-period">Quitar filtro</button></div>${periodEvents.map(calendarEventCardMarkup).join("")||'<div class="calendar-empty-state"><strong>No hay eventos dentro de este período</strong><p>Los eventos que agendes entre estas fechas aparecerán agrupados acá.</p></div>'}</section>`:""}<section class="calendar-periods-section"><div class="section-head"><div><span class="eyebrow">Tu organización</span><h2>Mis períodos</h2><p class="muted">Creá semestres, trimestres o cualquier etapa con nombre y fechas propias.</p></div><button class="btn secondary" id="new-calendar-period-secondary">Agregar período</button></div><input class="search-input calendar-period-search" id="calendar-period-search" type="search" placeholder="Buscar períodos por nombre…" value="${esc(calendarPeriodSearchTerm)}"><div class="calendar-period-list">${periodsMarkup}</div></section></section>`;
}
function initials(name=""){const parts=String(name).trim().split(/\s+/).filter(Boolean);return parts.length>1?(parts[0][0]+parts[parts.length-1][0]).toUpperCase():(parts[0]?.[0]||"U").toUpperCase()}
function displayName(user=currentUser){const meta=user?.user_metadata||{};const full=[meta.first_name,meta.last_name].filter(Boolean).join(" ").trim();return full||meta.full_name||user?.email||"Usuario"}
let avatarPreviewPreviousContent=null;
function addModalCloseButton(){const modalBox=modalContent.querySelector(".modal-box");if(!modalBox||modalBox.querySelector(".modal-close-button"))return;modalBox.classList.add("has-close-button");const closeButton=document.createElement("button");closeButton.type="button";closeButton.className="modal-close-button";closeButton.setAttribute("aria-label","Cerrar ventana");closeButton.title="Cerrar";closeButton.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg>';modalBox.appendChild(closeButton)}
function showModal(html){modalContent.innerHTML=html;addModalCloseButton();if(!modal.open)modal.showModal()}
function closeModal(){avatarPreviewPreviousContent=null;if(modal.open)modal.close();modalContent.innerHTML=""}
modalContent.addEventListener("click",e=>{const closeButton=e.target.closest(".modal-close-button");if(!closeButton)return;const currentBox=closeButton.closest(".modal-box");if(currentBox?.classList.contains("avatar-preview-box")&&avatarPreviewPreviousContent!==null){const previous=avatarPreviewPreviousContent;avatarPreviewPreviousContent=null;modalContent.innerHTML=previous;addModalCloseButton()}else closeModal()});
function confirmAction(message,{title="Confirmar acción",confirmText="Confirmar",danger=false}={}){return new Promise(resolve=>{showModal(`<div class="modal-box confirm-box"><span class="eyebrow">Mi Biblioteca</span><h2>${esc(title)}</h2><p class="muted">${esc(message)}</p><div class="modal-actions"><button type="button" class="btn ghost" id="confirm-cancel">Cancelar</button><button type="button" class="btn ${danger?"danger":""}" id="confirm-accept">${esc(confirmText)}</button></div></div>`);document.getElementById("confirm-cancel").onclick=()=>{closeModal();resolve(false)};document.getElementById("confirm-accept").onclick=()=>{closeModal();resolve(true)}})}
modal.addEventListener("click",e=>{if(e.target===modal)closeModal()});
document.addEventListener("click",e=>{const avatar=e.target.closest(".profile-overview-avatar,.admin-user-avatar,.admin-user-details-avatar");if(!avatar)return;const photo=avatar.querySelector(".avatar-photo");if(!photo)return;const src=photo.currentSrc||photo.src;if(!src)return;avatarPreviewPreviousContent=modal.open?modalContent.innerHTML:null;showModal('<div class="modal-box avatar-preview-box"><img src="'+esc(src)+'" alt="Foto de perfil ampliada"></div>')});

function medicalIllustration(){return `<svg class="medical-art" viewBox="0 0 420 270" fill="none" aria-hidden="true"><path d="M40 220C85 180 90 80 170 65C250 50 260 155 330 130C365 117 380 80 395 55" stroke="#c9b9e8" stroke-width="2" stroke-dasharray="5 8"/><rect x="125" y="28" width="168" height="210" rx="24" fill="#eee8f8"/><rect x="145" y="49" width="128" height="168" rx="16" fill="#fff" stroke="#ded4ef" stroke-width="2"/><path d="M184 49V37C184 30 190 24 197 24H221C228 24 234 30 234 37V49" stroke="#b5a3d8" stroke-width="5"/><path d="M209 88V174M166 131H252" stroke="#b6a5dc" stroke-width="13" stroke-linecap="round"/><circle cx="90" cy="90" r="27" fill="#e4eff8"/><path d="M90 77V103M77 90H103" stroke="#8aabc4" stroke-width="5" stroke-linecap="round"/><circle cx="335" cy="195" r="32" fill="#e3f1e9"/><path d="M335 178V212M318 195H352" stroke="#85b69b" stroke-width="5" stroke-linecap="round"/><path d="M60 194C72 181 87 181 99 194M318 53C330 40 345 40 357 53" stroke="#d9c9ee" stroke-width="5" stroke-linecap="round"/></svg>`}
function renderLogin(){
  let mode="login";
  const renderForm=()=>{
    const signup=mode==="signup";
    app.innerHTML=`<main class="login-wrap"><section class="login-art"><span class="eyebrow">Un espacio para aprender</span><h1>Mi Biblioteca<span style="color:var(--accent)">.</span></h1><p>Todos tus resúmenes, materias y apuntes interactivos en un solo lugar. Un espacio tranquilo para organizar lo que estás aprendiendo.</p>${medicalIllustration()}</section><section class="login-card"><span class="eyebrow">${signup?"Crear cuenta":"Bienvenida"}</span><h2>${signup?"Creá tu espacio de estudio":"Ingresá a tu espacio"}</h2><p class="muted">${signup?"Registrate con tu correo y elegí una contraseña.":"Usá tu correo y contraseña para continuar."}</p><form id="login-form">${signup?'<div class="field"><label for="first-name">Nombre</label><input id="first-name" name="first_name" type="text" autocomplete="given-name" maxlength="60" placeholder="Tu nombre" required></div><div class="field"><label for="last-name">Apellido</label><input id="last-name" name="last_name" type="text" autocomplete="family-name" maxlength="60" placeholder="Tu apellido" required></div>':""}<div class="field"><label for="email">Correo electrónico</label><input id="email" name="email" type="email" autocomplete="email" placeholder="tu@correo.com" required></div><div class="field"><label for="password">Contraseña</label><div class="password-field-wrap"><input id="password" name="password" type="password" autocomplete="${signup?"new-password":"current-password"}" placeholder="${signup?"Elegí una contraseña":"Tu contraseña"}" minlength="6" required><button class="password-toggle" id="toggle-password" type="button" aria-label="Mostrar contraseña" title="Mostrar contraseña"><svg class="visibility-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></div></div><button class="btn full" id="auth-submit" type="submit">${signup?"Crear mi cuenta":"Ingresar a mi biblioteca"}</button><p id="login-error" class="form-feedback" role="alert" aria-live="polite"></p></form><div class="login-links">${signup?'<div class="login-switch-row"><span>¿Ya tenés cuenta?</span><button class="btn ghost" id="auth-switch" type="button">Iniciar sesión</button></div>':'<button class="text-link" id="forgot-password" type="button">¿Olvidaste tu contraseña?</button><div class="login-switch-row"><span>¿Todavía no tenés cuenta?</span><button class="btn ghost" id="auth-switch" type="button">Crear cuenta</button></div>'}</div></section></main>`;
    const passwordInput=document.getElementById("password"),passwordToggle=document.getElementById("toggle-password");
    passwordToggle.onclick=()=>{const visible=passwordInput.type==="password";passwordInput.type=visible?"text":"password";passwordToggle.setAttribute("aria-label",visible?"Ocultar contraseña":"Mostrar contraseña");passwordToggle.title=visible?"Ocultar contraseña":"Mostrar contraseña";passwordToggle.textContent=visible?"Ocultar":"Mostrar"};
    document.getElementById("auth-switch").onclick=()=>{mode=signup?"login":"signup";renderForm()};
    const forgot=document.getElementById("forgot-password");
    if(forgot)forgot.onclick=async()=>{
      const email=document.getElementById("email").value.trim(),feedback=document.getElementById("login-error");
      if(!email){feedback.textContent="Ingresá tu correo electrónico para enviarte el enlace de recuperación.";document.getElementById("email").focus();return}
      forgot.disabled=true;forgot.textContent="Enviando…";
      try{const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+window.location.pathname});if(error)throw error;feedback.textContent="Si existe una cuenta asociada a ese correo, recibirás un enlace para restablecer la contraseña. Revisá también Spam."}
      catch(err){feedback.textContent=authErrorMessage(err)}
      finally{forgot.disabled=false;forgot.textContent="¿Olvidaste tu contraseña?"}
    };
    document.getElementById("login-form").addEventListener("submit",async e=>{
      e.preventDefault();const form=e.currentTarget,button=document.getElementById("auth-submit"),error=document.getElementById("login-error");
      button.disabled=true;button.textContent=signup?"Creando cuenta…":"Ingresando…";error.textContent="";
      try{
        const email=form.elements.email.value.trim(),password=form.elements.password.value;
        if(signup){const firstName=form.elements.first_name.value.trim(),lastName=form.elements.last_name.value.trim();if(!firstName||!lastName)throw new Error("Ingresá tu nombre y apellido.");const {data,error:err}=await db.auth.signUp({email,password,options:{data:{first_name:firstName,last_name:lastName,full_name:firstName+" "+lastName},emailRedirectTo:window.location.origin+window.location.pathname}});if(err)throw err;if(data.session&&data.user){currentUser=data.user;enterLibrary(data.user);return}error.textContent="¡Cuenta creada! Revisá tu correo electrónico y confirmá la dirección para poder iniciar sesión.";button.disabled=false;button.textContent="Crear mi cuenta"}
        else{const {data,error:err}=await db.auth.signInWithPassword({email,password});if(err)throw err;currentUser=data.user;if(!currentUser)throw new Error("Supabase inició sesión, pero no devolvió los datos del usuario.");enterLibrary(currentUser)}
      }catch(err){console.error(signup?"Error al registrarse:":"Error al ingresar:",err);error.textContent=authErrorMessage(err);button.disabled=false;button.textContent=signup?"Crear mi cuenta":"Ingresar a mi biblioteca"}
    });
  };
  renderForm();
}
function authErrorMessage(err){
  const message=String(err?.message||"");
  if(message==="Invalid login credentials")return "El correo o la contraseña no son correctos.";
  if(err?.code==="user_banned"||/user is banned|banned/i.test(message))return "Esta cuenta se encuentra desactivada. Si creés que es un error, comunicate con un administrador.";
  if(/rate limit/i.test(message))return "Se realizaron demasiados intentos. Esperá unos minutos y volvé a probar.";
  if(/password should be at least/i.test(message))return "La contraseña no cumple con los requisitos mínimos.";
  if(/email not confirmed/i.test(message))return "Primero confirmá tu correo electrónico desde el enlace que te enviamos.";
  return message||"Ocurrió un problema. Intentá nuevamente.";
}
let recoveryDialogOpen=false;
function passwordRecoveryDialog(){
  if(recoveryDialogOpen)return;recoveryDialogOpen=true;
  showModal(`<div class="modal-box"><span class="eyebrow">Seguridad de la cuenta</span><h2>Crear nueva contraseña</h2><p class="muted">Elegí una contraseña nueva para recuperar el acceso a tu biblioteca.</p><form id="recovery-form"><div class="field"><label for="recovery-password">Nueva contraseña</label><input id="recovery-password" name="password" type="password" minlength="10" autocomplete="new-password" required></div><div class="field"><label for="recovery-confirm">Confirmar contraseña</label><input id="recovery-confirm" name="confirm" type="password" minlength="10" autocomplete="new-password" required></div><p id="recovery-error" class="form-feedback" role="alert"></p><div class="modal-actions"><button class="btn full" id="recovery-submit" type="submit">Guardar nueva contraseña</button></div></form></div>`);
  document.getElementById("recovery-form").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,password=form.elements.password.value,confirmation=form.elements.confirm.value,error=document.getElementById("recovery-error"),button=document.getElementById("recovery-submit");if(password.length<10){error.textContent="Usá al menos 10 caracteres.";return}if(password!==confirmation){error.textContent="Las contraseñas no coinciden.";return}button.disabled=true;button.textContent="Actualizando…";error.textContent="";try{const {error:updateError}=await db.auth.updateUser({password});if(updateError)throw updateError;recoveryDialogOpen=false;closeModal();await db.auth.signOut();renderLogin();const feedback=document.getElementById("login-error");if(feedback)feedback.textContent="Tu contraseña se actualizó correctamente. Ya podés iniciar sesión."}catch(err){error.textContent=authErrorMessage(err);button.disabled=false;button.textContent="Guardar nueva contraseña"}};
}

const homeGreetings=[
  ["¡Qué bueno verte de nuevo!","Tu espacio de estudio está listo para seguir creciendo."],
  ["¡Vamos con un poquito más!","Tus materias y resúmenes te esperan."],
  ["Un paso más en tu camino","Todo tu material de estudio, ordenado y a mano."],
  ["¡Bienvenida a tu biblioteca!","Elegí una materia o seguí con lo último que estuviste estudiando."],
  ["¡A seguir aprendiendo!","Cada resumen cuenta. Todo está acá, listo para vos."]
];
let currentHomeGreeting=homeGreetings[Math.floor(Math.random()*homeGreetings.length)];
function chooseHomeGreeting(){currentHomeGreeting=homeGreetings[Math.floor(Math.random()*homeGreetings.length)]}
function avatarMarkup(name,button=false){
  const path=currentUser?.user_metadata?.avatar_path;
  const url=path?db.storage.from("profile-avatars").getPublicUrl(path).data.publicUrl+"?v="+encodeURIComponent(currentUser?.user_metadata?.avatar_updated_at||"1"):"";
  return `${url?'<img class="avatar-photo" src="'+esc(url)+'" alt="" loading="lazy">':""}<span class="avatar-initials">${initials(name)}</span>`;
}
function adminUserAvatarMarkup(user){
  const name=[user?.first_name,user?.last_name].filter(Boolean).join(" ").trim()||user?.email||"Usuario";
  const path=user?.avatar_path;
  const url=path?db.storage.from("profile-avatars").getPublicUrl(path).data.publicUrl+"?v="+encodeURIComponent(user?.avatar_updated_at||"1"):"";
  return `${url?'<img class="avatar-photo" src="'+esc(url)+'" alt="" loading="lazy">':""}<span class="avatar-initials">${initials(name)}</span>`;
}
function profileDialog(){
  const meta=currentUser?.user_metadata||{};
  const firstName=meta.first_name||"";
  const lastName=meta.last_name||"";
  const fullName=[firstName,lastName].filter(Boolean).join(" ").trim()||"Usuario";
  const renderView=()=>{
    showModal(`<div class="modal-box profile-view-box"><span class="eyebrow">Tu cuenta</span><h2>Mi perfil</h2><div class="profile-overview"><div class="avatar profile-overview-avatar">${avatarMarkup(fullName)}</div><div class="profile-overview-details"><div class="profile-overview-item"><span>Nombre</span><strong>${esc(firstName||"—")}</strong></div><div class="profile-overview-item"><span>Apellido</span><strong>${esc(lastName||"—")}</strong></div><div class="profile-overview-item"><span>Correo electrónico</span><strong>${esc(currentUser.email||"—")}</strong></div></div><section class="profile-integrations"><div class="profile-integrations-heading"><strong>Integraciones</strong><span>Conectá servicios externos a tu cuenta</span></div><div class="profile-integration-card"><div class="profile-integration-info"><strong>Google Calendar</strong><p class="muted" id="google-calendar-status-text">Consultando estado de conexión…</p></div><div class="profile-integration-actions"><button type="button" class="btn accent-soft" id="google-calendar-connect">Conectar</button><button type="button" class="btn danger" id="google-calendar-disconnect" hidden>Desconectar</button></div></div></section><button class="btn full profile-edit-button" id="edit-my-profile" type="button">Editar mi perfil</button><button class="btn logout-button full profile-logout-button" id="profile-logout" type="button">Cerrar sesión</button></div></div>`);
    document.getElementById("edit-my-profile").onclick=renderEditor;const profileLogout=document.getElementById("profile-logout");if(profileLogout)profileLogout.onclick=async()=>{const {error}=await db.auth.signOut();if(error)toast("No se pudo cerrar la sesión: "+error.message)};
    const googleConnect=document.getElementById("google-calendar-connect"),googleDisconnect=document.getElementById("google-calendar-disconnect"),googleStatusText=document.getElementById("google-calendar-status-text");
    loadGoogleCalendarStatus().then(status=>{if(!document.getElementById("google-calendar-status-text"))return;if(googleStatusText)googleStatusText.textContent=status.error?status.error:status.connected?"Conectado a "+(status.google_email||"tu cuenta de Google")+".":"No hay ninguna cuenta conectada.";if(googleConnect){googleConnect.hidden=status.connected;googleConnect.disabled=false}if(googleDisconnect){googleDisconnect.hidden=!status.connected;googleDisconnect.disabled=false}});
    if(googleConnect)googleConnect.onclick=()=>startGoogleCalendarConnect(googleConnect);
    if(googleDisconnect)googleDisconnect.onclick=()=>disconnectGoogleCalendar(googleDisconnect);
  };
  const renderEditor=()=>{
    showModal(`<div class="modal-box"><span class="eyebrow">Tu cuenta</span><h2>Editar mi perfil</h2><p class="muted">Actualizá tus datos personales. El correo electrónico no se puede modificar.</p><form id="profile-form"><div class="profile-photo-editor"><div class="field"><strong class="profile-photo-label">Foto de perfil</strong><div class="avatar profile-photo-preview">${avatarMarkup(displayName())}</div><input id="profile-photo" class="profile-photo-input" name="avatar" type="file" accept="image/png,image/jpeg,image/webp" aria-label="Seleccionar nueva foto de perfil"><button class="btn secondary profile-photo-button" id="change-profile-photo" type="button">${meta.avatar_path?"Cambiar foto":"Elegir foto"}</button><small class="muted">JPG, PNG o WebP. Máximo 2 MB.</small></div></div><div class="field"><label for="profile-email">Correo electrónico</label><input id="profile-email" type="email" value="${esc(currentUser.email||"")}" disabled></div><div class="field"><label for="profile-first-name">Nombre</label><input id="profile-first-name" name="first_name" type="text" maxlength="60" autocomplete="given-name" value="${esc(firstName)}" required></div><div class="field"><label for="profile-last-name">Apellido</label><input id="profile-last-name" name="last_name" type="text" maxlength="60" autocomplete="family-name" value="${esc(lastName)}" required></div><div class="field"><label for="profile-current-password">Contraseña actual</label><input id="profile-current-password" name="current_password" type="password" autocomplete="current-password" placeholder="Necesaria solo si cambiás la contraseña"></div><div class="field"><label for="profile-password">Nueva contraseña (opcional)</label><input id="profile-password" name="password" type="password" minlength="6" autocomplete="new-password" placeholder="Dejar en blanco para no cambiarla"></div><div class="field"><label for="profile-password-confirm">Confirmar nueva contraseña</label><input id="profile-password-confirm" name="password_confirm" type="password" minlength="6" autocomplete="new-password" placeholder="Repetí la nueva contraseña"></div><p id="profile-error" class="muted" role="alert"></p><div class="modal-actions"><button type="button" class="btn ghost" id="cancel-profile">Volver</button><button type="submit" class="btn" id="save-profile">Guardar cambios</button></div></form></div>`);
    const form=document.getElementById("profile-form");
    const photoInput=document.getElementById("profile-photo");
    document.getElementById("change-profile-photo").onclick=()=>photoInput.click();
    photoInput.onchange=()=>{const file=photoInput.files?.[0];if(!file)return;const preview=document.querySelector(".profile-photo-preview");if(preview){let img=preview.querySelector("img");if(!img){img=document.createElement("img");img.className="avatar-photo";preview.prepend(img)}img.src=URL.createObjectURL(file);const initialsEl=preview.querySelector(".avatar-initials");if(initialsEl)initialsEl.hidden=true}};
    document.getElementById("cancel-profile").onclick=renderView;
    form.onsubmit=async e=>{
      e.preventDefault();
      const first=form.elements.first_name.value.trim(),last=form.elements.last_name.value.trim();
      const password=form.elements.password.value,passwordConfirm=form.elements.password_confirm.value,currentPassword=form.elements.current_password.value;
      const error=document.getElementById("profile-error"),button=document.getElementById("save-profile");
      error.textContent="";
      if(!first||!last){error.textContent="Ingresá tu nombre y apellido.";return}
      if(password!==passwordConfirm){error.textContent="Las contraseñas no coinciden.";return}
      if(password&&password.length<6){error.textContent="La contraseña debe tener al menos 6 caracteres.";return}
      if(password&&!currentPassword){error.textContent="Ingresá tu contraseña actual para poder cambiarla.";return}
      const avatarFile=photoInput.files?.[0]||null;
      if(avatarFile&&(!["image/jpeg","image/png","image/webp"].includes(avatarFile.type)||avatarFile.size>2*1024*1024)){error.textContent="La foto debe ser JPG, PNG o WebP y pesar como máximo 2 MB.";return}
      button.disabled=true;button.textContent="Guardando…";
      try{
        if(password){const {error:reauthError}=await db.auth.signInWithPassword({email:currentUser.email,password:currentPassword});if(reauthError)throw new Error("La contraseña actual no es correcta.")}
        let avatarPath=meta.avatar_path||null;
        if(avatarFile){
          const extension=avatarFile.type==="image/png"?"png":avatarFile.type==="image/webp"?"webp":"jpg";
          avatarPath=currentUser.id+"/avatar."+extension;
          const {error:uploadError}=await db.storage.from("profile-avatars").upload(avatarPath,avatarFile,{upsert:true,contentType:avatarFile.type,cacheControl:"3600"});
          if(uploadError)throw uploadError;
        }
        const avatarUpdatedAt=avatarFile?new Date().toISOString():null;
        const attributes={data:{...meta,first_name:first,last_name:last,full_name:first+" "+last,...(avatarFile?{avatar_path:avatarPath,avatar_updated_at:avatarUpdatedAt}:{})}};
        if(password)attributes.password=password;
        const {data,error:err}=await db.auth.updateUser(attributes);
        if(err)throw err;
        currentUser=data.user||currentUser;
        if(avatarFile){const {error:profileAvatarError}=await db.from("profiles").update({avatar_path:avatarPath,avatar_updated_at:avatarUpdatedAt}).eq("id",currentUser.id);if(profileAvatarError)throw profileAvatarError;if(currentProfile)currentProfile={...currentProfile,avatar_path:avatarPath,avatar_updated_at:avatarUpdatedAt};}
        closeModal();renderShell();toast("Perfil actualizado correctamente.");
      }catch(err){error.textContent=err.message||"No se pudieron guardar los cambios.";button.disabled=false;button.textContent="Guardar cambios"}
    };
  };
  renderView();
}
async function adminNotificationDialog(user){
  if(!isAdmin||!user)return;
  const fullName=[user.first_name,user.last_name].filter(Boolean).join(" ")||user.email||"Usuario";
  const loadHistory=async()=>{
    const {data,error}=await db.from("notifications").select("id,type,title,message,read_at,created_at,sent_by").eq("user_id",user.id).eq("type","admin_message").order("created_at",{ascending:false}).limit(100);
    if(error){toast(error.message);return}
    const history=document.getElementById("admin-notification-history");if(!history)return;
    history.innerHTML=data?.length?data.map(n=>{const sender=adminUsers.find(u=>u.id===n.sent_by);const senderName=sender?([sender.first_name,sender.last_name].filter(Boolean).join(" ")||sender.email):n.sent_by===currentUser.id?displayName():"Administrador";return `<article class="admin-message-history-item"><div class="notification-card-heading"><strong>${esc(n.title)}</strong><span class="academic-status ${n.read_at?"status-approved":"status-pending"}">${n.read_at?"Leída":"No leída"}</span></div><p>${esc(n.message)}</p><div class="admin-message-meta"><span>Enviada: ${new Intl.DateTimeFormat("es-UY",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}).format(new Date(n.created_at))}</span><span>Por: ${esc(senderName)}</span>${n.read_at?`<span>Leída: ${new Intl.DateTimeFormat("es-UY",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}).format(new Date(n.read_at))}</span>`:""}</div></article>`}).join(""):'<p class="muted">Todavía no le enviaste notificaciones a este usuario.</p>';
  };
  showModal(`<div class="modal-box admin-notification-modal"><span class="eyebrow">Administración · Mensaje directo</span><h2>Notificar a ${esc(fullName)}</h2><p class="muted">${esc(user.email||"")}</p><form id="admin-notification-form"><div class="field"><label for="admin-notification-title">Título</label><input id="admin-notification-title" name="title" maxlength="100" required placeholder="Ej. Información importante"></div><div class="field"><label for="admin-notification-message">Mensaje</label><textarea id="admin-notification-message" name="message" rows="4" maxlength="1500" required placeholder="Escribí el mensaje para este usuario…"></textarea><small class="muted">Máximo 1500 caracteres.</small></div><div class="modal-actions"><button type="submit" class="btn" id="send-admin-notification">Enviar notificación</button></div></form><div class="admin-notification-history-head"><h3>Historial de notificaciones</h3><button type="button" class="btn ghost" id="refresh-admin-notification-history">Actualizar</button></div><div id="admin-notification-history" class="admin-notification-history"><p class="muted">Cargando historial…</p></div></div>`);

  document.getElementById("refresh-admin-notification-history").onclick=loadHistory;
  document.getElementById("admin-notification-form").onsubmit=async e=>{
    e.preventDefault();const title=document.getElementById("admin-notification-title").value.trim(),message=document.getElementById("admin-notification-message").value.trim(),button=document.getElementById("send-admin-notification");
    if(!title||!message)return toast("Completá el título y el mensaje.");
    button.disabled=true;button.textContent="Enviando…";
    const {error}=await db.from("notifications").insert({user_id:user.id,type:"admin_message",title,message,data:{source:"admin_manual"},sent_by:currentUser.id});
    if(error){button.disabled=false;button.textContent="Enviar notificación";return toast(error.message)}
    document.getElementById("admin-notification-form").reset();button.disabled=false;button.textContent="Enviar notificación";toast("Notificación enviada a "+fullName+".");await loadHistory();
  };
  await loadHistory();
}
function adminViewUserDialog(user){
  if(!isAdmin||!user)return;
  const fullName=[user.first_name,user.last_name].filter(Boolean).join(" ")||"—";
  const roleLabel=user.role==="admin"?"Administrador":user.role==="creator"?"Creador":"Estudiante";
  const avatarPath=user.avatar_path;const avatarUrl=avatarPath?db.storage.from("profile-avatars").getPublicUrl(avatarPath).data.publicUrl+"?v="+encodeURIComponent(user.avatar_updated_at||"1"):"";showModal(`<div class="modal-box"><span class="eyebrow">Administración de usuarios</span><h2>Información del usuario</h2><div class="admin-user-details-header"><div class="avatar admin-user-details-avatar">${adminUserAvatarMarkup(user)}</div><div class="admin-user-details-name"><strong>${esc(fullName)}</strong><span class="muted">${esc(user.email||"")}</span></div></div><div class="admin-user-details"><div><span class="muted">Nombre y apellido</span><strong>${esc(fullName)}</strong></div><div><span class="muted">Correo electrónico</span><strong>${esc(user.email||"—")}</strong></div><div><span class="muted">Rol</span><strong>${roleLabel}</strong></div><div><span class="muted">Estado de la cuenta</span><strong>${user.is_active?"Activa":"Desactivada"}</strong></div><div><span class="muted">Fecha de registro</span><strong>${dateLabel(user.created_at)}</strong></div></div></div>`);

}
async function adminSubjectAccessDialog(user){
  if(!isAdmin||!user||user.role!=="student")return;
  showModal(`<div class="modal-box access-tree-modal"><span class="eyebrow">Administración de accesos</span><h2>Permisos de biblioteca</h2><p class="muted">${esc(user.first_name||"")} ${esc(user.last_name||"")} · ${esc(user.email||"")}</p><p class="muted">Seleccioná carpetas completas, subcarpetas o archivos individuales. Las excepciones dentro de una carpeta compartida se mantienen. El estudiante solo puede visualizar y no puede descargar ni editar.</p><div id="subject-access-list" class="admin-access-tree"><p class="muted">Cargando permisos…</p></div><p id="subject-access-error" class="muted" role="alert"></p><div class="modal-actions"><button type="button" class="btn ghost" id="cancel-subject-access">Cancelar</button><button type="button" class="btn" id="save-subject-access">Guardar permisos</button></div></div>`);
  document.getElementById("cancel-subject-access").onclick=closeModal;
  const list=document.getElementById("subject-access-list"),errorBox=document.getElementById("subject-access-error"),save=document.getElementById("save-subject-access");
  const key=(type,id)=>type+":"+id;
  try{
    const {data:rules,error}=await db.from("library_access_rules").select("resource_type,resource_id,access").eq("user_id",user.id);
    if(error)throw error;
    const explicit=new Map((rules||[]).map(r=>[key(r.resource_type,r.resource_id),r.access]));
    const liveSubjects=subjects.filter(s=>!s.deleted_at);
    const children=id=>liveSubjects.filter(s=>s.parent_id===id).sort((a,b)=>a.name.localeCompare(b.name,"es",{sensitivity:"base"}));
    const files=id=>summaries.filter(s=>!s.deleted_at&&s.subject_id===id).sort((a,b)=>a.title.localeCompare(b.title,"es",{sensitivity:"base"}));
    const folderState=id=>{
      let current=liveSubjects.find(s=>s.id===id),access=null,depth=0;
      while(current&&depth++<100){const rule=explicit.get(key("subject",current.id));if(rule){access=rule==="allow";break}current=liveSubjects.find(s=>s.id===current.parent_id)}
      return access===true;
    };
    const fileState=file=>{const direct=explicit.get(key("summary",file.id));return direct?direct==="allow":folderState(file.subject_id)};
    const descendantStates=id=>{
      const values=[];
      const walk=folderId=>{for(const child of children(folderId)){values.push(folderState(child.id));walk(child.id)}for(const file of files(folderId))values.push(fileState(file))};
      walk(id);return values;
    };
    const renderFile=file=>{
      const checked=fileState(file);
      return `<label class="access-tree-row access-tree-file"><input type="checkbox" data-access-type="summary" data-access-id="${file.id}" ${checked?"checked":""}><span class="access-tree-file-name">${esc(file.title)}</span></label>`;
    };
    const renderFolder=folder=>{
      const checked=folderState(folder.id),desc=descendantStates(folder.id),mixed=desc.some(v=>v!==checked);
      return `<details class="access-tree-folder" open><summary><span class="access-tree-row"><input type="checkbox" data-access-type="subject" data-access-id="${folder.id}" ${checked?"checked":""} data-mixed="${mixed?"true":"false"}><span class="access-tree-folder-name">${esc(folder.name)}</span></span></summary><div class="access-tree-children">${children(folder.id).map(renderFolder).join("")}${files(folder.id).map(renderFile).join("")}</div></details>`;
    };
    const roots=liveSubjects.filter(s=>!s.parent_id).sort((a,b)=>a.name.localeCompare(b.name,"es",{sensitivity:"base"}));
    list.innerHTML=roots.length?roots.map(renderFolder).join(""):'<p class="muted">Todavía no hay carpetas creadas.</p>';
    const bindTreeInputs=()=>{
      list.querySelectorAll('input[data-access-type]').forEach(control=>{
        control.indeterminate=control.dataset.mixed==="true";
        control.onchange=()=>{
          explicit.set(key(control.dataset.accessType,control.dataset.accessId),control.checked?"allow":"deny");
          const scroll=list.scrollTop;
          list.innerHTML=roots.map(renderFolder).join("");
          list.scrollTop=scroll;
          bindTreeInputs();
        };
      });
    };
    bindTreeInputs();
    save.onclick=async()=>{
      save.disabled=true;save.textContent="Guardando…";errorBox.textContent="";
      try{
        const payload=[...explicit.entries()].map(([k,access])=>{const [resource_type,resource_id]=k.split(":");return {user_id:user.id,resource_type,resource_id,access,granted_by:currentUser.id,updated_at:new Date().toISOString()}});
        if(payload.length){const {error:e}=await db.from("library_access_rules").upsert(payload,{onConflict:"user_id,resource_type,resource_id"});if(e)throw e;}
        closeModal();await refresh();toast("Permisos de visualización actualizados.");
      }catch(e){errorBox.textContent=e.message||"No se pudieron guardar los permisos.";save.disabled=false;save.textContent="Guardar permisos";}
    };
  }catch(e){list.innerHTML="";errorBox.textContent=e.message||"No se pudieron cargar los permisos.";}
}
function adminEditUserDialog(user){
  if(!isAdmin||!user||user.role==="admin")return;
  showModal(`<div class="modal-box"><span class="eyebrow">Administración de usuarios</span><h2>Modificar usuario</h2><p class="muted">${esc(user.email)}.</p><form id="admin-user-form"><div class="field"><label for="admin-user-first">Nombre</label><input id="admin-user-first" name="first_name" maxlength="60" required value="${esc(user.first_name||"")}"></div><div class="field"><label for="admin-user-last">Apellido</label><input id="admin-user-last" name="last_name" maxlength="60" required value="${esc(user.last_name||"")}"></div><label class="pastel-toggle"><input type="checkbox" id="admin-reset-password"> Restablecer contraseña y generar una temporal</label><p class="muted">Si marcás esta opción, el usuario deberá elegir una contraseña nueva al ingresar.</p><p id="admin-user-error" class="muted" role="alert"></p><div class="modal-actions"><button type="button" class="btn ghost" id="admin-user-cancel">Cancelar</button><button type="submit" class="btn" id="admin-user-save">Guardar cambios</button></div></form><div class="admin-edit-user-actions"><span class="eyebrow">Acciones de la cuenta</span><div class="admin-edit-user-action-buttons"><button type="button" class="btn ${user.is_active?"danger":"secondary"}" id="admin-edit-toggle-account">${user.is_active?"Desactivar cuenta":"Reactivar cuenta"}</button>${user.role==="student"?'<button type="button" class="btn secondary" id="admin-edit-permissions">Permisos de biblioteca</button>':""}</div></div></div>`);
  const form=document.getElementById("admin-user-form");
  document.getElementById("admin-user-cancel").onclick=closeModal;
  const toggle=document.getElementById("admin-edit-toggle-account");
  toggle.onclick=async()=>{
    const nextActive=!user.is_active;
    if(!await confirmAction((nextActive?"¿Reactivar":"¿Desactivar")+" la cuenta de "+user.email+"? "+(nextActive?"Podrá volver a iniciar sesión.":"Se bloqueará el inicio de sesión y el acceso a sus datos, sin borrar su información."),{title:nextActive?"Reactivar cuenta":"Desactivar cuenta",confirmText:nextActive?"Reactivar":"Desactivar",danger:!nextActive}))return;
    toggle.disabled=true;
    try{
      const {data,error}=await db.functions.invoke("admin-manage-user",{body:{action:"set_active",user_id:user.id,is_active:nextActive}});
      if(error)throw error;if(data?.error)throw new Error(data.error);
      closeModal();await refresh();toast(nextActive?"Cuenta reactivada.":"Cuenta desactivada.");
    }catch(err){toast(err.message||"No se pudo cambiar el estado de la cuenta.");toggle.disabled=false}
  };
  const permissions=document.getElementById("admin-edit-permissions");
  if(permissions)permissions.onclick=()=>{closeModal();adminSubjectAccessDialog(user)};
  form.onsubmit=async e=>{
    e.preventDefault();
    const first=form.elements.first_name.value.trim(),last=form.elements.last_name.value.trim();
    const reset=document.getElementById("admin-reset-password").checked;
    const error=document.getElementById("admin-user-error"),button=document.getElementById("admin-user-save");
    if(!first||!last){error.textContent="Ingresá nombre y apellido.";return}
    button.disabled=true;button.textContent="Guardando…";error.textContent="";
    try{
      const {data,error:fnError}=await db.functions.invoke("admin-manage-user",{body:{user_id:user.id,first_name:first,last_name:last,reset_password:reset}});
      if(fnError)throw fnError;
      if(data?.error)throw new Error(data.error);
      if(reset){
        showModal(`<div class="modal-box"><span class="eyebrow">Restablecimiento realizado</span><h2>Contraseña temporal</h2><p>Compartila directamente con el usuario. No se volverá a mostrar después de cerrar esta ventana.</p><div class="field"><input id="temporary-password-result" type="text" readonly value="${esc(data.temporary_password||"")}"></div><div class="modal-actions"><button class="btn secondary" id="copy-temporary-password" type="button">Copiar contraseña</button><button class="btn" id="close-temporary-password" type="button">Listo</button></div></div>`);
        document.getElementById("copy-temporary-password").onclick=async()=>{try{await navigator.clipboard.writeText(data.temporary_password);toast("Contraseña copiada.")}catch{toast("No se pudo copiar automáticamente; seleccioná el texto.")}};
        document.getElementById("close-temporary-password").onclick=async()=>{closeModal();await refresh();toast("Usuario actualizado.")};
      }else{closeModal();await refresh();toast("Usuario actualizado correctamente.")}
    }catch(err){error.textContent=err.message||"No se pudo modificar el usuario.";button.disabled=false;button.textContent="Guardar cambios"}
  };
}
function forcePasswordChangeDialog(){
  if(!currentProfile?.force_password_change)return;
  showModal(`<div class="modal-box"><span class="eyebrow">Seguridad de la cuenta</span><h2>Elegí una nueva contraseña</h2><p class="muted">Estás ingresando con una contraseña temporal. Antes de acceder a tu biblioteca, tenés que crear una contraseña personal.</p><form id="force-password-form"><div class="field"><label for="forced-new-password">Nueva contraseña</label><input id="forced-new-password" name="password" type="password" minlength="10" autocomplete="new-password" required></div><div class="field"><label for="forced-confirm-password">Confirmar contraseña</label><input id="forced-confirm-password" name="confirm" type="password" minlength="10" autocomplete="new-password" required></div><p id="forced-password-error" class="muted" role="alert"></p><button class="btn full" id="forced-password-submit" type="submit">Guardar nueva contraseña</button></form></div>`);
  document.getElementById("force-password-form").onsubmit=async e=>{
    e.preventDefault();
    const form=e.currentTarget,password=form.elements.password.value,confirmPassword=form.elements.confirm.value,error=document.getElementById("forced-password-error"),button=document.getElementById("forced-password-submit");
    if(password.length<10){error.textContent="Usá al menos 10 caracteres.";return}
    if(password!==confirmPassword){error.textContent="Las contraseñas no coinciden.";return}
    button.disabled=true;button.textContent="Actualizando…";error.textContent="";
    try{
      const {error:updateError}=await db.auth.updateUser({password});
      if(updateError)throw updateError;
      const {error:rpcError}=await db.rpc("complete_password_change");
      if(rpcError)throw rpcError;
      const {data:userData}=await db.auth.getUser();if(userData.user)currentUser=userData.user;
      const {data:profileData,error:profileError}=await db.from("profiles").select("*").eq("id",currentUser.id).single();
      if(profileError)throw profileError;
      currentProfile=profileData;closeModal();await refresh();toast("Contraseña actualizada. ¡Bienvenido/a!");
    }catch(err){error.textContent=err.message||"No se pudo cambiar la contraseña.";button.disabled=false;button.textContent="Guardar nueva contraseña"}
  };
}
function renderShell(){
 bindActivityDetailsClicks();
  if(currentSection==="admin"&&!isAdmin)currentSection="library";
  const email=currentUser.email||"",name=displayName();
  const homeView=!activeSubject&&!showTrash&&currentSection==="library";
   const homeSection=(id,title,subtitle,content)=>`<details class="home-collapsible-section" data-home-section="${id}" ${homeSectionOpen(id)?"open":""}><summary class="home-collapsible-heading"><span><strong>${title}</strong>${subtitle?`<small>${subtitle}</small>`:""}</span><span class="home-section-chevron" aria-hidden="true"></span></summary>${content}</details>`;
  const canManageContent=isAdmin||isCreator;
  const visibleAdminUsers=adminUsers.filter(u=>u.id!==currentUser?.id);
  const filteredAdminUsers=visibleAdminUsers.filter(u=>!adminUserSearch||[u.first_name,u.last_name,u.email].join(" ").toLocaleLowerCase("es").includes(adminUserSearch.toLocaleLowerCase("es")));
  const sortedAdminUsers=[...filteredAdminUsers].sort((a,b)=>{
    const nameA=[a.first_name,a.last_name].filter(Boolean).join(" ").trim()||a.email||"";
    const nameB=[b.first_name,b.last_name].filter(Boolean).join(" ").trim()||b.email||"";
    if(adminSortMode==="name-az")return nameA.localeCompare(nameB,"es",{sensitivity:"base"});
    if(adminSortMode==="name-za")return nameB.localeCompare(nameA,"es",{sensitivity:"base"});
    if(adminSortMode==="date-newest")return new Date(b.created_at)-new Date(a.created_at);
    if(adminSortMode==="date-oldest")return new Date(a.created_at)-new Date(b.created_at);
    const rank={admin:0,creator:1,student:2};
    return (rank[a.role]??9)-(rank[b.role]??9)||nameA.localeCompare(nameB,"es",{sensitivity:"base"});
  });
  const pageContent=currentSection==="calendar" ? calendarPageMarkup() : currentSection==="admin" && isAdmin ? `<section class="notes-page"><div class="section-head"><div><span class="eyebrow">Administración</span><h1>Usuarios</h1><p class="muted">Cuentas registradas y permisos de acceso.</p><span class="academic-status status-approved admin-user-summary">${visibleAdminUsers.length} usuarios · ${visibleAdminUsers.filter(u=>u.is_active).length} activos · ${visibleAdminUsers.filter(u=>!u.is_active).length} inactivos</span></div></div><div class="admin-user-tools admin-user-tools-below"><input class="search-input admin-user-search" id="admin-user-search" type="search" placeholder="Buscar por nombre o correo…" value="${esc(adminUserSearch)}" aria-label="Buscar usuarios por nombre o correo"><label class="muted" for="admin-user-sort">Ordenar por</label><select class="toolbar-select" id="admin-user-sort"><option value="role" ${adminSortMode==="role"?"selected":""}>Tipo de usuario</option><option value="name-az" ${adminSortMode==="name-az"?"selected":""}>Nombre A-Z</option><option value="name-za" ${adminSortMode==="name-za"?"selected":""}>Nombre Z-A</option><option value="date-newest" ${adminSortMode==="date-newest"?"selected":""}>Registro: más recientes</option><option value="date-oldest" ${adminSortMode==="date-oldest"?"selected":""}>Registro: más antiguos</option></select></div><div class="academic-table-wrap admin-users-table-wrap"><table class="academic-table admin-users-table"><thead><tr><th>Nombre y apellido</th><th>Correo electrónico</th><th>Acciones</th></tr></thead><tbody>${sortedAdminUsers.map(u=>`<tr><td><div class="admin-user-name-cell"><span class="avatar admin-user-avatar">${adminUserAvatarMarkup(u)}</span><span class="admin-user-name">${esc([u.first_name,u.last_name].filter(Boolean).join(" ")||"—")}</span></div></td><td>${esc(u.email)}</td><td><div class="admin-row-actions">${["student","creator"].includes(u.role)?`<button class="btn secondary admin-icon-action action-edit" type="button" data-edit-user="${u.id}">Modificar</button>`:""}<button class="btn ghost admin-icon-action action-view" type="button" data-view-user="${u.id}" aria-label="Ver" title="Ver"><svg class="admin-action-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 11v5M12 8h.01"></path></svg><span>Ver</span></button><button class="btn ghost admin-icon-action action-notify" type="button" data-notify-user="${u.id}" aria-label="Notificar" title="Notificar"><svg class="admin-action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"></path><path d="M10 21h4"></path></svg><span>Notificar</span></button></div></td></tr>`).join("")}</tbody></table></div><section class="admin-activity-section"><div class="section-head"><div><span class="eyebrow">Seguridad y seguimiento</span><h2>Registro de actividad</h2><p class="muted">Últimos movimientos en materias y archivos.</p></div><button class="btn secondary" id="refresh-activity-log" type="button">Actualizar</button></div><div class="academic-table-wrap"><table class="academic-table admin-activity-table"><thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Elemento</th><th>Detalles</th></tr></thead><tbody>${activityLogs.length?activityLogs.map(log=>{const actor=adminUsers.find(u=>u.id===log.actor_id);const actorName=actor?([actor.first_name,actor.last_name].filter(Boolean).join(" ")||actor.email):"Usuario";const actionLabel=({created:"Creó",updated:"Modificó",deleted:"Eliminó"})[log.action]||log.action||"Actividad";const resourceLabel=log.resource_type==="subject"?"Carpeta":"Archivo";return `<tr><td>${new Intl.DateTimeFormat("es-UY",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}).format(new Date(log.created_at))}</td><td>${esc(actorName)}</td><td>${esc(actionLabel)}</td><td>${esc(log.resource_name||resourceLabel)} <span class="muted">${resourceLabel}</span></td><td><div class="admin-row-actions"><button class="btn ghost admin-icon-action action-view" type="button" data-activity-details="${esc(log.id)}"><span>Ver detalles</span></button></div></td></tr>`}).join(""):`<tr><td colspan="5" class="muted">Todavía no hay movimientos registrados.</td></tr>`}</tbody></table></div></section></section>` : currentSection==="notes" ? `<section class="notes-page"><div class="section-head"><div><span class="eyebrow">Seguimiento académico</span><h1>Calificaciones</h1><p class="muted">Materias, calificaciones y estados de cada año.</p></div><button class="btn accent-soft" id="new-academic-record">Agregar materia</button></div><div id="academic-record-list"></div></section>` : homeView
    ? `<section class="welcome"><div><span class="eyebrow">Tu espacio de estudio</span><h1>${currentHomeGreeting[0]}</h1><p>${currentHomeGreeting[1]}</p></div></section>${currentSection==="library"&&homeView?`<div class="toolbar library-tools"><div class="library-search-row"><div class="search-wrap"><span class="search-icon">⌕</span><input class="search-input" id="global-search" placeholder="Buscar materias, resúmenes o etiquetas…" value="${esc(searchTerm)}"></div><details class="library-filter-menu"><summary>Filtros</summary><div class="library-filter-popover"><label>Ordenar por<select class="toolbar-select" id="sort-mode"><option value="newest" ${sortMode==="newest"?"selected":""}>Más recientes</option><option value="oldest" ${sortMode==="oldest"?"selected":""}>Más antiguos</option><option value="az-numeric" ${sortMode==="az-numeric"?"selected":""}>Nombre A-Z</option><option value="za" ${sortMode==="za"?"selected":""}>Nombre Z-A</option></select></label><label>Estado<select class="toolbar-select" id="status-filter"><option value="" ${!statusFilter?"selected":""}>Todos los estados</option><option value="Pendiente" ${statusFilter==="Pendiente"?"selected":""}>Pendiente</option><option value="En estudio" ${statusFilter==="En estudio"?"selected":""}>En estudio</option><option value="Estudiado" ${statusFilter==="Estudiado"?"selected":""}>Estudiado</option></select></label><label>Tipo de archivo<select class="toolbar-select" id="file-type-filter"><option value="" ${!fileTypeFilter?"selected":""}>Todos los tipos</option><option value="html" ${fileTypeFilter==="html"?"selected":""}>HTML</option><option value="pdf" ${fileTypeFilter==="pdf"?"selected":""}>PDF</option><option value="docx" ${fileTypeFilter==="docx"?"selected":""}>Word</option></select></label><label>Etiqueta<select class="toolbar-select" id="tag-filter"><option value="">Todas las etiquetas</option>${[...new Set(summaries.flatMap(s=>s.tags||[]))].sort().map(t=>`<option value="${esc(t)}" ${tagFilter===t?"selected":""}>${esc(t)}</option>`).join("")}</select></label></div></details></div><div class="library-action-row"></div></div>`:""}
      <section id="shared-files-section" hidden><div class="section-head home-section-head"><h2>Archivos compartidos conmigo</h2><span class="muted">Acceso individual</span></div><div id="shared-files-list" class="summary-grid"></div></section><section class="academic-years-section"><div class="section-head subjects-section-head"><div><h2>Mis materias</h2><p class="muted">Organizadas por año y semestre</p></div><span class="subject-actions">${canManageContent?'<button class="btn" id="upload-file">Subir Archivo</button>':""}<details class="folder-sort-menu"><summary class="academic-more-button" aria-label="Opciones de carpetas" title="Opciones de carpetas">⋮</summary><div class="folder-sort-popover">${canManageContent?'<button type="button" class="btn ghost" id="new-academic-year">Agregar año</button>':""}<label>Ordenar carpetas<select class="toolbar-select" id="folder-sort-mode"><option value="az-numeric" ${folderSortMode==="az-numeric"?"selected":""}>Nombre A-Z</option><option value="za" ${folderSortMode==="za"?"selected":""}>Nombre Z-A</option><option value="newest" ${folderSortMode==="newest"?"selected":""}>Más recientes</option><option value="oldest" ${folderSortMode==="oldest"?"selected":""}>Más antiguos</option></select></label></div></details></span></div><div id="academic-year-list"></div></section>
      ${homeSection("favorites","⭐ Favoritos","Tus resúmenes importantes",`<div id="favorites-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div>`)}${homeSection("continue","Continuar estudiando",`<span class="muted" id="continue-time"></span>`,`<div id="continue-study-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div>`)}${homeSection("recent","🕘 Últimos abiertos","Para continuar donde quedaste",`<div id="recent-open-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div>`)}${homeSection("added","Agregados recientemente","Lo último que subiste",`<div id="summary-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div>`)}`
    : showTrash ? `<section class="folder-page"><div class="folder-back-row"><button class="btn ghost" id="back-home">← Volver al inicio</button></div><div class="folder-page-head"><div class="folder-heading"><span class="eyebrow">Elementos eliminados</span><h1>Papelera</h1><p>Los resúmenes permanecen acá hasta que los restaures o los elimines definitivamente.</p></div><button class="btn danger" id="empty-trash">Vaciar papelera</button></div><div id="trash-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div></section>`
    : `<section class="folder-page"><div class="folder-back-row"><button class="btn ghost" id="back-home">${activeSubject.parent_id?"← Volver a carpeta superior":"← Volver al inicio"}</button></div><div class="folder-page-head"><div class="folder-heading"><span class="eyebrow">${activeSubject.parent_id?"Carpeta":"Materia"}</span><h1>${esc(activeSubject.name)}</h1><p>${esc(activeSubject.description||"Tus resúmenes de esta carpeta.")}</p><span class="muted">${summaries.filter(s=>s.subject_id===activeSubject.id).length} archivos</span></div>${canManageContent?'<button class="btn" id="upload-folder-file">Subir Archivo</button>':""}</div><div class="section-head"><h2>Subcarpetas</h2>${canManageContent ? '<button class="btn secondary" id="new-subfolder">Agregar carpeta</button>' : ""}</div><div id="subfolder-list" class="subject-grid"></div><div class="section-head folder-summaries-head"><h2>Archivos de esta carpeta</h2><button class="btn secondary" id="toggle-folder-summaries" type="button" aria-expanded="true"><svg class="visibility-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a16 16 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.3 0 2.5-.3 3.6-.8"/></svg> Ocultar</button></div><div id="summary-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div></section>`;
  app.innerHTML=`<div class="app-layout ${sidebarCollapsed?"sidebar-collapsed":""}"><aside class="side-nav"><div class="brand sidebar-brand"><span>Menú</span></div><button class="sidebar-toggle" id="sidebar-toggle" type="button" aria-label="${sidebarCollapsed?"Expandir menú":"Contraer menú"}" title="${sidebarCollapsed?"Expandir menú":"Contraer menú"}">${sidebarCollapsed?"»":"«"}</button><button class="mobile-nav-toggle" id="mobile-nav-toggle" type="button" aria-expanded="false" aria-controls="main-navigation"><span class="mobile-nav-current">${showTrash?"Papelera":currentSection==="library"?"Inicio":currentSection==="notes"?"Calificaciones":currentSection==="calendar"?"Calendario":currentSection==="admin"?"Administración":"Menú"}</span><span class="mobile-nav-chevron" aria-hidden="true"><svg viewBox="0 0 20 20" focusable="false"><path d="m5 7.5 5 5 5-5"/></svg></span></button><nav id="main-navigation"><button class="nav-item ${currentSection==="library"&&!showTrash?"active":""}" id="nav-library" data-tooltip="Inicio" aria-label="Inicio">▤ <span>Inicio</span></button><button class="nav-item ${currentSection==="notes"?"active":""}" id="nav-notes" data-tooltip="Calificaciones" aria-label="Calificaciones">▦ <span>Calificaciones</span></button><button class="nav-item ${currentSection==="calendar"?"active":""}" id="nav-calendar" data-tooltip="Calendario" aria-label="Calendario">▣ <span>Calendario</span></button>${canManageContent?`<button class="nav-item nav-trash-item ${showTrash?"active":""}" id="nav-trash" data-tooltip="Papelera" aria-label="Papelera"><svg class="nav-trash-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m5 4v6m4-6v6"/></svg><span>Papelera${summaries.some(s=>s.deleted_at)?" ("+summaries.filter(s=>s.deleted_at).length+")":""}</span></button>`:""}${isAdmin?`<button class="nav-item ${currentSection==="admin"?"active":""}" id="nav-admin" data-tooltip="Administración" aria-label="Administración">⚙ <span>Administración</span></button>`:""}</nav><div class="side-nav-bottom"><span class="avatar side-avatar">${avatarMarkup(name)}</span><span class="user-email muted">${esc(name)}</span><button class="btn ghost" id="profile-button-side" data-tooltip="Mi perfil" aria-label="Mi perfil">Mi perfil</button><button class="btn logout-button" id="logout">Cerrar sesión</button></div></aside><main class="app-shell"><header class="topbar"><div class="brand page-brand" id="home-brand" role="button" tabindex="0" aria-label="Volver al inicio" title="Volver al inicio"><span class="brand-mark">✳</span><span class="brand-title-text">Mi Biblioteca</span><span class="home-hint">Ir al inicio</span></div><div class="top-actions"><button class="notification-bell-button" id="notifications-center-button" type="button" aria-label="Centro de notificaciones" data-tooltip="Notificaciones"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><span class="notification-count top-notification-count" ${unreadNotificationsCount()?"":'hidden'}>${unreadNotificationsCount()}</span></button><button class="avatar avatar-button" id="profile-avatar" type="button" aria-label="Abrir mi perfil">${avatarMarkup(name)}<span class="avatar-hint">Mi perfil</span></button></div></header>${pageContent}</main></div>`;
  const mobileNavToggle=document.getElementById("mobile-nav-toggle");if(mobileNavToggle)mobileNavToggle.onclick=()=>{const side=document.querySelector(".side-nav");const expanded=side.classList.toggle("mobile-nav-open");mobileNavToggle.setAttribute("aria-expanded",String(expanded))};const sidebarToggle=document.getElementById("sidebar-toggle");if(sidebarToggle)sidebarToggle.onclick=()=>{sidebarCollapsed=!sidebarCollapsed;localStorage.setItem("miBibliotecaSidebarCollapsed_v2",String(sidebarCollapsed));renderShell()};
  const profileAvatar=document.getElementById("profile-avatar");if(profileAvatar)profileAvatar.onclick=profileDialog;const profileSide=document.getElementById("profile-button-side");if(profileSide)profileSide.onclick=profileDialog;const centerBellButton=document.getElementById("notifications-center-button");if(centerBellButton)centerBellButton.onclick=()=>notificationsCenterDialog("all");const logout=async()=>{const {error}=await db.auth.signOut();if(error)toast("No se pudo cerrar la sesión: "+error.message)};const sidebarLogout=document.getElementById("logout");if(sidebarLogout)sidebarLogout.onclick=logout;
  document.getElementById("nav-library").onclick=()=>{currentSection="library";showTrash=false;activeSubject=null;renderShell()};const homeBrand=document.getElementById("home-brand");if(homeBrand){const goHome=()=>{currentSection="library";showTrash=false;activeSubject=null;chooseHomeGreeting();renderShell()};homeBrand.onclick=goHome;homeBrand.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();goHome()}}}document.getElementById("nav-notes").onclick=()=>{currentSection="notes";showTrash=false;activeSubject=null;renderShell()};const calendarNav=document.getElementById("nav-calendar");if(calendarNav)calendarNav.onclick=()=>{currentSection="calendar";showTrash=false;activeSubject=null;renderShell()};document.querySelectorAll("[data-calendar-month]").forEach(b=>b.onclick=()=>{const now=new Date();calendarCursor=new Date(now.getFullYear(),now.getMonth(),1);selectedCalendarDate=new Date(now.getFullYear(),now.getMonth(),now.getDate());renderShell()});const monthSelect=document.getElementById("calendar-month-select"),yearSelect=document.getElementById("calendar-year-select");const jumpCalendar=()=>{if(!monthSelect||!yearSelect)return;const y=Number(yearSelect.value),requestedMonth=Number(monthSelect.value),maxKey=calendarMaxDateKey(),maxY=Number(maxKey.slice(0,4)),maxM=Number(maxKey.slice(5,7))-1,m=y===maxY?Math.min(requestedMonth,maxM):requestedMonth;calendarCursor=new Date(y,m,1);selectedCalendarDate=new Date(y,m,1);renderShell()};if(monthSelect)monthSelect.onchange=jumpCalendar;if(yearSelect)yearSelect.onchange=()=>{if(!monthSelect||!yearSelect)return;monthSelect.value="0";jumpCalendar()};const prevMonth=document.getElementById("calendar-prev-month"),nextMonth=document.getElementById("calendar-next-month");if(prevMonth)prevMonth.onclick=()=>{calendarCursor=new Date(calendarCursor.getFullYear(),calendarCursor.getMonth()-1,1);selectedCalendarDate=new Date(calendarCursor.getFullYear(),calendarCursor.getMonth(),1);renderShell()};if(nextMonth)nextMonth.onclick=()=>{const maxKey=calendarMaxDateKey(),maxDate=calendarDateFromKey(maxKey),candidate=new Date(calendarCursor.getFullYear(),calendarCursor.getMonth()+1,1);if(candidate>new Date(maxDate.getFullYear(),maxDate.getMonth(),1))return;calendarCursor=candidate;selectedCalendarDate=new Date(candidate.getFullYear(),candidate.getMonth(),1);renderShell()};document.querySelectorAll("[data-calendar-day]").forEach(b=>b.onclick=()=>{selectedCalendarDate=calendarDateFromKey(b.dataset.calendarDay);renderShell()});const eventSearch=document.getElementById("calendar-search");if(eventSearch)eventSearch.oninput=e=>{calendarSearchTerm=e.target.value;const pos=e.target.selectionStart;renderShell();const input=document.getElementById("calendar-search");if(input){input.focus();input.setSelectionRange(pos,pos)}};const calendarStatusSelect=document.getElementById("calendar-status-filter");if(calendarStatusSelect)calendarStatusSelect.onchange=e=>{calendarStatusFilter=e.target.value;renderShell()};const scopeFilter=document.getElementById("calendar-scope-filter");if(scopeFilter)scopeFilter.onchange=e=>{calendarScopeFilter=e.target.value;renderShell()};const periodFilter=document.getElementById("calendar-period-filter");if(periodFilter)periodFilter.onchange=e=>{calendarPeriodFilter=e.target.value;renderShell()};const clearPeriod=document.getElementById("clear-calendar-period");if(clearPeriod)clearPeriod.onclick=()=>{calendarPeriodFilter="";renderShell()};const periodSearch=document.getElementById("calendar-period-search");if(periodSearch)periodSearch.oninput=e=>{calendarPeriodSearchTerm=e.target.value;const pos=e.target.selectionStart;renderShell();const input=document.getElementById("calendar-period-search");if(input){input.focus();input.setSelectionRange(pos,pos)}};const notificationsButton=document.getElementById("calendar-notifications");if(notificationsButton)notificationsButton.onclick=calendarNotificationsDialog;document.querySelectorAll("[data-copy-global-event]").forEach(b=>b.onclick=()=>calendarCopyGlobalEvent(b.dataset.copyGlobalEvent));const newEvent=document.getElementById("new-calendar-event"),newEventSelected=document.getElementById("new-calendar-event-selected");if(newEvent)newEvent.onclick=()=>calendarEventDialog(null,calendarDateKey(selectedCalendarDate));if(newEventSelected)newEventSelected.onclick=()=>calendarEventDialog(null,calendarDateKey(selectedCalendarDate));const newPeriod=document.getElementById("new-calendar-period"),newPeriod2=document.getElementById("new-calendar-period-secondary");if(newPeriod)newPeriod.onclick=()=>calendarPeriodDialog();if(newPeriod2)newPeriod2.onclick=()=>calendarPeriodDialog();document.querySelectorAll("[data-edit-calendar-event]").forEach(b=>b.onclick=()=>calendarEventDialog(calendarEvents.find(e=>e.id===b.dataset.editCalendarEvent)));document.querySelectorAll("[data-delete-calendar-event]").forEach(b=>b.onclick=()=>calendarDeleteEvent(b.dataset.deleteCalendarEvent));document.querySelectorAll("[data-edit-calendar-period]").forEach(b=>b.onclick=()=>calendarPeriodDialog(calendarPeriods.find(p=>p.id===b.dataset.editCalendarPeriod)));document.querySelectorAll("[data-delete-calendar-period]").forEach(b=>b.onclick=()=>calendarDeletePeriod(b.dataset.deleteCalendarPeriod));document.querySelectorAll("[data-filter-calendar-period]").forEach(b=>b.onclick=()=>{calendarPeriodFilter=b.dataset.filterCalendarPeriod;renderShell()});const adminNav=document.getElementById("nav-admin");if(adminNav)adminNav.onclick=()=>{if(!isAdmin)return;currentSection="admin";showTrash=false;activeSubject=null;renderShell()};if(currentSection==="admin"&&isAdmin)document.querySelectorAll("[data-view-user]").forEach(b=>b.onclick=()=>adminViewUserDialog(adminUsers.find(u=>u.id===b.dataset.viewUser)));if(currentSection==="admin"&&isAdmin)document.querySelectorAll("[data-edit-user]").forEach(b=>b.onclick=()=>adminEditUserDialog(adminUsers.find(u=>u.id===b.dataset.editUser)));if(currentSection==="admin"&&isAdmin)document.querySelectorAll("[data-subject-access]").forEach(b=>b.onclick=()=>adminSubjectAccessDialog(adminUsers.find(u=>u.id===b.dataset.subjectAccess)));
  document.querySelectorAll("[data-notify-user]").forEach(button=>button.onclick=()=>adminNotificationDialog(adminUsers.find(u=>u.id===button.dataset.notifyUser)));const activityRefresh=document.getElementById("refresh-activity-log");if(activityRefresh)activityRefresh.onclick=async()=>{activityRefresh.disabled=true;const {data,error}=await db.from("activity_log").select("id,actor_id,action,resource_type,resource_id,resource_name,details,created_at").order("created_at",{ascending:false}).limit(200);if(error){activityRefresh.disabled=false;return toast(error.message)}activityLogs=data||[];renderShell()};const adminUserSearchInput=document.getElementById("admin-user-search");if(adminUserSearchInput)adminUserSearchInput.oninput=e=>{adminUserSearch=e.target.value;const pos=e.target.selectionStart;renderShell();const next=document.getElementById("admin-user-search");if(next){next.focus();next.setSelectionRange(pos,pos)}};const adminUserSort=document.getElementById("admin-user-sort");if(adminUserSort)adminUserSort.onchange=e=>{adminSortMode=e.target.value;renderShell()};
  if(currentSection==="admin"&&isAdmin)document.querySelectorAll("[data-toggle-user]").forEach(b=>b.onclick=async()=>{const user=adminUsers.find(u=>u.id===b.dataset.toggleUser);if(!user)return;const nextActive=b.dataset.nextActive==="true";if(!await confirmAction((nextActive?"¿Reactivar":"¿Desactivar")+" la cuenta de "+user.email+"? "+(nextActive?"Podrá volver a iniciar sesión.":"Se bloqueará el inicio de sesión y el acceso a sus datos, sin borrar su información."),{title:nextActive?"Reactivar cuenta":"Desactivar cuenta",confirmText:nextActive?"Reactivar":"Desactivar",danger:!nextActive}))return;b.disabled=true;try{const {data,error}=await db.functions.invoke("admin-manage-user",{body:{action:"set_active",user_id:user.id,is_active:nextActive}});if(error)throw error;if(data?.error)throw new Error(data.error);await refresh();toast(nextActive?"Cuenta reactivada.":"Cuenta desactivada.");}catch(err){toast(err.message||"No se pudo cambiar el estado de la cuenta.");b.disabled=false}});
  const newRecord=document.getElementById("new-academic-record");if(newRecord)newRecord.onclick=()=>academicRecordDialog();
  const sortSelect=document.getElementById("sort-mode");if(sortSelect)sortSelect.onchange=e=>{sortMode=e.target.value;localStorage.setItem("miBibliotecaSortMode",sortMode);renderContent()};const statusSelect=document.getElementById("status-filter");if(statusSelect)statusSelect.onchange=e=>{statusFilter=e.target.value;renderContent()};const fileTypeSelect=document.getElementById("file-type-filter");if(fileTypeSelect)fileTypeSelect.onchange=e=>{fileTypeFilter=e.target.value;renderContent()};const tagSelect=document.getElementById("tag-filter");if(tagSelect)tagSelect.onchange=e=>{tagFilter=e.target.value;renderContent()};
  document.querySelectorAll("[data-home-section]").forEach(section=>section.addEventListener("toggle",()=>setHomeSectionState(section.dataset.homeSection,section.open)));
   const globalSearch=document.getElementById("global-search");if(globalSearch)globalSearch.addEventListener("input",e=>{searchTerm=e.target.value;renderContent()});
  const trashNav=document.getElementById("nav-trash");if(trashNav)trashNav.onclick=()=>{currentSection="library";showTrash=true;activeSubject=null;renderShell()};
  const emptyTrash=document.getElementById("empty-trash");if(emptyTrash)emptyTrash.onclick=emptyTrashPermanently;
  if(currentSection==="notes"||currentSection==="admin"||currentSection==="calendar"){}
  else if(showTrash){document.getElementById("back-home").onclick=()=>{showTrash=false;chooseHomeGreeting();renderShell()};}
  else if(homeView){
    const uploadHome=document.getElementById("upload-file");if(uploadHome)uploadHome.onclick=uploadButton;
    const newSubject=document.getElementById("new-subject");if(newSubject)newSubject.onclick=()=>subjectDialog();
  }else{
    document.getElementById("back-home").onclick=()=>{activeSubject=activeSubject.parent_id?subjects.find(s=>s.id===activeSubject.parent_id):null;if(!activeSubject)chooseHomeGreeting();renderShell();renderContent()};
    const uploadFolder=document.getElementById("upload-folder-file");if(uploadFolder)uploadFolder.onclick=()=>uploadButton(true);const newSubfolder=document.getElementById("new-subfolder");if(newSubfolder)newSubfolder.onclick=()=>{if(getSubjectDepth(activeSubject.id)>=5)return toast("Esta carpeta alcanzó el máximo de 5 niveles de subcarpetas.");subjectDialog(null,activeSubject.id)};const toggleFolderSummaries=document.getElementById("toggle-folder-summaries");if(toggleFolderSummaries)toggleFolderSummaries.onclick=()=>{const list=document.getElementById("summary-list");const collapsed=list.classList.toggle("folder-summaries-collapsed");toggleFolderSummaries.setAttribute("aria-expanded",String(!collapsed));toggleFolderSummaries.innerHTML=collapsed?"<svg class=\"visibility-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg> Mostrar":"<svg class=\"visibility-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8\"/><path d=\"M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a16 16 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.3 0 2.5-.3 3.6-.8\"/></svg> Ocultar"};
  }
  renderContent();
}
function equalizeSummaryCards(){
  const grids=[...app.querySelectorAll(".summary-grid:not(.list-view)")];
  const cards=grids.flatMap(grid=>[...grid.querySelectorAll(".summary-card")]);
  if(!cards.length)return;
  cards.forEach(card=>card.style.height="auto");
  const maxHeight=Math.ceil(Math.max(...cards.map(card=>card.getBoundingClientRect().height)));
  cards.forEach(card=>card.style.height=maxHeight+"px");
}
window.addEventListener("resize",()=>requestAnimationFrame(equalizeSummaryCards));
document.addEventListener("click",event=>{const menu=document.querySelector(".library-filter-menu[open]");if(menu&&!menu.contains(event.target))menu.open=false;document.querySelectorAll(".academic-actions-menu:not([hidden])").forEach(menu=>{if(!menu.parentElement.contains(event.target)){menu.hidden=true;menu.previousElementSibling?.setAttribute("aria-expanded","false")}});});
async function toggleSummaryFavorite(summaryId,button){
  if(!currentUser||!summaryId)return;
  const wasFavorite=favoriteSummaryIds.has(summaryId);
  if(button)button.disabled=true;
  const request=wasFavorite
    ? db.from("user_favorites").delete().eq("user_id",currentUser.id).eq("resource_type","summary").eq("resource_id",summaryId)
    : db.from("user_favorites").insert({user_id:currentUser.id,resource_type:"summary",resource_id:summaryId});
  const {error}=await request;
  if(error){if(button)button.disabled=false;toast("No se pudo actualizar el favorito: "+error.message);return}
  if(wasFavorite)favoriteSummaryIds.delete(summaryId);else favoriteSummaryIds.add(summaryId);
  const summary=summaries.find(item=>item.id===summaryId);
  if(summary)summary.is_favorite=!wasFavorite;
  renderContent();
}

async function toggleFavorite(resourceType,resourceId,button){
 if(!currentUser||!resourceId||!["subject","summary"].includes(resourceType))return;
 const set=resourceType==="subject"?favoriteSubjectIds:favoriteSummaryIds,wasFavorite=set.has(resourceId);
 if(button)button.disabled=true;
 const request=wasFavorite?db.from("user_favorites").delete().eq("user_id",currentUser.id).eq("resource_type",resourceType).eq("resource_id",resourceId):db.from("user_favorites").insert({user_id:currentUser.id,resource_type:resourceType,resource_id:resourceId});
 const {error}=await request;if(error){if(button)button.disabled=false;toast("No se pudo actualizar el favorito: "+error.message);return}
 if(wasFavorite)set.delete(resourceId);else set.add(resourceId);
 const item=(resourceType==="subject"?subjects:summaries).find(x=>x.id===resourceId);if(item)item.is_favorite=!wasFavorite;renderContent();
}
function subjectCardMarkup(subject){
 const status=subject.study_status||"Pendiente",statusClass=status.toLowerCase().replace(" ","-");
 return `<article class="subject-card" data-subject="${subject.id}" style="--subject-color:${esc(subject.color||colors[0])}">${(isAdmin||isCreator)?`<button class="icon-btn card-menu" data-subject-menu="${subject.id}" aria-label="Opciones">···</button>`:""}<div class="subject-cover">${subject.image_path?'<img src="'+esc(subject._imageUrl||"")+'" alt="">':'<span class="subject-symbol">'+esc(subject.icon||"📁")+'</span>'}</div><div class="subject-info"><h3>${esc(subject.name)}</h3><p>${summaries.filter(x=>x.subject_id===subject.id&&!x.deleted_at).length} resúmenes</p><div class="subject-status-row">${(!isAdmin&&!isCreator)?`<label class="student-study-status-label">Estado <select class="student-study-status status-${statusClass}" data-subject-study-status="${subject.id}"><option value="Pendiente" ${status==="Pendiente"?"selected":""}>Pendiente</option><option value="En estudio" ${status==="En estudio"?"selected":""}>En estudio</option><option value="Estudiado" ${status==="Estudiado"?"selected":""}>Estudiado</option></select></label>`:`<span class="study-status status-${statusClass}">${esc(status)}</span>`}<button class="btn secondary subject-favorite-button" type="button" data-favorite-subject="${subject.id}" title="${subject.is_favorite?"Quitar de favoritos":"Agregar a favoritos"}" aria-label="${subject.is_favorite?"Quitar de favoritos":"Agregar a favoritos"}">${subject.is_favorite?"★":"☆"}</button></div></div></article>`;
}
function bindSubjectCards(box){
 if(!box)return;
 box.querySelectorAll("[data-subject]").forEach(el=>el.onclick=e=>{if(e.target.closest("button,select"))return;activeSubject=subjects.find(s=>s.id===el.dataset.subject);renderShell()});
 box.querySelectorAll("[data-subject-menu]").forEach(el=>el.onclick=e=>{e.stopPropagation();subjectMenu(el.dataset.subjectMenu)});
 box.querySelectorAll("[data-favorite-subject]").forEach(el=>el.onclick=e=>{e.stopPropagation();toggleFavorite("subject",el.dataset.favoriteSubject,el)});
 box.querySelectorAll("[data-subject-study-status]").forEach(el=>el.onchange=async()=>{const id=el.dataset.subjectStudyStatus,status=el.value,previous=subjectProgressById.get(id)||"Pendiente";el.disabled=true;const {error}=await db.from("subject_user_progress").upsert({subject_id:id,user_id:currentUser.id,study_status:status,updated_at:new Date().toISOString()},{onConflict:"subject_id,user_id"});if(error){el.value=previous;el.disabled=false;return toast(error.message)}subjectProgressById.set(id,status);const item=subjects.find(x=>x.id===id);if(item)item.study_status=status;toast("Tu progreso se actualizó.");renderContent()});
}
function activityDetailsMarkup(log){
 const details=log.details&&typeof log.details==="object"?log.details:{},isDeleted=log.action==="deleted";
 const labels={name:"Nombre",title:"Archivo",description:"Descripción",file_type:"Tipo de archivo",mime_type:"Tipo de archivo",content_type:"Tipo de archivo",deleted_at:"Fecha de eliminación",parent_id:"Carpeta superior",subject_id:"Carpeta"};
 const formatDate=value=>{const d=new Date(value);return Number.isNaN(d.getTime())?String(value):new Intl.DateTimeFormat("es-UY",{dateStyle:"medium",timeStyle:"short"}).format(d)};
 const folderName=id=>subjects.find(x=>x.id===id)?.name||"Carpeta";
 const fileType=value=>{const raw=String(value).toLowerCase().split(";")[0].trim();const mime={"application/pdf":"PDF","application/msword":"Word","application/vnd.openxmlformats-officedocument.wordprocessingml.document":"Word","application/vnd.ms-powerpoint":"PowerPoint","application/vnd.openxmlformats-officedocument.presentationml.presentation":"PowerPoint","application/vnd.ms-excel":"Excel","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"Excel","text/html":"HTML","text/plain":"Texto","image/png":"Imagen PNG","image/jpeg":"Imagen JPG","image/webp":"Imagen WebP"};if(mime[raw])return mime[raw];const ext=raw.includes("/")?raw.split("/").pop():raw.replace(/^.*\./,"");const known={pdf:"PDF",doc:"Word",docx:"Word",ppt:"PowerPoint",pptx:"PowerPoint",xls:"Excel",xlsx:"Excel",html:"HTML",htm:"HTML",txt:"Texto",png:"Imagen PNG",jpg:"Imagen JPG",jpeg:"Imagen JPG",webp:"Imagen WebP"};return known[ext]||String(value)};
 const section=(heading,obj)=>{if(!obj||typeof obj!=="object"||Array.isArray(obj))return "";const seenType=new Set();const rows=Object.entries(obj).filter(([key,value])=>labels[key]&&value!==undefined&&value!==null&&value!=="").filter(([key])=>key!=="deleted_at"||isDeleted).filter(([key])=>{if(["file_type","mime_type","content_type"].includes(key)){if(seenType.has("type"))return false;seenType.add("type")}return key!=="color"}).map(([key,value])=>{const formatted=key==="deleted_at"?formatDate(value):(["parent_id","subject_id"].includes(key)?folderName(value):(["file_type","mime_type","content_type"].includes(key)?fileType(value):String(value)));return `<div class="activity-detail-row"><span>${labels[key]}</span><strong>${esc(formatted)}</strong></div>`}).join("");return rows?`<section class="activity-detail-section"><strong class="activity-detail-heading">${heading}</strong>${rows}</section>`:""};
 const primary=isDeleted?(details.old||details.new):(details.new||details.old),secondary=!isDeleted&&log.action==="updated"?details.old:null;
 let output=section(isDeleted?"Datos del elemento eliminado":log.action==="updated"?"Datos actuales":"Datos del elemento",primary)+section("Datos anteriores",secondary);
 const typeExists=JSON.stringify(primary||{}).match(/"(?:file_type|mime_type|content_type)"\s*:/i);
 if(log.resource_type!=="subject"&&!typeExists){
  const summary=summaries.find(item=>String(item.id)===String(log.resource_id));
  const storagePath=summary?.storage_path||primary?.storage_path||primary?.path||"";
  const filename=storagePath||log.resource_name||primary?.title||"";
  const match=String(filename).match(/\.([a-z0-9]{2,8})(?:$|[?#])/i);
  const extension=match?.[1]||"";
  const type=extension?fileType(extension):"";
  if(type&&output)output=output.replace("</section>",`<div class="activity-detail-row"><span>Tipo de archivo</span><strong>${esc(type)}</strong></div></section>`);
  else if(type)output=`<section class="activity-detail-section"><strong class="activity-detail-heading">Datos del elemento</strong><div class="activity-detail-row"><span>Tipo de archivo</span><strong>${esc(type)}</strong></div></section>`;
 }
 return output||'<p class="muted">No hay información adicional para mostrar.</p>';
}
function activityLocationSubjectId(log){
 const details=log.details&&typeof log.details==="object"?log.details:{},data=log.action==="deleted"?(details.old||details.new):(details.new||details.old);
 let id=log.resource_type==="subject"?(data?.parent_id||null):(data?.subject_id||null);
 while(id){const folder=subjects.find(x=>x.id===id);if(!folder)return null;if(!folder.deleted_at)return folder.id;id=folder.parent_id||null}
 return null;
}
let activityDetailsClickBound=false;
function bindActivityDetailsClicks(){
 if(activityDetailsClickBound)return;
 activityDetailsClickBound=true;
 document.addEventListener("click",event=>{
  const button=event.target.closest("[data-activity-details]");
  if(!button)return;
  event.preventDefault();event.stopPropagation();
  const log=activityLogs.find(item=>String(item.id)===String(button.dataset.activityDetails));
  if(!log){toast("No se encontró ese registro de actividad. Actualizá el listado e intentá nuevamente.");return}
  try{activityDetailsDialog(log)}catch(error){console.error("No se pudo abrir el detalle de actividad:",error);toast("No se pudo abrir el detalle de esta actividad.")}
 });
}
function activityDetailsDialog(log){
 if(!log)return;
 const actor=adminUsers.find(u=>u.id===log.actor_id),actorName=actor?([actor.first_name,actor.last_name].filter(Boolean).join(" ")||actor.email):"Usuario";
 const actionLabel=({created:"Creó",updated:"Modificó",deleted:"Eliminó"})[log.action]||log.action||"Actividad";
 const resourceLabel=log.resource_type==="subject"?"Carpeta":"Archivo";
 const when=new Intl.DateTimeFormat("es-UY",{dateStyle:"full",timeStyle:"short"}).format(new Date(log.created_at));
 const locationId=activityLocationSubjectId(log);
 showModal(`<div class="modal-box activity-detail-modal"><span class="eyebrow">Registro de actividad</span><h2>${esc(log.resource_name||resourceLabel)}</h2><div class="activity-modal-meta"><span>${esc(actionLabel)} · ${esc(resourceLabel)}</span><span>${esc(actorName)}</span><span>${esc(when)}</span></div><div class="activity-details-content">${activityDetailsMarkup(log)}</div><div class="modal-actions"><button type="button" class="btn secondary" id="activity-go-location">${log.resource_type==="subject"?"Ir a la carpeta contenedora":"Ir a la carpeta"}</button></div></div>`);
 const go=document.getElementById("activity-go-location");if(go)go.onclick=()=>{activeSubject=locationId?subjects.find(x=>x.id===locationId)||null:null;currentSection="library";showTrash=false;closeModal();renderShell()};
}

function renderContent(){
  if(currentSection==="calendar")return;
  if(currentSection==="notes"){renderAcademicRecords();return;}
  const yearBox=document.getElementById("academic-year-list"),subfolderBox=document.getElementById("subfolder-list"),q=searchTerm.toLocaleLowerCase("es");
  if(showTrash){const box=document.getElementById("trash-list");if(box){const trashedFolders=subjects.filter(x=>x.deleted_at&&(!x.parent_id||!subjects.find(p=>p.id===x.parent_id)?.deleted_at)&&x.name.toLocaleLowerCase("es").includes(q));const trashedFolderIds=new Set(subjects.filter(x=>x.deleted_at).map(x=>x.id));const trashed=summaries.filter(x=>x.deleted_at&&!trashedFolderIds.has(x.subject_id)).filter(x=>!q||x.title.toLocaleLowerCase("es").includes(q));const folderCards=trashedFolders.map(x=>`<article class="summary-card"><div class="summary-copy"><h3>📁 ${esc(x.name)}</h3><p>Carpeta completa · Eliminada ${dateLabel(x.deleted_at)}</p></div><div class="summary-actions"><button class="btn secondary" data-restore-folder="${x.id}">Restaurar carpeta</button><button class="btn danger" data-permanent-folder="${x.id}">Eliminar definitivamente</button></div></article>`);const summaryCards=trashed.map(x=>`<article class="summary-card" style="--summary-color:${esc(x.color||colors[0])}"><div class="summary-copy"><h3>${esc(x.title)}</h3><p>${esc(subjects.find(y=>y.id===x.subject_id)?.name||"Materia")} · Eliminado ${dateLabel(x.deleted_at)}</p></div><div class="summary-actions"><button class="btn secondary" data-restore="${x.id}">Restaurar</button><button class="btn danger" data-permanent-delete="${x.id}">Eliminar definitivamente</button></div></article>`);box.innerHTML=[...folderCards,...summaryCards].join("")||'<div class="empty-state">La papelera está vacía.</div>';box.querySelectorAll("[data-restore]").forEach(b=>b.onclick=()=>restoreSummary(b.dataset.restore));box.querySelectorAll("[data-permanent-delete]").forEach(b=>b.onclick=()=>permanentlyDeleteSummary(b.dataset.permanentDelete));box.querySelectorAll("[data-restore-folder]").forEach(b=>b.onclick=()=>restoreSubjectTree(b.dataset.restoreFolder));box.querySelectorAll("[data-permanent-folder]").forEach(b=>b.onclick=()=>permanentlyDeleteSubjectTree(b.dataset.permanentFolder))}return;}
  if(yearBox){
    const canManageYears=isAdmin||isCreator;
    const liveRoots=sortFolders(subjects.filter(s=>!s.deleted_at&&!s.parent_id));
    const renderSubjects=(semesterId)=>{const semester=academicSemesterGroups.find(m=>m.id===semesterId),year=academicYearGroups.find(y=>y.id===semester?.year_group_id),groupMatches=!!q&&((semester?.name||"").toLocaleLowerCase("es").includes(q)||(year?.name||"").toLocaleLowerCase("es").includes(q));const items=liveRoots.filter(s=>s.semester_group_id===semesterId&&(!q||groupMatches||s.name.toLocaleLowerCase("es").includes(q)));return items.length?sortFolders(items).map(subjectCardMarkup).join(""):'<div class="empty-state">Todavía no hay materias en este semestre.</div>'};
    const years=academicYearGroups.filter(y=>!q||y.name.toLocaleLowerCase("es").includes(q)||academicSemesterGroups.some(m=>m.year_group_id===y.id&&m.name.toLocaleLowerCase("es").includes(q))||liveRoots.some(s=>s.semester_group_id&&academicSemesterGroups.some(m=>m.id===s.semester_group_id&&m.year_group_id===y.id)&&s.name.toLocaleLowerCase("es").includes(q)));
     const yearMarkup=years.map(year=>{const semesters=academicSemesterGroups.filter(m=>m.year_group_id===year.id);return `<details class="academic-year-block" data-academic-group="year" data-academic-id="${esc(year.id)}" ${academicGroupOpen("year",year.id)?"open":""} style="--academic-group-color:${esc(year.color||"#DCCFF5")}"><summary class="academic-year-summary"><span class="academic-year-title">${esc(year.name)}</span><span class="academic-year-count">${semesters.length} semestres</span>${canManageYears?`<span class="academic-actions-wrap"><button type="button" class="academic-more-button" data-academic-menu-toggle aria-label="Acciones del año" aria-expanded="false">⋮</button><span class="academic-actions-menu" hidden><button class="btn secondary" type="button" data-add-semester="${year.id}">Agregar semestre</button><button class="btn ghost" type="button" data-edit-year="${year.id}">Editar año</button></span></span>`:""}</summary><div class="academic-year-content">${semesters.map(semester=>`<details class="academic-semester-block" data-academic-group="semester" data-academic-id="${esc(semester.id)}" ${academicGroupOpen("semester",semester.id)?"open":""} style="--academic-group-color:${esc(semester.color||"#DCCFF5")}"><summary class="academic-semester-head"><span class="academic-semester-title">${esc(semester.name)}</span>${canManageYears?`<span class="academic-actions-wrap"><button type="button" class="academic-more-button" data-academic-menu-toggle aria-label="Acciones del semestre" aria-expanded="false">⋮</button><span class="academic-actions-menu" hidden><button class="btn accent-soft" type="button" data-add-subject="${semester.id}">Agregar materia</button><button class="btn ghost" type="button" data-edit-semester="${semester.id}">Editar semestre</button></span></span>`:""}</summary><div class="subject-grid" data-semester-subjects="${semester.id}">${renderSubjects(semester.id)}</div></details>`).join("")||'<div class="empty-state">Este año todavía no tiene semestres. Agregá el primero para organizar sus materias.</div>'}</div></details>`}).join("");
    const unassigned=sortFolders(liveRoots.filter(s=>!s.semester_group_id&&(!q||s.name.toLocaleLowerCase("es").includes(q))));
    const unassignedMarkup=unassigned.length?`<section class="academic-unassigned-block"><div class="academic-semester-head"><h3>Materias sin asignar</h3></div><div class="subject-grid">${unassigned.map(subjectCardMarkup).join("")}</div></section>`:"";
    yearBox.innerHTML=(yearMarkup||(!unassignedMarkup?'<div class="empty-state"><strong>Todavía no hay años creados</strong>Agregá un año y después sus semestres para comenzar a organizar las materias.</div>':""))+unassignedMarkup;
    bindSubjectCards(yearBox);
    yearBox.querySelectorAll("[data-academic-group]").forEach(group=>group.addEventListener("toggle",()=>setAcademicGroupState(group.dataset.academicGroup,group.dataset.academicId,group.open)));
    const uploadHome=document.getElementById("upload-file");if(uploadHome)uploadHome.onclick=uploadButton;
    const addYear=document.getElementById("new-academic-year");if(addYear)addYear.onclick=()=>academicYearDialog();const folderSortMenu=document.getElementById("folder-sort-mode");if(folderSortMenu)folderSortMenu.onchange=e=>{folderSortMode=e.target.value;localStorage.setItem("miBibliotecaFolderSortMode",folderSortMode);renderContent()};
         yearBox.querySelectorAll("[data-academic-menu-toggle]").forEach(button=>button.onclick=e=>{e.preventDefault();e.stopPropagation();const menu=button.nextElementSibling,willOpen=menu.hidden;yearBox.querySelectorAll(".academic-actions-menu").forEach(x=>{x.hidden=true;x.previousElementSibling?.setAttribute("aria-expanded","false")});menu.hidden=!willOpen;button.setAttribute("aria-expanded",String(willOpen));if(willOpen){const rect=button.getBoundingClientRect();menu.style.position="fixed";menu.style.top=Math.min(window.innerHeight-12,rect.bottom+6)+"px";menu.style.left=Math.max(8,Math.min(window.innerWidth-menu.offsetWidth-8,rect.right-menu.offsetWidth))+"px";menu.style.right="auto"}});
     yearBox.querySelectorAll(".academic-actions-menu").forEach(menu=>menu.onclick=e=>e.stopPropagation());
     yearBox.querySelectorAll("[data-add-semester]").forEach(b=>b.onclick=e=>{e.stopPropagation();academicSemesterDialog(b.dataset.addSemester)});
     yearBox.querySelectorAll("[data-edit-year]").forEach(b=>b.onclick=e=>{e.stopPropagation();academicYearDialog(academicYearGroups.find(x=>x.id===b.dataset.editYear))});
     yearBox.querySelectorAll("[data-edit-semester]").forEach(b=>b.onclick=e=>{e.stopPropagation();const semester=academicSemesterGroups.find(x=>x.id===b.dataset.editSemester);academicSemesterDialog(semester?.year_group_id,semester)});
     yearBox.querySelectorAll("[data-add-subject]").forEach(b=>b.onclick=e=>{e.stopPropagation();subjectDialog(null,null,null,b.dataset.addSubject)});
  }
  if(subfolderBox){const children=sortFolders(subjects.filter(s=>!s.deleted_at&&s.parent_id===activeSubject?.id&&s.name.toLocaleLowerCase("es").includes(q)));subfolderBox.innerHTML=children.length?children.map(subjectCardMarkup).join(""):'<div class="empty-state">Todavía no hay subcarpetas. Podés crear una para organizar esta materia.</div>';bindSubjectCards(subfolderBox);}
  const filter=(items,applySort=true)=>{let list=items.filter(s=>!s.deleted_at&&(!activeSubject||s.subject_id===activeSubject.id));if(q)list=list.filter(s=>s.title.toLocaleLowerCase("es").includes(q)||(s.tags||[]).some(t=>t.toLocaleLowerCase("es").includes(q))||(!activeSubject&&subjects.find(x=>x.id===s.subject_id)?.name.toLocaleLowerCase("es").includes(q)));if(tagFilter)list=list.filter(s=>(s.tags||[]).includes(tagFilter));if(statusFilter)list=list.filter(s=>(s.study_status||"Pendiente")===statusFilter);if(fileTypeFilter)list=list.filter(s=>summaryFileType(s)===fileTypeFilter);if(!applySort)return list;return list.sort((a,b)=>sortMode==="oldest"?new Date(a.created_at)-new Date(b.created_at):sortMode==="az-numeric"?a.title.localeCompare(b.title,"es",{numeric:true,sensitivity:"base"}):sortMode==="za"?b.title.localeCompare(a.title,"es",{numeric:true,sensitivity:"base"}):new Date(b.created_at)-new Date(a.created_at))};
  const cards=items=>{items=items.filter(s=>!s.deleted_at);return items.length?items.map(s=>`<article class="summary-card" data-open-summary="${s.id}" style="--summary-color:${esc(s.color||colors[0])}"><div class="summary-copy"><h3>${esc(s.title)}</h3><p>${esc(subjects.find(x=>x.id===s.subject_id)?.name||"Materia")} · ${dateLabel(s.created_at)}</p><div class="summary-tags">${(s.tags||[]).map(t=>'<span class="summary-tag">'+esc(t)+'</span>').join("")}</div>${(!isAdmin&&!isCreator)?`<label class="student-study-status-label">Estado <select class="student-study-status status-${(s.study_status||"Pendiente").toLowerCase().replace(" ","-")}" data-study-status="${s.id}"><option value="Pendiente" ${(s.study_status||"Pendiente")==="Pendiente"?"selected":""}>Pendiente</option><option value="En estudio" ${s.study_status==="En estudio"?"selected":""}>En estudio</option><option value="Estudiado" ${s.study_status==="Estudiado"?"selected":""}>Estudiado</option></select></label>`:`<span class="study-status status-${(s.study_status||"Pendiente").toLowerCase().replace(" ","-")}">${esc(s.study_status||"Pendiente")}</span>`}</div><div class="summary-actions"><button class="btn secondary" data-favorite="${s.id}" title="${s.is_favorite?"Quitar de favoritos":"Agregar a favoritos"}" aria-label="${s.is_favorite?"Quitar de favoritos":"Agregar a favoritos"}">${s.is_favorite?"★":"☆"}</button>${(isAdmin||isCreator)?`<button class="btn secondary" data-download="${s.id}">Descargar</button>`:""}${(isAdmin||isCreator)?`<button class="btn ghost" data-summary-menu="${s.id}">···</button>`:""}</div></article>`).join(""):'<div class="empty-state">No hay resúmenes para mostrar.</div>'};
  const bind=box=>{if(!box)return;box.querySelectorAll("[data-open-summary]").forEach(el=>el.onclick=e=>{if(!e.target.closest("button,select"))openSummary(el.dataset.openSummary)});box.querySelectorAll("[data-study-status]").forEach(el=>el.onchange=async e=>{e.stopPropagation();const summaryId=el.dataset.studyStatus,status=el.value,previous=summaries.find(x=>x.id===summaryId)?.study_status;el.disabled=true;const {error}=await db.from("summary_user_progress").upsert({summary_id:summaryId,user_id:currentUser.id,study_status:status,last_opened_at:summaries.find(x=>x.id===summaryId)?.last_opened_at||null,updated_at:new Date().toISOString()},{onConflict:"summary_id,user_id"});if(error){el.value=previous||"Pendiente";el.disabled=false;return toast(error.message)}const item=summaries.find(x=>x.id===summaryId);if(item)item.study_status=status;toast("Tu progreso se actualizó.");renderContent()});box.querySelectorAll("[data-download]").forEach(el=>el.onclick=e=>{e.stopPropagation();downloadSummary(el.dataset.download)});box.querySelectorAll("[data-summary-menu]").forEach(el=>el.onclick=e=>{e.stopPropagation();summaryMenu(el.dataset.summaryMenu)});box.querySelectorAll("[data-favorite]").forEach(el=>el.onclick=e=>{e.stopPropagation();toggleSummaryFavorite(el.dataset.favorite,el)})};
  const sharedSection=document.getElementById("shared-files-section"),sharedBox=document.getElementById("shared-files-list");
  if(sharedSection&&sharedBox&&!isAdmin&&!isCreator){
    const individuallyShared=summaries.filter(s=>!s.deleted_at&&!subjects.some(x=>x.id===s.subject_id));
    sharedSection.hidden=!individuallyShared.length;
    sharedBox.className="summary-grid "+(viewMode==="list"?"list-view":"");
    sharedBox.innerHTML=cards(individuallyShared);bind(sharedBox);
  }
  const recent=document.getElementById("summary-list");if(recent){recent.className="summary-grid "+(viewMode==="list"?"list-view":"");const visibleSummaries=filter(summaries);recent.innerHTML=cards(activeSubject?visibleSummaries:visibleSummaries.slice(0,2));bind(recent)}
  const fav=document.getElementById("favorites-list");if(fav){fav.className="summary-grid "+(viewMode==="list"?"list-view":"");const favoriteSummaryItems=filter(summaries.filter(s=>s.is_favorite));fav.innerHTML=[...sortFolders(subjects.filter(s=>!s.deleted_at&&s.is_favorite)).map(subjectCardMarkup).join(""),favoriteSummaryItems.length?cards(favoriteSummaryItems):""].filter(Boolean).join("")||'<div class="empty-state">Aún no tienes favoritos. Agrega Materias, Subcarpetas o Archivos a tus Favoritos para verlos aquí.</div>';bindSubjectCards(fav);bind(fav)}
  const latestOpened=summaries.filter(s=>!s.deleted_at&&s.last_opened_at).sort((a,b)=>new Date(b.last_opened_at)-new Date(a.last_opened_at));
  const continueBox=document.getElementById("continue-study-list");if(continueBox){continueBox.className="summary-grid "+(viewMode==="list"?"list-view":"");continueBox.innerHTML=cards(latestOpened.slice(0,1));bind(continueBox);const timeLabel=document.getElementById("continue-time");if(timeLabel)timeLabel.textContent=latestOpened[0]?"Última vez: "+new Intl.DateTimeFormat("es-UY",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(latestOpened[0].last_opened_at)):"Todavía no abriste ningún resumen";}
  const opened=document.getElementById("recent-open-list");if(opened){opened.className="summary-grid "+(viewMode==="list"?"list-view":"");opened.innerHTML=cards(filter(latestOpened.slice(1,3),false));bind(opened)}
  requestAnimationFrame(equalizeSummaryCards);
}
async function loadData(){
  const {data:profileData,error:profileError}=await db.from("profiles").select("*").eq("id",currentUser.id).single();
  if(profileError){if(profileError.code==="PGRST116"){await db.auth.signOut();throw new Error("Esta cuenta está desactivada o ya no tiene acceso. Contactá al administrador.")}throw profileError;}
  if(!profileData.is_active){await db.auth.signOut();throw new Error("Esta cuenta está desactivada. Contactá al administrador.");}
  currentProfile=profileData;
  isAdmin=profileData.role==="admin";
  isCreator=profileData.role==="creator";
  if(!isAdmin&&currentSection==="admin")currentSection="library";
  if(isAdmin){const {data:usersData,error:usersError}=await db.from("profiles").select("*").order("created_at",{ascending:false});if(usersError)throw usersError;adminUsers=usersData||[];const {data:activityData,error:activityError}=await db.from("activity_log").select("id,actor_id,action,resource_type,resource_id,resource_name,details,created_at").order("created_at",{ascending:false}).limit(200);if(activityError)throw activityError;activityLogs=activityData||[]}else{adminUsers=[];activityLogs=[]}
  const [sr,rr,ar,er,pr,yr,semr]=await Promise.all([
    db.from("subjects").select("*").order("created_at",{ascending:false}),
    db.from("summaries").select("*").order("created_at",{ascending:false}),
    db.from("academic_records").select("*").order("year",{ascending:true}).order("semester",{ascending:true}).order("subject",{ascending:true}),
    db.from("calendar_events").select("*").order("starts_on",{ascending:true}),
    db.from("calendar_periods").select("*").order("starts_on",{ascending:true}),
    db.from("academic_year_groups").select("*").order("sort_order",{ascending:true}).order("created_at",{ascending:true}),
    db.from("academic_semester_groups").select("*").order("sort_order",{ascending:true}).order("created_at",{ascending:true})
  ]);
  if(sr.error)throw sr.error;
  if(rr.error)throw rr.error;
  if(ar.error)throw ar.error;
  if(er.error)throw er.error;
  if(pr.error)throw pr.error;
  if(yr.error)throw yr.error;
  if(semr.error)throw semr.error;
  academicYearGroups=yr.data||[];
  academicSemesterGroups=semr.data||[];
  calendarEvents=er.data||[];
  calendarPeriods=pr.data||[];
  const {data:copyRows,error:copyError}=await db.from("calendar_event_copies").select("id,user_id,global_event_id,personal_event_id,follow_global").eq("user_id",currentUser.id);
  if(copyError)throw copyError;
  calendarEventCopies=copyRows||[];
  const {data:notificationRows,error:notificationError}=await db.from("notifications").select("id,type,title,message,data,read_at,created_at").eq("user_id",currentUser.id).order("created_at",{ascending:false});
  if(notificationError)throw notificationError;
  calendarNotifications=notificationRows||[];
  academicRecords=ar.data||[];
  const previous=subjects;
  subjects=sr.data||[];
  summaries=rr.data||[];
  const {data:favoriteRows,error:favoriteError}=await db.from("user_favorites").select("resource_type,resource_id").eq("user_id",currentUser.id);
   if(favoriteError)throw favoriteError;
   favoriteSummaryIds=new Set((favoriteRows||[]).filter(row=>row.resource_type==="summary").map(row=>row.resource_id));
   favoriteSubjectIds=new Set((favoriteRows||[]).filter(row=>row.resource_type==="subject").map(row=>row.resource_id));
   const {data:subjectProgress,error:subjectProgressError}=await db.from("subject_user_progress").select("subject_id,study_status").eq("user_id",currentUser.id);
   if(subjectProgressError)throw subjectProgressError;
   subjectProgressById=new Map((subjectProgress||[]).map(row=>[row.subject_id,row.study_status]));
  const {data:progress,error:progressError}=await db.from("summary_user_progress").select("summary_id,study_status,last_opened_at").eq("user_id",currentUser.id);
  if(progressError)throw progressError;
  const progressBySummary=new Map((progress||[]).map(x=>[x.summary_id,x]));
  subjects=subjects.map(item=>({...item,is_favorite:favoriteSubjectIds.has(item.id),study_status:subjectProgressById.get(item.id)||"Pendiente"}));
   summaries=summaries.map(item=>{const personal=progressBySummary.get(item.id);return {...item,is_favorite:favoriteSummaryIds.has(item.id),study_status:(!isAdmin&&!isCreator)?(personal?.study_status||item.study_status||"Pendiente"):(item.study_status||"Pendiente"),last_opened_at:personal?.last_opened_at||null}});
  await Promise.all(subjects.map(async s=>{
    if(!s.image_path){s._imageUrl="";return}
    const old=previous.find(x=>x.id===s.id)?._imageUrl;
    if(old&&old.startsWith("blob:"))URL.revokeObjectURL(old);
    const {data,error}=await db.storage.from("materias").download(s.image_path);
    if(error){console.error("No se pudo descargar la portada:",s.name,s.image_path,error);s._imageUrl="";return}
    s._imageUrl=URL.createObjectURL(data);
  }));
}
async function refresh(){try{const activeSubjectId=activeSubject?.id||null;await loadData();if(currentProfile?.force_password_change){forcePasswordChangeDialog();return}activeSubject=activeSubjectId?subjects.find(s=>s.id===activeSubjectId)||null:null;renderShell()}catch(e){console.error(e);app.innerHTML=`<main class="app-shell"><h2>No pudimos cargar tu biblioteca</h2><p class="muted">${esc(e.message)}</p><button class="btn" onclick="location.reload()">Reintentar</button></main>`}}
function getSubjectDepth(subjectId){let depth=0,current=subjects.find(s=>s.id===subjectId),seen=new Set();while(current?.parent_id&&!seen.has(current.id)){seen.add(current.id);depth++;current=subjects.find(s=>s.id===current.parent_id)}return depth}
function getSubjectPath(subjectId){const parts=[],seen=new Set();let current=subjects.find(s=>s.id===subjectId);while(current&&!seen.has(current.id)){seen.add(current.id);parts.unshift(current.name);current=current.parent_id?subjects.find(s=>s.id===current.parent_id):null}return parts.join(" / ")}
function academicColorControl(color,fieldId){return `<div class="field"><label>Color</label><div class="academic-color-control"><div class="color-row">${colors.map(c=>`<button type="button" class="color-choice ${c===color?"selected":""}" data-academic-color="${fieldId}" data-color-value="${c}" style="background:${c}" aria-label="Elegir color"></button>`).join("")}<label class="color-picker-trigger" title="Elegir cualquier color">🎨<input id="${fieldId}" type="color" value="${color}" aria-label="Elegir un color personalizado"></label></div></div></div>`}
function bindAcademicColor(form,fieldId,initial){let chosen=initial||"#DCCFF5";const picker=form.querySelector("#"+fieldId);form.querySelectorAll("[data-academic-color]").forEach(button=>button.onclick=()=>{chosen=button.dataset.colorValue;picker.value=chosen;form.querySelectorAll("[data-academic-color]").forEach(x=>x.classList.toggle("selected",x===button))});picker.oninput=()=>{chosen=picker.value.toUpperCase();form.querySelectorAll("[data-academic-color]").forEach(x=>x.classList.remove("selected"))};return()=>chosen}
function academicYearDialog(year=null){const editing=!!year,initialColor=year?.color||"#DCCFF5";showModal(`<div class="modal-box"><span class="eyebrow">Organización académica</span><h2>${editing?"Editar año":"Agregar año"}</h2><form id="academic-year-form"><div class="field"><label>Nombre del año</label><input name="name" maxlength="80" required value="${esc(year?.name||"")}" placeholder="Ej. 1° Año"></div>${academicColorControl(initialColor,"academic-year-color")}<div class="modal-actions"><button type="button" class="btn ghost" id="cancel-academic-year">Cancelar</button><button class="btn" type="submit">Guardar</button></div>${editing?'<div class="academic-edit-danger"><button type="button" class="btn danger" id="delete-academic-year">Eliminar año</button></div>':""}</form></div>`);const form=document.getElementById("academic-year-form"),getColor=bindAcademicColor(form,"academic-year-color",initialColor);document.getElementById("cancel-academic-year").onclick=closeModal;const deleteButton=document.getElementById("delete-academic-year");if(deleteButton)deleteButton.onclick=()=>deleteAcademicYear(year.id);form.onsubmit=async e=>{e.preventDefault();const name=form.elements.name.value.trim();if(!name)return;const button=form.querySelector("button[type=submit]");button.disabled=true;const payload={name,color:getColor(),updated_at:new Date().toISOString()};const result=editing?await db.from("academic_year_groups").update(payload).eq("id",year.id):await db.from("academic_year_groups").insert({...payload,created_by:currentUser.id});if(result.error){button.disabled=false;return toast(result.error.message)}closeModal();toast(editing?"Año actualizado":"Año creado");await refresh()}}
function academicSemesterDialog(yearId,semester=null){if(!yearId)return;const editing=!!semester,year=academicYearGroups.find(x=>x.id===yearId),initialColor=semester?.color||"#DCCFF5";showModal(`<div class="modal-box"><span class="eyebrow">${esc(year?.name||"Año")}</span><h2>${editing?"Editar semestre":"Agregar semestre"}</h2><form id="academic-semester-form"><div class="field"><label>Nombre del semestre</label><input name="name" maxlength="80" required value="${esc(semester?.name||"")}" placeholder="Ej. 1° Semestre"></div>${academicColorControl(initialColor,"academic-semester-color")}<div class="modal-actions"><button type="button" class="btn ghost" id="cancel-academic-semester">Cancelar</button><button class="btn" type="submit">Guardar</button></div>${editing?'<div class="academic-edit-danger"><button type="button" class="btn danger" id="delete-academic-semester">Eliminar semestre</button></div>':""}</form></div>`);const form=document.getElementById("academic-semester-form"),getColor=bindAcademicColor(form,"academic-semester-color",initialColor);document.getElementById("cancel-academic-semester").onclick=closeModal;const deleteButton=document.getElementById("delete-academic-semester");if(deleteButton)deleteButton.onclick=()=>deleteAcademicSemester(semester.id);form.onsubmit=async e=>{e.preventDefault();const name=form.elements.name.value.trim();if(!name)return;const button=form.querySelector("button[type=submit]");button.disabled=true;const payload={year_group_id:yearId,name,color:getColor(),updated_at:new Date().toISOString()};const result=editing?await db.from("academic_semester_groups").update(payload).eq("id",semester.id):await db.from("academic_semester_groups").insert({...payload,created_by:currentUser.id});if(result.error){button.disabled=false;return toast(result.error.message)}closeModal();toast(editing?"Semestre actualizado":"Semestre creado");await refresh()}}
async function deleteAcademicYear(id){const year=academicYearGroups.find(x=>x.id===id);if(!year||!await confirmAction("Se eliminará este año y sus semestres. Las materias se conservarán en «Materias sin asignar».",{title:"Eliminar año",confirmText:"Eliminar",danger:true}))return;const {error}=await db.from("academic_year_groups").delete().eq("id",id);if(error)return toast(error.message);toast("Año eliminado; las materias se conservaron");await refresh()}
async function deleteAcademicSemester(id){const semester=academicSemesterGroups.find(x=>x.id===id);if(!semester||!await confirmAction("Se eliminará este semestre. Las materias se conservarán en «Materias sin asignar».",{title:"Eliminar semestre",confirmText:"Eliminar",danger:true}))return;const {error}=await db.from("academic_semester_groups").delete().eq("id",id);if(error)return toast(error.message);toast("Semestre eliminado; las materias se conservaron");await refresh()}
function subjectDialog(subject=null,parentId=null,onSaved=null,semesterGroupId=null){const editing=!!subject,isRootSubject=!parentId&&!subject?.parent_id;if(parentId&&getSubjectDepth(parentId)>=5){toast("Esta carpeta alcanzó el máximo de 5 niveles de subcarpetas.");return}let chosen=subject?.color||colors[0];let chosenIcon=subject?.icon||"✳";const subjectIcons=["✳","🩺","🧠","🫀","🫁","🦴","🧬","🔬","🧪","📚","🌸","🌷","🦋","⭐","🌈","💗","🍀","☀️"];showModal(`<div class="modal-box"><span class="eyebrow">${editing?"Editar":"Organizar"}</span><h2>${editing?"Editar materia":parentId?"Nueva subcarpeta":"Nueva materia"}</h2><form id="subject-form"><div class="field"><label>Nombre</label><input name="name" maxlength="80" required value="${esc(subject?.name||"")}" placeholder="Ej. Anatomía"></div>${isRootSubject?`<div class="field"><label>Semestre</label><select name="semester_group_id"><option value="">Sin asignar</option>${academicYearGroups.map(y=>`<optgroup label="${esc(y.name)}">${academicSemesterGroups.filter(m=>m.year_group_id===y.id).map(m=>`<option value="${m.id}" ${(subject?.semester_group_id||semesterGroupId||"")===m.id?"selected":""}>${esc(m.name)}</option>`).join("")}</optgroup>`).join("")}</select></div>`:""}<div class="field"><label>Descripción (opcional)</label><textarea name="description" rows="2" maxlength="240" placeholder="Un pequeño detalle sobre la materia…">${esc(subject?.description||"")}</textarea></div><div class="field"><label>Color</label><div class="color-row">${colors.map(c=>`<button type="button" class="color-choice ${c===chosen?"selected":""}" data-color="${c}" style="background:${c}" aria-label="Elegir color"></button>`).join("")}<label class="color-picker-trigger" title="Elegir cualquier color">🎨<input id="subject-custom-color" type="color" value="${chosen}" aria-label="Elegir un color personalizado"></label></div><label class="pastel-toggle"><input id="subject-pastel" type="checkbox" checked> Suavizar a tono pastel</label></div><div class="field"><label>Ícono de la materia</label><div class="subject-icon-choices">${subjectIcons.map(ic=>`<button type="button" class="subject-icon-choice ${ic===chosenIcon?"selected":""}" data-subject-icon="${ic}">${ic}</button>`).join("")}</div></div><div class="field"><label>Imagen de portada (opcional)</label><input type="file" name="image" accept="image/png,image/jpeg,image/webp"></div><div class="modal-actions"><button type="button" class="btn ghost" id="cancel-modal">Cancelar</button><button class="btn" type="submit">Guardar</button></div></form></div>`);
document.querySelectorAll("[data-color]").forEach(b=>b.onclick=()=>{chosen=b.dataset.color;document.querySelectorAll("[data-color]").forEach(x=>x.classList.toggle("selected",x===b))});const subjectPicker=document.getElementById("subject-custom-color"),subjectPastel=document.getElementById("subject-pastel");const applySubjectCustom=()=>{chosen=subjectPastel.checked?pastelColor(subjectPicker.value):subjectPicker.value;document.querySelectorAll("[data-color]").forEach(x=>x.classList.remove("selected"))};subjectPicker.oninput=applySubjectCustom;subjectPastel.onchange=applySubjectCustom;document.querySelectorAll("[data-subject-icon]").forEach(b=>b.onclick=()=>{chosenIcon=b.dataset.subjectIcon;document.querySelectorAll("[data-subject-icon]").forEach(x=>x.classList.toggle("selected",x===b))});document.getElementById("cancel-modal").onclick=closeModal;
document.getElementById("subject-form").onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,button=f.querySelector("button[type=submit]");button.disabled=true;try{const name=f.elements.name.value.trim(),description=f.elements.description.value.trim(),file=f.elements.image.files[0];let subjectId=subject?.id;const payload={name,description,color:chosen,icon:chosenIcon};if(isRootSubject)payload.semester_group_id=f.elements.semester_group_id?.value||null;if(!editing&&parentId)payload.parent_id=parentId;if(editing){const {error}=await db.from("subjects").update(payload).eq("id",subjectId);if(error)throw error}else{const {data,error}=await db.from("subjects").insert({...payload,owner_id:currentUser.id}).select("id").single();if(error)throw error;subjectId=data.id}if(file){const ext=file.name.split(".").pop().toLowerCase(),path=subjectId+"/"+crypto.randomUUID()+"."+ext;const {error:uploadError}=await db.storage.from("materias").upload(path,file,{upsert:false,contentType:file.type});if(uploadError)throw uploadError;const {error:updateError}=await db.from("subjects").update({image_path:path}).eq("id",subjectId);if(updateError)throw updateError}closeModal();toast(parentId||subject?.parent_id?"Carpeta guardada":"Materia guardada");await refresh();if(onSaved)await onSaved(subjectId)}catch(err){toast(err.message);button.disabled=false}}}
function subjectMenu(id){const s=subjects.find(x=>x.id===id);showModal(`<div class="modal-box"><h2>${esc(s.name)}</h2><p class="muted">¿Qué querés hacer con esta materia?</p><div class="modal-actions" style="justify-content:space-between"><button class="btn danger" id="delete-subject">Eliminar</button><span><button class="btn" id="edit-subject">Editar</button></span></div></div>`);document.getElementById("edit-subject").onclick=()=>subjectDialog(s);document.getElementById("delete-subject").onclick=async()=>{if(!await confirmAction("¿Enviar esta carpeta, sus subcarpetas y todos sus resúmenes a la papelera? Podrás restaurarlos después.",{title:"Mover carpeta a la papelera",confirmText:"Mover a papelera",danger:true}))return;try{const ids=getSubjectTreeIds(id);const deletedAt=new Date().toISOString();const {error:subjectError}=await db.from("subjects").update({deleted_at:deletedAt}).in("id",ids);if(subjectError)throw subjectError;const {error:summaryError}=await db.from("summaries").update({deleted_at:deletedAt}).in("subject_id",ids).is("deleted_at",null);if(summaryError)throw summaryError;activeSubject=null;closeModal();toast("Carpeta y contenido enviados a la papelera");await refresh()}catch(e){toast(e.message)}}}
async function uploadSummaries(files,subjectId,summaryColor){
  const destination=subjects.find(s=>s.id===subjectId);
  if(!destination){toast("Elegí una materia válida para guardar el archivo.");return}
  const selected=[...files];
  let uploaded=0;
  const failures=[];
  for(const file of selected){
    const extension=file.name.split(".").pop().toLowerCase();if(!["html","htm","pdf","docx"].includes(extension)){
      failures.push(file.name+": solo se permiten archivos PDF, Word (.docx) o HTML.");
      continue;
    }
    if(file.size>20*1024*1024){
      failures.push(file.name+": supera el límite de 20 MB.");
      continue;
    }
    const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
    const path=destination.id+"/"+crypto.randomUUID()+"-"+safe;
    const contentType=extension==="pdf"?"application/pdf":extension==="docx"?"application/vnd.openxmlformats-officedocument.wordprocessingml.document":"text/html";const {error:upErr}=await db.storage.from("resumenes").upload(path,file,{upsert:false,contentType});
    if(upErr){
      console.error("Error subiendo archivo a Storage:",file.name,upErr);
      failures.push(file.name+": "+upErr.message);
      continue;
    }
    const {error:dbErr}=await db.from("summaries").insert({
      subject_id:destination.id,
      uploaded_by:currentUser.id,
      title:file.name.slice(0,file.name.lastIndexOf(".")),
      storage_path:path,
      color:summaryColor||colors[0]
    });
    if(dbErr){
      console.error("Error registrando resumen:",file.name,dbErr);
      const {error:cleanupErr}=await db.storage.from("resumenes").remove([path]);
      if(cleanupErr)console.error("No se pudo limpiar el archivo sin registro:",cleanupErr);
      failures.push(file.name+": el archivo llegó a Storage, pero no se pudo registrar: "+dbErr.message);
      continue;
    }
    uploaded++;
  }
  if(uploaded>0){
    await refresh();
    toast(failures.length
      ? uploaded+" archivo(s) subido(s); "+failures.length+" con error. Revisá los detalles."
      : uploaded+" archivo(s) subido(s) correctamente.");
  }else{
    toast("No se pudo subir ningún archivo. Revisá los errores.");
  }
  if(failures.length){
    console.error("Errores durante la carga:",failures);
    showModal('<div class="modal-box"><h2>Problemas al subir archivos</h2><ul>'+failures.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>');
  }
}
function uploadButton(folderDirect=false){
  const input=document.createElement("input");
  input.type="file";input.accept=".html,.htm,.pdf,.docx,text/html,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";input.multiple=true;
  input.onchange=()=>{
    const files=[...input.files];if(!files.length)return;
    let chosenColor=colors[0];
    const colorOptions=colors.map((color,i)=>'<button type="button" class="color-choice '+(i===0?'selected':'')+'" data-summary-color="'+color+'" style="background:'+color+'" aria-label="Color '+(i+1)+'" title="Color '+(i+1)+'"></button>').join('');
    const customColorOption='<label class="color-picker-trigger" title="Elegir cualquier color">🎨<input id="upload-custom-color" type="color" value="'+chosenColor+'" aria-label="Elegir un color personalizado"></label>';const pastelOption='<label class="pastel-toggle"><input id="upload-pastel" type="checkbox" checked> Suavizar a tono pastel</label>';
    const defaultSubject=folderDirect&&activeSubject?activeSubject.id:(subjects.find(s=>!s.parent_id)?.id||subjects[0]?.id||"");
    const subjectOptions=subjects.map(s=>'<option value="'+esc(s.id)+'" '+(s.id===defaultSubject?'selected':'')+' >'+esc(getSubjectPath(s.id))+'</option>').join('');
    const noFolders=!subjects.length;
    showModal('<div class="modal-box"><span class="eyebrow">Guardar resumen</span><h2>Personalizá tus archivos</h2><p class="muted">'+files.length+' archivo(s) seleccionado(s)</p><form id="destination-form">'+(noFolders?'<div class="notice">Todavía no hay materias. Creá una para guardar los archivos seleccionados.</div>':folderDirect?'<input type="hidden" id="destination-subject" value="'+esc(defaultSubject)+'">':'<div class="field"><label for="destination-subject">Elegí la carpeta</label><select id="destination-subject" required>'+subjectOptions+'</select></div>')+'<div class="field"><label>Color de los resúmenes</label><div class="color-row summary-color-row">'+colorOptions+customColorOption+'</div>'+pastelOption+'</div><div class="modal-actions"><button type="button" class="btn ghost" id="cancel-upload">Cancelar</button>'+(noFolders?'<button type="button" class="btn" id="create-folder-upload">Crear materia</button>':'<button type="submit" class="btn">Guardar archivos</button>')+'</div></form></div>');
    document.querySelectorAll("[data-summary-color]").forEach(button=>button.onclick=()=>{chosenColor=button.dataset.summaryColor;document.querySelectorAll("[data-summary-color]").forEach(item=>item.classList.toggle("selected",item===button))});const uploadPicker=document.getElementById("upload-custom-color"),uploadPastel=document.getElementById("upload-pastel");const applyUploadCustom=()=>{chosenColor=uploadPastel.checked?pastelColor(uploadPicker.value):uploadPicker.value;document.querySelectorAll("[data-summary-color]").forEach(x=>x.classList.remove("selected"))};uploadPicker.oninput=applyUploadCustom;uploadPastel.onchange=applyUploadCustom;
    document.getElementById("cancel-upload").onclick=closeModal;
    if(noFolders){document.getElementById("create-folder-upload").onclick=()=>{closeModal();subjectDialog(null,null,async subjectId=>uploadSummaries(files,subjectId,chosenColor))};return}
    document.getElementById("destination-form").onsubmit=e=>{e.preventDefault();const subjectId=document.getElementById("destination-subject").value;closeModal();void uploadSummaries(files,subjectId,chosenColor)};
  };
  input.click();
}
function summaryFileType(s){const ext=String(s?.storage_path||s?.title||"").split(".").pop().toLowerCase();return ext==="pdf"?"pdf":ext==="docx"?"docx":"html"}
async function signedSummary(s){const {data,error}=await db.storage.from("resumenes").createSignedUrl(s.storage_path,300);if(error)throw error;return data.signedUrl}
async function openSummary(id){const s=summaries.find(x=>x.id===id);if(!s)return;try{const openedAt=new Date().toISOString();const {error:trackError}=await db.from("summary_user_progress").upsert({summary_id:id,user_id:currentUser.id,study_status:s.study_status||"Pendiente",last_opened_at:openedAt,updated_at:openedAt},{onConflict:"summary_id,user_id"});if(trackError)console.warn(trackError);else s.last_opened_at=openedAt;const url=await signedSummary(s),type=summaryFileType(s);const viewer=document.createElement("div");viewer.className="viewer";viewer.innerHTML='<header class="viewer-head"><strong>'+esc(s.title)+'</strong><button class="btn ghost" id="close-viewer">Cerrar ✕</button></header><iframe title="'+(type==="pdf"?"Documento PDF":type==="docx"?"Documento Word":"Resumen interactivo")+'" '+(type==="pdf"?'referrerpolicy="no-referrer"':'sandbox="allow-scripts allow-forms allow-modals allow-popups" referrerpolicy="no-referrer"')+'></iframe>';document.body.appendChild(viewer);const frame=viewer.querySelector("iframe");if(type==="pdf")frame.src=url;else{const response=await fetch(url);if(!response.ok)throw new Error("No se pudo abrir el resumen");if(type==="docx"){if(!window.mammoth)throw new Error("No se pudo cargar el visor de Word. Recargá la página e intentá nuevamente.");const result=await window.mammoth.convertToHtml({arrayBuffer:await response.arrayBuffer()});frame.srcdoc='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px/1.65 system-ui,sans-serif;max-width:900px;margin:32px auto;padding:0 24px;color:#24212a}img{max-width:100%;height:auto}table{border-collapse:collapse;max-width:100%}td,th{border:1px solid #bbb;padding:6px 9px}</style></head><body>'+result.value+'</body></html>'}else frame.srcdoc=await response.text()}viewer.querySelector("#close-viewer").onclick=()=>viewer.remove()}catch(e){toast(e.message)}}
async function downloadSummary(id){if(!isAdmin&&!isCreator){toast("Tu cuenta puede visualizar los resúmenes, pero no descargarlos.");return}const s=summaries.find(x=>x.id===id);if(!s)return;try{const {data,error}=await db.storage.from("resumenes").download(s.storage_path);if(error)throw error;const url=URL.createObjectURL(data),a=document.createElement("a");a.href=url;a.download=s.title+"."+summaryFileType(s);a.click();URL.revokeObjectURL(url)}catch(e){toast(e.message)}}
function getSubjectTreeIds(rootId){const ids=[],seen=new Set([rootId]);let frontier=[rootId];while(frontier.length){const next=subjects.filter(x=>frontier.includes(x.parent_id)&&!seen.has(x.id));next.forEach(x=>{seen.add(x.id);ids.push(x.id)});frontier=next.map(x=>x.id)}return [rootId,...ids]}
async function restoreSubjectTree(id){const root=subjects.find(x=>x.id===id);if(!root?.deleted_at)return;const ids=getSubjectTreeIds(id);const stamp=root.deleted_at;const {error:subjectError}=await db.from("subjects").update({deleted_at:null}).in("id",ids).eq("deleted_at",stamp);if(subjectError)return toast(subjectError.message);const {error:summaryError}=await db.from("summaries").update({deleted_at:null}).in("subject_id",ids).eq("deleted_at",stamp);if(summaryError)return toast(summaryError.message);toast("Carpeta y contenido restaurados");await refresh()}
async function permanentlyDeleteSubjectTree(id){const root=subjects.find(x=>x.id===id);if(!root||!await confirmAction("¿Eliminar definitivamente esta carpeta y todo su contenido? Esta acción no se puede deshacer.",{title:"Eliminar definitivamente",confirmText:"Eliminar",danger:true}))return;const ids=getSubjectTreeIds(id);const files=summaries.filter(x=>ids.includes(x.subject_id));const paths=files.map(x=>x.storage_path);for(let i=0;i<paths.length;i+=100){const {error}=await db.storage.from("resumenes").remove(paths.slice(i,i+100));if(error)return toast(error.message)}const imagePaths=subjects.filter(x=>ids.includes(x.id)&&x.image_path).map(x=>x.image_path);for(let i=0;i<imagePaths.length;i+=100){const {error}=await db.storage.from("materias").remove(imagePaths.slice(i,i+100));if(error)return toast(error.message)}const {error:summaryError}=await db.from("summaries").delete().in("subject_id",ids);if(summaryError)return toast(summaryError.message);const {error}=await db.from("subjects").delete().in("id",ids);if(error)return toast(error.message);toast("Carpeta eliminada definitivamente");await refresh()}
async function restoreSummary(id){const {error}=await db.from("summaries").update({deleted_at:null}).eq("id",id);if(error)return toast(error.message);toast("Resumen restaurado");await refresh()}
async function permanentlyDeleteSummary(id){const s=summaries.find(x=>x.id===id);if(!s||!await confirmAction("¿Eliminar definitivamente este resumen? Esta acción no se puede deshacer.",{title:"Eliminar definitivamente",confirmText:"Eliminar",danger:true}))return;const {error:storageError}=await db.storage.from("resumenes").remove([s.storage_path]);if(storageError)return toast(storageError.message);const {error}=await db.from("summaries").delete().eq("id",id);if(error)return toast(error.message);toast("Resumen eliminado definitivamente");await refresh()}
async function emptyTrashPermanently(){const trashedFolders=subjects.filter(x=>x.deleted_at&&(!x.parent_id||!subjects.find(p=>p.id===x.parent_id)?.deleted_at));const folderIds=new Set(subjects.filter(x=>x.deleted_at).map(x=>x.id));const trashedSummaries=summaries.filter(x=>x.deleted_at&&!folderIds.has(x.subject_id));if(!trashedFolders.length&&!trashedSummaries.length)return toast("La papelera ya está vacía.");if(!await confirmAction("¿Eliminar definitivamente todos los elementos de la papelera? Esta acción no se puede deshacer.",{title:"Vaciar papelera",confirmText:"Vaciar papelera",danger:true}))return;for(const folder of trashedFolders){const ids=getSubjectTreeIds(folder.id);const files=summaries.filter(x=>ids.includes(x.subject_id));const paths=files.map(x=>x.storage_path);for(let i=0;i<paths.length;i+=100){const {error}=await db.storage.from("resumenes").remove(paths.slice(i,i+100));if(error)return toast(error.message)}const imagePaths=subjects.filter(x=>ids.includes(x.id)&&x.image_path).map(x=>x.image_path);for(let i=0;i<imagePaths.length;i+=100){const {error}=await db.storage.from("materias").remove(imagePaths.slice(i,i+100));if(error)return toast(error.message)}const {error:summaryError}=await db.from("summaries").delete().in("subject_id",ids);if(summaryError)return toast(summaryError.message);const {error}=await db.from("subjects").delete().in("id",ids);if(error)return toast(error.message)}for(const item of trashedSummaries){const {error:storageError}=await db.storage.from("resumenes").remove([item.storage_path]);if(storageError)return toast(storageError.message);const {error}=await db.from("summaries").delete().eq("id",item.id);if(error)return toast(error.message)}toast("Papelera vaciada");await refresh()}
function summaryMenu(id){
  const s=summaries.find(x=>x.id===id);if(!s)return;let chosenColor=s.color||colors[0];
  showModal(`<div class="modal-box"><h2>${esc(s.title)}</h2><div class="field"><label>Nombre del resumen</label><input id="rename-title" value="${esc(s.title)}"></div><div class="field"><label>Mover a otra materia</label><select id="move-subject">${subjects.filter(x=>!x.deleted_at).map(x=>`<option value="${x.id}" ${x.id===s.subject_id?"selected":""}>${esc(x.name)}</option>`).join("")}</select></div><div class="field"><label>Color del resumen</label><div class="color-row summary-color-row">${colors.map((color,i)=>`<button type="button" class="color-choice ${color===chosenColor?"selected":""}" data-edit-summary-color="${color}" style="background:${color}" title="Color ${i+1}"></button>`).join("")}<label class="color-picker-trigger" title="Elegir cualquier color">🎨<input id="edit-summary-custom-color" type="color" value="${chosenColor}" aria-label="Elegir un color personalizado"></label></div><label class="pastel-toggle"><input id="edit-summary-pastel" type="checkbox" checked> Suavizar a tono pastel</label></div><div class="field"><label>Etiquetas</label><input id="summary-tags" value="${esc((s.tags||[]).join(", "))}" placeholder="Parcial 1, Examen, Repaso"><p class="muted color-help">Separá las etiquetas con comas.</p></div><div class="field"><label>Estado de estudio</label><select id="study-status"><option value="Pendiente" ${(s.study_status||"Pendiente")==="Pendiente"?"selected":""}>Pendiente</option><option value="En estudio" ${s.study_status==="En estudio"?"selected":""}>En estudio</option><option value="Estudiado" ${s.study_status==="Estudiado"?"selected":""}>Estudiado</option></select></div><div class="modal-actions" style="justify-content:space-between"><button class="btn danger" id="delete-summary">Eliminar</button><span><button class="btn ghost" id="cancel-summary">Cancelar</button> <button class="btn" id="save-summary">Guardar</button></span></div></div>`);
  document.querySelectorAll("[data-edit-summary-color]").forEach(b=>b.onclick=()=>{chosenColor=b.dataset.editSummaryColor;document.querySelectorAll("[data-edit-summary-color]").forEach(x=>x.classList.toggle("selected",x===b))});const editPicker=document.getElementById("edit-summary-custom-color"),editPastel=document.getElementById("edit-summary-pastel");const applyEditCustom=()=>{chosenColor=editPastel.checked?pastelColor(editPicker.value):editPicker.value;document.querySelectorAll("[data-edit-summary-color]").forEach(x=>x.classList.remove("selected"))};editPicker.oninput=applyEditCustom;editPastel.onchange=applyEditCustom;
  document.getElementById("cancel-summary").onclick=closeModal;
  document.getElementById("save-summary").onclick=async()=>{const title=document.getElementById("rename-title").value.trim(),subject_id=document.getElementById("move-subject").value,tags=[...new Set(document.getElementById("summary-tags").value.split(",").map(x=>x.trim()).filter(Boolean))].slice(0,12),study_status=document.getElementById("study-status").value;if(!title)return toast("El nombre no puede quedar vacío.");const button=document.getElementById("save-summary");button.disabled=true;const {error}=await db.from("summaries").update({title,subject_id,color:chosenColor,tags,study_status}).eq("id",id);if(error){button.disabled=false;return toast(error.message)}closeModal();toast("Resumen actualizado");await refresh()};
  document.getElementById("delete-summary").onclick=async()=>{if(!await confirmAction("¿Enviar este resumen a la papelera? Podrás restaurarlo después.",{title:"Mover resumen a la papelera",confirmText:"Mover a papelera",danger:true}))return;const {error}=await db.from("summaries").update({deleted_at:new Date().toISOString()}).eq("id",id);if(error)return toast(error.message);closeModal();toast("Resumen movido a la papelera");await refresh()};
}
function academicRecordDialog(record=null){
  const editing=!!record;
  showModal(`<div class="modal-box"><span class="eyebrow">Seguimiento académico</span><h2>${editing?"Editar materia":"Agregar materia"}</h2><form id="academic-record-form"><div class="field"><label>Materia</label><input name="subject" maxlength="100" required value="${esc(record?.subject||"")}" placeholder="Ej. Anatomía"></div><div class="field"><label>Año</label><select name="year">${Array.from({length:10},(_,i)=>i+1).map(y=>`<option value="${y}" ${(record?.year||1)===y?"selected":""}>${y}º año</option>`).join("")}</select></div><div class="field"><label>Semestre</label><select name="semester"><option value="1" ${(record?.semester||1)===1?"selected":""}>1er semestre</option><option value="2" ${record?.semester===2?"selected":""}>2do semestre</option></select></div><div class="field"><label>Estado</label><select name="status"><option>Aprobado</option><option>A examen</option><option>Cursando</option><option>Pendiente</option></select></div><div class="field"><label>Nota (opcional)</label><input name="grade" type="number" min="0" max="100" step="0.1" value="${record?.grade??""}" placeholder="Ej. 93,3"></div><div class="modal-actions"><button type="button" class="btn ghost" id="cancel-record">Cancelar</button><button class="btn" type="submit">Guardar</button></div></form></div>`);
  const form=document.getElementById("academic-record-form");form.elements.status.value=record?.status||"Pendiente";
  document.getElementById("cancel-record").onclick=closeModal;
  form.onsubmit=async e=>{e.preventDefault();const data={user_id:currentUser.id,subject:form.elements.subject.value.trim(),year:Number(form.elements.year.value),semester:Number(form.elements.semester.value),status:form.elements.status.value,grade:form.elements.grade.value===""?null:Number(form.elements.grade.value),updated_at:new Date().toISOString()};if(!data.subject)return toast("Ingresá el nombre de la materia.");const button=form.querySelector("button[type=submit]");button.disabled=true;const result=editing?await db.from("academic_records").update(data).eq("id",record.id):await db.from("academic_records").insert(data);if(result.error){button.disabled=false;return toast(result.error.message)}closeModal();toast(editing?"Materia actualizada":"Materia agregada");await refresh()};
}
function academicGradeLabel(grade){
  if(grade===null||grade===undefined||grade==="")return "—";
  const value=Number(grade);
  if(!Number.isFinite(value))return "—";
  if(value>=88)return "Excelente";
  if(value>=80)return "Muy bueno";
  if(value>=68)return "Bueno";
  if(value>=60)return "Aceptable";
  if(value>=20)return "Insuficiente";
  return "Muy insuficiente";
}
function renderAcademicRecords(){
  const box=document.getElementById("academic-record-list");if(!box)return;
  if(!academicRecords.length){box.innerHTML='<div class="empty-state"><strong>Todavía no hay materias registradas</strong>Agregá la primera para empezar a llevar tus notas y estados.</div>';return}
  const groups=new Map();academicRecords.forEach(r=>{const key=r.year+"-"+r.semester;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r)});
  box.innerHTML=[...groups.entries()].map(([key,items])=>{const [year,semester]=key.split("-");return `<section class="academic-group"><div class="section-head"><h2>${year}º año · ${semester==="1"?"1er":"2do"} semestre</h2><span class="muted">${items.length} materias</span></div><div class="academic-table-wrap"><table class="academic-table"><thead><tr><th>Materia</th><th>Estado</th><th>Nota</th><th>Calificación</th><th>Acciones</th></tr></thead><tbody>${items.map(r=>`<tr><td>${esc(r.subject)}</td><td><span class="academic-status status-${r.status==="Aprobado"?"approved":r.status==="A examen"?"exam":r.status==="Cursando"?"studying":"pending"}">${esc(r.status)}</span></td><td>${r.grade===null||r.grade===undefined?"—":String(r.grade).replace(".",",")}</td><td>${Number(r.grade)===100?'<span class="academic-grade-label perfect-grade-value">Excelente 🎉</span>':'<span class="academic-grade-label">'+esc(academicGradeLabel(r.grade))+'</span>'}</td><td class="academic-actions"><button class="btn accent-soft" data-edit-record="${r.id}">Editar</button><button class="btn danger" data-delete-record="${r.id}">Eliminar</button></td></tr>`).join("")}</tbody></table></div></section>`}).join("");
  box.querySelectorAll("[data-edit-record]").forEach(b=>b.onclick=()=>academicRecordDialog(academicRecords.find(r=>r.id===b.dataset.editRecord)));
  box.querySelectorAll("[data-delete-record]").forEach(b=>b.onclick=async()=>{const r=academicRecords.find(x=>x.id===b.dataset.deleteRecord);if(!await confirmAction("¿Eliminar "+r.subject+" del registro académico?",{title:"Eliminar materia",confirmText:"Eliminar",danger:true}))return;const {error}=await db.from("academic_records").delete().eq("id",r.id);if(error)return toast(error.message);toast("Materia eliminada");await refresh()});
}
let activeAuthUserId=null;
function enterLibrary(user){if(!user)return;currentUser=user;if(activeAuthUserId===user.id)return;unsubscribeFromNotifications();activeAuthUserId=user.id;renderShell();void refresh().then(async()=>{if(currentUser?.id!==user.id)return;subscribeToNotifications();const status=await loadGoogleCalendarStatus();if(status.connected)await syncAllPersonalCalendarEvents()})}
async function start(){
  db.auth.onAuthStateChange((event,session)=>{
    if(event==="PASSWORD_RECOVERY"&&session){currentUser=session.user;passwordRecoveryDialog();return}
    if(event==="SIGNED_OUT"||!session){unsubscribeFromNotifications();closeModal();recoveryDialogOpen=false;activeAuthUserId=null;currentUser=null;currentProfile=null;isAdmin=false;isCreator=false;adminUsers=[];activityLogs=[];subjects=[];summaries=[];academicYearGroups=[];academicSemesterGroups=[];favoriteSummaryIds=new Set();favoriteSubjectIds=new Set();subjectProgressById=new Map();academicRecords=[];calendarEvents=[];calendarPeriods=[];calendarEventCopies=[];calendarNotifications=[];googleCalendarStatus={loaded:false,connected:false,google_email:null,loading:false};activeSubject=null;showTrash=false;currentSection="library";renderLogin();return}
    currentUser=session.user;
    if(event==="SIGNED_IN"||event==="INITIAL_SESSION")setTimeout(()=>enterLibrary(session.user),0);
  });
  const {data,error}=await db.auth.getSession();
  if(error)throw error;
  if(data.session)enterLibrary(data.session.user);
  else renderLogin();
}
start().catch(e=>{console.error(e);app.innerHTML='<main class="app-shell"><h2>Error al iniciar</h2><p class="muted">'+esc(e.message)+'</p></main>'});