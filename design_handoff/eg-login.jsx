
// EG Platform — Unified Login (Student + Admin)
// Exports: LoginPage

function EggbertLogo({ size = 32, bg = "#57068C" }) {
  return (
    <div style={{ width: size, height: size, borderRadius: "50% 50% 45% 45%", background: bg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 22 22" fill="none">
        <circle cx="8" cy="12" r="2" fill="white" opacity="0.9"/>
        <circle cx="14" cy="12" r="2" fill="white" opacity="0.9"/>
        <path d="M8 16.5c.8.8 2 1.3 3 1.3s2.2-.5 3-1.3" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
        <path d="M11 4C7 4 4 7.5 4 11.5S7 19 11 19s7-3.5 7-7.5S15 4 11 4z" stroke="white" strokeWidth="1.4" fill="none"/>
        <path d="M9 8.5c.3-.5.9-.8 2-.8s1.7.3 2 .8" stroke="white" strokeWidth="1.2" strokeLinecap="round" opacity="0.6"/>
      </svg>
    </div>
  );
}

function LoginPage({ onLogin }) {
  const [role, setRole] = React.useState("student"); // student | admin
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [step, setStep] = React.useState("idle");
  const [showPass, setShowPass] = React.useState(false);
  const [focused, setFocused] = React.useState(null);

  const c = { bg: "#F4F0FA", surface: "#FFFFFF", border: "#E5E7EB", text: "#111827", muted: "#6B7280", input: "#FFFFFF", inputBorder: "#DDD6FE" };

  const submit = (e) => {
    e && e.preventDefault();
    setStep("loading");
    setTimeout(() => {
      setStep("done");
      setTimeout(() => onLogin && onLogin(role), 500);
    }, 1300);
  };

  const ssoLogin = () => submit();

  return (
    <div style={{ display: "flex", height: "100vh", background: c.bg }}>

      {/* Left brand panel */}
      <div style={{ width: 420, background: "#57068C", display: "flex", flexDirection: "column", padding: "48px 44px", position: "relative", overflow: "hidden", flexShrink: 0 }}>
        <div style={{ position: "absolute", width: 380, height: 380, borderRadius: "50%", border: "1px solid rgba(255,255,255,0.08)", top: -100, right: -100, pointerEvents: "none" }}/>
        <div style={{ position: "absolute", width: 260, height: 260, borderRadius: "50%", border: "1px solid rgba(255,255,255,0.06)", bottom: 80, left: -60, pointerEvents: "none" }}/>
        <div style={{ position: "absolute", width: 160, height: 160, borderRadius: "50%", background: "rgba(255,255,255,0.04)", bottom: -30, right: 50, pointerEvents: "none" }}/>

        <div style={{ marginBottom: "auto" }}>
          <img src="assets/eg-logo.png" alt="NYU Tandon General Engineering" style={{ width: 170, height: "auto", display: "block", marginBottom: 36 }}/>

          {/* Eggbert intro */}
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 24 }}>
            <EggbertLogo size={52} bg="rgba(255,255,255,0.15)"/>
            <div>
              <div style={{ color: "#FFFFFF", fontWeight: 700, fontSize: 22, letterSpacing: "-0.02em" }}>Meet Eggbert</div>
              <div style={{ color: "rgba(255,255,255,0.6)", fontSize: 13, marginTop: 2 }}>Your EG 1004 course assistant</div>
            </div>
          </div>
          <div style={{ width: 36, height: 2, background: "rgba(255,255,255,0.25)", borderRadius: 1, marginBottom: 20 }}/>
          <p style={{ color: "rgba(255,255,255,0.65)", fontSize: 14, lineHeight: 1.7, margin: "0 0 28px" }}>
            Ask Eggbert anything about EG 1004 — labs, grading, lectures, project deadlines — and get cited answers from official course materials.
          </p>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
          {["Answers grounded in official course docs", "Every response cites its source", "Available 24/7 before your next lab", "Remembers your conversation history"].map(f => (
            <div key={f} style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 18, height: 18, borderRadius: "50%", background: "rgba(255,255,255,0.15)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M2 5l2 2 4-4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
              </div>
              <span style={{ color: "rgba(255,255,255,0.72)", fontSize: 13 }}>{f}</span>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 32, fontSize: 11, color: "rgba(255,255,255,0.3)", letterSpacing: "0.04em" }}>NYU TANDON SCHOOL OF ENGINEERING · EG 1004</div>
      </div>

      {/* Right: sign-in */}
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 40 }}>
        <div style={{ width: "100%", maxWidth: 400 }}>
          <h1 style={{ fontSize: 26, fontWeight: 700, color: c.text, letterSpacing: "-0.02em", margin: "0 0 6px" }}>Sign in to Eggbert</h1>
          <p style={{ fontSize: 14, color: c.muted, margin: "0 0 28px" }}>Use your NYU credentials to continue</p>

          {/* Role toggle */}
          <div style={{ display: "flex", background: "#F3F4F6", borderRadius: 10, padding: 4, marginBottom: 24, gap: 4 }}>
            {[["student", "I'm a Student"], ["admin", "Faculty / Staff"]].map(([val, label]) => (
              <button key={val} onClick={() => setRole(val)} style={{
                flex: 1, padding: "8px 0", borderRadius: 8, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 600, transition: "all 0.15s",
                background: role === val ? ("#FFFFFF") : "transparent",
                color: role === val ? ("#57068C") : c.muted,
                boxShadow: role === val ? "0 1px 4px rgba(0,0,0,0.1)" : "none",
              }}>{label}</button>
            ))}
          </div>

          {/* NYU SSO */}
          <button onClick={ssoLogin} style={{
            width: "100%", padding: "12px 16px", borderRadius: 10, border: `1px solid ${c.border}`,
            background: c.surface, color: c.text, fontSize: 14, fontWeight: 600,
            cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 18,
            transition: "border-color 0.15s, box-shadow 0.15s",
          }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = "#57068C"; e.currentTarget.style.boxShadow = "0 0 0 3px rgba(87,6,140,0.08)"; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = c.border; e.currentTarget.style.boxShadow = "none"; }}
          >
            <svg width="18" height="18" viewBox="0 0 18 18">
              <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
              <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z" fill="#34A853"/>
              <path d="M3.964 10.71c-.18-.54-.282-1.117-.282-1.71s.102-1.17.282-1.71V4.958H.957C.347 6.173 0 7.548 0 9s.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
              <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
            </svg>
            Continue with NYU SSO
          </button>

          {/* Divider */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
            <div style={{ flex: 1, height: 1, background: c.border }}/>
            <span style={{ fontSize: 12, color: c.muted, fontWeight: 500 }}>or</span>
            <div style={{ flex: 1, height: 1, background: c.border }}/>
          </div>

          {/* Email form */}
          <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 13 }}>
            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: c.text, marginBottom: 6 }}>NYU Email</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                onFocus={() => setFocused("email")} onBlur={() => setFocused(null)}
                placeholder={role === "admin" ? "netid@nyu.edu" : "netid@nyu.edu"}
                style={{ width: "100%", padding: "10px 14px", borderRadius: 9, border: `1.5px solid ${focused === "email" ? "#57068C" : c.border}`, background: c.input, color: c.text, fontSize: 14, outline: "none", fontFamily: "inherit", transition: "border-color 0.15s", boxSizing: "border-box" }}
              />
            </div>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <label style={{ fontSize: 13, fontWeight: 600, color: c.text }}>Password</label>
                <button type="button" style={{ background: "none", border: "none", color: "#57068C", fontSize: 13, fontWeight: 600, cursor: "pointer", padding: 0 }}>Forgot?</button>
              </div>
              <div style={{ position: "relative" }}>
                <input type={showPass ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)}
                  onFocus={() => setFocused("password")} onBlur={() => setFocused(null)}
                  placeholder="••••••••"
                  style={{ width: "100%", padding: "10px 40px 10px 14px", borderRadius: 9, border: `1.5px solid ${focused === "password" ? "#57068C" : c.border}`, background: c.input, color: c.text, fontSize: 14, outline: "none", fontFamily: "inherit", transition: "border-color 0.15s", boxSizing: "border-box" }}
                />
                <button type="button" onClick={() => setShowPass(v => !v)} style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: c.muted, padding: 0 }}>
                  <Icon name="eye" size={16}/>
                </button>
              </div>
            </div>
            <button type="submit" style={{
              width: "100%", padding: "12px", borderRadius: 10, border: "none",
              background: step === "done" ? "#16A34A" : "#57068C",
              color: "white", fontSize: 15, fontWeight: 700, cursor: step === "loading" ? "not-allowed" : "pointer",
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8, transition: "background 0.3s", marginTop: 2,
            }}>
              {step === "loading" && <div style={{ width: 16, height: 16, border: "2px solid rgba(255,255,255,0.3)", borderTop: "2px solid white", borderRadius: "50%", animation: "spin 0.8s linear infinite" }}/>}
              {step === "done" && <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 8l3 3 7-7" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
              {step === "idle" && `Sign in as ${role === "admin" ? "Faculty / Staff" : "Student"}`}
              {step === "loading" && "Signing in…"}
              {step === "done" && "Welcome!"}
            </button>
          </form>

          {role === "admin" && (
            <div style={{ marginTop: 16, padding: "11px 14px", borderRadius: 9, background: "#F3E8FF", border: `1px solid ${"#DDD6FE"}`, fontSize: 12, color: "#6D28D9", lineHeight: 1.6 }}>
              Admin access is restricted to authorized EG 1004 course staff. Contact your department coordinator to request access.
            </div>
          )}
          <p style={{ marginTop: 18, fontSize: 12, color: c.muted, textAlign: "center" }}>
            By signing in you agree to NYU's{" "}
            <span style={{ color: "#57068C", cursor: "pointer", fontWeight: 500 }}>Acceptable Use Policy</span>
          </p>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { LoginPage, EggbertLogo });
