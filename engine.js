/* XECO Master Portfolio v2 — shared model engine (Portfolio A, Portfolio C, TKO).
   Mirrors the sheet formulas of "XECO Master Portfolio v2.xlsx" (2027 start · 10 years ·
   365 days · 8% discount · 93% efficiency · 2% idle · tariff +2%/yr · O&M +3%/yr). */
(function(root){
  "use strict";

  var G = {
    start:2027, N:10, days:365, idle:0.02, eff:0.93,
    disc:0.08, einf:0.02, ominf:0.03
  };

  /* ============ Portfolio A / C class tables (v2 workbook) ============ */
  var CLASSES = {
    A: [
      {kw:60,  units:2, mode:"M", price:1.92, label:"60 kW"},
      {kw:300, units:2, mode:"M", price:1.92, label:"300 kW"},
      {kw:180, units:3, mode:"M", price:1.92, label:"180 kW"},
      {kw:240, units:3, mode:"M", price:1.92, label:"240 kW"},
      {kw:360, units:2, mode:"M", price:1.92, label:"360 kW"},
      {kw:480, units:3, mode:"M", price:1.92, label:"480 kW"},
      {kw:960, units:1, mode:"M", price:2.00, label:"960 kW"}
    ],
    C: [
      {kw:7,   units:120, mode:"F", price:3.84, label:"7 kW (flat)"},
      {kw:30,  units:1,   mode:"F", price:0,    label:"30 kW (flat)"},
      {kw:60,  units:7,   mode:"M", price:1.92, label:"60 kW"},
      {kw:120, units:2,   mode:"M", price:1.92, label:"120 kW"},
      {kw:180, units:3,   mode:"M", price:1.92, label:"180 kW"},
      {kw:360, units:3,   mode:"M", price:1.92, label:"360 kW"},
      {kw:480, units:2,   mode:"M", price:1.92, label:"480 kW"}
    ]
  };
  var UTIL_AC = [6, 7, 7.5, 7.5, 7.5, 8, 8, 8, 8, 8];

  /* ============ TKO constants (mirror TKO sheet) ============ */
  var TKO = {
    kW:100,
    utilShape:[4, 5, 5, 5, 6, 6, 6, 6, 6, 6],
    ploss:0.03, om0:807050, dep:600000
  };

  /* ============ math ============ */
  function npv(rate, arr){
    var s = 0; for(var i=0;i<arr.length;i++) s += arr[i]/Math.pow(1+rate, i+1); return s;
  }
  function irr(cf){
    var lo=-0.95, hi=1.0;
    function f(r){ var s=0; for(var i=0;i<cf.length;i++) s += cf[i]/Math.pow(1+r,i); return s; }
    for(var k=0;k<220;k++){ var mid=(lo+hi)/2; if(f(mid)>0) lo=mid; else hi=mid; }
    return (lo+hi)/2;
  }
  function xirr(cf){
    var d0 = Date.UTC(G.start,0,1);
    var days = cf.map(function(_,i){ return (Date.UTC(G.start+i,0,1)-d0)/86400000; });
    function f(r){ var s=0; for(var i=0;i<cf.length;i++) s += cf[i]/Math.pow(1+r, days[i]/365); return s; }
    var lo=-0.95, hi=1.0;
    for(var k=0;k<220;k++){ var mid=(lo+hi)/2; if(f(mid)>0) lo=mid; else hi=mid; }
    return (lo+hi)/2;
  }

  /* ============ Portfolio A / C — GP-only model ============ */
  /* p = {utilFactor, elec0, multiple, flat (C only), einf, disc} */
  function runAC(id, p){
    p = p || {};
    var classes = CLASSES[id];
    var utilFactor = p.utilFactor==null ? 1 : p.utilFactor;
    var elec0 = p.elec0==null ? 1.3 : p.elec0;
    var multiple = p.multiple==null ? 1.92 : p.multiple;
    var flat7 = p.flat==null ? 3.84 : p.flat;
    var einf = p.einf==null ? G.einf : p.einf;
    var disc = p.disc==null ? G.disc : p.disc;
    var multRatio = multiple / 1.92;

    var rows = [], kweffSum = 0, revM = 0, revF = 0, installedKw = 0, units = 0;
    classes.forEach(function(c){
      var kwEff = c.units * c.kw * G.eff;
      var price;
      if(c.mode === "M"){ price = c.price * multRatio; revM += kwEff * price; }
      else { price = (c.kw === 7 ? flat7 : c.price); revF += kwEff * price; }
      kweffSum += kwEff;
      installedKw += c.units * c.kw;
      units += c.units;
      rows.push({
        kw:c.kw, label:c.label, units:c.units, installed:c.units*c.kw, kweff:kwEff,
        kwhPerHour:c.kw*G.eff, status:1,
        mode:c.mode, basePrice:c.price, price:price, revCoef:kwEff*price,
        revCoefM: c.mode==="M" ? kwEff*price : 0,
        gpCoefM:  c.mode==="M" ? kwEff*(price-1) : 0,
        revCoefF: c.mode==="F" ? kwEff*price : 0,
        elecCoefF: c.mode==="F" ? kwEff : 0
      });
    });

    var rev = [], gp = [], energy = [], tariff = [], elec = [], utilArr = [], gpv = [];
    for(var i=0;i<G.N;i++){
      var t = elec0 * Math.pow(1 + einf, i);
      var u = UTIL_AC[i] * utilFactor;
      var e = u * G.days * (1 - G.idle) * kweffSum;
      var r = u * G.days * (1 - G.idle) * (t * revM + revF);
      var ec = e * t;
      rev.push(r); gp.push(r - ec); energy.push(e); tariff.push(t); elec.push(ec); utilArr.push(u);
      gpv.push(gp[i] / Math.pow(1 + disc, i + 1));
    }
    var totalRev = rev.reduce(function(a,b){return a+b;}, 0);
    var totalGP = gp.reduce(function(a,b){return a+b;}, 0);
    var mature = G.N - 1;

    /* revenue/GP share by class (mature year) */
    var shares = rows.map(function(c){
      var revC = utilArr[mature] * G.days * (1 - G.idle) * (c.mode === "M" ? tariff[mature] * c.revCoef : c.revCoef);
      return revC;
    });
    var shareSum = shares.reduce(function(a,b){return a+b;}, 0) || 1;

    /* Fund Return per Term Sheet (workbook rows 52–62): Fixed 6.6% of capex (blank → 0),
       Revenue Return = 3% of EV Project Revenue (2.5 × energy sold), GP fee = −20% of it,
       principal at Y10 (blank → 0). IRR / ROI = TBD (needs capex). */
    var evRev = energy.map(function(e){ return 2.5*e; });
    var revReturn = energy.map(function(e){ return 0.03*2.5*e; });
    var gpFeeArr = revReturn.map(function(v){ return -0.2*v; });
    var revReturnTotal = revReturn.reduce(function(a,b){return a+b;}, 0);
    var gpFeeTotal = gpFeeArr.reduce(function(a,b){return a+b;}, 0);
    var fundInflows = revReturn.map(function(v,i){ return v + gpFeeArr[i]; });
    var fundCum = [], fc = 0;
    fundInflows.forEach(function(v){ fc += v; fundCum.push(fc); });

    return {
      id: id, params: {utilFactor:utilFactor, elec0:elec0, multiple:multiple, flat:flat7, einf:einf, disc:disc},
      rev: rev, gp: gp, energy: energy, tariff: tariff, elec: elec, util: utilArr, gpv: gpv,
      totalRev: totalRev, totalGP: totalGP,
      y1rev: rev[0], y10rev: rev[mature],
      y1energy: energy[0], matureEnergy: energy[mature],
      gpPv10: npv(disc, gp),
      gpPv8: npv(disc, gp.slice(0,8)),
      gpPv4: npv(disc, gp.slice(0,4)),
      gpPv3: npv(disc, gp.slice(0,3)),
      gpMargin: totalGP / totalRev,
      unitMargin: energy[mature] > 0 ? gp[mature] / energy[mature] : 0,
      installedKw: installedKw, kweff: kweffSum, units: units, rows: rows,
      rowShare: shares.map(function(v){ return v / shareSum; }),
      revM: revM, revF: revF,
      netProfit: null, netProfitPv: null,
      projectNetCf: totalGP, projectIrr: null,
      fund: {
        evRevenue: evRev, evRevenueTotal: evRev.reduce(function(a,b){return a+b;}, 0),
        revReturn: revReturn, gpFeeArr: gpFeeArr,
        fixed: null, fixedTotal: null, principal: null,
        revReturnTotal: revReturnTotal, gpFeeTotal: gpFeeTotal,
        inflows: fundInflows, inflowsTotal: revReturnTotal + gpFeeTotal,
        cum: fundCum, irr: null, roi: null
      }
    };
  }

  /* ============ TKO — full cash-flow model (mirror TKO cockpit) ============ */
  /* p = {qty, utilFactor, margin, elec0, capexTotal, rentMth, disc} */
  function runTKO(p){
    p = p || {};
    var s = {
      qty: p.qty==null ? 31 : p.qty,
      utilFactor: p.utilFactor==null ? 1 : p.utilFactor,
      margin: p.margin==null ? 1 - 1/1.7 : p.margin,
      elec0: p.elec0==null ? 1.5 : p.elec0,
      capexTotal: p.capexTotal==null ? 28352500 : p.capexTotal,
      rentMth: p.rentMth==null ? 114000 : p.rentMth,
      disc: p.disc==null ? 0.08 : p.disc
    };
    var N = G.N, cf = [], gp = [], rev = [], energy = [], cum = [], net = [], c = 0;
    var cap1 = s.capexTotal / 2, cap2 = s.capexTotal / 2;
    var fee = 1 / (1 - s.margin);
    for(var i=0;i<N;i++){
      var year = G.start + i;
      var util = TKO.utilShape[i] * s.utilFactor;
      var e = s.qty * (TKO.kW * G.eff) * G.days * (1 - G.idle) * util;
      var price = s.elec0 * Math.pow(1 + G.einf, i);
      var revenue = e * price * fee;
      var ecost = -e * price;
      var ploss = -e * TKO.ploss;
      var om = -TKO.om0 * Math.pow(1 + G.ominf, i);
      var rent = -s.rentMth * 12;
      var dep = i===0 ? -TKO.dep : (i===N-1 ? TKO.dep : 0);
      var cap = i===0 ? -cap1 : (i===1 ? -cap2 : 0);
      var flow = revenue + ecost + ploss + om + rent + dep + cap;
      c += flow;
      cf.push(flow); gp.push(revenue + ecost); rev.push(revenue); energy.push(e); cum.push(c);
      net.push(revenue + ecost + ploss + om + rent);
    }
    var irrV = xirr(cf);
    var gpPv10 = npv(s.disc, gp);
    var gpPv8 = npv(s.disc, gp.slice(0,8));
    var totalRev = rev.reduce(function(a,b){return a+b;}, 0);
    var totalGP = gp.reduce(function(a,b){return a+b;}, 0);
    var totalEnergy = energy.reduce(function(a,b){return a+b;}, 0);

    /* Fund Return per Term Sheet: fixed 6.6% p.a. + 3% of EV Project Revenue (2.5 HKD/kWh),
       20% GP performance fee on the revenue return, principal at Y10 */
    var fixed = s.capexTotal * 0.066;
    var revReturn = energy.map(function(e){ return 0.03 * 2.5 * e; });
    var gpFee = revReturn.map(function(v){ return -0.2 * v; });
    var inflows = rev.map(function(_,i){
      return fixed + revReturn[i] + gpFee[i] + (i === N-1 ? s.capexTotal : 0);
    });
    var investorCF = inflows.map(function(v,i){ return (i===0 ? -s.capexTotal : 0) + v; });
    var fundIrr = irr(investorCF);
    var totalInflow = inflows.reduce(function(a,b){return a+b;}, 0);
    var fundRoi = totalInflow / s.capexTotal - 1;

    return {
      id:"TKO", params:s, state:s,
      cf:cf, gp:gp, rev:rev, energy:energy, cum:cum, net:net,
      irr:irrV, gpPv:gpPv10, gpPv10:gpPv10, gpPv8:gpPv8,
      gpPv4:npv(s.disc, gp.slice(0,4)), gpPv3:npv(s.disc, gp.slice(0,3)),
      netPv:npv(s.disc, net), ev:npv(s.disc, cf), netCf:c,
      totalRev:totalRev, gpTotal:totalGP, totalGP:totalGP, totalEnergy:totalEnergy,
      installedKw:s.qty*TKO.kW,
      y1rev:rev[0], y10rev:rev[N-1],
      gpMargin:totalGP/totalRev,
      fund:{fixed:fixed, fixedTotal:fixed*N, revReturnTotal:revReturn.reduce(function(a,b){return a+b;},0),
            gpFeeTotal:gpFee.reduce(function(a,b){return a+b;},0),
            evRevenueTotal: 2.5*totalEnergy,
            principal:s.capexTotal, inflows:totalInflow, irr:fundIrr, roi:fundRoi, cf:investorCF}
    };
  }

  /* ============ default (Excel) parameters + scenario presets ============ */
  var BASE = {
    A:   {utilFactor:1, elec0:1.3, multiple:1.92, einf:0.02, disc:0.08},
    C:   {utilFactor:1, elec0:1.3, multiple:1.92, flat:3.84, einf:0.02, disc:0.08},
    TKO: {qty:31, utilFactor:1, margin:1 - 1/1.7, elec0:1.5, capexTotal:28352500, rentMth:114000, disc:0.08}
  };
  var SCEN = {
    base: BASE,
    down: {
      A:   {utilFactor:0.80, elec0:1.55, multiple:1.60, einf:0.02, disc:0.09},
      C:   {utilFactor:0.80, elec0:1.55, multiple:1.60, flat:3.20, einf:0.02, disc:0.09},
      TKO: {qty:31, utilFactor:0.80, margin:0.33333, elec0:1.8, capexTotal:30000000, rentMth:120000, disc:0.09}
    },
    up: {
      A:   {utilFactor:1.15, elec0:1.15, multiple:2.10, einf:0.02, disc:0.07},
      C:   {utilFactor:1.15, elec0:1.15, multiple:2.10, flat:4.40, einf:0.02, disc:0.07},
      TKO: {qty:31, utilFactor:1.15, margin:0.47368, elec0:1.3, capexTotal:27000000, rentMth:108000, disc:0.07}
    }
  };

  root.XECO = {
    G:G, CLASSES:CLASSES, UTIL_AC:UTIL_AC, TKO:TKO,
    runA:function(p){ return runAC("A", p); },
    runC:function(p){ return runAC("C", p); },
    runTKO:runTKO,
    base:BASE, scenarios:SCEN,
    npv:npv, irr:irr, xirr:xirr
  };
})(typeof window !== "undefined" ? window : globalThis);
