
// EG Platform — Sidebar + top-level shell
// Exports: Sidebar, TopBar, Shell

const NAV_ITEMS = [
  { id: "dashboard",  label: "Dashboard",      icon: "grid",    section: "admin" },
  { id: "documents",  label: "Documents",      icon: "doc",     section: "admin" },
  { id: "review",     label: "Query Review",   icon: "star",    section: "admin" },
  { id: "playground", label: "Playground",     icon: "flask",   section: "admin" },
  { id: "health",     label: "System Health",  icon: "pulse",   section: "admin" },
  { id: "onboarding", label: "Setup Checklist",icon: "check",   section: "admin" },

];

const MOCK_HISTORY = [
  { id: "h1", title: "Grading weights for EG 1004", time: "Today, 2:14 PM" },
  { id: "h2", title: "How to format a lab report", time: "Today, 11:30 AM" },
  { id: "h3", title: "CAD software used in labs", time: "Yesterday" },
  { id: "h4", title: "Design project deadline", time: "Yesterday" },
  { id: "h5", title: "Late submission policy", time: "Mon, Apr 21" },
  { id: "h6", title: "Pre-lab quiz requirements", time: "Mon, Apr 21" },
];

function Icon({ name, size = 18 }) {
  const s = { width: size, height: size, display: "block", flexShrink: 0 };
  const icons = {
    chat: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M3 5a2 2 0 012-2h10a2 2 0 012 2v7a2 2 0 01-2 2H7l-4 3V5z" strokeLinejoin="round"/>
      </svg>
    ),
    grid: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <rect x="3" y="3" width="6" height="6" rx="1"/><rect x="11" y="3" width="6" height="6" rx="1"/>
        <rect x="3" y="11" width="6" height="6" rx="1"/><rect x="11" y="11" width="6" height="6" rx="1"/>
      </svg>
    ),
    doc: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M5 3h7l4 4v11a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1z"/>
        <path d="M12 3v4h4M7 9h6M7 12h6M7 15h4" strokeLinecap="round"/>
      </svg>
    ),
    flask: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M7 3h6M8 3v5l-4 8a1 1 0 00.9 1.5h10.2a1 1 0 00.9-1.5l-4-8V3" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    ),
    pulse: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M2 10h3l2-6 3 12 2-8 2 4h4" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    ),
    moon: (
      <svg style={s} viewBox="0 0 20 20" fill="currentColor">
        <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z"/>
      </svg>
    ),
    sun: (
      <svg style={s} viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z" clipRule="evenodd"/>
      </svg>
    ),
    logout: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M13 7l3 3m0 0l-3 3m3-3H8m0-7H5a1 1 0 00-1 1v12a1 1 0 001 1h3" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    ),
    upload: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M10 13V4m0 0L7 7m3-3l3 3" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M3 15h14" strokeLinecap="round"/>
      </svg>
    ),
    check: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 10l4 4 8-8" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    ),
    warn: (
      <svg style={s} viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd"/>
      </svg>
    ),
    x: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round"/>
      </svg>
    ),
    send: (
      <svg style={s} viewBox="0 0 20 20" fill="currentColor">
        <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z"/>
      </svg>
    ),
    star: (
      <svg style={s} viewBox="0 0 20 20" fill="currentColor">
        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/>
      </svg>
    ),
    thumb_up: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M7 10v7M3 13v4h4l6-3 1-7H7l1-4a1 1 0 00-1-1H5l-2 4v3h4z" strokeLinejoin="round"/>
      </svg>
    ),
    thumb_down: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M13 10V3M17 7V3h-4l-6 3-1 7h7l-1 4a1 1 0 001 1h2l2-4V7h-4z" strokeLinejoin="round"/>
      </svg>
    ),
    copy: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <rect x="8" y="8" width="9" height="9" rx="1"/><path d="M5 12H4a1 1 0 01-1-1V4a1 1 0 011-1h7a1 1 0 011 1v1" strokeLinecap="round"/>
      </svg>
    ),
    refresh: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M4 4v5h5M16 16v-5h-5" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M20.49 9A9 9 0 005.64 5.64L1 10m18 0l-4.64 4.36A9 9 0 013.51 11" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    ),
    chevron_right: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M7 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    ),
    plus: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M10 4v12M4 10h12" strokeLinecap="round"/>
      </svg>
    ),
    search: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="8" cy="8" r="5"/><path d="M16 16l-3.5-3.5" strokeLinecap="round"/>
      </svg>
    ),
    trash: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    ),
    eye: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M1 10s3-7 9-7 9 7 9 7-3 7-9 7-9-7-9-7z"/><circle cx="10" cy="10" r="3"/>
      </svg>
    ),
    filter: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M3 5h14M6 10h8M9 15h2" strokeLinecap="round"/>
      </svg>
    ),
    download: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M10 4v8m0 0l-3-3m3 3l3-3M3 15h14" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    ),
    key: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="7" cy="11" r="4"/><path d="M10.5 9.5l6-6M15 4l1 1M13 7l1 1" strokeLinecap="round"/>
      </svg>
    ),
    user: (
      <svg style={s} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="10" cy="7" r="3"/><path d="M4 17c0-3.3 2.7-6 6-6s6 2.7 6 6" strokeLinecap="round"/>
      </svg>
    ),
  };
  return icons[name] || <svg style={s} viewBox="0 0 20 20"><circle cx="10" cy="10" r="4" fill="currentColor" opacity="0.3"/></svg>;
}

function Sidebar({ page, setPage, adminMode, setAdminMode, userRole, userName, onLogout, activeHistoryId, setActiveHistoryId, onNewChat }) {
  const c = {
    bg: "#57068C", text: "#EDE9F6", muted: "#C4A8E0",
    active: "#FFFFFF", activeBg: "rgba(255,255,255,0.15)", hover: "rgba(255,255,255,0.08)",
    divider: "rgba(255,255,255,0.12)", badge: "#A855F7"
  };

  return (
    <div style={{
      width: 220, minHeight: "100vh", background: c.bg,
      display: "flex", flexDirection: "column",
      borderRight: "none",
      flexShrink: 0,
    }}>
      {/* Logo */}
      <div style={{ padding: "20px 20px 16px", borderBottom: `1px solid ${c.divider}` }}>
        <img
          src="assets/eg-logo.png"
          alt="NYU Tandon General Engineering"
          style={{ width: "100%", maxWidth: 160, height: "auto", display: "block", marginBottom: 6 }}
        />
        <div style={{ color: c.muted, fontSize: 11, letterSpacing: "0.02em" }}>EG 1004 · Course Assistant</div>
      </div>

      {/* View toggle */}
      <div style={{ padding: "12px 12px 4px" }}>
        <div style={{ display: "flex", borderRadius: 8, overflow: "hidden", background: "rgba(0,0,0,0.2)", padding: 3, gap: 2 }}>
          {[["Student", false], ["Admin", true]].map(([label, isAdmin]) => {
            const locked = isAdmin && userRole === "student";
            const active = isAdmin === adminMode;
            return (
              <button key={label} onClick={() => {
                if (locked) return;
                setAdminMode(isAdmin);
                setPage(isAdmin ? "dashboard" : "chat");
              }} title={locked ? "Admin access restricted to faculty/staff" : ""}
              style={{
                flex: 1, padding: "5px 0", fontSize: 12, fontWeight: 600,
                border: "none", borderRadius: 6, transition: "all 0.15s",
                cursor: locked ? "not-allowed" : "pointer",
                background: active ? "rgba(255,255,255,0.2)" : "transparent",
                color: active ? c.active : locked ? "rgba(255,255,255,0.25)" : c.muted,
                display: "flex", alignItems: "center", justifyContent: "center", gap: 4,
              }}>
                {label}
                {locked && (
                  <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                    <rect x="2" y="5" width="8" height="6" rx="1.5" fill="currentColor" opacity="0.5"/>
                    <path d="M4 5V4a2 2 0 014 0v1" stroke="currentColor" strokeWidth="1.2" opacity="0.5"/>
                  </svg>
                )}
              </button>
            );
          })}
        </div>
        {userRole === "student" && (
          <div style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", textAlign: "center", marginTop: 5, letterSpacing: "0.02em" }}>
            Admin restricted to faculty
          </div>
        )}
      </div>

      {/* Nav items */}
      <nav style={{ flex: 1, padding: "8px 12px", display: "flex", flexDirection: "column", gap: 2, overflowY: "auto" }}>
        {NAV_ITEMS.filter(n => adminMode ? n.section === "admin" : n.section === "student").map(item => {
          const active = page === item.id;
          return (
            <button key={item.id} onClick={() => setPage(item.id)} style={{
              display: "flex", alignItems: "center", gap: 10,
              padding: "8px 10px", borderRadius: 8, border: "none", cursor: "pointer",
              background: active ? c.activeBg : "transparent",
              color: active ? c.active : c.muted,
              transition: "all 0.15s", textAlign: "left", width: "100%",
              fontWeight: active ? 600 : 400, fontSize: 14,
            }}
              onMouseEnter={e => { if (!active) e.currentTarget.style.background = c.hover; }}
              onMouseLeave={e => { if (!active) e.currentTarget.style.background = "transparent"; }}
            >
              <Icon name={item.icon} size={17}/>
              <span>{item.label}</span>
              {active && <div style={{ marginLeft: "auto", width: 5, height: 5, borderRadius: "50%", background: "white" }}/>}
            </button>
          );
        })}

        {/* Student chat history */}
        {!adminMode && (
          <>
            <div style={{ marginTop: 12 }}>
              <button onClick={onNewChat} style={{
                width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.18)",
                background: "rgba(255,255,255,0.08)", color: c.active,
                fontWeight: 600, fontSize: 13, cursor: "pointer",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
                fontFamily: "inherit", transition: "background 0.15s",
              }}
                onMouseEnter={e => e.currentTarget.style.background = "rgba(255,255,255,0.14)"}
                onMouseLeave={e => e.currentTarget.style.background = "rgba(255,255,255,0.08)"}
              >
                <Icon name="plus" size={14}/> New Chat
              </button>
            </div>
            <div style={{ marginTop: 10, marginBottom: 4, paddingLeft: 10 }}>
              <span style={{ fontSize: 10, fontWeight: 700, color: c.muted, letterSpacing: "0.08em", textTransform: "uppercase" }}>Recent</span>
            </div>
            {MOCK_HISTORY.map(item => (
              <button key={item.id} onClick={() => { setPage("chat"); setActiveHistoryId && setActiveHistoryId(item.id); }} style={{
                width: "100%", padding: "7px 10px", borderRadius: 8, border: "none", cursor: "pointer", textAlign: "left",
                background: activeHistoryId === item.id ? c.activeBg : "transparent",
                transition: "background 0.12s",
              }}
                onMouseEnter={e => { if (activeHistoryId !== item.id) e.currentTarget.style.background = c.hover; }}
                onMouseLeave={e => { if (activeHistoryId !== item.id) e.currentTarget.style.background = "transparent"; }}
              >
                <div style={{ fontSize: 12, fontWeight: activeHistoryId === item.id ? 600 : 400, color: activeHistoryId === item.id ? c.active : c.muted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.title}</div>
                <div style={{ fontSize: 10, color: "rgba(255,255,255,0.25)", marginTop: 1 }}>{item.time}</div>
              </button>
            ))}
          </>
        )}
      </nav>

      {/* Bottom: user info */}
      <div style={{ padding: "12px", borderTop: `1px solid ${c.divider}`, display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", borderRadius: 8, background: "rgba(0,0,0,0.2)" }}>
          <div style={{ width: 28, height: 28, borderRadius: "50%", background: "rgba(255,255,255,0.15)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Icon name="user" size={14}/>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ color: c.active, fontSize: 12, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{userName || "Student"}</div>
            <div style={{ color: c.muted, fontSize: 11, textTransform: "capitalize" }}>{userRole || "student"}</div>
          </div>
          <button onClick={onLogout} style={{ background: "none", border: "none", cursor: "pointer", color: c.muted, padding: 2, flexShrink: 0 }} title="Sign out">
            <Icon name="logout" size={15}/>
          </button>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { Sidebar, Icon, NAV_ITEMS });
