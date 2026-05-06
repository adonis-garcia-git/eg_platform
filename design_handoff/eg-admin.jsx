
// EG Platform — Admin Pages (light mode only)
// Exports: DashboardPage, DocumentsPage, PlaygroundPage, HealthPage

// ── Shared primitives ────────────────────────────────────────────────────────
function AdminHeader({ title, subtitle, actions }) {
  return (
    <div style={{ padding: "24px 32px 20px", borderBottom: "1px solid #E5E7EB", background: "#FFFFFF", display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "#111827", letterSpacing: "-0.02em" }}>{title}</h1>
        {subtitle && <p style={{ margin: "4px 0 0", fontSize: 14, color: "#6B7280" }}>{subtitle}</p>}
      </div>
      {actions && <div style={{ display: "flex", gap: 8 }}>{actions}</div>}
    </div>
  );
}

function StatCard({ label, value, delta, sub, accent }) {
  const up = delta && delta > 0;
  return (
    <div style={{ background: "#FFFFFF", border: "1px solid #E5E7EB", borderRadius: 12, padding: "20px 22px", flex: 1 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "#6B7280", letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 8 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 700, color: accent || "#111827", letterSpacing: "-0.03em" }}>{value}</div>
      <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#6B7280" }}>
        {delta !== undefined && <span style={{ color: up ? "#16A34A" : "#DC2626", fontWeight: 600 }}>{up ? "↑" : "↓"} {Math.abs(delta)}%</span>}
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}

function MiniChart({ data, color }) {
  const max = Math.max(...data);
  const h = 52; const w = 200;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - (v / max) * h * 0.85}`).join(" ");
  const fill = pts + ` ${w},${h} 0,${h}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: h, display: "block" }}>
      <polygon points={fill} fill={color} opacity="0.1"/>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"/>
    </svg>
  );
}

// ── DASHBOARD ────────────────────────────────────────────────────────────────
const queryData    = [12,18,24,20,35,42,38,51,47,60,55,68];
const fallbackData = [8,12,10,15,9,7,12,8,6,10,7,5];
const feedbackData = [80,72,85,78,88,82,90,86,92,88,94,91];
const hourlyData   = [2,1,3,1,0,2,8,22,31,38,42,35,28,30,35,40,38,32,25,18,12,8,5,3];

const topQuestions = [
  { q: "What is the grading breakdown?",      count: 47 },
  { q: "How do I format a lab report?",       count: 38 },
  { q: "When is the design project due?",     count: 31 },
  { q: "What CAD software do we use?",        count: 28 },
  { q: "What is the late submission policy?", count: 24 },
  { q: "How are teams formed?",               count: 19 },
];

const docCitations = [
  { name: "Course Syllabus",      pct: 82, color: "#57068C" },
  { name: "Lab Manual",           pct: 67, color: "#1D4ED8" },
  { name: "Lecture 01 Slides",    pct: 41, color: "#15803D" },
  { name: "Lab 1 — Truss Design", pct: 29, color: "#B45309" },
  { name: "Lecture 02 Slides",    pct: 18, color: "#BE123C" },
];

const recentQueries = [
  { q: "What is the grading breakdown?",       time: "2 min ago",  fallback: false, feedback: "positive" },
  { q: "How do I cite sources in a lab report?",time: "8 min ago",  fallback: false, feedback: "positive" },
  { q: "What software do we use for CAD?",     time: "15 min ago", fallback: false, feedback: null },
  { q: "When is the semester project deadline?",time: "22 min ago", fallback: true,  feedback: "negative" },
  { q: "Can I work alone on the design project?",time:"31 min ago", fallback: false, feedback: "positive" },
  { q: "What topics are on the final exam?",   time: "44 min ago", fallback: true,  feedback: null },
];

function HourlyChart({ data }) {
  const max = Math.max(...data);
  const h = 60; const w = 480; const barW = (w / data.length) - 2;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: h, display: "block" }}>
      {data.map((v, i) => {
        const bh = Math.max(2, (v / max) * h * 0.9);
        const isActive = i >= 8 && i <= 17;
        return <rect key={i} x={i * (w / data.length) + 1} y={h - bh} width={barW} height={bh} rx={2}
          fill={isActive ? "#57068C" : "#DDD6FE"} opacity={isActive ? 0.85 : 0.55}/>;
      })}
    </svg>
  );
}

function DashboardPage() {
  return (
    <div style={{ flex: 1, background: "#F4F0FA", minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <AdminHeader title="Dashboard" subtitle="Usage analytics and platform health for EG 1004"/>
      <div style={{ padding: "24px 32px", display: "flex", flexDirection: "column", gap: 20 }}>

        {/* KPI row */}
        <div style={{ display: "flex", gap: 14 }}>
          <StatCard label="Queries Today"     value="247"  delta={14} sub="vs yesterday"/>
          <StatCard label="Fallback Rate"     value="7.2%" delta={-3} sub="below 10% target" accent="#16A34A"/>
          <StatCard label="Positive Feedback" value="91%"  delta={5}  sub="last 7 days" accent="#57068C"/>
          <StatCard label="Avg Response"      value="1.4s" delta={-8} sub="p50 latency" accent="#1D4ED8"/>
          <StatCard label="Docs Indexed"      value="18"   sub="5 categories"/>
        </div>

        {/* Trend charts */}
        <div style={{ display: "flex", gap: 14 }}>
          {[
            { title: "Query Volume", sub: "Last 12 days", data: queryData, color: "#57068C" },
            { title: "Fallback Rate %", sub: "Last 12 days", data: fallbackData, color: "#F59E0B" },
            { title: "Positive Feedback %", sub: "Last 12 days", data: feedbackData, color: "#16A34A" },
          ].map(c => (
            <div key={c.title} style={{ flex: 1, background: "#FFFFFF", border: "1px solid #E5E7EB", borderRadius: 12, padding: "18px 20px" }}>
              <div style={{ fontWeight: 600, fontSize: 14, color: "#111827", marginBottom: 2 }}>{c.title}</div>
              <div style={{ fontSize: 12, color: "#6B7280", marginBottom: 12 }}>{c.sub}</div>
              <MiniChart data={c.data} color={c.color}/>
            </div>
          ))}
        </div>

        {/* Hourly activity */}
        <div style={{ background: "#FFFFFF", border: "1px solid #E5E7EB", borderRadius: 12, padding: "18px 20px" }}>
          <div style={{ fontWeight: 600, fontSize: 14, color: "#111827", marginBottom: 2 }}>Queries by Hour of Day</div>
          <div style={{ fontSize: 12, color: "#6B7280", marginBottom: 14 }}>Average over last 7 days · Peak hours in purple</div>
          <HourlyChart data={hourlyData}/>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
            {["12a","2a","4a","6a","8a","10a","12p","2p","4p","6p","8p","10p"].map(t => (
              <span key={t} style={{ fontSize: 10, color: "#9CA3AF", fontFamily: "'DM Mono', monospace" }}>{t}</span>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", gap: 14 }}>
          {/* Top questions */}
          <div style={{ flex: 1, background: "#FFFFFF", border: "1px solid #E5E7EB", borderRadius: 12, overflow: "hidden" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid #E5E7EB" }}>
              <div style={{ fontWeight: 600, fontSize: 15, color: "#111827" }}>Top Questions</div>
              <div style={{ fontSize: 12, color: "#6B7280" }}>Most-asked this week</div>
            </div>
            {topQuestions.map((q, i) => (
              <div key={i} style={{ padding: "10px 20px", borderBottom: i < topQuestions.length-1 ? "1px solid #F9FAFB" : "none", display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: "#57068C", fontFamily: "'DM Mono', monospace", width: 22, flexShrink: 0 }}>#{i+1}</span>
                <span style={{ fontSize: 13, color: "#111827", flex: 1 }}>{q.q}</span>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <div style={{ width: 64, height: 5, borderRadius: 3, background: "#F3F4F6" }}>
                    <div style={{ height: "100%", borderRadius: 3, background: "#57068C", width: `${(q.count/topQuestions[0].count)*100}%` }}/>
                  </div>
                  <span style={{ fontSize: 12, color: "#6B7280", fontFamily: "'DM Mono', monospace", width: 26, textAlign: "right" }}>{q.count}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Doc citation frequency */}
          <div style={{ flex: 1, background: "#FFFFFF", border: "1px solid #E5E7EB", borderRadius: 12, overflow: "hidden" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid #E5E7EB" }}>
              <div style={{ fontWeight: 600, fontSize: 15, color: "#111827" }}>Most-Cited Documents</div>
              <div style={{ fontSize: 12, color: "#6B7280" }}>% of answers citing each source</div>
            </div>
            <div style={{ padding: "14px 20px", display: "flex", flexDirection: "column", gap: 13 }}>
              {docCitations.map((d, i) => (
                <div key={i}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
                    <span style={{ fontSize: 13, color: "#111827" }}>{d.name}</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: d.color, fontFamily: "'DM Mono', monospace" }}>{d.pct}%</span>
                  </div>
                  <div style={{ height: 6, borderRadius: 3, background: "#F3F4F6" }}>
                    <div style={{ height: "100%", borderRadius: 3, background: d.color, width: `${d.pct}%` }}/>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recent queries table */}
        <div style={{ background: "#FFFFFF", border: "1px solid #E5E7EB", borderRadius: 12, overflow: "hidden" }}>
          <div style={{ padding: "16px 20px", borderBottom: "1px solid #E5E7EB", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ fontWeight: 600, fontSize: 15, color: "#111827" }}>Recent Queries</div>
            <button style={{ background: "none", border: "none", color: "#57068C", fontWeight: 600, fontSize: 13, cursor: "pointer" }}>View all</button>
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#FAFAFA" }}>
                {["Question","Time","Status","Feedback"].map(h => (
                  <th key={h} style={{ padding: "9px 20px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "#6B7280", letterSpacing: "0.06em", textTransform: "uppercase", borderBottom: "1px solid #E5E7EB" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recentQueries.map((q, i) => (
                <tr key={i} style={{ borderBottom: i < recentQueries.length-1 ? "1px solid #F9FAFB" : "none" }}>
                  <td style={{ padding: "11px 20px", fontSize: 14, color: "#111827" }}>{q.q}</td>
                  <td style={{ padding: "11px 20px", fontSize: 13, color: "#6B7280", whiteSpace: "nowrap" }}>{q.time}</td>
                  <td style={{ padding: "11px 20px" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 9px", borderRadius: 20, fontSize: 12, fontWeight: 600, background: q.fallback ? "#FFFBEB" : "#F0FDF4", color: q.fallback ? "#B45309" : "#15803D" }}>
                      <div style={{ width: 5, height: 5, borderRadius: "50%", background: "currentColor" }}/>{q.fallback ? "Fallback" : "Answered"}
                    </span>
                  </td>
                  <td style={{ padding: "11px 20px" }}>
                    {q.feedback ? <span style={{ color: q.feedback === "positive" ? "#16A34A" : "#DC2626", fontSize: 13 }}>{q.feedback === "positive" ? "👍 Helpful" : "👎 Not helpful"}</span>
                                : <span style={{ color: "#9CA3AF", fontSize: 13 }}>—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── DOCUMENTS ────────────────────────────────────────────────────────────────
const INITIAL_TYPE_COLORS = {
  Syllabus:     { bg: "#EDE9FE", text: "#5B21B6", accent: "#57068C", light: "#EDE9FE" },
  "Lab Manual": { bg: "#DBEAFE", text: "#1D4ED8", accent: "#1D4ED8", light: "#DBEAFE" },
  Lecture:      { bg: "#F0FDF4", text: "#15803D", accent: "#15803D", light: "#F0FDF4" },
  Lab:          { bg: "#FEF3C7", text: "#B45309", accent: "#B45309", light: "#FEF3C7" },
  Rubric:       { bg: "#FFF1F2", text: "#BE123C", accent: "#BE123C", light: "#FFF1F2" },
};

const INITIAL_DOCS = [
  { id: 1, name: "EG 1004 Course Syllabus Spring 2025.pdf", type: "Syllabus",   size: "420 KB", chunks: 38,  status: "indexed",    uploaded: "Jan 15, 2025", landscape: false },
  { id: 2, name: "Lab Manual — Complete Edition.pdf",       type: "Lab Manual", size: "2.8 MB", chunks: 312, status: "indexed",    uploaded: "Jan 15, 2025", landscape: false },
  { id: 3, name: "Lecture 01 — Introduction to EG.pdf",     type: "Lecture",    size: "1.1 MB", chunks: 54,  status: "indexed",    uploaded: "Jan 22, 2025", landscape: true  },
  { id: 4, name: "Lecture 02 — Engineering Design Process.pdf", type: "Lecture",size: "980 KB", chunks: 61,  status: "indexed",    uploaded: "Jan 29, 2025", landscape: true  },
  { id: 5, name: "Lecture 03 — Circuits & Electronics.pdf",  type: "Lecture",   size: "1.3 MB", chunks: 78,  status: "indexed",    uploaded: "Feb 5, 2025",  landscape: true  },
  { id: 6, name: "Lab 1 — Truss Design.pdf",                type: "Lab",        size: "640 KB", chunks: 42,  status: "indexed",    uploaded: "Feb 5, 2025",  landscape: false },
  { id: 7, name: "Lecture 04 — CAD Fundamentals.pdf",       type: "Lecture",    size: "2.1 MB", chunks: 0,   status: "processing", uploaded: "Feb 12, 2025", landscape: true  },
  { id: 8, name: "Grading Rubric — Design Project.pdf",     type: "Rubric",     size: "180 KB", chunks: 0,   status: "error",      uploaded: "Feb 12, 2025", landscape: false },
];

// File type icon with accent color
function DocTypeIcon({ type, typeColors, size = 36 }) {
  const colors = typeColors[type] || { accent: "#6B7280", light: "#F3F4F6" };
  const letter = (type || "?")[0].toUpperCase();
  return (
    <div style={{ width: size, height: size, borderRadius: 8, background: colors.light, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, border: `1px solid ${colors.accent}22`, cursor: "pointer" }}>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 20 20" fill="none">
        <path d="M5 3h7l4 4v11a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1z" fill={colors.accent} opacity="0.15" stroke={colors.accent} strokeWidth="1.2"/>
        <path d="M12 3v4h4" stroke={colors.accent} strokeWidth="1.2"/>
        <text x="50%" y="68%" dominantBaseline="middle" textAnchor="middle" fill={colors.accent} fontSize="7" fontWeight="700" fontFamily="DM Sans, sans-serif">{letter}</text>
      </svg>
    </div>
  );
}

// Full-size page preview for the drawer
function FullDocPreview({ doc, typeColors }) {
  const colors = typeColors[doc.type] || { accent: "#57068C", light: "#EDE9FE" };
  const isLandscape = doc.landscape;
  const w = isLandscape ? 320 : 220;
  const h = isLandscape ? 200 : 300;
  const lines = isLandscape
    ? [0.7,0.5,0.85,0.6,0.75,0.45,0.8,0.55,0.65,0.4]
    : [0.82,0.6,0.9,0.7,0.78,0.52,0.86,0.58,0.72,0.48,0.84,0.62,0.76,0.5];

  return (
    <div style={{ display: "flex", justifyContent: "center" }}>
      <div style={{ width: w, background: "#FFFFFF", borderRadius: 10, overflow: "hidden", border: "1px solid #E5E7EB", boxShadow: "0 4px 20px rgba(0,0,0,0.1)" }}>
        <div style={{ padding: isLandscape ? "12px 16px" : "14px 16px" }}>
          {/* Header strip */}
          <div style={{ height: isLandscape ? 22 : 20, borderRadius: 4, background: colors.accent, marginBottom: 10, display: "flex", alignItems: "center", padding: "0 8px", gap: 6 }}>
            <div style={{ height: 5, borderRadius: 2, background: "rgba(255,255,255,0.85)", width: "45%" }}/>
            <div style={{ height: 5, borderRadius: 2, background: "rgba(255,255,255,0.4)", width: "25%" }}/>
          </div>
          {/* Title */}
          <div style={{ height: isLandscape ? 10 : 9, borderRadius: 2, background: "#1A1A2E", width: "75%", marginBottom: 4, opacity: 0.8 }}/>
          <div style={{ height: 7, borderRadius: 2, background: "#9CA3AF", width: "50%", marginBottom: isLandscape ? 14 : 12, opacity: 0.5 }}/>
          {/* Body lines */}
          {lines.map((w, i) => (
            <div key={i} style={{ height: i % 5 === 0 ? (isLandscape ? 7 : 6) : (isLandscape ? 4 : 4), borderRadius: 2, marginBottom: isLandscape ? 5 : 4, background: i % 5 === 0 ? "#374151" : "#D1D5DB", width: `${w * 100}%`, opacity: i % 5 === 0 ? 0.65 : 0.4 }}/>
          ))}
          {/* Highlighted chunk */}
          <div style={{ marginTop: 10, background: colors.light, borderRadius: 5, padding: "6px 8px", borderLeft: `3px solid ${colors.accent}` }}>
            <div style={{ height: 4, background: colors.accent, borderRadius: 2, width: "88%", opacity: 0.45, marginBottom: 3 }}/>
            <div style={{ height: 4, background: colors.accent, borderRadius: 2, width: "62%", opacity: 0.45 }}/>
          </div>
        </div>
        <div style={{ padding: "5px 10px", background: "#F9FAFB", borderTop: "1px solid #F3F4F6", display: "flex", justifyContent: "space-between" }}>
          <span style={{ fontSize: 9, color: "#9CA3AF", fontFamily: "'DM Mono', monospace" }}>{doc.name.slice(-18)}</span>
          <span style={{ fontSize: 9, color: "#9CA3AF", fontFamily: "'DM Mono', monospace" }}>p.1 · {doc.size}</span>
        </div>
      </div>
    </div>
  );
}

// Slide-in drawer
function DocPreviewDrawer({ doc, typeColors, onClose }) {
  const colors = typeColors[doc.type] || { accent: "#57068C", light: "#EDE9FE" };
  const tagColor = typeColors[doc.type] || { bg: "#F3F4F6", text: "#374151" };
  const statusColor = doc.status === "indexed"    ? { bg: "#F0FDF4", text: "#15803D" }
                    : doc.status === "processing" ? { bg: "#FFFBEB", text: "#B45309" }
                    : { bg: "#FFF1F2", text: "#BE123C" };
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 50, display: "flex" }} onClick={onClose}>
      <div style={{ flex: 1, background: "rgba(0,0,0,0.3)" }}/>
      <div style={{ width: 460, background: "#FFFFFF", borderLeft: "1px solid #E5E7EB", display: "flex", flexDirection: "column", overflow: "hidden", animation: "slideInRight 0.2s ease" }} onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div style={{ padding: "18px 20px", borderBottom: "1px solid #E5E7EB", display: "flex", alignItems: "flex-start", gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#111827", lineHeight: 1.4, marginBottom: 8 }}>{doc.name}</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <span style={{ padding: "2px 9px", borderRadius: 20, fontSize: 11, fontWeight: 600, background: tagColor.bg || tagColor.light, color: tagColor.text }}>{doc.type}</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 9px", borderRadius: 20, fontSize: 11, fontWeight: 600, background: statusColor.bg, color: statusColor.text }}>
                <div style={{ width: 5, height: 5, borderRadius: "50%", background: "currentColor" }}/>{doc.status.charAt(0).toUpperCase() + doc.status.slice(1)}
              </span>
              <span style={{ fontSize: 11, color: "#6B7280", padding: "2px 0" }}>{doc.landscape ? "Landscape" : "Portrait"}</span>
            </div>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#6B7280", padding: 4, flexShrink: 0 }}>
            <Icon name="x" size={18}/>
          </button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 22 }}>
          {/* Full-size preview */}
          <FullDocPreview doc={doc} typeColors={typeColors}/>

          {/* Metadata */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {[
              { label: "File Size",       value: doc.size },
              { label: "Uploaded",        value: doc.uploaded },
              { label: "Chunks Indexed",  value: doc.chunks > 0 ? `${doc.chunks} chunks` : "—" },
              { label: "Format",          value: doc.landscape ? "Landscape PDF" : "Portrait PDF" },
            ].map(({ label, value }) => (
              <div key={label} style={{ padding: "11px 14px", borderRadius: 8, background: "#F9F7FC", border: "1px solid #E5E7EB" }}>
                <div style={{ fontSize: 10, color: "#6B7280", fontWeight: 700, marginBottom: 3, letterSpacing: "0.05em", textTransform: "uppercase" }}>{label}</div>
                <div style={{ fontSize: 14, fontWeight: 600, color: "#111827", fontFamily: label.includes("Chunk") || label.includes("Size") ? "'DM Mono', monospace" : "inherit" }}>{value}</div>
              </div>
            ))}
          </div>

          {/* Sample chunk */}
          <div style={{ padding: "14px 16px", borderRadius: 10, background: "#F9F7FC", border: "1px solid #E5E7EB" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#6B7280", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 10 }}>Sample Indexed Chunk</div>
            <div style={{ padding: "10px 14px", borderRadius: 8, background: colors.light, borderLeft: `3px solid ${colors.accent}`, fontSize: 13, color: "#1A1A2E", lineHeight: 1.65 }}>
              "Lab reports account for 40% of the final grade. Each lab must be submitted within one week of the in-lab session. Late submissions will be penalized 10% per day."
            </div>
          </div>
        </div>

        {/* Actions */}
        <div style={{ padding: "14px 20px", borderTop: "1px solid #E5E7EB", display: "flex", gap: 8 }}>
          <button style={{ flex: 1, padding: "9px", borderRadius: 8, border: "none", background: "#57068C", color: "white", fontWeight: 600, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
            <Icon name="refresh" size={14}/> Re-index
          </button>
          <button style={{ padding: "9px 16px", borderRadius: 8, border: "1px solid #E5E7EB", background: "none", color: "#374151", fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
            <Icon name="download" size={14}/> Download
          </button>
          <button style={{ padding: "9px 12px", borderRadius: 8, border: "1px solid #FCA5A5", background: "#FFF1F2", color: "#DC2626", fontSize: 13, cursor: "pointer" }}>
            <Icon name="trash" size={14}/>
          </button>
        </div>
      </div>
    </div>
  );
}

// New category modal
function NewCategoryModal({ onClose, onAdd }) {
  const [name, setName] = React.useState("");
  const [color, setColor] = React.useState("#57068C");
  const presets = ["#57068C","#1D4ED8","#15803D","#B45309","#BE123C","#0891B2","#7C3AED","#065F46"];

  const submit = () => {
    if (!name.trim()) return;
    const light = color + "22";
    onAdd(name.trim(), { bg: color + "18", text: color, accent: color, light: color + "15" });
    onClose();
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.35)" }} onClick={onClose}>
      <div style={{ width: 360, background: "#FFFFFF", borderRadius: 16, padding: 28, boxShadow: "0 20px 60px rgba(0,0,0,0.15)" }} onClick={e => e.stopPropagation()}>
        <div style={{ fontWeight: 700, fontSize: 17, color: "#111827", marginBottom: 4 }}>New Document Category</div>
        <div style={{ fontSize: 13, color: "#6B7280", marginBottom: 20 }}>Add a custom type for organizing your course materials.</div>

        <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Category name</label>
        <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Problem Set, Exam, Project Brief"
          style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1.5px solid #DDD6FE", outline: "none", fontSize: 14, fontFamily: "inherit", boxSizing: "border-box", marginBottom: 18 }}
          onFocus={e => e.target.style.borderColor = "#57068C"} onBlur={e => e.target.style.borderColor = "#DDD6FE"}
        />

        <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 8 }}>Accent color</label>
        <div style={{ display: "flex", gap: 8, marginBottom: 18, flexWrap: "wrap" }}>
          {presets.map(p => (
            <button key={p} onClick={() => setColor(p)} style={{ width: 28, height: 28, borderRadius: "50%", background: p, border: color === p ? `3px solid #111827` : "2px solid transparent", cursor: "pointer", outline: "none" }}/>
          ))}
          <input type="color" value={color} onChange={e => setColor(e.target.value)} style={{ width: 28, height: 28, borderRadius: "50%", border: "none", cursor: "pointer", padding: 0 }}/>
        </div>

        {/* Preview */}
        {name && (
          <div style={{ marginBottom: 20, display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 12, color: "#6B7280" }}>Preview:</span>
            <span style={{ padding: "3px 10px", borderRadius: 20, fontSize: 12, fontWeight: 600, background: color + "18", color }}>{name}</span>
          </div>
        )}

        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={onClose} style={{ flex: 1, padding: "10px", borderRadius: 8, border: "1px solid #E5E7EB", background: "none", color: "#374151", fontWeight: 600, fontSize: 14, cursor: "pointer" }}>Cancel</button>
          <button onClick={submit} disabled={!name.trim()} style={{ flex: 1, padding: "10px", borderRadius: 8, border: "none", background: name.trim() ? "#57068C" : "#E5E7EB", color: name.trim() ? "white" : "#9CA3AF", fontWeight: 600, fontSize: 14, cursor: name.trim() ? "pointer" : "not-allowed" }}>Create Category</button>
        </div>
      </div>
    </div>
  );
}

// Onboarding empty state
function DocsEmptyState() {
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 48, textAlign: "center" }}>
      <div style={{ width: 64, height: 64, borderRadius: 16, background: "#EDE9FE", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16 }}>
        <Icon name="upload" size={28}/>
      </div>
      <h3 style={{ margin: "0 0 8px", fontSize: 20, fontWeight: 700, color: "#111827" }}>No documents yet</h3>
      <p style={{ margin: "0 0 28px", fontSize: 14, color: "#6B7280", maxWidth: 360, lineHeight: 1.65 }}>
        Upload your first course material to enable Eggbert. PDFs are automatically chunked, embedded, and indexed for student Q&A.
      </p>
      <div style={{ display: "flex", gap: 10 }}>
        <button style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 20px", borderRadius: 9, border: "none", background: "#57068C", color: "white", fontWeight: 600, fontSize: 14, cursor: "pointer" }}>
          <Icon name="upload" size={16}/> Upload first document
        </button>
      </div>
    </div>
  );
}

function DocumentsPage() {
  const [docs, setDocs] = React.useState(INITIAL_DOCS);
  const [typeColors, setTypeColors] = React.useState(INITIAL_TYPE_COLORS);
  const [dragging, setDragging] = React.useState(false);
  const [filter, setFilter] = React.useState("All");
  const [previewDoc, setPreviewDoc] = React.useState(null);
  const [showNewCategory, setShowNewCategory] = React.useState(false);
  const [selected, setSelected] = React.useState(new Set());

  const types = ["All", ...Object.keys(typeColors)];
  const visible = filter === "All" ? docs : docs.filter(d => d.type === filter);
  const allSelected = visible.length > 0 && visible.every(d => selected.has(d.id));

  const toggleSelect = (id) => setSelected(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(visible.map(d => d.id)));
  const clearSelection = () => setSelected(new Set());

  const bulkReindex = () => {
    setDocs(ds => ds.map(d => selected.has(d.id) ? { ...d, status: "processing" } : d));
    clearSelection();
    setTimeout(() => setDocs(ds => ds.map(d => d.status === "processing" ? { ...d, status: "indexed", chunks: d.chunks || Math.floor(Math.random()*80)+20 } : d)), 2000);
  };

  const bulkDelete = () => {
    setDocs(ds => ds.filter(d => !selected.has(d.id)));
    clearSelection();
  };

  const bulkSetType = (type) => {
    setDocs(ds => ds.map(d => selected.has(d.id) ? { ...d, type } : d));
    clearSelection();
  };

  const addCategory = (name, colors) => setTypeColors(prev => ({ ...prev, [name]: colors }));

  return (
    <div style={{ flex: 1, background: "#F4F0FA", minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <AdminHeader title="Documents" subtitle="Manage course materials indexed for retrieval"
        actions={[
          <button key="cat" onClick={() => setShowNewCategory(true)} style={{ display: "flex", alignItems: "center", gap: 7, padding: "8px 14px", borderRadius: 8, border: "1px solid #E5E7EB", background: "#FFFFFF", color: "#374151", fontWeight: 600, fontSize: 13, cursor: "pointer" }}>
            <Icon name="plus" size={15}/> New Category
          </button>,
          <button key="u" style={{ display: "flex", alignItems: "center", gap: 7, padding: "8px 16px", borderRadius: 8, border: "none", background: "#57068C", color: "white", fontWeight: 600, fontSize: 14, cursor: "pointer" }}>
            <Icon name="upload" size={16}/> Upload
          </button>
        ]}/>

      <div style={{ padding: "24px 32px", display: "flex", flexDirection: "column", gap: 18 }}>
        {/* Drop zone */}
        <div onDragEnter={() => setDragging(true)} onDragLeave={() => setDragging(false)}
          style={{ border: `2px dashed ${dragging ? "#57068C" : "#DDD6FE"}`, borderRadius: 12, padding: "24px", textAlign: "center", background: dragging ? "#F3E8FF" : "#FFFFFF", transition: "all 0.15s", cursor: "pointer" }}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
            <div style={{ width: 38, height: 38, borderRadius: 10, background: "#EDE9FE", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Icon name="upload" size={20}/>
            </div>
          </div>
          <div style={{ fontWeight: 600, fontSize: 14, color: "#111827" }}>Drop PDFs here to upload</div>
          <div style={{ fontSize: 13, color: "#6B7280", marginTop: 3 }}>or <span style={{ color: "#57068C", fontWeight: 600 }}>browse files</span> · PDF only, max 50 MB</div>
        </div>

        {/* Bulk action bar */}
        {selected.size > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderRadius: 10, background: "#EDE9FE", border: "1px solid #DDD6FE", animation: "fadeIn 0.15s ease" }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: "#57068C" }}>{selected.size} selected</span>
            <div style={{ width: 1, height: 16, background: "#DDD6FE" }}/>
            <button onClick={bulkReindex} style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 12px", borderRadius: 8, border: "none", background: "#57068C", color: "white", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
              <Icon name="refresh" size={13}/> Re-index all
            </button>
            <div style={{ position: "relative" }}>
              <select onChange={e => { if (e.target.value) bulkSetType(e.target.value); e.target.value = ""; }}
                style={{ padding: "5px 12px", borderRadius: 8, border: "1px solid #DDD6FE", background: "#FFFFFF", fontSize: 12, fontWeight: 600, color: "#57068C", cursor: "pointer", outline: "none" }}>
                <option value="">Change type…</option>
                {Object.keys(typeColors).map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <button onClick={bulkDelete} style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 12px", borderRadius: 8, border: "1px solid #FCA5A5", background: "#FFF1F2", color: "#DC2626", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
              <Icon name="trash" size={13}/> Delete
            </button>
            <button onClick={clearSelection} style={{ marginLeft: "auto", background: "none", border: "none", color: "#6B7280", cursor: "pointer", fontSize: 12 }}>✕ Clear</button>
          </div>
        )}

        {/* Filter bar */}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {types.map(t => (
            <button key={t} onClick={() => setFilter(t)} style={{ padding: "5px 14px", borderRadius: 20, fontSize: 13, fontWeight: filter === t ? 600 : 400, border: `1px solid ${filter === t ? "#57068C" : "#E5E7EB"}`, background: filter === t ? "#EDE9FE" : "transparent", color: filter === t ? "#57068C" : "#6B7280", cursor: "pointer" }}>{t}</button>
          ))}
          <button onClick={() => setShowNewCategory(true)} style={{ padding: "5px 12px", borderRadius: 20, fontSize: 13, border: "1px dashed #DDD6FE", background: "transparent", color: "#57068C", cursor: "pointer", display: "flex", alignItems: "center", gap: 5 }}>
            <Icon name="plus" size={12}/> Add type
          </button>
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8, padding: "5px 12px", border: "1px solid #E5E7EB", borderRadius: 8, background: "#FFFFFF" }}>
            <Icon name="search" size={14}/>
            <input placeholder="Search…" style={{ border: "none", outline: "none", background: "transparent", color: "#111827", fontSize: 13, width: 140, fontFamily: "inherit" }}/>
          </div>
        </div>

        {/* Table */}
        <div style={{ background: "#FFFFFF", border: "1px solid #E5E7EB", borderRadius: 12, overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ padding: "10px 14px 10px 18px", width: 40, borderBottom: "1px solid #E5E7EB", background: "#FAFAFA" }}>
                  <input type="checkbox" checked={allSelected} onChange={toggleAll} style={{ accentColor: "#57068C", width: 15, height: 15, cursor: "pointer" }}/>
                </th>
                {["","Document","Type","Chunks","Size","Uploaded","Status",""].map((h, i) => (
                  <th key={i} style={{ padding: "10px 14px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "#6B7280", letterSpacing: "0.06em", textTransform: "uppercase", borderBottom: "1px solid #E5E7EB", background: "#FAFAFA" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((doc, i) => {
                const tc = typeColors[doc.type] || { bg: "#F3F4F6", text: "#374151" };
                const sc = doc.status === "indexed"    ? { bg: "#F0FDF4", text: "#15803D" }
                         : doc.status === "processing" ? { bg: "#FFFBEB", text: "#B45309" }
                         : { bg: "#FFF1F2", text: "#BE123C" };
                const isSelected = selected.has(doc.id);
                return (
                  <tr key={doc.id} style={{ borderBottom: i < visible.length-1 ? "1px solid #F9FAFB" : "none", background: isSelected ? "#FAF5FF" : "transparent" }}
                    onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = "#FAF8FE"; }}
                    onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = "transparent"; }}>
                    <td style={{ padding: "10px 14px 10px 18px" }}>
                      <input type="checkbox" checked={isSelected} onChange={() => toggleSelect(doc.id)} style={{ accentColor: "#57068C", width: 15, height: 15, cursor: "pointer" }}/>
                    </td>
                    <td style={{ padding: "10px 14px", width: 48 }}>
                      <div onClick={() => setPreviewDoc(doc)} style={{ cursor: "pointer" }}>
                        <DocTypeIcon type={doc.type} typeColors={typeColors} size={36}/>
                      </div>
                    </td>
                    <td style={{ padding: "10px 14px", maxWidth: 280 }}>
                      <span style={{ fontSize: 13, color: "#111827", fontWeight: 500 }}>{doc.name}</span>
                    </td>
                    <td style={{ padding: "10px 14px" }}>
                      <span style={{ padding: "2px 9px", borderRadius: 20, fontSize: 11, fontWeight: 600, background: tc.bg, color: tc.text }}>{doc.type}</span>
                    </td>
                    <td style={{ padding: "10px 14px", fontSize: 13, color: "#6B7280", fontFamily: "'DM Mono', monospace" }}>{doc.chunks > 0 ? doc.chunks : "—"}</td>
                    <td style={{ padding: "10px 14px", fontSize: 13, color: "#6B7280" }}>{doc.size}</td>
                    <td style={{ padding: "10px 14px", fontSize: 13, color: "#6B7280", whiteSpace: "nowrap" }}>{doc.uploaded}</td>
                    <td style={{ padding: "10px 14px" }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 9px", borderRadius: 20, fontSize: 11, fontWeight: 600, background: sc.bg, color: sc.text }}>
                        <div style={{ width: 5, height: 5, borderRadius: "50%", background: "currentColor" }}/>{doc.status.charAt(0).toUpperCase() + doc.status.slice(1)}
                      </span>
                    </td>
                    <td style={{ padding: "10px 14px" }}>
                      <div style={{ display: "flex", gap: 5 }}>
                        <button onClick={() => setPreviewDoc(doc)} style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid #E5E7EB", background: "none", color: "#6B7280", cursor: "pointer" }}><Icon name="eye" size={14}/></button>
                        <button onClick={() => { setSelected(new Set([doc.id])); bulkDelete(); }} style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid #E5E7EB", background: "none", color: "#6B7280", cursor: "pointer" }}><Icon name="trash" size={14}/></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {previewDoc && <DocPreviewDrawer doc={previewDoc} typeColors={typeColors} onClose={() => setPreviewDoc(null)}/>}
      {showNewCategory && <NewCategoryModal onClose={() => setShowNewCategory(false)} onAdd={addCategory}/>}
    </div>
  );
}

// ── PLAYGROUND ───────────────────────────────────────────────────────────────
function PlaygroundPage() {
  const [query, setQuery] = React.useState("What is the grading breakdown for EG 1004?");
  const [topK, setTopK] = React.useState(5);
  const [mqExpand, setMqExpand] = React.useState(3);
  const [rerank, setRerank] = React.useState(true);
  const [running, setRunning] = React.useState(false);
  const [ran, setRan] = React.useState(true);

  const run = () => { setRunning(true); setTimeout(() => { setRunning(false); setRan(true); }, 1400); };

  const expandedQueries = [
    "grading breakdown EG 1004",
    "EG 1004 course grade weights percentages",
    "lab reports oral presentation final exam contribution grade",
  ];

  const retrievedChunks = [
    { rank: 1, score: 0.94, doc: "Course Syllabus",   page: 3, preview: "Lab reports account for 40% of the final grade. Each lab must be submitted within one week of completion…", rrf: 0.98 },
    { rank: 2, score: 0.89, doc: "Lecture 01 Slides", page: 5, preview: "The oral presentation is worth 20% and evaluated on technical accuracy, teamwork, and delivery…", rrf: 0.91 },
    { rank: 3, score: 0.85, doc: "Course Syllabus",   page: 4, preview: "The final exam is cumulative and accounts for 20% of the total grade. No make-up exams are offered…", rrf: 0.87 },
    { rank: 4, score: 0.81, doc: "Lab Manual — Intro",page: 2, preview: "Teams of 3–4 students collaborate on all lab work. Partners are assigned by the instructor…", rrf: 0.82 },
    { rank: 5, score: 0.73, doc: "Course Syllabus",   page: 7, preview: "The design project accounts for 20% of the grade. Teams must submit a written report and present…", rrf: 0.79 },
  ];

  return (
    <div style={{ flex: 1, background: "#F4F0FA", minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <AdminHeader title="Retrieval Playground" subtitle="Test queries, inspect retrieved chunks, and tune pipeline settings"/>
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        {/* Config panel */}
        <div style={{ width: 280, background: "#FAFAFA", borderRight: "1px solid #E5E7EB", padding: 20, display: "flex", flexDirection: "column", gap: 20, overflowY: "auto" }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#6B7280", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 10 }}>Query</div>
            <textarea value={query} onChange={e => setQuery(e.target.value)} rows={4} style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #DDD6FE", background: "#FFFFFF", color: "#111827", fontSize: 13, resize: "vertical", fontFamily: "inherit", outline: "none", boxSizing: "border-box" }}/>
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#6B7280", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 12 }}>Retrieval Settings</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {[{ label: "Top-K chunks", value: topK, set: setTopK, min: 1, max: 20 }, { label: "MQ expansions", value: mqExpand, set: setMqExpand, min: 1, max: 8 }].map(({ label, value, set, min, max }) => (
                <div key={label}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                    <span style={{ fontSize: 13, color: "#111827" }}>{label}</span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: "#57068C", fontFamily: "'DM Mono', monospace" }}>{value}</span>
                  </div>
                  <input type="range" min={min} max={max} value={value} onChange={e => set(Number(e.target.value))} style={{ width: "100%", accentColor: "#57068C" }}/>
                </div>
              ))}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ fontSize: 13, color: "#111827" }}>LLM Rerank</span>
                <button onClick={() => setRerank(!rerank)} style={{ width: 40, height: 22, borderRadius: 11, border: "none", cursor: "pointer", background: rerank ? "#57068C" : "#D1D5DB", transition: "background 0.2s", position: "relative" }}>
                  <div style={{ width: 16, height: 16, borderRadius: "50%", background: "white", position: "absolute", top: 3, transition: "left 0.2s", left: rerank ? 21 : 3 }}/>
                </button>
              </div>
            </div>
          </div>
          <button onClick={run} disabled={running} style={{ padding: "10px", borderRadius: 8, border: "none", background: "#57068C", color: "white", fontWeight: 700, fontSize: 14, cursor: running ? "not-allowed" : "pointer", opacity: running ? 0.7 : 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            {running ? <><div style={{ width: 14, height: 14, border: "2px solid rgba(255,255,255,0.3)", borderTop: "2px solid white", borderRadius: "50%", animation: "spin 0.8s linear infinite" }}/> Running…</> : <><Icon name="flask" size={15}/> Run Query</>}
          </button>
        </div>

        {/* Results */}
        <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
          {ran && (
            <>
              <div style={{ background: "#FFFFFF", border: "1px solid #E5E7EB", borderRadius: 12, padding: "16px 20px" }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#6B7280", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 12 }}>Multi-Query Expansion</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {expandedQueries.slice(0, mqExpand).map((q, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 12px", borderRadius: 8, background: "#F9F7FC", border: "1px solid #E5E7EB" }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#57068C", fontFamily: "'DM Mono', monospace", flexShrink: 0 }}>Q{i+1}</span>
                      <span style={{ fontSize: 13, color: "#111827" }}>{q}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ background: "#FFFFFF", border: "1px solid #E5E7EB", borderRadius: 12, overflow: "hidden" }}>
                <div style={{ padding: "14px 20px", borderBottom: "1px solid #E5E7EB", fontSize: 12, fontWeight: 700, color: "#6B7280", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                  Retrieved Chunks — RRF + {rerank ? "LLM Rerank" : "No Rerank"}
                </div>
                {retrievedChunks.slice(0, topK).map((chunk, i) => (
                  <div key={i} style={{ padding: "14px 20px", borderBottom: i < Math.min(topK, retrievedChunks.length)-1 ? "1px solid #F9FAFB" : "none", display: "flex", gap: 14 }}>
                    <div style={{ width: 28, height: 28, borderRadius: 8, background: i === 0 ? "#57068C" : "#EDE9FE", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, color: i === 0 ? "white" : "#57068C", fontWeight: 700, fontSize: 13 }}>{chunk.rank}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                        <span style={{ fontWeight: 600, fontSize: 13, color: "#111827" }}>{chunk.doc}</span>
                        <span style={{ fontSize: 11, color: "#6B7280", fontFamily: "'DM Mono', monospace" }}>p.{chunk.page}</span>
                        <div style={{ marginLeft: "auto", display: "flex", gap: 10, fontSize: 11, fontFamily: "'DM Mono', monospace" }}>
                          <span style={{ color: "#6B7280" }}>vec <strong style={{ color: "#111827" }}>{chunk.score}</strong></span>
                          <span style={{ color: "#6B7280" }}>rrf <strong style={{ color: "#57068C" }}>{chunk.rrf}</strong></span>
                        </div>
                      </div>
                      <p style={{ margin: 0, fontSize: 13, color: "#6B7280", lineHeight: 1.55 }}>{chunk.preview}</p>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
          {!ran && <div style={{ color: "#6B7280", fontSize: 14, margin: "auto" }}>Run a query to see results</div>}
        </div>
      </div>
    </div>
  );
}

// ── HEALTH ───────────────────────────────────────────────────────────────────
const SERVICES = [
  { name: "Claude Sonnet 4.5",     role: "Answer generation",                    status: "healthy",  latency: "1.2s",  uptime: "99.98%" },
  { name: "Claude Haiku 4.5",      role: "Query expansion · Reranking · Summaries",status: "healthy", latency: "0.4s",  uptime: "99.97%" },
  { name: "Qwen3-Embedding-8B",    role: "Vector embeddings (via OpenRouter)",    status: "healthy",  latency: "0.3s",  uptime: "99.95%" },
  { name: "Convex Database",       role: "Document store + vector search",        status: "healthy",  latency: "18ms",  uptime: "100%"   },
  { name: "Clerk Auth",            role: "Admin authentication",                  status: "healthy",  latency: "120ms", uptime: "99.99%" },
  { name: "OpenRouter API",        role: "Model routing",                         status: "degraded", latency: "1.8s",  uptime: "98.2%"  },
];

const RECENT_EVENTS = [
  { time: "10:42 AM", level: "warn",  msg: "OpenRouter latency elevated — P95 at 1.8s (threshold: 1.5s)" },
  { time: "09:15 AM", level: "info",  msg: "Document processing complete — 'Lecture 03 — Circuits.pdf' (78 chunks)" },
  { time: "08:00 AM", level: "info",  msg: "Daily embedding index rebuild completed successfully" },
  { time: "Yesterday",level: "error", msg: "Grading Rubric upload failed — corrupted PDF, re-upload required" },
  { time: "Yesterday",level: "info",  msg: "Clerk webhook verified — admin session renewed" },
];

function HealthPage() {
  const healthy = SERVICES.filter(s => s.status === "healthy").length;
  return (
    <div style={{ flex: 1, background: "#F4F0FA", minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <AdminHeader title="System Health" subtitle="Live status of models, dependencies, and infrastructure"
        actions={[<button key="r" style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 8, border: "1px solid #E5E7EB", background: "#FFFFFF", color: "#111827", fontSize: 13, fontWeight: 600, cursor: "pointer" }}><Icon name="refresh" size={15}/> Refresh</button>]}/>
      <div style={{ padding: "24px 32px", display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ padding: "16px 20px", borderRadius: 12, border: `1.5px solid ${healthy === SERVICES.length ? "#16A34A" : "#F59E0B"}`, background: "#F0FDF4", display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 36, height: 36, borderRadius: "50%", background: healthy === SERVICES.length ? "#16A34A" : "#F59E0B", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Icon name={healthy === SERVICES.length ? "check" : "warn"} size={18}/>
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, color: "#111827" }}>{healthy === SERVICES.length ? "All systems operational" : `${SERVICES.length - healthy} service degraded`}</div>
            <div style={{ fontSize: 13, color: "#6B7280" }}>{healthy}/{SERVICES.length} services healthy · Last checked just now</div>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 16 }}>
          {SERVICES.map(svc => {
            const sc = svc.status === "healthy"  ? { dot: "#22C55E", bg: "#F0FDF4", text: "#15803D" }
                     : svc.status === "degraded" ? { dot: "#F59E0B", bg: "#FFFBEB", text: "#B45309" }
                     : { dot: "#EF4444", bg: "#FFF1F2", text: "#BE123C" };
            return (
              <div key={svc.name} style={{ background: "#FFFFFF", border: "1px solid #E5E7EB", borderRadius: 12, padding: "18px 20px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: "#111827" }}>{svc.name}</div>
                    <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>{svc.role}</div>
                  </div>
                  <span style={{ display: "flex", alignItems: "center", gap: 5, padding: "3px 9px", borderRadius: 20, background: sc.bg, fontSize: 12, fontWeight: 600, color: sc.text, flexShrink: 0 }}>
                    <div style={{ width: 6, height: 6, borderRadius: "50%", background: sc.dot }}/>{svc.status.charAt(0).toUpperCase() + svc.status.slice(1)}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 24 }}>
                  {[["Latency", svc.latency], ["Uptime", svc.uptime]].map(([k, v]) => (
                    <div key={k}>
                      <div style={{ fontSize: 11, color: "#6B7280", marginBottom: 2 }}>{k}</div>
                      <div style={{ fontSize: 16, fontWeight: 700, color: "#111827", fontFamily: "'DM Mono', monospace" }}>{v}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ background: "#FFFFFF", border: "1px solid #E5E7EB", borderRadius: 12, overflow: "hidden" }}>
          <div style={{ padding: "14px 20px", borderBottom: "1px solid #E5E7EB", fontWeight: 600, fontSize: 15, color: "#111827" }}>Recent Events</div>
          {RECENT_EVENTS.map((ev, i) => {
            const lc = ev.level === "info"  ? { bg: "#EFF6FF", text: "#1D4ED8" }
                     : ev.level === "warn"  ? { bg: "#FFFBEB", text: "#B45309" }
                     : { bg: "#FFF1F2", text: "#BE123C" };
            return (
              <div key={i} style={{ padding: "12px 20px", borderBottom: i < RECENT_EVENTS.length-1 ? "1px solid #F9FAFB" : "none", display: "flex", gap: 12, alignItems: "flex-start" }}>
                <span style={{ padding: "2px 7px", borderRadius: 6, fontSize: 11, fontWeight: 700, background: lc.bg, color: lc.text, flexShrink: 0, textTransform: "uppercase", fontFamily: "'DM Mono', monospace" }}>{ev.level}</span>
                <span style={{ fontSize: 13, color: "#111827", flex: 1, lineHeight: 1.5 }}>{ev.msg}</span>
                <span style={{ fontSize: 12, color: "#6B7280", whiteSpace: "nowrap", flexShrink: 0 }}>{ev.time}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { DashboardPage, DocumentsPage, PlaygroundPage, HealthPage });
