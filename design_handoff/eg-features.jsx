
// EG Platform — New Features
// 3: Query Review & Correction
// 4: Fallback state (used in eg-chat.jsx)
// 5: Mobile view
// 6: Bulk document operations (added to DocumentsPage)
// 7: Admin onboarding checklist

// ── 3: QUERY REVIEW PAGE ─────────────────────────────────────────────────────
const REVIEW_QUERIES = [
  {
    id: "q1", question: "What is the grading breakdown for EG 1004?",
    answer: "EG 1004 uses a weighted grading system across four components: Labs (40%), Oral Presentation (20%), Final Exam (20%), and Team Design Project (20%).",
    sources: ["Course Syllabus p.3", "Lecture 01 Slides p.5"],
    feedback: "negative", asked: "Today, 2:14 PM", fallback: false,
    status: "needs_review",
  },
  {
    id: "q2", question: "Can I submit my lab report late?",
    answer: "I don't have enough information in the course documents to answer this confidently. Please check the official syllabus or ask your instructor.",
    sources: [],
    feedback: "negative", asked: "Today, 11:40 AM", fallback: true,
    status: "needs_review",
  },
  {
    id: "q3", question: "What programming languages are used in EG 1004?",
    answer: "Based on the course materials, EG 1004 uses MATLAB for data analysis and SolidWorks for CAD modeling. Python may also be introduced in select labs.",
    sources: ["Lab Manual p.12"],
    feedback: "negative", asked: "Yesterday", fallback: false,
    status: "needs_review",
  },
  {
    id: "q4", question: "How long should a lab report be?",
    answer: "Lab reports should follow the standard format outlined in the Lab Manual. Typical length is 4–6 pages not including figures and appendices.",
    sources: ["Lab Manual p.8"],
    feedback: null, asked: "Yesterday", fallback: false,
    status: "corrected",
  },
  {
    id: "q5", question: "When is the final exam?",
    answer: "I wasn't able to find the exact final exam date in the uploaded course documents. Please check the NYU academic calendar or Brightspace.",
    sources: [],
    feedback: "negative", asked: "Mon, Apr 21", fallback: true,
    status: "needs_review",
  },
];

function QueryReviewPage() {
  const [queries, setQueries] = React.useState(REVIEW_QUERIES);
  const [selected, setSelected] = React.useState(null);
  const [correction, setCorrection] = React.useState("");
  const [filterStatus, setFilterStatus] = React.useState("needs_review");
  const [saved, setSaved] = React.useState(false);

  const visible = queries.filter(q => filterStatus === "all" ? true : q.status === filterStatus);
  const sel = queries.find(q => q.id === selected);

  const handleSelect = (q) => {
    setSelected(q.id);
    setCorrection(q.answer);
    setSaved(false);
  };

  const handleSave = () => {
    setQueries(qs => qs.map(q => q.id === selected ? { ...q, answer: correction, status: "corrected" } : q));
    setSaved(true);
  };

  const handleDismiss = () => {
    setQueries(qs => qs.map(q => q.id === selected ? { ...q, status: "dismissed" } : q));
    setSelected(null);
  };

  const counts = {
    needs_review: queries.filter(q => q.status === "needs_review").length,
    corrected:    queries.filter(q => q.status === "corrected").length,
    all:          queries.length,
  };

  return (
    <div style={{ flex: 1, background: "#F4F0FA", minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <AdminHeader title="Query Review" subtitle="Flag poor answers, write corrections, and improve Eggbert's responses"/>
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {/* Left: query list */}
        <div style={{ width: 360, borderRight: "1px solid #E5E7EB", background: "#FFFFFF", display: "flex", flexDirection: "column" }}>
          {/* Filter tabs */}
          <div style={{ display: "flex", padding: "12px 16px", gap: 6, borderBottom: "1px solid #F3F4F6" }}>
            {[["needs_review","Needs Review", counts.needs_review], ["corrected","Corrected", counts.corrected], ["all","All", counts.all]].map(([val, label, count]) => (
              <button key={val} onClick={() => setFilterStatus(val)} style={{
                padding: "5px 12px", borderRadius: 20, fontSize: 12, fontWeight: filterStatus === val ? 700 : 500,
                border: `1px solid ${filterStatus === val ? "#57068C" : "#E5E7EB"}`,
                background: filterStatus === val ? "#EDE9FE" : "transparent",
                color: filterStatus === val ? "#57068C" : "#6B7280", cursor: "pointer",
                display: "flex", alignItems: "center", gap: 5,
              }}>
                {label}
                <span style={{ background: filterStatus === val ? "#57068C" : "#E5E7EB", color: filterStatus === val ? "white" : "#6B7280", borderRadius: 10, padding: "0 6px", fontSize: 11, fontWeight: 700 }}>{count}</span>
              </button>
            ))}
          </div>

          {/* Query list */}
          <div style={{ flex: 1, overflowY: "auto" }}>
            {visible.length === 0 && (
              <div style={{ padding: 32, textAlign: "center", color: "#6B7280", fontSize: 14 }}>
                No queries in this category
              </div>
            )}
            {visible.map(q => (
              <div key={q.id} onClick={() => handleSelect(q)} style={{
                padding: "14px 18px", borderBottom: "1px solid #F9FAFB", cursor: "pointer",
                background: selected === q.id ? "#F3E8FF" : "transparent",
                borderLeft: selected === q.id ? "3px solid #57068C" : "3px solid transparent",
                transition: "all 0.12s",
              }}>
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8, marginBottom: 5 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#111827", lineHeight: 1.4, flex: 1 }}>{q.question}</span>
                  {q.status === "needs_review" && (
                    <span style={{ fontSize: 10, fontWeight: 700, background: "#FFF1F2", color: "#BE123C", padding: "2px 7px", borderRadius: 10, flexShrink: 0 }}>Review</span>
                  )}
                  {q.status === "corrected" && (
                    <span style={{ fontSize: 10, fontWeight: 700, background: "#F0FDF4", color: "#15803D", padding: "2px 7px", borderRadius: 10, flexShrink: 0 }}>Fixed</span>
                  )}
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  {q.fallback && <span style={{ fontSize: 10, background: "#FFFBEB", color: "#B45309", padding: "1px 6px", borderRadius: 8, fontWeight: 600 }}>Fallback</span>}
                  {q.feedback === "negative" && <span style={{ fontSize: 11, color: "#DC2626" }}>👎</span>}
                  <span style={{ fontSize: 11, color: "#9CA3AF", marginLeft: "auto" }}>{q.asked}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: correction editor */}
        {sel ? (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", overflowY: "auto" }}>
            <div style={{ padding: "20px 28px", borderBottom: "1px solid #E5E7EB", background: "#FAFAFA" }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#111827", marginBottom: 10 }}>{sel.question}</div>
              <div style={{ display: "flex", gap: 8 }}>
                {sel.fallback && <span style={{ fontSize: 11, background: "#FFFBEB", color: "#B45309", padding: "3px 9px", borderRadius: 10, fontWeight: 600 }}>Fallback response</span>}
                {sel.feedback === "negative" && <span style={{ fontSize: 11, background: "#FFF1F2", color: "#BE123C", padding: "3px 9px", borderRadius: 10, fontWeight: 600 }}>👎 Marked unhelpful</span>}
                {sel.sources.length > 0 && sel.sources.map(s => (
                  <span key={s} style={{ fontSize: 11, background: "#EDE9FE", color: "#57068C", padding: "3px 9px", borderRadius: 10, fontWeight: 600 }}>{s}</span>
                ))}
              </div>
            </div>

            <div style={{ padding: "24px 28px", display: "flex", flexDirection: "column", gap: 20 }}>
              {/* Current answer */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#6B7280", letterSpacing: "0.07em", textTransform: "uppercase", marginBottom: 8 }}>Eggbert's Answer</div>
                <div style={{ padding: "14px 16px", borderRadius: 10, background: sel.status === "needs_review" ? "#FFF1F2" : "#F0FDF4", border: `1px solid ${sel.status === "needs_review" ? "#FCA5A5" : "#BBF7D0"}`, fontSize: 14, color: "#111827", lineHeight: 1.65 }}>
                  {sel.answer}
                </div>
              </div>

              {/* Correction editor */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#6B7280", letterSpacing: "0.07em", textTransform: "uppercase", marginBottom: 8 }}>
                  {sel.status === "corrected" ? "Corrected Answer" : "Write Correction"}
                </div>
                <textarea
                  value={correction}
                  onChange={e => { setCorrection(e.target.value); setSaved(false); }}
                  rows={6}
                  style={{ width: "100%", padding: "14px 16px", borderRadius: 10, border: "1.5px solid #DDD6FE", fontSize: 14, fontFamily: "inherit", lineHeight: 1.65, resize: "vertical", outline: "none", boxSizing: "border-box", color: "#111827" }}
                  onFocus={e => e.target.style.borderColor = "#57068C"}
                  onBlur={e => e.target.style.borderColor = "#DDD6FE"}
                  placeholder="Write the correct answer here. This will be used to improve future responses…"
                />
              </div>

              {/* Source pinning */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#6B7280", letterSpacing: "0.07em", textTransform: "uppercase", marginBottom: 8 }}>Pin Sources</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {["Course Syllabus p.3", "Lab Manual p.8", "Lecture 01 Slides p.5", "Lab 1 p.2"].map(s => (
                    <button key={s} style={{
                      padding: "5px 12px", borderRadius: 20, fontSize: 12, fontWeight: 600,
                      border: sel.sources.includes(s) ? "1px solid #57068C" : "1px solid #E5E7EB",
                      background: sel.sources.includes(s) ? "#EDE9FE" : "#F9FAFB",
                      color: sel.sources.includes(s) ? "#57068C" : "#6B7280", cursor: "pointer",
                    }}>{sel.sources.includes(s) ? "✓ " : ""}{s}</button>
                  ))}
                </div>
              </div>

              {/* Impact note */}
              <div style={{ padding: "12px 16px", borderRadius: 10, background: "#F0F9FF", border: "1px solid #BAE6FD", fontSize: 13, color: "#0369A1", lineHeight: 1.6 }}>
                💡 Corrections are saved as high-confidence context chunks and will be prioritized in future retrievals for similar questions.
              </div>

              {/* Actions */}
              <div style={{ display: "flex", gap: 10 }}>
                <button onClick={handleSave} style={{
                  flex: 1, padding: "11px", borderRadius: 9, border: "none",
                  background: saved ? "#16A34A" : "#57068C", color: "white", fontWeight: 700, fontSize: 14, cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 7, transition: "background 0.2s",
                }}>
                  {saved ? <><Icon name="check" size={16}/> Saved!</> : <><Icon name="doc" size={16}/> Save Correction</>}
                </button>
                <button onClick={handleDismiss} style={{ padding: "11px 18px", borderRadius: 9, border: "1px solid #E5E7EB", background: "#FFFFFF", color: "#6B7280", fontWeight: 600, fontSize: 14, cursor: "pointer" }}>
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 12, color: "#9CA3AF" }}>
            <div style={{ width: 48, height: 48, borderRadius: 12, background: "#F3F4F6", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Icon name="doc" size={24}/>
            </div>
            <div style={{ fontSize: 14 }}>Select a query to review</div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── 7: ADMIN ONBOARDING CHECKLIST ────────────────────────────────────────────

const CHECKLIST_STEPS = [
  {
    id: "upload_syllabus",
    title: "Upload the course syllabus",
    desc: "The syllabus is Eggbert's most-cited document. Upload it first for grading, policy, and schedule questions.",
    icon: "upload", done: true, action: "documents", actionLabel: "Go to Documents",
    stat: "38 chunks indexed",
  },
  {
    id: "upload_lab_manual",
    title: "Upload the lab manual",
    desc: "Students ask lab questions most frequently. The full lab manual dramatically improves answer coverage.",
    icon: "doc", done: true, action: "documents", actionLabel: "Go to Documents",
    stat: "312 chunks indexed",
  },
  {
    id: "upload_lectures",
    title: "Upload lecture slides",
    desc: "Add slides for each lecture as the semester progresses to keep Eggbert current throughout the term.",
    icon: "doc", done: false, action: "documents", actionLabel: "Go to Documents",
    stat: "3 of 12 uploaded",
  },
  {
    id: "test_query",
    title: "Run a test query in the Playground",
    desc: "Verify Eggbert retrieves relevant chunks before sharing with students. Try asking a grading question.",
    icon: "flask", done: true, action: "playground", actionLabel: "Go to Playground",
    stat: "Last run: today",
  },
  {
    id: "review_answers",
    title: "Review and correct early answers",
    desc: "After students start using Eggbert, check the Query Review page and fix any wrong or fallback responses.",
    icon: "star", done: false, action: "review", actionLabel: "Go to Query Review",
    stat: "3 flagged answers",
  },
  {
    id: "share",
    title: "Share Eggbert with your students",
    desc: "Students sign in with their NYU credentials — no setup needed on their end. Just share the link.",
    icon: "user", done: false, action: null, actionLabel: "Copy student link",
    stat: "0 students so far",
  },
];

const QUICK_STATS = [
  { label: "Questions answered",  value: "247",  sub: "this semester",  color: "#57068C" },
  { label: "Fallback rate",       value: "7.2%", sub: "last 7 days",    color: "#F59E0B" },
  { label: "Positive feedback",   value: "91%",  sub: "last 7 days",    color: "#16A34A" },
  { label: "Documents indexed",   value: "18",   sub: "across 5 types", color: "#1D4ED8" },
];

function OnboardingPage({ setPage }) {
  const [steps, setSteps] = React.useState(CHECKLIST_STEPS);
  const doneCount = steps.filter(s => s.done).length;
  const pct = Math.round((doneCount / steps.length) * 100);
  const toggle = (id) => setSteps(ss => ss.map(s => s.id === id ? { ...s, done: !s.done } : s));

  return (
    <div style={{ flex: 1, background: "#F4F0FA", minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <AdminHeader title="Setup Checklist" subtitle="Get Eggbert ready for your EG 1004 students"/>
      <div style={{ padding: "28px 32px", display: "flex", flexDirection: "column", gap: 24 }}>

        {/* Hero progress banner */}
        <div style={{ background: pct === 100 ? "#F0FDF4" : "#FFFFFF", border: `1px solid ${pct === 100 ? "#BBF7D0" : "#E5E7EB"}`, borderRadius: 16, padding: "28px 32px", display: "flex", alignItems: "center", gap: 32 }}>
          {/* Ring */}
          <div style={{ position: "relative", width: 90, height: 90, flexShrink: 0 }}>
            <svg width="90" height="90" viewBox="0 0 90 90">
              <circle cx="45" cy="45" r="38" fill="none" stroke="#F3F4F6" strokeWidth="8"/>
              <circle cx="45" cy="45" r="38" fill="none"
                stroke={pct === 100 ? "#16A34A" : "#57068C"} strokeWidth="8"
                strokeDasharray={`${2 * Math.PI * 38}`}
                strokeDashoffset={`${2 * Math.PI * 38 * (1 - pct / 100)}`}
                strokeLinecap="round"
                transform="rotate(-90 45 45)"
                style={{ transition: "stroke-dashoffset 0.6s ease" }}
              />
            </svg>
            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
              <span style={{ fontSize: 20, fontWeight: 800, color: pct === 100 ? "#16A34A" : "#57068C", lineHeight: 1 }}>{pct}%</span>
              <span style={{ fontSize: 10, color: "#9CA3AF", marginTop: 2 }}>done</span>
            </div>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 20, fontWeight: 700, color: "#111827", letterSpacing: "-0.02em", marginBottom: 6 }}>
              {pct === 100 ? "🎉 Eggbert is ready for your students!" : `${doneCount} of ${steps.length} setup steps complete`}
            </div>
            <div style={{ fontSize: 14, color: "#6B7280", lineHeight: 1.6, marginBottom: 14 }}>
              {pct === 100
                ? "Everything is configured. Share the student link and monitor usage from the Dashboard."
                : `Complete ${steps.length - doneCount} more step${steps.length - doneCount > 1 ? "s" : ""} to fully launch Eggbert for your class.`}
            </div>
            <div style={{ height: 8, borderRadius: 4, background: "#F3F4F6", maxWidth: 400 }}>
              <div style={{ height: "100%", borderRadius: 4, background: pct === 100 ? "#16A34A" : "#57068C", width: `${pct}%`, transition: "width 0.5s ease" }}/>
            </div>
          </div>
          {pct < 100 && (
            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <div style={{ fontSize: 12, color: "#9CA3AF", marginBottom: 6 }}>Next up</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#111827", maxWidth: 160, lineHeight: 1.4 }}>
                {steps.find(s => !s.done)?.title}
              </div>
            </div>
          )}
        </div>

        <div style={{ display: "flex", gap: 24, alignItems: "flex-start" }}>
          {/* Steps — left column */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
            {steps.map((step, i) => (
              <div key={step.id} style={{
                background: "#FFFFFF",
                border: `1px solid ${step.done ? "#BBF7D0" : "#E5E7EB"}`,
                borderRadius: 12, padding: "18px 20px",
                display: "flex", gap: 14, alignItems: "flex-start",
                transition: "border-color 0.2s",
              }}>
                <button onClick={() => toggle(step.id)} style={{
                  width: 24, height: 24, borderRadius: 6,
                  border: `2px solid ${step.done ? "#16A34A" : "#DDD6FE"}`,
                  background: step.done ? "#16A34A" : "#FFFFFF",
                  flexShrink: 0, cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  marginTop: 2, transition: "all 0.15s",
                }}>
                  {step.done && <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2 6l3 3 5-5" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                </button>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#9CA3AF", fontFamily: "'DM Mono', monospace" }}>0{i+1}</span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: step.done ? "#9CA3AF" : "#111827", textDecoration: step.done ? "line-through" : "none" }}>{step.title}</span>
                    {step.done && <span style={{ fontSize: 10, background: "#F0FDF4", color: "#15803D", padding: "2px 7px", borderRadius: 10, fontWeight: 600 }}>Done</span>}
                  </div>
                  <p style={{ margin: "0 0 8px", fontSize: 13, color: "#6B7280", lineHeight: 1.6 }}>{step.desc}</p>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontSize: 11, color: "#9CA3AF", fontFamily: "'DM Mono', monospace" }}>{step.stat}</span>
                    {!step.done && step.action && (
                      <button onClick={() => setPage && setPage(step.action)} style={{ fontSize: 12, color: "#57068C", fontWeight: 600, background: "none", border: "none", cursor: "pointer", padding: 0, display: "flex", alignItems: "center", gap: 4 }}>
                        {step.actionLabel} →
                      </button>
                    )}
                    {!step.done && !step.action && (
                      <button style={{ fontSize: 12, color: "#57068C", fontWeight: 600, background: "none", border: "none", cursor: "pointer", padding: 0 }}>
                        {step.actionLabel} →
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {/* Help note */}
            <div style={{ padding: "14px 18px", borderRadius: 10, background: "#F0F9FF", border: "1px solid #BAE6FD", fontSize: 13, color: "#0369A1", lineHeight: 1.6 }}>
              <strong>Need help?</strong> Check the <span style={{ fontWeight: 600, cursor: "pointer", textDecoration: "underline" }}>platform documentation</span> or contact your NYU Tandon IT coordinator.
            </div>
          </div>

          {/* Right column — stats + tips */}
          <div style={{ width: 280, display: "flex", flexDirection: "column", gap: 16, flexShrink: 0 }}>
            {/* Quick stats */}
            <div style={{ background: "#FFFFFF", border: "1px solid #E5E7EB", borderRadius: 12, overflow: "hidden" }}>
              <div style={{ padding: "14px 18px", borderBottom: "1px solid #F3F4F6", fontWeight: 700, fontSize: 14, color: "#111827" }}>Platform at a glance</div>
              <div style={{ padding: "4px 0" }}>
                {QUICK_STATS.map((stat, i) => (
                  <div key={i} style={{ padding: "12px 18px", borderBottom: i < QUICK_STATS.length-1 ? "1px solid #F9FAFB" : "none", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <div style={{ fontSize: 11, color: "#6B7280", marginBottom: 2 }}>{stat.label}</div>
                      <div style={{ fontSize: 8, color: "#9CA3AF" }}>{stat.sub}</div>
                    </div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: stat.color, fontFamily: "'DM Mono', monospace" }}>{stat.value}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Tips */}
            <div style={{ background: "#FFFFFF", border: "1px solid #E5E7EB", borderRadius: 12, padding: "18px" }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: "#111827", marginBottom: 14 }}>💡 Tips for better answers</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {[
                  { tip: "Upload documents early", detail: "Eggbert improves with more context — don't wait until mid-semester." },
                  { tip: "Use descriptive filenames", detail: "e.g. 'Lab 3 — Bridge Design' helps Eggbert categorize content accurately." },
                  { tip: "Check Query Review weekly", detail: "Even one correction per week dramatically improves answer quality over time." },
                  { tip: "Keep the syllabus updated", detail: "Re-upload the syllabus if dates, policies, or grading weights change." },
                ].map((item, i) => (
                  <div key={i} style={{ paddingBottom: i < 3 ? 12 : 0, borderBottom: i < 3 ? "1px solid #F9FAFB" : "none" }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "#111827", marginBottom: 3 }}>{item.tip}</div>
                    <div style={{ fontSize: 12, color: "#6B7280", lineHeight: 1.5 }}>{item.detail}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Student link card */}
            <div style={{ background: "#EDE9FE", border: "1px solid #DDD6FE", borderRadius: 12, padding: "18px" }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: "#57068C", marginBottom: 6 }}>Share with students</div>
              <div style={{ fontSize: 12, color: "#6D28D9", lineHeight: 1.6, marginBottom: 12 }}>
                Students sign in with their NYU credentials. No extra setup needed.
              </div>
              <div style={{ background: "#FFFFFF", border: "1px solid #DDD6FE", borderRadius: 8, padding: "8px 12px", fontSize: 12, color: "#374151", fontFamily: "'DM Mono', monospace", marginBottom: 10, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                eggbert.nyu.edu/eg1004
              </div>
              <button style={{ width: "100%", padding: "9px", borderRadius: 8, border: "none", background: "#57068C", color: "white", fontWeight: 600, fontSize: 13, cursor: "pointer" }}>
                Copy Link
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── 5: MOBILE CHAT VIEW ───────────────────────────────────────────────────────
function MobileChatPage() {
  const [messages, setMessages] = React.useState([]);
  const [input, setInput] = React.useState("");
  const [typing, setTyping] = React.useState(false);
  const [showKeyboard, setShowKeyboard] = React.useState(false);

  const MOBILE_SUGGESTED = [
    "Grading breakdown?",
    "Lab report format?",
    "Project deadline?",
    "Late policy?",
  ];

  const MOBILE_SAMPLE = {
    role: "assistant",
    text: "EG 1004 is graded across four areas: **Labs (40%)**, **Oral Presentation (20%)**, **Final Exam (20%)**, and **Team Design Project (20%)**.",
    sources: [{ id: "s1", label: "Course Syllabus", page: 3 }],
  };

  const send = (txt) => {
    const text = txt || input;
    if (!text.trim()) return;
    setMessages(m => [...m, { id: Date.now(), role: "user", text }]);
    setInput(""); setTyping(true); setShowKeyboard(false);
    setTimeout(() => {
      setTyping(false);
      setMessages(m => [...m, { id: Date.now()+1, ...MOBILE_SAMPLE }]);
    }, 1600);
  };

  const isEmpty = messages.length === 0;

  return (
    <div style={{ flex: 1, background: "#E8E3F0", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "40px 24px" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 24 }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: "#111827", letterSpacing: "-0.02em" }}>Mobile View</div>
          <div style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>Student experience on iPhone</div>
        </div>
        <IOSDevice showKeyboard={showKeyboard}>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", background: "#F9F7FC", height: "100%" }}>
            {/* Mobile header */}
            <div style={{ padding: "10px 16px 12px", background: "#FFFFFF", borderBottom: "1px solid #F3F4F6", display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 30, height: 30, borderRadius: "50% 50% 45% 45%", background: "#57068C", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <svg width="16" height="16" viewBox="0 0 22 22" fill="none">
                  <circle cx="8" cy="12" r="2" fill="white" opacity="0.9"/>
                  <circle cx="14" cy="12" r="2" fill="white" opacity="0.9"/>
                  <path d="M8 16.5c.8.8 2 1.3 3 1.3s2.2-.5 3-1.3" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
                  <path d="M11 4C7 4 4 7.5 4 11.5S7 19 11 19s7-3.5 7-7.5S15 4 11 4z" stroke="white" strokeWidth="1.4" fill="none"/>
                </svg>
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Eggbert</div>
                <div style={{ fontSize: 11, color: "#6B7280" }}>EG 1004 Assistant</div>
              </div>
              <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 4 }}>
                <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#22C55E" }}/>
                <span style={{ fontSize: 11, color: "#16A34A", fontWeight: 600 }}>Online</span>
              </div>
            </div>

            {/* Messages */}
            <div style={{ flex: 1, overflowY: "auto", padding: isEmpty ? 0 : "14px 12px", display: "flex", flexDirection: "column", gap: 14 }}>
              {isEmpty ? (
                <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "20px 16px", textAlign: "center" }}>
                  <div style={{ width: 52, height: 52, borderRadius: "50% 50% 45% 45%", background: "#57068C", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 12 }}>
                    <svg width="28" height="28" viewBox="0 0 22 22" fill="none">
                      <circle cx="8" cy="12" r="2" fill="white" opacity="0.9"/>
                      <circle cx="14" cy="12" r="2" fill="white" opacity="0.9"/>
                      <path d="M8 16.5c.8.8 2 1.3 3 1.3s2.2-.5 3-1.3" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
                      <path d="M11 4C7 4 4 7.5 4 11.5S7 19 11 19s7-3.5 7-7.5S15 4 11 4z" stroke="white" strokeWidth="1.4" fill="none"/>
                    </svg>
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: "#111827", marginBottom: 6 }}>Hi, I'm Eggbert!</div>
                  <div style={{ fontSize: 12, color: "#6B7280", lineHeight: 1.6, marginBottom: 16, maxWidth: 200 }}>Ask me anything about EG 1004 — labs, grading, deadlines.</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, width: "100%" }}>
                    {MOBILE_SUGGESTED.map(q => (
                      <button key={q} onClick={() => send(q)} style={{ padding: "9px 14px", borderRadius: 10, border: "1px solid #DDD6FE", background: "#FFFFFF", color: "#111827", fontSize: 12, cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}>{q}</button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {messages.map(msg => (
                    <div key={msg.id} style={{ display: "flex", flexDirection: "column", alignItems: msg.role === "user" ? "flex-end" : "flex-start", gap: 6 }}>
                      {msg.role === "user" ? (
                        <div style={{ maxWidth: "80%", padding: "9px 13px", borderRadius: "16px 16px 4px 16px", background: "#57068C", color: "white", fontSize: 13, lineHeight: 1.5 }}>{msg.text}</div>
                      ) : (
                        <div>
                          <div style={{ display: "flex", alignItems: "flex-start", gap: 7 }}>
                            <div style={{ width: 24, height: 24, borderRadius: "50% 50% 45% 45%", background: "#57068C", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 2 }}>
                              <svg width="13" height="13" viewBox="0 0 22 22" fill="none">
                                <circle cx="8" cy="12" r="2" fill="white" opacity="0.9"/>
                                <circle cx="14" cy="12" r="2" fill="white" opacity="0.9"/>
                                <path d="M8 16.5c.8.8 2 1.3 3 1.3s2.2-.5 3-1.3" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
                                <path d="M11 4C7 4 4 7.5 4 11.5S7 19 11 19s7-3.5 7-7.5S15 4 11 4z" stroke="white" strokeWidth="1.4" fill="none"/>
                              </svg>
                            </div>
                            <div style={{ maxWidth: "85%", padding: "10px 12px", borderRadius: "4px 14px 14px 14px", background: "#FFFFFF", border: "1px solid #F3F4F6", fontSize: 12, lineHeight: 1.6, color: "#111827" }}>
                              {msg.text.split(/(\*\*[^*]+\*\*)/).map((p, i) =>
                                p.startsWith("**") ? <strong key={i}>{p.slice(2,-2)}</strong> : p
                              )}
                              {msg.sources && (
                                <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 4 }}>
                                  {msg.sources.map(s => (
                                    <span key={s.id} style={{ fontSize: 10, background: "#EDE9FE", color: "#57068C", padding: "2px 7px", borderRadius: 10, fontWeight: 600 }}>{s.label} p.{s.page}</span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                          <div style={{ display: "flex", gap: 6, marginTop: 4, paddingLeft: 31 }}>
                            {["👍","👎"].map(e => (
                              <button key={e} style={{ background: "none", border: "1px solid #F3F4F6", borderRadius: 8, padding: "2px 7px", fontSize: 12, cursor: "pointer" }}>{e}</button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                  {typing && (
                    <div style={{ display: "flex", alignItems: "flex-start", gap: 7 }}>
                      <div style={{ width: 24, height: 24, borderRadius: "50%", background: "#57068C", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        <svg width="12" height="12" viewBox="0 0 22 22" fill="none"><circle cx="8" cy="12" r="2" fill="white" opacity="0.9"/><circle cx="14" cy="12" r="2" fill="white" opacity="0.9"/></svg>
                      </div>
                      <div style={{ padding: "10px 14px", borderRadius: "4px 14px 14px 14px", background: "#FFFFFF", border: "1px solid #F3F4F6", display: "flex", gap: 4 }}>
                        {[0,1,2].map(i => <div key={i} style={{ width: 5, height: 5, borderRadius: "50%", background: "#57068C", animation: "bounce 1.2s ease-in-out infinite", animationDelay: `${i*0.2}s` }}/>)}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Input */}
            <div style={{ padding: "8px 12px 10px", background: "#FFFFFF", borderTop: "1px solid #F3F4F6", display: "flex", gap: 8, alignItems: "center" }}>
              <input
                value={input} onChange={e => setInput(e.target.value)}
                onFocus={() => setShowKeyboard(true)}
                onBlur={() => setShowKeyboard(false)}
                onKeyDown={e => e.key === "Enter" && send()}
                placeholder="Ask Eggbert…"
                style={{ flex: 1, padding: "9px 13px", borderRadius: 20, border: "1.5px solid #DDD6FE", background: "#F9F7FC", fontSize: 13, outline: "none", fontFamily: "inherit", color: "#111827" }}
              />
              <button onClick={() => send()} style={{ width: 34, height: 34, borderRadius: "50%", border: "none", background: "#57068C", color: "white", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Icon name="send" size={14}/>
              </button>
            </div>
          </div>
        </IOSDevice>
      </div>
    </div>
  );
}

Object.assign(window, { QueryReviewPage, OnboardingPage, MobileChatPage });
