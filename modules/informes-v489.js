window.NOC=window.NOC||{};
NOC.Informes=(()=>{
  let currentRows=[];
  let currentCriteria=null;
  let currentReport=localStorage.getItem("noc_current_report")||"comercial";
  let articuloCatalogo=[];

  function isoToday(){return NOC.FechaMadrid.today()}
  function firstOfMonth(){return NOC.FechaMadrid.today().slice(0,7)+"-01"}
  function dateEs(iso){
    if(!iso)return"";
    const [y,m,d]=String(iso).split("-");
    return `${d}/${m}/${y}`;
  }
  function csvCell(v){
    const s=String(v??"");
    return /[;"\r\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;
  }
  function downloadBlob(name,data,type){
    const blob=new Blob([data],{type});
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");
    a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1200);
  }
  function totals(rows){
    return rows.reduce((a,r)=>{
      a.base+=Number(r.base_imponible||0);
      a.iva+=Number(r.iva||0);
      a.re+=Number(r.recargo||0);
      a.total+=Number(r.total||0);
      return a;
    },{base:0,iva:0,re:0,total:0});
  }

  function normalizarBusqueda(v){
    return String(v||"")
      .normalize("NFD").replace(/[\u0300-\u036f]/g,"")
      .replace(/\s+/g," ")
      .trim()
      .toLocaleLowerCase("es");
  }

  function asegurarEstiloSelectoresBuscables(){
    if(document.getElementById("nocSearchSelectStyle"))return;
    const style=document.createElement("style");
    style.id="nocSearchSelectStyle";
    style.textContent=`
      .noc-search-select{position:relative;width:100%}
      .noc-search-select-native{position:absolute!important;opacity:0!important;pointer-events:none!important;width:1px!important;height:1px!important;overflow:hidden!important}
      .noc-search-select-trigger{
        width:100%;min-height:42px;display:flex;align-items:center;justify-content:space-between;gap:10px;
        padding:9px 12px;border:1px solid #dfe1e2;border-radius:10px;background:#fff;color:#171717;
        font:inherit;font-size:13px;text-align:left;cursor:pointer;transition:border-color .16s ease,box-shadow .16s ease,background .16s ease
      }
      .noc-search-select-trigger:hover{border-color:#b9babb;background:#fff}
      .noc-search-select-trigger:focus-visible{outline:none;border-color:#111;box-shadow:0 0 0 2px rgba(0,0,0,.08)}
      .noc-search-select-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .noc-search-select-chevron{flex:0 0 auto;font-size:11px;color:#777;transition:transform .16s ease}
      .noc-search-select.open .noc-search-select-chevron{transform:rotate(180deg)}
      .noc-search-select-panel{
        position:absolute;z-index:1200;top:calc(100% + 5px);left:0;right:0;
        border:1px solid #d8d9d7;border-radius:12px;background:#fff;
        box-shadow:0 16px 38px rgba(0,0,0,.14);overflow:hidden
      }
      .noc-search-select-search-wrap{padding:9px;border-bottom:1px solid #ecece9;background:#fafaf8}
      .noc-search-select-search{
        width:100%;min-height:39px;padding:8px 10px;border:1px solid #d8d9d7;border-radius:8px;
        background:#fff;color:#111;font:inherit;font-size:13px
      }
      .noc-search-select-search:focus{outline:none;border-color:#111;box-shadow:0 0 0 2px rgba(0,0,0,.06)}
      .noc-search-select-options{max-height:250px;overflow:auto;padding:5px}
      .noc-search-select-option{
        width:100%;display:block;padding:9px 10px;border:0;border-radius:8px;background:transparent;
        color:#1b1b1b;font:inherit;font-size:13px;text-align:left;cursor:pointer
      }
      .noc-search-select-option:hover,.noc-search-select-option.active{background:#111;color:#fff}
      .noc-search-select-empty{padding:16px 10px;text-align:center;color:#7b7c77;font-size:12px}
      @media(max-width:700px){
        .noc-search-select-trigger{min-height:46px}
        .noc-search-select-panel{position:fixed;left:12px;right:12px;top:auto;bottom:12px;border-radius:16px;max-height:72vh}
        .noc-search-select-search-wrap{padding:12px}
        .noc-search-select-search{min-height:46px;font-size:16px}
        .noc-search-select-options{max-height:52vh;padding:7px}
        .noc-search-select-option{min-height:44px;padding:11px 12px;font-size:14px}
      }
    `;
    document.head.appendChild(style);
  }

  function cerrarSelectoresBuscables(except=null){
    document.querySelectorAll(".noc-search-select.open").forEach(w=>{
      if(w===except)return;
      w.classList.remove("open");
      w.querySelector(".noc-search-select-panel")?.remove();
    });
  }

  function etiquetaSelect(sel){
    const opt=sel.options[sel.selectedIndex];
    return opt?.textContent||sel.options[0]?.textContent||"Seleccionar…";
  }

  function sincronizarSelectorBuscable(id){
    const sel=document.getElementById(id);
    const wrap=sel?.closest(".noc-search-select");
    if(!sel||!wrap)return;
    const label=wrap.querySelector(".noc-search-select-label");
    if(label)label.textContent=etiquetaSelect(sel);
  }

  function sincronizarSelectoresBuscables(){
    document.querySelectorAll("select.noc-search-select-native").forEach(sel=>sincronizarSelectorBuscable(sel.id));
  }

  function abrirSelectorBuscable(id){
    const sel=document.getElementById(id);
    const wrap=sel?.closest(".noc-search-select");
    if(!sel||!wrap)return;
    if(wrap.classList.contains("open")){cerrarSelectoresBuscables();return}
    cerrarSelectoresBuscables(wrap);
    wrap.classList.add("open");

    const panel=document.createElement("div");
    panel.className="noc-search-select-panel";
    panel.innerHTML=`
      <div class="noc-search-select-search-wrap">
        <input class="noc-search-select-search" type="search" placeholder="Escribe para filtrar…" autocomplete="off">
      </div>
      <div class="noc-search-select-options"></div>`;
    wrap.appendChild(panel);

    const input=panel.querySelector(".noc-search-select-search");
    const box=panel.querySelector(".noc-search-select-options");

    const pintar=()=>{
      const q=normalizarBusqueda(input.value);
      const opts=[...sel.options].filter(o=>!q||normalizarBusqueda(o.textContent).includes(q));
      box.innerHTML=opts.length?opts.map(o=>`
        <button type="button" class="noc-search-select-option ${String(o.value)===String(sel.value)?"active":""}"
          data-value="${NOC.App.esc(o.value)}">${NOC.App.esc(o.textContent)}</button>`).join("")
        :`<div class="noc-search-select-empty">No hay resultados para “${NOC.App.esc(input.value)}”.</div>`;
      box.querySelectorAll(".noc-search-select-option").forEach(btn=>btn.addEventListener("click",()=>{
        sel.value=btn.dataset.value;
        sel.dispatchEvent(new Event("change",{bubbles:true}));
        sincronizarSelectorBuscable(id);
        cerrarSelectoresBuscables();
      }));
    };
    input.addEventListener("input",pintar);
    pintar();
    requestAnimationFrame(()=>input.focus());
  }

  function convertirSelectBuscable(id){
    asegurarEstiloSelectoresBuscables();
    const sel=document.getElementById(id);
    if(!sel||sel.classList.contains("noc-search-select-native"))return;
    const wrap=document.createElement("div");
    wrap.className="noc-search-select";
    sel.parentNode.insertBefore(wrap,sel);
    wrap.appendChild(sel);
    sel.classList.add("noc-search-select-native");

    const trigger=document.createElement("button");
    trigger.type="button";
    trigger.className="noc-search-select-trigger";
    trigger.innerHTML=`<span class="noc-search-select-label"></span><span class="noc-search-select-chevron">▼</span>`;
    trigger.addEventListener("click",()=>abrirSelectorBuscable(id));
    wrap.appendChild(trigger);
    sincronizarSelectorBuscable(id);
  }

  function prepararSelectoresBuscables(ids){
    (ids||[]).forEach(convertirSelectBuscable);
  }

  if(!window._nocSearchSelectOutsideBound){
    window._nocSearchSelectOutsideBound=true;
    document.addEventListener("click",e=>{
      if(!e.target.closest(".noc-search-select"))cerrarSelectoresBuscables();
      const menu=document.getElementById("artOrigenMenu");if(menu&&!menu.contains(e.target))menu.open=false;
    });
    document.addEventListener("keydown",e=>{if(e.key==="Escape"){cerrarSelectoresBuscables();const menu=document.getElementById("artOrigenMenu");if(menu?.open){menu.open=false;menu.querySelector("summary")?.focus();}}});
  }

  const REPORT_STATE_KEY="noc_informes_state_v4110";

  function capturarFiltrosInforme(){
    const out={};
    document.querySelectorAll("#reportFilters input,#reportFilters select,#reportFilters textarea").forEach(el=>{
      if(!el.id)return;
      out[el.id]=el.type==="checkbox"?Boolean(el.checked):el.value;
    });
    return out;
  }

  function aplicarFiltrosInforme(filters){
    Object.entries(filters||{}).forEach(([id,v])=>{
      const el=document.getElementById(id);
      if(!el)return;
      if(el.type==="checkbox")el.checked=Boolean(v);
      else el.value=v??"";
    });
  }

  function guardarEstadoInforme(){
    if(!currentCriteria||!Array.isArray(currentRows))return;
    try{
      sessionStorage.setItem(REPORT_STATE_KEY,JSON.stringify({
        report:currentReport,
        rows:currentRows,
        criteria:currentCriteria,
        filters:capturarFiltrosInforme(),
        scrollY:window.scrollY||0,
        savedAt:Date.now()
      }));
    }catch(e){console.warn("No se pudo guardar el estado del informe",e)}
  }

  function borrarEstadoInforme(){
    try{sessionStorage.removeItem(REPORT_STATE_KEY)}catch(_){}
  }

  function dibujarResultadoGuardado(){
    const r=currentCriteria?.report;
    if(r==="comercial")return drawCommercialResult();
    if(r==="ventas")return drawVentasResult();
    if(r==="proformas")return drawProformasResult();
    if(r==="clientes_historial")return drawClientesHistorialResult();
    if(r==="clientes")return drawClientesResult();
    if(r==="clientes_inactivos")return drawClientesInactivosResult();
    if(r==="articulos")return drawArticulosResult();
    if(r==="articulos_detalle")return drawArticulosDetalleResult();
    if(r==="fiscal3000")return drawFiscal3000Result();
  }

  function restaurarEstadoInforme(){
    try{
      const raw=sessionStorage.getItem(REPORT_STATE_KEY);
      if(!raw)return false;
      const s=JSON.parse(raw);
      if(!s||s.report!==currentReport||!s.criteria||!Array.isArray(s.rows))return false;
      currentRows=s.rows;
      currentCriteria=s.criteria;
      aplicarFiltrosInforme(s.filters);
      sincronizarSelectoresBuscables();
      if(currentReport==="ventas")actualizarOrigenesVentas(false);
      if(currentReport==="articulos")actualizarOrigenesArticulos();
      dibujarResultadoGuardado();
      requestAnimationFrame(()=>window.scrollTo({top:Number(s.scrollY||0),behavior:"auto"}));
      return true;
    }catch(e){
      console.warn("No se pudo restaurar el informe",e);
      return false;
    }
  }

  async function render(){
    const clientes=await NOC.API.list("clientes",{select:"comercial"});
    const comerciales=[...new Set(
      clientes.map(c=>String(c.comercial||"").trim()).filter(Boolean)
    )].sort((a,b)=>a.localeCompare(b,"es",{sensitivity:"base"}));

    document.getElementById("viewContainer").innerHTML=`
      <div class="grid noc-view noc-view-informes">
        <div class="card col-12">
          <div class="report-tabs">
            <button class="btn ${currentReport==="dashboard"?"btn-primary":""}" onclick="NOC.Informes.cambiarInforme('dashboard')">Dashboard</button>
            <button class="btn ${currentReport==="comercial"?"btn-primary":""}" onclick="NOC.Informes.cambiarInforme('comercial')">Por comercial</button>
            <button class="btn ${currentReport==="ventas"?"btn-primary":""}" onclick="NOC.Informes.cambiarInforme('ventas')">Ventas</button>
            <button class="btn ${currentReport==="proformas"?"btn-primary":""}" onclick="NOC.Informes.cambiarInforme('proformas')">Proformas</button>
            <button class="btn ${currentReport==="clientes_historial"?"btn-primary":""}" onclick="NOC.Informes.cambiarInforme('clientes_historial')">Clientes</button>
            <button class="btn ${currentReport==="clientes"?"btn-primary":""}" onclick="NOC.Informes.cambiarInforme('clientes')">Inactividad de clientes</button>
            <button class="btn ${currentReport==="articulos"?"btn-primary":""}" onclick="NOC.Informes.cambiarInforme('articulos')">Artículos</button>
            <button class="btn ${currentReport==="fiscal3000"?"btn-primary":""}" onclick="NOC.Informes.cambiarInforme('fiscal3000')">Puntos de venta +3.000 €</button>
          </div>
          <div id="reportFilters"></div>
        </div>
        <div id="reportResult" class="card col-12" style="display:none"></div>
      </div>`;

    if(currentReport==="dashboard"){
      document.getElementById("reportResult").style.display="none";
      await NOC.Dashboard.renderReport("reportFilters");
    }else if(currentReport==="ventas")drawVentasFilters();
    else if(currentReport==="proformas")await drawProformasFilters();
    else if(currentReport==="clientes_historial")await drawClientesHistorialFilters();
    else if(currentReport==="clientes")await drawClientesFilters();
    else if(currentReport==="articulos")await drawArticulosFilters();
    else if(currentReport==="fiscal3000")await drawFiscal3000Filters();
    else drawCommercialFilters(comerciales);

    if(currentReport!=="dashboard")restaurarEstadoInforme();
  }

  async function cambiarInforme(tipo){
    currentReport=tipo;
    localStorage.setItem("noc_current_report",tipo);
    currentRows=[];
    currentCriteria=null;
    borrarEstadoInforme();
    await render();
  }

  function drawCommercialFilters(comerciales){
    asegurarEstiloCierres();
    document.getElementById("reportFilters").innerHTML=`
      <h2>Informe por comercial</h2>
      <p class="muted">Selecciona comercial, tipo de documento y periodo. Las fechas de inicio y fin están incluidas.</p>
      <form id="reportCommercialForm" class="form-grid" onsubmit="event.preventDefault();NOC.Informes.generarComercial()">
        <div class="field f3">
          <label>Comercial</label>
          <select id="repComercial" required>
            <option value="">Seleccionar…</option>
            ${comerciales.map(c=>`<option value="${NOC.App.esc(c)}">${NOC.App.esc(c)}</option>`).join("")}
          </select>
        </div>
        <div class="field f3">
          <label>Tipo</label>
          <select id="repTipo" required>
            <option value="facturado">Facturado</option>
            <option value="proformado">Proformado</option>
          </select>
        </div>
        <div class="field f3">
          <label>Fecha inicio</label>
          <input id="repDesde" type="date" required value="${firstOfMonth()}">
        </div>
        <div class="field f3">
          <label>Fecha fin</label>
          <input id="repHasta" type="date" required value="${isoToday()}">
        </div>
        <div class="field f3 noc-switch-field">
          <label class="noc-switch-label" for="repIgnorarCierre">
            <span class="noc-switch-copy">
              <strong>Ignorar fecha de cierre</strong>
              <small>Mostrar el periodo completo</small>
            </span>
            <span class="noc-switch">
              <input id="repIgnorarCierre" type="checkbox">
              <span class="noc-switch-track"><span class="noc-switch-knob"></span></span>
            </span>
          </label>
        </div>
        <div class="f12 noc-report-actions">
          <button type="button" class="noc-secondary-action" onclick="NOC.Informes.abrirCierresComerciales()">
            <span class="noc-secondary-action-icon">↗</span>
            <span>Control de registros comerciales</span>
          </button>
          <button class="btn btn-primary noc-generate-report" type="submit">Generar informe</button>
        </div>
      </form>`;
    prepararSelectoresBuscables(["repComercial","repTipo"]);
  }

  function drawVentasFilters(){
    document.getElementById("reportFilters").innerHTML=`
      <h2>Informe de ventas</h2>
      <p class="muted">Informe comercial: filtra por fecha de operación o expedición. No cambia los informes fiscales ni las fechas guardadas.</p>
      <form id="reportSalesForm" class="form-grid" onsubmit="event.preventDefault();NOC.Informes.generarVentas()">
        <div class="field f3">
          <label>Tipo de venta</label>
          <select id="ventasTipo" required onchange="NOC.Informes.actualizarOrigenesVentas(true)">
            <option value="mayorista">Mayorista</option>
            <option value="particulares">Particulares</option>
            <option value="todas">Todas</option>
          </select>
        </div>
        <div class="field f6"><label>Origen de venta (selección acumulable)</label><input type="hidden" id="ventasOrigen" value="todos"><div id="ventasOrigenBotones" role="group" aria-label="Origen de venta" style="display:flex;flex-wrap:wrap;gap:6px"></div></div>
        <div class="field f3"><label>Fecha para el informe</label><select id="ventasFecha"><option value="operacion">Fecha operación (proforma)</option><option value="expedicion">Fecha expedición (factura)</option></select></div>
        <div class="field f3"><label>Fecha inicio</label><input id="ventasDesde" type="date" required value="${firstOfMonth()}"></div>
        <div class="field f3"><label>Fecha fin</label><input id="ventasHasta" type="date" required value="${isoToday()}"></div>
        <div class="f3 toolbar" style="align-items:end"><div></div><button class="btn btn-primary" type="submit">Generar informe</button></div>
      </form>`;
    actualizarOrigenesVentas(true);
  }




  let cliCatalog=[];
  async function cliPages(table,select){
    const rows=[];for(let i=0;;i+=500){const {data,error}=await NOC.API.db().from(table).select(select).order('id',{ascending:true}).range(i,i+499);if(error)throw error;rows.push(...(data||[]));if((data||[]).length<500)return rows;}
  }
  async function drawClientesHistorialFilters(){
    const box=document.getElementById('reportFilters');
    try{cliCatalog=await cliPages('clientes','id,nombre_tienda,nombre,apellidos');}catch(e){box.textContent='Error al cargar clientes: '+e.message;return;}
    cliCatalog.sort((a,b)=>cliName(a).localeCompare(cliName(b),'es'));
    const y=Number(isoToday().slice(0,4));
    box.innerHTML=`<h2>Informe de clientes</h2><p class="muted">Análisis comercial · facturación neta y pedidos por separado.</p><form class="form-grid" onsubmit="event.preventDefault();NOC.Informes.generarClientesHistorial()">
    <div class="field f2"><label>Ejercicio</label><select id="cliYear" onchange="NOC.Informes.cliPeriod()">${Array.from({length:Math.max(1,y-2023)},(_,i)=>`<option>${y-i}</option>`).join('')}<option value="custom">Personalizado</option></select></div>
    <div class="field f2"><label>Periodo</label><select id="cliQuarter" onchange="NOC.Informes.cliPeriod()"><option value="0">Año completo</option>${[1,2,3,4].map(q=>`<option value="${q}">${q}º trimestre</option>`).join('')}</select></div>
    <div class="field f2"><label>Desde</label><input id="cliHistDesde" type="date" required value="${y}-01-01"></div><div class="field f2"><label>Hasta</label><input id="cliHistHasta" type="date" required value="${isoToday()}"></div>
    <div class="field f2"><label>Tipo de cliente</label><select id="cliType" onchange="NOC.Informes.cliChoices()"><option value="all">Todos</option><option value="may">Mayoristas</option><option value="part">Particulares</option></select></div>
    <div class="field f2"><label>Selección</label><select id="cliMode" onchange="NOC.Informes.cliChoices()"><option value="all">Todos los clientes</option><option value="pick">Elegir uno o varios</option></select></div>
    <div class="field f12" id="cliPick" style="display:none"><label>Clientes</label><details id="cliDropdown"><summary id="cliCount" style="cursor:pointer;padding:10px;border:1px solid #ddd;border-radius:8px">Seleccionar clientes</summary><input id="cliSearch" placeholder="Buscar tienda…" oninput="NOC.Informes.cliSearch()"><div class="toolbar"><button type="button" class="btn" onclick="NOC.Informes.cliMark(true)">Marcar visibles</button><button type="button" class="btn" onclick="NOC.Informes.cliMark(false)">Limpiar</button></div><div id="cliOptions" style="max-height:220px;overflow:auto;border:1px solid #ddd;border-radius:8px;padding:8px" onchange="NOC.Informes.cliCount()"></div></details><div id="cliSelected" style="font-size:12px;color:#666"></div></div>
    <div class="f12 noc-report-actions"><button class="btn btn-primary noc-generate-report" type="submit">Generar informe</button></div></form>`;
    cliChoices();
  }
  function cliName(c){return c.nombre_tienda||[c.nombre,c.apellidos].filter(Boolean).join(' ')||'Sin nombre';}
  function cliEligible(c){const t=document.getElementById('cliType').value,p=normalizarBusqueda(c.nombre_tienda)==='particular';return t==='all'||(t==='part'?p:!p);}
  function cliChoices(){const pick=document.getElementById('cliPick');pick.style.display=document.getElementById('cliMode').value==='pick'?'':'none';document.getElementById('cliOptions').innerHTML=cliCatalog.filter(cliEligible).map(c=>`<label style="display:flex;justify-content:flex-start;align-items:center;gap:8px;padding:5px;min-height:0"><input style="width:16px!important;height:16px!important;min-height:0!important;flex:0 0 16px;margin:0;padding:0" type="checkbox" value="${NOC.App.esc(c.id)}">${NOC.App.esc(cliName(c))}</label>`).join('');cliSearch();cliCount();}
  function cliSearch(){const q=normalizarBusqueda(document.getElementById('cliSearch').value);document.querySelectorAll('#cliOptions label').forEach(l=>l.style.display=normalizarBusqueda(l.textContent).includes(q)?'flex':'none');}
  function cliCount(){const checked=[...document.querySelectorAll('#cliOptions input:checked')];document.getElementById('cliCount').textContent=checked.length?`${checked.length} clientes seleccionados`:'Seleccionar clientes';document.getElementById('cliSelected').textContent=checked.map(e=>e.parentElement.textContent.trim()).join(' · ');}
  function cliMark(on){document.querySelectorAll('#cliOptions input').forEach(e=>{if(!on||e.parentElement.style.display!=='none')e.checked=on;});cliCount();}
  function cliPeriod(){const y=Number(document.getElementById('cliYear').value),q=Number(document.getElementById('cliQuarter').value);if(!y)return;const m=q?(q-1)*3+1:1,end=q?q*3:12;const a=`${y}-${String(m).padStart(2,'0')}-01`,b=`${y}-${String(end).padStart(2,'0')}-${new Date(y,end,0).getDate()}`;document.getElementById('cliHistDesde').value=a;document.getElementById('cliHistHasta').value=a<=isoToday()&&b>isoToday()?isoToday():b;}
  function cliPrev(s){const [y,m,d]=s.split('-').map(Number);return `${y-1}-${String(m).padStart(2,'0')}-${String(Math.min(d,new Date(y-1,m,0).getDate())).padStart(2,'0')}`;}
  async function generarClientesHistorial(){
    const desde=document.getElementById('cliHistDesde').value,hasta=document.getElementById('cliHistHasta').value;
    const picked=document.getElementById('cliMode').value==='pick',ids=new Set([...document.querySelectorAll('#cliOptions input:checked')].map(e=>e.value));
    const clients=cliCatalog.filter(c=>cliEligible(c)&&(!picked||ids.has(String(c.id))));
    if(!desde||!hasta||desde>hasta||!clients.length)return NOC.App.alertMessage('Filtros incorrectos','Selecciona clientes y un periodo válido.','error');
    NOC.App.showProgress('Generando informe…','Analizando clientes y documentos');
    try{
      const [fs,ps,ls,pl,arts]=await Promise.all([cliPages('facturas','id,numero,fecha,fecha_operacion,cliente_id,proforma_id,base_imponible'),cliPages('proformas','id,numero,fecha,cliente_id,estado,base_imponible'),cliPages('lineas_factura','id,factura_id,articulo_id,descripcion,cantidad,precio_unitario,descuento,es_envio,tipo_articulo_web'),cliPages('lineas_proforma','id,proforma_id,articulo_id,descripcion,cantidad,precio_unitario,descuento,es_envio'),cliPages('articulos','id,nombre_producto,tipo_articulo,anio,mes')]);
      const prevD=cliPrev(desde),prevH=cliPrev(hasta),inRange=(d,a,b)=>d>=a&&d<=b,linked=new Set(fs.map(f=>f.proforma_id).filter(Boolean)),catalog=new Map(arts.map(a=>[String(a.id),a]));
      const groups=(arr,key)=>{const m=new Map();for(const x of arr){const k=x[key];if(!m.has(k))m.set(k,[]);m.get(k).push(x);}return m;};
      const fm=groups(fs,'cliente_id'),pm=groups(ps,'cliente_id'),lm=groups(ls,'factura_id'),plm=groups(pl,'proforma_id');
      const sum=a=>a.reduce((s,x)=>s+Number(x.base_imponible||0),0),fd=f=>f.fecha_operacion||f.fecha;
      currentRows=clients.map(c=>{
        const history=(fm.get(c.id)||[]).filter(f=>fd(f)<=hasta),allP=(pm.get(c.id)||[]).filter(p=>normalizarBusqueda(p.estado)!=='cancelada');
        const f=history.filter(x=>inRange(fd(x),desde,hasta)),p=allP.filter(x=>inRange(x.fecha,desde,hasta)),prev=history.filter(x=>inRange(fd(x),prevD,prevH));
        const purchases=history.filter(x=>Number(x.base_imponible)>0).map(fd).sort(),prior=prev.some(x=>Number(x.base_imponible)>0),active=f.some(x=>Number(x.base_imponible)>0),models=new Map(),monthly={};let units=0,ordered=0,unknown=0,ropa=0,complementos=0;
        const bucket=d=>monthly[d.slice(0,7)]??=( {base:0,previous:0,invoices:0,orders:0,orderBase:0,units:0,ordered:0,ropa:0,complementos:0,pending:0} );
        const pendingP=p.filter(x=>!linked.has(x.id)&&normalizarBusqueda(x.estado)!=='facturada');
        const pendingIds=new Set(pendingP.map(x=>x.id)),unknownDocs=new Set();
        function model(l){const cat=NOC.ArticleMetrics.classify(l,catalog),a=catalog.get(String(l.articulo_id));if(!l.articulo_id&&!l.tipo_articulo_web&&!cat)return null;const name=modeloArticulo(a?.nombre_producto||l.descripcion||'Sin descripción'),key=a?.id||normalizarBusqueda(name);if(!models.has(key))models.set(key,{name,cat:cat||'Sin identificar',launch:a?.anio&&a?.mes?`${a.anio}/${String(a.mes).padStart(2,'0')}`:'—',units:0,ordered:0,base:0,orders:new Set(),last:''});return models.get(key);}
        for(const x of p){const m=bucket(x.fecha);m.orders++;m.orderBase+=Number(x.base_imponible||0);if(pendingIds.has(x.id))m.pending+=Number(x.base_imponible||0);for(const l of plm.get(x.id)||[]){if(l.es_envio)continue;const q=NOC.ArticleMetrics.quantity(l);ordered+=q;m.ordered+=q;const z=model(l);if(z){z.ordered+=q;z.orders.add(x.id);if(x.fecha>z.last)z.last=x.fecha;}}}
        for(const x of f){const m=bucket(fd(x));m.base+=Number(x.base_imponible||0);m.invoices++;for(const l of lm.get(x.id)||[]){if(l.es_envio)continue;const z=model(l);if(!z){unknown++;unknownDocs.add(x.numero);continue;}const q=NOC.ArticleMetrics.quantity(l);units+=q;m.units+=q;if(z.cat==='ropa'){ropa+=q;m.ropa+=q;}if(z.cat==='complementos'){complementos+=q;m.complementos+=q;}z.units+=q;z.base+=q*Math.abs(Number(l.precio_unitario||0))*(1-Number(l.descuento||0)/100);}}
        for(const x of prev){const d=fd(x),year=Number(d.slice(0,4))+1;bucket(`${year}${d.slice(4)}`).previous+=Number(x.base_imponible||0);}
        const base=sum(f),previous=sum(prev),first=purchases[0]||'',last=purchases.at(-1)||'';
        return {id:c.id,name:cliName(c),base,previous,variation:previous>0?(base-previous)/previous*100:null, invoices:f.length,orders:p.length,orderBase:sum(p),pending:sum(p.filter(x=>!linked.has(x.id)&&normalizarBusqueda(x.estado)!=='facturada')),units,ordered,unknown,ropa,complementos,models:[...models.values()].filter(z=>z.units!==0).length,first,last,lastOrder:allP.filter(x=>x.fecha<=hasta).map(x=>x.fecha).sort().at(-1)||'',unknownDocs:[...unknownDocs],difference:sum(p.filter(x=>linked.has(x.id)))-base,active,status:active?(first>=desde?'Nuevo':'Repite'):prior?'Sin compra en periodo':'Sin actividad',monthly, favorites:[...models.values()].sort((a,b)=>b.units-a.units),docs:clients.length===1?[...f.map(x=>({...x,fecha:fd(x),tipo:'Factura'})),...p.map(x=>({...x,tipo:'Proforma'}))]:[]};
      }).sort((a,b)=>b.base-a.base);
      currentCriteria={report:'clientes_historial',modern:true,desde,hasta,prevD,prevH,orden:'base',dir:'desc',period:'month',metric:'base',sections:['summary','evolution','compare','models']};drawClientesHistorialResult();
    }catch(e){NOC.App.alertMessage('Error al generar informe',e.message||String(e),'error');}finally{NOC.App.hideProgress();}
  }
  const cliCols=[['name','Cliente'],['base','Facturado neto'],['previous','Periodo anterior'],['variation','Variación %'],['invoices','Facturas'],['orders','Proformas'],['orderBase','Base proformas'],['pending','Pendiente'],['units','Uds. facturadas'],['ordered','Uds. pedidas'],['models','Modelos'],['last','Última compra'],['status','Actividad']];
  function cliFormat(r,k){const v=r[k];if(['base','previous','orderBase','pending'].includes(k))return NOC.App.money(v);if(k==='variation')return v==null?'—':v.toFixed(1)+'%';if(k==='last')return dateEs(v)||'—';return String(v??'—');}
  function ordenarClientesHistorial(k){if(!cliCols.some(x=>x[0]===k))return;const c=currentCriteria;c.dir=c.orden===k&&c.dir==='desc'?'asc':'desc';c.orden=k;currentRows.sort((a,b)=>(c.dir==='asc'?1:-1)*(typeof a[k]==='number'&&typeof b[k]==='number'?a[k]-b[k]:String(a[k]??'').localeCompare(String(b[k]??''),'es',{numeric:true})));drawClientesHistorialResult();}
  const cliSections=[['summary','Resumen comercial'],['evolution','Evolución y gráficos'],['compare','Comparativa'],['models','Artículos'],['invoices','Facturas'],['orders','Proformas']];
  const cliMoney=v=>Number(v||0).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';
  const cliPct=(a,b)=>b>0?((a-b)/b*100).toLocaleString('es-ES',{maximumFractionDigits:1})+' %':'—';
  function cliView(key,value){currentCriteria[key]=value;drawClientesHistorialResult();}
  function cliSection(key,on){const s=new Set(currentCriteria.sections);on?s.add(key):s.delete(key);currentCriteria.sections=[...s];}
  function cliPeriods(){const c=currentCriteria,months={},keys=['base','previous','invoices','orders','orderBase','units','ordered','ropa','complementos','pending'];const blank=()=>Object.fromEntries(keys.map(k=>[k,0]));let d=c.desde.slice(0,7)+'-01';while(d<=c.hasta){months[d.slice(0,7)]=blank();const [y,m]=d.split('-').map(Number);d=`${y+(m===12?1:0)}-${String(m%12+1).padStart(2,'0')}-01`;}
    for(const r of currentRows)for(const [k,v] of Object.entries(r.monthly))if(months[k])for(const x of keys)months[k][x]+=v[x]||0;
    const out={};for(const [k,v] of Object.entries(months)){const label=c.period==='year'?k.slice(0,4):c.period==='quarter'?k.slice(0,4)+' T'+Math.ceil(Number(k.slice(5))/3):k;out[label]??=blank();for(const x of keys)out[label][x]+=v[x];}return Object.entries(out);}
  function cliContent(print=false){const c=currentCriteria,rows=currentRows,esc=NOC.App.esc,money=cliMoney,sum=k=>rows.reduce((s,r)=>s+Number(r[k]||0),0),one=rows.length===1,r=rows[0],show=k=>!print||c.sections.includes(k);
    const table=(headers,data)=>`<div class="table-wrap report-table-wrap"><table class="report-table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${data.map(row=>`<tr>${row.map(v=>`<td>${esc(String(v??'—'))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    const metrics=[['Facturación neta',money(sum('base'))],['Periodo anterior',money(sum('previous'))],['Variación',cliPct(sum('base'),sum('previous'))],['Diferencia',money(sum('base')-sum('previous'))],['Facturas',sum('invoices')],['Media por factura',money(sum('invoices')?sum('base')/sum('invoices'):0)],['Unidades facturadas',sum('units')],['Unidades pedidas',sum('ordered')],['Proformas · '+sum('orders'),money(sum('orderBase'))],['Pendiente de facturar',money(sum('pending'))]];
    if(one)metrics.push(['Modelos facturados',r.models],['Primera compra registrada',dateEs(r.first)||'—'],['Última compra facturada',dateEs(r.last)||'—'],['Último pedido',dateEs(r.lastOrder)||'—'],['Días desde último pedido',r.lastOrder?Math.round((Date.parse(c.hasta)-Date.parse(r.lastOrder))/86400000):'—']);else metrics.push(['Clientes con compra',rows.filter(x=>x.active).length],['Nuevos',rows.filter(x=>x.status==='Nuevo').length],['Recurrentes',rows.filter(x=>x.status==='Repite').length],['Sin compra frente al periodo anterior',rows.filter(x=>x.status==='Sin compra en periodo').length]);
    const periods=cliPeriods(),total={};for(const [,v] of periods)for(const k in v)total[k]=(total[k]||0)+v[k];const cells=(k,v)=>[k,money(v.base),money(v.previous),cliPct(v.base,v.previous),v.invoices,v.orders,v.ropa,v.complementos,v.units,v.ordered,money(v.orderBase),money(v.pending),v.invoices?money(v.base/v.invoices):'—'];
    const metric=c.metric||'base',max=Math.max(1,...periods.flatMap(([,v])=>[Math.abs(v[metric]),metric==='base'?Math.abs(v.previous):0]));const bar=(v,color)=>`<div style="height:9px;background:${color};width:${Math.abs(v)/max*100}%;border-radius:2px"></div>`;
    const graph=`<div style="display:grid;gap:5px;max-width:900px">${periods.map(([k,v])=>`<div style="display:grid;grid-template-columns:85px 1fr 100px;gap:8px;align-items:center"><span>${esc(k)}</span><div>${bar(v[metric],'#333')}${metric==='base'?bar(v.previous,'#aaa'):''}</div><span>${metric==='base'||metric==='orderBase'?money(v[metric]):v[metric]}</span></div>`).join('')}</div>`;
    let html='';if(show('summary'))html+=`<div class="article-report-metrics${print?'':' noc-client-metrics-compact'}">${metrics.map(([k,v])=>`<div class="dash-metric-card"><div class="dash-metric-label">${esc(k)}</div><div class="dash-metric-value">${esc(String(v))}</div></div>`).join('')}</div><p>Ropa: ${sum('ropa')} uds. · Complementos: ${sum('complementos')} uds. · Sin clasificar: ${sum('units')-sum('ropa')-sum('complementos')} uds.</p><p class="muted">Base imponible neta · Fecha de operación · Proformas no canceladas · Sin portes en unidades. Particular es una ficha técnica. ${sum('unknown')} líneas no identificadas: ${esc([...new Set(rows.flatMap(x=>x.unknownDocs))].join(', ')||'ninguna')}.</p>`;
    if(show('evolution'))html+=`<h3>Evolución comercial</h3>${print?'':`<div class="toolbar"><select onchange="NOC.Informes.cliView('period',this.value)">${[['month','Mensual'],['quarter','Trimestral'],['year','Anual']].map(([k,l])=>`<option value="${k}" ${c.period===k?'selected':''}>${l}</option>`).join('')}</select><select onchange="NOC.Informes.cliView('metric',this.value)">${[['base','Facturación'],['units','Unidades'],['invoices','Facturas'],['orderBase','Proformas']].map(([k,l])=>`<option value="${k}" ${metric===k?'selected':''}>${l}</option>`).join('')}</select></div>`}${table(['Periodo','Facturado','Anterior','Var. %','Facturas','Proformas','Ropa','Compl.','Uds. fact.','Uds. ped.','Base pedidos','Pendiente','Media fact.'],[...periods.map(([k,v])=>cells(k,v)),cells('TOTAL',total)])}<p>${metric==='base'?'Oscuro: actual · Gris: anterior':'Evolución del indicador seleccionado'} · Barras en magnitud absoluta; signo en cifra.</p>${graph}`;
    if(!one&&show('compare'))html+=`<h3>Comparativa de clientes</h3>${table(cliCols.map(([k,l])=>print?l:`<span class="sortable-th" onclick="NOC.Informes.ordenarClientesHistorial('${k}')">${l}</span>`),rows.map(x=>cliCols.map(([k])=>['base','previous','orderBase','pending'].includes(k)?money(x[k]):cliFormat(x,k))))}`;
    if(one&&show('models')){const top=r.favorites.slice(0,10),maxU=Math.max(1,...top.map(x=>Math.abs(x.units)));html+=`<h3>Modelos comprados · Top 10</h3>${top.map(x=>`<div style="display:grid;grid-template-columns:minmax(150px,35%) 1fr 45px;gap:8px;align-items:center;margin:4px 0"><span>${esc(x.name)}</span><div style="background:#444;height:9px;width:${Math.abs(x.units)/maxU*100}%"></div><span>${x.units}</span></div>`).join('')}<h3>Detalle de artículos</h3>${table(['Modelo','Tipo','Lanzamiento','Uds. pedidas','Uds. fact.','Base líneas','Pedidos','Último pedido'],r.favorites.map(x=>[x.name,x.cat,x.launch,x.ordered,x.units,money(x.base),x.orders.size,dateEs(x.last)||'—']))}`;}
    if(one){for(const [key,type] of [['invoices','Factura'],['orders','Proforma']])if(show(key)){const docs=r.docs.filter(x=>x.tipo===type).sort((a,b)=>a.fecha.localeCompare(b.fecha));html+=`<h3>${type==='Factura'?'Facturas':'Proformas'}</h3>${table(['Número','Fecha operación','Estado','Base'],docs.map(x=>[x.numero,dateEs(x.fecha),x.estado||'—',money(x.base_imponible)]))}`;}}
    return html;
  }
  function drawClientesHistorialResult(){const box=document.getElementById('reportResult'),c=currentCriteria;if(!c.modern){box.style.display='none';return;}box.style.display='';box.innerHTML=`<div class="report-head"><div><div class="report-brand">NOC THE BRAND</div><h2>${currentRows.length===1?NOC.App.esc(currentRows[0].name):'Análisis comercial de clientes'}</h2><p class="muted">${dateEs(c.desde)} – ${dateEs(c.hasta)} · Comparación: ${dateEs(c.prevD)} – ${dateEs(c.prevH)}</p></div><div class="toolbar-right"><button class="btn" onclick="NOC.Informes.exportCsv()">Exportar CSV</button><button class="btn btn-primary" onclick="NOC.Informes.imprimir()">Imprimir / Guardar PDF</button></div></div><details style="margin:10px 0"><summary>Contenido del PDF</summary><div style="display:flex;flex-wrap:wrap;gap:12px">${cliSections.filter(([k])=>currentRows.length===1?k!=='compare':!['models','invoices','orders'].includes(k)).map(([k,l])=>`<label style="display:flex;align-items:center;gap:5px"><input type="checkbox" style="width:16px!important;height:16px!important;min-height:0!important" ${c.sections.includes(k)?'checked':''} onchange="NOC.Informes.cliSection('${k}',this.checked)">${l}</label>`).join('')}</div></details>${cliContent()}`;}

  const clienteColumnDefs={
    tienda:{label:"Tienda"},
    cliente:{label:"Cliente"},
    localidad:{label:"Localidad"},
    provincia:{label:"Provincia"},
    comercial:{label:"Comercial"},
    fiscal:{label:"Fiscal"},
    ultimaProforma:{label:"Última proforma"},
    fechaProforma:{label:"Fecha últ. proforma"},
    ultimaFactura:{label:"Última factura"}
  };

  function clienteValue(r,key){return r?.[key]??""}
  function clienteSortRows(rows,key,dir){
    return [...rows].sort((a,b)=>{
      const av=clienteValue(a,key),bv=clienteValue(b,key);
      const cmp=String(av??"").localeCompare(String(bv??""),"es",{numeric:true,sensitivity:"base"});
      return dir==="desc"?-cmp:cmp;
    });
  }
  function clienteCellHtml(r,key){
    const v=clienteValue(r,key);
    if(["fechaProforma","fechaFactura","ultimaActividad"].includes(key))return dateEs(v);
    return NOC.App.esc(v);
  }

  async function drawClientesFilters(){
    let clientes=[];
    try{clientes=await NOC.API.list("clientes",{order:"nombre_tienda",ascending:true})}catch(e){}
    const uniq=k=>[...new Set(clientes.map(c=>String(c[k]||"").trim()).filter(Boolean))]
      .sort((a,b)=>a.localeCompare(b,"es",{sensitivity:"base"}));
    const localidades=uniq("localidad_facturacion"),provincias=uniq("provincia_facturacion"),
          comerciales=uniq("comercial"),fiscales=uniq("tipo_fiscal");

    document.getElementById("reportFilters").innerHTML=`
      <h2>Inactividad de clientes</h2>
      <p class="muted">Consulta la cartera y localiza clientes según su última actividad. Las fechas Desde/Hasta son inclusivas.</p>
      <form id="reportClientesForm" class="form-grid" onsubmit="event.preventDefault();NOC.Informes.generarClientes()">
        <div class="field f3"><label>Buscar tienda / cliente</label><input id="cliRepTexto" placeholder="Nombre, tienda…"></div>
        <div class="field f3"><label>Zona</label><select id="cliRepZona"><option value="">Todas</option><option value="canarias">Canarias</option><option value="no_canarias">No Canarias</option></select></div>
        <div class="field f3"><label>Localidad</label><select id="cliRepLocalidad"><option value="">Todas</option>${localidades.map(x=>`<option>${NOC.App.esc(x)}</option>`).join("")}</select></div>
        <div class="field f3"><label>Provincia</label><select id="cliRepProvincia"><option value="">Todas</option>${provincias.map(x=>`<option>${NOC.App.esc(x)}</option>`).join("")}</select></div>

        <div class="field f3"><label>Comercial</label><select id="cliRepComercial"><option value="">Todos</option>${comerciales.map(x=>`<option>${NOC.App.esc(x)}</option>`).join("")}</select></div>
        <div class="field f3"><label>Tipo fiscal</label><select id="cliRepFiscal"><option value="">Todos</option>${fiscales.map(x=>`<option>${NOC.App.esc(x)}</option>`).join("")}</select></div>
        <div class="field f3"><label>Actividad</label><select id="cliRepActividad"><option value="">Todos</option><option value="con">Con proforma o factura</option><option value="sin">Sin actividad</option></select></div>
        <div class="field f3"><label>Última compra desde</label><input id="cliRepDesde" type="date"></div>
        <div class="field f3"><label>Última compra hasta</label><input id="cliRepHasta" type="date"></div>

        <div class="field f3">
          <label>Clientes sin comprar en los últimos</label>
          <div style="display:flex;gap:8px;align-items:center">
            <input id="cliRepMesesInactivo" type="number" min="1" step="1" value="6" style="max-width:90px">
            <span class="muted">meses</span>
          </div>
        </div>
        <div class="field f3" style="align-self:end">
          <button type="button" class="btn" onclick="NOC.Informes.generarClientesInactivos()">Ver clientes inactivos</button>
        </div>

        <div class="field f3"><label>Ordenar por</label><select id="cliRepOrden">${Object.entries(clienteColumnDefs).map(([k,v])=>`<option value="${k}" ${k==="ultimaActividad"?"selected":""}>${NOC.App.esc(v.label)}</option>`).join("")}</select></div>
        <div class="field f3"><label>Orden</label><select id="cliRepDir"><option value="desc">Más reciente / Z–A</option><option value="asc">Más antiguo / A–Z</option></select></div>
        <div class="f12 toolbar" style="margin-top:4px">
          <button type="button" class="btn" onclick="document.getElementById('reportClientesForm').reset();document.getElementById('reportResult').style.display='none'">Limpiar filtros</button>
          <button type="submit" class="btn btn-primary">Generar informe</button>
        </div>
      </form>`;
    prepararSelectoresBuscables(["cliRepLocalidad","cliRepProvincia","cliRepComercial"]);
  }

  function ultimoDocumento(rows){
    if(!rows?.length)return null;
    return [...rows].sort((a,b)=>{
      const fc=String(b.fecha||"").localeCompare(String(a.fecha||""));
      if(fc)return fc;
      return String(b.numero||"").localeCompare(String(a.numero||""),"es",{numeric:true});
    })[0];
  }


  function restarMesesISO(fechaISO,meses){
    const d=fechaISO?new Date(fechaISO+"T12:00:00"):new Date();
    const day=d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth()-Number(meses||0));
    d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));
    return d.toISOString().slice(0,10);
  }

  async function cargarFilasClientes(){
    const [clientes,proformas,facturas]=await Promise.all([
      NOC.API.list("clientes",{order:"nombre_tienda",ascending:true}),
      NOC.API.list("proformas",{select:"id,numero,fecha,cliente_id,estado"}),
      NOC.API.list("facturas",{select:"id,numero,fecha,fecha_operacion,cliente_id"})
    ]);

    const pMap=new Map(),fMap=new Map();
    for(const p of proformas){
      if(!p.cliente_id)continue;
      if(!pMap.has(p.cliente_id))pMap.set(p.cliente_id,[]);
      pMap.get(p.cliente_id).push(p);
    }
    for(const f of facturas){
      if(!f.cliente_id)continue;
      if(!fMap.has(f.cliente_id))fMap.set(f.cliente_id,[]);
      fMap.get(f.cliente_id).push({...f,fecha:f.fecha_operacion||f.fecha});
    }

    return clientes.map(c=>{
      const up=ultimoDocumento(pMap.get(c.id)||[]);
      const uf=ultimoDocumento(fMap.get(c.id)||[]);
      let ultima="",tipo="";
      if(up?.fecha||uf?.fecha){
        if(!uf?.fecha || (up?.fecha&&up.fecha>uf.fecha)){ultima=up.fecha;tipo="Proforma"}
        else if(!up?.fecha || uf.fecha>up.fecha){ultima=uf.fecha;tipo="Factura"}
        else{ultima=uf.fecha||up.fecha;tipo="Factura"}
      }
      return{
        tienda:c.nombre_tienda||"",
        cliente:[c.nombre,c.apellidos].filter(Boolean).join(" "),
        localidad:c.localidad_facturacion||"",
        provincia:c.provincia_facturacion||"",
        comercial:c.comercial||"",
        fiscal:c.tipo_fiscal||"",
        ultimaProforma:up?.numero||"",
        fechaProforma:up?.fecha||"",
        ultimaFactura:uf?.numero||"",
        fechaFactura:uf?.fecha||"",
        ultimaActividad:ultima,
        tipoActividad:tipo
      };
    });
  }

  async function generarClientesInactivos(){
    const meses=Math.max(1,Number(document.getElementById("cliRepMesesInactivo")?.value||6));
    const limite=restarMesesISO(NOC.FechaMadrid.today(),meses);

    NOC.App.showProgress("Generando informe…",`Clientes sin compras en ${meses} meses`);
    try{
      let rows=await cargarFilasClientes();
      rows=rows.filter(r=>!r.fechaProforma || r.fechaProforma<limite);
      rows=[...rows].sort((a,b)=>{
        if(!a.fechaProforma&&!b.fechaProforma)return String(a.tienda).localeCompare(String(b.tienda),"es");
        if(!a.fechaProforma)return -1;
        if(!b.fechaProforma)return 1;
        return String(a.fechaProforma).localeCompare(String(b.fechaProforma));
      });
      currentRows=rows;
      currentCriteria={report:"clientes_inactivos",meses,limite,orden:"fechaProforma",dir:"asc"};
      NOC.App.hideProgress();
      drawClientesInactivosResult();
    }catch(e){
      NOC.App.hideProgress();
      NOC.App.alertMessage("Error al generar informe",String(e?.message||e||"Error desconocido"),"error");
    }
  }

  function ordenarClientesInactivos(key){
    if(!currentCriteria||currentCriteria.report!=="clientes_inactivos")return;
    if(currentCriteria.orden===key)currentCriteria.dir=currentCriteria.dir==="asc"?"desc":"asc";
    else{currentCriteria.orden=key;currentCriteria.dir="asc"}

    currentRows=[...currentRows].sort((a,b)=>{
      let av=clienteValue(a,key),bv=clienteValue(b,key);
      if(key==="fechaProforma"){
        av=av||"";bv=bv||"";
      }
      const cmp=String(av??"").localeCompare(String(bv??""),"es",{numeric:true,sensitivity:"base"});
      return currentCriteria.dir==="desc"?-cmp:cmp;
    });
    drawClientesInactivosResult();
  }

  function drawClientesInactivosResult(){
    const box=document.getElementById("reportResult"),c=currentCriteria;
    const cols=["tienda","ultimaProforma","fechaProforma","ultimaFactura"];
    box.style.display="";
    box.innerHTML=`
      <div class="report-head">
        <div>
          <div class="report-brand">NOC THE BRAND</div>
          <h2 style="margin:2px 0 5px">Clientes sin compras en los últimos ${c.meses} meses</h2>
          <div class="muted">Sin pedido/proforma desde ${dateEs(c.limite)} · ${currentRows.length} cliente(s)</div>
        </div>
        <div class="toolbar-right">
          <button class="btn" onclick="NOC.Informes.exportCsv()">Exportar CSV</button>
          <button class="btn btn-primary" onclick="NOC.Informes.imprimir()">Imprimir / Guardar PDF</button>
        </div>
      </div>
      <div class="table-wrap report-table-wrap"><table class="report-table">
        <thead><tr>${cols.map(k=>{const a=c.orden===k;return `<th class="sortable-th ${a?"sort-active":""}" onclick="NOC.Informes.ordenarClientesInactivos('${k}')">${NOC.App.esc(clienteColumnDefs[k]?.label||k)} <span class="sort-mark">${a?(c.dir==="asc"?"↑":"↓"):"↕"}</span></th>`}).join("")}</tr></thead>
        <tbody>${currentRows.map(r=>`<tr>
          <td>${NOC.App.esc(r.tienda)}</td>
          <td>${NOC.App.esc(r.ultimaProforma)}</td>
          <td>${dateEs(r.fechaProforma)}</td>
          <td>${NOC.App.esc(r.ultimaFactura)}</td>
        </tr>`).join("")||`<tr><td colspan="4" class="empty">No hay clientes inactivos para ese periodo.</td></tr>`}</tbody>
      </table></div>`;
    guardarEstadoInforme();
    box.scrollIntoView({behavior:"smooth",block:"start"});
  }

  async function generarClientes(){
    const v=id=>document.getElementById(id)?.value||"";
    const texto=v("cliRepTexto").trim().toLocaleLowerCase("es");
    const zona=v("cliRepZona"),localidad=v("cliRepLocalidad"),provincia=v("cliRepProvincia"),
          comercial=v("cliRepComercial"),fiscal=v("cliRepFiscal"),actividad=v("cliRepActividad"),
          desde=v("cliRepDesde"),hasta=v("cliRepHasta"),orden=v("cliRepOrden")||"ultimaActividad",
          dir=v("cliRepDir")||"desc";
    if(desde&&hasta&&desde>hasta)return NOC.App.alertMessage("Periodo incorrecto","La fecha Desde no puede ser posterior a Hasta.","error");

    NOC.App.showProgress("Generando informe…","Clientes y última actividad");
    try{
      let rows=await cargarFilasClientes();

      rows=rows.filter(r=>{
        const hay=[r.tienda,r.cliente,r.localidad,r.provincia,r.comercial,r.fiscal].join(" ").toLocaleLowerCase("es");
        if(texto&&!hay.includes(texto))return false;
        if(zona==="canarias"&&String(r.fiscal).toLocaleLowerCase("es")!=="canarias")return false;
        if(zona==="no_canarias"&&String(r.fiscal).toLocaleLowerCase("es")==="canarias")return false;
        if(localidad&&r.localidad!==localidad)return false;
        if(provincia&&r.provincia!==provincia)return false;
        if(comercial&&r.comercial!==comercial)return false;
        if(fiscal&&r.fiscal!==fiscal)return false;
        if(actividad==="con"&&!r.ultimaActividad)return false;
        if(actividad==="sin"&&r.ultimaActividad)return false;
        if(desde&&(!r.ultimaActividad||r.ultimaActividad<desde))return false;
        if(hasta&&(!r.ultimaActividad||r.ultimaActividad>hasta))return false;
        return true;
      });

      currentRows=clienteSortRows(rows,orden,dir);
      currentCriteria={report:"clientes",texto,zona,localidad,provincia,comercial,fiscal,actividad,desde,hasta,orden,dir};
      NOC.App.hideProgress();
      drawClientesResult();
    }catch(e){
      NOC.App.hideProgress();
      NOC.App.alertMessage("Error al generar informe",String(e?.message||e||"Error desconocido"),"error");
    }
  }

  function ordenarClientesResultado(key){
    if(!currentCriteria||currentCriteria.report!=="clientes")return;
    if(currentCriteria.orden===key)currentCriteria.dir=currentCriteria.dir==="asc"?"desc":"asc";
    else{currentCriteria.orden=key;currentCriteria.dir="asc"}
    currentRows=clienteSortRows(currentRows,key,currentCriteria.dir);
    const o=document.getElementById("cliRepOrden"),d=document.getElementById("cliRepDir");
    if(o)o.value=key;if(d)d.value=currentCriteria.dir;
    drawClientesResult();
  }

  function drawClientesResult(){
    const box=document.getElementById("reportResult"),c=currentCriteria;
    const cols=Object.keys(clienteColumnDefs);
    const conActividad=currentRows.filter(r=>r.ultimaActividad).length;
    box.style.display="";
    box.innerHTML=`
      <div class="report-head">
        <div><div class="report-brand">NOC THE BRAND</div><h2 style="margin:2px 0 5px">Inactividad de clientes</h2>
        <div class="muted">${currentRows.length} cliente(s) · ${conActividad} con actividad</div></div>
        <div class="toolbar-right"><button class="btn" onclick="NOC.Informes.exportCsv()">Exportar CSV</button><button class="btn btn-primary" onclick="NOC.Informes.imprimir()">Imprimir / Guardar PDF</button></div>
      </div>
      <div class="table-wrap report-table-wrap"><table class="report-table">
        <thead><tr>${cols.map(k=>{const a=c.orden===k;return `<th class="sortable-th ${a?"sort-active":""}" onclick="NOC.Informes.ordenarClientesResultado('${k}')">${NOC.App.esc(clienteColumnDefs[k].label)} <span class="sort-mark">${a?(c.dir==="asc"?"↑":"↓"):"↕"}</span></th>`}).join("")}</tr></thead>
        <tbody>${currentRows.map(r=>`<tr>${cols.map(k=>`<td>${clienteCellHtml(r,k)}</td>`).join("")}</tr>`).join("")||`<tr><td colspan="${cols.length}" class="empty">No hay clientes que coincidan con los filtros.</td></tr>`}</tbody>
      </table></div>`;
    guardarEstadoInforme();
    box.scrollIntoView({behavior:"smooth",block:"start"});
  }

  const proformaColumnDefs={
    numero:{label:"Nº proforma"},
    fecha:{label:"Fecha"},
    tienda:{label:"Tienda"},
    comercial:{label:"Comercial"},
    estado:{label:"Estado"},
    pago:{label:"Forma de pago"},
    base:{label:"Base"},
    iva:{label:"IVA"},
    re:{label:"RE"},
    total:{label:"Total"},
    factura:{label:"Factura asociada"}
  };

  function proformaFactura(r){
    const f=r?.facturas;
    if(Array.isArray(f))return f[0]?.numero||"";
    return f?.numero||"";
  }
  function proformaValue(r,key){
    const c=r?.clientes||{};
    if(key==="numero")return r.numero||"";
    if(key==="fecha")return r.fecha||"";
    if(key==="tienda")return c.nombre_tienda||"";
    if(key==="comercial")return c.comercial||"";
    if(key==="estado")return r.estado||"";
    if(key==="pago")return r.forma_pago||"";
    if(key==="base")return Number(r.base_imponible||0);
    if(key==="iva")return Number(r.iva||0);
    if(key==="re")return Number(r.recargo||0);
    if(key==="total")return Number(r.total||0);
    if(key==="factura")return proformaFactura(r);
    return "";
  }
  function proformaCellHtml(r,key){
    const v=proformaValue(r,key);
    if(key==="fecha")return dateEs(v);
    if(["base","iva","re","total"].includes(key))return NOC.App.money(v);
    return NOC.App.esc(v);
  }
  function proformaSortRows(rows,key,dir){
    const numeric=["base","iva","re","total"].includes(key);
    return [...rows].sort((a,b)=>{
      const av=proformaValue(a,key),bv=proformaValue(b,key);
      let cmp=0;
      if(numeric)cmp=Number(av)-Number(bv);
      else cmp=String(av??"").localeCompare(String(bv??""),"es",{numeric:true,sensitivity:"base"});
      return dir==="desc"?-cmp:cmp;
    });
  }

  async function drawProformasFilters(){
    let clientes=[],docs=[];
    try{
      [clientes,docs]=await Promise.all([
        NOC.API.list("clientes",{select:"id,nombre_tienda",order:"nombre_tienda",ascending:true}),
        NOC.API.list("proformas",{select:"numero,forma_pago",order:"numero",ascending:true})
      ]);
    }catch(e){}
    const numeros=[...new Set((docs||[]).map(r=>String(r.numero||"").trim()).filter(Boolean))]
      .sort((a,b)=>a.localeCompare(b,"es",{numeric:true,sensitivity:"base"}));
    const pagos=[...new Set((docs||[]).map(r=>String(r.forma_pago||"").trim()).filter(Boolean))]
      .sort((a,b)=>a.localeCompare(b,"es",{sensitivity:"base"}));
    const colsDefault=["numero","fecha","tienda","estado","pago","base","iva","re","total","factura"];

    document.getElementById("reportFilters").innerHTML=`
      <h2>Informe avanzado de Proformas</h2>
      <p class="muted">Combina los filtros que necesites. Las fechas, numeraciones e importes Desde/Hasta son inclusivos.</p>
      <form id="reportProformasForm" class="form-grid" onsubmit="event.preventDefault();NOC.Informes.generarProformas()">
        <div class="field f3">
          <label>Tienda</label>
          <select id="profRepTienda">
            <option value="">Todas las tiendas</option>
            ${(clientes||[]).map(c=>`<option value="${NOC.App.esc(c.id)}">${NOC.App.esc(c.nombre_tienda||"Sin nombre")}</option>`).join("")}
          </select>
        </div>
        <div class="field f3"><label>Fecha desde</label><input id="profRepDesde" type="date"></div>
        <div class="field f3"><label>Fecha hasta</label><input id="profRepHasta" type="date"></div>
        <div class="field f3">
          <label>Estado</label>
          <select id="profRepEstado"><option value="">Todos</option><option>Enviada</option><option>Facturada</option><option>Cancelada</option></select>
        </div>

        <div class="field f3">
          <label>Nº proforma desde</label>
          <select id="profRepNumDesde"><option value="">Primera</option>${numeros.map(n=>`<option value="${NOC.App.esc(n)}">${NOC.App.esc(n)}</option>`).join("")}</select>
        </div>
        <div class="field f3">
          <label>Nº proforma hasta</label>
          <select id="profRepNumHasta"><option value="">Última</option>${numeros.map(n=>`<option value="${NOC.App.esc(n)}">${NOC.App.esc(n)}</option>`).join("")}</select>
        </div>
        <div class="field f3">
          <label>Forma de pago</label>
          <select id="profRepPago"><option value="">Todas</option>${pagos.map(p=>`<option value="${NOC.App.esc(p)}">${NOC.App.esc(p)}</option>`).join("")}</select>
        </div>
        <div class="field f3">
          <label>RE</label>
          <select id="profRepRE"><option value="">Con y sin RE</option><option value="con">Sólo con RE</option><option value="sin">Sólo sin RE</option></select>
        </div>

        <div class="field f3">
          <label>IVA</label>
          <select id="profRepIVA"><option value="">Con y sin IVA</option><option value="con">Sólo con IVA</option><option value="sin">Sólo sin IVA</option></select>
        </div>
        <div class="field f3"><label>Importe total mínimo</label><input id="profRepMin" type="number" step="0.01" placeholder="Sin mínimo"></div>
        <div class="field f3"><label>Importe total máximo</label><input id="profRepMax" type="number" step="0.01" placeholder="Sin máximo"></div>
        <div class="field f3">
          <label>Ordenar por</label>
          <select id="profRepOrden">${Object.entries(proformaColumnDefs).map(([k,d])=>`<option value="${k}" ${k==="fecha"?"selected":""}>${NOC.App.esc(d.label)}</option>`).join("")}</select>
        </div>
        <div class="field f3">
          <label>Orden</label>
          <select id="profRepDir"><option value="asc">Menor / A–Z</option><option value="desc">Mayor / Z–A</option></select>
        </div>

        <div class="field f12">
          <label>Columnas a mostrar</label>
          <div style="display:flex;flex-wrap:wrap;gap:8px 18px;padding:10px 0">
            ${Object.entries(proformaColumnDefs).map(([k,d])=>`
              <label style="display:inline-flex;align-items:center;gap:7px;font-weight:500;margin:0">
                <input class="prof-rep-col" type="checkbox" value="${k}" ${colsDefault.includes(k)?"checked":""} style="width:16px;height:16px;min-height:16px">
                ${NOC.App.esc(d.label)}
              </label>`).join("")}
          </div>
        </div>

        <div class="f12 toolbar" style="margin:4px 0 0">
          <button class="btn" type="button" onclick="NOC.Informes.limpiarProformas()">Limpiar filtros</button>
          <button class="btn btn-primary" type="submit">Generar informe</button>
        </div>
      </form>`;
    prepararSelectoresBuscables(["profRepTienda","profRepNumDesde","profRepNumHasta"]);
  }

  function limpiarProformas(){
    const f=document.getElementById("reportProformasForm");
    if(!f)return;
    f.reset();
    sincronizarSelectoresBuscables();
    document.querySelectorAll(".prof-rep-col").forEach(el=>el.checked=["numero","fecha","tienda","estado","pago","base","iva","re","total","factura"].includes(el.value));
    document.getElementById("reportResult").style.display="none";
    currentRows=[];currentCriteria=null;
  }

  async function generarProformas(){
    const val=id=>document.getElementById(id)?.value||"";
    const tienda=val("profRepTienda");
    const desde=val("profRepDesde"),hasta=val("profRepHasta");
    const numDesde=val("profRepNumDesde"),numHasta=val("profRepNumHasta");
    const estado=val("profRepEstado"),pago=val("profRepPago");
    const re=val("profRepRE"),iva=val("profRepIVA");
    const minTxt=val("profRepMin"),maxTxt=val("profRepMax");
    const min=minTxt===""?null:Number(minTxt),max=maxTxt===""?null:Number(maxTxt);
    const orden=val("profRepOrden")||"fecha",dir=val("profRepDir")||"asc";
    const columns=[...document.querySelectorAll(".prof-rep-col:checked")].map(el=>el.value);

    if(desde&&hasta&&desde>hasta)return NOC.App.alertMessage("Periodo incorrecto","La fecha Desde no puede ser posterior a Hasta.","error");
    if(numDesde&&numHasta&&numDesde.localeCompare(numHasta,"es",{numeric:true})>0)return NOC.App.alertMessage("Numeración incorrecta","La proforma Desde no puede ser posterior a Hasta.","error");
    if(min!==null&&max!==null&&min>max)return NOC.App.alertMessage("Importe incorrecto","El importe mínimo no puede ser mayor que el máximo.","error");
    if(!columns.length)return NOC.App.alertMessage("Sin columnas","Selecciona al menos una columna para el informe.","error");

    NOC.App.showProgress("Generando informe…","Proformas");
    try{
      const data=await NOC.API.pages(()=>{
      let q=NOC.API.db().from("proformas")
        .select("id,numero,fecha,estado,forma_pago,base_imponible,iva,recargo,total,cliente_id,clientes(nombre_tienda,comercial),facturas(numero)");
      if(tienda)q=q.eq("cliente_id",tienda);
      if(desde)q=q.gte("fecha",desde);
      if(hasta)q=q.lte("fecha",hasta);
      if(numDesde)q=q.gte("numero",numDesde);
      if(numHasta)q=q.lte("numero",numHasta);
      if(estado)q=q.eq("estado",estado);
      if(pago)q=q.eq("forma_pago",pago);
      if(re==="con")q=q.gt("recargo",0);
      if(re==="sin")q=q.eq("recargo",0);
      if(iva==="con")q=q.gt("iva",0);
      if(iva==="sin")q=q.eq("iva",0);
      if(min!==null)q=q.gte("total",min);
      if(max!==null)q=q.lte("total",max);

      return q.order("id",{ascending:true});
      });
      currentRows=proformaSortRows(data||[],orden,dir);
      currentCriteria={
        report:"proformas",tienda,desde,hasta,numDesde,numHasta,estado,pago,re,iva,min,max,
        orden,dir,columns
      };
      NOC.App.hideProgress();
      drawProformasResult();
    }catch(e){
      NOC.App.hideProgress();
      NOC.App.alertMessage("Error al generar informe","No se ha podido obtener el informe de proformas. "+(e.message||e),"error");
    }
  }

  function ordenarProformasResultado(key){
    if(!currentCriteria||currentCriteria.report!=="proformas")return;
    if(currentCriteria.orden===key)currentCriteria.dir=currentCriteria.dir==="asc"?"desc":"asc";
    else{currentCriteria.orden=key;currentCriteria.dir="asc";}
    currentRows=proformaSortRows(currentRows,key,currentCriteria.dir);
    const ordenEl=document.getElementById("profRepOrden"),dirEl=document.getElementById("profRepDir");
    if(ordenEl)ordenEl.value=key;
    if(dirEl)dirEl.value=currentCriteria.dir;
    drawProformasResult();
  }

  function drawProformasResult(){
    const box=document.getElementById("reportResult"),c=currentCriteria;
    const t=totals(currentRows);
    const cols=c.columns||[];
    const resumen=[
      c.desde||c.hasta?`Fechas: ${c.desde?dateEs(c.desde):"inicio"} a ${c.hasta?dateEs(c.hasta):"fin"}`:"",
      c.numDesde||c.numHasta?`Numeración: ${c.numDesde||"primera"} a ${c.numHasta||"última"}`:"",
      c.estado?`Estado: ${c.estado}`:"",
      c.pago?`Pago: ${c.pago}`:"",
      c.re?`RE: ${c.re==="con"?"con RE":"sin RE"}`:"",
      c.iva?`IVA: ${c.iva==="con"?"con IVA":"sin IVA"}`:"",
      c.min!==null||c.max!==null?`Importe: ${c.min!==null?NOC.App.money(c.min):"sin mínimo"} a ${c.max!==null?NOC.App.money(c.max):"sin máximo"}`:""
    ].filter(Boolean).join(" · ")||"Todas las proformas";

    box.style.display="";
    box.innerHTML=`
      <div class="report-head">
        <div><div class="report-brand">NOC THE BRAND</div><h2 style="margin:2px 0 5px">Informe avanzado de Proformas</h2><div class="muted">${NOC.App.esc(resumen)}</div></div>
        <div class="toolbar-right"><button class="btn" onclick="NOC.Informes.exportCsv()">Exportar CSV</button><button class="btn btn-primary" onclick="NOC.Informes.imprimir()">Imprimir / Guardar PDF</button></div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0">
        <span class="pill">Proformas: <b>${currentRows.length}</b></span>
        <span class="pill">Base: <b>${NOC.App.money(t.base)}</b></span>
        <span class="pill">IVA: <b>${NOC.App.money(t.iva)}</b></span>
        <span class="pill">RE: <b>${NOC.App.money(t.re)}</b></span>
        <span class="pill">Total: <b>${NOC.App.money(t.total)}</b></span>
      </div>
      <div class="table-wrap report-table-wrap"><table class="report-table">
        <thead><tr>${cols.map(k=>{
          const active=c.orden===k;
          return `<th class="sortable-th ${active?"sort-active":""} ${["base","iva","re","total"].includes(k)?"num":""}" onclick="NOC.Informes.ordenarProformasResultado('${k}')" title="Ordenar por ${NOC.App.esc(proformaColumnDefs[k]?.label||k)}">${NOC.App.esc(proformaColumnDefs[k]?.label||k)} <span class="sort-mark">${active?(c.dir==="asc"?"↑":"↓"):"↕"}</span></th>`;
        }).join("")}</tr></thead>
        <tbody>${currentRows.map(r=>`<tr>${cols.map(k=>`<td class="${["base","iva","re","total"].includes(k)?"num":""}">${proformaCellHtml(r,k)}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${cols.length}" class="empty">No hay proformas que coincidan con los filtros seleccionados.</td></tr>`}</tbody>
        ${currentRows.length?`<tfoot><tr class="report-total-row">${cols.map((k,i)=>{
          if(k==="base")return `<td class="num"><strong>${NOC.App.money(t.base)}</strong></td>`;
          if(k==="iva")return `<td class="num"><strong>${NOC.App.money(t.iva)}</strong></td>`;
          if(k==="re")return `<td class="num"><strong>${NOC.App.money(t.re)}</strong></td>`;
          if(k==="total")return `<td class="num"><strong>${NOC.App.money(t.total)}</strong></td>`;
          return `<td>${i===0?"<strong>TOTALES</strong>":""}</td>`;
        }).join("")}</tr></tfoot>`:""}
      </table></div>
      <div class="report-count muted">${currentRows.length} proforma(s)</div>`;
    guardarEstadoInforme();
    box.scrollIntoView({behavior:"smooth",block:"start"});
  }

  async function drawFiscal3000Filters(){
    let anos=[];
    try{
      const years=new Set();
      for(let offset=0;;offset+=500){
        const {data,error}=await NOC.API.db().from("facturas").select("id,fecha,fecha_operacion,fecha_expedicion").order("id",{ascending:true}).range(offset,offset+499);
        if(error)throw error;
        for(const r of data||[])for(const d of [r.fecha_operacion||r.fecha,r.fecha_expedicion||r.fecha])if(d)years.add(String(d).slice(0,4));
        if((data||[]).length<500)break;
      }
      anos=[...years].sort().reverse();
    }catch(e){NOC.App.alertMessage("Error al consultar ejercicios",String(e.message||e),"error");return;}
    if(!anos.length)anos=[String(NOC.FechaMadrid.year())];
    document.getElementById("reportFilters").innerHTML=`
      <h2>Informe Modelo 347 · Operaciones con terceros</h2>
      <p class="muted">Muestra las tiendas cuyo total anual facturado supera 3.005,06 € (impuestos incluidos), con desglose por trimestre y detalle de facturas. La fecha de operación permite conciliar con Facturas; verifica el criterio fiscal antes de declarar.</p>
      <form class="form-grid" onsubmit="event.preventDefault();NOC.Informes.generarFiscal3000()">
        <div class="field f3"><label>Año</label><select id="fiscal3000Year">${anos.map(y=>`<option value="${y}">${y}</option>`).join("")}</select></div>
        <div class="field f3"><label>Umbral anual</label><input type="text" value="3.005,06 € · Total con impuestos" disabled></div>
        <div class="field f3"><label>Fecha de referencia</label><select id="fiscal3000Fecha"><option value="fecha_operacion">Fecha operación (proforma)</option><option value="fecha_expedicion">Fecha expedición (factura)</option></select></div><div class="f3 toolbar" style="align-items:end"><button class="btn btn-primary" type="submit">Generar informe 347</button></div>
      </form>`;
  }

  async function generarFiscal3000(){
    const year=document.getElementById("fiscal3000Year").value;
    const minimo=3005.06,desde=`${year}-01-01`,hasta=`${year}-12-31`;
    NOC.App.showProgress("Generando informe 347…",`Operaciones con terceros · ${year}`);
    try{
      const campo=document.getElementById("fiscal3000Fecha").value==="fecha_expedicion"?"fecha_expedicion":"fecha_operacion";
      const filtro=`and(${campo}.gte.${desde},${campo}.lte.${hasta}),and(${campo}.is.null,fecha.gte.${desde},fecha.lte.${hasta})`;
      const data=[];
      for(let offset=0;;offset+=500){
        const {data:page,error}=await NOC.API.db().from("facturas")
          .select("id,numero,fecha,fecha_operacion,fecha_expedicion,cliente_id,base_imponible,iva,recargo,total,clientes(nombre_tienda,nombre,apellidos,dni_cif,localidad_facturacion,provincia_facturacion)")
          .or(filtro).order("id",{ascending:true}).range(offset,offset+499);
        if(error)throw error;
        data.push(...(page||[]).map(r=>({...r,fecha:r[campo]||r.fecha})));
        if((page||[]).length<500)break;
      }
      data.sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha))||String(a.numero).localeCompare(String(b.numero)));
      const map=new Map();
      (data||[]).filter(r=>String(r.clientes?.nombre_tienda||"").trim().toLocaleLowerCase("es")!=="particular").forEach(r=>{
        const key=r.cliente_id||r.clientes?.dni_cif||r.clientes?.nombre_tienda;
        if(!map.has(key))map.set(key,{
          tienda:r.clientes?.nombre_tienda||"",cliente:[r.clientes?.nombre,r.clientes?.apellidos].filter(Boolean).join(" "),
          cif:r.clientes?.dni_cif||"",localidad:r.clientes?.localidad_facturacion||"",provincia:r.clientes?.provincia_facturacion||"",
          base:0,iva:0,re:0,total:0,facturas:0,
          trimestres:[1,2,3,4].map(n=>({n,base:0,iva:0,re:0,total:0,facturas:[]}))
        });
        const x=map.get(key),m=Number(String(r.fecha||"").slice(5,7)||1),q=Math.min(4,Math.max(1,Math.floor((m-1)/3)+1)),tr=x.trimestres[q-1];
        const f={numero:r.numero||"",fecha:r.fecha||"",base:Number(r.base_imponible||0),iva:Number(r.iva||0),re:Number(r.recargo||0),total:Number(r.total||0)};
        x.base+=f.base;x.iva+=f.iva;x.re+=f.re;x.total+=f.total;x.facturas++;
        tr.base+=f.base;tr.iva+=f.iva;tr.re+=f.re;tr.total+=f.total;tr.facturas.push(f);
      });
      currentRows=[...map.values()].filter(r=>Math.abs(Number(r.total||0))>minimo).sort((a,b)=>b.total-a.total);
      currentCriteria={report:"fiscal3000",year,minimo,campo,orden:"total",dir:"desc"};
      NOC.App.hideProgress(); drawFiscal3000Result();
    }catch(e){
      NOC.App.hideProgress();
      NOC.App.alertMessage("Error al generar informe","No se ha podido generar el informe 347. "+(e.message||e),"error");
    }
  }

  function fiscal3000Value(r,key){
    return {tienda:r.tienda||"",cliente:r.cliente||"",cif:r.cif||"",localidad:r.localidad||"",provincia:r.provincia||"",facturas:Number(r.facturas||0),base:Number(r.base||0),iva:Number(r.iva||0),re:Number(r.re||0),total:Number(r.total||0)}[key];
  }
  function ordenarFiscal3000Resultado(key){
    if(!currentCriteria||currentCriteria.report!=="fiscal3000")return;
    if(currentCriteria.orden===key)currentCriteria.dir=currentCriteria.dir==="asc"?"desc":"asc";
    else{currentCriteria.orden=key;currentCriteria.dir="asc"}
    const numeric=["facturas","base","iva","re","total"].includes(key);
    currentRows=[...currentRows].sort((a,b)=>{
      const av=fiscal3000Value(a,key),bv=fiscal3000Value(b,key);
      const cmp=numeric?Number(av)-Number(bv):String(av??"").localeCompare(String(bv??""),"es",{numeric:true,sensitivity:"base"});
      return currentCriteria.dir==="desc"?-cmp:cmp;
    }); drawFiscal3000Result();
  }

  function drawFiscal3000Result(){
    const box=document.getElementById("reportResult"),c=currentCriteria;
    box.style.display="";
    box.innerHTML=`
      <div class="report-head">
        <div><div class="report-brand">NOC THE BRAND</div><h2 style="margin:2px 0 5px">Informe Modelo 347 · ${NOC.App.esc(c.year)}</h2><div class="muted">Tiendas con operaciones anuales superiores a ${NOC.App.money(c.minimo)} · Total con impuestos</div></div>
        <div class="toolbar-right" style="flex-wrap:wrap">
          <button class="btn" onclick="NOC.Informes.exportCsv()">CSV completo</button>
          <button class="btn" onclick="NOC.Informes.exportar347CsvSeparado()">CSV por clientes</button>
          <button class="btn btn-primary" onclick="NOC.Informes.imprimir()">PDF completo</button>
          <button class="btn btn-primary" onclick="NOC.Informes.exportar347PdfSeparado()">PDF por clientes</button>
        </div>
      </div>
      ${currentRows.map(r=>`
        <section style="border:1px solid #e2e2df;border-radius:14px;margin:14px 0;overflow:hidden">
          <div style="padding:14px 16px;background:#111;color:#fff;display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap">
            <div><strong>${NOC.App.esc(r.tienda)}</strong><div style="font-size:11px;opacity:.72;margin-top:3px">${NOC.App.esc(r.cif)} · ${NOC.App.esc(r.localidad)}${r.provincia?` · ${NOC.App.esc(r.provincia)}`:""}</div></div>
            <div style="text-align:right"><small style="opacity:.7">TOTAL ANUAL</small><div style="font-size:18px;font-weight:800">${NOC.App.money(r.total)}</div></div>
          </div>
          <div class="table-wrap"><table class="report-table">
            <thead><tr><th>Trimestre</th><th>Facturas</th><th class="num">Base</th><th class="num">IVA</th><th class="num">RE</th><th class="num">Total</th></tr></thead>
            <tbody>${r.trimestres.map(tr=>`<tr>
              <td><strong>${tr.n}T</strong></td>
              <td>${tr.facturas.length?tr.facturas.map(f=>`<span style="display:inline-block;margin:2px 6px 2px 0;white-space:nowrap"><strong>${NOC.App.esc(f.numero)}</strong> <small class="muted">${dateEs(f.fecha)} · ${NOC.App.money(f.total)}</small></span>`).join(""):"—"}</td>
              <td class="num">${NOC.App.money(tr.base)}</td><td class="num">${NOC.App.money(tr.iva)}</td><td class="num">${NOC.App.money(tr.re)}</td><td class="num"><strong>${NOC.App.money(tr.total)}</strong></td>
            </tr>`).join("")}</tbody>
            <tfoot><tr class="report-total-row"><td colspan="2"><strong>TOTAL ANUAL · ${r.facturas} factura(s)</strong></td><td class="num"><strong>${NOC.App.money(r.base)}</strong></td><td class="num"><strong>${NOC.App.money(r.iva)}</strong></td><td class="num"><strong>${NOC.App.money(r.re)}</strong></td><td class="num"><strong>${NOC.App.money(r.total)}</strong></td></tr></tfoot>
          </table></div>
        </section>`).join("")||`<div class="empty">No hay tiendas que superen ${NOC.App.money(c.minimo)} en ${NOC.App.esc(c.year)}.</div>`}
      <div class="report-count muted">${currentRows.length} tienda(s) incluida(s)</div>`;
    guardarEstadoInforme(); box.scrollIntoView({behavior:"smooth",block:"start"});
  }


  function nombreSeguro347(v){
    return String(v||"cliente").normalize("NFC")
      .replace(/[<>:"/\\|?*\u0000-\u001F]/g,"-")
      .replace(/\s+/g," ").replace(/[. ]+$/g,"").trim()||"cliente";
  }
  function csv347Cliente(r){
    const headers=["Tienda","Cliente","CIF/NIF","Localidad","Provincia","Trimestre","Factura","Fecha","Base","IVA","RE","Total"];
    const lines=[headers.map(csvCell).join(";")];
    r.trimestres.forEach(tr=>tr.facturas.forEach(f=>lines.push([
      r.tienda,r.cliente,r.cif,r.localidad,r.provincia,`${tr.n}T`,f.numero,dateEs(f.fecha),
      Number(f.base||0).toFixed(2).replace(".",","),
      Number(f.iva||0).toFixed(2).replace(".",","),
      Number(f.re||0).toFixed(2).replace(".",","),
      Number(f.total||0).toFixed(2).replace(".",",")
    ].map(csvCell).join(";"))));
    return "\uFEFF"+lines.join("\r\n");
  }
  async function exportar347CsvSeparado(){
    if(!currentCriteria||currentCriteria.report!=="fiscal3000"||!currentRows.length)
      return NOC.App.alertMessage("Sin datos","Genera primero el Informe 347.","info");
    if(typeof window.JSZip!=="function")
      return NOC.App.alertMessage("ZIP no disponible","Recarga la aplicación e inténtalo de nuevo.","error");
    NOC.App.showProgress("Generando CSV por clientes…",`${currentRows.length} cliente(s)`);
    try{
      const zip=new window.JSZip();
      currentRows.forEach(r=>{
        const n=nombreSeguro347(`${r.tienda||r.cliente||"Cliente"} - ${r.cif||""}`);
        zip.file(`347_${currentCriteria.year}_${n}.csv`,csv347Cliente(r));
      });
      const blob=await zip.generateAsync({type:"blob",compression:"DEFLATE"});
      const url=URL.createObjectURL(blob),a=document.createElement("a");
      a.href=url;a.download=`Modelo_347_${currentCriteria.year}_CSV_por_clientes.zip`;
      document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
      NOC.App.hideProgress();
      NOC.App.alertMessage("CSV generados",`${currentRows.length} CSV, uno por cliente, dentro del ZIP.`,"success");
    }catch(e){
      NOC.App.hideProgress();NOC.App.alertMessage("Error",String(e?.message||e),"error");
    }
  }
  function html347Cliente(r,c){
    const rows=r.trimestres.map(tr=>`<tr><td><b>${tr.n}T</b></td><td>${tr.facturas.map(f=>`${NOC.App.esc(f.numero)} · ${dateEs(f.fecha)} · ${NOC.App.money(f.total)}`).join("<br>")||"—"}</td><td class="n">${NOC.App.money(tr.base)}</td><td class="n">${NOC.App.money(tr.iva)}</td><td class="n">${NOC.App.money(tr.re)}</td><td class="n"><b>${NOC.App.money(tr.total)}</b></td></tr>`).join("");
    return `<div class="sheet347"><div class="brand">NOC THE BRAND</div><h1>Informe Modelo 347 · ${NOC.App.esc(c.year)}</h1><div class="meta">Operaciones anuales superiores a ${NOC.App.money(c.minimo)} · importe total con impuestos</div><h2>${NOC.App.esc(r.tienda||r.cliente)} <span>${NOC.App.esc(r.cif||"")}</span></h2><div class="annual">Total anual: ${NOC.App.money(r.total)}</div><table><thead><tr><th>Trimestre</th><th>Facturas</th><th class="n">Base</th><th class="n">IVA</th><th class="n">RE</th><th class="n">Total</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="2"><b>TOTAL ANUAL · ${r.facturas} factura(s)</b></td><td class="n">${NOC.App.money(r.base)}</td><td class="n">${NOC.App.money(r.iva)}</td><td class="n">${NOC.App.money(r.re)}</td><td class="n"><b>${NOC.App.money(r.total)}</b></td></tr></tfoot></table></div>`;
  }
  async function pdf347Cliente(r,c){
    if(typeof window.html2pdf!=="function")throw new Error("No se ha cargado el motor PDF.");
    const host=document.createElement("div");
    host.style.cssText="position:absolute;left:-30000px;top:0;width:297mm;background:#fff";
    host.innerHTML=`<style>.sheet347{width:297mm;padding:10mm;box-sizing:border-box;background:#fff;font-family:Arial,sans-serif;font-size:9px;color:#171717}.sheet347 .brand{font-size:11px;font-weight:800;letter-spacing:2px}.sheet347 h1{font-size:18px;margin:4px 0}.sheet347 .meta{color:#555;margin-bottom:14px}.sheet347 h2{background:#111;color:#fff;padding:8px 10px;margin:0;font-size:12px}.sheet347 h2 span{font-weight:400;opacity:.7;margin-left:8px}.sheet347 .annual{text-align:right;font-weight:800;padding:5px 0}.sheet347 table{width:100%;border-collapse:collapse}.sheet347 th{text-align:left;padding:5px;border-bottom:1px solid #bbb}.sheet347 td{padding:5px;border-bottom:1px solid #e5e5e5;vertical-align:top}.sheet347 .n{text-align:right}.sheet347 tfoot{font-weight:700}</style>${html347Cliente(r,c)}`;
    document.body.appendChild(host);
    try{
      const worker=window.html2pdf().set({margin:0,image:{type:"jpeg",quality:.98},html2canvas:{scale:2,useCORS:true,backgroundColor:"#fff"},jsPDF:{unit:"mm",format:"a4",orientation:"landscape",compress:true},pagebreak:{mode:["css","legacy"],avoid:["tr"]}}).from(host.querySelector(".sheet347")).toPdf();
      const pdf=await worker.get("pdf");
      return pdf.output("blob");
    }finally{host.remove();}
  }
  async function exportar347PdfSeparado(){
    if(!currentCriteria||currentCriteria.report!=="fiscal3000"||!currentRows.length)
      return NOC.App.alertMessage("Sin datos","Genera primero el Informe 347.","info");
    if(typeof window.JSZip!=="function")
      return NOC.App.alertMessage("ZIP no disponible","Recarga la aplicación e inténtalo de nuevo.","error");
    NOC.App.showProgress("Generando PDF por clientes…",`${currentRows.length} cliente(s)`);
    try{
      const zip=new window.JSZip();
      for(let i=0;i<currentRows.length;i++){
        const r=currentRows[i];
        NOC.App.updateProgress?.("Generando PDF por clientes…",`${i+1} de ${currentRows.length} · ${r.tienda||r.cliente||""}`);
        const blob=await pdf347Cliente(r,currentCriteria);
        const n=nombreSeguro347(`${r.tienda||r.cliente||"Cliente"} - ${r.cif||""}`);
        zip.file(`347_${currentCriteria.year}_${n}.pdf`,blob);
      }
      const blob=await zip.generateAsync({type:"blob",compression:"DEFLATE"});
      const url=URL.createObjectURL(blob),a=document.createElement("a");
      a.href=url;a.download=`Modelo_347_${currentCriteria.year}_PDF_por_clientes.zip`;
      document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
      NOC.App.hideProgress();
      NOC.App.alertMessage("PDF generados",`${currentRows.length} PDF, uno por cliente, dentro del ZIP.`,"success");
    }catch(e){
      NOC.App.hideProgress();NOC.App.alertMessage("Error",String(e?.message||e),"error");
    }
  }

  async function drawArticulosFilters(){
    try{
      articuloCatalogo=await NOC.API.list("articulos",{order:"nombre_producto",ascending:true});
    }catch(e){
      articuloCatalogo=[];
    }
    const fabricas=[...new Set(articuloCatalogo.map(a=>String(a.fabrica||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es"));
    const tipos=["Ropa","Complementos","Sin clasificar"];
    const periodos=[...new Set(articuloCatalogo.map(fechaLanzamientoArticulo).filter(v=>v!=="Sin identificar"))].sort().reverse();

    document.getElementById("reportFilters").innerHTML=`
      <h2>Informe de artículos</h2>
      <p class="muted">Todos los canales: líneas de facturas por fecha operación (proforma). Importes sin impuestos ni portes. Los lanzamientos se calculan por mes de catálogo.</p>
      <form id="reportArticlesForm" class="form-grid noc-articles-filters" onsubmit="event.preventDefault();NOC.Informes.generarArticulos()">
        <div class="field f3"><label>Vista</label><select id="artVista" onchange="NOC.Informes.actualizarVistaArticulos()"><option value="resumen">Por modelo</option><option value="tallas">Por tallas</option><option value="canal">Por modelo y canal</option><option value="detalle">Detalle por artículo</option></select></div>
        <div class="field f3"><label id="artOrigenLabel">Origen de venta</label><input type="hidden" id="artOrigen" value="todos"><details class="noc-art-origin" id="artOrigenMenu"><summary class="noc-search-select-trigger" aria-labelledby="artOrigenLabel artOrigenTexto"><span class="noc-search-select-label" id="artOrigenTexto">Todos los orígenes</span><span class="noc-search-select-chevron" aria-hidden="true">▼</span></summary><div id="artOrigenBotones" class="noc-art-origin-panel" role="group" aria-label="Origen de venta (selección acumulable)"></div></details></div>
        <div class="field f3"><label>Fecha inicio</label><input id="artDesde" type="date"></div>
        <div class="field f3"><label>Fecha fin</label><input id="artHasta" type="date"></div>
        <div class="field f3"><label>Fábrica</label><select id="artFabrica"><option value="">Todas</option>${fabricas.map(v=>`<option value="${NOC.App.esc(v)}">${NOC.App.esc(v)}</option>`).join("")}</select></div>
        <div class="field f3"><label>Tipo</label><select id="artTipo"><option value="">Todos</option>${tipos.map(v=>`<option value="${NOC.App.esc(v)}">${NOC.App.esc(v)}</option>`).join("")}</select></div>
        <div class="field f3"><label>Artículo</label><select id="artArticulo"><option value="">Todos</option>${articuloCatalogo.map(a=>`<option value="${a.id}">${NOC.App.esc(a.nombre_producto)}</option>`).join("")}</select></div>

        <div class="field f3"><label>Fecha lanzamiento</label><select id="artLanzamiento"><option value="">Todas</option>${periodos.map(v=>`<option value="${v}">${v}</option>`).join("")}<option value="Sin identificar">Sin identificar</option></select></div>
        <div class="f12 toolbar noc-articles-submit"><button class="btn btn-primary" type="submit">Generar informe</button></div>
      </form>`;
    prepararSelectoresBuscables(["artVista","artArticulo","artFabrica","artTipo","artLanzamiento"]);
    actualizarOrigenesArticulos();
    const menu=document.getElementById("artOrigenMenu");
    menu.addEventListener("toggle",()=>{if(menu.open)cerrarSelectoresBuscables();});
  }

  function actualizarOrigenesArticulos(){
    const input=document.getElementById("artOrigen"),box=document.getElementById("artOrigenBotones");
    if(!input||!box)return;
    const allowed=["mayorista","web","directa"], selected=input.value==="todos"?allowed:input.value.split(",").filter(x=>allowed.includes(x));
    const texto=document.getElementById("artOrigenTexto");
    if(texto){texto.textContent=selected.length===3?"Todos los orígenes":selected.map(etiquetaOrigen).join(" + ");texto.title=texto.textContent;}
    box.replaceChildren();
    for(const key of ["todos",...allowed]){
      const active=key==="todos"?selected.length===3:selected.includes(key);
      const row=document.createElement("label");row.className="noc-art-origin-option";
      const cb=document.createElement("input");cb.type="checkbox";cb.checked=active;
      if(key==="todos")cb.indeterminate=selected.length>0&&selected.length<3;
      const label=document.createElement("span");label.textContent=key==="todos"?"Todos los orígenes":etiquetaOrigen(key);
      cb.onchange=()=>{const next=key==="todos"?allowed:selected.includes(key)?selected.filter(x=>x!==key):[...selected,key];if(next.length)input.value=next.length===3?"todos":next.join(",");actualizarOrigenesArticulos();box.querySelectorAll("input")[ ["todos",...allowed].indexOf(key)]?.focus();};
      row.append(cb,label);box.appendChild(row);
    }
  }

  function actualizarVistaArticulos(){
    const vista=document.getElementById("artVista")?.value||"resumen";
    const sel=document.getElementById("artArticulo");
    if(!sel)return;
    const first=sel.querySelector('option[value=""]');
    if(first)first.textContent=vista==="detalle"?"Selecciona un artículo…":"Todos";
    sel.required=vista==="detalle";
    sincronizarSelectorBuscable("artArticulo");
  }

  function normalizarNombreArticulo(v){
    return String(v||"")
      .normalize("NFD").replace(/[\u0300-\u036f]/g,"")
      .replace(/\s+/g," ")
      .trim()
      .toLocaleLowerCase("es");
  }

  function modeloArticulo(v){
    return String(v||"").replace(/\s*-\s*(?:Size|Talla)\s*:\s*[^-]+?(?=\s+-\s+|$)/gi,"").trim();
  }
  function tipoArticuloInforme(r){
    return r._categoria==="ropa"?"Ropa":r._categoria==="complementos"?"Complementos":"Sin clasificar";
  }
  function fechaLanzamientoArticulo(a){
    const y=Number(a?.anio),m=Number(a?.mes);
    return Number.isInteger(y)&&y>=1000&&y<=9999&&Number.isInteger(m)&&m>=1&&m<=12?`${y}/${String(m).padStart(2,"0")}`:"Sin identificar";
  }
  function agruparArticulos(rows,vista){
    const map=new Map();
    for(const r of rows){
      const a=r._articulo||{}, nombre=a.nombre_producto||r.descripcion||"Sin descripción";
      const modelo=r._sinDetalle?"Sin detalle identificable":modeloArticulo(nombre), canal=r._canal||"mayorista";
      const talla=String(r.descripcion||nombre).match(/(?:Size|Talla)\s*:\s*([^\s-]+)/i)?.[1]||r.tallaje||"Sin talla";
      const base=r._sinDetalle?"sin-detalle":a.id?`id:${a.id}`:`desc:${normalizarNombreArticulo(modelo)}`;
      const key=base+(vista==="tallas"?`|${talla}`:vista==="canal"?`|${canal}`:"");
      if(!map.has(key))map.set(key,{articulo:modelo+(vista==="tallas"?` · ${talla}`:vista==="canal"?` · ${etiquetaOrigen(canal)}`:""),modelo:base,tipo:tipoArticuloInforme(r),fabrica:a.fabrica||"Sin identificar",lanzamiento:fechaLanzamientoArticulo(a),sinDetalle:r._sinDetalle,unidades:0,facturado:0,pedido:0,venta:0});
      const x=map.get(key), cantidad=Number(r.cantidad||0), importe=cantidad*Number(r.precio_unitario||0)*(1-Number(r.descuento||0)/100);
      x.unidades+=cantidad;x.facturado+=importe;
      x.venta+=importe;
    }
    return [...map.values()].sort((a,b)=>b.unidades-a.unidades||b.facturado-a.facturado);
  }

  async function generarArticulos(){
    const desde=document.getElementById("artDesde").value;
    const hasta=document.getElementById("artHasta").value;
    const fabrica=document.getElementById("artFabrica").value.trim();
    const tipo=document.getElementById("artTipo").value.trim();
    const articuloId=document.getElementById("artArticulo").value;
    const lanzamiento=document.getElementById("artLanzamiento").value;
    const vista=document.getElementById("artVista")?.value||"resumen";
    const origen=document.getElementById("artOrigen").value;
    const selected=origen==="todos"?["mayorista","web","directa"]:origen.split(",");
    const origenEtiqueta=selected.map(etiquetaOrigen).join(" + ");

    if(vista==="detalle"&&!articuloId)return NOC.App.alertMessage("Selecciona un artículo","Para el detalle debes elegir un artículo concreto.","info");
    if(desde&&hasta&&desde>hasta)return NOC.App.alertMessage("Periodo incorrecto","La fecha de inicio no puede ser posterior a la fecha fin.","error");

    NOC.App.showProgress("Generando informe de artículos…","Analizando facturas");
    try{
      // 1) Catálogo completo para poder recuperar líneas antiguas importadas
      //    que no tienen articulo_id pero sí conservan la descripción.
      const catalogo=[];
      for(let offset=0;;offset+=500){
        const {data:page,error}=await NOC.API.db().from("articulos")
          .select("id,nombre_producto,fabrica,tipo_articulo,tipo_prenda,anio,mes")
          .order("id",{ascending:true}).range(offset,offset+499);
        if(error)throw error;
        catalogo.push(...(page||[]));
        if(!page||page.length<500)break;
      }

      const catalogoPorId=new Map((catalogo||[]).map(a=>[String(a.id),a]));
      const catalogoPorNombre=new Map();
      (catalogo||[]).forEach(a=>{
        const key=normalizarNombreArticulo(modeloArticulo(a.nombre_producto));
        if(!key)return;
        // Solo usamos coincidencia automática cuando el nombre identifica
        // inequívocamente un único artículo.
        if(!catalogoPorNombre.has(key))catalogoPorNombre.set(key,a);
        else catalogoPorNombre.set(key,null);
      });

      const data=[]; let sinDetalle=0;
      for(let offset=0;;offset+=500){
        const {data:page,error}=await NOC.API.db().from("lineas_factura").select("id,articulo_id,descripcion,cantidad,precio_unitario,descuento,es_envio,tallaje,tipo_articulo_web,facturas!inner(numero,fecha,fecha_operacion,clientes(nombre_tienda,nombre,apellidos))").order("id",{ascending:true}).range(offset,offset+499);
        if(error)throw error;
        for(const r of page||[]){
          const f=r.facturas;if(!f||r.es_envio===true||r.es_envio==="true")continue;
          const canal=origenVenta(f),fecha=String(f.fecha_operacion||f.fecha||"").slice(0,10);
          if((!selected.includes(canal)&&!(origen==="todos"&&canal==="sin_origen"))||(desde&&fecha<desde)||(hasta&&fecha>hasta))continue;
          const categoria=NOC.ArticleMetrics.classify(r,catalogoPorId);
          const cantidad=NOC.ArticleMetrics.quantity(r),precio=Number(r.precio_unitario||0);
          data.push({...r,_categoria:categoria,_sinDetalle:!r.articulo_id&&!r.tipo_articulo_web&&!categoria,cantidad,precio_unitario:Math.abs(precio),proformas:{...f,fecha},_canal:canal});
        }
        if(!page||page.length<500)break;
      }

      let rows=(data||[]).map(r=>{
        let a=null;
        if(r.articulo_id)a=catalogoPorId.get(String(r.articulo_id))||null;

        // Histórico importado: si no había articulo_id, intentamos enlazar
        // por nombre exacto normalizado. Si el nombre es ambiguo, no inventamos.
        if(!a&&!r.articulo_id){
          const key=normalizarNombreArticulo(modeloArticulo(r.descripcion));
          const candidato=catalogoPorNombre.get(key);
          if(candidato)a=candidato;
        }
        return {...r,_articulo:a};
      });

      // Filtros por artículo/fábrica/tipo usando el catálogo recuperado.
      if(articuloId)rows=rows.filter(r=>String(r._articulo?.id||"")===String(articuloId));
      if(fabrica)rows=rows.filter(r=>normalizarNombreArticulo(r._articulo?.fabrica)===normalizarNombreArticulo(fabrica));
      if(tipo)rows=rows.filter(r=>normalizarNombreArticulo(tipoArticuloInforme(r))===normalizarNombreArticulo(tipo));

      if(lanzamiento)rows=rows.filter(r=>fechaLanzamientoArticulo(r._articulo)===lanzamiento);
      sinDetalle=rows.filter(r=>r._sinDetalle).length;
      const lanzados=catalogo.filter(a=>{if(lanzamiento&&fechaLanzamientoArticulo(a)!==lanzamiento)return false;const m=Number(a.mes),y=Number(a.anio);if(!y||m<1||m>12)return false;const ini=`${y}-${String(m).padStart(2,"0")}-01`,fin=`${y}-${String(m).padStart(2,"0")}-${new Date(y,m,0).getDate()}`;return (!desde||fin>=desde)&&(!hasta||ini<=hasta)&&(!tipo||normalizarNombreArticulo(a.tipo_articulo).replace(/^complemento$/,"complementos")===normalizarNombreArticulo(tipo))&&(!fabrica||normalizarNombreArticulo(a.fabrica)===normalizarNombreArticulo(fabrica))&&(!articuloId||String(a.id)===String(articuloId));}).length;
      if(vista==="detalle"){
        const art=catalogoPorId.get(String(articuloId))||{};
        currentRows=rows.map(r=>{
          const cantidad=Number(r.cantidad||0),precio=Number(r.precio_unitario||0),descuento=Number(r.descuento||0);
          return {
            fecha:r.proformas?.fecha||"",
            proforma:r.proformas?.numero||"",
            tienda:r.proformas?.clientes?.nombre_tienda||[r.proformas?.clientes?.nombre,r.proformas?.clientes?.apellidos].filter(Boolean).join(" ")||"",
            cantidad,precio,descuento,
            importe:precio*cantidad*(1-descuento/100)
          };
        }).sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha))||String(a.proforma).localeCompare(String(b.proforma),"es",{numeric:true}));
        currentCriteria={report:"articulos_detalle",desde,hasta,articuloId,articulo:art.nombre_producto||"",lanzamiento:fechaLanzamientoArticulo(art),origenEtiqueta,sinDetalle,orden:"fecha",dir:"asc"};
        NOC.App.hideProgress();
        drawArticulosDetalleResult();
        return;
      }

      currentRows=agruparArticulos(rows,vista);
      currentCriteria={report:"articulos",vista,desde,hasta,fabrica,tipo,articuloId,lanzamiento,origen,origenEtiqueta,sinDetalle,lanzados,orden:"unidades",dir:"desc"};
      NOC.App.hideProgress();
      drawArticulosResult();
    }catch(e){
      NOC.App.hideProgress();
      NOC.App.alertMessage("Error al generar informe","No se ha podido obtener el informe de artículos. "+(e.message||e),"error");
    }
  }

  function articuloDetalleValue(r,key){
    return {fecha:r.fecha||"",proforma:r.proforma||"",tienda:r.tienda||"",cantidad:Number(r.cantidad||0),precio:Number(r.precio||0),descuento:Number(r.descuento||0),importe:Number(r.importe||0)}[key];
  }
  function ordenarArticulosDetalleResultado(key){
    if(!currentCriteria||currentCriteria.report!=="articulos_detalle")return;
    if(currentCriteria.orden===key)currentCriteria.dir=currentCriteria.dir==="asc"?"desc":"asc";
    else{currentCriteria.orden=key;currentCriteria.dir="asc"}
    const numeric=["cantidad","precio","descuento","importe"].includes(key);
    currentRows=[...currentRows].sort((a,b)=>{
      const av=articuloDetalleValue(a,key),bv=articuloDetalleValue(b,key);
      const cmp=numeric?Number(av)-Number(bv):String(av??"").localeCompare(String(bv??""),"es",{numeric:true,sensitivity:"base"});
      return currentCriteria.dir==="desc"?-cmp:cmp;
    });
    drawArticulosDetalleResult();
  }
  function drawArticulosDetalleResult(){
    const box=document.getElementById("reportResult"),c=currentCriteria;
    const unidades=currentRows.reduce((a,r)=>a+Number(r.cantidad||0),0);
    const importe=currentRows.reduce((a,r)=>a+Number(r.importe||0),0);
    const tiendas=new Set(currentRows.map(r=>r.tienda).filter(Boolean)).size;
    const proformas=new Set(currentRows.map(r=>r.proforma).filter(Boolean)).size;
    const head=[["fecha","Fecha",""],["proforma","Documento",""],["tienda","Tienda",""],["cantidad","Cantidad","num"],["precio","Precio","num"],["descuento","Dto. %","num"],["importe","Importe","num"]];
    box.style.display="";
    box.innerHTML=`
      <div class="report-head">
        <div><div class="report-brand">NOC THE BRAND</div><h2 style="margin:2px 0 5px">Detalle · ${NOC.App.esc(c.articulo)}</h2><div class="muted">Lanzamiento: ${NOC.App.esc(c.lanzamiento||"Sin identificar")} · ${NOC.App.esc(c.origenEtiqueta||"")}${c.desde?` · Desde ${dateEs(c.desde)}`:""}${c.hasta?` · Hasta ${dateEs(c.hasta)}`:""}</div></div>
        <div class="toolbar-right"><button class="btn" onclick="NOC.Informes.exportCsv()">Exportar CSV</button><button class="btn btn-primary" onclick="NOC.Informes.imprimir()">Imprimir / Guardar PDF</button></div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0 14px">
        <span class="badge">${tiendas} tienda(s)</span><span class="badge">${proformas} documento(s)</span><span class="badge">${unidades.toLocaleString("es-ES")} uds.</span><span class="badge">${NOC.App.money(importe)}</span>
      </div>
      <div class="table-wrap"><table class="report-table">
        <thead><tr>${head.map(([k,l,cl])=>{const a=c.orden===k;return `<th class="sortable-th ${a?"sort-active":""} ${cl}" onclick="NOC.Informes.ordenarArticulosDetalleResultado('${k}')">${l} <span class="sort-mark">${a?(c.dir==="asc"?"↑":"↓"):"↕"}</span></th>`}).join("")}</tr></thead>
        <tbody>${currentRows.map(r=>`<tr><td>${dateEs(r.fecha)}</td><td><strong>${NOC.App.esc(r.proforma)}</strong></td><td>${NOC.App.esc(r.tienda)}</td><td class="num">${Number(r.cantidad).toLocaleString("es-ES")}</td><td class="num">${NOC.App.money(r.precio)}</td><td class="num">${Number(r.descuento||0).toLocaleString("es-ES")}%</td><td class="num"><strong>${NOC.App.money(r.importe)}</strong></td></tr>`).join("")||`<tr><td colspan="7" class="empty">No hay facturas de este artículo en el periodo seleccionado.</td></tr>`}</tbody>
        ${currentRows.length?`<tfoot><tr class="report-total-row"><td colspan="3"><strong>TOTALES</strong></td><td class="num"><strong>${unidades.toLocaleString("es-ES")}</strong></td><td></td><td></td><td class="num"><strong>${NOC.App.money(importe)}</strong></td></tr></tfoot>`:""}
      </table></div>`;
    guardarEstadoInforme(); box.scrollIntoView({behavior:"smooth",block:"start"});
  }

  function articuloValue(r,key){
    return {
      articulo:r.articulo||"",
      tipo:r.tipo||"",
      fabrica:r.fabrica||"",
      lanzamiento:r.lanzamiento||"Sin identificar",
      unidades:Number(r.unidades||0),
      facturado:Number(r.facturado||0)
    }[key];
  }

  function ordenarArticulosResultado(key){
    if(!currentCriteria||currentCriteria.report!=="articulos")return;
    if(currentCriteria.orden===key)currentCriteria.dir=currentCriteria.dir==="asc"?"desc":"asc";
    else{currentCriteria.orden=key;currentCriteria.dir="asc"}
    const numeric=["unidades","facturado"].includes(key);
    currentRows=[...currentRows].sort((a,b)=>{
      const av=articuloValue(a,key),bv=articuloValue(b,key);
      const cmp=numeric?Number(av)-Number(bv):String(av??"").localeCompare(String(bv??""),"es",{numeric:true,sensitivity:"base"});
      return currentCriteria.dir==="desc"?-cmp:cmp;
    });
    drawArticulosResult();
  }

  function drawArticulosResult(){
    const box=document.getElementById("reportResult");
    const totalUnidades=currentRows.reduce((a,r)=>a+Number(r.unidades||0),0);
    const totalFacturado=currentRows.reduce((a,r)=>a+Number(r.facturado||0),0);
    const c=currentCriteria;
    const filtros=[
      c.desde?`Desde ${dateEs(c.desde)}`:"",
      c.hasta?`Hasta ${dateEs(c.hasta)}`:"",
      c.fabrica?`Fábrica: ${c.fabrica}`:"",
      c.lanzamiento?`Lanzamiento: ${c.lanzamiento}`:"",
      c.tipo?`Tipo: ${c.tipo}`:"",
      c.origenEtiqueta||"", c.vista==="tallas"?"Por tallas":c.vista==="canal"?"Por modelo y canal":"Por modelo"
    ].filter(Boolean).join(" · ")||"Sin filtros";

    box.style.display="";
    box.innerHTML=`
      <div class="report-head">
        <div><div class="report-brand">NOC THE BRAND</div><h2 style="margin:2px 0 5px">Informe de artículos</h2><div class="muted">${NOC.App.esc(filtros)}</div></div>
        <div class="toolbar-right"><button class="btn" onclick="NOC.Informes.exportCsv()">Exportar CSV</button><button class="btn btn-primary" onclick="NOC.Informes.imprimir()">Imprimir / Guardar PDF</button></div>
      </div>
      <div class="article-report-metrics"><div class="dash-metric-card"><div class="dash-metric-label">Artículos lanzados ${c.desde&&c.hasta&&c.desde.slice(0,4)===c.hasta.slice(0,4)&&c.desde.endsWith("-01-01")&&c.hasta.endsWith("-12-31")?"en "+c.desde.slice(0,4):"en el periodo seleccionado"} (todos los canales)</div><div class="dash-metric-value">${c.lanzados??"—"}</div></div>
        <div class="dash-metric-card"><div class="dash-metric-label">Unidades vendidas (netas de devoluciones)</div><div class="dash-metric-value">${totalUnidades.toLocaleString("es-ES")}</div></div>
        <div class="dash-metric-card"><div class="dash-metric-label">Facturado sin IVA</div><div class="dash-metric-value">${NOC.App.money(totalFacturado)}</div></div>
        <div class="dash-metric-card"><div class="dash-metric-label">Modelos vendidos en el periodo (todas las colecciones)</div><div class="dash-metric-value">${new Set(currentRows.filter(r=>!r.sinDetalle).map(r=>r.modelo||r.articulo)).size}</div></div>
      </div>
      <p class="muted">Lanzamientos según mes de catálogo y filtros de artículo, tipo, fábrica y lanzamiento, independientemente del canal. Modelos vendidos: incluye colecciones anteriores y del periodo, según filtros de venta. Facturas de todos los canales seleccionados. Sin impuestos ni portes. Líneas sin detalle identificable incluidas: ${c.sinDetalle||0}.</p>
      <div class="table-wrap">
        <table class="report-table">
          <thead><tr>${[
            ["articulo","Artículo",""],["tipo","Tipo",""],["fabrica","Fábrica",""],["lanzamiento","Fecha lanzamiento",""],
            ["unidades","Unidades netas","num"],["facturado","Facturado sin IVA","num"]
          ].map(([k,label,cls])=>{const a=c.orden===k;return `<th class="sortable-th ${a?"sort-active":""} ${cls}" onclick="NOC.Informes.ordenarArticulosResultado('${k}')">${label} <span class="sort-mark">${a?(c.dir==="asc"?"↑":"↓"):"↕"}</span></th>`}).join("")}</tr></thead>
          <tbody>${currentRows.map((r,i)=>`<tr>
            <td><strong>${NOC.App.esc(r.articulo)}</strong>${c.orden==="unidades"&&c.dir==="desc"&&i<3&&r.unidades>0?` <span class="rank-badge">#${i+1}</span>`:""}</td>
            <td>${NOC.App.esc(r.tipo)}</td><td>${NOC.App.esc(r.fabrica)}</td><td>${NOC.App.esc(r.lanzamiento||"Sin identificar")}</td>
            <td class="num"><strong>${Number(r.unidades).toLocaleString("es-ES")}</strong></td>
            <td class="num">${NOC.App.money(r.facturado)}</td>
          </tr>`).join("")||`<tr><td colspan="6" class="empty">No hay facturas que coincidan con los filtros seleccionados.</td></tr>`}</tbody>
          ${currentRows.length?`<tfoot><tr class="report-total-row"><td colspan="4"><strong>TOTALES</strong></td><td class="num"><strong>${totalUnidades.toLocaleString("es-ES")}</strong></td><td class="num"><strong>${NOC.App.money(totalFacturado)}</strong></td></tr></tfoot>`:""}
        </table>
      </div>`;
    guardarEstadoInforme();
    box.scrollIntoView({behavior:"smooth",block:"start"});
  }


  function asegurarEstiloCierres(){
    if(document.getElementById("nocCierresResponsiveStyle"))return;
    const style=document.createElement("style");
    style.id="nocCierresResponsiveStyle";
    style.textContent=`

      .noc-switch-field{
        display:flex;
        align-items:flex-end;
        padding-top:19px;
      }
      .noc-switch-label{
        width:100%;
        min-height:52px;
        display:flex!important;
        align-items:center;
        justify-content:space-between;
        gap:14px;
        padding:8px 12px 8px 14px;
        border:1px solid #e1e1de;
        border-radius:12px;
        background:#fafaf8;
        cursor:pointer;
        transition:border-color .18s ease,background .18s ease,box-shadow .18s ease;
      }
      .noc-switch-label:hover{
        border-color:#bdbdb8;
        background:#fff;
      }
      .noc-switch-copy{
        min-width:0;
        display:flex;
        flex-direction:column;
        gap:2px;
        line-height:1.15;
      }
      .noc-switch-copy strong{
        font-size:12px;
        font-weight:750;
        letter-spacing:-.01em;
        color:#111;
      }
      .noc-switch-copy small{
        font-size:10px;
        font-weight:500;
        color:#777872;
      }
      .noc-switch{
        flex:0 0 auto;
        display:inline-flex;
      }
      .noc-switch input{
        position:absolute;
        opacity:0;
        pointer-events:none;
      }
      .noc-switch-track{
        width:46px;
        height:26px;
        padding:3px;
        display:flex;
        align-items:center;
        border-radius:999px;
        background:#deded9;
        box-shadow:inset 0 0 0 1px rgba(0,0,0,.06);
        transition:background .2s ease;
      }
      .noc-switch-knob{
        width:20px;
        height:20px;
        border-radius:50%;
        background:#fff;
        box-shadow:0 1px 4px rgba(0,0,0,.18);
        transform:translateX(0);
        transition:transform .2s ease;
      }
      .noc-switch input:checked + .noc-switch-track{
        background:#0d0e0e;
      }
      .noc-switch input:checked + .noc-switch-track .noc-switch-knob{
        transform:translateX(20px);
      }
      .noc-switch input:focus-visible + .noc-switch-track{
        outline:2px solid #111;
        outline-offset:3px;
      }
      .noc-report-actions{
        margin:8px 0 0;
        display:flex;
        justify-content:space-between;
        align-items:center;
        gap:12px;
      }
      .noc-secondary-action{
        min-height:42px;
        display:inline-flex;
        align-items:center;
        gap:9px;
        padding:0 14px;
        border:1px solid #d9d9d5;
        border-radius:10px;
        background:#fff;
        color:#151515;
        font:inherit;
        font-size:12px;
        font-weight:700;
        cursor:pointer;
        transition:background .18s ease,border-color .18s ease,transform .18s ease;
      }
      .noc-secondary-action:hover{
        background:#f5f5f2;
        border-color:#bdbdb8;
      }
      .noc-secondary-action:active{transform:translateY(1px)}
      .noc-secondary-action-icon{
        width:21px;
        height:21px;
        display:grid;
        place-items:center;
        border-radius:50%;
        background:#111;
        color:#fff;
        font-size:11px;
        line-height:1;
      }
      .noc-generate-report{
        min-height:42px;
        padding-left:20px!important;
        padding-right:20px!important;
      }

      .modal.cierres-comerciales-modal{
        width:min(94vw,960px)!important;
        max-width:960px!important;
        max-height:88vh!important;
        margin:auto!important;
      }
      .cierres-modal-body{
        padding:18px 20px!important;
        overflow-x:hidden!important;
        overflow-y:auto!important;
      }
      .cierres-help{margin:0 0 16px;line-height:1.45}
      .cierres-list{display:grid;gap:10px}
      .cierre-card{
        display:grid;
        grid-template-columns:minmax(140px,1.1fr) minmax(150px,.75fr) minmax(200px,1.4fr) auto;
        gap:12px;
        align-items:end;
        padding:12px 14px;
        border:1px solid #e5e7e9;
        border-radius:12px;
        background:#fff;
      }
      .cierre-card .field{min-width:0}
      .cierre-card .field label{display:block;margin-bottom:6px}
      .cierre-comercial{
        min-height:42px;
        display:flex;
        align-items:center;
        padding:9px 11px;
        border:1px solid #e1e3e5;
        border-radius:9px;
        background:#f7f8f8;
        font-weight:700;
        overflow-wrap:anywhere;
      }
      .cierre-card input{width:100%;min-width:0}
      .cierre-save{min-height:42px;white-space:nowrap}
      @media(max-width:700px){
        .noc-switch-field{padding-top:4px}
        .noc-switch-label{
          min-height:58px;
          padding:10px 12px 10px 14px;
        }
        .noc-switch-copy strong{font-size:12px}
        .noc-switch-copy small{font-size:10px}
        .noc-report-actions{
          flex-direction:column;
          align-items:stretch;
          gap:9px;
          margin-top:6px;
        }
        .noc-secondary-action,.noc-generate-report{
          width:100%;
          justify-content:center;
          min-height:46px;
        }
        .modal.cierres-comerciales-modal{
          width:min(94vw,520px)!important;
          max-width:94vw!important;
          max-height:88vh!important;
          margin:auto!important;
        }
        .cierres-modal-body{padding:14px!important}
        .cierres-help{font-size:13px;margin-bottom:12px}
        .cierre-card{
          grid-template-columns:1fr;
          gap:9px;
          padding:14px;
          border-radius:14px;
        }
        .cierre-card .field label{font-size:11px}
        .cierre-save{width:100%}
      }
    `;
    document.head.appendChild(style);
  }

  async function cargarCierreComercial(comercial){
    if(!comercial)return null;
    const {data,error}=await NOC.API.db()
      .from("cierres_comerciales")
      .select("id,comercial,fecha_fin_registro,observaciones,created_at,updated_at")
      .eq("comercial",comercial)
      .maybeSingle();
    if(error)throw error;
    return data||null;
  }

  async function abrirCierresComerciales(){
    let comerciales=[];
    try{
      const clientes=await NOC.API.list("clientes",{select:"comercial"});
      comerciales=[...new Set((clientes||[]).map(c=>String(c.comercial||"").trim()).filter(Boolean))]
        .sort((a,b)=>a.localeCompare(b,"es",{sensitivity:"base"}));
    }catch(e){}

    let cierres=[];
    try{
      const {data,error}=await NOC.API.db().from("cierres_comerciales")
        .select("id,comercial,fecha_fin_registro,observaciones")
        .order("comercial",{ascending:true});
      if(error)throw error;
      cierres=data||[];
    }catch(e){
      return NOC.App.alertMessage("No se pudo abrir el control de cierres",String(e?.message||e||"Error desconocido"),"error");
    }

    const map=new Map(cierres.map(c=>[String(c.comercial),c]));
    asegurarEstiloCierres();
    NOC.App.modal(`
      <div class="modal-head">
        <strong>Control de registros comerciales</strong>
        <button class="icon-btn" onclick="NOC.App.closeModal()">×</button>
      </div>
      <div class="modal-body cierres-modal-body">
        <p class="muted cierres-help">Indica hasta qué fecha consideras ya registrado cada comercial. El día de cierre queda incluido; el siguiente informe normal empezará al día siguiente.</p>
        <div class="cierres-list">
          ${comerciales.map(c=>{
            const x=map.get(c)||{};
            const key=btoa(unescape(encodeURIComponent(c))).replace(/=/g,"");
            return `<div class="cierre-card">
              <div class="field"><label>Comercial</label><div class="cierre-comercial">${NOC.App.esc(c)}</div></div>
              <div class="field"><label>Registrado hasta</label><input id="cierreFecha_${key}" type="date" value="${x.fecha_fin_registro||""}"></div>
              <div class="field"><label>Observaciones</label><input id="cierreObs_${key}" value="${NOC.App.esc(x.observaciones||"")}" placeholder="Opcional"></div>
              <button class="btn btn-primary cierre-save" onclick="NOC.Informes.guardarCierreComercial('${encodeURIComponent(c)}')">Guardar</button>
            </div>`;
          }).join("")||`<div class="empty">No hay comerciales definidos en clientes.</div>`}
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn" onclick="NOC.App.closeModal()">Cerrar</button>
      </div>`,true,"cierres-comerciales-modal");
  }

  async function guardarCierreComercial(comercialEncoded){
    const comercial=decodeURIComponent(comercialEncoded);
    const key=btoa(unescape(encodeURIComponent(comercial))).replace(/=/g,"");
    const fecha=document.getElementById(`cierreFecha_${key}`)?.value||"";
    const observaciones=document.getElementById(`cierreObs_${key}`)?.value||"";
    try{
      const db=NOC.API.db();
      if(!fecha){
        const {error}=await db.from("cierres_comerciales").delete().eq("comercial",comercial);
        if(error)throw error;
        return NOC.App.toast(`Cierre eliminado para ${comercial}.`);
      }
      const {error}=await db.from("cierres_comerciales").upsert({
        comercial,
        fecha_fin_registro:fecha,
        observaciones:observaciones||null,
        updated_at:new Date().toISOString()
      },{onConflict:"comercial"});
      if(error)throw error;
      NOC.App.toast(`Cierre guardado para ${comercial}.`);
    }catch(e){
      NOC.App.alertMessage("No se pudo guardar",String(e?.message||e||"Error desconocido"),"error");
    }
  }

  function diaSiguienteISO(fecha){
    if(!fecha)return "";
    const d=new Date(fecha+"T12:00:00");
    d.setDate(d.getDate()+1);
    return d.toISOString().slice(0,10);
  }

  async function generarComercial(){
    const comercial=document.getElementById("repComercial").value.trim();
    const tipo=document.getElementById("repTipo").value;
    const desde=document.getElementById("repDesde").value;
    const hasta=document.getElementById("repHasta").value;
    const ignorarCierre=Boolean(document.getElementById("repIgnorarCierre")?.checked);
    if(!comercial||!desde||!hasta)return NOC.App.alertMessage("Faltan datos","Selecciona comercial y ambas fechas.","error");
    if(desde>hasta)return NOC.App.alertMessage("Periodo incorrecto","La fecha de inicio no puede ser posterior a la fecha fin.","error");

    NOC.App.modal(`
      <div class="modal-head">
        <strong>Gastos de envío</strong>
        <button class="icon-btn" onclick="NOC.App.closeModal()">×</button>
      </div>
      <div class="modal-body">
        <p>¿Quieres que el informe por comercial tenga en cuenta los gastos de envío dentro de la Base?</p>
        <p class="muted">El aspecto del informe será el mismo. Solo cambia el cálculo de la Base y su total.</p>
      </div>
      <div class="modal-foot" style="display:flex;gap:8px;justify-content:flex-end">
        <button class="btn" onclick="NOC.Informes.generarComercialConEnvio(false,${ignorarCierre})">Sin gastos de envío</button>
        <button class="btn btn-primary" onclick="NOC.Informes.generarComercialConEnvio(true,${ignorarCierre})">Con gastos de envío</button>
      </div>`,true);
  }

  async function generarComercialConEnvio(incluirEnvio,ignorarCierre=false){
    const comercial=document.getElementById("repComercial").value.trim();
    const tipo=document.getElementById("repTipo").value;
    const desdeSolicitado=document.getElementById("repDesde").value;
    const hasta=document.getElementById("repHasta").value;
    NOC.App.closeModal();

    let cierre=null;
    let desdeEfectivo=desdeSolicitado;
    if(!ignorarCierre){
      cierre=await cargarCierreComercial(comercial);
      if(cierre?.fecha_fin_registro){
        const siguiente=diaSiguienteISO(cierre.fecha_fin_registro);
        if(siguiente>desdeEfectivo)desdeEfectivo=siguiente;
      }
    }

    const tabla=tipo==="facturado"?"facturas":"proformas";
    const etiqueta=tipo==="facturado"?"Facturado":"Proformado";
    NOC.App.showProgress("Generando informe…",`${etiqueta} · ${comercial}`);
    try{
      // Facturado por comercial: la fecha de operación es el criterio principal
      // para todas las facturas (vinculadas a proforma o ventas directas).
      // Solo si falta fecha_operacion usamos fecha original como alternativa.
      // No filtramos por facturas.fecha en Supabase: puede ser fecha de importación.
      let data=[];
      for(let offset=0;;offset+=1000){
        let q=NOC.API.db().from(tabla)
          .select(tipo==="facturado"
            ?"id,numero,fecha,fecha_operacion,proforma_id,base_imponible,iva,recargo,total,clientes!inner(nombre_tienda,comercial)"
            :"id,numero,fecha,estado,base_imponible,iva,recargo,total,envio_precio,envio_cantidad,envio_descuento,clientes!inner(nombre_tienda,comercial)")
          .eq("clientes.comercial",comercial)
          .order("id",{ascending:true}).range(offset,offset+999);
        if(tipo==="proformado")q=q.gte("fecha",desdeEfectivo).lte("fecha",hasta).neq("estado","Cancelada");
        const {data:part,error}=await q;
        if(error)throw error;
        data.push(...(part||[]));
        if(!part||part.length<1000)break;
      }
      if(tipo==="facturado")data=data.filter(r=>{
        const fechaInforme=String(r.fecha_operacion||r.fecha||"").slice(0,10);
        return fechaInforme>=desdeEfectivo&&fechaInforme<=hasta;
      }).map(r=>({...r,fecha:r.fecha_operacion||r.fecha}));
      data.sort((a,b)=>String(a.fecha||"").localeCompare(String(b.fecha||""))||String(a.numero||"").localeCompare(String(b.numero||""),"es",{numeric:true}));

      // SIN GASTOS DE ENVÍO:
      // - Proformas: el porte contractual está guardado en la propia cabecera
      //   (envio_precio / envio_descuento), incluso en documentos históricos
      //   que no tienen una línea es_envio.
      // - Facturas: no existen esos campos; el porte se recupera de la línea
      //   de factura marcada es_envio=true.
      const envioPorDocumento=new Map();
      if(!incluirEnvio&&(data||[]).length&&tipo==="facturado"){
        const ids=(data||[]).map(r=>r.id);
        const lineasEnvio=[];
        for(let i=0;i<ids.length;i+=100){
          lineasEnvio.push(...await NOC.API.pages(()=>NOC.API.db().from("lineas_factura")
            .select("factura_id,precio_unitario,cantidad,descuento,es_envio")
            .in("factura_id",ids.slice(i,i+100)).eq("es_envio",true).order("id",{ascending:true})));
        }
        (lineasEnvio||[]).forEach(l=>{
          const neto=Number(l.precio_unitario||0)*Number(l.cantidad||0)*(1-Number(l.descuento||0)/100);
          const id=String(l.factura_id);
          envioPorDocumento.set(id,(envioPorDocumento.get(id)||0)+neto);
        });
      }

      currentRows=(data||[]).map(r=>{
        const baseOriginal=Number(r.base_imponible||0);
        const ivaOriginal=Number(r.iva||0);
        const reOriginal=Number(r.recargo||0);
        const totalOriginal=Number(r.total||0);

        let envioNeto=0;
        if(!incluirEnvio){
          envioNeto=tipo==="proformado"
            ? Number(r.envio_precio||0)*Math.max(1,Number(r.envio_cantidad||1))*(1-Number(r.envio_descuento||0)/100)
            : Number(envioPorDocumento.get(String(r.id))||0);
        }

        const baseNueva=incluirEnvio
          ? baseOriginal
          : Math.max(0,Math.round((baseOriginal-envioNeto+Number.EPSILON)*100)/100);

        // El informe debe mostrar importes coherentes CON/SIN porte, no solo
        // cambiar la Base dejando IVA/RE/Total antiguos.
        // Conservamos los tipos efectivos del documento y los aplicamos a la
        // nueva base (el envío usa la misma fiscalidad del documento).
        const ratio=baseOriginal>0?baseNueva/baseOriginal:1;
        const ivaNueva=incluirEnvio?ivaOriginal:Math.round((ivaOriginal*ratio+Number.EPSILON)*100)/100;
        const reNueva=incluirEnvio?reOriginal:Math.round((reOriginal*ratio+Number.EPSILON)*100)/100;
        const totalNuevo=incluirEnvio?totalOriginal:Math.round((baseNueva+ivaNueva+reNueva+Number.EPSILON)*100)/100;

        return {
          ...r,
          base_imponible_original:baseOriginal,
          iva_original:ivaOriginal,
          recargo_original:reOriginal,
          total_original:totalOriginal,
          envio_informe:envioNeto,
          base_imponible:baseNueva,
          iva:ivaNueva,
          recargo:reNueva,
          total:totalNuevo
        };
      });

      currentCriteria={
        report:"comercial",
        comercial,tipo,etiqueta,desde:desdeSolicitado,hasta,
        desdeEfectivo,
        cierreFecha:cierre?.fecha_fin_registro||"",
        ignorarCierre:Boolean(ignorarCierre),
        orden:"fecha",dir:"asc",
        incluirEnvio:Boolean(incluirEnvio)
      };
      NOC.App.hideProgress();
      drawCommercialResult();
    }catch(e){
      NOC.App.hideProgress();
      NOC.App.alertMessage("Error al generar informe","No se ha podido obtener el informe. "+(e.message||e),"error");
    }
  }

  function esParticularVentas(r){return String(r.clientes?.nombre_tienda||"").trim().toLocaleLowerCase("es")==="particular";}
  function origenVenta(r){
    const n=String(r.numero||"").trim().toUpperCase().replace(/^DEV-/ ,"");
    if(n==="F2026-0218")return "directa";
    if(n.startsWith("WEB"))return "web";
    if(n.startsWith("DIR"))return "directa";
    return esParticularVentas(r)?"sin_origen":"mayorista";
  }
  function etiquetaOrigen(origen){return ({web:"Web",directa:"Venta directa",mayorista:"Mayorista",sin_origen:"Particular sin origen identificado"})[origen]||"Otros";}
  function origenesDisponibles(tipo){return tipo==="particulares"?["web","directa"]:tipo==="mayorista"?["mayorista"]:["mayorista","web","directa"];}
  function actualizarOrigenesVentas(reset=false){
    const tipo=document.getElementById("ventasTipo").value, input=document.getElementById("ventasOrigen"), box=document.getElementById("ventasOrigenBotones");
    const allowed=origenesDisponibles(tipo);
    let selected=reset||input.value==="todos"?allowed:input.value.split(",").filter(x=>allowed.includes(x));
    if(!selected.length)selected=allowed;
    input.value=selected.length===allowed.length?"todos":selected.join(",");
    box.innerHTML="";
    for(const key of ["todos",...allowed]){
      const active=key==="todos"?selected.length===allowed.length:selected.includes(key);
      const btn=document.createElement("button");btn.type="button";btn.className="btn "+(active?"btn-primary":"");btn.textContent=key==="todos"?"Todos los orígenes":etiquetaOrigen(key);btn.setAttribute("aria-pressed",String(active));
      btn.addEventListener("click",()=>{let next=key==="todos"?allowed:selected.includes(key)?selected.filter(x=>x!==key):[...selected,key];if(!next.length)return;input.value=next.join(",");actualizarOrigenesVentas(false);});box.appendChild(btn);
    }
  }
  function fechaVentas(r){
    const campo=currentCriteria?.fechaCampo==="expedicion"?"fecha_expedicion":"fecha_operacion";
    return r[campo]||r.fecha||"";
  }
  async function generarVentas(){
    const tipo=document.getElementById("ventasTipo").value;
    const origen=document.getElementById("ventasOrigen").value;
    const fechaCampo=document.getElementById("ventasFecha").value;
    const desde=document.getElementById("ventasDesde").value;
    const hasta=document.getElementById("ventasHasta").value;
    if(!desde||!hasta)return NOC.App.alertMessage("Faltan datos","Selecciona fecha de inicio y fecha fin.","error");
    if(desde>hasta)return NOC.App.alertMessage("Periodo incorrecto","La fecha de inicio no puede ser posterior a la fecha fin.","error");
    const etiquetas={mayorista:"Mayorista",particulares:"Particulares",todas:"Todas las ventas"};
    const campo=fechaCampo==="expedicion"?"fecha_expedicion":"fecha_operacion";
    NOC.App.showProgress("Generando informe de ventas…",`${etiquetas[tipo]} · ${dateEs(desde)} a ${dateEs(hasta)}`);
    try{
      // El fallback a 'fecha' permite consultar facturas antiguas sin las dos fechas.
      // Filtrar en Supabase evita limitar el resultado a facturas emitidas en el mismo mes.
      const filtro=`and(${campo}.gte.${desde},${campo}.lte.${hasta}),and(${campo}.is.null,fecha.gte.${desde},fecha.lte.${hasta})`;
      const data=[];
      for(let offset=0;;offset+=500){
        const {data:page,error}=await NOC.API.db().from("facturas")
          .select("id,numero,fecha,fecha_operacion,fecha_expedicion,base_imponible,iva,recargo,total,proforma_id,observaciones,clientes(nombre,apellidos,nombre_tienda,localidad_facturacion),proformas(numero)")
          .or(filtro).order(campo,{ascending:true,nullsFirst:false}).order("numero",{ascending:true}).order("id",{ascending:true}).range(offset,offset+499);
        if(error)throw error;data.push(...(page||[]));if((page||[]).length<500)break;
      }
      const allowed=origenesDisponibles(tipo);
      const selected=origen==="todos"?allowed:origen.split(",").filter(x=>allowed.includes(x));
      const unknown=tipo==="mayorista"?[]:data.filter(r=>origenVenta(r)==="sin_origen");
      const rows=data.filter(r=>selected.includes(origenVenta(r)));
      currentCriteria={report:"ventas",tipo,tipoEtiqueta:etiquetas[tipo],origen,origenEtiqueta:origen==="todos"?"Todos los orígenes":selected.map(etiquetaOrigen).join(" + "),sinOrigen:unknown.map(r=>({numero:r.numero,total:r.total})),fechaCampo,fechaEtiqueta:fechaCampo==="expedicion"?"Fecha expedición (factura)":"Fecha operación (proforma)",desde,hasta,orden:"fecha",dir:"asc"};
      currentRows=rows.sort((a,b)=>(fechaVentas(a)||"").localeCompare(fechaVentas(b)||"")||String(a.numero||"").localeCompare(String(b.numero||""),"es",{numeric:true}));
      NOC.App.hideProgress();
      drawVentasResult();
    }catch(e){
      NOC.App.hideProgress();
      NOC.App.alertMessage("Error al generar informe","No se ha podido obtener el informe de ventas. "+(e.message||e),"error");
    }
  }

  function comercialValue(r,key){
    return {
      fecha:r.fecha||"",
      numero:r.numero||"",
      tienda:r.clientes?.nombre_tienda||"",
      base:Number(r.base_imponible||0),
      iva:Number(r.iva||0),
      re:Number(r.recargo||0),
      total:Number(r.total||0)
    }[key];
  }

  function ordenarComercialResultado(key){
    if(!currentCriteria||currentCriteria.report!=="comercial")return;
    if(currentCriteria.orden===key)currentCriteria.dir=currentCriteria.dir==="asc"?"desc":"asc";
    else{currentCriteria.orden=key;currentCriteria.dir="asc"}

    const numeric=["base","iva","re","total"].includes(key);
    currentRows=[...currentRows].sort((a,b)=>{
      const av=comercialValue(a,key),bv=comercialValue(b,key);
      let cmp;
      if(numeric)cmp=Number(av||0)-Number(bv||0);
      else cmp=String(av??"").localeCompare(String(bv??""),"es",{numeric:true,sensitivity:"base"});
      return currentCriteria.dir==="desc"?-cmp:cmp;
    });
    drawCommercialResult();
  }

  function drawCommercialResult(){
    const box=document.getElementById("reportResult");
    const t=totals(currentRows),c=currentCriteria;
    box.style.display="";
    box.innerHTML=`
      <div class="report-head">
        <div><h2 style="margin-bottom:5px">Informe por comercial</h2><div class="muted"><strong>${NOC.App.esc(c.comercial)}</strong> · ${c.etiqueta} · ${dateEs(c.desde)} a ${dateEs(c.hasta)} · ${c.incluirEnvio===false?"Sin gastos de envío":"Con gastos de envío"}${c.ignorarCierre?" · Ignorando cierre":(c.cierreFecha?` · Registrado hasta ${dateEs(c.cierreFecha)} · Periodo efectivo desde ${dateEs(c.desdeEfectivo)}`:"")}</div></div>
        <div class="toolbar-right"><button class="btn" onclick="NOC.Informes.exportCsv()">Exportar CSV</button><button class="btn btn-primary" onclick="NOC.Informes.imprimir()">Imprimir / Guardar PDF</button></div>
      </div>
      <div class="table-wrap report-table-wrap"><table class="report-table">
        <thead><tr>
          ${[
            ["fecha","Fecha",""],
            ["numero",`Nº ${c.tipo==="facturado"?"factura":"proforma"}`,""],
            ["tienda","Tienda",""],
            ["base","Base","num"],
            ["iva","IVA","num"],
            ["re","RE","num"],
            ["total","Total","num"]
          ].map(([k,label,cls])=>{
            const active=c.orden===k;
            return `<th class="sortable-th ${active?"sort-active":""} ${cls}" onclick="NOC.Informes.ordenarComercialResultado('${k}')" title="Ordenar por ${NOC.App.esc(label)}">${NOC.App.esc(label)} <span class="sort-mark">${active?(c.dir==="asc"?"↑":"↓"):"↕"}</span></th>`;
          }).join("")}
        </tr></thead>
        <tbody>${currentRows.map(r=>`<tr><td>${dateEs(r.fecha)}</td><td><strong>${NOC.App.esc(r.numero)}</strong></td><td>${NOC.App.esc(r.clientes?.nombre_tienda||"")}</td><td class="num">${NOC.App.money(r.base_imponible)}</td><td class="num">${NOC.App.money(r.iva)}</td><td class="num">${NOC.App.money(r.recargo)}</td><td class="num"><strong>${NOC.App.money(r.total)}</strong></td></tr>`).join("") || `<tr><td colspan="7" class="empty">No hay documentos para este comercial en el periodo seleccionado.</td></tr>`}</tbody>
        ${currentRows.length?`<tfoot><tr class="report-total-row"><td colspan="3"><strong>TOTALES</strong></td><td class="num"><strong>${NOC.App.money(t.base)}</strong></td><td class="num"><strong>${NOC.App.money(t.iva)}</strong></td><td class="num"><strong>${NOC.App.money(t.re)}</strong></td><td class="num"><strong>${NOC.App.money(t.total)}</strong></td></tr></tfoot>`:""}
      </table></div><div class="report-count muted">${currentRows.length} documento(s)</div>`;
    guardarEstadoInforme();
    box.scrollIntoView({behavior:"smooth",block:"start"});
  }

  function webDato(r,campo){
    if(!String(r?.numero||"").toUpperCase().startsWith("WEB"))return "";
    const obs=String(r?.observaciones||"");
    const rx=new RegExp("(?:^|·)\\s*"+campo+":\\s*([^·]+)","i");
    return (obs.match(rx)||[])[1]?.trim()||"";
  }
  function clienteNombre(c,r){
    const web=webDato(r,"Cliente");
    if(web)return web;
    const personal=[c?.nombre,c?.apellidos].filter(Boolean).join(" ").trim();
    return personal||c?.nombre_tienda||"";
  }
  function clienteLocalidad(c,r){
    return webDato(r,"Localidad")||c?.localidad_facturacion||"";
  }

  function ventaValue(r,key){
    return {
      fecha:fechaVentas(r),
      origen:etiquetaOrigen(origenVenta(r)),
      numero:r.numero||"",
      cliente:clienteNombre(r.clientes,r),
      localidad:clienteLocalidad(r.clientes,r),
      base:Number(r.base_imponible||0),
      iva:Number(r.iva||0),
      re:Number(r.recargo||0),
      total:Number(r.total||0),
      proforma:r.proformas?.numero||"",
      tienda:r.clientes?.nombre_tienda||""
    }[key];
  }

  function ordenarVentasResultado(key){
    if(!currentCriteria||currentCriteria.report!=="ventas")return;
    if(currentCriteria.orden===key)currentCriteria.dir=currentCriteria.dir==="asc"?"desc":"asc";
    else{currentCriteria.orden=key;currentCriteria.dir="asc"}
    const numeric=["base","iva","re","total"].includes(key);
    currentRows=[...currentRows].sort((a,b)=>{
      const av=ventaValue(a,key),bv=ventaValue(b,key);
      const cmp=numeric?Number(av)-Number(bv):String(av??"").localeCompare(String(bv??""),"es",{numeric:true,sensitivity:"base"});
      return currentCriteria.dir==="desc"?-cmp:cmp;
    });
    drawVentasResult();
  }

  function drawVentasResult(){
    const box=document.getElementById("reportResult");
    const t=totals(currentRows),c=currentCriteria;
    box.style.display="";
    box.innerHTML=`
      <div class="report-head">
        <div>
          <div class="report-brand">NOC THE BRAND</div>
          <h2 style="margin:2px 0 5px">Informe de ventas · ${NOC.App.esc(c.tipoEtiqueta)}</h2>
          <div class="muted">${dateEs(c.desde)} a ${dateEs(c.hasta)} · ${NOC.App.esc(c.fechaEtiqueta||"Fecha")} · ${NOC.App.esc(c.origenEtiqueta||"Todos los orígenes")}</div>
        </div>
        <div class="toolbar-right"><button class="btn" onclick="NOC.Informes.exportCsv()">Exportar CSV</button><button class="btn btn-primary" onclick="NOC.Informes.imprimir()">Imprimir / Guardar PDF</button></div>
      </div>
      ${(c.sinOrigen||[]).length?`<p class="muted" role="status">Fuera del total por origen no identificado: ${c.sinOrigen.map(r=>NOC.App.esc(r.numero)+" ("+NOC.App.money(r.total)+")").join(", ")}. No se han modificado estas facturas.</p>`:""}
      <div class="table-wrap report-table-wrap"><table class="report-table report-sales-table">
        <thead><tr>${[
          ["fecha",NOC.App.esc(c.fechaEtiqueta||"Fecha"),""],["numero","Num Factura",""],["origen","Origen",""],["cliente","Cliente",""],["localidad","Localidad",""],
          ["base","Base","num"],["iva","IVA","num"],["re","RE","num"],["total","Total","num"],
          ["proforma","Num Prof",""],["tienda","Tienda",""]
        ].map(([k,label,cls])=>{const a=c.orden===k;return `<th class="sortable-th ${a?"sort-active":""} ${cls}" onclick="NOC.Informes.ordenarVentasResultado('${k}')">${label} <span class="sort-mark">${a?(c.dir==="asc"?"↑":"↓"):"↕"}</span></th>`}).join("")}</tr></thead>
        <tbody>${currentRows.map(r=>`<tr>
          <td>${dateEs(fechaVentas(r))}</td>
          <td><strong>${NOC.App.esc(r.numero)}</strong></td>
          <td>${NOC.App.esc(etiquetaOrigen(origenVenta(r)))}</td>
          <td>${NOC.App.esc(clienteNombre(r.clientes,r))}</td>
          <td>${NOC.App.esc(clienteLocalidad(r.clientes,r))}</td>
          <td class="num">${NOC.App.money(r.base_imponible)}</td>
          <td class="num">${NOC.App.money(r.iva)}</td>
          <td class="num">${NOC.App.money(r.recargo)}</td>
          <td class="num"><strong>${NOC.App.money(r.total)}</strong></td>
          <td>${NOC.App.esc(r.proformas?.numero||"")}</td>
          <td>${NOC.App.esc(r.clientes?.nombre_tienda||"")}</td>
        </tr>`).join("") || `<tr><td colspan="11" class="empty">No hay facturas en el periodo seleccionado.</td></tr>`}</tbody>
        ${currentRows.length?`<tfoot><tr class="report-total-row">
          <td colspan="5"><strong>TOTALES</strong></td>
          <td class="num"><strong>${NOC.App.money(t.base)}</strong></td>
          <td class="num"><strong>${NOC.App.money(t.iva)}</strong></td>
          <td class="num"><strong>${NOC.App.money(t.re)}</strong></td>
          <td class="num"><strong>${NOC.App.money(t.total)}</strong></td>
          <td colspan="2"></td>
        </tr></tfoot>`:""}
      </table></div><div class="report-count muted">${currentRows.length} factura(s)</div>`;
    guardarEstadoInforme();
    box.scrollIntoView({behavior:"smooth",block:"start"});
  }

  function exportCsv(){
    if(currentCriteria?.modern){const c=currentCriteria;const rows=[["Desde",c.desde,"Hasta",c.hasta,"Comparación desde",c.prevD,"Hasta",c.prevH],cliCols.map(x=>x[1]),...currentRows.map(r=>cliCols.map(([k])=>{const v=r[k];return typeof v==='number'?String(v).replace('.',','):String(v??'').replace(/^[=+@-]/,"'$&");}))];downloadBlob(`clientes_${c.desde}_${c.hasta}.csv`,"\uFEFF"+rows.map(r=>r.map(csvCell).join(';')).join('\r\n'),'text/csv;charset=utf-8');return;}

    if(!currentCriteria||!currentRows.length)return NOC.App.alertMessage("Sin datos","No hay registros que exportar.","info");
    if(currentCriteria.report==="clientes_inactivos"){
      const cols=["tienda","ultimaProforma","fechaProforma","ultimaFactura"];
      const lines=[cols.map(k=>csvCell(clienteColumnDefs[k]?.label||k)).join(";")];
      currentRows.forEach(r=>lines.push(cols.map(k=>{
        let val=clienteValue(r,k);
        if(k==="fechaProforma")val=dateEs(val);
        return csvCell(val);
      }).join(";")));
      downloadBlob(`clientes_inactivos_${currentCriteria.meses}_meses_${isoToday()}.csv`,"\uFEFF"+lines.join("\r\n"),"text/csv;charset=utf-8");
      return NOC.App.alertMessage("Exportación finalizada",`${currentRows.length} cliente(s) exportados a CSV.`,"success");
    }

    if(currentCriteria.report==="clientes"){
      const cols=Object.keys(clienteColumnDefs);
      const lines=[cols.map(k=>csvCell(clienteColumnDefs[k].label)).join(";")];
      currentRows.forEach(r=>lines.push(cols.map(k=>{
        let val=clienteValue(r,k);
        if(["fechaProforma","fechaFactura","ultimaActividad"].includes(k))val=dateEs(val);
        return csvCell(val);
      }).join(";")));
      downloadBlob(`informe_clientes_${isoToday()}.csv`,"\uFEFF"+lines.join("\r\n"),"text/csv;charset=utf-8");
      return NOC.App.alertMessage("Exportación finalizada",`${currentRows.length} cliente(s) exportados a CSV.`,"success");
    }

    if(currentCriteria.report==="proformas"){
      const c=currentCriteria,cols=c.columns||[];
      const headers=cols.map(k=>proformaColumnDefs[k]?.label||k);
      const lines=[headers.map(csvCell).join(";")];
      currentRows.forEach(r=>lines.push(cols.map(k=>{
        let v=proformaValue(r,k);
        if(k==="fecha")v=dateEs(v);
        if(["base","iva","re","total"].includes(k))v=Number(v||0).toFixed(2).replace(".",",");
        return csvCell(v);
      }).join(";")));
      const t=totals(currentRows);
      lines.push(cols.map((k,i)=>{
        if(k==="base")return csvCell(t.base.toFixed(2).replace(".",","));
        if(k==="iva")return csvCell(t.iva.toFixed(2).replace(".",","));
        if(k==="re")return csvCell(t.re.toFixed(2).replace(".",","));
        if(k==="total")return csvCell(t.total.toFixed(2).replace(".",","));
        return csvCell(i===0?"TOTALES":"");
      }).join(";"));
      downloadBlob(`informe_proformas_${c.desde||"inicio"}_${c.hasta||"fin"}.csv`,"\uFEFF"+lines.join("\r\n"),"text/csv;charset=utf-8");
      return NOC.App.alertMessage("Exportación finalizada",`${currentRows.length} proforma(s) exportadas a CSV.`,"success");
    }

    if(currentCriteria.report==="fiscal3000"){
      const headers=["Tienda","Cliente","CIF/NIF","Localidad","Provincia","Trimestre","Factura","Fecha","Base","IVA","RE","Total"];
      const lines=[headers.map(csvCell).join(";")];
      currentRows.forEach(r=>r.trimestres.forEach(tr=>tr.facturas.forEach(f=>lines.push([
        r.tienda,r.cliente,r.cif,r.localidad,r.provincia,`${tr.n}T`,f.numero,dateEs(f.fecha),
        f.base.toFixed(2).replace(".",","),f.iva.toFixed(2).replace(".",","),f.re.toFixed(2).replace(".",","),f.total.toFixed(2).replace(".",",")
      ].map(csvCell).join(";")))));
      downloadBlob(`modelo_347_detalle_${currentCriteria.year}.csv`,"\uFEFF"+lines.join("\r\n"),"text/csv;charset=utf-8");
      return NOC.App.alertMessage("Exportación finalizada",`${currentRows.length} tienda(s) exportadas con detalle trimestral.`,"success");
    }

    if(currentCriteria.report==="articulos_detalle"){
      const headers=["Fecha","Documento","Tienda","Cantidad","Precio","Dto. %","Importe","Fecha lanzamiento"];
      const lines=[headers.map(csvCell).join(";")];
      currentRows.forEach(r=>lines.push([dateEs(r.fecha),r.proforma,r.tienda,
        Number(r.cantidad||0).toString().replace(".",","),Number(r.precio||0).toFixed(2).replace(".",","),
        Number(r.descuento||0).toString().replace(".",","),Number(r.importe||0).toFixed(2).replace(".",","),currentCriteria.lanzamiento||"Sin identificar"
      ].map(csvCell).join(";")));
      downloadBlob(`detalle_articulo_${currentCriteria.articulo||"articulo"}_${isoToday()}.csv`,"\uFEFF"+lines.join("\r\n"),"text/csv;charset=utf-8");
      return NOC.App.alertMessage("Exportación finalizada",`${currentRows.length} línea(s) exportadas.`,"success");
    }

    if(currentCriteria.report==="articulos"){
      const headers=["Artículo","Tipo","Fábrica","Fecha lanzamiento","Unidades netas","Facturado sin IVA"];
      const lines=[headers.map(csvCell).join(";")];
      currentRows.forEach(r=>lines.push([
        r.articulo,r.tipo,r.fabrica,r.lanzamiento||"Sin identificar",
        Number(r.unidades||0).toString().replace(".",","),
        Number(r.facturado||0).toFixed(2).replace(".",",")
      ].map(csvCell).join(";")));
      const totalU=currentRows.reduce((a,r)=>a+Number(r.unidades||0),0);
      const totalF=currentRows.reduce((a,r)=>a+Number(r.facturado||0),0);
      lines.push(["","","","TOTALES",String(totalU).replace(".",","),totalF.toFixed(2).replace(".",",")].map(csvCell).join(";"));
      downloadBlob(`informe_articulos_${currentCriteria.desde||"inicio"}_${currentCriteria.hasta||"fin"}.csv`,"\uFEFF"+lines.join("\r\n"),"text/csv;charset=utf-8");
      return NOC.App.alertMessage("Exportación finalizada",`${currentRows.length} artículo(s) exportados a CSV.`,"success");
    }

    const t=totals(currentRows);

    if(currentCriteria.report==="ventas"){
      const headers=[currentCriteria.fechaEtiqueta||"Fecha","Fecha operación (proforma)","Fecha expedición (factura)","Origen","Num Factura","Cliente","Localidad","Base","IVA","RE","Total","Num Prof","Tienda"];
      const lines=[headers.map(csvCell).join(";")];
      currentRows.forEach(r=>lines.push([
        dateEs(fechaVentas(r)),dateEs(r.fecha_operacion||r.fecha),dateEs(r.fecha_expedicion||r.fecha),etiquetaOrigen(origenVenta(r)),r.numero,clienteNombre(r.clientes,r),clienteLocalidad(r.clientes,r),
        Number(r.base_imponible||0).toFixed(2).replace(".",","),
        Number(r.iva||0).toFixed(2).replace(".",","),
        Number(r.recargo||0).toFixed(2).replace(".",","),
        Number(r.total||0).toFixed(2).replace(".",","),
        r.proformas?.numero||"",r.clientes?.nombre_tienda||""
      ].map(csvCell).join(";")));
      lines.push(["","","","","","","TOTALES",
        t.base.toFixed(2).replace(".",","),t.iva.toFixed(2).replace(".",","),
        t.re.toFixed(2).replace(".",","),t.total.toFixed(2).replace(".",","),"",""
      ].map(csvCell).join(";"));
      for(const r of currentCriteria.sinOrigen||[])lines.push(["","","","Fuera del total: origen no identificado",r.numero,"","","","","",Number(r.total||0).toFixed(2).replace(".",","),"",""].map(csvCell).join(";"));
      downloadBlob(`informe_ventas_${currentCriteria.tipo}_${currentCriteria.origen||"todos"}_${currentCriteria.fechaCampo||"operacion"}_${currentCriteria.desde}_${currentCriteria.hasta}.csv`,"\uFEFF"+lines.join("\r\n"),"text/csv;charset=utf-8");
      return NOC.App.alertMessage("Exportación finalizada",`${currentRows.length} factura(s) exportadas a CSV.`,"success");
    }

    const c=currentCriteria;
    const headers=["Fecha",`Nº ${c.tipo==="facturado"?"factura":"proforma"}`,"Tienda","Base","IVA","RE","Total"];
    const lines=[headers.map(csvCell).join(";")];
    currentRows.forEach(r=>lines.push([
      dateEs(r.fecha),r.numero,r.clientes?.nombre_tienda||"",
      Number(r.base_imponible||0).toFixed(2).replace(".",","),
      Number(r.iva||0).toFixed(2).replace(".",","),
      Number(r.recargo||0).toFixed(2).replace(".",","),
      Number(r.total||0).toFixed(2).replace(".",",")
    ].map(csvCell).join(";")));
    lines.push(["","","TOTALES",t.base.toFixed(2).replace(".",","),t.iva.toFixed(2).replace(".",","),t.re.toFixed(2).replace(".",","),t.total.toFixed(2).replace(".",",")].map(csvCell).join(";"));
    const safe=c.comercial.replace(/[^\p{L}\p{N}_-]+/gu,"_");
    downloadBlob(`informe_${c.tipo}_${safe}_${c.desde}_${c.hasta}.csv`,"\uFEFF"+lines.join("\r\n"),"text/csv;charset=utf-8");
    NOC.App.alertMessage("Exportación finalizada",`${currentRows.length} documento(s) exportados a CSV.`,"success");
  }

  function imprimir(){
    if(!currentCriteria||!currentRows.length)return NOC.App.alertMessage("Sin datos","No hay registros que imprimir.","info");
    const t=totals(currentRows),c=currentCriteria;
    const w=window.open("","_blank","width=1200,height=800");
    if(!w)return NOC.App.alertMessage("Ventana bloqueada","Permite ventanas emergentes para imprimir el informe.","error");

    if(c.modern){w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Informe de clientes</title><style>@page{size:A4 landscape;margin:10mm}body{font:10px Arial;color:#171717}h1{font-size:22px}table{width:100%;border-collapse:collapse}th,td{padding:5px;border-bottom:1px solid #ddd;text-align:left}thead{display:table-header-group}tr{break-inside:avoid}.article-report-metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.dash-metric-card{border:1px solid #ddd;padding:8px;break-inside:avoid}.dash-metric-value{font-size:16px;font-weight:bold}</style></head><body><b>NOC THE BRAND</b><h1>${currentRows.length===1?NOC.App.esc(currentRows[0].name):"Informe de clientes"}</h1><p>${dateEs(c.desde)} – ${dateEs(c.hasta)} · Comparación: ${dateEs(c.prevD)} – ${dateEs(c.prevH)}</p>${cliContent(true)}<script>window.onload=()=>window.print();</script></body></html>`);return w.document.close();}
    if(c.report==="clientes_inactivos"){
      const cols=["tienda","ultimaProforma","fechaProforma","ultimaFactura"];
      const th=cols.map(k=>`<th>${NOC.App.esc(clienteColumnDefs[k]?.label||k)}</th>`).join("");
      const body=currentRows.map(r=>`<tr>
        <td>${NOC.App.esc(r.tienda)}</td>
        <td>${NOC.App.esc(r.ultimaProforma)}</td>
        <td>${dateEs(r.fechaProforma)}</td>
        <td>${NOC.App.esc(r.ultimaFactura)}</td>
      </tr>`).join("");
      w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Clientes inactivos</title>
      <style>@page{size:A4 landscape;margin:10mm}body{font-family:Arial,sans-serif;font-size:9px;color:#171717}.brand{font-size:11px;font-weight:800;letter-spacing:2px}h1{font-size:18px;margin:4px 0 12px}table{width:100%;border-collapse:collapse}th{background:#eef3cf;text-align:left;padding:6px;border:1px solid #ddd}td{padding:6px;border:1px solid #e3e3e3}</style></head><body>
      <div class="brand">NOC THE BRAND</div><h1>Clientes sin compras en los últimos ${c.meses} meses</h1>
      <table><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table>
      <script>window.onload=()=>window.print();</script></body></html>`);
      return w.document.close();
    }

    if(c.report==="clientes"){
      const cols=Object.keys(clienteColumnDefs);
      const th=cols.map(k=>`<th>${NOC.App.esc(clienteColumnDefs[k].label)}</th>`).join("");
      const body=currentRows.map(r=>`<tr>${cols.map(k=>`<td>${clienteCellHtml(r,k)}</td>`).join("")}</tr>`).join("");
      w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Informe de Clientes</title>
      <style>@page{size:A4 landscape;margin:8mm}body{font-family:Arial,sans-serif;font-size:8px;color:#171717}.brand{font-size:11px;font-weight:800;letter-spacing:2px}h1{font-size:18px;margin:4px 0 12px}table{width:100%;border-collapse:collapse}th{background:#eef3cf;text-align:left;padding:5px;border:1px solid #ddd}td{padding:5px;border:1px solid #e3e3e3}</style></head><body>
      <div class="brand">NOC THE BRAND</div><h1>Informe general de Clientes</h1>
      <table><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table>
      <script>window.onload=()=>window.print();</script></body></html>`);
      return w.document.close();
    }

    if(c.report==="proformas"){
      const cols=c.columns||[];
      const t=totals(currentRows);
      const th=cols.map(k=>`<th>${NOC.App.esc(proformaColumnDefs[k]?.label||k)}</th>`).join("");
      const body=currentRows.map(r=>`<tr>${cols.map(k=>`<td class="${["base","iva","re","total"].includes(k)?"n":""}">${proformaCellHtml(r,k)}</td>`).join("")}</tr>`).join("");
      const foot=cols.map((k,i)=>{
        if(k==="base")return `<td class="n"><strong>${NOC.App.money(t.base)}</strong></td>`;
        if(k==="iva")return `<td class="n"><strong>${NOC.App.money(t.iva)}</strong></td>`;
        if(k==="re")return `<td class="n"><strong>${NOC.App.money(t.re)}</strong></td>`;
        if(k==="total")return `<td class="n"><strong>${NOC.App.money(t.total)}</strong></td>`;
        return `<td>${i===0?"<strong>TOTALES</strong>":""}</td>`;
      }).join("");
      w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Informe de Proformas</title>
      <style>@page{size:A4 landscape;margin:10mm}body{font-family:Arial,sans-serif;font-size:9px;color:#171717}.brand{font-size:11px;font-weight:800;letter-spacing:2px}h1{font-size:18px;margin:4px 0 12px}table{width:100%;border-collapse:collapse}th{background:#eef3cf;text-align:left;padding:6px;border:1px solid #ddd}td{padding:6px;border:1px solid #e3e3e3}.n{text-align:right}tfoot{font-weight:700}</style></head><body>
      <div class="brand">NOC THE BRAND</div><h1>Informe avanzado de Proformas</h1>
      <table><thead><tr>${th}</tr></thead><tbody>${body}</tbody><tfoot><tr>${foot}</tr></tfoot></table>
      <script>window.onload=()=>window.print();</script></body></html>`);
      return w.document.close();
    }

    if(c.report==="clientes_historial"){
      const docs=Array.isArray(c.docs)?c.docs:[],esFactura=c.tipo==="facturas",t=totals(docs);
      const docRows=docs.map(d=>`<tr><td>${dateEs(d.fecha)}</td><td>${NOC.App.esc(d.numero)}</td>${!esFactura?`<td>${NOC.App.esc(d.estado||"")}</td>`:""}<td class="n">${NOC.App.money(d.base_imponible)}</td><td class="n">${NOC.App.money(d.iva)}</td><td class="n">${NOC.App.money(d.recargo)}</td><td class="n">${NOC.App.money(d.total)}</td></tr>`).join("");
      const artRows=currentRows.map(r=>`<tr><td>${dateEs(r.fecha)}</td><td>${NOC.App.esc(r.documento)}</td>${!esFactura?`<td>${NOC.App.esc(r.estado||"")}</td>`:""}<td>${NOC.App.esc(r.articulo)}</td><td>${NOC.App.esc(r.tallaje||"")}</td><td class="n">${r.cantidad}</td><td class="n">${NOC.App.money(r.precio)}</td><td class="n">${r.descuento}%</td><td class="n">${NOC.App.money(r.importe)}</td></tr>`).join("");
      w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Cliente ${NOC.App.esc(c.cliente)}</title><style>@page{size:A4 landscape;margin:10mm}body{font-family:Arial,sans-serif;font-size:9px;color:#171717}.brand{font-size:11px;font-weight:800;letter-spacing:2px}h1{font-size:18px;margin:4px 0}.meta{color:#555;margin-bottom:14px}h2{font-size:12px;margin:16px 0 6px}table{width:100%;border-collapse:collapse}th{text-align:left;padding:5px;border-bottom:1px solid #bbb}td{padding:5px;border-bottom:1px solid #e5e5e5}.n{text-align:right}tfoot{font-weight:700}</style></head><body><div class="brand">NOC THE BRAND</div><h1>Cliente · ${NOC.App.esc(c.cliente)}</h1><div class="meta">${c.etiqueta} · ${dateEs(c.desde)} a ${dateEs(c.hasta)}</div><h2>Documentos</h2><table><thead><tr><th>Fecha</th><th>Documento</th>${!esFactura?"<th>Estado</th>":""}<th>Base</th><th>IVA</th><th>RE</th><th>Total</th></tr></thead><tbody>${docRows}</tbody><tfoot><tr><td colspan="${esFactura?2:3}">TOTALES</td><td class="n">${NOC.App.money(t.base)}</td><td class="n">${NOC.App.money(t.iva)}</td><td class="n">${NOC.App.money(t.re)}</td><td class="n">${NOC.App.money(t.total)}</td></tr></tfoot></table><h2>Artículos</h2><table><thead><tr><th>Fecha</th><th>Documento</th>${!esFactura?"<th>Estado</th>":""}<th>Artículo</th><th>Tallaje</th><th>Uds.</th><th>Precio</th><th>Dto.</th><th>Importe</th></tr></thead><tbody>${artRows}</tbody></table><script>window.onload=()=>window.print();</script></body></html>`);
      return w.document.close();
    }

    if(c.report==="fiscal3000"){
      const sections=currentRows.map(r=>`<section><h2>${NOC.App.esc(r.tienda)} <span>${NOC.App.esc(r.cif)}</span></h2><div class="annual">Total anual: ${NOC.App.money(r.total)}</div><table><thead><tr><th>Trimestre</th><th>Facturas</th><th class="n">Base</th><th class="n">IVA</th><th class="n">RE</th><th class="n">Total</th></tr></thead><tbody>${r.trimestres.map(tr=>`<tr><td><b>${tr.n}T</b></td><td>${tr.facturas.map(f=>`${NOC.App.esc(f.numero)} · ${dateEs(f.fecha)} · ${NOC.App.money(f.total)}`).join("<br>")||"—"}</td><td class="n">${NOC.App.money(tr.base)}</td><td class="n">${NOC.App.money(tr.iva)}</td><td class="n">${NOC.App.money(tr.re)}</td><td class="n"><b>${NOC.App.money(tr.total)}</b></td></tr>`).join("")}</tbody><tfoot><tr><td colspan="2"><b>TOTAL ANUAL · ${r.facturas} factura(s)</b></td><td class="n">${NOC.App.money(r.base)}</td><td class="n">${NOC.App.money(r.iva)}</td><td class="n">${NOC.App.money(r.re)}</td><td class="n"><b>${NOC.App.money(r.total)}</b></td></tr></tfoot></table></section>`).join("");
      w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Modelo 347 ${c.year}</title><style>@page{size:A4 landscape;margin:10mm}body{font-family:Arial,sans-serif;font-size:9px;color:#171717}.brand{font-size:11px;font-weight:800;letter-spacing:2px}h1{font-size:18px;margin:4px 0}.meta{color:#555;margin-bottom:14px}section{break-inside:avoid;margin:0 0 18px}h2{background:#111;color:#fff;padding:8px 10px;margin:0;font-size:12px}h2 span{font-weight:400;opacity:.7;margin-left:8px}.annual{text-align:right;font-weight:800;padding:5px 0}table{width:100%;border-collapse:collapse}th{text-align:left;padding:5px;border-bottom:1px solid #bbb}td{padding:5px;border-bottom:1px solid #e5e5e5;vertical-align:top}.n{text-align:right}tfoot{font-weight:700}</style></head><body><div class="brand">NOC THE BRAND</div><h1>Informe Modelo 347 · ${c.year}</h1><div class="meta">Operaciones anuales superiores a ${NOC.App.money(c.minimo)} · importe total con impuestos · desglose trimestral</div>${sections}<script>window.onload=()=>window.print();</script></body></html>`);
      return w.document.close();
    }

    if(c.report==="articulos_detalle"){
      const unidades=currentRows.reduce((a,r)=>a+Number(r.cantidad||0),0),importe=currentRows.reduce((a,r)=>a+Number(r.importe||0),0);
      const body=currentRows.map(r=>`<tr><td>${dateEs(r.fecha)}</td><td>${NOC.App.esc(r.proforma)}</td><td>${NOC.App.esc(r.tienda)}</td><td class="n">${r.cantidad}</td><td class="n">${NOC.App.money(r.precio)}</td><td class="n">${r.descuento}%</td><td class="n">${NOC.App.money(r.importe)}</td></tr>`).join("");
      w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Detalle artículo</title><style>@page{size:A4 landscape;margin:10mm}body{font-family:Arial,sans-serif;font-size:9px;color:#171717}.brand{font-size:11px;font-weight:800;letter-spacing:2px}h1{font-size:18px;margin:4px 0}.meta{color:#555;margin-bottom:14px}table{width:100%;border-collapse:collapse}th{text-align:left;padding:6px;border-bottom:1px solid #bbb}td{padding:6px;border-bottom:1px solid #e5e5e5}.n{text-align:right}</style></head><body><div class="brand">NOC THE BRAND</div><h1>Detalle · ${NOC.App.esc(c.articulo)}</h1><div class="meta">Lanzamiento: ${NOC.App.esc(c.lanzamiento||"Sin identificar")} · ${currentRows.length} línea(s) · ${unidades} unidades · ${NOC.App.money(importe)}</div><table><thead><tr><th>Fecha</th><th>Documento</th><th>Tienda</th><th>Cantidad</th><th>Precio</th><th>Dto.</th><th>Importe</th></tr></thead><tbody>${body}</tbody></table><script>window.onload=()=>window.print();</script></body></html>`);
      return w.document.close();
    }

    if(c.report==="articulos"){
      const totalU=currentRows.reduce((a,r)=>a+Number(r.unidades||0),0), totalF=currentRows.reduce((a,r)=>a+Number(r.facturado||0),0);
      const cols=[["articulo","Modelo"],["tipo","Tipo"],["fabrica","Fábrica"],["lanzamiento","Fecha lanzamiento"]];
      const body=currentRows.map(r=>`<tr>${cols.map(([k])=>`<td>${NOC.App.esc(r[k]||"—")}</td>`).join("")}<td class="n">${Number(r.unidades).toLocaleString("es-ES")}</td><td class="n">${NOC.App.money(r.facturado)}</td></tr>`).join("");
      w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Informe de artículos</title><style>@page{size:A4 landscape;margin:12mm}body{font:11px Arial,sans-serif;color:#171717}.brand{font-weight:bold;letter-spacing:2px}h1{font-size:22px;margin:6px 0}.meta{color:#555}.metrics{display:flex;gap:32px;border-block:1px solid #bbb;padding:12px 0;margin:16px 0}.metrics strong{display:block;font-size:20px}table{width:100%;border-collapse:collapse}thead{display:table-header-group}tr{break-inside:avoid}th,td{padding:6px;border-bottom:1px solid #ddd;text-align:left}th{background:#eee}.n{text-align:right}tfoot{display:table-row-group;font-weight:bold}</style></head><body><div class="brand">NOC THE BRAND</div><h1>Informe de artículos</h1><p class="meta">${NOC.App.esc(c.origenEtiqueta||"")} · ${c.desde?dateEs(c.desde):"Inicio"} a ${c.hasta?dateEs(c.hasta):"Fin"} · ${c.vista==="tallas"?"Por tallas":c.vista==="canal"?"Por modelo y canal":"Por modelo"}${c.tipo?" · "+NOC.App.esc(c.tipo):""}${c.fabrica?" · "+NOC.App.esc(c.fabrica):""}${c.lanzamiento?" · Lanzamiento: "+NOC.App.esc(c.lanzamiento):""}</p><div class="metrics"><div>Artículos lanzados ${c.desde&&c.hasta&&c.desde.slice(0,4)===c.hasta.slice(0,4)&&c.desde.endsWith("-01-01")&&c.hasta.endsWith("-12-31")?"en "+c.desde.slice(0,4):"en el periodo seleccionado"} (todos los canales)<strong>${c.lanzados??"—"}</strong></div><div>Modelos vendidos en el periodo (todas las colecciones)<strong>${new Set(currentRows.filter(r=>!r.sinDetalle).map(r=>r.modelo||r.articulo)).size}</strong></div><div>Unidades vendidas (netas de devoluciones)<strong>${totalU}</strong></div><div>Facturado sin IVA<strong>${NOC.App.money(totalF)}</strong></div></div><p>Lanzamientos según mes de catálogo y filtros de artículo, tipo, fábrica y lanzamiento, independientemente del canal. Modelos vendidos: incluye colecciones anteriores y del periodo, según filtros de venta. Facturas de los canales seleccionados. Sin impuestos ni portes. Líneas sin detalle identificable incluidas: ${c.sinDetalle||0}.</p><table><thead><tr>${cols.map(([,l])=>`<th>${l}</th>`).join("")}<th class="n">Unidades netas</th><th class="n">Facturado sin IVA</th></tr></thead><tbody>${body}</tbody><tfoot><tr><td colspan="${cols.length}">TOTALES</td><td class="n">${totalU}</td><td class="n">${NOC.App.money(totalF)}</td></tr></tfoot></table><script>window.onload=()=>window.print();</script></body></html>`);
      return w.document.close();
    }

    if(c.report==="ventas"){
      const bodyRows=currentRows.map(r=>`<tr>
        <td>${dateEs(fechaVentas(r))}</td><td>${NOC.App.esc(r.numero)}</td><td>${NOC.App.esc(etiquetaOrigen(origenVenta(r)))}</td><td>${NOC.App.esc(clienteNombre(r.clientes,r))}</td>
        <td>${NOC.App.esc(clienteLocalidad(r.clientes,r))}</td>
        <td class="n">${NOC.App.money(r.base_imponible)}</td><td class="n">${NOC.App.money(r.iva)}</td>
        <td class="n">${NOC.App.money(r.recargo)}</td><td class="n">${NOC.App.money(r.total)}</td>
        <td>${NOC.App.esc(r.proformas?.numero||"")}</td><td>${NOC.App.esc(r.clientes?.nombre_tienda||"")}</td></tr>`).join("");
      w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Informe de ventas</title>
      <style>@page{size:A4 landscape;margin:10mm}body{font-family:Arial,Helvetica,sans-serif;color:#171717;font-size:9px;margin:0}.brand{font-size:11px;font-weight:800;letter-spacing:2px;margin-bottom:4px}h1{font-size:20px;margin:0 0 5px}.meta{color:#555;margin-bottom:16px}table{width:100%;border-collapse:collapse}th{background:#eef3cf;text-align:left;padding:6px;border:1px solid #d8ddc8;font-size:8px}td{padding:6px;border:1px solid #e1e4e7}.n{text-align:right;white-space:nowrap}tfoot td{background:#f4f5f6;border-top:2px solid #111;font-weight:700}</style></head><body>
      <div class="brand">NOC THE BRAND</div><h1>Informe de ventas · ${NOC.App.esc(c.tipoEtiqueta)}</h1><div class="meta">${dateEs(c.desde)} a ${dateEs(c.hasta)} · ${NOC.App.esc(c.fechaEtiqueta||"Fecha")} · ${NOC.App.esc(c.origenEtiqueta||"Todos los orígenes")}</div>
      ${(c.sinOrigen||[]).length?`<p>Fuera del total por origen no identificado: ${c.sinOrigen.map(r=>NOC.App.esc(r.numero)+" ("+NOC.App.money(r.total)+")").join(", ")}</p>`:""}
      <table><thead><tr><th>${NOC.App.esc(c.fechaEtiqueta||"Fecha")}</th><th>Num Factura</th><th>Origen</th><th>Cliente</th><th>Localidad</th><th>Base</th><th>IVA</th><th>RE</th><th>Total</th><th>Num Prof</th><th>Tienda</th></tr></thead>
      <tbody>${bodyRows}</tbody><tfoot><tr><td colspan="5">TOTALES</td><td class="n">${NOC.App.money(t.base)}</td><td class="n">${NOC.App.money(t.iva)}</td><td class="n">${NOC.App.money(t.re)}</td><td class="n">${NOC.App.money(t.total)}</td><td colspan="2"></td></tr></tfoot></table>
      <script>window.onload=()=>window.print();</script></body></html>`);
      return w.document.close();
    }

    const bodyRows=currentRows.map(r=>`<tr><td>${dateEs(r.fecha)}</td><td>${NOC.App.esc(r.numero)}</td><td>${NOC.App.esc(r.clientes?.nombre_tienda||"")}</td><td class="n">${NOC.App.money(r.base_imponible)}</td><td class="n">${NOC.App.money(r.iva)}</td><td class="n">${NOC.App.money(r.recargo)}</td><td class="n"><strong>${NOC.App.money(r.total)}</strong></td></tr>`).join("");
    w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Informe ${NOC.App.esc(c.comercial)}</title>
      <style>@page{size:A4 landscape;margin:14mm}body{font-family:Arial,Helvetica,sans-serif;color:#171717;font-size:11px;margin:0}h1{font-size:22px;margin:0 0 5px}.meta{color:#555;margin-bottom:20px}table{width:100%;border-collapse:collapse}th{background:#eef3cf;text-align:left;padding:8px;border:1px solid #d8ddc8;font-size:10px}td{padding:8px;border:1px solid #e1e4e7}.n{text-align:right;white-space:nowrap}tfoot td{background:#f4f5f6;border-top:2px solid #111;font-weight:700}</style></head><body>
      <h1>Informe por comercial</h1><div class="meta"><strong>${NOC.App.esc(c.comercial)}</strong> · ${c.etiqueta} · ${dateEs(c.desde)} a ${dateEs(c.hasta)}</div>
      <table><thead><tr><th>Fecha</th><th>Nº ${c.tipo==="facturado"?"factura":"proforma"}</th><th>Tienda</th><th>Base</th><th>IVA</th><th>RE</th><th>Total</th></tr></thead><tbody>${bodyRows}</tbody><tfoot><tr><td colspan="3">TOTALES</td><td class="n">${NOC.App.money(t.base)}</td><td class="n">${NOC.App.money(t.iva)}</td><td class="n">${NOC.App.money(t.re)}</td><td class="n">${NOC.App.money(t.total)}</td></tr></tfoot></table>
      <script>window.onload=()=>window.print();</script></body></html>`);
    w.document.close();
  }

  document.addEventListener("visibilitychange",()=>{if(document.hidden)guardarEstadoInforme()});
  window.addEventListener("pagehide",guardarEstadoInforme);

  return{cliPeriod,cliChoices,cliSearch,cliCount,cliMark,cliView,cliSection,render,cambiarInforme,abrirCierresComerciales,guardarCierreComercial,generarComercial,generarComercialConEnvio,ordenarComercialResultado,generarVentas,actualizarOrigenesVentas,ordenarVentasResultado,generarProformas,limpiarProformas,ordenarProformasResultado,generarClientesHistorial,ordenarClientesHistorial,generarClientes,generarClientesInactivos,ordenarClientesResultado,ordenarClientesInactivos,actualizarVistaArticulos,generarArticulos,ordenarArticulosResultado,ordenarArticulosDetalleResultado,generarFiscal3000,ordenarFiscal3000Resultado,exportar347CsvSeparado,exportar347PdfSeparado,exportCsv,imprimir};
})();