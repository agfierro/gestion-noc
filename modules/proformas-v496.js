window.NOC=window.NOC||{};
NOC.Proformas=(()=>{
 const roundMoney=v=>{
   const n=Number(v||0);
   if(!Number.isFinite(n))return 0;
   return Math.sign(n||1)*Math.round((Math.abs(n)+Number.EPSILON)*100)/100;
 };

 let selectedIds=new Set();
 const normalizarEstado=v=>String(v||"").trim().toLowerCase();
 const esEnviada=v=>normalizarEstado(v)==="enviada";
 const esPendiente=v=>normalizarEstado(v)==="pendiente";
 const esCancelada=v=>normalizarEstado(v)==="cancelada";
 const esFacturada=v=>normalizarEstado(v)==="facturada";
 let pfRows=[];
 let pfInvoiceByProforma=new Map();
 let pfSort={key:"numero",dir:"desc"};
 let pfQuery="";
 // Cache por ejercicio: las consultas se limitan al año elegido.
 const pfCache=new Map();
 const pfCacheAt=new Map();
 const pfYearNow=String(new Date().getFullYear());
 let pfLoadedYear=pfYearNow;
 let pfLoading=null;
 const pfAvailableYears=()=>Array.from({length:Math.max(3,Number(pfYearNow)-2024+1)},(_,i)=>String(Number(pfYearNow)-i));
 async function fetchAllPages(makeQuery){
   const all=[];const pageSize=500;
   for(let offset=0;;offset+=pageSize){
     const {data,error}=await makeQuery().range(offset,offset+pageSize-1);
     if(error)throw error;
     const batch=data||[];all.push(...batch);
     if(batch.length<pageSize)break;
   }
   return all;
 }
 async function loadPfYear(year,force=false){
   if(!force&&pfCache.has(year)&&Date.now()-(pfCacheAt.get(year)||0)<60000)return pfCache.get(year);
   const db=NOC.API.db();
   const lo=year+"-01-01",hi=(Number(year)+1)+"-01-01";
   const data=await fetchAllPages(()=>db.from("proformas")
     .select("*, clientes(nombre_tienda)")
     .gte("fecha",lo).lt("fecha",hi)
     .order("created_at",{ascending:false}).order("id",{ascending:true}));
   pfCache.set(year,data);pfCacheAt.set(year,Date.now());return data;
 }
 async function showPfYears(years,force=false){
   const token=pfLoading={};
   const parts=await Promise.all(years.map(y=>loadPfYear(y,force)));
   if(pfLoading!==token)return;
   pfRows=parts.flat();pfLoadedYear=years.join(",");
   const ids=pfRows.map(r=>r.id);
   // Solo consultar facturas relacionadas con las proformas visibles, evitando el histórico completo.
   const invoices=[];
   for(let i=0;i<ids.length;i+=200){
     const data=await fetchAllPages(()=>NOC.API.db().from("facturas").select("id,numero,proforma_id").in("proforma_id",ids.slice(i,i+200)).order("id"));
     invoices.push(...(data||[]));
   }
   if(pfLoading!==token)return;
   pfInvoiceByProforma=new Map(invoices.map(f=>[f.proforma_id,f]));
   selectedIds=new Set([...selectedIds].filter(id=>ids.includes(id)));
   drawModernPage();
 }
 async function render(){
   const years=(window._pfModernFilters?.anios||[]);
   await showPfYears(years.length?years:[pfYearNow]);
 }

 function pfDateEs(v){
   if(!v)return"";
   const [y,m,d]=String(v).split("-");
   return `${d}/${m}/${y}`;
 }
 function pfStatusClass(v){
   const s=normalizarEstado(v);
   if(s==="facturada")return"status-facturada";
   if(s==="cancelada")return"status-cancelada";
   if(s==="enviada")return"status-enviada";
   return"status-pendiente";
 }
 function getPfFilters(){
   const saved=window._pfModernFilters||{};
   return{
     q:pfQuery.trim().toLocaleLowerCase("es"),
     desde:document.getElementById("pfFilterDesde")?.value??saved.desde??"",
     hasta:document.getElementById("pfFilterHasta")?.value??saved.hasta??"",
     estados:Array.isArray(saved.estados)?saved.estados:[],
     pagos:Array.isArray(saved.pagos)?saved.pagos:[],
     anios:Array.isArray(saved.anios)&&saved.anios.length?saved.anios:[pfYearNow]
   };
 }
 function multiLabel(values,allLabel="Todos"){
   if(!values?.length)return allLabel;
   if(values.length===1)return values[0];
   return `${values.length} seleccionados`;
 }
 function multiFilter(label,key,options,values){
   const esc=NOC.App.esc;
   return `<div class="modern-filter-field"><label>${label}</label><details class="noc-multi-filter" style="position:relative;min-width:150px"><summary style="cursor:pointer;list-style:none;border:1px solid #d7dbe2;border-radius:8px;padding:9px 34px 9px 11px;background:#fff;white-space:nowrap;position:relative">${esc(multiLabel(values))}<span style="position:absolute;right:11px">⌄</span></summary><div style="position:absolute;z-index:30;top:calc(100% + 5px);left:0;min-width:190px;background:#fff;border:1px solid #d7dbe2;border-radius:10px;box-shadow:0 10px 28px rgba(0,0,0,.14);padding:8px">${options.map(x=>`<label style="display:flex;align-items:center;gap:8px;padding:7px 5px;cursor:pointer"><input type="checkbox" ${values.includes(x)?"checked":""} onchange="NOC.Proformas.toggleFilterValue('${key}','${String(x).replace(/'/g,"\\'")}',this.checked)"><span>${esc(x)}</span></label>`).join("")}</div></details></div>`;
 }
 function filteredPfRows(){
   const f=getPfFilters();
   return pfRows.filter(r=>{
     const client=String(r.cliente_nombre_tienda||r.clientes?.nombre_tienda||"").toLocaleLowerCase("es");
     const num=String(r.numero||"").toLocaleLowerCase("es");
     if(f.q && !num.includes(f.q) && !client.includes(f.q))return false;
     if(f.anios.length && !f.anios.includes(String(r.fecha||"").slice(0,4)))return false;
     if(f.desde && String(r.fecha)<f.desde)return false;
     if(f.hasta && String(r.fecha)>f.hasta)return false;
     if(f.estados.length && !f.estados.some(x=>normalizarEstado(r.estado)===normalizarEstado(x)))return false;
     if(f.pagos.length && !f.pagos.includes(String(r.forma_pago||"Transferencia")))return false;
     return true;
   });
 }
 function pfSortValue(r,key){
   const f=pfInvoiceByProforma.get(r.id);
   const v={numero:r.numero||"",fecha:r.fecha||"",cliente:r.cliente_nombre_tienda||r.clientes?.nombre_tienda||"",
     total:Number(r.total||0),estado:r.estado||"",pago:r.forma_pago||"Transferencia",factura:f?.numero||""};
   return v[key];
 }
 function pfCompare(a,b){
   const va=pfSortValue(a,pfSort.key),vb=pfSortValue(b,pfSort.key);
   let c=(typeof va==="number"||typeof vb==="number")
     ?Number(va||0)-Number(vb||0)
     :String(va??"").localeCompare(String(vb??""),"es",{numeric:true,sensitivity:"base"});
   return pfSort.dir==="asc"?c:-c;
 }
 function setSort(key){
   pfSort=pfSort.key===key?{key,dir:pfSort.dir==="asc"?"desc":"asc"}:{key,dir:"asc"};
   drawModernPage();
 }
 function sortHead(key,label,extra=""){
   const a=pfSort.key===key;
   return `<th class="${extra} sortable-th ${a?"sort-active":""}" onclick="NOC.Proformas.setSort('${key}')">${label} <span class="sort-mark">${a?(pfSort.dir==="asc"?"↑":"↓"):"↕"}</span></th>`;
 }
 function pfStats(rows){
   return{
     count:rows.length,
     total:rows.reduce((a,r)=>a+Number(r.total||0),0),
     pendientes:rows.filter(r=>esPendiente(r.estado)).length,
     enviadas:rows.filter(r=>esEnviada(r.estado)).length,
     facturadas:rows.filter(r=>esFacturada(r.estado)).length,
     canceladas:rows.filter(r=>esCancelada(r.estado)).length
   };
 }
 function drawModernPage(){
   const rows=[...filteredPfRows()].sort(pfCompare);
   const st=pfStats(rows);
   const pagos=[...new Set(["Transferencia","Tarjeta","Bizum","PayPal","Metálico",...pfRows.map(r=>String(r.forma_pago||"Transferencia")).filter(Boolean)])];
   const mf=window._pfModernFilters||{estados:[],pagos:[]};
   const pfYears=pfAvailableYears();
   const selectedPfYears=Array.isArray(mf.anios)&&mf.anios.length?mf.anios:[pfYearNow];
   const container=document.getElementById("viewContainer");
   container.innerHTML=`<div class="noc-modern-page noc-proformas-modern">
     <div class="modern-page-head">
       <div>
         <div class="modern-kicker">GESTIÓN COMERCIAL</div>
         <h1>Proformas</h1>
         <p>Consulta, filtra y gestiona tus documentos comerciales.</p>
       </div>
       <div class="modern-head-actions">
         <div class="modern-search">
           <span class="search-glyph">⌕</span>
           <input id="pfModernSearch" placeholder="Buscar por Nº o cliente…" value="${NOC.App.esc(pfQuery)}" oninput="NOC.Proformas.searchModern(this)">
         </div>
         <button class="btn btn-primary modern-new-btn" onclick="NOC.Proformas.openEditor()">＋ Nueva proforma</button>
       </div>
     </div>

     <div class="pf-filter-wrap">
       <div class="pf-year-bar"><span class="invoice-year-label">AÑO</span>${pfYears.map(y=>`<button type="button" aria-pressed="${selectedPfYears.includes(y)}" class="invoice-year-btn ${selectedPfYears.includes(y)?"active":""}" onclick="NOC.Proformas.toggleYear('${y}')">${y}</button>`).join("")}<button type="button" class="invoice-year-btn ${pfLoadedYear===pfAvailableYears().join(",")?"active":""}" onclick="NOC.Proformas.clearYears()">Cargar todos</button></div>
     <div class="modern-filter-card pf-main-filters">
       <div class="modern-filter-field"><label>Desde</label><input id="pfFilterDesde" type="date" value="${NOC.App.esc(mf.desde||"")}" onchange="NOC.Proformas.refreshModern()"></div>
       <div class="modern-filter-field"><label>Hasta</label><input id="pfFilterHasta" type="date" value="${NOC.App.esc(mf.hasta||"")}" onchange="NOC.Proformas.refreshModern()"></div>
       ${multiFilter("Estado","estados",["Pendiente","Enviada","Facturada","Cancelada"],mf.estados||[])}
       ${multiFilter("Pago","pagos",pagos,mf.pagos||[])}
       <button class="btn modern-clear-btn" onclick="NOC.Proformas.clearModernFilters()">Limpiar filtros</button>
     </div></div>

     <style>
       .noc-proformas-modern .modern-kpis {display:grid!important;grid-template-columns:repeat(6,minmax(0,1fr))!important;gap:9px!important}
       .noc-proformas-modern .modern-kpis .modern-kpi {min-width:0!important;padding:12px 10px!important;gap:8px!important}
       .noc-proformas-modern .modern-kpis .modern-kpi strong {font-size:clamp(15px,1.25vw,21px)!important;white-space:nowrap}
       .noc-proformas-modern .modern-kpis .modern-kpi small {font-size:10px!important}
       @media(max-width:1050px){.noc-proformas-modern .modern-kpis {grid-template-columns:repeat(3,minmax(0,1fr))!important}}
       @media(max-width:580px){.noc-proformas-modern .modern-kpis {grid-template-columns:repeat(2,minmax(0,1fr))!important}}
     </style>
     <div class="modern-kpis">
       <div class="modern-kpi"><span class="kpi-icon">▤</span><div><small>Proformas</small><strong>${st.count}</strong></div></div>
       <div class="modern-kpi"><span class="kpi-icon">€</span><div><small>Importe total</small><strong>${NOC.App.money(st.total)}</strong></div></div>
       <div class="modern-kpi" style="--kpi-accent:#b7791f"><span class="kpi-icon" style="background:#fff5dc;color:#a16207">◷</span><div><small>Pendientes</small><strong>${st.pendientes}</strong></div></div>
       <div class="modern-kpi kpi-blue"><span class="kpi-icon">↗</span><div><small>Enviadas</small><strong>${st.enviadas}</strong></div></div>
       <div class="modern-kpi kpi-green"><span class="kpi-icon">✓</span><div><small>Facturadas</small><strong>${st.facturadas}</strong></div></div>
       <div class="modern-kpi kpi-red"><span class="kpi-icon">×</span><div><small>Canceladas</small><strong>${st.canceladas}</strong></div></div>
     </div>

     <div class="modern-table-card">
       <div class="table-wrap modern-table-wrap">
         <table class="modern-data-table">
           <thead><tr>
             <th class="modern-check-col"><input id="pfCheckAll" class="modern-check" type="checkbox" onchange="NOC.Proformas.toggleAllVisible(this.checked)"></th>
             ${sortHead("numero","Nº")}${sortHead("fecha","Fecha")}${sortHead("cliente","Cliente")}${sortHead("total","Importe","num")}${sortHead("estado","Estado")}${sortHead("pago","Pago")}${sortHead("factura","Factura")}<th>Acciones</th>
           </tr></thead>
           <tbody>
           ${rows.map(r=>`<tr>
             <td class="modern-check-col"><input class="modern-check pf-row-check" data-id="${r.id}" type="checkbox" ${selectedIds.has(r.id)?"checked":""} onchange="NOC.Proformas.toggle('${r.id}',this.checked);NOC.Proformas.updateBulkBar()"></td>
             <td><strong class="doc-number">${NOC.App.esc(r.numero)}</strong></td>
             <td>${pfDateEs(r.fecha)}</td>
             <td>${NOC.App.esc(r.cliente_nombre_tienda||r.clientes?.nombre_tienda||"")}</td>
             <td class="num"><strong>${NOC.App.money(r.total)}</strong></td>
             <td><span class="modern-status ${pfStatusClass(r.estado)}">${NOC.App.esc(r.estado)}</span></td>
             <td>${NOC.App.esc(r.forma_pago||"Transferencia")}</td>
             <td>${pfInvoiceByProforma.get(r.id)?`<button class="doc-link" onclick="NOC.Proformas.openLinkedInvoice('${pfInvoiceByProforma.get(r.id).id}')">${NOC.App.esc(pfInvoiceByProforma.get(r.id).numero)}</button>`:"—"}</td>
             <td class="modern-actions">
               <button class="modern-icon-btn" title="Ver proforma" aria-label="Ver proforma" onclick="NOC.Proformas.ver('${r.id}')">
                 <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.8 12s3.5-6 9.2-6 9.2 6 9.2 6-3.5 6-9.2 6-9.2-6-9.2-6Z"/><circle cx="12" cy="12" r="2.6"/></svg>
               </button>
               ${!cachedLocked(r.id)&&(esEnviada(r.estado)||esPendiente(r.estado))?`<button class="modern-icon-btn" title="Editar" aria-label="Editar" onclick="NOC.Proformas.openEditor('${r.id}')">
                 <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10.4-10.4a2.2 2.2 0 0 0-3.1-3.1L5 16.8 4 20Z"/><path d="m14 7.8 3.1 3.1"/></svg>
               </button>
               <button class="modern-icon-btn" title="Cambiar estado" aria-label="Cambiar estado" onclick="NOC.Proformas.openStatus('${r.id}')">
                 <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg>
               </button>`:(!cachedLocked(r.id)&&esCancelada(r.estado)?`<button class="modern-icon-btn" title="Cambiar estado" aria-label="Cambiar estado" onclick="NOC.Proformas.openStatus('${r.id}')">
                 <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg>
               </button>`:"")}
             </td>
           </tr>`).join("")||`<tr><td colspan="9" class="empty modern-empty">No hay proformas que coincidan con los filtros.</td></tr>`}
           </tbody>
         </table>
       </div>
       <div id="pfBulkBar" class="modern-bulk-bar">
         <span><strong>${selectedIds.size}</strong> seleccionada(s)</span>
         <div class="modern-bulk-actions">
           <button id="pfStatusBtnEnviada" class="btn bulk-enviada" onclick="NOC.Proformas.selectByStatus('Enviada')">${statusToggleLabel('Enviada')}</button>
           <button id="pfStatusBtnFacturada" class="btn bulk-facturada" onclick="NOC.Proformas.selectByStatus('Facturada')">${statusToggleLabel('Facturada')}</button>
           <button id="pfStatusBtnPendiente" class="btn bulk-pendiente" onclick="NOC.Proformas.selectByStatus('Pendiente')">${statusToggleLabel('Pendiente')}</button>
           <button id="pfStatusBtnCancelada" class="btn bulk-cancelada" onclick="NOC.Proformas.selectByStatus('Cancelada')">${statusToggleLabel('Cancelada')}</button>
           <button class="btn bulk-status-change" onclick="NOC.Proformas.openBulkStatus()">Cambiar estado selección</button>
           <button class="btn bulk-delete" onclick="NOC.Proformas.deleteSelected()">Eliminar</button>
           <button class="btn" onclick="NOC.Proformas.pdfSeleccionadas()">PDF selección (ZIP)</button>
           <button class="btn btn-primary bulk-invoice" onclick="NOC.Proformas.facturarSeleccionadas()">Facturar</button>
         </div>
       </div>
     </div>
   </div>`;

   // restore current filter values after redraw
   if(window._pfModernFilters){
     const f=window._pfModernFilters;
     ["Desde","Hasta"].forEach(k=>{
       const el=document.getElementById("pfFilter"+k);
       if(el)el.value=f[k.toLowerCase()]||"";
     });
     const s=document.getElementById("pfModernSearch");if(s)s.value=f.q||"";
   }
   updateSelectionUI();
 }
 function searchModern(inp){
   pfQuery=inp.value||"";
   const pos=inp.selectionStart??pfQuery.length;
   // Guardar el texto actual antes del redibujado para que restore no lo borre.
   window._pfModernFilters={...(window._pfModernFilters||{}),...getPfFilters(),q:pfQuery};
   drawModernPage();
   requestAnimationFrame(()=>{
     const next=document.getElementById("pfModernSearch");
     if(next){
       next.value=pfQuery;
       next.focus({preventScroll:true});
       try{next.setSelectionRange(pos,pos)}catch(_){}
     }
   });
 }
 async function openLinkedInvoice(id){
   NOC.App.closeModal();
   await NOC.App.show("facturas");
   await NOC.Facturas.ver(id);
 }
 function refreshModern(){
   window._pfModernFilters={...(window._pfModernFilters||{}),...getPfFilters(),q:pfQuery};
   drawModernPage();
 }
 function toggleFilterValue(key,value,checked){
   const f={q:pfQuery,desde:"",hasta:"",estados:[],pagos:[],...(window._pfModernFilters||{}),...getPfFilters()};
   const vals=new Set(Array.isArray(f[key])?f[key]:[]);
   checked?vals.add(value):vals.delete(value);
   f[key]=[...vals];
   window._pfModernFilters=f;
   drawModernPage();
 }
 async function toggleYear(year){
   const f={...(window._pfModernFilters||{}),...getPfFilters(),anios:[year]};
   window._pfModernFilters=f;
   try{await showPfYears([year])}catch(e){NOC.App.toast("Error al cargar proformas: "+e.message)}
 }
 async function clearYears(){
   const years=pfAvailableYears();
   window._pfModernFilters={...(window._pfModernFilters||{}),...getPfFilters(),anios:years};
   try{await showPfYears(years)}catch(e){NOC.App.toast("Error al cargar histórico: "+e.message)}
 }
 async function clearModernFilters(){
   window._pfModernFilters={q:"",desde:"",hasta:"",estados:[],pagos:[],anios:[pfYearNow]};
   pfQuery="";
   try{await showPfYears([pfYearNow])}catch(e){NOC.App.toast("Error al cargar proformas: "+e.message)}
 }
 function visibleRows(){
   return filteredPfRows();
 }
 function statusRows(status){
   const target=normalizarEstado(status);
   return visibleRows().filter(r=>normalizarEstado(r.estado)===target);
 }
 function allRowsSelected(rows){
   return rows.length>0&&rows.every(r=>selectedIds.has(r.id));
 }
 function statusToggleLabel(status){
   const rows=statusRows(status);
   const action=allRowsSelected(rows)?"Desmarcar":"Marcar";
   const word={Enviada:"enviadas",Facturada:"facturadas",Pendiente:"pendientes",Cancelada:"canceladas"}[status]||String(status).toLowerCase();
   return `${action} ${word}`;
 }
 function toggleAllVisible(checked){
   visibleRows().forEach(r=>checked?selectedIds.add(r.id):selectedIds.delete(r.id));
   updateSelectionUI();
 }
 function updateSelectionUI(){
   const checks=[...document.querySelectorAll(".pf-row-check")];
   checks.forEach(ch=>{ch.checked=selectedIds.has(ch.dataset.id)});

   const all=document.getElementById("pfCheckAll");
   if(all){
     const selectedCount=checks.filter(ch=>ch.checked).length;
     all.checked=checks.length>0&&selectedCount===checks.length;
     all.indeterminate=selectedCount>0&&selectedCount<checks.length;
   }

   const bar=document.getElementById("pfBulkBar");
   if(bar){
     bar.classList.toggle("has-selection",selectedIds.size>0);
     const count=bar.querySelector("span strong");
     if(count)count.textContent=selectedIds.size;
   }

   const buttons={Enviada:"pfStatusBtnEnviada",Facturada:"pfStatusBtnFacturada",Pendiente:"pfStatusBtnPendiente",Cancelada:"pfStatusBtnCancelada"};
   Object.entries(buttons).forEach(([status,id])=>{
     const btn=document.getElementById(id);
     if(btn)btn.textContent=statusToggleLabel(status);
   });
 }
 function updateBulkBar(){
   const checks=[...document.querySelectorAll(".pf-row-check")];
   if(checks.length){
     selectedIds=new Set(checks.filter(el=>el.checked).map(el=>el.dataset.id).filter(Boolean));
   }
   updateSelectionUI();
 }
 async function proximoNumeroProformaVisible(){
   try{
     const {data,error}=await NOC.API.db().from("proformas").select("numero").order("created_at",{ascending:false}).limit(250);
     if(error)throw error;
     const year=new Date().getFullYear();
     const nums=(data||[]).map(x=>String(x.numero||""));
     let best=0,prefix=`PF${year}-`;
     nums.forEach(n=>{
       const m=n.match(new RegExp(`^PF${year}-(\\d+)$`));
       if(m)best=Math.max(best,Number(m[1]||0));
     });
     if(best>0)return `${prefix}${String(best+1).padStart(4,"0")}`;
     const any=nums.find(n=>/^PF\d{4}-\d+$/.test(n));
     if(any){const m=any.match(/^(PF\d{4}-)(\d+)$/);return `${m[1]}${String(Number(m[2])+1).padStart(m[2].length,"0")}`}
     return `${prefix}0001`;
   }catch(e){return "Próximo número"}
 }
 function ensureClientPickerCss(){
   if(document.getElementById("pfClientPickerCss"))return;
   const s=document.createElement("style");s.id="pfClientPickerCss";
   s.textContent=`
     .pf-client-picker{position:relative;width:100%}
     .pf-client-picker>input{width:100%;box-sizing:border-box}
     .pf-client-results{position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:10020;background:#fff;border:1px solid #d8d8d4;border-radius:12px;box-shadow:0 12px 28px rgba(0,0,0,.16);max-height:300px;overflow:auto;padding:6px}
     .pf-client-option{display:block;width:100%;border:0;background:#fff;text-align:left;padding:9px 11px;border-radius:8px;font:inherit;cursor:pointer}
     .pf-client-option:hover{background:#111;color:#fff}
     .pf-client-empty{padding:12px;color:#777;font-size:13px}
   `;
   document.head.appendChild(s);
 }
 async function openEditor(id){
   ensureClientPickerCss();
   if(id){
     const estadoActual=await NOC.API.one("proformas",id,"id,estado");
     if(esCancelada(estadoActual.estado)){
       NOC.App.alertMessage("Proforma cancelada","No puedes modificar esta proforma porque ha sido cancelada.","error");
       return;
     }
     if(esFacturada(estadoActual.estado)){
       NOC.App.toast("Una proforma facturada no se puede modificar.");
       return;
     }
   }
   const numeroVisible=id?"":await proximoNumeroProformaVisible();
   const [clientes,envios]=await Promise.all([NOC.API.list("clientes",{order:"nombre_tienda",ascending:true}),NOC.API.list("tipos_envio",{eq:{activo:true},order:"orden",ascending:true})]);
   let p={fecha:NOC.App.today(),forma_pago:"Transferencia",estado:"Enviada",envio_cantidad:1},lines=[];
   if(id){p=await NOC.API.one("proformas",id);const data=await NOC.API.pages(()=>NOC.API.db().from("lineas_proforma").select("*").eq("proforma_id",id).order("orden",{ascending:true}).order("id"));lines=(data||[]).filter(x=>!x.es_envio)}
   const pred=envios.find(e=>e.predeterminado);
   NOC.App.modal(`<div class="modal-head"><strong>${id?"Editar proforma":`Nueva proforma <span style="margin-left:10px;font-weight:800;letter-spacing:.04em">${NOC.App.esc(numeroVisible)}</span>`}</strong><button class="icon-btn" onclick="NOC.App.closeModal()">×</button></div><div class="modal-body">
   <form id="pfForm" class="form-grid">
   <div class="field f4"><label>Cliente</label>
     <div class="pf-client-picker" id="pfClientPicker">
       <input id="pfClienteBuscar" type="text" autocomplete="off" placeholder="Buscar cliente…" value="${NOC.App.esc(clientes.find(c=>c.id===p.cliente_id)?.nombre_tienda||"")}">
       <div id="pfClienteResultados" class="pf-client-results" hidden></div>
       <select name="cliente_id" id="pfCliente" required style="position:absolute;opacity:0;pointer-events:none;width:1px;height:1px">
         <option value="">Seleccionar…</option>${clientes.map(c=>`<option value="${c.id}" ${p.cliente_id===c.id?"selected":""}>${NOC.App.esc(c.nombre_tienda)}</option>`).join("")}
       </select>
     </div>
   </div>
   <div class="field f3"><label>Fecha</label><input name="fecha" type="date" value="${p.fecha||NOC.App.today()}"></div>
   <div class="field f3"><label>Forma de pago</label><select name="forma_pago">${["Transferencia","Tarjeta","Bizum","PayPal","Metálico"].map(x=>`<option ${p.forma_pago===x?"selected":""}>${x}</option>`).join("")}</select></div>
   <div class="field f2"><label>Estado</label><input value="${p.estado||"Enviada"}" disabled></div>
   <div class="field f12"><label style="display:flex;align-items:center;gap:9px"><input type="checkbox" id="pfSinEnvio" style="width:auto" ${id&&Number(p.envio_precio||0)===0&&!p.envio_id&&!((await NOC.API.db().from("lineas_proforma").select("id").eq("proforma_id",id).eq("es_envio",true)).data||[]).length?"checked":""}> Sin gastos de envío (no incluir línea en el documento)</label></div>
   <div class="field f6"><label>Tipo de envío</label><select id="pfEnvio" name="envio_id"><option value="">Seleccionar…</option>${envios.map(e=>`<option value="${e.id}" data-precio="${e.precio}" ${(p.envio_id===e.id||(!id&&!p.envio_id&&pred?.id===e.id))?"selected":""}>${NOC.App.esc(e.nombre)} · ${NOC.App.money(e.precio)}</option>`).join("")}</select></div>
   <div class="field f2"><label>Precio envío</label><input id="pfEnvioPrecio" name="envio_precio" type="number" step="0.01" value="${Number(p.envio_precio??pred?.precio??0)}"></div>
   <div class="field f2"><label>Nº envíos</label><input name="envio_cantidad" type="number" step="1" min="1" value="${Math.max(1,Number(p.envio_cantidad||1))}"></div>
   <div class="field f2"><label>Descuento envío %</label><input name="envio_descuento" type="number" step="0.01" min="0" max="100" value="${Number(p.envio_descuento||0)}"></div>
   <div class="field f12"><label>Observaciones</label><textarea name="observaciones">${NOC.App.esc(p.observaciones||"")}</textarea></div>
   </form><div class="proforma-lines"><h3>Artículos</h3><div id="lineEditor"></div><button class="btn" onclick="NOC.Proformas.addLine()">+ Añadir línea</button></div></div>
   <div class="modal-foot"><button class="btn" onclick="NOC.App.closeModal()">Cancelar</button><button class="btn btn-primary" onclick="NOC.Proformas.save('${id||""}')">Guardar proforma</button></div>`);
   window._pfLines=lines.map((x,i)=>({...x,_key:i+1}));if(!window._pfLines.length)addLine();else drawLines();
   const sinEnvio=document.getElementById("pfSinEnvio");
   const actualizarEnvio=()=>{
     const sin=sinEnvio.checked;
     for(const name of ["envio_id","envio_precio","envio_cantidad","envio_descuento"]){
       const el=document.getElementById("pfForm").elements.namedItem(name);
       if(el)el.disabled=sin;
     }
   };
   sinEnvio.addEventListener("change",actualizarEnvio);
   actualizarEnvio();
   document.getElementById("pfEnvio").addEventListener("change",e=>{document.getElementById("pfEnvioPrecio").value=e.target.selectedOptions[0]?.dataset?.precio||0});
   const cliSelect=document.getElementById("pfCliente");
   const cliInput=document.getElementById("pfClienteBuscar");
   const cliBox=document.getElementById("pfClienteResultados");
   const aplicarCliente=id=>{
     cliSelect.value=id||"";
     const c=clientes.find(x=>String(x.id)===String(id));
     cliInput.value=c?.nombre_tienda||"";
     cliBox.hidden=true;
     cliBox.innerHTML="";
     cliSelect.dispatchEvent(new Event("change"));
   };
   const pintarClientes=()=>{
     const q=(cliInput.value||"").trim().toLocaleLowerCase("es");
     const lista=clientes.filter(c=>!q||String(c.nombre_tienda||"").toLocaleLowerCase("es").includes(q)).slice(0,60);
     cliBox.innerHTML=lista.length?lista.map(c=>`<button type="button" class="pf-client-option" data-id="${c.id}">${NOC.App.esc(c.nombre_tienda)}</button>`).join(""):`<div class="pf-client-empty">No hay clientes que coincidan.</div>`;
     cliBox.hidden=false;
     cliBox.querySelectorAll(".pf-client-option").forEach(b=>b.addEventListener("mousedown",e=>{e.preventDefault();aplicarCliente(b.dataset.id)}));
   };
   cliInput.addEventListener("focus",pintarClientes);
   cliInput.addEventListener("input",()=>{cliSelect.value="";pintarClientes()});
   cliInput.addEventListener("keydown",e=>{
     if(e.key==="Escape"){cliBox.hidden=true;return}
     if(e.key==="Enter"){
       const first=cliBox.querySelector(".pf-client-option");
       if(first){e.preventDefault();aplicarCliente(first.dataset.id)}
     }
   });
   cliInput.addEventListener("blur",()=>setTimeout(()=>{cliBox.hidden=true},120));
   cliSelect.addEventListener("change",e=>{const c=clientes.find(x=>x.id===e.target.value);if(c?.envio_habitual_id){const s=document.getElementById("pfEnvio");s.value=c.envio_habitual_id;s.dispatchEvent(new Event("change"))}})
 }
 function addLine(){window._pfLines=window._pfLines||[];window._pfLines.push({_key:Date.now()+Math.random(),cantidad:1,descuento:0,tallaje:""});drawLines()}
 function removeLine(k){window._pfLines=window._pfLines.filter(x=>String(x._key)!==String(k));drawLines()}
 function patchLine(k,key,val){const l=window._pfLines.find(x=>String(x._key)===String(k));l[key]=["cantidad","descuento"].includes(key)?Number(val):val}
 function drawLines(){const box=document.getElementById("lineEditor");if(!box)return;box.innerHTML=window._pfLines.map(l=>`<div class="line-editor"><div class="field wide"><label>Artículo</label><input class="art-input" data-key="${l._key}" value="${NOC.App.esc(l.descripcion||"")}" placeholder="Escribe para buscar…" oninput="NOC.Proformas.patchLine('${l._key}','descripcion',this.value)"><div class="search-holder"></div></div><div class="field"><label>Cantidad</label><input type="number" step="1" value="${Number(l.cantidad??1)}" onchange="NOC.Proformas.patchLine('${l._key}','cantidad',this.value)"></div><div class="field"><label>Dto. %</label><input type="number" min="0" max="100" value="${Number(l.descuento||0)}" onchange="NOC.Proformas.patchLine('${l._key}','descuento',this.value)"></div><div class="field noc-tallaje-field"><label>Tallaje</label><div class="noc-tallaje-input-row"><input value="${NOC.App.esc(l.tallaje||"")}" onchange="NOC.Proformas.patchLine('${l._key}','tallaje',this.value)"><button type="button" class="noc-tallaje-open" title="Tallajes rápidos" onclick="NOC.Proformas.openTallaje('${l._key}')">Tallas</button></div></div><button class="btn btn-danger" onclick="NOC.Proformas.removeLine('${l._key}')">×</button></div>`).join("");box.querySelectorAll(".art-input").forEach(i=>{i.addEventListener("input",()=>searchFor(i));i.addEventListener("focus",()=>searchFor(i))})}

 const TALLAJES_RAPIDOS=[
   "1XS,1S,1M,1L",
   "1XS,1S,1M,1L,1XL,1XXL",
   "1S,1M,1L",
   "1XS,1S,1M,1L,1XL",
   "1XS,1S,1M",
   "1S,1M,1L,1XL",
   "1S,1M",
   "1XS,2S,1M",
   "2XS,1S,1M",
   "1XS,1S"
 ];
 const TALLA_ORDEN=["XS","S","M","L","XL","XXL"];

 function parseTallaje(texto){
   const out={XS:0,S:0,M:0,L:0,XL:0,XXL:0};
   String(texto||"").toUpperCase().replace(/\s+/g,"").split(",").forEach(p=>{
     const m=p.match(/^(\d+)(XXL|XL|XS|S|M|L)$/);
     if(m&&Object.prototype.hasOwnProperty.call(out,m[2]))out[m[2]]+=Number(m[1]);
   });
   return out;
 }
 function tallajeDesdeCantidades(c){
   return TALLA_ORDEN.filter(t=>Number(c[t]||0)>0).map(t=>`${Number(c[t])}${t}`).join(",");
 }
 function tallajeOverlay(){
   return document.getElementById("nocTallajeOverlay");
 }
 function cerrarTallaje(){
   tallajeOverlay()?.remove();
 }
 function renderTallajeBuilder(){
   const overlay=tallajeOverlay();
   if(!overlay)return;
   const counts=window._nocTallajeCounts||parseTallaje("");
   const builder=overlay.querySelector("#nocTallajeBuilder");
   if(builder)builder.innerHTML=TALLA_ORDEN.map(t=>`
     <div class="noc-size-stepper">
       <div class="noc-size-name">${t}</div>
       <div class="noc-stepper-controls">
         <button type="button" onclick="NOC.Proformas.changeTalla('${t}',-1)">−</button>
         <strong>${Number(counts[t]||0)}</strong>
         <button type="button" onclick="NOC.Proformas.changeTalla('${t}',1)">+</button>
       </div>
     </div>`).join("");
   const resultado=tallajeDesdeCantidades(counts);
   const out=overlay.querySelector("#nocTallajeResultado");
   if(out)out.value=resultado;
   overlay.querySelectorAll(".noc-preset").forEach(b=>b.classList.toggle("is-active",b.dataset.value===resultado));
 }
 function cargarTallajeRapido(valor){
   window._nocTallajeCounts=parseTallaje(valor);
   renderTallajeBuilder();
 }
 function changeTalla(talla,delta){
   window._nocTallajeCounts=window._nocTallajeCounts||parseTallaje("");
   window._nocTallajeCounts[talla]=Math.max(0,Number(window._nocTallajeCounts[talla]||0)+Number(delta||0));
   renderTallajeBuilder();
 }
 function usarTallajeManual(){
   const overlay=tallajeOverlay();
   if(!overlay)return;
   const texto=overlay.querySelector("#nocTallajeManual")?.value||"";
   window._nocTallajeCounts=parseTallaje(texto);
   const resultado=overlay.querySelector("#nocTallajeResultado");
   if(resultado)resultado.value=texto.trim();
 }
 function aplicarTallaje(){
   const overlay=tallajeOverlay();
   if(!overlay)return;
   const key=overlay.dataset.lineKey;
   const valor=(overlay.querySelector("#nocTallajeResultado")?.value||"").trim();
   const l=window._pfLines.find(x=>String(x._key)===String(key));
   if(l)l.tallaje=valor;
   cerrarTallaje();
   drawLines();
 }
 function openTallaje(key){
   cerrarTallaje();
   const l=window._pfLines.find(x=>String(x._key)===String(key));
   if(!l)return;
   window._nocTallajeCounts=parseTallaje(l.tallaje||"");
   const overlay=document.createElement("div");
   overlay.id="nocTallajeOverlay";
   overlay.className="noc-tallaje-overlay";
   overlay.dataset.lineKey=String(key);
   overlay.innerHTML=`
     <div class="noc-tallaje-modal" role="dialog" aria-modal="true" aria-label="Seleccionar tallaje">
       <div class="noc-tallaje-head">
         <div><div class="noc-tallaje-kicker">NOC · PROFORMA</div><h3>Seleccionar tallaje</h3></div>
         <button type="button" class="noc-tallaje-close" onclick="NOC.Proformas.cerrarTallaje()">×</button>
       </div>
       <div class="noc-tallaje-section">
         <div class="noc-tallaje-section-title"><span>01</span><div><strong>Tallajes frecuentes</strong><small>Los más utilizados en vuestro histórico de proformas</small></div></div>
         <div class="noc-preset-grid">${TALLAJES_RAPIDOS.map(v=>`<button type="button" class="noc-preset" data-value="${v}" onclick="NOC.Proformas.cargarTallajeRapido('${v}')">${v}</button>`).join("")}</div>
       </div>
       <div class="noc-tallaje-section">
         <div class="noc-tallaje-section-title"><span>02</span><div><strong>Ajustar tallas</strong><small>Parte de un frecuente y cambia solo lo necesario</small></div></div>
         <div id="nocTallajeBuilder" class="noc-size-grid"></div>
         <div class="noc-tallaje-result"><label>Resultado</label><input id="nocTallajeResultado" readonly></div>
       </div>
       <div class="noc-tallaje-section noc-manual-section">
         <div class="noc-tallaje-section-title"><span>03</span><div><strong>Escritura manual</strong><small>Para cualquier combinación especial</small></div></div>
         <div class="noc-manual-row"><input id="nocTallajeManual" value="${NOC.App.esc(l.tallaje||"")}" placeholder="Ej. 1XS,1S,2M,1L"><button type="button" class="btn" onclick="NOC.Proformas.usarTallajeManual()">Usar texto</button></div>
       </div>
       <div class="noc-tallaje-foot"><button type="button" class="btn" onclick="NOC.Proformas.cerrarTallaje()">Cancelar</button><button type="button" class="btn btn-primary" onclick="NOC.Proformas.aplicarTallaje()">Aplicar tallaje</button></div>
     </div>`;
   overlay.addEventListener("click",e=>{if(e.target===overlay)cerrarTallaje()});
   document.body.appendChild(overlay);
   renderTallajeBuilder();
 }
 async function searchFor(inp){const items=await NOC.Articulos.search(inp.value.trim()),h=inp.parentElement.querySelector(".search-holder");h.innerHTML=`<div class="search-results">${items.map(a=>`<div class="search-result" data-id="${a.id}" data-name="${NOC.App.esc(a.nombre_producto)}" data-price="${a.precio_venta}"><span>${NOC.App.esc(a.nombre_producto)}</span><strong>${NOC.App.money(a.precio_venta)}</strong></div>`).join("")}</div>`;h.querySelectorAll(".search-result").forEach(el=>el.addEventListener("click",()=>{const l=window._pfLines.find(x=>String(x._key)===String(inp.dataset.key));Object.assign(l,{articulo_id:el.dataset.id,descripcion:el.dataset.name,precio_unitario:Number(el.dataset.price)});h.innerHTML="";drawLines()}))}
 function isCanariasCliente(c){
  const norm=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
  const fiscal=norm(c?.tipo_fiscal);
  const provFact=norm(c?.provincia_facturacion);
  const provEnt=norm(c?.provincia_entrega);
  const cpFact=String(c?.cp_facturacion||"").trim();
  const cpEnt=String(c?.cp_entrega||"").trim();

  if(fiscal==="canarias")return true;

  const provinciasCanarias=["las palmas","santa cruz de tenerife","canarias"];
  if(provinciasCanarias.some(p=>provFact.includes(p)||provEnt.includes(p)))return true;

  if(/^(35|38)\d{3}$/.test(cpFact)||/^(35|38)\d{3}$/.test(cpEnt))return true;

  return false;
}

function taxFor(c){
  if(isCanariasCliente(c))return{iva:0,re:0};
  if(c?.tipo_fiscal==="Autónomo con RE")return{iva:.21,re:.052};
  return{iva:.21,re:0};
}
 async function save(id){
  const form=Object.fromEntries(new FormData(document.getElementById("pfForm")));
  if(!form.cliente_id)return NOC.App.toast("Selecciona un cliente.");
  const lines=(window._pfLines||[]).filter(x=>{
    const tieneArticulo=Boolean(x.articulo_id);
    const tieneDescripcion=String(x.descripcion||"").trim().length>0;
    const cantidad=Number(x.cantidad);
    return (tieneArticulo||tieneDescripcion) && Number.isFinite(cantidad) && cantidad!==0;
  });
  if(!lines.length)return NOC.App.toast("Añade al menos una línea con artículo o descripción.");
  if(lines.some(l=>!Number.isFinite(Number(l.cantidad))||Number(l.cantidad)===0)){
    return NOC.App.alertMessage("Cantidad incorrecta","La cantidad de una línea no puede ser 0. Para un abono utiliza una cantidad negativa, por ejemplo -1.","error");
  }
  const sinEnvio=Boolean(document.getElementById("pfSinEnvio")?.checked);
  const cli=await NOC.API.one("clientes",form.cliente_id),tax=taxFor(cli);form.envio_precio=sinEnvio?0:Number(form.envio_precio||0);form.envio_cantidad=sinEnvio?1:Math.max(1,Math.trunc(Number(form.envio_cantidad||1)));form.envio_descuento=sinEnvio?0:Number(form.envio_descuento||0);if(sinEnvio||!form.envio_id)form.envio_id=null;
  let base=lines.reduce((s,l)=>s+Number(l.precio_unitario||0)*Number(l.cantidad||0)*(1-Number(l.descuento||0)/100),0);
  base+=form.envio_precio*form.envio_cantidad*(1-form.envio_descuento/100);
  base=roundMoney(base);
  const iva=roundMoney(base*tax.iva);
  const re=roundMoney(base*tax.re);
  const total=roundMoney(base+iva+re);
  Object.assign(form,{base_imponible:base,iva,recargo:re,total});
  let pf;if(id){pf=await NOC.API.update("proformas",id,form);await NOC.API.db().from("lineas_proforma").delete().eq("proforma_id",id)}else{const numero=await NOC.API.rpc("siguiente_numero_proforma");pf=await NOC.API.insert("proformas",{...form,numero,estado:"Enviada"})}
  const payload=lines.map((l,i)=>({proforma_id:pf.id,articulo_id:l.articulo_id||null,descripcion:String(l.descripcion||"").trim(),precio_unitario:Number(l.precio_unitario||0),cantidad:Number(l.cantidad??1),descuento:Number(l.descuento||0),tallaje:l.tallaje||"",orden:i+1,es_envio:false}));
  let env="Gastos de envío";if(form.envio_id){try{env=(await NOC.API.one("tipos_envio",form.envio_id)).nombre}catch{}}
  if(!sinEnvio)payload.push({proforma_id:pf.id,articulo_id:null,descripcion:env,precio_unitario:form.envio_precio,cantidad:form.envio_cantidad,descuento:form.envio_descuento,tallaje:"",orden:9999,es_envio:true});const {error}=await NOC.API.db().from("lineas_proforma").insert(payload);if(error)throw error;
  NOC.App.closeModal();NOC.App.toast("Proforma guardada.");render()
 }
 function toggle(id,on){
   if(on)selectedIds.add(id);else selectedIds.delete(id);
 }
 function selectByStatus(status){
   const rows=statusRows(status);
   if(!rows.length){
     NOC.App.toast(`No hay proformas ${String(status).toLowerCase()} en la vista actual.`);
     return;
   }

   const shouldUnselect=allRowsSelected(rows);
   rows.forEach(r=>shouldUnselect?selectedIds.delete(r.id):selectedIds.add(r.id));
   updateSelectionUI();

   const word={Enviada:"enviadas",Facturada:"facturadas",Pendiente:"pendientes",Cancelada:"canceladas"}[status]||String(status).toLowerCase();
   NOC.App.toast(`${rows.length} proforma(s) ${word} ${shouldUnselect?"desmarcada(s)":"seleccionada(s)"}.`);
 }
 function selectedFromScreen(){
   const checks=[...document.querySelectorAll(".pf-row-check")];
   if(checks.length){
     selectedIds=new Set(checks.filter(el=>el.checked).map(el=>el.dataset.id).filter(Boolean));
   }
   return [...selectedIds];
 }
 async function deleteSelected(){
   const ids=selectedFromScreen();
   if(!ids.length)return NOC.App.alertMessage("No hay proformas seleccionadas","Marca una o varias proformas antes de eliminar.","info");
   if(!confirm(`¿Eliminar definitivamente ${ids.length} proforma(s) seleccionada(s)?`))return;
   NOC.App.showProgress("Eliminando proformas…",`${ids.length} seleccionada(s)`);
   try{
     const db=NOC.API.db();
     const {error:e1}=await db.from("lineas_proforma").delete().in("proforma_id",ids);
     if(e1)throw e1;
     const {error:e2}=await db.from("proformas").delete().in("id",ids);
     if(e2)throw e2;
     selectedIds.clear();
     NOC.App.hideProgress();
     await render();
     NOC.App.alertMessage("Proformas eliminadas",`${ids.length} proforma(s) eliminada(s).`,"success");
   }catch(e){
     NOC.App.hideProgress();
     NOC.App.alertMessage("No se pudieron eliminar",e.message||String(e),"error");
   }
 }
 const manualStates=new Set(["Enviada","Pendiente","Cancelada"]);
 function cachedLocked(id){return pfInvoiceByProforma.has(id)||esFacturada(pfRows.find(r=>r.id===id)?.estado)}
 async function checkManualStatus(id,s){
   if(!manualStates.has(s))throw new Error("El estado Facturada solo se asigna al generar una factura.");
   const p=await NOC.API.one("proformas",id,"id,numero,estado");
   const {data,error}=await NOC.API.db().from("facturas").select("id,numero").eq("proforma_id",id).limit(1);
   if(error)throw error;
   if(esFacturada(p.estado)||(data||[]).length)throw new Error(`La proforma ${p.numero||id} está facturada o tiene una factura asociada. No se puede cambiar su estado.`);
   return p;
 }
 async function writeManualStatus(p,s){
   const {data,error}=await NOC.API.db().from("proformas").update({estado:s}).eq("id",p.id).eq("estado",p.estado).select("id").single();
   if(error||!data)throw new Error("No se pudo actualizar la proforma; comprueba si su estado ha cambiado.");
 }
 function openStatus(id){
   if(cachedLocked(id))return NOC.App.toast("No se puede cambiar el estado de una proforma facturada o vinculada a una factura.");
   const row=pfRows.find(r=>String(r.id)===String(id));
   if(row&&esCancelada(row.estado)){
     NOC.App.modal(`<div class="modal-head"><strong>Recuperar proforma cancelada</strong><button class="icon-btn" onclick="NOC.App.closeModal()">×</button></div>
       <div class="modal-body">
         <p>La proforma <strong>${NOC.App.esc(row.numero||"")}</strong> está cancelada.</p>
         <p class="muted">Puedes recuperarla como <strong>Pendiente</strong> siempre que no tenga ninguna factura asociada. No se modificará ningún otro dato.</p>
       </div>
       <div class="modal-foot">
         <button class="btn" onclick="NOC.App.closeModal()">Cancelar</button>
         <button class="btn btn-primary" onclick="NOC.Proformas.recuperarCancelada('${id}')">Recuperar como Pendiente</button>
       </div>`,true);
     return;
   }
   NOC.App.modal(`<div class="modal-head"><strong>Cambiar estado</strong><button class="icon-btn" onclick="NOC.App.closeModal()">×</button></div><div class="modal-body"><select id="statusSelect"><option>Enviada</option><option>Pendiente</option><option>Cancelada</option></select></div><div class="modal-foot"><button class="btn btn-primary" onclick="NOC.Proformas.setStatus('${id}',document.getElementById('statusSelect').value)">Aplicar</button></div>`,true)
 }
 function openBulkStatus(){
   const ids=selectedFromScreen();
   if(!ids.length)return NOC.App.toast("Selecciona proformas.");
   if(ids.some(cachedLocked))return NOC.App.alertMessage("Selección no válida","Desmarca las proformas facturadas o vinculadas a una factura.","info");
   NOC.App.modal(`<div class="modal-head"><strong>Cambiar estado (${ids.length})</strong><button class="icon-btn" onclick="NOC.App.closeModal()">×</button></div><div class="modal-body"><p class="muted">Este botón sí modifica el estado de toda la selección.</p><select id="bulkStatus"><option>Enviada</option><option>Pendiente</option><option>Cancelada</option></select></div><div class="modal-foot"><button class="btn btn-primary" onclick="NOC.Proformas.applyBulkStatus()">Aplicar cambio</button></div>`,true)
 }
 async function recuperarCancelada(id){
   try{
     const [p,fac]=await Promise.all([
       NOC.API.one("proformas",id,"id,numero,estado"),
       NOC.API.db().from("facturas").select("id,numero").eq("proforma_id",id).limit(1)
     ]);
     if(!esCancelada(p.estado)){
       return NOC.App.alertMessage("No es una proforma cancelada","La proforma ya no está en estado Cancelada.","info");
     }
     if(fac.error)throw fac.error;
     if((fac.data||[]).length){
       return NOC.App.alertMessage("No se puede recuperar",`Esta proforma tiene asociada la factura ${(fac.data||[])[0]?.numero||""}. No se modificará.`,"error");
     }
     await writeManualStatus(await checkManualStatus(id,"Pendiente"),"Pendiente");
     pfCache.clear();
     NOC.App.closeModal();
     await render();
     NOC.App.alertMessage("Proforma recuperada",`${p.numero||"La proforma"} vuelve a estar en estado Pendiente.`,"success");
   }catch(e){
     NOC.App.alertMessage("No se ha podido recuperar",String(e?.message||e||"Error desconocido"),"error");
   }
 }

 async function setStatus(id,s){
   try{
     await writeManualStatus(await checkManualStatus(id,s),s);
     pfCache.clear();
     NOC.App.closeModal();
     await render();
     NOC.App.toast(`Estado cambiado a ${s}.`);
   }catch(e){
     NOC.App.alertMessage("No se ha podido cambiar el estado",String(e?.message||e||"Error desconocido"),"error");
   }
 }
 async function applyBulkStatus(){
   const s=document.getElementById("bulkStatus").value;
   try{
     const ids=selectedFromScreen();
     if(!ids.length)throw new Error("Selecciona proformas.");
     const checked=[];
     for(const id of ids)checked.push(await checkManualStatus(id,s));
     let done=0;
     try{for(const p of checked){await writeManualStatus(await checkManualStatus(p.id,s),s);done++;}}
     catch(e){throw new Error(`${done} de ${ids.length} proformas actualizadas. ${e.message||e}`);}
     finally{pfCache.clear();}
     selectedIds.clear();
     NOC.App.closeModal();
     await render();
     NOC.App.toast(`Estado cambiado a ${s}.`);
   }catch(e){
     NOC.App.alertMessage("No se ha podido cambiar el estado",String(e?.message||e||"Error desconocido"),"error");
   }
 }
 async function facturar(id){
  NOC.App.showProgress("Generando factura…","Comprobando estado y aplicando numeración NOC / WEB");
  try{
    const data=await NOC.API.rpc("facturar_proforma_atomica_v406",{p_proforma_id:id,p_fecha_factura:(pfRows.find(x=>String(x.id)===String(id))?.fecha||NOC.App.today())});
    NOC.App.hideProgress();
    const numero=Array.isArray(data)?data[0]?.numero_factura:data?.numero_factura;
    pfCache.clear();
    await render();
    NOC.App.alertMessage("Factura creada",numero?`Se ha creado correctamente la factura ${numero}.`:"La factura se ha creado correctamente.","success");
    return true;
  }catch(e){
    NOC.App.hideProgress();
    const msg=String(e?.message||e||"");
    if(/cancelad/i.test(msg))NOC.App.alertMessage("Proforma cancelada","No puedes facturar esta proforma porque ha sido cancelada.","error");
    else if(/ya esta facturada|ya está facturada/i.test(msg))NOC.App.alertMessage("Proforma ya facturada","Esta proforma ya está facturada.","info");
    else NOC.App.alertMessage("Error al facturar",msg||"No se ha podido crear la factura.","error");
    return false;
  }
}
 async function pdfSeleccionadas(){
  updateBulkBar();
  if(!selectedIds.size)return NOC.App.toast("Selecciona las proformas que quieres guardar en PDF.");
  const seleccion=[...selectedIds].map(id=>pfRows.find(r=>r.id===id)).filter(Boolean);
  const noEnviadas=seleccion.filter(r=>!esEnviada(r.estado));
  if(noEnviadas.length){
    return NOC.App.alertMessage("Selección no válida",`Hay ${noEnviadas.length} proforma(s) que no están en estado Enviada. Para generar el ZIP, toda la selección debe estar Enviada.`,"info");
  }
  const num=v=>{const m=String(v||"").match(/(\d+)$/);return m?Number(m[1]):Number.MAX_SAFE_INTEGER};
  seleccion.sort((a,b)=>num(a.numero)-num(b.numero)||String(a.numero||"").localeCompare(String(b.numero||""),"es",{numeric:true}));
  const desde=seleccion[0]?.numero||"";
  const hasta=seleccion[seleccion.length-1]?.numero||"";
  const zipName=seleccion.length===1?`Proformas_${desde}`:`Proformas_${desde}_a_${hasta}`;
  return NOC.Documentos.generarZip({tipo:"PROFORMA",ids:seleccion.map(r=>r.id),zipName});
 }
 async function facturarSeleccionadas(){
  if(!selectedIds.size)return NOC.App.toast("Selecciona proformas.");
  const seleccionadas=[];
  for(const id of [...selectedIds]){
    try{seleccionadas.push(await NOC.API.one("proformas",id,"id,numero,estado"));}catch(e){console.error(e)}
  }
  const num=v=>{const m=String(v||"").match(/(\d+)$/);return m?Number(m[1]):Number.MAX_SAFE_INTEGER};
  seleccionadas.sort((a,b)=>num(a.numero)-num(b.numero)||String(a.numero||"").localeCompare(String(b.numero||""),"es",{numeric:true}));
  let facturadas=0,bloqueadas=0,errores=0;const creadas=[];
  NOC.App.showProgress("Facturando proformas…",`0 de ${seleccionadas.length}`);
  for(let i=0;i<seleccionadas.length;i++){
    const p=seleccionadas[i];NOC.App.updateProgress("Facturando proformas…",`${i+1} de ${seleccionadas.length} · ${p.numero||""}`);
    if(String(p.estado||"").trim().toLowerCase()!=="enviada"){bloqueadas++;continue}
    try{
      const data=await NOC.API.rpc("facturar_proforma_atomica_v406",{p_proforma_id:p.id,p_fecha_factura:(p.fecha||NOC.App.today())});
      const numero=Array.isArray(data)?data[0]?.numero_factura:data?.numero_factura;
      facturadas++;creadas.push(`${p.numero} → ${numero||"Factura creada"}`);
    }catch(e){const msg=String(e?.message||e||"");if(/cancelad|facturada|estado enviada/i.test(msg))bloqueadas++;else{console.error(e);errores++}}
  }
  selectedIds.clear();pfCache.clear();NOC.App.hideProgress();await render();
  let mensaje=`Facturadas: ${facturadas}.`;if(bloqueadas)mensaje+=` Omitidas: ${bloqueadas} por no estar Enviadas.`;if(errores)mensaje+=` Errores: ${errores}.`;if(creadas.length)mensaje+=` Orden aplicado: ${creadas.join(" · ")}.`;
  NOC.App.alertMessage("Facturación masiva finalizada",mensaje,errores?"error":"success");
}
 async function ver(id){
  const {data:p,error}=await NOC.API.db().from("proformas").select("*, clientes(*)").eq("id",id).single();
  if(error)throw error;
  const ls=await NOC.API.pages(()=>NOC.API.db().from("lineas_proforma").select("*").eq("proforma_id",id).order("orden").order("id"));const e2=null;
  if(e2)throw e2;
  const config=await NOC.Documentos.getConfig();
  const html=NOC.Documentos.render({tipo:"PROFORMA",doc:p,lineas:ls||[],config});
  NOC.App.modal(`<div class="modal-head"><strong>Proforma ${NOC.App.esc(p.numero)} · ${NOC.App.esc(p.cliente_nombre_tienda||p.clientes?.nombre_tienda||"")}</strong><div style="display:flex;gap:8px;align-items:center"><button class="btn" onclick="NOC.Documentos.imprimirActual()">Imprimir / Guardar PDF</button><button class="icon-btn" onclick="NOC.App.closeModal()">×</button></div></div><div class="modal-body">${html}</div>`,false,"document-modal");
}
 return{render,toggleYear,clearYears,toggleFilterValue,openEditor,addLine,removeLine,patchLine,openTallaje,cerrarTallaje,cargarTallajeRapido,changeTalla,usarTallajeManual,aplicarTallaje,save,toggle,openStatus,openBulkStatus,recuperarCancelada,setStatus,applyBulkStatus,facturar,facturarSeleccionadas,ver,refreshModern,clearModernFilters,toggleAllVisible,updateBulkBar,deleteSelected,selectedFromScreen,setSort,searchModern,openLinkedInvoice,selectByStatus,pdfSeleccionadas}
})();