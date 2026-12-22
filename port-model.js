/* Portfolio A / C cockpit controller. Requires engine.js and window.XECO_PAGE = "A" | "C". */
(function(){
  "use strict";
  var X = window.XECO;
  var ID = window.XECO_PAGE || "A";
  var run = ID === "A" ? X.runA : X.runC;
  var BASE = X.base[ID];
  var START = X.G.start, N = X.G.N;

  /* ============ DRIVERS ============ */
  var DRIVERS = [
    {id:"utilFactor", label:"Utilisation (vintage hrs)", min:0.6, max:1.3, step:0.01, val:BASE.utilFactor,
     fmt:function(v){return (8*v).toFixed(1)+" h/day";},
     hint:"Scales the utilisation ramp 6 → 7 → 7.5 → 8 h/day (mature = 8 h/day)"},
    {id:"multiple", label:"Fee multiple (M classes)", min:1.3, max:2.5, step:0.01, val:BASE.multiple,
     fmt:function(v){return v.toFixed(2)+"× (GP margin "+((1-1/v)*100).toFixed(1)+"%)";},
     hint:"Revenue = energy × tariff × multiple. Excel base 1.92×"+(ID==="A"?" (960 kW class 2.00× base, scales with it)":"")},
    {id:"flat", label:"Flat price — 7 kW class", min:2.5, max:5.0, step:0.02, val:BASE.flat==null?3.84:BASE.flat,
     fmt:function(v){return v.toFixed(2)+" /kWh";},
     hint:"120 × 7 kW units at a flat HKD/kWh price (not tariff-linked). Excel base 3.84", onlyC:true},
    {id:"elec0", label:"Electricity cost (base)", min:0.8, max:2.0, step:0.05, val:BASE.elec0,
     fmt:function(v){return v.toFixed(2)+" /kWh";},
     hint:"HKD/kWh in 2027 · +2%/yr inflation (slider below)"},
    {id:"einf", label:"Electricity inflation", min:0, max:0.05, step:0.0025, val:BASE.einf,
     fmt:function(v){return (v*100).toFixed(2)+"%/yr";},
     hint:"Tariff = base × (1 + inflation)^n"},
    {id:"disc", label:"Discount rate", min:0.06, max:0.15, step:0.005, val:BASE.disc,
     fmt:function(v){return (v*100).toFixed(1)+"%";},
     hint:"Used for GP-PV / NPV; not a cash-flow driver"}
  ].filter(function(d){ return !d.onlyC || ID === "C"; });

  var state = {};
  DRIVERS.forEach(function(d){ state[d.id] = d.val; });

  /* ============ FORMAT ============ */
  function m1(v){ return (v/1e6).toFixed(2)+"M"; }
  function money(v){ return (v/1e6).toFixed(2); }
  function pct(v,d){ return (v*100).toFixed(d==null?2:d)+"%"; }

  /* ============ CONTROLS ============ */
  var controlsEl = document.getElementById("controls");
  DRIVERS.forEach(function(d){
    var row = document.createElement("div"); row.className = "drv";
    row.innerHTML =
      '<div class="top"><label>'+d.label+'</label><span class="val" data-v="'+d.id+'">'+d.fmt(state[d.id])+'</span></div>'+
      '<input type="range" id="in_'+d.id+'" min="'+d.min+'" max="'+d.max+'" step="'+d.step+'" value="'+state[d.id]+'">'+
      '<div class="hint">'+d.hint+'</div>';
    controlsEl.appendChild(row);
    var inp = row.querySelector("input");
    inp.addEventListener("input", function(){
      state[d.id] = parseFloat(inp.value);
      document.querySelector('[data-v="'+d.id+'"]').textContent = d.fmt(state[d.id]);
      setPreset(null);
      refresh();
    });
  });
  function setControl(id, val){
    state[id] = val;
    var inp = document.getElementById("in_"+id);
    if(inp) inp.value = val;
    var lbl = document.querySelector('[data-v="'+id+'"]');
    var d = DRIVERS.filter(function(x){ return x.id === id; })[0];
    if(lbl && d) lbl.textContent = d.fmt(val);
  }
  function apply(obj){
    Object.keys(obj).forEach(function(k){ setControl(k, obj[k]); });
  }

  /* ============ PRESETS ============ */
  var presetBtns = document.querySelectorAll(".preset");
  function setPreset(name){
    presetBtns.forEach(function(b){ b.classList.toggle("on", b.getAttribute("data-scn") === name); });
    document.querySelectorAll("#scnTbl [data-scn]").forEach(function(el){
      el.classList.toggle("on", el.getAttribute("data-scn") === name);
    });
  }
  presetBtns.forEach(function(b){
    b.addEventListener("click", function(){
      var scn = b.getAttribute("data-scn");
      if(scn === "reset"){ apply(X.scenarios.base[ID]); setPreset("base"); }
      else if(X.scenarios[scn]){ apply(X.scenarios[scn][ID]); setPreset(scn); }
      refresh();
    });
  });

  /* ============ KPIs ============ */
  function tile(it){
    return '<div class="kpi '+it.cls+'"><div class="k">'+it.k+'</div><div class="v">'+it.v+'</div><div class="s">'+it.s+'</div></div>';
  }
  function renderKpis(r){
    var d = (state.disc*100).toFixed(1);
    var primary = [
      {k:"Revenue (10Y)", v:m1(r.totalRev), s:"Y1 "+m1(r.y1rev)+" → Y10 "+m1(r.y10rev), cls:""},
      {k:"Gross profit (10Y)", v:m1(r.totalGP), s:"GP margin "+pct(r.gpMargin,1)+" · revenue − electricity", cls:"pos"},
      {k:"GP-PV (8Y @ "+d+"%)", v:m1(r.gpPv8), s:"gross profit PV · not net of capex", cls:"pos"},
      {k:"GP-PV (10Y @ "+d+"%)", v:m1(r.gpPv10), s:"full 10-year window", cls:"pos"}
    ];
    var secondary = [
      {k:"Y1 revenue", v:m1(r.y1rev), s:"2027 · "+r.util[0].toFixed(1)+" h/day", cls:""},
      {k:"Mature-year revenue", v:m1(r.y10rev), s:"2036 · "+r.util[9].toFixed(1)+" h/day × "+r.installedKw.toLocaleString()+" kW", cls:""},
      {k:"Y1 energy", v:Math.round(r.y1energy/1000).toLocaleString()+" MWh", s:r.kweff.toFixed(0)+" kW_eff × 365 × 98%", cls:""},
      {k:"GP margin", v:pct(r.gpMargin,1), s:"GP ÷ revenue · "+r.unitMargin.toFixed(2)+" HKD/kWh (final yr)", cls:"pos"},
      {k:"GP-PV (4Y @ "+d+"%)", v:m1(r.gpPv4), s:"first 4 years", cls:""},
      {k:"GP-PV (3Y @ "+d+"%)", v:m1(r.gpPv3), s:"first 3 years", cls:""}
    ];
    document.getElementById("kpisPrimary").innerHTML = primary.map(tile).join("");
    document.getElementById("kpisSecondary").innerHTML = secondary.map(tile).join("");

    /* unit economics — mature year, per-kW view */
    var mat = N - 1;
    var eff = [
      {k:"Utilisation", v:r.util[mat].toFixed(2), s:"kWh / kW / day · mature year"},
      {k:"Unit margin", v:r.unitMargin.toFixed(2), s:"HKD / kWh · GP ÷ energy"},
      {k:"GP / kW / month", v:(r.gp[mat]/r.installedKw/12).toFixed(0), s:"HKD · mature year"},
      {k:"GP-PV / kW (10Y)", v:Math.round(r.gpPv10/r.installedKw).toLocaleString(), s:"HKD / kW · 10Y GP-PV ÷ installed kW"}
    ];
    document.getElementById("effGrid").innerHTML = eff.map(function(it){
      return '<div class="eff-cell"><span class="ek">'+it.k+'</span><span class="ev">'+it.v+'</span><span class="es">'+it.s+'</span></div>';
    }).join("");
  }

  /* ============ CHARTS ============ */
  function renderRg(r){
    var W=760,H=240,padL=52,padR=14,padT=14,padB=30;
    var iw=W-padL-padR, ih=H-padT-padB;
    var rev=r.rev, gp=r.gp;
    var maxV=Math.max.apply(null, rev.concat([1]));
    var svg='<svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="xMidYMid meet">';
    for(var g=0;g<=4;g++){
      var yy=padT+ih*g/4;
      svg+='<line x1="'+padL+'" y1="'+yy+'" x2="'+(W-padR)+'" y2="'+yy+'" stroke="rgba(124,197,255,.09)"/>';
      var val=maxV*(1-g/4);
      svg+='<text x="'+(padL-8)+'" y="'+(yy+3)+'" fill="#8D9AB5" font-size="9" font-family="ui-monospace,monospace" text-anchor="end">'+(val/1e6).toFixed(0)+'</text>';
    }
    function line(arr,color,wid){
      var pts=[];
      for(var i=0;i<arr.length;i++){
        var px=padL+iw*(i/(arr.length-1));
        var py=padT+ih*(1-arr[i]/maxV);
        pts.push(px.toFixed(1)+","+py.toFixed(1));
      }
      return '<polyline points="'+pts.join(" ")+'" fill="none" stroke="'+color+'" stroke-width="'+wid+'" stroke-linejoin="round" stroke-linecap="round"/>';
    }
    function area(arr){
      var pts=[padL.toFixed(1)+","+(padT+ih).toFixed(1)];
      for(var i=0;i<arr.length;i++){
        var px=padL+iw*(i/(arr.length-1));
        var py=padT+ih*(1-arr[i]/maxV);
        pts.push(px.toFixed(1)+","+py.toFixed(1));
      }
      pts.push((padL+iw).toFixed(1)+","+(padT+ih).toFixed(1));
      return '<polygon points="'+pts.join(" ")+'" fill="url(#garea)" opacity="0.5"/>';
    }
    svg+='<defs><linearGradient id="garea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E96FF" stop-opacity="0.5"/><stop offset="1" stop-color="#2E96FF" stop-opacity="0"/></linearGradient></defs>';
    svg+=area(rev);
    svg+=line(rev,"#2E96FF",2.4);
    svg+=line(gp,"#46D6E6",2.0);
    for(var k=0;k<rev.length;k++){
      var px2=padL+iw*(k/(rev.length-1));
      svg+='<text x="'+px2.toFixed(1)+'" y="'+(H-10)+'" fill="#8D9AB5" font-size="9" font-family="ui-monospace,monospace" text-anchor="middle">'+((START+k)+"").slice(2)+'</text>';
    }
    svg+='</svg>';
    document.getElementById("rgChart").innerHTML=svg;
  }

  function renderGp(r){
    var W=760,H=260,padL=52,padR=14,padT=14,padB=30;
    var iw=W-padL-padR, ih=H-padT-padB;
    var gp=r.gp, gpv=r.gpv;
    var maxV=Math.max.apply(null, gp.concat([1]));
    var bw=iw/gp.length;
    var svg='<svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="xMidYMid meet">';
    for(var g=0;g<=4;g++){
      var yy=padT+ih*g/4;
      svg+='<line x1="'+padL+'" y1="'+yy+'" x2="'+(W-padR)+'" y2="'+yy+'" stroke="rgba(124,197,255,.09)"/>';
      var val=maxV*(1-g/4);
      svg+='<text x="'+(padL-8)+'" y="'+(yy+3)+'" fill="#8D9AB5" font-size="9" font-family="ui-monospace,monospace" text-anchor="end">'+(val/1e6).toFixed(0)+'</text>';
    }
    for(var i=0;i<gp.length;i++){
      var cx=padL+bw*i;
      var x=cx+bw*0.20, w=bw*0.60;
      var h=ih*(gp[i]/maxV);
      var y=padT+ih-h;
      svg+='<rect x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+h.toFixed(1)+'" rx="2.5" fill="url(#gpos2)"/>';
      svg+='<text x="'+(cx+bw/2).toFixed(1)+'" y="'+(H-10)+'" fill="#8D9AB5" font-size="9" font-family="ui-monospace,monospace" text-anchor="middle">'+((START+i)+"").slice(2)+'</text>';
    }
    var pts=[];
    for(var j=0;j<gpv.length;j++){
      var px=padL+bw*j+bw/2;
      var py=padT+ih*(1-gpv[j]/maxV);
      pts.push(px.toFixed(1)+","+py.toFixed(1));
    }
    svg+='<polyline points="'+pts.join(" ")+'" fill="none" stroke="#39D98A" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>';
    for(var k2=0;k2<gpv.length;k2++){
      var parts=pts[k2].split(",");
      svg+='<circle cx="'+parts[0]+'" cy="'+parts[1]+'" r="2.6" fill="#0A1424" stroke="#39D98A" stroke-width="1.6"/>';
    }
    svg+='<defs><linearGradient id="gpos2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E96FF"/><stop offset="1" stop-color="#1B5FA8"/></linearGradient></defs>';
    svg+='</svg>';
    document.getElementById("gpChart").innerHTML=svg;
  }

  /* ============ SENSITIVITY / TORNADO (GP-PV 8Y) ============ */
  function tornadoDrivers(){
    var arr = [
      {id:"multiple", name:"Fee multiple", lo:function(s){return s.multiple*0.90;}, hi:function(s){return s.multiple*1.10;}},
      {id:"utilFactor", name:"Utilisation", lo:function(s){return s.utilFactor*0.85;}, hi:function(s){return s.utilFactor*1.15;}},
      {id:"elec0", name:"Electricity cost", lo:function(s){return s.elec0*0.90;}, hi:function(s){return s.elec0*1.10;}}
    ];
    if(ID === "C"){
      arr.push({id:"flat", name:"Flat price (7 kW)", lo:function(s){return s.flat*0.90;}, hi:function(s){return s.flat*1.10;}});
    }
    arr.push({id:"einf", name:"Electricity inflation", lo:function(s){return Math.max(0.005, s.einf-0.01);}, hi:function(s){return s.einf+0.01;}});
    arr.push({id:"disc", name:"Discount rate (±100bp)", lo:function(s){return Math.max(0.03, s.disc-0.01);}, hi:function(s){return s.disc+0.01;}});
    return arr;
  }
  function renderTornado(r){
    var base = r.gpPv8;
    var rows = [];
    tornadoDrivers().forEach(function(d){
      var sLo = Object.assign({}, state); sLo[d.id] = d.lo(state);
      var sHi = Object.assign({}, state); sHi[d.id] = d.hi(state);
      var lo = run(sLo).gpPv8, hi = run(sHi).gpPv8;
      rows.push({name:d.name, lo:lo, hi:hi, span:Math.abs(hi-lo)});
    });
    rows.sort(function(a,b){ return b.span-a.span; });
    var axisMin = base, axisMax = base;
    rows.forEach(function(rw){ axisMin = Math.min(axisMin, rw.lo, rw.hi); axisMax = Math.max(axisMax, rw.lo, rw.hi); });
    var pad = (axisMax-axisMin)*0.12 || 1e6;
    axisMin -= pad; axisMax += pad;
    function pos(v){ return ((v-axisMin)/(axisMax-axisMin))*100; }
    var html = "";
    rows.forEach(function(rw){
      var a = Math.min(rw.lo, rw.hi), b = Math.max(rw.lo, rw.hi);
      var L = pos(a), R = pos(b);
      html += '<div class="row"><div class="rl">'+rw.name+'</div>'+
        '<div class="track">'+
          '<div class="bar" style="left:'+L.toFixed(2)+'%;width:'+Math.max(R-L,0.6).toFixed(2)+'%;background:linear-gradient(90deg,rgba(255,107,122,.55),rgba(57,217,138,.55))"></div>'+
          '<div class="base" style="left:'+pos(base).toFixed(2)+'%"></div>'+
        '</div>'+
        '<div class="rv">'+(rw.span/1e6).toFixed(1)+'M</div></div>';
    });
    html += '<div class="row" style="margin-top:2px"><div></div>'+
      '<div style="display:flex;justify-content:space-between;font-family:var(--mono);font-size:9px;color:var(--dim)">'+
      '<span>'+m1(axisMin)+'</span><span>base '+m1(base)+'</span><span>'+m1(axisMax)+'</span></div><div></div></div>';
    document.getElementById("tornado").innerHTML = html;
  }

  /* ============ CLASS MIX — workbook charger detail table ============ */
  function renderClasses(r){
    var tb = document.querySelector("#classTbl tbody");
    var html = "";
    var sRevM = 0, sGpM = 0, sRevF = 0, sElecF = 0;
    r.rows.forEach(function(c, i){
      var revC = r.rowShare[i] * r.y10rev;
      sRevM += c.revCoefM; sGpM += c.gpCoefM; sRevF += c.revCoefF; sElecF += c.elecCoefF;
      var modeTxt = c.mode === "M" ? '<span class="chip-mode m">M · multiple</span>' : '<span class="chip-mode f">F · flat</span>';
      var priceTxt = c.mode === "M" ? c.price.toFixed(2)+"×" : c.price.toFixed(2)+" /kWh";
      html += '<tr>'+
        '<td>'+c.kw+' kW</td>'+
        '<td>'+c.units+'</td>'+
        '<td>'+c.kwhPerHour.toFixed(1)+'</td>'+
        '<td>'+c.installed.toLocaleString()+'</td>'+
        '<td>'+modeTxt+'</td>'+
        '<td>'+priceTxt+'</td>'+
        '<td>'+c.status+'</td>'+
        '<td>'+c.kweff.toFixed(1)+'</td>'+
        '<td>'+c.revCoefM.toFixed(1)+'</td>'+
        '<td>'+c.gpCoefM.toFixed(1)+'</td>'+
        '<td>'+c.revCoefF.toFixed(1)+'</td>'+
        '<td>'+c.elecCoefF.toFixed(1)+'</td>'+
        '<td>'+money(revC)+'</td>'+
        '<td>'+(r.rowShare[i]*100).toFixed(1)+'%</td>'+
      '</tr>';
    });
    html += '<tr class="tot"><td>Total</td><td>'+r.units+'</td><td>—</td><td>'+r.installedKw.toLocaleString()+'</td>'+
      '<td>—</td><td>—</td><td>—</td><td>'+r.kweff.toFixed(1)+'</td>'+
      '<td>'+sRevM.toFixed(1)+'</td><td>'+sGpM.toFixed(1)+'</td><td>'+sRevF.toFixed(1)+'</td><td>'+sElecF.toFixed(1)+'</td>'+
      '<td>'+money(r.y10rev)+'</td><td>100%</td></tr>';
    tb.innerHTML = html;
  }

  /* ============ 10-YEAR MODEL DETAIL — workbook ladder, years as columns ============ */
  function renderTable(r){
    var thead = document.querySelector("#modelTbl thead");
    var tbody = document.querySelector("#modelTbl tbody");
    var th = '<tr><th>Line item</th>';
    for(var y=0;y<N;y++) th += '<th>'+((START+y)+"")+'</th>';
    th += '<th>Total</th></tr>';
    thead.innerHTML = th;

    var rows = [];
    function add(name, fn, cls, totalFn){
      rows.push({name:name, fn:fn, cls:cls||"", total:totalFn||null});
    }
    add("Tariff HKD/kWh", function(i){ return r.tariff[i].toFixed(3); });
    add("Utilisation h/day", function(i){ return r.util[i].toFixed(1); });
    add("Energy sold kWh", function(i){ return Math.round(r.energy[i]).toLocaleString(); }, "", function(){ return Math.round(r.energy.reduce(function(a,b){return a+b;},0)).toLocaleString(); });
    add("Charging revenue", function(i){ return money(r.rev[i]); }, "", function(){ return money(r.totalRev); });
    add("Electricity cost", function(i){ return money(-r.elec[i]); }, "neg", function(){ return money(-r.elec.reduce(function(a,b){return a+b;},0)); });
    add("Gross profit GP", function(i){ return money(r.gp[i]); }, "pos", function(){ return money(r.totalGP); });
    add("Line loss", function(i){ return money(0); }, "", function(){ return money(0); });
    add("O&M", function(i){ return money(0); }, "", function(){ return money(0); });
    add("Rent", function(i){ return money(0); }, "", function(){ return money(0); });
    add("Deposit (±)", function(i){ return money(0); }, "", function(){ return money(0); });
    add("Capex (±)", function(i){ return money(0); }, "", function(){ return money(0); });
    add("Operating profit", function(i){ return money(r.gp[i]); }, "pos", function(){ return money(r.totalGP); });
    add("Project cash flow", function(i){ return money(r.gp[i]); }, "pos", function(){ return money(r.totalGP); });
    var cum = [], cc = 0;
    for(var k=0;k<N;k++){ cc += r.gp[k]; cum.push(cc); }
    add("Cumulative CF", function(i){ return money(cum[i]); }, "pos", function(){ return money(cum[N-1]); });
    add("GP-PV contribution", function(i){ return money(r.gpv[i]); }, "", function(){ return money(r.gpv.reduce(function(a,b){return a+b;},0)); });

    var html = "";
    rows.forEach(function(rw){
      html += '<tr><td class="name" style="font-weight:600">'+rw.name+'</td>';
      for(var i=0;i<N;i++) html += '<td'+(rw.cls?' class="'+rw.cls+'"':'')+'>'+rw.fn(i)+'</td>';
      html += '<td class="'+(rw.total?'':'')+'">'+(rw.total ? rw.total() : '—')+'</td></tr>';
    });
    tbody.innerHTML = html;
  }

  /* ============ KEY METRICS — workbook rows 34–46 ============ */
  function renderMetrics(r){
    var tb = document.querySelector("#keyTbl tbody");
    var d = (state.disc*100).toFixed(1);
    var tbd = '<span style="color:var(--dim)">TBD</span>';
    var rows = [
      ["Total installed kW", r.installedKw.toLocaleString(), "Σ units × rated kW"],
      ["First-year energy kWh", Math.round(r.y1energy).toLocaleString(), "Utilisation × 365 × (1−idle) × ΣkW_eff"],
      ["Total revenue (10Y)", money(r.totalRev)+" M", "Σ charging revenue, Y1–Y10, nominal HKD"],
      ["Gross profit GP (10Y)", money(r.totalGP)+" M", "Σ (revenue − electricity cost), nominal"],
      ["GP-PV (10Y @ "+d+"%)", money(r.gpPv10)+" M", "PV of gross profit · "+d+"% discount · 10 years"],
      ["GP-PV (8Y @ "+d+"%)", money(r.gpPv8)+" M", "PV of gross profit · "+d+"% discount · first 8 years"],
      ["GP-PV (4Y @ "+d+"%)", money(r.gpPv4)+" M", "PV of gross profit · "+d+"% discount · first 4 years"],
      ["GP-PV (3Y @ "+d+"%)", money(r.gpPv3)+" M", "PV of gross profit · "+d+"% discount · first 3 years"],
      ["Net Profit (10Y)", tbd, "Σ (GP − line loss − O&M − rent), nominal"],
      ["Net Profit PV (10Y @ "+d+"%)", tbd, "PV of net profit · "+d+"% discount · 10 years"],
      ["Project net cash flow (10Y)", money(r.projectNetCf)+" M", "Σ project CF after capex & deposit (unlevered)"],
      ["Project IRR (10Y)", '<span style="color:var(--dim)">TBD (needs capex)</span>', "IRR of project cash flow, incl. capex & deposit"]
    ];
    tb.innerHTML = rows.map(function(rw){
      return '<tr><td class="name">'+rw[0]+'</td><td>'+rw[1]+'</td>'+
        '<td style="text-align:left;font-family:\'Segoe UI\',system-ui,sans-serif;font-size:10.5px;color:var(--dim)">'+rw[2]+'</td></tr>';
    }).join("");
  }

  /* ============ FUND RETURN — workbook block, years as columns ============ */
  function renderFund(r){
    var f = r.fund;
    var thead = document.querySelector("#fundYrTbl thead");
    var tbody = document.querySelector("#fundYrTbl tbody");
    var th = '<tr><th>Line item</th>';
    for(var y=0;y<N;y++) th += '<th>'+((START+y)+"")+'</th>';
    th += '<th>Total</th></tr>';
    thead.innerHTML = th;

    var tbdCell = '<span style="color:var(--dim)">TBD</span>';
    var rows = [
      {name:"EV Project Revenue (memo = 2.5 × energy sold)", fn:function(i){ return money(f.evRevenue[i]); }, tot:function(){ return money(f.evRevenueTotal); }},
      {name:"Fixed Return (6.6% simple p.a.)", fn:function(){ return tbdCell; }, tot:function(){ return tbdCell; }},
      {name:"Revenue Return (3% of EV Project Revenue)", fn:function(i){ return money(f.revReturn[i]); }, tot:function(){ return money(f.revReturnTotal); }},
      {name:"Less: GP performance fee (20% of Rev Return)", fn:function(i){ return money(f.gpFeeArr[i]); }, cls:"neg", tot:function(){ return money(f.gpFeeTotal); }},
      {name:"Principal repayment (at maturity, assumed Y10)", fn:function(){ return tbdCell; }, tot:function(){ return tbdCell; }},
      {name:"Investor cash inflow", fn:function(i){ return money(f.inflows[i]); }, tot:function(){ return money(f.inflowsTotal); }},
      {name:"Investor net cash flow", fn:function(i){ return money(f.inflows[i]); }, tot:function(){ return money(f.inflowsTotal); }},
      {name:"Cumulative", fn:function(i){ return money(f.cum[i]); }, tot:function(){ return money(f.cum[N-1]); }}
    ];
    var html = "";
    rows.forEach(function(rw){
      html += '<tr><td class="name" style="font-weight:600">'+rw.name+'</td>';
      for(var i=0;i<N;i++) html += '<td'+(rw.cls?' class="'+rw.cls+'"':'')+'>'+rw.fn(i)+'</td>';
      html += '<td>'+rw.tot()+'</td></tr>';
    });
    tbody.innerHTML = html;
    document.getElementById("fundMeta").innerHTML =
      '<span><b>Fund IRR (10Y)</b> <span style="color:var(--dim)">TBD (needs capex)</span></span>'+
      '<span><b>Fund ROI (10Y total return / investment − 1)</b> <span style="color:var(--dim)">TBD (needs capex)</span></span>'+
      '<span><b>Capital contribution</b> = capex (not in source for this portfolio)</span>';
  }

  /* ============ REFRESH ============ */
  function refresh(){
    var r = run(state);
    renderKpis(r);
    renderRg(r);
    renderGp(r);
    renderTornado(r);
    renderClasses(r);
    renderMetrics(r);
    renderTable(r);
    renderFund(r);
  }
  refresh();
})();
