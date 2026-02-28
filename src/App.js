import { useState, useEffect, useCallback } from "react";

const COINS = [
  { id: "bitcoin",  symbol: "BTC", name: "Bitcoin",           color: "#f7931a", cgId: "bitcoin" },
  { id: "ethereum", symbol: "ETH", name: "Ethereum",          color: "#627eea", cgId: "ethereum" },
  { id: "npc",      symbol: "NPC", name: "Non-Playable Coin", color: "#39ff14", cgId: "non-playable-coin" },
  { id: "icp",      symbol: "ICP", name: "Internet Computer", color: "#29abe2", cgId: "internet-computer" },
  { id: "tao",      symbol: "TAO", name: "Bittensor",         color: "#e64a2e", cgId: "bittensor" },
];

const SC = { BUY: "#00e5a0", SELL: "#ff3d71", NEUTRAL: "#8896b3" };
const SB = { BUY: "rgba(0,229,160,0.08)", SELL: "rgba(255,61,113,0.08)", NEUTRAL: "rgba(136,150,179,0.06)" };
const SE = { BUY: "rgba(0,229,160,0.25)", SELL: "rgba(255,61,113,0.25)", NEUTRAL: "rgba(136,150,179,0.15)" };

function ema(prices, period) {
  if (prices.length < period) return null;
  const k = 2 / (period + 1);
  let v = prices.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < prices.length; i++) v = prices[i] * k + v * (1 - k);
  return v;
}
function rsi(prices, period = 14) {
  if (prices.length < period + 1) return null;
  const ch = prices.slice(1).map((p, i) => p - prices[i]);
  const rec = ch.slice(-period);
  const g = rec.filter(c => c > 0).reduce((a, b) => a + b, 0) / period;
  const l = Math.abs(rec.filter(c => c < 0).reduce((a, b) => a + b, 0)) / period;
  return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}
function macd(prices) {
  const e12 = ema(prices, 12), e26 = ema(prices, 26);
  if (!e12 || !e26) return null;
  return { line: e12 - e26 };
}
function bollinger(prices, period = 20) {
  if (prices.length < period) return null;
  const sl = prices.slice(-period);
  const mean = sl.reduce((a, b) => a + b, 0) / period;
  const std = Math.sqrt(sl.reduce((s, p) => s + Math.pow(p - mean, 2), 0) / period);
  return { upper: mean + 2 * std, middle: mean, lower: mean - 2 * std };
}
function stochastic(prices, k = 14, d = 3) {
  if (prices.length < k + d) return null;
  const kv = [];
  for (let i = k - 1; i < prices.length; i++) {
    const sl = prices.slice(i - k + 1, i + 1);
    const lo = Math.min(...sl), hi = Math.max(...sl);
    kv.push(hi === lo ? 50 : ((prices[i] - lo) / (hi - lo)) * 100);
  }
  const K = kv[kv.length - 1], D = kv.slice(-d).reduce((a, b) => a + b, 0) / d;
  const pK = kv.length > 1 ? kv[kv.length - 2] : K;
  const pD = kv.length > d ? kv.slice(-d - 1, -1).reduce((a, b) => a + b, 0) / d : D;
  return { k: K, d: D, prevK: pK, prevD: pD };
}
function atr(prices, period = 14) {
  if (prices.length < period + 1) return null;
  return prices.slice(1).map((p, i) => Math.abs(p - prices[i])).slice(-period).reduce((a, b) => a + b, 0) / period;
}
function momentum(prices, period = 10) {
  if (prices.length < period + 1) return null;
  const old = prices[prices.length - 1 - period], cur = prices[prices.length - 1];
  return old > 0 ? ((cur - old) / old) * 100 : null;
}
function supportResistance(prices, lb = 40) {
  if (prices.length < lb) return null;
  const sl = prices.slice(-lb);
  return { support: Math.min(...sl), resistance: Math.max(...sl) };
}

function computeSignals(history, price) {
  const results = [];
  let buy = 0, sell = 0, neutral = 0;

  const rv = rsi(history), rp = history.length > 2 ? rsi(history.slice(0, -1)) : null;
  if (rv !== null) {
    const tr = rp !== null ? rv - rp : 0;
    let sig, urgency, note, detail;
    if (rv < 25)      { sig="BUY";  urgency="HIGH"; note="Extreme oversold zone";   detail=`RSI ${rv.toFixed(1)} — strong reversal zone`; }
    else if (rv < 35) { sig="BUY";  urgency="MED";  note="Oversold territory";      detail=`RSI ${rv.toFixed(1)} — below 35 threshold`; }
    else if (rv > 75) { sig="SELL"; urgency="HIGH"; note="Extreme overbought";       detail=`RSI ${rv.toFixed(1)} — strong reversal zone`; }
    else if (rv > 65) { sig="SELL"; urgency="MED";  note="Overbought territory";     detail=`RSI ${rv.toFixed(1)} — above 65 threshold`; }
    else              { sig="NEUTRAL"; urgency="LOW"; note=tr>0?"Rising momentum":"Fading momentum"; detail=`RSI ${rv.toFixed(1)}`; }
    results.push({ id:"RSI", label:"RSI (14)", value:rv.toFixed(1), sig, urgency, note, detail,
      gauge:{ val:rv, min:0, max:100, zones:[{from:0,to:30,col:"#00e5a0"},{from:30,to:70,col:"#8896b3"},{from:70,to:100,col:"#ff3d71"}] } });
    if(sig==="BUY")buy++; else if(sig==="SELL")sell++; else neutral++;
  }

  const mn = macd(history), mp = history.length > 2 ? macd(history.slice(0,-1)) : null;
  if (mn) {
    const crossed = mp ? (mp.line<0&&mn.line>0)||(mp.line>0&&mn.line<0) : false;
    const sig = mn.line > 0 ? "BUY" : "SELL";
    const urgency = crossed ? "HIGH" : Math.abs(mn.line)>Math.abs(mp?.line||0) ? "MED" : "LOW";
    const note = crossed ? (sig==="BUY"?"🔥 Bullish crossover!":"🔻 Bearish crossover!") : (sig==="BUY"?"Above signal line":"Below signal line");
    results.push({ id:"MACD", label:"MACD", value:mn.line>0?`+${mn.line.toFixed(4)}`:mn.line.toFixed(4), sig, urgency, note,
      detail:crossed?"Fresh crossover — high-conviction signal":`Histogram: ${mn.line>0?"positive":"negative"}`, gauge:null });
    if(sig==="BUY")buy++; else sell++;
  }

  const bb = bollinger(history);
  if (bb && price) {
    const bw=(bb.upper-bb.lower)/bb.middle*100, pct=(price-bb.lower)/(bb.upper-bb.lower), squeeze=bw<3;
    let sig, urgency, note;
    if(price<bb.lower)     { sig="BUY";     urgency="HIGH"; note="Price below lower band"; }
    else if(price>bb.upper){ sig="SELL";    urgency="HIGH"; note="Price above upper band"; }
    else if(squeeze)       { sig="NEUTRAL"; urgency="MED";  note="Squeeze — breakout imminent"; }
    else if(pct<0.25)      { sig="BUY";     urgency="MED";  note="Near lower band support"; }
    else if(pct>0.75)      { sig="SELL";    urgency="MED";  note="Near upper band resistance"; }
    else                   { sig="NEUTRAL"; urgency="LOW";  note="Mid-band range"; }
    results.push({ id:"BB", label:"Bollinger Bands", value:`${(pct*100).toFixed(0)}%`, sig, urgency, note,
      detail:`BW: ${bw.toFixed(1)}%${squeeze?" — SQUEEZE":""}  |  $${bb.lower.toFixed(2)} ↔ $${bb.upper.toFixed(2)}`,
      gauge:{ val:pct*100, min:0, max:100, zones:[{from:0,to:20,col:"#00e5a0"},{from:20,to:80,col:"#8896b3"},{from:80,to:100,col:"#ff3d71"}] } });
    if(sig==="BUY")buy++; else if(sig==="SELL")sell++; else neutral++;
  }

  const e9=ema(history,9), e21=ema(history,21), e50=ema(history,50);
  if(e9&&e21&&e50){
    const bull=e9>e21&&e21>e50, bear=e9<e21&&e21<e50, sep=Math.abs(e9-e50)/e50*100;
    const sig=bull?"BUY":bear?"SELL":"NEUTRAL", urgency=(bull||bear)&&sep>1?"HIGH":(bull||bear)?"MED":"LOW";
    results.push({ id:"EMA", label:"EMA Trend (9/21/50)", value:`${sep.toFixed(2)}%`, sig, urgency,
      note:bull?"Full bullish alignment":bear?"Full bearish alignment":"Mixed — no clear trend",
      detail:`EMA9: $${e9.toFixed(2)}  EMA21: $${e21.toFixed(2)}  EMA50: $${e50.toFixed(2)}`, gauge:null });
    if(sig==="BUY")buy++; else if(sig==="SELL")sell++; else neutral++;
  }

  const st=stochastic(history);
  if(st){
    const crossUp=st.prevK<st.prevD&&st.k>st.d, crossDown=st.prevK>st.prevD&&st.k<st.d;
    let sig, urgency, note;
    if(st.k<20&&crossUp)        { sig="BUY";     urgency="HIGH"; note="🔥 Bullish K/D cross in oversold"; }
    else if(st.k>80&&crossDown) { sig="SELL";    urgency="HIGH"; note="🔻 Bearish K/D cross in overbought"; }
    else if(st.k<20)            { sig="BUY";     urgency="MED";  note="Oversold — watch for cross"; }
    else if(st.k>80)            { sig="SELL";    urgency="MED";  note="Overbought — watch for cross"; }
    else                        { sig="NEUTRAL"; urgency="LOW";  note="Mid-range stochastic"; }
    results.push({ id:"STOCH", label:"Stochastic (14,3)", value:`K:${st.k.toFixed(0)} D:${st.d.toFixed(0)}`, sig, urgency, note,
      detail:crossUp?"K crossed above D":crossDown?"K crossed below D":"No crossover",
      gauge:{ val:st.k, min:0, max:100, zones:[{from:0,to:20,col:"#00e5a0"},{from:20,to:80,col:"#8896b3"},{from:80,to:100,col:"#ff3d71"}] } });
    if(sig==="BUY")buy++; else if(sig==="SELL")sell++; else neutral++;
  }

  const mom=momentum(history,10);
  if(mom!==null){
    const sig=mom>3?"BUY":mom<-3?"SELL":"NEUTRAL", urgency=Math.abs(mom)>7?"HIGH":Math.abs(mom)>3?"MED":"LOW";
    results.push({ id:"MOM", label:"Momentum (10)", value:`${mom>0?"+":""}${mom.toFixed(2)}%`, sig, urgency,
      note:mom>5?"Strong bullish momentum":mom<-5?"Strong bearish momentum":mom>0?"Mild upward drift":"Mild downward drift",
      detail:`10-period price change: ${mom>0?"+":""}${mom.toFixed(2)}%`, gauge:null });
    if(sig==="BUY")buy++; else if(sig==="SELL")sell++; else neutral++;
  }

  const sr=supportResistance(history,40), atrVal=atr(history);
  const score=(buy+sell)>0?Math.round(((buy-sell)/(buy+sell)+1)/2*100):50;
  const overall=score>=62?"BUY":score<=38?"SELL":"NEUTRAL";
  const strength=Math.abs(score-50)*2;
  const alerts=results.filter(r=>r.urgency==="HIGH"&&r.sig!=="NEUTRAL");
  return { results, overall, strength, score, buy, sell, neutral, alerts, sr, atrVal };
}

function genHistory(base, n=120) {
  const p=[]; let v=base*0.88;
  for(let i=0;i<n;i++){v*=1+(Math.random()-0.49)*0.025; p.push(Math.max(v,0.00001));}
  p.push(base); return p;
}
const SIM_PRICES = { bitcoin:67850, ethereum:3520, "non-playable-coin":0.0106, "internet-computer":8.45, bittensor:420 };
const SIM_CHANGES = { bitcoin:1.84, ethereum:-0.73, "non-playable-coin":12.4, "internet-computer":-2.1, bittensor:3.7 };

function Spark({ data, color, w=80, h=28 }) {
  if(!data||data.length<2) return null;
  const mn=Math.min(...data), mx=Math.max(...data), rng=mx-mn||1;
  const pts=data.map((p,i)=>`${(i/(data.length-1))*w},${h-((p-mn)/rng)*(h-4)+2}`).join(" ");
  return <svg width={w} height={h} style={{display:"block"}}><polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>;
}

function BigChart({ data, color, bb: bbD, ema20, ema50 }) {
  if(!data||data.length<2) return null;
  const W=700, H=180, mn=Math.min(...data), mx=Math.max(...data), rng=mx-mn||1;
  const px=i=>(i/(data.length-1))*W, py=v=>H-((v-mn)/rng)*(H-12)+6;
  const pts=data.map((p,i)=>`${px(i)},${py(p)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{width:"100%",height:180}} preserveAspectRatio="none">
      <defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity="0.25"/><stop offset="100%" stopColor={color} stopOpacity="0"/></linearGradient></defs>
      <polygon points={`0,${H} ${pts} ${W},${H}`} fill="url(#cg)"/>
      {bbD&&<><line x1={0} y1={py(bbD.upper)} x2={W} y2={py(bbD.upper)} stroke={SC.SELL} strokeWidth="1" strokeDasharray="4,4" opacity="0.4"/>
        <line x1={0} y1={py(bbD.lower)} x2={W} y2={py(bbD.lower)} stroke={SC.BUY} strokeWidth="1" strokeDasharray="4,4" opacity="0.4"/>
        <line x1={0} y1={py(bbD.middle)} x2={W} y2={py(bbD.middle)} stroke="#8896b3" strokeWidth="1" strokeDasharray="2,4" opacity="0.3"/></>}
      {ema20&&<line x1={0} y1={py(ema20)} x2={W} y2={py(ema20)} stroke="#ffd166" strokeWidth="1" opacity="0.5"/>}
      {ema50&&<line x1={0} y1={py(ema50)} x2={W} y2={py(ema50)} stroke="#ef476f"  strokeWidth="1" opacity="0.5"/>}
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

function NewsPanel({ coin, newsData, isFetching, onFetch }) {
  const result = newsData || null;
  const state = isFetching ? "loading" : result?.error ? "error" : result ? "done" : "idle";
  const scoreColor = result ? (result.score>60?SC.BUY:result.score<40?SC.SELL:SC.NEUTRAL) : SC.NEUTRAL;
  return (
    <div style={{background:"#0a0f1a",border:"1px solid #1c2535",borderRadius:10,padding:"18px 20px"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14}}>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          <span style={{fontSize:14,color:"#ffd166",fontFamily:"Syne,sans-serif",fontWeight:700,letterSpacing:"0.05em"}}>⚡ AI NEWS & RUMORS</span>
          <span style={{fontSize:10,color:"#4a5a7a",letterSpacing:"0.1em"}}>POWERED BY CLAUDE</span>
          {result?.fetchedAt&&<span style={{fontSize:9,color:"#2a3a5a"}}>— {result.fetchedAt.toLocaleTimeString()}</span>}
        </div>
        <button onClick={()=>onFetch(coin)} disabled={state==="loading"}
          style={{background:state==="loading"?"#1c2535":"linear-gradient(135deg,#0e7afe,#6c3de8)",border:"none",borderRadius:6,padding:"7px 16px",color:"#fff",fontSize:11,fontFamily:"inherit",letterSpacing:"0.1em",cursor:state==="loading"?"default":"pointer",fontWeight:600,opacity:state==="loading"?0.7:1}}>
          {state==="loading"?"ANALYZING...":state==="done"?"↻ REFRESH":"ANALYZE NEWS"}
        </button>
      </div>
      {state==="idle"&&<div style={{textAlign:"center",padding:"24px 0",color:"#3a4a6a",fontSize:13}}>Click "Analyze News" to fetch live market news &amp; rumors for {coin.name}.<br/><span style={{fontSize:11,color:"#2a3a5a"}}>Result feeds into the composite signal score on the Indicators tab (40% weight).</span></div>}
      {state==="loading"&&(
        <div style={{textAlign:"center",padding:"24px 0"}}>
          <div style={{color:"#0e7afe",fontSize:12,letterSpacing:"0.15em",marginBottom:8}}>SEARCHING LIVE NEWS & SOCIAL SENTIMENT...</div>
          <div style={{display:"flex",gap:6,justifyContent:"center"}}>{[0,1,2,3,4].map(i=><div key={i} style={{width:6,height:6,borderRadius:"50%",background:"#0e7afe",animation:"bounce 1.2s infinite",animationDelay:`${i*0.15}s`}}/>)}</div>
        </div>
      )}
      {state==="error"&&<div style={{textAlign:"center",padding:"16px 0",color:SC.SELL,fontSize:12}}>Failed to fetch news. Check connection and try again.</div>}
      {state==="done"&&result&&(
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
          <div style={{background:SB[result.signal],border:`1px solid ${SE[result.signal]}`,borderRadius:8,padding:"14px 16px",gridColumn:"1/-1",display:"flex",alignItems:"center",gap:16}}>
            <div style={{textAlign:"center",minWidth:80}}>
              <div style={{fontFamily:"Syne,sans-serif",fontWeight:800,fontSize:26,color:SC[result.signal]}}>{result.signal}</div>
              <div style={{fontSize:10,color:"#4a5a7a",marginTop:2,letterSpacing:"0.1em"}}>NEWS SIGNAL</div>
              <div style={{fontSize:9,color:result.urgency==="HIGH"?"#ffd166":result.urgency==="MED"?"#8896b3":"#2a3a5a",marginTop:3,letterSpacing:"0.1em"}}>{(result.urgency||"MED")} URGENCY</div>
            </div>
            <div style={{flex:1}}>
              <div style={{fontWeight:600,fontSize:13,color:"#e2e8f0",marginBottom:4}}>"{result.headline}"</div>
              <div style={{fontSize:12,color:"#8896b3",lineHeight:1.5}}>{result.summary}</div>
            </div>
            <div style={{textAlign:"center",minWidth:60}}>
              <div style={{fontSize:28,fontWeight:700,color:scoreColor}}>{result.score}</div>
              <div style={{fontSize:9,color:"#4a5a7a",letterSpacing:"0.1em"}}>BULL SCORE</div>
            </div>
          </div>
          <div style={{background:"#0d1525",border:"1px solid #1c2535",borderRadius:8,padding:"12px 14px"}}>
            <div style={{fontSize:10,color:"#4a5a7a",letterSpacing:"0.15em",marginBottom:8}}>KEY CATALYSTS</div>
            {(result.catalysts||[]).map((c,i)=><div key={i} style={{display:"flex",gap:8,alignItems:"flex-start",marginBottom:6}}><span style={{color:"#ffd166",fontSize:10,marginTop:1}}>▶</span><span style={{fontSize:12,color:"#a0aec0"}}>{c}</span></div>)}
          </div>
          <div style={{background:"#0d1525",border:"1px solid #1c2535",borderRadius:8,padding:"12px 14px"}}>
            <div style={{fontSize:10,color:"#4a5a7a",letterSpacing:"0.15em",marginBottom:10}}>SENTIMENT METRICS</div>
            {[["Sentiment",result.sentiment,scoreColor],["Risk Level",result.risk,result.risk==="High"?SC.SELL:result.risk==="Low"?SC.BUY:"#ffd166"]].map(([lbl,val,col])=>(
              <div key={lbl} style={{display:"flex",justifyContent:"space-between",marginBottom:8}}>
                <span style={{fontSize:12,color:"#8896b3"}}>{lbl}</span><span style={{fontSize:12,fontWeight:600,color:col}}>{val}</span>
              </div>
            ))}
            <div style={{marginTop:10}}>
              <div style={{height:4,borderRadius:2,background:"#1c2535",overflow:"hidden"}}>
                <div style={{height:"100%",width:`${result.score}%`,background:`linear-gradient(90deg,${SC.SELL},${scoreColor})`,borderRadius:2,transition:"width 0.5s"}}/>
              </div>
              <div style={{display:"flex",justifyContent:"space-between",marginTop:4,fontSize:9,color:"#3a4a6a"}}><span>BEARISH 0</span><span>100 BULLISH</span></div>
            </div>
          </div>
          <div style={{gridColumn:"1/-1",fontSize:10,color:"#2a3a5a",paddingTop:6,borderTop:"1px solid #111d2e"}}>
            ⚡ This news signal contributes 40% weight to the composite score on the Indicators tab · ⚠ Not financial advice
          </div>
        </div>
      )}
    </div>
  );
}

export default function CryptoTerminal() {
  const [prices,setPrices]           = useState(SIM_PRICES);
  const [changes,setChanges]         = useState(SIM_CHANGES);
  const [histories,setHistories]     = useState(()=>{ const h={}; COINS.forEach(c=>{h[c.cgId]=genHistory(SIM_PRICES[c.cgId]||0.01);}); return h; });
  const [selected,setSelected]       = useState("bitcoin");
  const [lastUpdate,setLastUpdate]   = useState(null);
  const [priceSources,setPriceSources] = useState({});
  const [tab,setTab]                 = useState("signals");
  const [cmcKey,setCmcKey]           = useState("");
  const [cmcKeyInput,setCmcKeyInput] = useState("");
  const [showSettings,setShowSettings] = useState(false);
  const [cmcStatus,setCmcStatus]     = useState("");
  const [newsData,setNewsData]       = useState({});
  const [newsFetching,setNewsFetching] = useState({});

  const fetchNews = useCallback(async (coin) => {
    setNewsFetching(prev=>({...prev,[coin.cgId]:true}));
    try {
      const resp = await fetch("https://api.anthropic.com/v1/messages",{
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({
          model:"claude-sonnet-4-20250514", max_tokens:1000,
          tools:[{type:"web_search_20250305",name:"web_search"}],
          system:`You are a professional crypto market analyst. Search for the latest news, rumors, social sentiment, whale activity, regulatory updates, and influencer posts. Return ONLY valid JSON (no markdown, no backticks):
{"signal":"BUY"|"SELL"|"NEUTRAL","sentiment":"Bullish"|"Bearish"|"Mixed"|"Neutral","score":<0-100>,"headline":"<max 10 words>","summary":"<2 sentences>","catalysts":["<1>","<2>","<3>"],"risk":"Low"|"Medium"|"High","urgency":"HIGH"|"MED"|"LOW"}`,
          messages:[{role:"user",content:`Search for the very latest news, social media buzz, whale movements, rumors, and regulatory news for ${coin.name} (${coin.symbol}) cryptocurrency in the last 24-48 hours. Include Twitter/X sentiment and any influencer activity if available. What is the current market signal?`}]
        })
      });
      const data = await resp.json();
      const text = data.content.map(b=>b.type==="text"?b.text:"").join("").trim();
      const parsed = JSON.parse(text.replace(/```json|```/g,"").trim());
      setNewsData(prev=>({...prev,[coin.cgId]:{...parsed,fetchedAt:new Date()}}));
    } catch {
      setNewsData(prev=>({...prev,[coin.cgId]:{error:true,fetchedAt:new Date()}}));
    }
    setNewsFetching(prev=>({...prev,[coin.cgId]:false}));
  },[]);

  const KR_PAIRS = { bitcoin:"XBTUSD", ethereum:"ETHUSD", "internet-computer":"ICPUSD", bittensor:"TAOUSD" };
  const BN_SYMS  = { bitcoin:"BTCUSDT", ethereum:"ETHUSDT", "internet-computer":"ICPUSDT", bittensor:"TAOUSDT" };
  const CP_IDS   = { bitcoin:"btc-bitcoin", ethereum:"eth-ethereum", "internet-computer":"icp-internet-computer", bittensor:"tao-bittensor", "non-playable-coin":"npc-non-playable-coin" };
  const merge = (ex,np,nc,src)=>!ex?{price:np,change:nc,sources:[src],count:1}:{price:(ex.price*ex.count+np)/(ex.count+1),change:nc??ex.change,sources:[...ex.sources,src],count:ex.count+1};

  const fetchPrices = useCallback(async () => {
    const res={};
    try { const r=await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${COINS.map(c=>c.cgId).join(",")}&vs_currencies=usd&include_24hr_change=true`); if(r.ok){const d=await r.json(); COINS.forEach(c=>{if(d[c.cgId]?.usd)res[c.cgId]=merge(res[c.cgId],d[c.cgId].usd,d[c.cgId].usd_24h_change??0,"CoinGecko");});} } catch{}
    try { const r=await fetch(`https://api.kraken.com/0/public/Ticker?pair=${Object.values(KR_PAIRS).join(",")}`); if(r.ok){const d=await r.json(); if(!d.error?.length&&d.result)Object.entries(KR_PAIRS).forEach(([cgId,pair])=>{const key=Object.keys(d.result).find(k=>k.includes(pair.replace("USD",""))||k===pair); if(key){const t=d.result[key],kp=parseFloat(t.c[0]),ko=parseFloat(t.o); if(kp>0)res[cgId]=merge(res[cgId],kp,ko>0?((kp-ko)/ko)*100:null,"Kraken");}});} } catch{}
    try { const r=await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbols=[${Object.values(BN_SYMS).map(s=>`"${s}"`).join(",")}]`); if(r.ok){const d=await r.json(); d.forEach(t=>{const e=Object.entries(BN_SYMS).find(([,s])=>s===t.symbol); if(e){const bp=parseFloat(t.lastPrice); if(bp>0)res[e[0]]=merge(res[e[0]],bp,parseFloat(t.priceChangePercent),"Binance");}});} } catch{}
    try { for(const c of COINS.filter(c=>!res[c.cgId]&&CP_IDS[c.cgId])){try{const r=await fetch(`https://api.coinpaprika.com/v1/tickers/${CP_IDS[c.cgId]}?quotes=USD`); if(r.ok){const d=await r.json(); if(d.quotes?.USD?.price)res[c.cgId]=merge(res[c.cgId],d.quotes.USD.price,d.quotes.USD.percent_change_24h??0,"CoinPaprika");}}catch{}} } catch{}
    if(cmcKey){try{const CMC={bitcoin:"1",ethereum:"1027","non-playable-coin":"25886","internet-computer":"8916",bittensor:"22974"}; const slugs=COINS.map(c=>CMC[c.cgId]).filter(Boolean).join(","); const url=`https://pro-api.coinmarketcap.com/v1/cryptocurrency/quotes/latest?id=${slugs}&convert=USD`; const r=await fetch(`https://corsproxy.io/?${encodeURIComponent(url)}`,{headers:{"X-CMC_PRO_API_KEY":cmcKey,"Accept":"application/json"}}); if(r.ok){const d=await r.json(); if(d.data){COINS.forEach(c=>{const id=CMC[c.cgId],entry=id&&d.data[id]; if(entry?.quote?.USD?.price)res[c.cgId]=merge(res[c.cgId],entry.quote.USD.price,entry.quote.USD.percent_change_24h??0,"CMC");}); setCmcStatus("ok");}}else setCmcStatus("error");}catch{setCmcStatus("error");}}
    if(Object.keys(res).length){const np={},nc={},ns={}; Object.entries(res).forEach(([id,v])=>{np[id]=v.price;nc[id]=v.change;ns[id]=v.sources.join("+");}); setPrices(np);setChanges(nc);setPriceSources(ns); setHistories(prev=>{const u={...prev};COINS.forEach(c=>{if(np[c.cgId])u[c.cgId]=[...(prev[c.cgId]||[]).slice(-199),np[c.cgId]];});return u;}); setLastUpdate(new Date());}
  },[cmcKey]);

  useEffect(()=>{fetchPrices(); const t=setInterval(fetchPrices,30000); return()=>clearInterval(t);},[fetchPrices]);

  const coin=COINS.find(c=>c.id===selected), price=prices[coin.cgId], change=changes[coin.cgId], history=histories[coin.cgId]||[];
  const {results,overall,strength,score,buy,sell,neutral,alerts,sr,atrVal} = history.length>10&&price ? computeSignals(history,price) : {results:[],overall:"NEUTRAL",strength:50,score:50,buy:0,sell:0,neutral:0,alerts:[],sr:null,atrVal:null};
  const bbData=bollinger(history), e20=ema(history,20), e50=ema(history,50);
  const nd=newsData[coin.cgId], hasNews=nd&&!nd.error;
  const compositeScore=hasNews?Math.round(score*0.6+nd.score*0.4):score;
  const compositeSignal=compositeScore>=62?"BUY":compositeScore<=38?"SELL":"NEUTRAL";

  const fmt=p=>{
    if(!p)return"---"; if(p<0.01)return`$${p.toFixed(6)}`;
    if(p<1)return`$${p.toFixed(4)}`; if(p<100)return`$${p.toFixed(2)}`;
    return`$${p.toLocaleString(undefined,{maximumFractionDigits:2})}`;
  };

  return (
    <div style={{background:"#060b14",minHeight:"100vh",fontFamily:"'IBM Plex Mono','JetBrains Mono',monospace",color:"#e2e8f0"}}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@300;400;600;700&family=Syne:wght@700;800;900&display=swap');
        *{box-sizing:border-box;margin:0;padding:0}
        ::-webkit-scrollbar{width:3px;background:#060b14} ::-webkit-scrollbar-thumb{background:#1c2535;border-radius:2px}
        .cr:hover{background:rgba(255,255,255,0.035)!important;cursor:pointer} .tb:hover{opacity:1!important;cursor:pointer}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.35}} @keyframes bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
        @keyframes fadeIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
        .fade{animation:fadeIn .3s ease} .ld{animation:pulse 2s infinite} .glow{text-shadow:0 0 20px currentColor}
      `}</style>

      {/* TOP BAR */}
      <div style={{borderBottom:"1px solid #111d2e",padding:"0 24px",height:52,display:"flex",alignItems:"center",justifyContent:"space-between",background:"#060b14",position:"sticky",top:0,zIndex:200}}>
        <div style={{display:"flex",alignItems:"center",gap:16}}>
          <div style={{width:7,height:7,borderRadius:"50%",background:"#00e5a0"}} className="ld"/>
          <span style={{fontFamily:"Syne,sans-serif",fontWeight:900,fontSize:17,letterSpacing:"0.06em",color:"#fff"}}>NEXUS<span style={{color:"#0e7afe"}}>://</span>TERMINAL</span>
          <span style={{fontSize:9,color:"#2a3a5a",letterSpacing:"0.2em",borderLeft:"1px solid #1c2535",paddingLeft:14}}>CRYPTO INTELLIGENCE v3.0</span>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:14,fontSize:10,color:"#3a4a6a",letterSpacing:"0.12em"}}>
          <span>BTC {fmt(prices.bitcoin)}</span>
          <span>ETH {fmt(prices.ethereum)}</span>
          {priceSources.bitcoin&&<span style={{color:"#1a3a2a",fontSize:9}}>via {priceSources.bitcoin}</span>}
          <span style={{color:"#4a5a7a"}}>{lastUpdate?`↻ ${lastUpdate.toLocaleTimeString()}`:"CONNECTING..."}</span>
          {cmcKey?<span style={{fontSize:9,padding:"2px 8px",borderRadius:3,background:cmcStatus==="ok"?"rgba(0,229,160,0.1)":cmcStatus==="error"?"rgba(255,61,113,0.1)":"rgba(255,209,0,0.1)",color:cmcStatus==="ok"?SC.BUY:cmcStatus==="error"?SC.SELL:"#ffd100",border:`1px solid ${cmcStatus==="ok"?"#00e5a033":cmcStatus==="error"?"#ff3d7133":"#ffd10033"}`,letterSpacing:"0.1em"}}>CMC {cmcStatus==="ok"?"✓":cmcStatus==="error"?"✗":"…"}</span>:<span style={{fontSize:9,color:"#2a3a5a"}}>CMC: no key</span>}
          <button onClick={()=>setShowSettings(s=>!s)} style={{background:showSettings?"#1c2535":"none",border:"1px solid #1c2535",borderRadius:4,padding:"4px 10px",color:showSettings?"#e2e8f0":"#3a4a6a",fontSize:9,fontFamily:"inherit",cursor:"pointer",letterSpacing:"0.1em"}}>⚙ SETTINGS</button>
        </div>
      </div>

      {showSettings&&(
        <div style={{background:"#080e1a",borderBottom:"1px solid #111d2e",padding:"14px 24px",display:"flex",alignItems:"center",gap:16}}>
          <span style={{fontSize:10,color:"#4a5a7a",letterSpacing:"0.15em",whiteSpace:"nowrap"}}>COINMARKETCAP API KEY</span>
          <input type="password" value={cmcKeyInput} onChange={e=>setCmcKeyInput(e.target.value)} placeholder="Paste your free CMC API key..."
            style={{flex:1,maxWidth:380,background:"#0d1525",border:"1px solid #1c2535",borderRadius:5,padding:"7px 12px",color:"#e2e8f0",fontSize:11,fontFamily:"inherit",outline:"none"}}
            onKeyDown={e=>{if(e.key==="Enter"){setCmcKey(cmcKeyInput);setCmcStatus("");setShowSettings(false);}}}/>
          <button onClick={()=>{setCmcKey(cmcKeyInput);setCmcStatus("");setShowSettings(false);}} style={{background:"linear-gradient(135deg,#0e7afe,#6c3de8)",border:"none",borderRadius:5,padding:"7px 16px",color:"#fff",fontSize:10,fontFamily:"inherit",cursor:"pointer",letterSpacing:"0.1em",fontWeight:600}}>SAVE</button>
          {cmcKey&&<button onClick={()=>{setCmcKey("");setCmcKeyInput("");setCmcStatus("");}} style={{background:"none",border:"1px solid #ff3d7133",borderRadius:5,padding:"7px 12px",color:"#ff3d71",fontSize:10,fontFamily:"inherit",cursor:"pointer",letterSpacing:"0.1em"}}>REMOVE</button>}
          <a href="https://pro.coinmarketcap.com/signup" target="_blank" rel="noopener noreferrer" style={{fontSize:9,color:"#0e7afe",letterSpacing:"0.1em",textDecoration:"none",whiteSpace:"nowrap"}}>GET FREE KEY →</a>
          <span style={{fontSize:9,color:"#2a3a5a"}}>Free: 10K calls/mo · Key stays in memory only</span>
        </div>
      )}

      <div style={{display:"grid",gridTemplateColumns:"260px 1fr",height:showSettings?"calc(100vh - 108px)":"calc(100vh - 52px)"}}>
        {/* SIDEBAR */}
        <div style={{borderRight:"1px solid #111d2e",display:"flex",flexDirection:"column",overflowY:"auto"}}>
          <div style={{padding:"14px 16px 8px",fontSize:9,letterSpacing:"0.2em",color:"#2a3a5a",borderBottom:"1px solid #0d1525"}}>WATCHLIST</div>
          {COINS.map(c=>{
            const p=prices[c.cgId],ch=changes[c.cgId],h=histories[c.cgId]||[],nd2=newsData[c.cgId];
            const ts=h.length>10&&p?computeSignals(h,p).score:50;
            const compS=nd2&&!nd2.error?Math.round(ts*0.6+nd2.score*0.4):ts;
            const compSig=compS>=62?"BUY":compS<=38?"SELL":"NEUTRAL";
            const isSel=selected===c.id;
            return (
              <div key={c.id} className="cr" onClick={()=>{setSelected(c.id);setTab("signals");}}
                style={{padding:"14px 16px",borderLeft:`2px solid ${isSel?c.color:"transparent"}`,background:isSel?`${c.color}08`:"transparent",transition:"all .15s"}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8}}>
                  <div>
                    <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:2}}>
                      <span style={{fontWeight:700,fontSize:14,color:isSel?"#fff":"#a0aec0"}}>{c.symbol}</span>
                      <span style={{fontSize:8,padding:"2px 5px",borderRadius:3,letterSpacing:"0.1em",fontWeight:700,color:SC[compSig],background:SB[compSig],border:`1px solid ${SC[compSig]}33`}}>{compSig}</span>
                      {nd2&&!nd2.error&&<span style={{fontSize:7,color:"#2a6a4a",letterSpacing:"0.06em"}}>+NEWS</span>}
                    </div>
                    <div style={{fontSize:11,color:"#4a5a7a"}}>{c.name}</div>
                  </div>
                  <Spark data={h.slice(-40)} color={ch>=0?SC.BUY:SC.SELL}/>
                </div>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <span style={{fontSize:13,fontWeight:600,color:isSel?"#fff":"#cbd5e0"}}>{fmt(p)}</span>
                  <span style={{fontSize:11,color:ch>=0?SC.BUY:SC.SELL}}>{ch!==undefined?`${ch>=0?"+":""}${ch.toFixed(2)}%`:""}</span>
                </div>
                {priceSources[c.cgId]&&<div style={{fontSize:8,color:"#2a3a5a",marginTop:3}}>SRC: <span style={{color:"#3a5a3a"}}>{priceSources[c.cgId]}</span></div>}
              </div>
            );
          })}
          <div style={{marginTop:"auto",padding:"14px 16px",borderTop:"1px solid #0d1525"}}>
            <div style={{fontSize:9,color:"#2a3a5a",letterSpacing:"0.15em",marginBottom:8}}>CHART LEGEND</div>
            {[["─ ─","#ffd166","EMA 20"],["─ ─","#ef476f","EMA 50"],["─ ─",SC.BUY,"BB Upper"],["─ ─",SC.SELL,"BB Lower"]].map(([s,col,lbl])=>(
              <div key={lbl} style={{display:"flex",gap:8,marginBottom:5,alignItems:"center"}}><span style={{color:col,fontSize:10}}>{s}</span><span style={{fontSize:10,color:"#3a4a6a"}}>{lbl}</span></div>
            ))}
          </div>
        </div>

        {/* MAIN */}
        <div style={{display:"flex",flexDirection:"column",overflow:"hidden"}}>
          <div style={{padding:"20px 24px 16px",borderBottom:"1px solid #111d2e",display:"flex",alignItems:"flex-start",justifyContent:"space-between"}}>
            <div>
              <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:4}}>
                <span style={{fontFamily:"Syne,sans-serif",fontWeight:900,fontSize:26,color:"#fff",letterSpacing:"-0.02em"}}>{coin.name}</span>
                <span style={{fontSize:12,color:"#3a4a6a",marginTop:2}}>{coin.symbol}/USD</span>
                <span style={{fontSize:9,padding:"3px 8px",borderRadius:4,background:"#0d1525",color:"#3a4a6a",letterSpacing:"0.15em",border:"1px solid #1c2535"}}>LIVE</span>
                {priceSources[coin.cgId]&&<span style={{fontSize:9,padding:"3px 8px",borderRadius:4,background:"#0a1a0a",color:"#2a6a2a",letterSpacing:"0.12em",border:"1px solid #1a3a1a"}}>↯ {priceSources[coin.cgId]}</span>}
              </div>
              <div style={{display:"flex",alignItems:"baseline",gap:12}}>
                <span style={{fontSize:32,fontWeight:300,color:"#fff",letterSpacing:"-0.02em"}}>{fmt(price)}</span>
                {change!==undefined&&<span style={{fontSize:14,color:change>=0?SC.BUY:SC.SELL,fontWeight:600}}>{change>=0?"▲":"▼"} {Math.abs(change).toFixed(2)}%</span>}
              </div>
            </div>
            <div style={{textAlign:"center",padding:"14px 20px",borderRadius:10,background:SB[compositeSignal],border:`1px solid ${SE[compositeSignal]}`,minWidth:155}}>
              <div style={{fontSize:9,letterSpacing:"0.2em",color:"#4a5a7a",marginBottom:4}}>{hasNews?"COMPOSITE SIGNAL":"TECHNICAL SIGNAL"}</div>
              <div style={{fontFamily:"Syne,sans-serif",fontWeight:900,fontSize:28,color:SC[compositeSignal]}} className="glow">{compositeSignal}</div>
              <div style={{fontSize:10,color:SC[compositeSignal],marginTop:2}}>{compositeScore}/100</div>
              {hasNews&&<div style={{fontSize:8,color:"#2a3a5a",marginTop:2,letterSpacing:"0.08em"}}>60% tech + 40% news</div>}
              <div style={{display:"flex",gap:4,justifyContent:"center",marginTop:6,fontSize:10}}>
                <span style={{color:SC.BUY}}>▲{buy}</span><span style={{color:"#3a4a6a"}}>·</span><span style={{color:SC.SELL}}>▼{sell}</span>
                {hasNews&&<><span style={{color:"#3a4a6a"}}>·</span><span style={{color:"#ffd166",fontSize:9}}>📰</span></>}
              </div>
              <div style={{marginTop:8,height:3,borderRadius:2,background:"#1c2535",overflow:"hidden"}}>
                <div style={{height:"100%",width:`${compositeScore}%`,background:SC[compositeSignal],borderRadius:2}}/>
              </div>
            </div>
          </div>

          {/* TABS */}
          <div style={{display:"flex",borderBottom:"1px solid #111d2e",padding:"0 24px"}}>
            {[["signals","INDICATORS"],["chart","CHART"],["news","AI NEWS"+(hasNews?" ●":"")]].map(([key,label])=>(
              <button key={key} className="tb" onClick={()=>setTab(key)} style={{background:"none",border:"none",borderBottom:`2px solid ${tab===key?"#0e7afe":"transparent"}`,padding:"10px 16px",fontSize:10,letterSpacing:"0.15em",fontFamily:"inherit",color:tab===key?"#0e7afe":key==="news"&&hasNews?"#ffd166":"#3a4a6a",cursor:"pointer",opacity:tab===key?1:0.7,transition:"all .15s"}}>{label}</button>
            ))}
          </div>

          <div style={{flex:1,overflowY:"auto",padding:"20px 24px"}}>

            {/* INDICATORS TAB */}
            {tab==="signals"&&(
              <div className="fade">
                {/* Technical alerts */}
                {alerts.length>0&&(
                  <div style={{marginBottom:12}}>
                    {alerts.map(a=>(
                      <div key={a.id} style={{display:"flex",alignItems:"center",gap:12,padding:"10px 16px",background:a.sig==="BUY"?"rgba(0,229,160,0.12)":"rgba(255,61,113,0.12)",borderLeft:`3px solid ${SC[a.sig]}`,marginBottom:4,borderRadius:4}}>
                        <span style={{fontSize:16}}>{a.sig==="BUY"?"⚡":"⚠️"}</span>
                        <div><span style={{fontSize:11,fontWeight:700,color:SC[a.sig],letterSpacing:"0.08em"}}>{a.sig} — {a.label}</span><span style={{fontSize:11,color:"#8896b3",marginLeft:10}}>{a.note}</span></div>
                        <span style={{marginLeft:"auto",fontSize:9,padding:"2px 7px",borderRadius:3,background:SC[a.sig]+"22",color:SC[a.sig],letterSpacing:"0.12em",fontWeight:700}}>HIGH URGENCY</span>
                      </div>
                    ))}
                  </div>
                )}
                {/* News high-urgency alert */}
                {hasNews&&nd.urgency==="HIGH"&&(
                  <div style={{display:"flex",alignItems:"center",gap:12,padding:"10px 16px",background:nd.signal==="BUY"?"rgba(0,229,160,0.1)":"rgba(255,61,113,0.1)",borderLeft:`3px solid ${SC[nd.signal]}`,marginBottom:12,borderRadius:4}}>
                    <span style={{fontSize:16}}>📰</span>
                    <div><span style={{fontSize:11,fontWeight:700,color:SC[nd.signal],letterSpacing:"0.08em"}}>NEWS {nd.signal} — HIGH URGENCY</span><span style={{fontSize:11,color:"#8896b3",marginLeft:10}}>"{nd.headline}"</span></div>
                    <span style={{marginLeft:"auto",fontSize:9,padding:"2px 7px",borderRadius:3,background:"#ffd16622",color:"#ffd166",letterSpacing:"0.12em",fontWeight:700}}>NEWS ALERT</span>
                  </div>
                )}

                {/* Pressure meter */}
                {results.length>0&&(
                  <div style={{background:"#0a0f1a",border:"1px solid #1c2535",borderRadius:10,padding:"14px 18px",marginBottom:16}}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
                      <span style={{fontSize:9,letterSpacing:"0.2em",color:"#4a5a7a"}}>{hasNews?"COMPOSITE PRESSURE (TECH + NEWS)":"TECHNICAL PRESSURE METER"}</span>
                      <div style={{display:"flex",gap:10,fontSize:10}}>
                        <span style={{color:SC.BUY}}>▲{buy} BUY</span><span style={{color:"#3a4a6a"}}>·</span>
                        <span style={{color:SC.NEUTRAL}}>—{neutral}</span><span style={{color:"#3a4a6a"}}>·</span>
                        <span style={{color:SC.SELL}}>▼{sell} SELL</span>
                        {hasNews&&<><span style={{color:"#3a4a6a"}}>·</span><span style={{color:"#ffd166"}}>📰{nd.score}/100</span></>}
                      </div>
                    </div>
                    {hasNews&&(
                      <div style={{marginBottom:6}}>
                        <div style={{display:"flex",justifyContent:"space-between",fontSize:9,color:"#2a3a5a",marginBottom:3}}>
                          <span>Technical ({score}/100) — 60%</span><span>News ({nd.score}/100) — 40%</span>
                        </div>
                        <div style={{height:4,borderRadius:2,background:"#111d2e",overflow:"hidden",marginBottom:4,display:"flex"}}>
                          <div style={{width:"60%",height:"100%",background:score>55?SC.BUY:score<45?SC.SELL:"#8896b3",opacity:0.8}}/>
                          <div style={{width:`${nd.score*0.4}%`,height:"100%",background:nd.score>55?SC.BUY:nd.score<45?SC.SELL:"#ffd166",opacity:0.9}}/>
                        </div>
                      </div>
                    )}
                    <div style={{height:10,borderRadius:5,background:"#111d2e",overflow:"hidden"}}>
                      <div style={{height:"100%",width:`${compositeScore}%`,background:compositeScore>55?SC.BUY:compositeScore<45?SC.SELL:"#8896b3",borderRadius:5,transition:"width 0.6s"}}/>
                    </div>
                    <div style={{display:"flex",justifyContent:"space-between",marginTop:4,fontSize:9,color:"#2a3a5a"}}>
                      <span>STRONG SELL 0</span><span style={{color:SC[compositeSignal],fontWeight:700}}>SCORE: {compositeScore}/100</span><span>100 STRONG BUY</span>
                    </div>
                  </div>
                )}

                {/* Indicator cards grid */}
                <div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:10,marginBottom:16}}>
                  {results.map(s=>(
                    <div key={s.id} style={{background:"#0a0f1a",border:`1px solid ${s.sig==="NEUTRAL"?"#1c2535":SC[s.sig]+"33"}`,borderRadius:10,padding:"14px 16px",position:"relative",overflow:"hidden"}}>
                      <div style={{position:"absolute",top:0,left:0,width:s.urgency==="HIGH"?"100%":s.urgency==="MED"?"60%":"25%",height:2,background:s.sig==="NEUTRAL"?"#2a3a5a":SC[s.sig],borderRadius:"10px 0 0 0"}}/>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8}}>
                        <div>
                          <div style={{fontSize:9,letterSpacing:"0.15em",color:"#4a5a7a",marginBottom:3}}>{s.label}</div>
                          <div style={{fontSize:22,fontWeight:700,color:"#e2e8f0",letterSpacing:"-0.01em"}}>{s.value}</div>
                        </div>
                        <div style={{textAlign:"right"}}>
                          <div style={{fontSize:9,padding:"3px 8px",borderRadius:3,fontWeight:700,letterSpacing:"0.1em",color:SC[s.sig],background:SC[s.sig]+"18",border:`1px solid ${SC[s.sig]}33`,marginBottom:4}}>{s.sig}</div>
                          <div style={{fontSize:8,color:s.urgency==="HIGH"?"#ffd166":s.urgency==="MED"?"#8896b3":"#2a3a5a",letterSpacing:"0.1em"}}>{s.urgency} URGENCY</div>
                        </div>
                      </div>
                      <div style={{fontSize:11,color:s.sig==="NEUTRAL"?"#4a5a7a":"#8896b3",fontWeight:s.urgency==="HIGH"?600:400,marginBottom:s.gauge||s.detail?4:0}}>{s.note}</div>
                      {s.detail&&<div style={{fontSize:10,color:"#2a3a5a",marginBottom:s.gauge?6:0}}>{s.detail}</div>}
                      {s.gauge&&(
                        <div>
                          <div style={{position:"relative",height:4,borderRadius:2,overflow:"hidden",background:`linear-gradient(90deg,${s.gauge.zones.map(z=>`${z.col} ${z.from}%,${z.col} ${z.to}%`).join(",")})`}}>
                            <div style={{position:"absolute",top:-2,left:`${Math.min(98,Math.max(1,s.gauge.val))}%`,transform:"translateX(-50%)",width:3,height:8,background:"#fff",borderRadius:1}}/>
                          </div>
                          <div style={{display:"flex",justifyContent:"space-between",fontSize:8,color:"#2a3a5a",marginTop:2}}><span>{s.gauge.min}</span><span>{s.gauge.max}</span></div>
                        </div>
                      )}
                    </div>
                  ))}

                  {/* News mini-card */}
                  <div style={{background:"#0a0f1a",border:`1px solid ${hasNews?SC[nd.signal]+"44":"#1c2535"}`,borderRadius:10,padding:"14px 16px",position:"relative",overflow:"hidden",gridColumn:results.length%2===0?"span 1":"span 2"}}>
                    {hasNews&&<div style={{position:"absolute",top:0,left:0,width:nd.urgency==="HIGH"?"100%":nd.urgency==="MED"?"60%":"30%",height:2,background:SC[nd.signal],borderRadius:"10px 0 0 0"}}/>}
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                      <div style={{flex:1}}>
                        <div style={{fontSize:9,letterSpacing:"0.15em",color:"#4a5a7a",marginBottom:6}}>📰 AI NEWS & RUMORS <span style={{color:"#1a3a5a",fontWeight:400}}>(40% weight)</span></div>
                        {!hasNews&&!newsFetching[coin.cgId]&&<div style={{fontSize:11,color:"#2a3a5a"}}>Not fetched yet — fetch news to include in composite score</div>}
                        {newsFetching[coin.cgId]&&<div style={{display:"flex",gap:4,alignItems:"center"}}>{[0,1,2].map(i=><div key={i} style={{width:5,height:5,borderRadius:"50%",background:"#0e7afe",animation:"bounce 1.2s infinite",animationDelay:`${i*0.2}s`}}/>)}<span style={{fontSize:11,color:"#4a5a7a",marginLeft:8}}>Searching live news...</span></div>}
                        {nd?.error&&<div style={{fontSize:11,color:SC.SELL}}>Failed to fetch. Try again.</div>}
                        {hasNews&&<>
                          <div style={{fontSize:13,fontWeight:600,color:nd.score>60?SC.BUY:nd.score<40?SC.SELL:"#8896b3",marginBottom:3}}>"{nd.headline}"</div>
                          <div style={{fontSize:10,color:"#4a5a7a"}}>{nd.fetchedAt?.toLocaleTimeString()} · {nd.sentiment} · Risk: {nd.risk}</div>
                        </>}
                      </div>
                      <div style={{textAlign:"center",marginLeft:16,minWidth:72}}>
                        {hasNews?(
                          <>
                            <div style={{fontFamily:"Syne,sans-serif",fontWeight:800,fontSize:16,color:SC[nd.signal]}}>{nd.signal}</div>
                            <div style={{fontSize:20,fontWeight:700,color:nd.score>60?SC.BUY:nd.score<40?SC.SELL:SC.NEUTRAL}}>{nd.score}</div>
                            <div style={{fontSize:8,color:"#2a3a5a",letterSpacing:"0.08em"}}>NEWS SCORE</div>
                            <div style={{fontSize:8,color:nd.urgency==="HIGH"?"#ffd166":"#3a4a6a",marginTop:2,letterSpacing:"0.08em"}}>{nd.urgency} URGENCY</div>
                            <button onClick={()=>fetchNews(coin)} disabled={newsFetching[coin.cgId]} style={{marginTop:6,background:"none",border:"1px solid #1c2535",borderRadius:4,padding:"3px 8px",color:"#3a4a6a",fontSize:8,fontFamily:"inherit",cursor:"pointer",width:"100%"}}>↻ refresh</button>
                          </>
                        ):(
                          <button onClick={()=>fetchNews(coin)} disabled={newsFetching[coin.cgId]}
                            style={{background:newsFetching[coin.cgId]?"#1c2535":"linear-gradient(135deg,#0e7afe,#6c3de8)",border:"none",borderRadius:6,padding:"8px 10px",color:"#fff",fontSize:9,fontFamily:"inherit",cursor:newsFetching[coin.cgId]?"default":"pointer",letterSpacing:"0.08em",fontWeight:600,opacity:newsFetching[coin.cgId]?0.6:1}}>
                            {newsFetching[coin.cgId]?"...":"FETCH\nNEWS"}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  {results.length===0&&<div style={{gridColumn:"1/-1",textAlign:"center",padding:40,color:"#2a3a5a",fontSize:12}}>Loading indicators...</div>}
                </div>

                {/* S/R + ATR */}
                {sr&&(
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginBottom:16}}>
                    {[["SUPPORT (40p)",sr.support,SC.BUY,price&&sr.support?`${((price/sr.support-1)*100).toFixed(1)}% above`:""],
                      ["RESISTANCE (40p)",sr.resistance,SC.SELL,price&&sr.resistance?`${((sr.resistance/price-1)*100).toFixed(1)}% away`:""],
                      ["ATR VOLATILITY",atrVal,"#8896b3","avg true range (14)"]
                    ].map(([lbl,val,col,sub])=>(
                      <div key={lbl} style={{background:"#0a0f1a",border:`1px solid ${col}22`,borderRadius:8,padding:"12px 14px"}}>
                        <div style={{fontSize:9,color:"#4a5a7a",letterSpacing:"0.12em",marginBottom:5}}>{lbl}</div>
                        <div style={{fontSize:16,fontWeight:600,color:col}}>{val?fmt(val):"---"}</div>
                        <div style={{fontSize:9,color:"#2a3a5a",marginTop:2}}>{sub}</div>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{fontSize:10,color:"#1c2535",padding:"8px 0"}}>⚠ Not financial advice · Technical + news signals only · Past performance ≠ future results</div>
              </div>
            )}

            {/* CHART TAB */}
            {tab==="chart"&&(
              <div className="fade">
                <div style={{background:"#0a0f1a",border:"1px solid #1c2535",borderRadius:10,padding:"16px 18px",marginBottom:16}}>
                  <div style={{fontSize:9,letterSpacing:"0.15em",color:"#2a3a5a",marginBottom:12,display:"flex",gap:20}}>
                    <span>PRICE HISTORY ({history.length} ticks)</span>
                    <span style={{color:"#ffd166"}}>── EMA20</span><span style={{color:"#ef476f"}}>── EMA50</span>
                    <span style={{color:SC.BUY}}>╌ BB Upper</span><span style={{color:SC.SELL}}>╌ BB Lower</span>
                  </div>
                  <BigChart data={history} color={coin.color} bb={bbData} ema20={e20} ema50={e50}/>
                </div>
                {bbData&&(
                  <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10}}>
                    {[["BB Upper",bbData.upper,SC.SELL],["BB Middle",bbData.middle,"#8896b3"],["BB Lower",bbData.lower,SC.BUY]].map(([lbl,val,col])=>(
                      <div key={lbl} style={{background:"#0a0f1a",border:"1px solid #1c2535",borderRadius:8,padding:"12px 14px"}}>
                        <div style={{fontSize:9,color:"#3a4a6a",letterSpacing:"0.12em",marginBottom:6}}>{lbl}</div>
                        <div style={{fontSize:15,fontWeight:600,color:col}}>{fmt(val)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* NEWS TAB */}
            {tab==="news"&&(
              <div className="fade">
                <NewsPanel coin={coin} newsData={newsData[coin.cgId]} isFetching={!!newsFetching[coin.cgId]} onFetch={fetchNews} key={coin.id}/>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
