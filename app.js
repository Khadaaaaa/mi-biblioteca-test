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
const savedSidebarState = localStorage.getItem("miBibliotecaSidebarCollapsed_v2");
const validSortModes = ["newest","oldest","az-numeric","za","filter-pending","filter-studying","filter-studied"];
let adminSortMode="role", adminUserSearch="";
let currentUser = null, currentProfile = null, isAdmin = false, isCreator = false, adminUsers = [], subjects = [], summaries = [], academicRecords = [], activeSubject = null, viewMode = "grid", searchTerm = "", sortMode = validSortModes.includes(savedSortMode) ? savedSortMode : "newest", tagFilter = "", showTrash = false, currentSection = "library", sidebarCollapsed = savedSidebarState === null ? true : savedSidebarState === "true";
let calendarCursor = new Date(new Date().getFullYear(),new Date().getMonth(),1), selectedCalendarDate = new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate());
let toastTimer;

function toast(message){toastEl.textContent=message;toastEl.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastEl.classList.remove("show"),2800)}
function esc(value=""){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function dateLabel(value){return new Intl.DateTimeFormat("es-UY",{day:"2-digit",month:"short",year:"numeric"}).format(new Date(value))}
function calendarDateKey(date){const y=date.getFullYear(),m=String(date.getMonth()+1).padStart(2,"0"),d=String(date.getDate()).padStart(2,"0");return `${y}-${m}-${d}`}
function calendarMonthTitle(date){return new Intl.DateTimeFormat("es-UY",{month:"long",year:"numeric"}).format(date).replace(/^./,c=>c.toLocaleUpperCase("es-UY"))}
function calendarGridMarkup(date,compact=false){
  const year=date.getFullYear(),month=date.getMonth(),first=new Date(year,month,1),days=new Date(year,month+1,0).getDate(),offset=(first.getDay()+6)%7,rows=Math.ceil((offset+days)/7),todayKey=calendarDateKey(new Date()),selectedKey=calendarDateKey(selectedCalendarDate);
  const weekdays=["L","M","X","J","V","S","D"];
  let html=`<div class="calendar-weekdays">${weekdays.map(d=>`<span>${d}</span>`).join("")}</div><div class="calendar-days ${compact?"compact":""}">`;
  for(let i=0;i<rows*7;i++){
    const day=i-offset+1;
    if(day<1||day>days){html+='<span class="calendar-day-empty" aria-hidden="true"></span>';continue}
    const current=new Date(year,month,day),key=calendarDateKey(current),classes=["calendar-day"];
    if(key===todayKey)classes.push("is-today");
    if(key===selectedKey)classes.push("is-selected");
    html+=`<button type="button" class="${classes.join(" ")}" data-calendar-day="${key}" aria-label="${day} de ${calendarMonthTitle(date)}" aria-pressed="${key===selectedKey}">${day}</button>`;
  }
  return html+"</div>";
}
function changeCalendarMonth(delta){calendarCursor=new Date(calendarCursor.getFullYear(),calendarCursor.getMonth()+delta,1);selectedCalendarDate=new Date(calendarCursor.getFullYear(),calendarCursor.getMonth(),1);renderShell()}
function selectCalendarDate(value){const [y,m,d]=value.split("-").map(Number);selectedCalendarDate=new Date(y,m-1,d);calendarCursor=new Date(y,m-1,1);renderShell()}
function calendarPageMarkup(){const yearNow=new Date().getFullYear(),years=Array.from({length:41},(_,i)=>yearNow-20+i),months=Array.from({length:12},(_,i)=>new Intl.DateTimeFormat("es-UY",{month:"long"}).format(new Date(2020,i,1)));return `<section class="calendar-page"><div class="section-head"><div><span class="eyebrow">Organización</span><h1>Calendario</h1><p class="muted">Tus fechas importantes, en un solo lugar.</p></div></div><div class="calendar-main-card"><div class="calendar-main-toolbar"><div><span class="eyebrow">Vista mensual</span><h2>${calendarMonthTitle(calendarCursor)}</h2></div><div class="calendar-date-jump"><label><span>Mes</span><select id="calendar-month-select" aria-label="Elegir mes">${months.map((m,i)=>`<option value="${i}" ${i===calendarCursor.getMonth()?"selected":""}>${m.charAt(0).toLocaleUpperCase("es-UY")+m.slice(1)}</option>`).join("")}</select></label><label><span>Año</span><select id="calendar-year-select" aria-label="Elegir año">${years.map(y=>`<option value="${y}" ${y===calendarCursor.getFullYear()?"selected":""}>${y}</option>`).join("")}</select></label><button class="btn secondary" type="button" data-calendar-month="0">Hoy</button></div></div>${calendarGridMarkup(calendarCursor)}<div class="calendar-selection"><strong>Fecha seleccionada</strong><span>${new Intl.DateTimeFormat("es-UY",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(selectedCalendarDate)}</span></div><div class="calendar-empty-state"><span class="calendar-empty-icon">✳</span><strong>Tu calendario está listo</strong><p>En la próxima etapa vamos a incorporar eventos personales y fechas globales de Mi Biblioteca.</p></div></div></section>`}

function initials(name=""){const parts=String(name).trim().split(/\s+/).filter(Boolean);return parts.length>1?(parts[0][0]+parts[parts.length-1][0]).toUpperCase():(parts[0]?.[0]||"U").toUpperCase()}
function displayName(user=currentUser){const meta=user?.user_metadata||{};const full=[meta.first_name,meta.last_name].filter(Boolean).join(" ").trim();return full||meta.full_name||user?.email||"Usuario"}
function showModal(html){modalContent.innerHTML=html;modal.showModal()}
function closeModal(){modal.close();modalContent.innerHTML=""}
function confirmAction(message,{title="Confirmar acción",confirmText="Confirmar",danger=false}={}){return new Promise(resolve=>{showModal(`<div class="modal-box confirm-box"><span class="eyebrow">Mi Biblioteca</span><h2>${esc(title)}</h2><p class="muted">${esc(message)}</p><div class="modal-actions"><button type="button" class="btn ghost" id="confirm-cancel">Cancelar</button><button type="button" class="btn ${danger?"danger":""}" id="confirm-accept">${esc(confirmText)}</button></div></div>`);document.getElementById("confirm-cancel").onclick=()=>{closeModal();resolve(false)};document.getElementById("confirm-accept").onclick=()=>{closeModal();resolve(true)}})}
modal.addEventListener("click",e=>{if(e.target===modal)closeModal()});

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
    showModal(`<div class="modal-box profile-view-box"><span class="eyebrow">Tu cuenta</span><h2>Mi perfil</h2><div class="profile-overview"><div class="avatar profile-overview-avatar">${avatarMarkup(fullName)}</div><div class="profile-overview-details"><div class="profile-overview-item"><span>Nombre</span><strong>${esc(firstName||"—")}</strong></div><div class="profile-overview-item"><span>Apellido</span><strong>${esc(lastName||"—")}</strong></div><div class="profile-overview-item"><span>Correo electrónico</span><strong>${esc(currentUser.email||"—")}</strong></div></div><button class="btn full profile-edit-button" id="edit-my-profile" type="button">Editar mi perfil</button></div></div>`);
    document.getElementById("edit-my-profile").onclick=renderEditor;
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
function adminViewUserDialog(user){
  if(!isAdmin||!user)return;
  const fullName=[user.first_name,user.last_name].filter(Boolean).join(" ")||"—";
  const roleLabel=user.role==="admin"?"Administrador":user.role==="creator"?"Creador":"Estudiante";
  showModal(`<div class="modal-box"><span class="eyebrow">Administración de usuarios</span><h2>Información del usuario</h2><div class="admin-user-details"><div><span class="muted">Nombre y apellido</span><strong>${esc(fullName)}</strong></div><div><span class="muted">Correo electrónico</span><strong>${esc(user.email||"—")}</strong></div><div><span class="muted">Rol</span><strong>${roleLabel}</strong></div><div><span class="muted">Estado de la cuenta</span><strong>${user.is_active?"Activa":"Desactivada"}</strong></div><div><span class="muted">Fecha de registro</span><strong>${dateLabel(user.created_at)}</strong></div></div><div class="modal-actions"><button type="button" class="btn" id="close-admin-user-details">Cerrar</button></div></div>`);
  document.getElementById("close-admin-user-details").onclick=closeModal;
}
async function adminSubjectAccessDialog(user){
  if(!isAdmin||!user||user.role!=="student")return;
  const roots=subjects.filter(s=>!s.deleted_at&&!s.parent_id).sort((a,b)=>a.name.localeCompare(b.name,"es",{sensitivity:"base"}));
  showModal(`<div class="modal-box"><span class="eyebrow">Administración de accesos</span><h2>Materias visibles</h2><p class="muted">${esc(user.first_name||"")} ${esc(user.last_name||"")} · ${esc(user.email||"")}</p><p class="muted">Marcá las materias que este estudiante puede consultar. El acceso incluye sus subcarpetas y resúmenes. No habilita edición ni descarga.</p><div id="subject-access-list" class="admin-access-list"><p class="muted">Cargando permisos…</p></div><p id="subject-access-error" class="muted" role="alert"></p><div class="modal-actions"><button type="button" class="btn ghost" id="cancel-subject-access">Cancelar</button><button type="button" class="btn" id="save-subject-access">Guardar permisos</button></div></div>`);
  document.getElementById("cancel-subject-access").onclick=closeModal;
  const list=document.getElementById("subject-access-list"),errorBox=document.getElementById("subject-access-error"),save=document.getElementById("save-subject-access");
  try{
    const {data:members,error}=await db.from("subject_members").select("subject_id").eq("user_id",user.id);
    if(error)throw error;
    const assigned=new Set((members||[]).map(x=>x.subject_id));
    list.innerHTML=roots.length?roots.map(s=>`<label class="pastel-toggle admin-access-option"><input type="checkbox" value="${s.id}" ${assigned.has(s.id)?"checked":""}> <span>📁 ${esc(s.name)}</span></label>`).join(""):'<p class="muted">Todavía no hay materias creadas.</p>';
    save.onclick=async()=>{
      const selected=new Set([...list.querySelectorAll('input[type="checkbox"]:checked')].map(x=>x.value));
      const add=[...selected].filter(id=>!assigned.has(id));
      const remove=[...assigned].filter(id=>!selected.has(id));
      save.disabled=true;save.textContent="Guardando…";errorBox.textContent="";
      try{
        if(remove.length){const {error:e}=await db.from("subject_members").delete().eq("user_id",user.id).in("subject_id",remove);if(e)throw e;}
        if(add.length){const {error:e}=await db.from("subject_members").insert(add.map(subject_id=>({subject_id,user_id:user.id,role:"viewer",added_by:currentUser.id})));if(e)throw e;}
        closeModal();await refresh();toast("Permisos de visualización actualizados.");
      }catch(e){errorBox.textContent=e.message||"No se pudieron guardar los permisos.";save.disabled=false;save.textContent="Guardar permisos";}
    };
  }catch(e){list.innerHTML="";errorBox.textContent=e.message||"No se pudieron cargar los permisos.";}
}
function adminEditUserDialog(user){
  if(!isAdmin||!user||user.role==="admin")return;
  showModal(`<div class="modal-box"><span class="eyebrow">Administración de usuarios</span><h2>Modificar usuario</h2><p class="muted">${esc(user.email)}.</p><form id="admin-user-form"><div class="field"><label for="admin-user-first">Nombre</label><input id="admin-user-first" name="first_name" maxlength="60" required value="${esc(user.first_name||"")}"></div><div class="field"><label for="admin-user-last">Apellido</label><input id="admin-user-last" name="last_name" maxlength="60" required value="${esc(user.last_name||"")}"></div><label class="pastel-toggle"><input type="checkbox" id="admin-reset-password"> Restablecer contraseña y generar una temporal</label><p class="muted">Si marcás esta opción, el usuario deberá elegir una contraseña nueva al ingresar.</p><p id="admin-user-error" class="muted" role="alert"></p><div class="modal-actions"><button type="button" class="btn ghost" id="admin-user-cancel">Cancelar</button><button type="submit" class="btn" id="admin-user-save">Guardar cambios</button></div></form></div>`);
  const form=document.getElementById("admin-user-form");
  document.getElementById("admin-user-cancel").onclick=closeModal;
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
  if(currentSection==="admin"&&!isAdmin)currentSection="library";
  const email=currentUser.email||"",name=displayName();
  const homeView=!activeSubject&&!showTrash&&currentSection==="library";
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
  const pageContent=currentSection==="calendar" ? calendarPageMarkup() : currentSection==="admin" && isAdmin ? `<section class="notes-page"><div class="section-head"><div><span class="eyebrow">Administración</span><h1>Usuarios</h1><p class="muted">Cuentas registradas y permisos de acceso en TEST.</p></div><div class="admin-user-tools"><input class="search-input admin-user-search" id="admin-user-search" type="search" placeholder="Buscar por nombre o correo…" value="${esc(adminUserSearch)}" aria-label="Buscar usuarios por nombre o correo"><label class="muted" for="admin-user-sort">Ordenar por</label><select class="toolbar-select" id="admin-user-sort"><option value="role" ${adminSortMode==="role"?"selected":""}>Tipo de usuario</option><option value="name-az" ${adminSortMode==="name-az"?"selected":""}>Nombre A-Z</option><option value="name-za" ${adminSortMode==="name-za"?"selected":""}>Nombre Z-A</option><option value="date-newest" ${adminSortMode==="date-newest"?"selected":""}>Registro: más recientes</option><option value="date-oldest" ${adminSortMode==="date-oldest"?"selected":""}>Registro: más antiguos</option></select><span class="academic-status status-approved">${visibleAdminUsers.length} usuarios · ${visibleAdminUsers.filter(u=>u.is_active).length} activos · ${visibleAdminUsers.filter(u=>!u.is_active).length} inactivos</span></div></div><div class="academic-table-wrap admin-users-table-wrap"><table class="academic-table admin-users-table"><thead><tr><th>Nombre y apellido</th><th>Correo electrónico</th><th>Acciones</th></tr></thead><tbody>${sortedAdminUsers.map(u=>`<tr><td><div class="admin-user-name-cell"><span class="avatar admin-user-avatar">${adminUserAvatarMarkup(u)}</span><span class="admin-user-name">${esc([u.first_name,u.last_name].filter(Boolean).join(" ")||"—")}</span></div></td><td>${esc(u.email)}</td><td><div class="admin-row-actions"><button class="btn ghost" type="button" data-view-user="${u.id}">Ver completo</button>${["student","creator"].includes(u.role)?`<button class="btn secondary" type="button" data-edit-user="${u.id}">Modificar</button>${u.role==="student"?`<button class="btn secondary" type="button" data-subject-access="${u.id}">Permisos</button>`:""}<button class="btn ${u.is_active?"danger":"secondary"}" type="button" data-toggle-user="${u.id}" data-next-active="${u.is_active?"false":"true"}">${u.is_active?"Desactivar":"Reactivar"}</button>`:""}</div></td></tr>`).join("")}</tbody></table></div></section>` : currentSection==="notes" ? `<section class="notes-page"><div class="section-head"><div><span class="eyebrow">Seguimiento académico</span><h1>Calificaciones</h1><p class="muted">Materias, calificaciones y estados de cada año.</p></div><button class="btn" id="new-academic-record">Agregar materia</button></div><div id="academic-record-list"></div></section>` : homeView
    ? `<section class="welcome"><div><span class="eyebrow">Tu espacio de estudio</span><h1>${currentHomeGreeting[0]}</h1><p>${currentHomeGreeting[1]}</p></div>${canManageContent?'<button class="btn" id="upload-file">Subir Archivo</button>':""}</section>
      <section><div class="section-head subjects-section-head"><h2>Mis materias</h2><span class="subject-actions"><span class="muted">${subjects.filter(s=>!s.deleted_at&&!s.parent_id).length} en total</span> ${canManageContent?'<button class="btn secondary" id="new-subject">Nueva materia</button>':""}</span></div><div id="subject-list" class="subject-grid"></div></section>
      <section><div class="section-head home-section-head"><h2>⭐ Favoritos</h2><span class="muted">Tus resúmenes importantes</span></div><div id="favorites-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div></section><section id="continue-section"><div class="section-head home-section-head"><h2>Continuar estudiando</h2><span class="muted" id="continue-time"></span></div><div id="continue-study-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div></section><section><div class="section-head home-section-head"><h2>🕘 Últimos abiertos</h2><span class="muted">Para continuar donde quedaste</span></div><div id="recent-open-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div></section><section><div class="section-head home-section-head"><h2>Agregados recientemente</h2><span class="muted">Lo último que subiste</span></div><div id="summary-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div></section>`
    : showTrash ? `<section class="folder-page"><div class="folder-back-row"><button class="btn ghost" id="back-home">← Volver al inicio</button></div><div class="folder-page-head"><div class="folder-heading"><span class="eyebrow">Elementos eliminados</span><h1>Papelera</h1><p>Los resúmenes permanecen acá hasta que los restaures o los elimines definitivamente.</p></div><button class="btn danger" id="empty-trash">Vaciar papelera</button></div><div id="trash-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div></section>`
    : `<section class="folder-page"><div class="folder-back-row"><button class="btn ghost" id="back-home">${activeSubject.parent_id?"← Volver a materia":"← Volver al inicio"}</button></div><div class="folder-page-head"><div class="folder-heading"><span class="eyebrow">${activeSubject.parent_id?"Subcarpeta":"Materia"}</span><h1>${esc(activeSubject.name)}</h1><p>${esc(activeSubject.description||"Tus resúmenes de esta materia.")}</p><span class="muted">${summaries.filter(s=>s.subject_id===activeSubject.id).length} resúmenes</span></div>${canManageContent?'<button class="btn" id="upload-folder-file">Subir Archivo</button>':""}</div>${!activeSubject.parent_id ? `<div class="section-head"><h2>Subcarpetas</h2>${canManageContent ? '<button class="btn secondary" id="new-subfolder">Agregar</button>' : ""}</div><div id="subfolder-list" class="subject-grid"></div>` : ""}<div class="section-head folder-summaries-head"><h2>Archivos de esta carpeta</h2>${!activeSubject.parent_id?'<button class="btn secondary" id="toggle-folder-summaries" type="button" aria-expanded="true"><svg class="visibility-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a16 16 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.3 0 2.5-.3 3.6-.8"/></svg> Ocultar</button>':""}</div><div id="summary-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div></section>`;
  app.innerHTML=`<div class="app-layout ${sidebarCollapsed?"sidebar-collapsed":""}"><aside class="side-nav"><div class="brand sidebar-brand"><span>Menú</span></div><button class="sidebar-toggle" id="sidebar-toggle" type="button" aria-label="${sidebarCollapsed?"Expandir menú":"Contraer menú"}" title="${sidebarCollapsed?"Expandir menú":"Contraer menú"}">${sidebarCollapsed?"»":"«"}</button><nav><button class="nav-item ${currentSection==="library"?"active":""}" id="nav-library">▤ <span>Inicio</span></button><button class="nav-item ${currentSection==="notes"?"active":""}" id="nav-notes">▦ <span>Calificaciones</span></button><button class="nav-item ${currentSection==="calendar"?"active":""}" id="nav-calendar">▣ <span>Calendario</span></button></nav>${isAdmin?`<button class="nav-item ${currentSection==="admin"?"active":""}" id="nav-admin">⚙ <span>Administración</span></button>`:""}<div class="side-nav-bottom"><span class="avatar side-avatar">${avatarMarkup(name)}</span><span class="user-email muted">${esc(name)}</span><button class="btn ghost" id="profile-button-side">Mi perfil</button><button class="btn ghost" id="logout">Salir</button></div></aside><main class="app-shell"><header class="topbar"><div class="brand page-brand" id="home-brand" role="button" tabindex="0" aria-label="Volver al inicio" title="Volver al inicio"><span class="brand-mark">✳</span><span class="brand-title-text">Mi Biblioteca</span><span class="home-hint">Ir al inicio</span></div><div class="top-actions"><span class="user-email muted">${esc(name)}</span><button class="avatar avatar-button" id="profile-avatar" type="button" aria-label="Abrir mi perfil" title="Mi perfil">${avatarMarkup(name)}<span class="avatar-hint">Editar perfil</span></button><button class="btn ghost" id="logout-mobile">Salir</button></div></header>${currentSection==="library"?`<div class="toolbar"><div class="search-wrap"><span class="search-icon">⌕</span><input class="search-input" id="global-search" placeholder="Buscar materias, resúmenes o etiquetas…" value="${esc(searchTerm)}"></div><select class="toolbar-select" id="sort-mode"><option value="newest" ${sortMode==="newest"?"selected":""}>Más recientes</option><option value="oldest" ${sortMode==="oldest"?"selected":""}>Más antiguos</option><option value="az-numeric" ${sortMode==="az-numeric"?"selected":""}>Nombre A-Z</option><option value="za" ${sortMode==="za"?"selected":""}>Nombre Z-A</option><option value="filter-pending" ${sortMode==="filter-pending"?"selected":""}>Estado: Pendiente</option><option value="filter-studying" ${sortMode==="filter-studying"?"selected":""}>Estado: En estudio</option><option value="filter-studied" ${sortMode==="filter-studied"?"selected":""}>Estado: Estudiado</option></select><select class="toolbar-select" id="tag-filter"><option value="">Todas las etiquetas</option>${[...new Set(summaries.flatMap(s=>s.tags||[]))].sort().map(t=>`<option value="${esc(t)}" ${tagFilter===t?"selected":""}>${esc(t)}</option>`).join("")}</select>${canManageContent?`<button class="btn secondary" id="trash-toggle">♲ Papelera${summaries.some(s=>s.deleted_at)?" ("+summaries.filter(s=>s.deleted_at).length+")":""}</button>`:""}</div>`:""}${pageContent}</main></div>`;
  const sidebarToggle=document.getElementById("sidebar-toggle");if(sidebarToggle)sidebarToggle.onclick=()=>{sidebarCollapsed=!sidebarCollapsed;localStorage.setItem("miBibliotecaSidebarCollapsed_v2",String(sidebarCollapsed));renderShell()};
  const profileAvatar=document.getElementById("profile-avatar");if(profileAvatar)profileAvatar.onclick=profileDialog;const logout=async()=>{await db.auth.signOut()};document.getElementById("logout").onclick=logout;const logoutMobile=document.getElementById("logout-mobile");if(logoutMobile)logoutMobile.onclick=logout;
  document.getElementById("nav-library").onclick=()=>{currentSection="library";showTrash=false;activeSubject=null;renderShell()};const homeBrand=document.getElementById("home-brand");if(homeBrand){const goHome=()=>{currentSection="library";showTrash=false;activeSubject=null;chooseHomeGreeting();renderShell()};homeBrand.onclick=goHome;homeBrand.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();goHome()}}}document.getElementById("nav-notes").onclick=()=>{currentSection="notes";showTrash=false;activeSubject=null;renderShell()};const calendarNav=document.getElementById("nav-calendar");if(calendarNav)calendarNav.onclick=()=>{currentSection="calendar";showTrash=false;activeSubject=null;renderShell()};document.querySelectorAll("[data-calendar-month]").forEach(b=>b.onclick=()=>{const now=new Date();calendarCursor=new Date(now.getFullYear(),now.getMonth(),1);selectedCalendarDate=new Date(now.getFullYear(),now.getMonth(),now.getDate());renderShell()});const monthSelect=document.getElementById("calendar-month-select"),yearSelect=document.getElementById("calendar-year-select");const jumpCalendar=()=>{if(!monthSelect||!yearSelect)return;const y=Number(yearSelect.value),m=Number(monthSelect.value);calendarCursor=new Date(y,m,1);selectedCalendarDate=new Date(y,m,1);renderShell()};if(monthSelect)monthSelect.onchange=jumpCalendar;if(yearSelect)yearSelect.onchange=jumpCalendar;document.querySelectorAll("[data-calendar-day]").forEach(b=>b.onclick=()=>selectCalendarDate(b.dataset.calendarDay));const adminNav=document.getElementById("nav-admin");if(adminNav)adminNav.onclick=()=>{if(!isAdmin)return;currentSection="admin";showTrash=false;activeSubject=null;renderShell()};if(currentSection==="admin"&&isAdmin)document.querySelectorAll("[data-view-user]").forEach(b=>b.onclick=()=>adminViewUserDialog(adminUsers.find(u=>u.id===b.dataset.viewUser)));if(currentSection==="admin"&&isAdmin)document.querySelectorAll("[data-edit-user]").forEach(b=>b.onclick=()=>adminEditUserDialog(adminUsers.find(u=>u.id===b.dataset.editUser)));if(currentSection==="admin"&&isAdmin)document.querySelectorAll("[data-subject-access]").forEach(b=>b.onclick=()=>adminSubjectAccessDialog(adminUsers.find(u=>u.id===b.dataset.subjectAccess)));
  const adminUserSearchInput=document.getElementById("admin-user-search");if(adminUserSearchInput)adminUserSearchInput.oninput=e=>{adminUserSearch=e.target.value;const pos=e.target.selectionStart;renderShell();const next=document.getElementById("admin-user-search");if(next){next.focus();next.setSelectionRange(pos,pos)}};const adminUserSort=document.getElementById("admin-user-sort");if(adminUserSort)adminUserSort.onchange=e=>{adminSortMode=e.target.value;renderShell()};
  if(currentSection==="admin"&&isAdmin)document.querySelectorAll("[data-toggle-user]").forEach(b=>b.onclick=async()=>{const user=adminUsers.find(u=>u.id===b.dataset.toggleUser);if(!user)return;const nextActive=b.dataset.nextActive==="true";if(!await confirmAction((nextActive?"¿Reactivar":"¿Desactivar")+" la cuenta de "+user.email+"? "+(nextActive?"Podrá volver a iniciar sesión.":"Se bloqueará el inicio de sesión y el acceso a sus datos, sin borrar su información."),{title:nextActive?"Reactivar cuenta":"Desactivar cuenta",confirmText:nextActive?"Reactivar":"Desactivar",danger:!nextActive}))return;b.disabled=true;try{const {data,error}=await db.functions.invoke("admin-manage-user",{body:{action:"set_active",user_id:user.id,is_active:nextActive}});if(error)throw error;if(data?.error)throw new Error(data.error);await refresh();toast(nextActive?"Cuenta reactivada.":"Cuenta desactivada.");}catch(err){toast(err.message||"No se pudo cambiar el estado de la cuenta.");b.disabled=false}});
  const newRecord=document.getElementById("new-academic-record");if(newRecord)newRecord.onclick=()=>academicRecordDialog();
  const sortSelect=document.getElementById("sort-mode");if(sortSelect)sortSelect.onchange=e=>{sortMode=e.target.value;localStorage.setItem("miBibliotecaSortMode",sortMode);renderContent()};const tagSelect=document.getElementById("tag-filter");if(tagSelect)tagSelect.onchange=e=>{tagFilter=e.target.value;renderContent()};
  const globalSearch=document.getElementById("global-search");if(globalSearch)globalSearch.addEventListener("input",e=>{searchTerm=e.target.value;renderContent()});
  const trashToggle=document.getElementById("trash-toggle");if(trashToggle)trashToggle.onclick=()=>{showTrash=!showTrash;activeSubject=null;renderShell()};
  const emptyTrash=document.getElementById("empty-trash");if(emptyTrash)emptyTrash.onclick=emptyTrashPermanently;
  if(currentSection==="notes"||currentSection==="admin"||currentSection==="calendar"){}
  else if(showTrash){document.getElementById("back-home").onclick=()=>{showTrash=false;chooseHomeGreeting();renderShell()};}
  else if(homeView){
    const uploadHome=document.getElementById("upload-file");if(uploadHome)uploadHome.onclick=uploadButton;
    const newSubject=document.getElementById("new-subject");if(newSubject)newSubject.onclick=()=>subjectDialog();
  }else{
    document.getElementById("back-home").onclick=()=>{activeSubject=activeSubject.parent_id?subjects.find(s=>s.id===activeSubject.parent_id):null;if(!activeSubject)chooseHomeGreeting();renderShell();renderContent()};
    const uploadFolder=document.getElementById("upload-folder-file");if(uploadFolder)uploadFolder.onclick=()=>uploadButton(true);const newSubfolder=document.getElementById("new-subfolder");if(newSubfolder)newSubfolder.onclick=()=>subjectDialog(null,activeSubject.id);const toggleFolderSummaries=document.getElementById("toggle-folder-summaries");if(toggleFolderSummaries)toggleFolderSummaries.onclick=()=>{const list=document.getElementById("summary-list");const collapsed=list.classList.toggle("folder-summaries-collapsed");toggleFolderSummaries.setAttribute("aria-expanded",String(!collapsed));toggleFolderSummaries.innerHTML=collapsed?"<svg class=\"visibility-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg> Mostrar":"<svg class=\"visibility-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8\"/><path d=\"M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a16 16 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.3 0 2.5-.3 3.6-.8\"/></svg> Ocultar"};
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
function renderContent(){
  if(currentSection==="calendar")return;
  if(currentSection==="notes"){renderAcademicRecords();return;}
  const subjectBox=document.getElementById("subject-list"),subfolderBox=document.getElementById("subfolder-list"),q=searchTerm.toLocaleLowerCase("es");
  if(showTrash){const box=document.getElementById("trash-list");if(box){const trashedFolders=subjects.filter(x=>x.deleted_at&&(!x.parent_id||!subjects.find(p=>p.id===x.parent_id)?.deleted_at)&&x.name.toLocaleLowerCase("es").includes(q));const trashedFolderIds=new Set(subjects.filter(x=>x.deleted_at).map(x=>x.id));const trashed=summaries.filter(x=>x.deleted_at&&!trashedFolderIds.has(x.subject_id)).filter(x=>!q||x.title.toLocaleLowerCase("es").includes(q));const folderCards=trashedFolders.map(x=>`<article class="summary-card"><div class="summary-copy"><h3>📁 ${esc(x.name)}</h3><p>Carpeta completa · Eliminada ${dateLabel(x.deleted_at)}</p></div><div class="summary-actions"><button class="btn secondary" data-restore-folder="${x.id}">Restaurar carpeta</button><button class="btn danger" data-permanent-folder="${x.id}">Eliminar definitivamente</button></div></article>`);const summaryCards=trashed.map(x=>`<article class="summary-card" style="--summary-color:${esc(x.color||colors[0])}"><div class="summary-copy"><h3>${esc(x.title)}</h3><p>${esc(subjects.find(y=>y.id===x.subject_id)?.name||"Materia")} · Eliminado ${dateLabel(x.deleted_at)}</p></div><div class="summary-actions"><button class="btn secondary" data-restore="${x.id}">Restaurar</button><button class="btn danger" data-permanent-delete="${x.id}">Eliminar definitivamente</button></div></article>`);box.innerHTML=[...folderCards,...summaryCards].join("")||'<div class="empty-state">La papelera está vacía.</div>';box.querySelectorAll("[data-restore]").forEach(b=>b.onclick=()=>restoreSummary(b.dataset.restore));box.querySelectorAll("[data-permanent-delete]").forEach(b=>b.onclick=()=>permanentlyDeleteSummary(b.dataset.permanentDelete));box.querySelectorAll("[data-restore-folder]").forEach(b=>b.onclick=()=>restoreSubjectTree(b.dataset.restoreFolder));box.querySelectorAll("[data-permanent-folder]").forEach(b=>b.onclick=()=>permanentlyDeleteSubjectTree(b.dataset.permanentFolder))}return;}
  if(subjectBox){
    const filteredSubjects=subjects.filter(s=>!s.deleted_at&&!s.parent_id&&s.name.toLocaleLowerCase("es").includes(q));
    subjectBox.innerHTML=filteredSubjects.length?filteredSubjects.map(s=>`<article class="subject-card" data-subject="${s.id}" style="--subject-color:${esc(s.color||colors[0])}">${(isAdmin||isCreator)?`${(isAdmin||isCreator)?`<button class="icon-btn card-menu" data-subject-menu="${s.id}" aria-label="Opciones">···</button>`:""}`:""}<div class="subject-cover">${s.image_path?'<img src="'+esc(s._imageUrl||"")+'" alt="">':'<span class="subject-symbol">'+esc(s.icon||"✳")+'</span>'}</div><div class="subject-info"><h3>${esc(s.name)}</h3><p>${summaries.filter(x=>x.subject_id===s.id).length} resúmenes · ${subjects.filter(x=>!x.deleted_at&&x.parent_id===s.id).length} carpetas</p></div></article>`).join(""):'<div class="empty-state"><strong>Todavía no hay materias</strong>Creá tu primera materia para empezar a organizar tus resúmenes.</div>';
    subjectBox.querySelectorAll("[data-subject]").forEach(el=>el.addEventListener("click",e=>{if(e.target.closest("[data-subject-menu]"))return;activeSubject=subjects.find(s=>s.id===el.dataset.subject);renderShell()}));
    subjectBox.querySelectorAll("[data-subject-menu]").forEach(el=>el.addEventListener("click",e=>{e.stopPropagation();subjectMenu(el.dataset.subjectMenu)}));
  }
  if(subfolderBox){const children=subjects.filter(s=>!s.deleted_at&&s.parent_id===activeSubject?.id&&s.name.toLocaleLowerCase("es").includes(q));subfolderBox.innerHTML=children.length?children.map(s=>`<article class="subject-card" data-subject="${s.id}" style="--subject-color:${esc(s.color||colors[0])}">${(isAdmin||isCreator)?`<button class="icon-btn card-menu" data-subject-menu="${s.id}" aria-label="Opciones">···</button>`:""}<div class="subject-cover">${s.image_path?'<img src="'+esc(s._imageUrl||"")+'" alt="">':'<span class="subject-symbol">'+esc(s.icon||"📁")+'</span>'}</div><div class="subject-info"><h3>${esc(s.name)}</h3><p>${summaries.filter(x=>x.subject_id===s.id).length} resúmenes</p></div></article>`).join(""):'<div class="empty-state">Todavía no hay subcarpetas. Podés crear una para organizar esta materia.</div>';subfolderBox.querySelectorAll("[data-subject]").forEach(el=>el.addEventListener("click",e=>{if(e.target.closest("[data-subject-menu]"))return;activeSubject=subjects.find(s=>s.id===el.dataset.subject);renderShell()}));subfolderBox.querySelectorAll("[data-subject-menu]").forEach(el=>el.addEventListener("click",e=>{e.stopPropagation();subjectMenu(el.dataset.subjectMenu)}));}
  const filter=(items,applySort=true)=>{let list=items.filter(s=>!s.deleted_at&&(!activeSubject||s.subject_id===activeSubject.id));if(q)list=list.filter(s=>s.title.toLocaleLowerCase("es").includes(q)||(s.tags||[]).some(t=>t.toLocaleLowerCase("es").includes(q))||(!activeSubject&&subjects.find(x=>x.id===s.subject_id)?.name.toLocaleLowerCase("es").includes(q)));if(tagFilter)list=list.filter(s=>(s.tags||[]).includes(tagFilter));if(sortMode==="filter-pending")list=list.filter(s=>(s.study_status||"Pendiente")==="Pendiente");if(sortMode==="filter-studying")list=list.filter(s=>(s.study_status||"Pendiente")==="En estudio");if(sortMode==="filter-studied")list=list.filter(s=>(s.study_status||"Pendiente")==="Estudiado");if(!applySort)return list;return list.sort((a,b)=>sortMode==="oldest"?new Date(a.created_at)-new Date(b.created_at):sortMode==="az-numeric"?a.title.localeCompare(b.title,"es",{numeric:true,sensitivity:"base"}):sortMode==="za"?b.title.localeCompare(a.title,"es",{numeric:true,sensitivity:"base"}):new Date(b.created_at)-new Date(a.created_at))};
  const cards=items=>{items=items.filter(s=>!s.deleted_at);return items.length?items.map(s=>`<article class="summary-card" data-open-summary="${s.id}" style="--summary-color:${esc(s.color||colors[0])}"><div class="summary-copy"><h3>${esc(s.title)}</h3><p>${esc(subjects.find(x=>x.id===s.subject_id)?.name||"Materia")} · ${dateLabel(s.created_at)}</p><div class="summary-tags">${(s.tags||[]).map(t=>'<span class="summary-tag">'+esc(t)+'</span>').join("")}</div>${(!isAdmin&&!isCreator)?`<label class="student-study-status-label">Estado <select class="student-study-status status-${(s.study_status||"Pendiente").toLowerCase().replace(" ","-")}" data-study-status="${s.id}"><option value="Pendiente" ${(s.study_status||"Pendiente")==="Pendiente"?"selected":""}>Pendiente</option><option value="En estudio" ${s.study_status==="En estudio"?"selected":""}>En estudio</option><option value="Estudiado" ${s.study_status==="Estudiado"?"selected":""}>Estudiado</option></select></label>`:`<span class="study-status status-${(s.study_status||"Pendiente").toLowerCase().replace(" ","-")}">${esc(s.study_status||"Pendiente")}</span>`}</div><div class="summary-actions">${(isAdmin||isCreator)?`<button class="btn secondary" data-favorite="${s.id}" title="Favorito">${s.is_favorite?"★":"☆"}</button>`:""}${(isAdmin||isCreator)?`<button class="btn secondary" data-download="${s.id}">Descargar</button>`:""}${(isAdmin||isCreator)?`<button class="btn ghost" data-summary-menu="${s.id}">···</button>`:""}</div></article>`).join(""):'<div class="empty-state">No hay resúmenes para mostrar.</div>'};
  const bind=box=>{if(!box)return;box.querySelectorAll("[data-open-summary]").forEach(el=>el.onclick=e=>{if(!e.target.closest("button,select"))openSummary(el.dataset.openSummary)});box.querySelectorAll("[data-study-status]").forEach(el=>el.onchange=async e=>{e.stopPropagation();const summaryId=el.dataset.studyStatus,status=el.value,previous=summaries.find(x=>x.id===summaryId)?.study_status;el.disabled=true;const {error}=await db.from("summary_user_progress").upsert({summary_id:summaryId,user_id:currentUser.id,study_status:status,updated_at:new Date().toISOString()},{onConflict:"summary_id,user_id"});if(error){el.value=previous||"Pendiente";el.disabled=false;return toast(error.message)}const item=summaries.find(x=>x.id===summaryId);if(item)item.study_status=status;toast("Tu progreso se actualizó.");renderContent()});box.querySelectorAll("[data-download]").forEach(el=>el.onclick=e=>{e.stopPropagation();downloadSummary(el.dataset.download)});box.querySelectorAll("[data-summary-menu]").forEach(el=>el.onclick=e=>{e.stopPropagation();summaryMenu(el.dataset.summaryMenu)});box.querySelectorAll("[data-favorite]").forEach(el=>el.onclick=async e=>{e.stopPropagation();const s=summaries.find(x=>x.id===el.dataset.favorite),v=!s.is_favorite;const {error}=await db.from("summaries").update({is_favorite:v}).eq("id",s.id);if(error)return toast(error.message);s.is_favorite=v;renderContent()})};
  const recent=document.getElementById("summary-list");if(recent){recent.className="summary-grid "+(viewMode==="list"?"list-view":"");const visibleSummaries=filter(summaries);recent.innerHTML=cards(activeSubject?visibleSummaries:visibleSummaries.slice(0,2));bind(recent)}
  const fav=document.getElementById("favorites-list");if(fav){fav.className="summary-grid "+(viewMode==="list"?"list-view":"");fav.innerHTML=cards(filter(summaries.filter(s=>s.is_favorite)));bind(fav)}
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
  if(isAdmin){const {data:usersData,error:usersError}=await db.from("profiles").select("*").order("created_at",{ascending:false});if(usersError)throw usersError;adminUsers=usersData||[]}else adminUsers=[];
  const [sr,rr,ar]=await Promise.all([
    db.from("subjects").select("*").order("created_at",{ascending:false}),
    db.from("summaries").select("*").order("created_at",{ascending:false}),
    db.from("academic_records").select("*").order("year",{ascending:true}).order("semester",{ascending:true}).order("subject",{ascending:true})
  ]);
  if(sr.error)throw sr.error;
  if(rr.error)throw rr.error;
  if(ar.error)throw ar.error;
  academicRecords=ar.data||[];
  const previous=subjects;
  subjects=sr.data||[];
  summaries=rr.data||[];
  if(!isAdmin&&!isCreator){
    const {data:progress,error:progressError}=await db.from("summary_user_progress").select("summary_id,study_status").eq("user_id",currentUser.id);
    if(progressError)throw progressError;
    const progressBySummary=new Map((progress||[]).map(x=>[x.summary_id,x.study_status]));
    summaries=summaries.map(item=>({...item,study_status:progressBySummary.get(item.id)||item.study_status||"Pendiente"}));
  }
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
function subjectDialog(subject=null,parentId=null,onSaved=null){const editing=!!subject;let chosen=subject?.color||colors[0];let chosenIcon=subject?.icon||"✳";const subjectIcons=["✳","🩺","🧠","🫀","🫁","🦴","🧬","🔬","🧪","📚","🌸","🌷","🦋","⭐","🌈","💗","🍀","☀️"];showModal(`<div class="modal-box"><span class="eyebrow">${editing?"Editar":"Organizar"}</span><h2>${editing?"Editar materia":parentId?"Nueva subcarpeta":"Nueva materia"}</h2><form id="subject-form"><div class="field"><label>Nombre</label><input name="name" maxlength="80" required value="${esc(subject?.name||"")}" placeholder="Ej. Anatomía"></div><div class="field"><label>Descripción (opcional)</label><textarea name="description" rows="2" maxlength="240" placeholder="Un pequeño detalle sobre la materia…">${esc(subject?.description||"")}</textarea></div><div class="field"><label>Color</label><div class="color-row">${colors.map(c=>`<button type="button" class="color-choice ${c===chosen?"selected":""}" data-color="${c}" style="background:${c}" aria-label="Elegir color"></button>`).join("")}<label class="color-picker-trigger" title="Elegir cualquier color">🎨<input id="subject-custom-color" type="color" value="${chosen}" aria-label="Elegir un color personalizado"></label></div><label class="pastel-toggle"><input id="subject-pastel" type="checkbox" checked> Suavizar a tono pastel</label></div><div class="field"><label>Ícono de la materia</label><div class="subject-icon-choices">${subjectIcons.map(ic=>`<button type="button" class="subject-icon-choice ${ic===chosenIcon?"selected":""}" data-subject-icon="${ic}">${ic}</button>`).join("")}</div></div><div class="field"><label>Imagen de portada (opcional)</label><input type="file" name="image" accept="image/png,image/jpeg,image/webp"></div><div class="modal-actions"><button type="button" class="btn ghost" id="cancel-modal">Cancelar</button><button class="btn" type="submit">Guardar</button></div></form></div>`);
document.querySelectorAll("[data-color]").forEach(b=>b.onclick=()=>{chosen=b.dataset.color;document.querySelectorAll("[data-color]").forEach(x=>x.classList.toggle("selected",x===b))});const subjectPicker=document.getElementById("subject-custom-color"),subjectPastel=document.getElementById("subject-pastel");const applySubjectCustom=()=>{chosen=subjectPastel.checked?pastelColor(subjectPicker.value):subjectPicker.value;document.querySelectorAll("[data-color]").forEach(x=>x.classList.remove("selected"))};subjectPicker.oninput=applySubjectCustom;subjectPastel.onchange=applySubjectCustom;document.querySelectorAll("[data-subject-icon]").forEach(b=>b.onclick=()=>{chosenIcon=b.dataset.subjectIcon;document.querySelectorAll("[data-subject-icon]").forEach(x=>x.classList.toggle("selected",x===b))});document.getElementById("cancel-modal").onclick=closeModal;
document.getElementById("subject-form").onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,button=f.querySelector("button[type=submit]");button.disabled=true;try{const name=f.elements.name.value.trim(),description=f.elements.description.value.trim(),file=f.elements.image.files[0];let subjectId=subject?.id;const payload={name,description,color:chosen,icon:chosenIcon};if(!editing&&parentId)payload.parent_id=parentId;if(editing){const {error}=await db.from("subjects").update(payload).eq("id",subjectId);if(error)throw error}else{const {data,error}=await db.from("subjects").insert({...payload,owner_id:currentUser.id}).select("id").single();if(error)throw error;subjectId=data.id}if(file){const ext=file.name.split(".").pop().toLowerCase(),path=subjectId+"/"+crypto.randomUUID()+"."+ext;const {error:uploadError}=await db.storage.from("materias").upload(path,file,{upsert:false,contentType:file.type});if(uploadError)throw uploadError;const {error:updateError}=await db.from("subjects").update({image_path:path}).eq("id",subjectId);if(updateError)throw updateError}closeModal();toast(parentId?"Subcarpeta guardada":"Materia guardada");await refresh();if(onSaved)await onSaved(subjectId)}catch(err){toast(err.message);button.disabled=false}}}
function subjectMenu(id){const s=subjects.find(x=>x.id===id);showModal(`<div class="modal-box"><h2>${esc(s.name)}</h2><p class="muted">¿Qué querés hacer con esta materia?</p><div class="modal-actions" style="justify-content:space-between"><button class="btn danger" id="delete-subject">Eliminar</button><span><button class="btn ghost" id="close-menu">Cerrar</button> <button class="btn" id="edit-subject">Editar</button></span></div></div>`);document.getElementById("close-menu").onclick=closeModal;document.getElementById("edit-subject").onclick=()=>subjectDialog(s);document.getElementById("delete-subject").onclick=async()=>{if(!await confirmAction("¿Enviar esta carpeta, sus subcarpetas y todos sus resúmenes a la papelera? Podrás restaurarlos después.",{title:"Mover carpeta a la papelera",confirmText:"Mover a papelera",danger:true}))return;try{const ids=getSubjectTreeIds(id);const deletedAt=new Date().toISOString();const {error:subjectError}=await db.from("subjects").update({deleted_at:deletedAt}).in("id",ids);if(subjectError)throw subjectError;const {error:summaryError}=await db.from("summaries").update({deleted_at:deletedAt}).in("subject_id",ids).is("deleted_at",null);if(summaryError)throw summaryError;activeSubject=null;closeModal();toast("Carpeta y contenido enviados a la papelera");await refresh()}catch(e){toast(e.message)}}}
async function uploadSummaries(files,subjectId,summaryColor){
  const destination=subjects.find(s=>s.id===subjectId);
  if(!destination){toast("Elegí una materia válida para guardar el archivo.");return}
  const selected=[...files];
  let uploaded=0;
  const failures=[];
  for(const file of selected){
    if(!file.name.toLowerCase().endsWith(".html")&&!file.name.toLowerCase().endsWith(".htm")){
      failures.push(file.name+": solo se permiten archivos HTML.");
      continue;
    }
    if(file.size>20*1024*1024){
      failures.push(file.name+": supera el límite de 20 MB.");
      continue;
    }
    const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
    const path=destination.id+"/"+crypto.randomUUID()+"-"+safe;
    const {error:upErr}=await db.storage.from("resumenes").upload(path,file,{upsert:false,contentType:"text/html"});
    if(upErr){
      console.error("Error subiendo archivo a Storage:",file.name,upErr);
      failures.push(file.name+": "+upErr.message);
      continue;
    }
    const {error:dbErr}=await db.from("summaries").insert({
      subject_id:destination.id,
      uploaded_by:currentUser.id,
      title:file.name.replace(/\\.html?$/i,""),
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
    showModal('<div class="modal-box"><h2>Problemas al subir archivos</h2><ul>'+failures.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><div class="modal-actions"><button class="btn" id="close-upload-errors">Cerrar</button></div></div>');
    document.getElementById("close-upload-errors").onclick=closeModal;
  }
}
function uploadButton(folderDirect=false){
  const input=document.createElement("input");
  input.type="file";input.accept=".html,.htm,text/html";input.multiple=true;
  input.onchange=()=>{
    const files=[...input.files];if(!files.length)return;
    let chosenColor=colors[0];
    const colorOptions=colors.map((color,i)=>'<button type="button" class="color-choice '+(i===0?'selected':'')+'" data-summary-color="'+color+'" style="background:'+color+'" aria-label="Color '+(i+1)+'" title="Color '+(i+1)+'"></button>').join('');
    const customColorOption='<label class="color-picker-trigger" title="Elegir cualquier color">🎨<input id="upload-custom-color" type="color" value="'+chosenColor+'" aria-label="Elegir un color personalizado"></label>';const pastelOption='<label class="pastel-toggle"><input id="upload-pastel" type="checkbox" checked> Suavizar a tono pastel</label>';
    const defaultSubject=folderDirect&&activeSubject?activeSubject.id:(subjects.find(s=>!s.parent_id)?.id||subjects[0]?.id||"");
    const subjectOptions=subjects.map(s=>'<option value="'+esc(s.id)+'" '+(s.id===defaultSubject?'selected':'')+'>'+esc(s.parent_id?'↳ '+(subjects.find(p=>p.id===s.parent_id)?.name||'Materia')+' / '+s.name:s.name)+'</option>').join('');
    const noFolders=!subjects.length;
    showModal('<div class="modal-box"><span class="eyebrow">Guardar resumen</span><h2>Personalizá tus archivos</h2><p class="muted">'+files.length+' archivo(s) seleccionado(s)</p><form id="destination-form">'+(noFolders?'<div class="notice">Todavía no hay materias. Creá una para guardar los archivos seleccionados.</div>':folderDirect?'<input type="hidden" id="destination-subject" value="'+esc(defaultSubject)+'">':'<div class="field"><label for="destination-subject">Elegí la carpeta</label><select id="destination-subject" required>'+subjectOptions+'</select></div>')+'<div class="field"><label>Color de los resúmenes</label><div class="color-row summary-color-row">'+colorOptions+customColorOption+'</div>'+pastelOption+'</div><div class="modal-actions"><button type="button" class="btn ghost" id="cancel-upload">Cancelar</button>'+(noFolders?'<button type="button" class="btn" id="create-folder-upload">Crear materia</button>':'<button type="submit" class="btn">Guardar archivos</button>')+'</div></form></div>');
    document.querySelectorAll("[data-summary-color]").forEach(button=>button.onclick=()=>{chosenColor=button.dataset.summaryColor;document.querySelectorAll("[data-summary-color]").forEach(item=>item.classList.toggle("selected",item===button))});const uploadPicker=document.getElementById("upload-custom-color"),uploadPastel=document.getElementById("upload-pastel");const applyUploadCustom=()=>{chosenColor=uploadPastel.checked?pastelColor(uploadPicker.value):uploadPicker.value;document.querySelectorAll("[data-summary-color]").forEach(x=>x.classList.remove("selected"))};uploadPicker.oninput=applyUploadCustom;uploadPastel.onchange=applyUploadCustom;
    document.getElementById("cancel-upload").onclick=closeModal;
    if(noFolders){document.getElementById("create-folder-upload").onclick=()=>{closeModal();subjectDialog(null,null,async subjectId=>uploadSummaries(files,subjectId,chosenColor))};return}
    document.getElementById("destination-form").onsubmit=e=>{e.preventDefault();const subjectId=document.getElementById("destination-subject").value;closeModal();void uploadSummaries(files,subjectId,chosenColor)};
  };
  input.click();
}
async function signedSummary(s){const {data,error}=await db.storage.from("resumenes").createSignedUrl(s.storage_path,300);if(error)throw error;return data.signedUrl}
async function openSummary(id){const s=summaries.find(x=>x.id===id);try{const openedAt=new Date().toISOString();const {error:trackError}=await db.from("summaries").update({last_opened_at:openedAt}).eq("id",id);if(trackError)console.warn(trackError);else s.last_opened_at=openedAt;const url=await signedSummary(s);const response=await fetch(url);if(!response.ok)throw new Error("No se pudo abrir el resumen");const html=await response.text();const viewer=document.createElement("div");viewer.className="viewer";viewer.innerHTML='<header class="viewer-head"><strong>'+esc(s.title)+'</strong><button class="btn ghost" id="close-viewer">Cerrar ✕</button></header><iframe title="Resumen interactivo" sandbox="allow-scripts allow-forms allow-modals allow-popups" referrerpolicy="no-referrer"></iframe>';document.body.appendChild(viewer);viewer.querySelector("iframe").srcdoc=html;viewer.querySelector("#close-viewer").onclick=()=>viewer.remove()}catch(e){toast(e.message)}}
async function downloadSummary(id){if(!isAdmin&&!isCreator){toast("Tu cuenta puede visualizar los resúmenes, pero no descargarlos.");return}const s=summaries.find(x=>x.id===id);if(!s)return;try{const {data,error}=await db.storage.from("resumenes").download(s.storage_path);if(error)throw error;const url=URL.createObjectURL(data),a=document.createElement("a");a.href=url;a.download=s.title+".html";a.click();URL.revokeObjectURL(url)}catch(e){toast(e.message)}}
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
  box.innerHTML=[...groups.entries()].map(([key,items])=>{const [year,semester]=key.split("-");return `<section class="academic-group"><div class="section-head"><h2>${year}º año · ${semester==="1"?"1er":"2do"} semestre</h2><span class="muted">${items.length} materias</span></div><div class="academic-table-wrap"><table class="academic-table"><thead><tr><th>Materia</th><th>Estado</th><th>Nota</th><th>Calificación</th><th>Acciones</th></tr></thead><tbody>${items.map(r=>`<tr><td>${esc(r.subject)}</td><td><span class="academic-status status-${r.status==="Aprobado"?"approved":r.status==="A examen"?"exam":r.status==="Cursando"?"studying":"pending"}">${esc(r.status)}</span></td><td>${r.grade===null||r.grade===undefined?"—":String(r.grade).replace(".",",")}</td><td>${Number(r.grade)===100?'<span class="academic-grade-label perfect-grade-value">Excelente 🎉</span>':'<span class="academic-grade-label">'+esc(academicGradeLabel(r.grade))+'</span>'}</td><td class="academic-actions"><button class="btn ghost" data-edit-record="${r.id}">Editar</button><button class="btn ghost" data-delete-record="${r.id}">Eliminar</button></td></tr>`).join("")}</tbody></table></div></section>`}).join("");
  box.querySelectorAll("[data-edit-record]").forEach(b=>b.onclick=()=>academicRecordDialog(academicRecords.find(r=>r.id===b.dataset.editRecord)));
  box.querySelectorAll("[data-delete-record]").forEach(b=>b.onclick=async()=>{const r=academicRecords.find(x=>x.id===b.dataset.deleteRecord);if(!await confirmAction("¿Eliminar "+r.subject+" del registro académico?",{title:"Eliminar materia",confirmText:"Eliminar",danger:true}))return;const {error}=await db.from("academic_records").delete().eq("id",r.id);if(error)return toast(error.message);toast("Materia eliminada");await refresh()});
}
let activeAuthUserId=null;
function enterLibrary(user){if(!user)return;currentUser=user;if(activeAuthUserId===user.id)return;activeAuthUserId=user.id;renderShell();void refresh()}
async function start(){
  db.auth.onAuthStateChange((event,session)=>{
    if(event==="PASSWORD_RECOVERY"&&session){currentUser=session.user;passwordRecoveryDialog();return}
    if(event==="SIGNED_OUT"||!session){recoveryDialogOpen=false;activeAuthUserId=null;currentUser=null;subjects=[];summaries=[];activeSubject=null;renderLogin();return}
    currentUser=session.user;
    if(event==="SIGNED_IN"||event==="INITIAL_SESSION")setTimeout(()=>enterLibrary(session.user),0);
  });
  const {data,error}=await db.auth.getSession();
  if(error)throw error;
  if(data.session)enterLibrary(data.session.user);
  else renderLogin();
}
start().catch(e=>{console.error(e);app.innerHTML='<main class="app-shell"><h2>Error al iniciar</h2><p class="muted">'+esc(e.message)+'</p></main>'});