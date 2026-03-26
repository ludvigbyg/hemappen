import { useState, useEffect, useMemo, useCallback } from "react";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

// ─── SUPABASE CONFIG ───────────────────────────────────────────────────────
const SUPABASE_URL = process.env.REACT_APP_SUPABASE_URL;
const SUPABASE_KEY = process.env.REACT_APP_SUPABASE_KEY;

// Minimal Supabase client (no external lib needed)
const db = {
  headers: { "Content-Type": "application/json", "apikey": SUPABASE_KEY, "Authorization": `Bearer ${SUPABASE_KEY}` },
  async get(table, params = "") {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, { headers: this.headers });
    return r.json();
  },
  async post(table, body) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
      method: "POST", headers: { ...this.headers, "Prefer": "return=representation" }, body: JSON.stringify(body)
    });
    return r.json();
  },
  async delete(table, match) {
    await fetch(`${SUPABASE_URL}/rest/v1/${table}?${match}`, { method: "DELETE", headers: this.headers });
  },
  async upsert(table, body, onConflict) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?on_conflict=${onConflict}`, {
      method: "POST", headers: { ...this.headers, "Prefer": "resolution=merge-duplicates,return=representation" }, body: JSON.stringify(body)
    });
    return r.json();
  },
};

// Auth
const auth = {
  headers: { "Content-Type": "application/json", "apikey": SUPABASE_KEY },
  async signIn(email, password) {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: "POST", headers: this.headers, body: JSON.stringify({ email, password })
    });
    return r.json();
  },
  async signUp(email, password, name) {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
      method: "POST", headers: this.headers,
      body: JSON.stringify({ email, password, data: { display_name: name } })
    });
    return r.json();
  },
  async signOut(token) {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: "POST", headers: { ...this.headers, "Authorization": `Bearer ${token}` }
    });
  },
  async getUser(token) {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { ...this.headers, "Authorization": `Bearer ${token}` }
    });
    return r.json();
  },
};

// ─── CONSTANTS ─────────────────────────────────────────────────────────────
const CATEGORIES = ["Bostad","Mat","Transport","Nöje","Hälsa","Prenumerationer","Övrigt"];
const CAT_COLOR  = { Bostad:"#5B8DEF", Mat:"#F4A261", Transport:"#52B788", Nöje:"#C77DFF", Hälsa:"#FF6B6B", Prenumerationer:"#FFB347", Övrigt:"#ADB5BD" };
const CAT_ICON   = { Bostad:"🏠", Mat:"🛒", Transport:"🚗", Nöje:"🎬", Hälsa:"❤️", Prenumerationer:"📱", Övrigt:"📦" };
const MONTHS     = ["Jan","Feb","Mar","Apr","Maj","Jun","Jul","Aug","Sep","Okt","Nov","Dec"];

const fmt = n => new Intl.NumberFormat("sv-SE",{style:"currency",currency:"SEK",maximumFractionDigits:0}).format(n||0);
const monthLabel = ym => { const[y,m]=ym.split("-"); return `${MONTHS[+m-1]} ${y}`; };
const thisMonth  = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`; };
const nowStr     = () => new Date().toLocaleString("sv-SE");

// ─── CSS ───────────────────────────────────────────────────────────────────
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600&display=swap');
*{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent;}
body{font-family:'DM Sans',sans-serif;background:#F2F2F7;color:#1C1C1E;}
.app{max-width:430px;margin:0 auto;min-height:100svh;background:#F2F2F7;padding-bottom:90px;}

.hdr{background:rgba(242,242,247,.92);backdrop-filter:blur(20px);position:sticky;top:0;z-index:100;
  padding:48px 18px 10px;border-bottom:1px solid rgba(0,0,0,.06);}
.hdr-top{display:flex;justify-content:space-between;align-items:center;}
.hdr-title{font-size:24px;font-weight:600;letter-spacing:-.5px;}
.hdr-sub{font-size:11px;color:#8E8E93;margin-top:1px;}
.user-row{display:flex;align-items:center;gap:5px;}
.u-chip{display:flex;align-items:center;gap:5px;padding:4px 10px 4px 5px;border-radius:99px;
  border:none;cursor:pointer;font-family:'DM Sans',sans-serif;font-size:12px;font-weight:500;transition:.15s;}
.u-chip.on{color:#fff;} .u-chip.off{background:#E5E5EA;color:#636366;}
.u-dot{width:18px;height:18px;border-radius:50%;}
.badge{display:inline-block;padding:1px 6px;border-radius:5px;font-size:9px;font-weight:700;
  background:#FF9500;color:#fff;margin-left:3px;vertical-align:middle;}
.logout{background:#E5E5EA;border:none;font-size:11px;color:#8E8E93;cursor:pointer;
  font-family:'DM Sans',sans-serif;padding:4px 8px;border-radius:8px;}

.month-bar{display:flex;align-items:center;padding:8px 4px 0;}
.m-btn{background:none;border:none;font-size:22px;color:#007AFF;cursor:pointer;padding:0 6px;line-height:1;}
.m-btn:disabled{opacity:.25;cursor:default;}
.m-label{flex:1;text-align:center;font-size:14px;font-weight:600;}

.nav{position:fixed;bottom:0;left:50%;transform:translateX(-50%);width:100%;max-width:430px;
  background:rgba(242,242,247,.94);backdrop-filter:blur(20px);border-top:1px solid rgba(0,0,0,.07);
  display:flex;padding:7px 0 22px;z-index:200;}
.nbtn{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;background:none;border:none;cursor:pointer;padding:3px 0;}
.ni{font-size:19px;line-height:1;} .nl{font-size:9px;font-weight:500;color:#8E8E93;}
.nbtn.on .nl{color:#007AFF;}

.sec{padding:14px 14px 0;}
.stitle{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.8px;color:#8E8E93;padding:0 4px;margin-bottom:7px;}

.card{background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.06);}
.row{display:flex;align-items:center;padding:11px 13px;border-bottom:1px solid rgba(0,0,0,.04);gap:9px;}
.row:last-child{border-bottom:none;}
.ricon{width:32px;height:32px;border-radius:9px;display:flex;align-items:center;justify-content:center;font-size:15px;flex-shrink:0;}
.rinfo{flex:1;min-width:0;}
.rname{font-size:14px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.rsub{font-size:11px;color:#8E8E93;margin-top:1px;display:flex;align-items:center;gap:4px;flex-wrap:wrap;}
.ramt{font-size:14px;font-weight:600;white-space:nowrap;text-align:right;}
.ramt small{display:block;font-size:10px;color:#8E8E93;font-weight:400;}
.ramt.g{color:#34C759;}
.rdel{background:none;border:none;color:#FF3B30;font-size:20px;cursor:pointer;width:24px;height:24px;
  display:flex;align-items:center;justify-content:center;opacity:.6;border-radius:50%;flex-shrink:0;}
.rdel:hover{opacity:1;}
.who{width:16px;height:16px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;
  font-size:8px;font-weight:700;color:#fff;flex-shrink:0;}
.split-pill{padding:1px 6px;border-radius:99px;font-size:9px;font-weight:600;}
.split-yes{background:#34C75920;color:#1a7a30;} .split-no{background:#FF3B3015;color:#c0392b;}

.hero{margin:12px 14px 0;background:linear-gradient(140deg,#1a1a1c,#2c2c2e);
  border-radius:20px;padding:20px;box-shadow:0 6px 24px rgba(0,0,0,.18);color:#fff;}
.hero-lbl{font-size:10px;font-weight:500;opacity:.5;text-transform:uppercase;letter-spacing:.8px;}
.hero-amt{font-size:36px;font-weight:300;letter-spacing:-1.5px;margin:2px 0 12px;line-height:1;}
.hero-amt sup{font-size:16px;font-weight:400;opacity:.6;margin-right:2px;}
.hgrid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;}
.hstat-l{font-size:10px;opacity:.45;} .hstat-v{font-size:14px;font-weight:600;margin-top:2px;}
.hstat-v.g{color:#30D158;} .hstat-v.r{color:#FF453A;} .hstat-v.b{color:#64D2FF;}

.profile-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
.pcard{background:#fff;border-radius:14px;padding:14px;box-shadow:0 1px 3px rgba(0,0,0,.06);}
.pcard-top{display:flex;align-items:center;gap:8px;margin-bottom:10px;}
.pcard-avatar{width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;color:#fff;}
.pcard-name{font-size:13px;font-weight:600;} .pcard-role{font-size:10px;color:#8E8E93;}
.pcard-stat{margin-top:5px;} .pcard-stat-l{font-size:10px;color:#8E8E93;} .pcard-stat-v{font-size:14px;font-weight:600;margin-top:1px;}

.prog{background:#fff;border-radius:14px;padding:14px;box-shadow:0 1px 3px rgba(0,0,0,.06);}
.prog-top{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:9px;}
.prog-title{font-size:14px;font-weight:600;} .prog-sub{font-size:11px;color:#8E8E93;}
.track{height:8px;background:#E5E5EA;border-radius:99px;overflow:hidden;}
.fill{height:100%;background:linear-gradient(90deg,#34C759,#30D158);border-radius:99px;transition:width .7s cubic-bezier(.34,1.4,.64,1);}
.prog-foot{display:flex;justify-content:space-between;margin-top:5px;}
.ppct{font-size:11px;font-weight:600;color:#34C759;} .pleft{font-size:11px;color:#8E8E93;}

.form-card{background:#fff;border-radius:14px;padding:13px;box-shadow:0 1px 3px rgba(0,0,0,.06);}
.ig{display:flex;flex-direction:column;gap:8px;}
.inp{background:#F2F2F7;border:none;border-radius:10px;padding:10px 12px;font-size:14px;
  font-family:'DM Sans',sans-serif;color:#1C1C1E;outline:none;width:100%;}
.inp:focus{background:#E8E8ED;} .inp::placeholder{color:#C7C7CC;}
select.inp{appearance:none;cursor:pointer;}
.inp-row{display:grid;grid-template-columns:1fr 1fr;gap:8px;}
.btn{border:none;border-radius:11px;padding:11px;font-size:14px;font-weight:600;
  font-family:'DM Sans',sans-serif;cursor:pointer;width:100%;transition:.15s;}
.btn.blue{background:#007AFF;color:#fff;} .btn.blue:active{background:#0066CC;transform:scale(.97);}
.btn.gray{background:#F2F2F7;color:#007AFF;}
.btn.green{background:#34C759;color:#fff;}
.btn.orange{background:#FF9500;color:#fff;}
.btn:disabled{opacity:.5;cursor:not-allowed;}

.toggle-row{display:flex;align-items:center;justify-content:space-between;background:#F2F2F7;border-radius:10px;padding:10px 12px;}
.toggle-lbl{font-size:14px;font-weight:500;}
.toggle{position:relative;width:44px;height:26px;}
.toggle input{opacity:0;width:0;height:0;position:absolute;}
.toggle-track{position:absolute;inset:0;background:#E5E5EA;border-radius:99px;transition:.2s;}
.toggle input:checked + .toggle-track{background:#34C759;}
.toggle-thumb{position:absolute;top:3px;left:3px;width:20px;height:20px;background:#fff;border-radius:50%;transition:.2s;box-shadow:0 1px 3px rgba(0,0,0,.2);}
.toggle input:checked ~ .toggle-thumb{transform:translateX(18px);}

.chart-card{background:#fff;border-radius:14px;padding:14px;box-shadow:0 1px 3px rgba(0,0,0,.06);}
.chart-title{font-size:13px;font-weight:600;margin-bottom:10px;}

.log-row{display:flex;flex-direction:column;padding:10px 13px;border-bottom:1px solid rgba(0,0,0,.04);gap:2px;}
.log-row:last-child{border-bottom:none;}
.log-action{font-size:13px;font-weight:500;} .log-meta{font-size:11px;color:#8E8E93;}

.tab-row{display:flex;gap:6px;margin-bottom:10px;}
.tab-btn{flex:1;padding:7px;border:none;border-radius:9px;font-size:12px;font-weight:500;
  font-family:'DM Sans',sans-serif;cursor:pointer;background:#E5E5EA;color:#8E8E93;}
.tab-btn.on{background:#007AFF;color:#fff;}

.auth{min-height:100svh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:36px 22px;background:#F2F2F7;}
.auth-logo{font-size:52px;margin-bottom:10px;}
.auth-h{font-size:26px;font-weight:600;letter-spacing:-.5px;}
.auth-s{font-size:13px;color:#8E8E93;margin:4px 0 26px;text-align:center;}
.auth-card{background:#fff;border-radius:20px;padding:20px;width:100%;max-width:340px;box-shadow:0 2px 12px rgba(0,0,0,.09);}
.auth-title{font-size:16px;font-weight:600;margin-bottom:14px;}
.atabs{display:flex;gap:6px;margin-bottom:16px;}
.atab{flex:1;padding:8px;border:none;border-radius:9px;font-size:13px;font-weight:500;
  font-family:'DM Sans',sans-serif;cursor:pointer;background:#F2F2F7;color:#8E8E93;}
.atab.on{background:#007AFF;color:#fff;}
.aerr{font-size:12px;color:#FF3B30;text-align:center;margin-top:8px;padding:8px;background:#FF3B3010;border-radius:8px;}
.aok{font-size:12px;color:#34C759;text-align:center;margin-top:8px;padding:8px;background:#34C75910;border-radius:8px;}
.ainfo{font-size:11px;color:#8E8E93;text-align:center;margin-top:8px;}
.remember-row{display:flex;align-items:center;gap:8px;padding:2px 0;}
.remember-row input{width:16px;height:16px;cursor:pointer;accent-color:#007AFF;}
.remember-row label{font-size:13px;color:#636366;cursor:pointer;}
.attempts-warn{font-size:11px;color:#FF9500;text-align:center;margin-top:6px;}

.empty{text-align:center;padding:24px;color:#C7C7CC;font-size:13px;}
.loader{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:200px;gap:12px;color:#8E8E93;font-size:13px;}
.spinner{width:28px;height:28px;border:3px solid #E5E5EA;border-top-color:#007AFF;border-radius:50%;animation:spin .8s linear infinite;}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
.page{animation:up .2s ease;}
.copy-banner{background:#1C1C1E;color:#fff;font-size:13px;font-weight:500;padding:10px 14px;border-radius:10px;
  display:flex;align-items:center;justify-content:space-between;margin-top:8px;}
`;

// ─── TOGGLE ────────────────────────────────────────────────────────────────
function Toggle({ checked, onChange }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
      <div className="toggle-track" />
      <div className="toggle-thumb" />
    </label>
  );
}

// ─── AUTH SCREEN ───────────────────────────────────────────────────────────
function AuthScreen({ onLogin }) {
  const [email, setEmail]       = useState(() => localStorage.getItem("hem_email") || "");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(() => !!localStorage.getItem("hem_email"));
  const [err, setErr]           = useState("");
  const [loading, setLoading]   = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [locked, setLocked]     = useState(false);
  const [lockSec, setLockSec]   = useState(0);

  // Auto-login from saved session
  useEffect(() => {
    const token = localStorage.getItem("hem_token");
    if (!token) return;
    auth.getUser(token).then(u => {
      if (u?.id) onLogin({ id: u.id, email: u.email, name: u.user_metadata?.display_name || u.email.split("@")[0], token });
      else localStorage.removeItem("hem_token");
    });
  }, []);

  // Lockout countdown
  useEffect(() => {
    if (!locked || lockSec <= 0) { if (locked && lockSec === 0) setLocked(false); return; }
    const t = setTimeout(() => setLockSec(n => n - 1), 1000);
    return () => clearTimeout(t);
  }, [locked, lockSec]);

  async function submit() {
    if (locked) return;
    setErr(""); setLoading(true);
    try {
      const res = await auth.signIn(email, password);
      if (res.error || !res.access_token) {
        const next = attempts + 1;
        setAttempts(next);
        if (next >= 5) { setLocked(true); setLockSec(30); setErr("För många försök. Vänta 30 sekunder."); }
        else setErr(`Fel e-post eller lösenord. (${5 - next} försök kvar)`);
      } else {
        if (remember) { localStorage.setItem("hem_email", email); localStorage.setItem("hem_token", res.access_token); }
        else { localStorage.removeItem("hem_email"); localStorage.removeItem("hem_token"); }
        const u = res.user;
        onLogin({ id: u.id, email: u.email, name: u.user_metadata?.display_name || u.email.split("@")[0], token: res.access_token });
      }
    } catch { setErr("Nätverksfel — försök igen."); }
    setLoading(false);
  }

  return (
    <div className="auth">
      <div className="auth-logo">🏡</div>
      <div className="auth-h">Hemappen</div>
      <div className="auth-s">Privat hushållsekonomi<br />för Ludvig & Sandra</div>
      <div className="auth-card">
        <div className="auth-title">🔒 Logga in</div>
        <div className="ig">
          <input className="inp" placeholder="E-post" type="email" value={email}
            onChange={e => setEmail(e.target.value)} autoComplete="email" />
          <input className="inp" placeholder="Lösenord" type="password" value={password}
            onChange={e => setPassword(e.target.value)} onKeyDown={e => e.key === "Enter" && submit()}
            autoComplete="current-password" />
          <div className="remember-row">
            <input type="checkbox" id="rem" checked={remember} onChange={e => setRemember(e.target.checked)} />
            <label htmlFor="rem">Kom ihåg mig i 30 dagar</label>
          </div>
          <button className="btn blue" onClick={submit} disabled={loading || locked}>
            {locked ? `Låst ${lockSec}s` : loading ? "…" : "Logga in"}
          </button>
        </div>
        {err && <div className="aerr">{err}</div>}
        {attempts > 0 && attempts < 5 && <div className="attempts-warn">⚠️ {5 - attempts} försök kvar</div>}
        <div className="ainfo">🔒 Privat app — endast inbjudna</div>
      </div>
    </div>
  );
}

// ─── MAIN APP ──────────────────────────────────────────────────────────────
export default function App() {
  const [user, setUser]           = useState(null);
  const [profiles, setProfiles]   = useState([]);
  const [tab, setTab]             = useState("dashboard");
  const [expTab, setExpTab]       = useState("fixed");
  const [month, setMonth]         = useState(thisMonth);
  const [fixedExp, setFixedExp]   = useState([]);
  const [varExp, setVarExp]       = useState([]);
  const [income, setIncome]       = useState([]);
  const [savings, setSavings]     = useState({ goal: 5000, current: 0 });
  const [auditLog, setAuditLog]   = useState([]);
  const [history, setHistory]     = useState([]);
  const [loading, setLoading]     = useState(false);
  const [form, setForm]           = useState({ name:"", amount:"", category:"Bostad", split:true, type:"fixed", date: new Date().toISOString().slice(0,10) });
  const [savForm, setSavForm]     = useState({ goal:5000, current:0 });
  const [copyLoading, setCopyLoading] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState("");

  // Auth headers with user token
  const authedDb = useMemo(() => {
    if (!user) return db;
    return {
      ...db,
      headers: { ...db.headers, "Authorization": `Bearer ${user.token}` },
    };
  }, [user]);

  // Load profile info for all users
  const loadProfiles = useCallback(async () => {
    const data = await authedDb.get("profiles", "select=*");
    if (Array.isArray(data)) setProfiles(data);
  }, [authedDb]);

  // Load month data
  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [fe, ve, inc, sav, log] = await Promise.all([
      authedDb.get("fixed_expenses",    `month=eq.${month}&select=*,profiles(display_name,color)&order=created_at.asc`),
      authedDb.get("variable_expenses", `month=eq.${month}&select=*,profiles(display_name,color)&order=date.desc`),
      authedDb.get("income",            `month=eq.${month}&select=*,profiles(display_name,color)&order=created_at.asc`),
      authedDb.get("savings",           `month=eq.${month}&select=*`),
      authedDb.get("audit_log",         `select=*&order=created_at.desc&limit=30`),
    ]);
    if (Array.isArray(fe))  setFixedExp(fe);
    if (Array.isArray(ve))  setVarExp(ve);
    if (Array.isArray(inc)) setIncome(inc);
    if (Array.isArray(sav) && sav[0]) { setSavings(sav[0]); setSavForm({ goal: sav[0].goal, current: sav[0].current }); }
    else { setSavings({ goal:5000, current:0 }); setSavForm({ goal:5000, current:0 }); }
    if (Array.isArray(log)) setAuditLog(log);
    setLoading(false);
  }, [user, month, authedDb]);

  // Load history (last 6 months)
  const loadHistory = useCallback(async () => {
    if (!user) return;
    const months = [];
    const d = new Date();
    for (let i = 5; i >= 0; i--) {
      const t = new Date(d.getFullYear(), d.getMonth() - i, 1);
      months.push(`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,"0")}`);
    }
    const rows = await Promise.all(months.map(async m => {
      const [fe, ve, inc] = await Promise.all([
        authedDb.get("fixed_expenses",    `month=eq.${m}&select=amount`),
        authedDb.get("variable_expenses", `month=eq.${m}&select=amount`),
        authedDb.get("income",            `month=eq.${m}&select=amount`),
      ]);
      const fasta   = (Array.isArray(fe)  ? fe  : []).reduce((s,e)=>s+e.amount,0);
      const rörliga = (Array.isArray(ve)  ? ve  : []).reduce((s,e)=>s+e.amount,0);
      const inkomst = (Array.isArray(inc) ? inc : []).reduce((s,i)=>s+i.amount,0);
      const [,mm] = m.split("-");
      return { m: MONTHS[+mm-1], inkomst, fasta, rörliga, sparande: Math.max(0, inkomst-fasta-rörliga) };
    }));
    setHistory(rows);
  }, [user, authedDb]);

  useEffect(() => { if (user) { loadProfiles(); loadData(); loadHistory(); } }, [user, month]);

  // Helpers
  const profileOf = id => profiles.find(p => p.id === id) || { display_name:"?", color:"#8E8E93" };
  const isAdmin   = user?.email === "bygdenludvig@gmail.com" || profiles.find(p=>p.id===user?.id)?.role === "admin";

  async function addLog(action) {
    await authedDb.post("audit_log", { user_id: user.id, user_name: user.name, action });
  }

  async function addFixedExpense() {
    if (!form.name || !form.amount) return;
    const amount = parseInt(form.amount);
    if (isNaN(amount) || amount <= 0) return;
    await authedDb.post("fixed_expenses", { user_id:user.id, month, name:form.name, amount, category:form.category, split:form.split });
    await addLog(`Lade till fast utgift: ${form.name} ${fmt(amount)}`);
    setForm(f => ({ ...f, name:"", amount:"" }));
    loadData();
  }

  async function addVarExpense() {
    if (!form.name || !form.amount) return;
    const amount = parseInt(form.amount);
    if (isNaN(amount) || amount <= 0) return;
    await authedDb.post("variable_expenses", { user_id:user.id, month, name:form.name, amount, category:form.category, split:form.split, date:form.date });
    await addLog(`Lade till rörlig utgift: ${form.name} ${fmt(amount)}`);
    setForm(f => ({ ...f, name:"", amount:"" }));
    loadData();
  }

  async function addIncome() {
    if (!form.name || !form.amount) return;
    const amount = parseInt(form.amount);
    if (isNaN(amount) || amount <= 0) return;
    await authedDb.post("income", { user_id:user.id, month, name:form.name, amount });
    await addLog(`Lade till inkomst: ${form.name} ${fmt(amount)}`);
    setForm(f => ({ ...f, name:"", amount:"" }));
    loadData();
  }

  async function delFixed(id)  { await authedDb.delete("fixed_expenses",    `id=eq.${id}`); loadData(); }
  async function delVar(id)    { await authedDb.delete("variable_expenses", `id=eq.${id}`); loadData(); }
  async function delIncome(id) { await authedDb.delete("income",            `id=eq.${id}`); loadData(); }

  async function saveSavings() {
    await authedDb.upsert("savings", { user_id:user.id, month, goal:savForm.goal, current:savForm.current }, "month");
    setSavings(savForm);
    await addLog(`Uppdaterade sparmål: ${fmt(savForm.goal)}`);
    loadData();
  }

  // Copy fixed expenses from previous month
  async function copyFromLastMonth() {
    setCopyLoading(true);
    const [y,m] = month.split("-").map(Number);
    const prev  = new Date(y, m-2, 1);
    const prevMonth = `${prev.getFullYear()}-${String(prev.getMonth()+1).padStart(2,"0")}`;
    const existing = await authedDb.get("fixed_expenses", `month=eq.${month}&select=name`);
    const existingNames = (Array.isArray(existing) ? existing : []).map(e=>e.name);
    const prevFixed = await authedDb.get("fixed_expenses", `month=eq.${prevMonth}&select=*`);
    if (!Array.isArray(prevFixed) || prevFixed.length === 0) {
      setCopiedMsg("Inga fasta kostnader hittades från förra månaden.");
      setCopyLoading(false);
      setTimeout(() => setCopiedMsg(""), 3000);
      return;
    }
    const toInsert = prevFixed
      .filter(e => !existingNames.includes(e.name))
      .map(({ id, created_at, ...rest }) => ({ ...rest, month }));
    if (toInsert.length === 0) {
      setCopiedMsg("Alla fasta kostnader finns redan för denna månad.");
    } else {
      await authedDb.post("fixed_expenses", toInsert);
      await addLog(`Kopierade ${toInsert.length} fasta utgifter från ${monthLabel(prevMonth)}`);
      setCopiedMsg(`✅ ${toInsert.length} kostnader kopierade från ${monthLabel(prevMonth)}!`);
    }
    setCopyLoading(false);
    loadData();
    setTimeout(() => setCopiedMsg(""), 3000);
  }

  function exportCSV() {
    const rows = [
      ["Typ","Namn","Belopp","Kategori","Delas","Datum","Tillagd av","Månad"],
      ...fixedExp.map(e=>["Fast",e.name,e.amount,e.category,e.split?"Ja":"Nej","–",e.profiles?.display_name||"–",month]),
      ...varExp.map(e=>["Rörlig",e.name,e.amount,e.category,e.split?"Ja":"Nej",e.date||"–",e.profiles?.display_name||"–",month]),
      ...income.map(i=>["Inkomst",i.name,i.amount,"–","–","–",i.profiles?.display_name||"–",month]),
    ];
    const csv = rows.map(r=>r.join(",")).join("\n");
    const a = document.createElement("a");
    a.href="data:text/csv;charset=utf-8,\uFEFF"+encodeURIComponent(csv);
    a.download=`hemappen-${month}.csv`; a.click();
  }

  async function logout() {
    await addLog("Loggade ut");
    await auth.signOut(user.token);
    localStorage.removeItem("hem_token");
    setUser(null);
  }

  function changeMonth(dir) {
    const [y,m] = month.split("-").map(Number);
    const d = new Date(y, m-1+dir, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`);
  }

  // Computed
  const totalFixed  = fixedExp.reduce((s,e)=>s+e.amount,0);
  const totalVar    = varExp.reduce((s,e)=>s+e.amount,0);
  const totalExp    = totalFixed + totalVar;
  const totalInc    = income.reduce((s,i)=>s+i.amount,0);
  const remaining   = totalInc - totalExp;
  const savPct      = savings.goal > 0 ? Math.min(100,Math.round((savings.current/savings.goal)*100)) : 0;
  const allExp      = [...fixedExp, ...varExp];
  const expByCat    = useMemo(()=>allExp.reduce((a,e)=>({...a,[e.category]:(a[e.category]||0)+e.amount}),{}), [allExp]);

  const profileStats = useMemo(() => profiles.map(p => {
    const inc    = income.filter(i=>i.user_id===p.id).reduce((s,i)=>s+i.amount,0);
    const own    = allExp.filter(e=>e.user_id===p.id&&!e.split).reduce((s,e)=>s+e.amount,0);
    const shared = allExp.filter(e=>e.split).reduce((s,e)=>s+e.amount,0)/2;
    return { ...p, income:inc, ownExp:own, sharedShare:shared, net:inc-own-shared };
  }), [profiles, income, allExp]);

  if (!user) return <><style>{CSS}</style><AuthScreen onLogin={setUser}/></>;

  return (
    <>
      <style>{CSS}</style>
      <div className="app">

        {/* Header */}
        <div className="hdr">
          <div className="hdr-top">
            <div>
              <div className="hdr-title">🏡 Hemappen</div>
              <div className="hdr-sub">{user.name}{isAdmin && <span className="badge">ADMIN</span>}</div>
            </div>
            <div className="user-row">
              {profiles.map(p=>(
                <button key={p.id} className={`u-chip ${user.id===p.id?"on":"off"}`}
                  style={user.id===p.id?{background:p.color}:{}} title={p.display_name}>
                  <div className="u-dot" style={{background:p.color}}/>
                  {p.display_name}
                </button>
              ))}
              <button className="logout" onClick={logout}>Logga ut</button>
            </div>
          </div>
          <div className="month-bar">
            <button className="m-btn" onClick={()=>changeMonth(-1)}>‹</button>
            <div className="m-label">{monthLabel(month)}</div>
            <button className="m-btn" onClick={()=>changeMonth(1)} disabled={month===thisMonth()}>›</button>
          </div>
        </div>

        {loading && <div className="loader"><div className="spinner"/><span>Laddar {monthLabel(month)}…</span></div>}

        {!loading && <>

        {/* ── DASHBOARD ── */}
        {tab==="dashboard" && <div className="page">
          <div className="hero">
            <div className="hero-lbl">Totalt kvar</div>
            <div className="hero-amt"><sup>kr</sup>{remaining.toLocaleString("sv-SE")}</div>
            <div className="hgrid">
              <div><div className="hstat-l">Inkomst</div><div className="hstat-v g">{fmt(totalInc)}</div></div>
              <div><div className="hstat-l">Fasta</div><div className="hstat-v r">{fmt(totalFixed)}</div></div>
              <div><div className="hstat-l">Rörliga</div><div className="hstat-v r">{fmt(totalVar)}</div></div>
              <div><div className="hstat-l">Totalt ut</div><div className="hstat-v r">{fmt(totalExp)}</div></div>
              <div><div className="hstat-l">Sparkvot</div><div className="hstat-v b">{totalInc>0?Math.round((Math.max(0,remaining)/totalInc)*100):0}%</div></div>
              <div><div className="hstat-l">Poster</div><div className="hstat-v">{allExp.length}</div></div>
            </div>
          </div>

          {profileStats.length > 0 && (
            <div className="sec">
              <div className="stitle">Per person</div>
              <div className="profile-grid">
                {profileStats.map(p=>(
                  <div className="pcard" key={p.id}>
                    <div className="pcard-top">
                      <div className="pcard-avatar" style={{background:p.color}}>{p.display_name?.[0]}</div>
                      <div><div className="pcard-name">{p.display_name}</div><div className="pcard-role">{p.role==="admin"?"Admin":"Medlem"}</div></div>
                    </div>
                    <div className="pcard-stat"><div className="pcard-stat-l">Inkomst</div><div className="pcard-stat-v" style={{color:"#34C759"}}>{fmt(p.income)}</div></div>
                    <div className="pcard-stat"><div className="pcard-stat-l">Egna utgifter</div><div className="pcard-stat-v">{fmt(p.ownExp)}</div></div>
                    <div className="pcard-stat"><div className="pcard-stat-l">Delad andel</div><div className="pcard-stat-v">{fmt(p.sharedShare)}</div></div>
                    <div style={{marginTop:8,paddingTop:8,borderTop:"1px solid #F2F2F7"}}>
                      <div className="pcard-stat-l">Netto kvar</div>
                      <div className="pcard-stat-v" style={{color:p.net>=0?"#34C759":"#FF3B30"}}>{fmt(p.net)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="sec">
            <div className="stitle">Sparmål</div>
            <div className="prog">
              <div className="prog-top"><div className="prog-title">🎯 {fmt(savings.goal)} / månad</div><div className="prog-sub">{fmt(savings.current)} inbetalt</div></div>
              <div className="track"><div className="fill" style={{width:`${savPct}%`}}/></div>
              <div className="prog-foot"><div className="ppct">{savPct}% uppnått</div><div className="pleft">{fmt(Math.max(0,savings.goal-savings.current))} kvar</div></div>
            </div>
          </div>

          <div className="sec">
            <div className="stitle">Kategorier</div>
            <div className="card">
              {Object.entries(expByCat).sort((a,b)=>b[1]-a[1]).map(([cat,amt])=>(
                <div className="row" key={cat}>
                  <div className="ricon" style={{background:`${CAT_COLOR[cat]||"#ADB5BD"}20`}}>{CAT_ICON[cat]||"📦"}</div>
                  <div className="rinfo">
                    <div className="rname">{cat}</div>
                    <div style={{marginTop:4,height:4,background:"#F2F2F7",borderRadius:99,overflow:"hidden"}}>
                      <div style={{height:"100%",width:`${totalExp>0?Math.round((amt/totalExp)*100):0}%`,background:CAT_COLOR[cat]||"#ADB5BD",borderRadius:99}}/>
                    </div>
                  </div>
                  <div className="ramt">{fmt(amt)}<small>{totalExp>0?Math.round((amt/totalExp)*100):0}%</small></div>
                </div>
              ))}
              {Object.keys(expByCat).length===0 && <div className="empty">Inga utgifter denna månad</div>}
            </div>
          </div>
        </div>}

        {/* ── EXPENSES ── */}
        {tab==="expenses" && <div className="page">
          <div className="sec">
            <div className="tab-row">
              <button className={`tab-btn ${expTab==="fixed"?"on":""}`} onClick={()=>setExpTab("fixed")}>🔒 Fasta ({fmt(totalFixed)})</button>
              <button className={`tab-btn ${expTab==="variable"?"on":""}`} onClick={()=>setExpTab("variable")}>🔄 Rörliga ({fmt(totalVar)})</button>
            </div>

            {expTab==="fixed" && <>
              <div className="stitle">Fasta kostnader</div>
              <div className="card">
                {fixedExp.map(e=>(
                  <div className="row" key={e.id}>
                    <div className="ricon" style={{background:`${CAT_COLOR[e.category]||"#ADB5BD"}20`}}>{CAT_ICON[e.category]||"📦"}</div>
                    <div className="rinfo">
                      <div className="rname">{e.name}</div>
                      <div className="rsub">
                        {e.category}
                        <div className="who" style={{background:e.profiles?.color||"#8E8E93"}}>{e.profiles?.display_name?.[0]||"?"}</div>
                        <span className={`split-pill ${e.split?"split-yes":"split-no"}`}>{e.split?"½ delas":"Egen"}</span>
                      </div>
                    </div>
                    <div className="ramt">{fmt(e.amount)}{e.split&&<small>({fmt(e.amount/2)} var)</small>}</div>
                    {e.user_id===user.id && <button className="rdel" onClick={()=>delFixed(e.id)}>×</button>}
                  </div>
                ))}
                {fixedExp.length===0 && <div className="empty">Inga fasta kostnader denna månad</div>}
              </div>
              {copiedMsg && <div className="copy-banner">{copiedMsg}</div>}
              <div style={{marginTop:8}}>
                <button className="btn orange" onClick={copyFromLastMonth} disabled={copyLoading}>
                  {copyLoading ? "Kopierar…" : "📋 Kopiera fasta från förra månaden"}
                </button>
              </div>
            </>}

            {expTab==="variable" && <>
              <div className="stitle">Rörliga kostnader</div>
              <div className="card">
                {varExp.map(e=>(
                  <div className="row" key={e.id}>
                    <div className="ricon" style={{background:`${CAT_COLOR[e.category]||"#ADB5BD"}20`}}>{CAT_ICON[e.category]||"📦"}</div>
                    <div className="rinfo">
                      <div className="rname">{e.name}</div>
                      <div className="rsub">
                        {e.date} · {e.category}
                        <div className="who" style={{background:e.profiles?.color||"#8E8E93"}}>{e.profiles?.display_name?.[0]||"?"}</div>
                        <span className={`split-pill ${e.split?"split-yes":"split-no"}`}>{e.split?"½ delas":"Egen"}</span>
                      </div>
                    </div>
                    <div className="ramt">{fmt(e.amount)}{e.split&&<small>({fmt(e.amount/2)} var)</small>}</div>
                    {e.user_id===user.id && <button className="rdel" onClick={()=>delVar(e.id)}>×</button>}
                  </div>
                ))}
                {varExp.length===0 && <div className="empty">Inga rörliga kostnader</div>}
              </div>
            </>}
          </div>

          <div className="sec">
            <div className="stitle">Lägg till kostnad</div>
            <div className="form-card">
              <div className="ig">
                <div className="tab-row">
                  <button className={`tab-btn ${form.type==="fixed"?"on":""}`} onClick={()=>setForm(f=>({...f,type:"fixed"}))}>🔒 Fast</button>
                  <button className={`tab-btn ${form.type==="variable"?"on":""}`} onClick={()=>setForm(f=>({...f,type:"variable"}))}>🔄 Rörlig</button>
                </div>
                <input className="inp" placeholder="Namn" value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))}/>
                <div className="inp-row">
                  <input className="inp" placeholder="Belopp (kr)" type="number" value={form.amount} onChange={e=>setForm(f=>({...f,amount:e.target.value}))}/>
                  <select className="inp" value={form.category} onChange={e=>setForm(f=>({...f,category:e.target.value}))}>
                    {CATEGORIES.map(c=><option key={c}>{c}</option>)}
                  </select>
                </div>
                {form.type==="variable" && <input className="inp" type="date" value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))}/>}
                <div className="toggle-row">
                  <span className="toggle-lbl">🤝 Dela 50/50</span>
                  <Toggle checked={form.split} onChange={v=>setForm(f=>({...f,split:v}))}/>
                </div>
                <button className="btn blue" onClick={form.type==="fixed"?addFixedExpense:addVarExpense}>Lägg till</button>
              </div>
            </div>
          </div>
        </div>}

        {/* ── INCOME ── */}
        {tab==="income" && <div className="page">
          <div className="sec">
            <div className="stitle">Inkomster · {fmt(totalInc)}</div>
            <div className="card">
              {income.map(i=>(
                <div className="row" key={i.id}>
                  <div className="ricon" style={{background:"#34C75918"}}>💰</div>
                  <div className="rinfo">
                    <div className="rname">{i.name}</div>
                    <div className="rsub"><div className="who" style={{background:i.profiles?.color||"#8E8E93"}}>{i.profiles?.display_name?.[0]||"?"}</div>{i.profiles?.display_name}</div>
                  </div>
                  <div className="ramt g">{fmt(i.amount)}</div>
                  {i.user_id===user.id && <button className="rdel" onClick={()=>delIncome(i.id)}>×</button>}
                </div>
              ))}
              {income.length===0 && <div className="empty">Inga inkomster denna månad</div>}
            </div>
          </div>
          <div className="sec">
            <div className="stitle">Lägg till inkomst</div>
            <div className="form-card">
              <div className="ig">
                <input className="inp" placeholder="Namn (t.ex. Lön)" value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))}/>
                <input className="inp" placeholder="Belopp (kr)" type="number" value={form.amount} onChange={e=>setForm(f=>({...f,amount:e.target.value}))}/>
                <button className="btn blue" onClick={addIncome}>Lägg till inkomst</button>
              </div>
            </div>
          </div>
        </div>}

        {/* ── HISTORY ── */}
        {tab==="history" && <div className="page">
          <div className="sec">
            <div className="stitle">Senaste 6 månader</div>
            <div className="chart-card">
              <div className="chart-title">Inkomst vs Utgifter</div>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={history} margin={{left:-22,right:4,top:4,bottom:0}}>
                  <XAxis dataKey="m" tick={{fontSize:10,fill:"#8E8E93"}} axisLine={false} tickLine={false}/>
                  <YAxis tick={{fontSize:9,fill:"#8E8E93"}} axisLine={false} tickLine={false}/>
                  <Tooltip formatter={v=>fmt(v)} contentStyle={{borderRadius:10,border:"none",boxShadow:"0 2px 8px rgba(0,0,0,.12)",fontSize:12}}/>
                  <Bar dataKey="inkomst" fill="#34C759" radius={[3,3,0,0]} name="Inkomst"/>
                  <Bar dataKey="fasta"   fill="#5B8DEF" radius={[3,3,0,0]} name="Fasta"/>
                  <Bar dataKey="rörliga" fill="#F4A261" radius={[3,3,0,0]} name="Rörliga"/>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="sec">
            <div className="chart-card">
              <div className="chart-title">Sparande över tid</div>
              <ResponsiveContainer width="100%" height={160}>
                <LineChart data={history} margin={{left:-22,right:8,top:4,bottom:0}}>
                  <XAxis dataKey="m" tick={{fontSize:10,fill:"#8E8E93"}} axisLine={false} tickLine={false}/>
                  <YAxis tick={{fontSize:9,fill:"#8E8E93"}} axisLine={false} tickLine={false}/>
                  <Tooltip formatter={v=>fmt(v)} contentStyle={{borderRadius:10,border:"none",boxShadow:"0 2px 8px rgba(0,0,0,.12)",fontSize:12}}/>
                  <Line type="monotone" dataKey="sparande" stroke="#007AFF" strokeWidth={2.5} dot={{r:4,fill:"#007AFF",strokeWidth:0}} name="Sparande"/>
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="sec">
            <div className="stitle">Sparmål · {monthLabel(month)}</div>
            <div className="form-card">
              <div className="ig">
                <div style={{fontSize:12,color:"#8E8E93"}}>Mål per månad (kr)</div>
                <input className="inp" type="number" value={savForm.goal} onChange={e=>setSavForm(f=>({...f,goal:+e.target.value}))}/>
                <div style={{fontSize:12,color:"#8E8E93"}}>Inbetalt hittills</div>
                <input className="inp" type="number" value={savForm.current} onChange={e=>setSavForm(f=>({...f,current:+e.target.value}))}/>
                <button className="btn green" onClick={saveSavings}>Spara</button>
              </div>
            </div>
          </div>

          <div className="sec">
            <div className="stitle">Exportera</div>
            <div className="form-card">
              <button className="btn gray" onClick={exportCSV}>📄 Exportera {monthLabel(month)} som CSV</button>
            </div>
          </div>

          {isAdmin && (
            <div className="sec">
              <div className="stitle">🔐 Systemlogg</div>
              <div className="card">
                {auditLog.map((l,i)=>(
                  <div className="log-row" key={i}>
                    <div className="log-action">{l.action}</div>
                    <div className="log-meta">{new Date(l.created_at).toLocaleString("sv-SE")} · {l.user_name}</div>
                  </div>
                ))}
                {auditLog.length===0 && <div className="empty">Ingen logg ännu</div>}
              </div>
            </div>
          )}
          <div style={{height:8}}/>
        </div>}

        </>}

        <nav className="nav">
          {[
            {id:"dashboard",icon:"📊",label:"Dashboard"},
            {id:"expenses", icon:"💸",label:"Kostnader"},
            {id:"income",   icon:"💰",label:"Inkomster"},
            {id:"history",  icon:"📈",label:"Historik"},
          ].map(n=>(
            <button key={n.id} className={`nbtn ${tab===n.id?"on":""}`} onClick={()=>setTab(n.id)}>
              <span className="ni">{n.icon}</span>
              <span className="nl">{n.label}</span>
            </button>
          ))}
        </nav>
      </div>
    </>
  );
}
