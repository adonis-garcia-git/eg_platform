
// EG Platform — Chat Page (all variants)
// Exports: ChatPage

// Local copy — EggbertLogo is also defined in eg-login.jsx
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

const SAMPLE_MESSAGES = [
  { id: 1, role: "user", text: "What are the grading weights for EG 1004?" },
  {
    id: 2, role: "assistant",
    text: "EG 1004 uses a weighted grading system across four components. Here's a breakdown based on the official course syllabus:\n\n**Labs (40%)** — Completed in teams; each lab includes a pre-lab quiz, in-lab work, and a formal report submitted the following week.\n\n**Oral Presentation (20%)** — Each team presents their semester project to a panel of judges at the end of the term.\n\n**Final Exam (20%)** — A cumulative written exam covering all lecture and lab material.\n\n**Team Design Project (20%)** — A multi-week engineering design challenge where teams define a problem, prototype a solution, and iterate based on feedback.",
    sources: [
      { id: "s1", label: "Course Syllabus", page: 3, excerpt: "Lab reports are due the week following each experiment and account for the largest share of the final grade." },
      { id: "s2", label: "Lab Manual — Intro", page: 1, excerpt: "Students work in teams of 3–4 throughout the semester on all lab and design project work." },
      { id: "s3", label: "Lecture 01 Slides", page: 5, excerpt: "The oral presentation is evaluated on technical content, clarity of communication, and teamwork." },
    ],
  },
];

const SUGGESTED = [
  "How do I format a lab report?",
  "What CAD software do we use?",
  "When is the design project due?",
  "What is the late submission policy?",
];



const DOC_THUMBNAILS = [
  {
    id: "s1", label: "Course Syllabus", page: 3, url: "#", color: "#EDE9FE", accent: "#57068C",
    heading: "Grading Policy", subheading: "Section 4.2",
    lines: [{ w: "85%", h: 8 }, { w: "65%", h: 6 }, { w: "90%", h: 6 }, { w: "70%", h: 6 }, { w: "80%", h: 6 }, { w: "55%", h: 6 }, { w: "88%", h: 6 }, { w: "60%", h: 6 }],
  },
  {
    id: "s2", label: "Lab Manual — Intro", page: 1, url: "#", color: "#DBEAFE", accent: "#1D4ED8",
    heading: "Team Structure", subheading: "Introduction",
    lines: [{ w: "75%", h: 8 }, { w: "90%", h: 6 }, { w: "60%", h: 6 }, { w: "85%", h: 6 }, { w: "70%", h: 6 }, { w: "80%", h: 6 }, { w: "50%", h: 6 }],
  },
  {
    id: "s3", label: "Lecture 01 Slides", page: 5, url: "#", color: "#F0FDF4", accent: "#15803D",
    heading: "Oral Presentation", subheading: "Slide 5",
    lines: [{ w: "80%", h: 8 }, { w: "68%", h: 6 }, { w: "92%", h: 6 }, { w: "55%", h: 6 }, { w: "78%", h: 6 }, { w: "62%", h: 6 }, { w: "85%", h: 6 }],
  },
];

// ── Helpers ─────────────────────────────────────────────────────────────────
function SourceBadge({ source, doc, active, onClick }) {
  const accent = doc ? doc.accent : "#57068C";
  const bg = doc ? doc.color : "#F3E8FF";
  return (
    <button onClick={onClick} style={{
      display: "inline-flex", alignItems: "center", gap: 5,
      padding: "3px 9px", borderRadius: 20,
      border: `1px solid ${active ? accent : ("#DDD6FE")}`,
      background: active ? bg : ("#F3E8FF"),
      color: accent, fontSize: 11, fontWeight: 600, cursor: "pointer", transition: "all 0.12s",
      fontFamily: "'DM Mono', monospace",
    }}>
      <Icon name="doc" size={11}/>
      {source.label}
    </button>
  );
}

function SourceCard({ source }) {
  const c = { bg: "#FAFAFA", border: "#E5E7EB", text: "#111827", muted: "#6B7280" };
  return (
    <div style={{ padding: "10px 14px", borderRadius: 8, border: `1px solid ${c.border}`, background: c.bg, fontSize: 13 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <Icon name="doc" size={14}/>
        <span style={{ fontWeight: 600, color: c.text }}>{source.label}</span>
        <span style={{ color: c.muted, marginLeft: "auto", fontSize: 11, fontFamily: "'DM Mono', monospace" }}>Page {source.page}</span>
      </div>
      <p style={{ margin: 0, color: c.muted, lineHeight: 1.55, fontStyle: "italic" }}>"{source.excerpt}"</p>
    </div>
  );
}

function renderMarkdown(text) {
  const color = "#1A1A2E";
  return text.split("\n").map((line, i) => {
    if (line === "") return <br key={i}/>;
    const parts = line.split(/(\*\*[^*]+\*\*)/g).map((p, j) =>
      p.startsWith("**") && p.endsWith("**") ? <strong key={j}>{p.slice(2, -2)}</strong> : p
    );
    return <p key={i} style={{ margin: "4px 0", color, lineHeight: 1.65 }}>{parts}</p>;
  });
}

// ── Doc thumbnail (for preview variant) ────────────────────────────────────
function DocThumbnail({ doc, active, onClick }) {
  const [hovered, setHovered] = React.useState(false);
  const border = active ? `2px solid ${doc.accent}` : hovered ? "2px solid #C4B5FD" : "2px solid #E5E7EB";
  return (
    <a href={doc.url} target="_blank" rel="noopener noreferrer"
      onClick={e => { e.preventDefault(); onClick(); }}
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      style={{ display: "block", textDecoration: "none", borderRadius: 10, overflow: "hidden", border, transition: "all 0.15s", cursor: "pointer", transform: hovered ? "translateY(-2px)" : "none", boxShadow: hovered ? "0 6px 20px rgba(87,6,140,0.15)" : active ? "0 4px 12px rgba(87,6,140,0.12)" : "none" }}>
      <div style={{ position: "relative", background: "#FFFFFF", paddingTop: "130%", overflow: "hidden" }}>
        <div style={{ position: "absolute", inset: 0, padding: "10px 12px" }}>
          <div style={{ height: 18, borderRadius: 3, background: doc.accent, marginBottom: 8, width: "100%", opacity: 0.9, display: "flex", alignItems: "center", padding: "0 6px" }}>
            <div style={{ height: 4, borderRadius: 2, background: "rgba(255,255,255,0.8)", width: 40 }}/>
            <div style={{ height: 4, borderRadius: 2, background: "rgba(255,255,255,0.5)", width: 24, marginLeft: 6 }}/>
          </div>
          <div style={{ height: 7, borderRadius: 2, background: "#1A1A2E", width: "80%", marginBottom: 4, opacity: 0.8 }}/>
          <div style={{ height: 5, borderRadius: 2, background: "#6B7280", width: "55%", marginBottom: 10, opacity: 0.5 }}/>
          {doc.lines.map((l, i) => (
            <div key={i} style={{ height: l.h === 8 ? 6 : 4, borderRadius: 2, marginBottom: 3, background: l.h === 8 ? "#1A1A2E" : "#9CA3AF", width: l.w, opacity: l.h === 8 ? 0.7 : 0.4 }}/>
          ))}
          <div style={{ marginTop: 8, background: doc.color, borderRadius: 4, padding: "4px 6px", borderLeft: `2.5px solid ${doc.accent}` }}>
            <div style={{ height: 3, background: doc.accent, borderRadius: 2, width: "90%", opacity: 0.5, marginBottom: 2 }}/>
            <div style={{ height: 3, background: doc.accent, borderRadius: 2, width: "65%", opacity: 0.5 }}/>
          </div>
        </div>
        <div style={{ position: "absolute", bottom: 6, right: 8, fontSize: 9, color: "#9CA3AF", fontFamily: "'DM Mono', monospace" }}>p.{doc.page}</div>
      </div>
      <div style={{ padding: "8px 10px", background: "#FAFAFA", borderTop: `1px solid ${"#F3F4F6"}` }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "#111827", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{doc.label}</div>
        <div style={{ fontSize: 10, color: "#6B7280", marginTop: 1 }}>{doc.heading} · {doc.subheading}</div>
      </div>
    </a>
  );
}

// ── Onboarding empty state ───────────────────────────────────────────────────
function EmptyState({ onSuggest }) {
  const c = { bg: "#F9F7FC", text: "#111827", muted: "#6B7280", card: "#FFFFFF", border: "#E5E7EB" };
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "40px 32px", textAlign: "center" }}>
      <EggbertLogo size={72} bg="#57068C"/>
      <h2 style={{ margin: "20px 0 8px", fontSize: 24, fontWeight: 700, color: c.text, letterSpacing: "-0.02em" }}>Hi, I'm Eggbert!</h2>
      <p style={{ margin: "0 0 8px", fontSize: 15, color: c.muted, maxWidth: 360, lineHeight: 1.65 }}>
        Your AI assistant for EG 1004. Ask me anything about labs, grading, lectures, or your semester project.
      </p>
      <p style={{ margin: "0 0 32px", fontSize: 13, color: "#C4B5FD" }}>Every answer is cited from official course materials.</p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, maxWidth: 500, width: "100%" }}>
        {SUGGESTED.map(q => (
          <button key={q} onClick={() => onSuggest(q)} style={{
            padding: "12px 16px", borderRadius: 10, border: `1px solid ${c.border}`,
            background: c.card, color: c.text, fontSize: 13, cursor: "pointer", textAlign: "left",
            fontFamily: "inherit", lineHeight: 1.4, transition: "all 0.15s",
          }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = "#57068C"; e.currentTarget.style.boxShadow = "0 2px 10px rgba(87,6,140,0.1)"; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = c.border; e.currentTarget.style.boxShadow = "none"; }}
          >
            <span style={{ fontSize: 11, color: "#57068C", fontWeight: 700, display: "block", marginBottom: 3 }}>Try asking</span>
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Fallback / "I don't know" message ───────────────────────────────────────
function FallbackMessage({ c }) {
  return (
    <div style={{ width: "100%" }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 8 }}>
        <EggbertLogo size={28} bg="#6B7280"/>
        <div style={{ flex: 1, padding: "14px 18px", borderRadius: "4px 12px 12px 12px", background: "#FAFAFA", border: "1px solid #E5E7EB", fontSize: 15 }}>
          <p style={{ margin: "0 0 10px", color: "#374151", lineHeight: 1.65 }}>
            I wasn't able to find a confident answer to that in the uploaded EG 1004 course materials.
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {["Check the course syllabus on Brightspace", "Ask your lab instructor or TA", "Post in the course discussion board"].map(s => (
              <div key={s} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#6B7280" }}>
                <div style={{ width: 5, height: 5, borderRadius: "50%", background: "#DDD6FE", flexShrink: 0 }}/>
                {s}
              </div>
            ))}
          </div>
          <div style={{ marginTop: 12, display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: 20, background: "#FFFBEB", border: "1px solid #FDE68A" }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#B45309" }}>⚠ Fallback response</span>
          </div>
        </div>
      </div>
    </div>
  );
}
function ChatHeader({ c }) {
  return (
    <div style={{ borderBottom: `1px solid ${c.border}`, padding: "13px 24px", background: c.surface, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <EggbertLogo size={32} bg="#57068C"/>
        <div>
          <div style={{ fontWeight: 700, fontSize: 15, color: c.text }}>Eggbert</div>
          <div style={{ fontSize: 11, color: c.muted }}>EG 1004 Course Assistant</div>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: 20, background: "#F0FDF4", border: "1px solid #BBF7D0" }}>
        <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#22C55E" }}/>
        <span style={{ fontSize: 12, color: "#16A34A", fontWeight: 600 }}>Online</span>
      </div>
    </div>
  );
}

// ── Typing indicator ─────────────────────────────────────────────────────────
function TypingBubble({ c }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 8 }}>
      <EggbertLogo size={24} bg="#57068C"/>
      <div style={{ padding: "12px 16px", borderRadius: "4px 12px 12px 12px", background: c.surface, border: `1px solid ${c.border}`, display: "flex", gap: 5, alignItems: "center" }}>
        {[0,1,2].map(i => <div key={i} style={{ width: 7, height: 7, borderRadius: "50%", background: "#57068C", animation: "bounce 1.2s ease-in-out infinite", animationDelay: `${i*0.2}s` }}/>)}
      </div>
    </div>
  );
}

// ── Shared input bar ─────────────────────────────────────────────────────────
function InputBar({ c, input, setInput, onSend, isEmpty }) {
  return (
    <div style={{ padding: "12px 20px 18px", borderTop: `1px solid ${c.border}`, background: c.surface }}>
      {isEmpty && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
          {SUGGESTED.map(q => (
            <button key={q} onClick={() => setInput(q)} style={{ padding: "5px 12px", borderRadius: 20, border: `1px solid ${c.border}`, background: "transparent", color: c.muted, fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>{q}</button>
          ))}
        </div>
      )}
      <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
        <textarea value={input} onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSend(); } }}
          placeholder="Ask Eggbert about EG 1004…" rows={2}
          style={{ flex: 1, padding: "11px 14px", borderRadius: 10, resize: "none", border: `1.5px solid ${c.inputBorder}`, background: c.input, color: c.text, fontSize: 14, outline: "none", fontFamily: "inherit", lineHeight: 1.5 }}
        />
        <button onClick={onSend} style={{ width: 44, height: 44, borderRadius: 10, border: "none", background: "#57068C", color: "white", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Icon name="send" size={18}/>
        </button>
      </div>
      <p style={{ margin: "7px 0 0", fontSize: 11, color: c.muted, textAlign: "center" }}>
        Eggbert's answers are based on official EG 1004 course documents. Always verify with your instructor.
      </p>
    </div>
  );
}

// ── VARIANT A: Thread (ChatGPT-style) ────────────────────────────────────────
function ChatVariantA({ citationStyle, activeHistoryId }) {
  const [messages, setMessages] = React.useState([]);
  const [input, setInput] = React.useState("");
  const [typing, setTyping] = React.useState(false);
  const [expandedSources, setExpandedSources] = React.useState({});

  React.useEffect(() => {
    if (activeHistoryId === "h1") setMessages(SAMPLE_MESSAGES);
    else setMessages([]);
  }, [activeHistoryId]);

  const c = { bg: "#F9F7FC", surface: "#FFFFFF", border: "#E5E7EB", text: "#111827", muted: "#6B7280", input: "#FFFFFF", inputBorder: "#DDD6FE" };

  const send = (txt) => {
    const text = txt || input;
    if (!text.trim()) return;
    setMessages(m => [...m, { id: Date.now(), role: "user", text }]);
    setInput(""); setTyping(true);
    setTimeout(() => {
      setTyping(false);
      setMessages(m => [...m, { id: Date.now()+1, role: "assistant", text: "Based on the course materials, here's what I found. Please verify with the official course documents on Brightspace.", sources: [SAMPLE_MESSAGES[1].sources[0]] }]);
    }, 1800);
  };

  const isEmpty = messages.length === 0;

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", background: c.bg, minHeight: "100vh" }}>
      <ChatHeader c={c}/>
      <div style={{ flex: 1, overflowY: "auto", padding: isEmpty ? 0 : "24px 0" }}>
        {isEmpty ? <EmptyState onSuggest={t => send(t)}/> : (
          <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 24px", display: "flex", flexDirection: "column", gap: 24 }}>
            {messages.map(msg => (
              <div key={msg.id} style={{ display: "flex", flexDirection: "column", alignItems: msg.role === "user" ? "flex-end" : "flex-start" }}>
                {msg.role === "user" ? (
                  <div style={{ maxWidth: "80%", padding: "10px 16px", borderRadius: "16px 16px 4px 16px", background: "#57068C", color: "#fff", fontSize: 15, lineHeight: 1.5 }}>{msg.text}</div>
                ) : (
                  <div style={{ width: "100%" }}>
                    <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 8 }}>
                      <EggbertLogo size={28} bg="#57068C"/>
                      <div style={{ flex: 1, padding: "14px 18px", borderRadius: "4px 12px 12px 12px", background: c.surface, border: `1px solid ${c.border}`, fontSize: 15 }}>
                        {renderMarkdown(msg.text)}
                        {citationStyle === "inline" && msg.sources && (
                          <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 6 }}>
                            {msg.sources.map(s => { const doc = DOC_THUMBNAILS.find(d => d.id === s.id); return <SourceBadge key={s.id} source={s} doc={doc} active={expandedSources[`${msg.id}-${s.id}`]} onClick={() => setExpandedSources(p => ({ ...p, [`${msg.id}-${s.id}`]: !p[`${msg.id}-${s.id}`] }))}/>; })}
                          </div>
                        )}
                        {citationStyle === "collapsible" && msg.sources && (
                          <div style={{ marginTop: 12 }}>
                            <button onClick={() => setExpandedSources(p => ({ ...p, [msg.id]: !p[msg.id] }))} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", cursor: "pointer", color: "#57068C", fontWeight: 600, fontSize: 13, padding: 0 }}>
                              <Icon name="doc" size={14}/> {msg.sources.length} source{msg.sources.length > 1 ? "s" : ""} <Icon name="chevron_right" size={14}/>
                            </button>
                            {expandedSources[msg.id] && <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>{msg.sources.map(s => <SourceCard key={s.id} source={s}/>)}</div>}
                          </div>
                        )}
                        {citationStyle === "footnotes" && msg.sources && (
                          <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${c.border}` }}>
                            {msg.sources.map((s, i) => (
                              <div key={s.id} style={{ display: "flex", gap: 8, fontSize: 12, color: c.muted, marginBottom: 4 }}>
                                <span style={{ fontFamily: "'DM Mono', monospace", color: "#57068C", fontWeight: 700, flexShrink: 0 }}>[{i+1}]</span>
                                <span><strong style={{ color: c.text }}>{s.label}</strong>, p.{s.page} — {s.excerpt}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, paddingLeft: 38 }}>
                      {[["thumb_up","Yes"],["thumb_down","No"]].map(([icon, label]) => (
                        <button key={label} style={{ display: "flex", alignItems: "center", gap: 4, background: "none", border: `1px solid ${c.border}`, borderRadius: 6, padding: "3px 8px", color: c.muted, fontSize: 12, cursor: "pointer" }}>
                          <Icon name={icon} size={13}/> {label}
                        </button>
                      ))}
                      <button style={{ marginLeft: "auto", background: "none", border: "none", color: c.muted, cursor: "pointer", display: "flex", alignItems: "center", gap: 4, fontSize: 12 }}>
                        <Icon name="copy" size={13}/> Copy
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
            {typing && <TypingBubble c={c}/>}
          </div>
        )}
      </div>
      <InputBar c={c} input={input} setInput={setInput} onSend={() => send()} isEmpty={isEmpty}/>
    </div>
  );
}

// ── VARIANT B: Split ─────────────────────────────────────────────────────────
function ChatVariantB({ citationStyle, activeHistoryId }) {
  const [messages, setMessages] = React.useState(SAMPLE_MESSAGES);
  const [input, setInput] = React.useState("");
  const [activeMsg, setActiveMsg] = React.useState(2);
  const [typing, setTyping] = React.useState(false);

  React.useEffect(() => {
    if (activeHistoryId === "h1") setMessages(SAMPLE_MESSAGES);
    else setMessages([]);
  }, [activeHistoryId]);

  const c = { bg: "#F4F0FA", surface: "#FFFFFF", panel: "#FAF8FE", border: "#E5E7EB", text: "#111827", muted: "#6B7280", input: "#FFFFFF", inputBorder: "#DDD6FE" };

  const current = messages.find(m => m.id === activeMsg);

  const send = (txt) => {
    const text = txt || input;
    if (!text.trim()) return;
    const id = Date.now();
    setMessages(m => [...m, { id, role: "user", text }]);
    setInput(""); setTyping(true);
    setTimeout(() => {
      const rid = Date.now()+1;
      setMessages(m => [...m, { id: rid, role: "assistant", text: "Based on the course materials, here's what I found.", sources: [SAMPLE_MESSAGES[1].sources[0]] }]);
      setActiveMsg(rid); setTyping(false);
    }, 1800);
  };

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", background: c.bg, minHeight: "100vh" }}>
      <ChatHeader c={c}/>
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", borderRight: `1px solid ${c.border}` }}>
          <div style={{ flex: 1, overflowY: "auto", padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
            {messages.map(msg => (
              <div key={msg.id} style={{ display: "flex", justifyContent: msg.role === "user" ? "flex-end" : "flex-start" }}>
                {msg.role === "user"
                  ? <div style={{ maxWidth: "85%", padding: "9px 14px", borderRadius: "14px 14px 4px 14px", background: "#57068C", color: "#fff", fontSize: 14 }}>{msg.text}</div>
                  : <div onClick={() => setActiveMsg(msg.id)} style={{ maxWidth: "90%", padding: "12px 16px", borderRadius: 10, background: activeMsg === msg.id ? ("#F3E8FF") : c.surface, border: `1px solid ${activeMsg === msg.id ? "#57068C" : c.border}`, cursor: "pointer", transition: "all 0.15s", fontSize: 14 }}>
                      {renderMarkdown(msg.text.split("\n")[0].replace(/\*\*/g,""))}
                      {msg.sources && <div style={{ marginTop: 6, display: "flex", gap: 4, flexWrap: "wrap" }}>{msg.sources.map(s => <span key={s.id} style={{ fontSize: 11, color: "#57068C", background: "#F3E8FF", padding: "2px 7px", borderRadius: 10, fontWeight: 600 }}>{s.label}</span>)}</div>}
                    </div>
                }
              </div>
            ))}
            {typing && <TypingBubble c={c}/>}
          </div>
          <InputBar c={c} input={input} setInput={setInput} onSend={() => send()} isEmpty={false}/>
        </div>
        <div style={{ width: 300, background: c.panel, display: "flex", flexDirection: "column", padding: 20, gap: 16, overflowY: "auto" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: c.muted, letterSpacing: "0.08em", textTransform: "uppercase" }}>Sources</div>
          {current && current.sources ? current.sources.map(s => <SourceCard key={s.id} source={s}/>) : <div style={{ color: c.muted, fontSize: 13, lineHeight: 1.6 }}>Click an answer to see its sources here.</div>}
        </div>
      </div>
    </div>
  );
}

// ── VARIANT C: Document-style ────────────────────────────────────────────────
function ChatVariantC({ citationStyle }) {
  const [expandedSources, setExpandedSources] = React.useState(false);
  const msg = SAMPLE_MESSAGES[1];
  const c = { bg: "#FFFFFF", surface: "#F9F7FC", card: "#FFFFFF", border: "#E5E7EB", text: "#111827", muted: "#6B7280", accent: "#57068C" };

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", background: c.bg, minHeight: "100vh" }}>
      <div style={{ borderBottom: `1px solid ${c.border}`, padding: "18px 40px", background: c.surface }}>
        <div style={{ maxWidth: 800, margin: "0 auto", display: "flex", gap: 10 }}>
          <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", borderRadius: 10, border: `1.5px solid ${c.accent}`, background: c.bg }}>
            <EggbertLogo size={24} bg="#57068C"/>
            <span style={{ fontSize: 15, color: c.text }}>What are the grading weights for EG 1004?</span>
          </div>
          <button style={{ padding: "0 20px", borderRadius: 10, border: "none", background: "#57068C", color: "white", fontWeight: 600, fontSize: 14, cursor: "pointer" }}>Ask</button>
        </div>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "32px 40px" }}>
        <div style={{ maxWidth: 800, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
            <EggbertLogo size={32} bg="#57068C"/>
            <span style={{ fontWeight: 700, fontSize: 15, color: c.text }}>Eggbert</span>
            <span style={{ color: c.muted, fontSize: 12 }}>· based on {msg.sources.length} course documents</span>
          </div>
          <div style={{ fontSize: 16, lineHeight: 1.75 }}>{renderMarkdown(msg.text)}</div>
          <div style={{ marginTop: 28, padding: "16px 20px", borderRadius: 10, border: `1px solid ${c.border}`, background: c.surface }}>
            <button onClick={() => setExpandedSources(v => !v)} style={{ display: "flex", alignItems: "center", gap: 8, background: "none", border: "none", cursor: "pointer", color: c.accent, fontWeight: 700, fontSize: 13, padding: 0, width: "100%" }}>
              <Icon name="doc" size={15}/> {msg.sources.length} Sources cited
              <div style={{ marginLeft: "auto", transform: expandedSources ? "rotate(90deg)" : "none", transition: "transform 0.2s" }}><Icon name="chevron_right" size={15}/></div>
            </button>
            {expandedSources && <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>{msg.sources.map(s => <SourceCard key={s.id} source={s}/>)}</div>}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 20, paddingTop: 20, borderTop: `1px solid ${c.border}` }}>
            <span style={{ fontSize: 13, color: c.muted }}>Was this helpful?</span>
            {[["thumb_up","Yes"],["thumb_down","Needs improvement"]].map(([icon, label]) => (
              <button key={label} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", border: `1px solid ${c.border}`, borderRadius: 8, background: "none", color: c.muted, fontSize: 13, cursor: "pointer" }}>
                <Icon name={icon} size={15}/> {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── VARIANT D: Thread + doc thumbnail panel ──────────────────────────────────
function ChatVariantD({ activeHistoryId }) {
  const [messages, setMessages] = React.useState([]);
  const [input, setInput] = React.useState("");
  const [typing, setTyping] = React.useState(false);
  const [activeDoc, setActiveDoc] = React.useState(null);
  const [activeSources, setActiveSources] = React.useState([]);

  React.useEffect(() => {
    if (activeHistoryId === "h1") { setMessages(SAMPLE_MESSAGES); setActiveSources(DOC_THUMBNAILS); }
    else { setMessages([]); setActiveSources([]); }
  }, [activeHistoryId]);

  const c = { bg: "#F9F7FC", surface: "#FFFFFF", border: "#E5E7EB", text: "#111827", muted: "#6B7280", input: "#FFFFFF", inputBorder: "#DDD6FE", panel: "#F4F0FA" };

  const isEmpty = messages.length === 0;

  const send = (txt) => {
    const text = txt || input;
    if (!text.trim()) return;
    setMessages(m => [...m, { id: Date.now(), role: "user", text }]);
    setInput(""); setTyping(true);
    setTimeout(() => {
      const newSources = [DOC_THUMBNAILS[0]];
      setMessages(m => [...m, { id: Date.now()+1, role: "assistant", text: "Based on the course materials, here's what I found. Please verify with the official course documents on Brightspace.", sources: SAMPLE_MESSAGES[1].sources.slice(0,1) }]);
      setActiveSources(newSources);
      setTyping(false);
    }, 1800);
  };

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", background: c.bg, minHeight: "100vh" }}>
      <ChatHeader c={c}/>
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
          <div style={{ flex: 1, overflowY: "auto", padding: isEmpty ? 0 : "20px 24px", display: "flex", flexDirection: "column", gap: 20 }}>
            {isEmpty ? <EmptyState onSuggest={t => send(t)}/> : (
              <>
                {messages.map(msg => (
                  <div key={msg.id} style={{ display: "flex", flexDirection: "column", alignItems: msg.role === "user" ? "flex-end" : "flex-start" }}>
                    {msg.role === "user" ? (
                      <div style={{ maxWidth: "80%", padding: "10px 16px", borderRadius: "16px 16px 4px 16px", background: "#57068C", color: "#fff", fontSize: 15, lineHeight: 1.5 }}>{msg.text}</div>
                    ) : (
                      <div style={{ width: "100%" }}>
                        <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 8 }}>
                          <EggbertLogo size={28} bg="#57068C"/>
                          <div style={{ flex: 1, padding: "14px 18px", borderRadius: "4px 12px 12px 12px", background: c.surface, border: `1px solid ${c.border}`, fontSize: 15 }}>
                            {renderMarkdown(msg.text)}
                            {msg.sources && (
                              <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 6 }}>
                                {msg.sources.map(s => {
                                  const doc = DOC_THUMBNAILS.find(d => d.id === s.id);
                                  return <SourceBadge key={s.id} source={s} doc={doc} active={activeDoc === s.id} onClick={() => { setActiveDoc(s.id === activeDoc ? null : s.id); setActiveSources(DOC_THUMBNAILS.filter(d => msg.sources.find(ms => ms.id === d.id))); }}/>;
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: 8, paddingLeft: 38 }}>
                          {[["thumb_up","Yes"],["thumb_down","No"]].map(([icon, label]) => (
                            <button key={label} style={{ display: "flex", alignItems: "center", gap: 4, background: "none", border: `1px solid ${c.border}`, borderRadius: 6, padding: "3px 8px", color: c.muted, fontSize: 12, cursor: "pointer" }}>
                              <Icon name={icon} size={13}/> {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {typing && <TypingBubble c={c}/>}
              </>
            )}
          </div>
          <InputBar c={c} input={input} setInput={setInput} onSend={() => send()} isEmpty={isEmpty}/>
        </div>
        <div style={{ width: 256, borderLeft: `1px solid ${c.border}`, background: c.panel, display: "flex", flexDirection: "column" }}>
          <div style={{ padding: "13px 14px 10px", borderBottom: `1px solid ${c.border}` }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: c.muted, letterSpacing: "0.08em", textTransform: "uppercase" }}>Source Documents</div>
            <div style={{ fontSize: 11, color: c.muted, marginTop: 2 }}>Click to open full document</div>
          </div>
          <div style={{ flex: 1, overflowY: "auto", padding: 12, display: "flex", flexDirection: "column", gap: 12 }}>
            {activeSources.length > 0 ? activeSources.map(doc => (
              <DocThumbnail key={doc.id} doc={doc} active={activeDoc === doc.id} onClick={() => setActiveDoc(doc.id === activeDoc ? null : doc.id)}/>
            )) : (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", flex: 1, gap: 12, padding: "24px 0", textAlign: "center" }}>
                <div style={{ width: 44, height: 44, borderRadius: 10, background: "#F3E8FF", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Icon name="doc" size={22}/>
                </div>
                <div style={{ fontSize: 13, color: c.muted, lineHeight: 1.6 }}>Source documents appear here as you ask questions.</div>
              </div>
            )}
          </div>
          <div style={{ padding: "10px 14px", borderTop: `1px solid ${c.border}`, fontSize: 11, color: c.muted, lineHeight: 1.5 }}>Official NYU Tandon EG 1004 materials</div>
        </div>
      </div>
    </div>
  );
}

function ChatPage({ chatStyle, citationStyle, activeHistoryId }) {
  if (chatStyle === "split")    return <ChatVariantB citationStyle={citationStyle} activeHistoryId={activeHistoryId}/>;
  if (chatStyle === "document") return <ChatVariantC citationStyle={citationStyle}/>;
  if (chatStyle === "preview")  return <ChatVariantD activeHistoryId={activeHistoryId}/>;
  return <ChatVariantA citationStyle={citationStyle} activeHistoryId={activeHistoryId}/>;
}

Object.assign(window, { ChatPage });
