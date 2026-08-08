
const FC = {
  '0%':'#64748b','23.6%':'#3b82f6','38.2%':'#10b981',
  '50%':'#f59e0b','61.8%':'#d97706','78.6%':'#ef4444','100%':'#64748b'
};
 
const PROMPT = `You are an expert Indian NSE stock market technical analyst specializing in Fibonacci Retracement as taught by Kishore of Trader's Circle.
 
Analyze this stock chart image carefully and apply this exact methodology:
 
RULES (follow every rule strictly):
1. Determine the dominant, most recent visible trend: UPTREND, DOWNTREND, or SIDEWAYS.
2. SIDEWAYS → tradable:false — Fibonacci does NOT work in sideways markets.
3. Identify the most recent COMPLETED swing move. DO NOT simply use the maximum and minimum numbers of the vertical y-axis scale. Look at the actual candle wicks and bodies to find the real peaks and troughs.
4. UPTREND: A = local swing LOW (start of move), B = local swing HIGH (end of move). Correction goes down from B toward A.
5. DOWNTREND: A = local swing HIGH (start of move), B = local swing LOW (end of move). Retracement goes up from B toward A.
6. The swing points A and B must reflect the actual candle wicks on the chart, not estimated rounded numbers from the empty axis grid boundaries.
7. Apply levels: 23.6%, 38.2%, 50%, 61.8% (Golden Ratio), 78.6%.
8. BUY ZONE = 38.2% to 50% range, especially when confluent with S&R.
9. STOP LOSS = below 61.8% level (for Uptrends) or above 61.8% level (for Downtrends).
10. Combine with Monthly/Weekly/Daily Support & Resistance for accuracy.
11. Estimate the number of candles/bars in the swing move from A to B. Return this as "swingDurationBars" in the JSON root (e.g. 25, 35, 45).
 
FOR yPercent: estimate each price level's vertical position on the chart as % from TOP of chart (0=top, 100=bottom). Look at the price axis and candles carefully.
 
Return ONLY valid raw JSON (no markdown, no backticks, no extra text):
{"trend":"UPTREND","tradable":true,"stockInfo":{"name":"STOCK NAME","timeframe":"1D","currentPrice":108.3},"swingPoints":{"A":{"label":"Swing Low","price":89,"yPercent":85},"B":{"label":"Swing High","price":117,"yPercent":45}},"swingDurationBars":35,"fibLevels":[{"level":"0%","price":117,"yPercent":45},{"level":"23.6%","price":110.39,"yPercent":54.4},{"level":"38.2%","price":106.3,"yPercent":60.2},{"level":"50%","price":103,"yPercent":65},{"level":"61.8%","price":99.7,"yPercent":69.8},{"level":"78.6%","price":95,"yPercent":76.5},{"level":"100%","price":89,"yPercent":85}],"tradeSetup":{"buyZone":{"from":103,"to":106.3,"confidence":"HIGH","reason":"Confluence of 38.2% to 50% retracement with local daily support zone."},"stopLoss":{"price":98.2,"reason":"Placed below the 61.8% Fibonacci support level."},"targets":[{"label":"Target 1","price":117,"gain":"+8%","expectedTimePeriod":"8-12 trading days"},{"label":"Target 2","price":125.1,"gain":"+15%","expectedTimePeriod":"15-20 trading days"}],"holdUntil":{"price":103,"condition":"Hold as long as price remains above 50% retracement level at 103."}},"supportResistance":[{"type":"SUPPORT","price":89,"strength":"STRONG","timeframe":"Daily","yPercent":85},{"type":"RESISTANCE","price":117,"strength":"MEDIUM","timeframe":"Daily","yPercent":45}],"analysis":{"character":"Stock cleared a previous consolidation and is now pullback-testing the breakout zone.","confluence":"The current price is at 108.31, hovering just above the 38.2% support at 106.30.","recommendation":"BUY","summary":"Stock is currently in a healthy pullback towards the 38.2% Fibonacci support at 106.30. Consider accumulation in the Buy Zone with a tight stop below the 61.8% level."}}`;
 
let app = { image:null, origB64:null, sendB64:null, sendMt:'image/jpeg', result:null };
 
function loadKey() {
  const k = localStorage.getItem('fib_gemini_key');
  if (k) {
    document.getElementById('api-key-input').value = k;
    document.getElementById('api-banner').classList.add('hidden');
  }
}
function saveKey() {
  const k = document.getElementById('api-key-input').value.trim();
  if (!k) { alert('Please enter your Gemini API key'); return; }
  localStorage.setItem('fib_gemini_key', k);
  document.getElementById('key-ok').style.display = 'block';
  setTimeout(() => document.getElementById('api-banner').classList.add('hidden'), 900);
}
function getKey() {
  return localStorage.getItem('fib_gemini_key') || document.getElementById('api-key-input').value.trim();
}
 
function compressImage(b64, mt) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const MAX_W = 1280;
      let w = img.naturalWidth, h = img.naturalHeight;
      if (w > MAX_W) { h = Math.round(h * MAX_W / w); w = MAX_W; }
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(img, 0, 0, w, h);
      const compressed = cv.toDataURL('image/jpeg', 0.82);
      const compB64 = compressed.split(',')[1];
      const origKB = Math.round(b64.length * 0.75 / 1024);
      const compKB = Math.round(compB64.length * 0.75 / 1024);
      document.getElementById('compress-info').style.display = 'block';
      document.getElementById('compress-info').textContent =
        `Image compressed: ${origKB}KB → ${compKB}KB (${w}×${h}px) ✓`;
      resolve({ b64: compB64, mt: 'image/jpeg' });
    };
    img.src = `data:${mt};base64,${b64}`;
  });
}
 
document.getElementById('dz').addEventListener('click', () => document.getElementById('fi').click());
document.getElementById('fi').addEventListener('change', e => e.target.files[0] && loadFile(e.target.files[0]));
const dz = document.getElementById('dz');
dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('drag'); });
dz.addEventListener('dragleave', () => dz.classList.remove('drag'));
dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('drag'); if (e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]); });
 
function loadFile(file) {
  if (!file.type.startsWith('image/')) { showErr('Please upload an image file (PNG, JPG, WebP)'); return; }
  const r = new FileReader();
  r.onload = e => {
    app = { image: e.target.result, origB64: e.target.result.split(',')[1], sendB64: null, sendMt: 'image/jpeg', result: null };
    document.getElementById('screen-upload').style.display = 'none';
    document.getElementById('screen-analysis').style.display = 'block';
    document.getElementById('cta-area').style.display = 'block';
    document.getElementById('results-section').style.display = 'none';
    document.getElementById('err-msg').style.display = 'none';
    document.getElementById('compress-info').style.display = 'none';
    document.getElementById('tbadge').style.display = 'none';
    document.getElementById('cname').textContent = file.name || 'Chart';
    document.getElementById('abtn').textContent = '⚡ Analyse';
    drawCanvas(null);
  };
  r.readAsDataURL(file);
}
 
function resetApp() {
  app = { image:null, origB64:null, sendB64:null, sendMt:'image/jpeg', result:null };
  document.getElementById('screen-upload').style.display = 'block';
  document.getElementById('screen-analysis').style.display = 'none';
  document.getElementById('fi').value = '';
  const cv = document.getElementById('chart-canvas');
  cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
}
 
function drawCanvas(result) {
  const cv = document.getElementById('chart-canvas'), ctx = cv.getContext('2d'), img = new Image();
  img.onload = () => {
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    ctx.drawImage(img, 0, 0);
    if (!result) return;
    const W = cv.width, H = cv.height;
 
    if (!result.tradable) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0,0,W,H);
      const fs = Math.max(18, W/30);
      ctx.font = `bold ${fs}px monospace`; ctx.fillStyle = '#f59e0b'; ctx.textAlign = 'center';
      ctx.fillText('⚠  SIDEWAYS MARKET — Fibonacci Not Applicable', W/2, H/2-fs);
      ctx.font = `${Math.max(12,W/52)}px monospace`; ctx.fillStyle = '#a1a1aa';
      ctx.fillText('Wait for a clearly trending market before using Fibonacci', W/2, H/2+22);
      ctx.textAlign = 'left'; return;
    }
 
    const f382 = result.fibLevels?.find(l=>l.level==='38.2%');
    const f50  = result.fibLevels?.find(l=>l.level==='50%');
    
    // Grid alignment constraints to avoid overlapping with TradingView price axis scale
    const xStart = W * 0.03;
    const xEnd = W * 0.91;

    if (f382?.yPercent!=null && f50?.yPercent!=null) {
      const y1=(Math.min(f382.yPercent,f50.yPercent)/100)*H, y2=(Math.max(f382.yPercent,f50.yPercent)/100)*H;
      ctx.fillStyle='rgba(16,185,129,0.11)'; ctx.fillRect(xStart,y1,xEnd-xStart,y2-y1);
      ctx.fillStyle='rgba(16,185,129,0.92)'; ctx.font=`bold ${Math.max(11,W/82)}px monospace`;
      ctx.fillText('◀ BUY ZONE', xStart + 8, (y1+y2)/2+5);
    }
 
    (result.fibLevels||[]).forEach(lv => {
      if (lv.yPercent==null) return;
      const y=(lv.yPercent/100)*H, c=FC[lv.level]||'#888';
      const isG=lv.level==='61.8%', isE=lv.level==='0%'||lv.level==='100%', isB=lv.level==='38.2%'||lv.level==='50%';
      
      ctx.beginPath(); ctx.moveTo(xStart,y); ctx.lineTo(xEnd,y);
      ctx.strokeStyle=c; ctx.lineWidth=isG?2.8:isB?2.2:1.5;
      ctx.setLineDash(isE?[]:isG?[]:[9,4]); ctx.globalAlpha=isE?.4:.88;
      ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha=1;
      
      const fs=Math.max(10,W/95), lbl=`${lv.level}  ₹${fmt(lv.price)}`;
      ctx.font=`${isG?'bold ':''}${fs}px monospace`;
      const tw=ctx.measureText(lbl).width;
      
      // Offset background card to be completely clear of scale boundaries
      const rectX = xEnd - tw - 12;
      ctx.fillStyle=c+'25'; ctx.fillRect(rectX, y-fs-3, tw+10, fs+8);
      ctx.fillStyle=c; ctx.textAlign='left'; ctx.fillText(lbl, rectX + 5, y-2);
    });
 
    (result.supportResistance||[]).slice(0,5).forEach(sr => {
      if (sr.yPercent==null) return;
      const y=(sr.yPercent/100)*H, c=sr.type==='RESISTANCE'?'#ef4444':'#3b82f6';
      
      ctx.beginPath(); ctx.moveTo(xStart,y); ctx.lineTo(xEnd,y);
      ctx.strokeStyle=c; ctx.lineWidth=sr.strength==='STRONG'?2.2:1.3;
      ctx.setLineDash([14,6]); ctx.globalAlpha=.62; ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha=1;
      
      ctx.font=`${Math.max(9,W/105)}px monospace`; ctx.fillStyle=c;
      ctx.fillText(`${sr.timeframe} ${sr.type==='RESISTANCE'?'R':'S'}  ₹${fmt(sr.price)}`, xStart + 8, y-3);
    });
 
    ctx.globalAlpha=.1; ctx.font=`bold ${Math.max(13,W/56)}px monospace`;
    ctx.fillStyle='#f59e0b'; ctx.textAlign='right';
    ctx.fillText('φ FIBTRACER', W-10, H-12); ctx.globalAlpha=1; ctx.textAlign='left';
  };
  img.src = app.image;
}
 
async function analyzeChart() {
  if (!app.origB64) return;
  const key = getKey();
  if (!key) {
    document.getElementById('api-banner').classList.remove('hidden');
    showErr('Please enter your Gemini API key in the banner above.');
    return;
  }
 
  const btn = document.getElementById('abtn'), ov = document.getElementById('ldo');
  const ldlbl = document.getElementById('ld-lbl');
  btn.disabled = true; btn.textContent = '⟳ Analysing...';
  ov.style.display = 'flex'; ldlbl.textContent = 'ANALYSING CHART';
  document.getElementById('err-msg').style.display = 'none';
  document.getElementById('cta-area').style.display = 'none';
  document.getElementById('results-section').style.display = 'none';
 
  try {
    const { b64, mt } = await compressImage(app.origB64, app.sendMt);
    app.sendB64 = b64; app.sendMt = mt;
 
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent?key=${key}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [
              { inline_data: { mime_type: mt, data: b64 } },
              { text: PROMPT }
            ]
          }]
        })
      }
    );
 
    const data = await res.json();
 
    if (!res.ok) {
      const errMsg = data.error?.message || `HTTP ${res.status}`;
      if (res.status === 400) throw new Error(`Setup Error — ${errMsg}. Check file format structure.`);
      if (res.status === 403) throw new Error(`Invalid API key value. Check token strings.`);
      if (res.status === 429) throw new Error(`Rate limit reached. Please wait 30 seconds and click Re-Analyse.`);
      throw new Error(errMsg);
    }
 
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!raw) throw new Error('API returned an empty analysis layout. Please try re-submitting.');
 
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('Could not parse layout markers. Try uploading a cleaner visual snippet.');
 
    app.result = JSON.parse(match[0]);
    
    // Recalculate Fibonacci levels and trade setup parameter logic to be 100% mathematically consistent
    recalculateFibonacciAndSetup(app.result);
    
    drawCanvas(app.result);
    renderResults(app.result);
 
  } catch (err) {
    let msg = err.message;
    if (msg.includes('429') || msg.includes('limit') || msg.includes('Quota')) {
      msg = 'Rate limit encountered. Google limits requests per minute on free tier keys. Please wait 30 seconds and click "⚡ START FIBONACCI ANALYSIS" again.';
    } else if (msg.includes('Failed to fetch') || msg.includes('NetworkError') || msg.includes('fetch')) {
      msg = 'Network connection timed out. Verify internet connection or try a different web browser window.';
    }
    showErr(msg);
    document.getElementById('cta-area').style.display = 'block';
  } finally {
    ov.style.display = 'none'; btn.disabled = false; btn.textContent = '⟳ Re-Analyse';
  }
}

function getTimeUnit(tf) {
  if (!tf) return "bars";
  const t = tf.toUpperCase();
  if (t === '1D' || t.includes('DAY')) return "trading days";
  if (t === '1W' || t.includes('WEEK')) return "weeks";
  if (t.includes('M') && !t.includes('MIN')) return "months";
  if (t.includes('H') || t.includes('HR')) return "hours";
  if (t.includes('MIN') || t === '15M' || t === '5M' || t === '1M') return "candles";
  return "bars";
}

function recalculateFibonacciAndSetup(r) {
  if (!r || !r.tradable || !r.swingPoints || !r.swingPoints.A || !r.swingPoints.B) return;

  const pA = Number(r.swingPoints.A.price);
  const pB = Number(r.swingPoints.B.price);
  const yA = Number(r.swingPoints.A.yPercent);
  const yB = Number(r.swingPoints.B.yPercent);
  const trend = r.trend;

  if (isNaN(pA) || isNaN(pB) || isNaN(yA) || isNaN(yB)) return;

  const currentPrice = Number(r.stockInfo?.currentPrice || pB);

  const ratios = [
    { level: '0%', r: 0 },
    { level: '23.6%', r: 0.236 },
    { level: '38.2%', r: 0.382 },
    { level: '50%', r: 0.5 },
    { level: '61.8%', r: 0.618 },
    { level: '78.6%', r: 0.786 },
    { level: '100%', r: 1 }
  ];

  r.fibLevels = ratios.map(item => {
    let price, yPercent;
    if (trend === 'UPTREND') {
      // Uptrend: Swing Point A is Low (100%), Swing Point B is High (0%)
      price = pB - (pB - pA) * item.r;
      yPercent = yB + (yA - yB) * item.r;
    } else {
      // Downtrend: Swing Point A is High (100%), Swing Point B is Low (0%)
      price = pB + (pA - pB) * item.r;
      yPercent = yB - (yB - yA) * item.r;
    }
    return {
      level: item.level,
      price: Math.round(price * 100) / 100,
      yPercent: Math.round(yPercent * 100) / 100
    };
  });

  const f0 = r.fibLevels.find(l => l.level === '0%');
  const f382 = r.fibLevels.find(l => l.level === '38.2%');
  const f50 = r.fibLevels.find(l => l.level === '50%');
  const f618 = r.fibLevels.find(l => l.level === '61.8%');
  const f100 = r.fibLevels.find(l => l.level === '100%');

  if (f0 && f382 && f50 && f618 && f100) {
    r.tradeSetup = r.tradeSetup || {};
    
    const unit = getTimeUnit(r.stockInfo?.timeframe);
    const bars = r.swingDurationBars || 20;

    const origTargets = r.tradeSetup.targets || [];
    const origT1 = origTargets[0] || {};
    const origT2 = origTargets[1] || {};

    const t1Period = origT1.expectedTimePeriod || origT1.timeframe || `Est. ${Math.max(3, Math.round(bars * 0.618))} ${unit}`;
    const t2Period = origT2.expectedTimePeriod || origT2.timeframe || `Est. ${Math.max(5, Math.round(bars * 1.272))} ${unit}`;

    if (trend === 'UPTREND') {
      r.tradeSetup.buyZone = {
        from: f50.price,
        to: f382.price,
        confidence: r.tradeSetup.buyZone?.confidence || "HIGH",
        reason: r.tradeSetup.buyZone?.reason || `Strong pullback support confluence zone between 38.2% (₹${fmt(f382.price)}) and 50% (₹${fmt(f50.price)}) retracement levels.`
      };

      const slPrice = Math.round((f618.price * 0.985) * 100) / 100;
      r.tradeSetup.stopLoss = {
        price: slPrice,
        reason: r.tradeSetup.stopLoss?.reason || `Placed strictly below the 61.8% golden ratio level (₹${fmt(f618.price)}) to manage trend invalidation.`
      };

      const t1 = f0.price;
      const t2 = Math.round((f0.price + (f0.price - f100.price) * 0.272) * 100) / 100;

      const g1 = currentPrice > 0 ? `+${Math.round(((t1 - currentPrice) / currentPrice) * 100)}%` : '+0%';
      const g2 = currentPrice > 0 ? `+${Math.round(((t2 - currentPrice) / currentPrice) * 100)}%` : '+0%';

      r.tradeSetup.targets = [
        { label: "Target 1 (Previous Swing High / 0%)", price: t1, gain: g1, expectedTimePeriod: t1Period },
        { label: "Target 2 (127.2% Fibonacci Extension)", price: t2, gain: g2, expectedTimePeriod: t2Period }
      ];

      r.tradeSetup.holdUntil = {
        price: f50.price,
        condition: `Hold position while price action remains supported above the 50% retracement level at ₹${fmt(f50.price)}.`
      };

    } else if (trend === 'DOWNTREND') {
      r.tradeSetup.buyZone = {
        from: f382.price,
        to: f50.price,
        confidence: r.tradeSetup.buyZone?.confidence || "MEDIUM",
        reason: r.tradeSetup.buyZone?.reason || `Rebound correction zone between 38.2% (₹${fmt(f382.price)}) and 50% (₹${fmt(f50.price)}) retracement levels. Watch for bearish rejection.`
      };

      const slPrice = Math.round((f618.price * 1.015) * 100) / 100;
      r.tradeSetup.stopLoss = {
        price: slPrice,
        reason: r.tradeSetup.stopLoss?.reason || `Placed safely above the key 61.8% Golden Ratio retracement level (₹${fmt(f618.price)}) to verify breakdown validation.`
      };

      const t1 = f0.price;
      const g1 = currentPrice > 0 ? `${Math.round(((t1 - currentPrice) / currentPrice) * 100)}%` : '0%';

      r.tradeSetup.targets = [
        { label: "Target 1 (Previous Swing Low / 0%)", price: t1, gain: g1, expectedTimePeriod: t1Period }
      ];

      r.tradeSetup.holdUntil = {
        price: f50.price,
        condition: `Maintain outlook as long as price action is structurally capped below the 50% retracement level at ₹${fmt(f50.price)}.`
      };
    }
  }
}
 
function renderResults(r) {
  const rec = r.analysis?.recommendation;
  const RS = {
    BUY:  {bg:'rgba(5,150,105,0.1)', br:'rgba(5,150,105,0.3)', c: 'var(--green)', e:'📈 BUY'},
    WAIT: {bg:'rgba(217,119,6,0.1)', br:'rgba(217,119,6,0.3)', c: 'var(--gold)', e:'⏳ WAIT'},
    AVOID:{bg:'rgba(220,38,38,0.1)',  br:'rgba(220,38,38,0.3)',  c: 'var(--red)', e:'🚫 AVOID'}
  };
  const rs = RS[rec] || RS.WAIT;
  const rc = document.getElementById('rec-card');
  rc.style.background = rs.bg; rc.style.borderColor = rs.br;
  const rv = document.getElementById('rec-val');
  rv.style.color = rs.c; rv.textContent = rs.e;
  document.getElementById('cur-price').textContent = `₹${fmt(r.stockInfo?.currentPrice)}`;
  document.getElementById('stf').textContent = (r.stockInfo?.name||'') + (r.stockInfo?.timeframe?' · '+r.stockInfo.timeframe:'');
 
  const badge = document.getElementById('tbadge');
  badge.style.display = 'inline-block';
  badge.className = 'tbadge '+(r.trend==='UPTREND'?'tup':r.trend==='DOWNTREND'?'tdn':'tsd');
  badge.textContent = (r.trend==='UPTREND'?'▲ ':r.trend==='DOWNTREND'?'▼ ':'→ ')+(r.trend||'');
  document.getElementById('cname').textContent = r.stockInfo?.name || 'Chart';
 
  const ts = r.tradeSetup;
  document.getElementById('tab-setup').innerHTML = ts ? `
    <div class="sc" style="background:rgba(5,150,105,0.05);border-color:rgba(5,150,105,0.25)">
      <div class="sl" style="color:var(--green)">📍 BUY ZONE</div>
      <div class="pr"><span class="pp">Entry From</span><span class="pval" style="color:var(--green)">₹${fmt(ts.buyZone?.from)}</span></div>
      <div class="pr"><span class="pp">Entry To</span><span class="pval" style="color:var(--green)">₹${fmt(ts.buyZone?.to)}</span></div>
      <div class="pn" style="background:rgba(5,150,105,0.05);color:var(--text)">${ts.buyZone?.reason||''}</div>
      ${ts.buyZone?.confidence?`<div style="text-align:right"><span class="cbadge" style="background:${ts.buyZone.confidence==='HIGH'?'rgba(5,150,105,0.15)':'rgba(217,119,6,0.15)'};color:${ts.buyZone.confidence==='HIGH'?'var(--green)':'var(--gold)'}">${ts.buyZone.confidence} CONFIDENCE</span></div>`:''}
    </div>
    <div class="sc" style="background:rgba(220,38,38,0.04);border-color:rgba(220,38,38,0.25)">
      <div class="sl" style="color:var(--red)">⛔ STOP LOSS</div>
      <div class="pr"><span class="pp">SL Price</span><span class="pval" style="color:var(--red);font-size:18px">₹${fmt(ts.stopLoss?.price)}</span></div>
      <div class="pn" style="background:rgba(220,38,38,0.03);color:var(--text)">${ts.stopLoss?.reason||''}</div>
    </div>
    <div style="margin-bottom:10px">
      <div style="font-size:9px;color:var(--blue);letter-spacing:2px;font-weight:700;margin-bottom:9px">🎯 PROFIT TARGETS</div>
      ${(ts.targets||[]).map(t=>`
        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 13px;margin-bottom:6px;background:rgba(37,99,235,0.05);border:1px solid rgba(37,99,235,0.2);border-radius:var(--radius)">
          <div style="display:flex;flex-direction:column;gap:4px">
            <span style="font-size:11px;color:var(--text2)">${t.label}</span>
            ${t.expectedTimePeriod ? `<span style="font-size:10px;color:var(--text3);display:flex;align-items:center;gap:4px"><span style="color:var(--blue)">⏱</span> ${t.expectedTimePeriod}</span>` : ''}
          </div>
          <div style="text-align:right">
            <div><span style="color:var(--blue);font-weight:700;font-size:14px">₹${fmt(t.price)}</span></div>
            <div style="color:var(--green);font-size:11px;margin-top:2px">${t.gain}</div>
          </div>
        </div>`).join('')}
    </div>
    ${ts.holdUntil?`
    <div class="sc" style="background:rgba(217,119,6,0.04);border-color:rgba(234,179,8,0.4)">
      <div class="sl" style="color:var(--gold-dark)">⏱ HOLD UNTIL</div>
      <div class="pr"><span class="pp">Price Level</span><span class="pval" style="color:var(--gold-dark)">₹${fmt(ts.holdUntil.price)}</span></div>
      <div class="pn" style="background:rgba(217,119,6,0.03);color:var(--text)">${ts.holdUntil.condition}</div>
    </div>` : ''}
  ` : '<div style="color:var(--text3);text-align:center;padding:24px;font-size:12px">No trade setup available.</div>';
 
  document.getElementById('tab-fib').innerHTML = `
    <div class="swing-info">
      <span style="color:var(--green);font-weight:700">A</span>: ${r.swingPoints?.A?.label||'—'} &nbsp;@&nbsp; <strong>₹${fmt(r.swingPoints?.A?.price)}</strong>
      &nbsp;&nbsp;|&nbsp;&nbsp;
      <span style="color:var(--gold-dark);font-weight:700">B</span>: ${r.swingPoints?.B?.label||'—'} &nbsp;@&nbsp; <strong>₹${fmt(r.swingPoints?.B?.price)}</strong>
    </div>
    ${(r.fibLevels||[]).map(lv=>{
      const c=FC[lv.level]||'#888', isK=['38.2%','50%','61.8%'].includes(lv.level);
      return `<div class="fr" style="border-left-color:${c};background:${isK?'rgba(217,119,6,0.06)':'var(--bg2)'}">
        <div class="fb">
          <span class="fl" style="color:${c};font-weight:${isK?'700':'400'}">${lv.level}</span>
          ${lv.level==='61.8%'?'<span class="mb" style="background:rgba(217,119,6,0.15);color:var(--gold-dark)">★ GOLDEN</span>':''}
          ${lv.level==='38.2%'||lv.level==='50%'?'<span class="mb" style="background:rgba(5,150,105,0.12);color:var(--green)">BUY</span>':''}
        </div>
        <span class="fp" style="font-weight:${isK?'700':'400'}">₹${fmt(lv.price)}</span>
      </div>`;
    }).join('')}`;
 
  const srl = r.supportResistance||[];
  document.getElementById('tab-sr').innerHTML = srl.length===0
    ? '<div style="color:var(--text3);text-align:center;padding:24px;font-size:12px">No S&amp;R zones identified.</div>'
    : srl.map(sr=>{
        const isR=sr.type==='RESISTANCE';
        return `<div class="src" style="background:${isR?'rgba(220,38,38,0.04)':'rgba(37,99,235,0.04)'};border-color:${isR?'rgba(220,38,38,0.2)':'rgba(37,99,235,0.2)'}">
          <div class="srt">
            <span class="srty" style="color:${isR?'var(--red)':'var(--blue)'}">${isR?'▲ RESISTANCE':'▼ SUPPORT'}</span>
            <span class="srs" style="background:${sr.strength==='STRONG'?'rgba(217,119,6,0.15)':'rgba(100,116,139,0.15)'};color:${sr.strength==='STRONG'?'var(--gold-dark)':'var(--text3)'}">${sr.strength}</span>
          </div>
          <div class="srb"><span class="srtf">${sr.timeframe} Timeframe</span><span class="srp">₹${fmt(sr.price)}</span></div>
        </div>`;
      }).join('');
 
  const an = r.analysis;
  document.getElementById('tab-note').innerHTML = an ? `
    <div class="nb" style="background:var(--bg2);border:1px solid var(--border)">
      <div class="nbl" style="color:var(--text3)">STOCK CHARACTER</div>
      <div class="nbt" style="color:var(--text)">${an.character}</div>
    </div>
    <div class="nb" style="background:rgba(217,119,6,0.05);border:1px solid rgba(234,179,8,0.3)">
      <div class="nbl" style="color:var(--gold-dark)">CONFLUENCE ANALYSIS</div>
      <div class="nbt" style="color:var(--text)">${an.confluence}</div>
    </div>
    <div class="nb" style="background:var(--bg2);border:1px solid var(--border)">
      <div class="nbl" style="color:var(--text3)">FULL ANALYSIS SUMMARY</div>
      <div class="nbt" style="color:var(--text2)">${an.summary}</div>
    </div>` : '';
 
  document.getElementById('results-section').style.display = 'block';
  switchTab('setup');
}
 
function switchTab(id) {
  document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('act'));
  document.querySelectorAll('.tp').forEach(p=>p.classList.remove('act'));
  document.querySelector(`[data-tab="${id}"]`).classList.add('act');
  document.getElementById('tab-'+id).classList.add('act');
}
 
function fmt(n) { return Number(n||0).toLocaleString('en-IN'); }
function showErr(msg) {
  const e = document.getElementById('err-msg');
  e.innerHTML = '⚠ ' + msg;
  e.style.display = 'block';
}
 
loadKey();
