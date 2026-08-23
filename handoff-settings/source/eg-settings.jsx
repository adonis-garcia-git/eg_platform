
// EG Platform — Settings Page
// Exports: SettingsPage

function SettingsHeader({ title, subtitle, actions }) {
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

function SettingsCard({ title, description, danger, children }) {
  return (
    <div style={{ background: "#FFFFFF", border: `1px solid ${danger ? "#FCA5A5" : "#E5E7EB"}`, borderRadius: 12, overflow: "hidden", display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ padding: "16px 20px 12px", borderBottom: "1px solid #F3F4F6" }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: danger ? "#B91C1C" : "#111827", letterSpacing: "-0.01em" }}>{title}</div>
        {description && <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2, lineHeight: 1.45 }}>{description}</div>}
      </div>
      <div style={{ padding: "16px 20px", flex: 1 }}>{children}</div>
    </div>
  );
}

function FieldRow({ label, hint, children }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <label style={{ fontSize: 12, fontWeight: 700, color: "#374151", letterSpacing: "0.02em" }}>{label}</label>
      {children}
      {hint && <div style={{ fontSize: 11, color: "#9CA3AF" }}>{hint}</div>}
    </div>
  );
}

function ReadOnlyValue({ children }) {
  return <div style={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>{children}</div>;
}

function PillToggle({ value, onChange }) {
  return (
    <button
      onClick={() => onChange(!value)}
      style={{
        width: 38, height: 22, borderRadius: 999, border: "none",
        background: value ? "#57068C" : "#D1D5DB",
        position: "relative", cursor: "pointer", padding: 0, transition: "background 0.15s"
      }}>
      <div style={{
        position: "absolute", top: 2, left: value ? 18 : 2,
        width: 18, height: 18, borderRadius: "50%", background: "#FFFFFF",
        transition: "left 0.15s", boxShadow: "0 1px 2px rgba(0,0,0,0.2)"
      }}/>
    </button>
  );
}

function Slider({ value, min, max, step, onChange }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        style={{
          width: "100%", height: 4, WebkitAppearance: "none", appearance: "none",
          background: `linear-gradient(to right, #57068C 0%, #57068C ${pct}%, #E5E7EB ${pct}%, #E5E7EB 100%)`,
          borderRadius: 999, outline: "none", cursor: "pointer"
        }}
      />
      <style>{`
        input[type=range]::-webkit-slider-thumb {
          -webkit-appearance: none; appearance: none;
          width: 16px; height: 16px; border-radius: 50%;
          background: #FFFFFF; border: 2px solid #57068C; cursor: pointer;
          box-shadow: 0 1px 3px rgba(0,0,0,0.15);
        }
        input[type=range]::-moz-range-thumb {
          width: 16px; height: 16px; border-radius: 50%;
          background: #FFFFFF; border: 2px solid #57068C; cursor: pointer;
        }
      `}</style>
    </div>
  );
}

function TextInput({ value, onChange, placeholder, mono, type = "text", style }) {
  return (
    <input
      type={type} value={value}
      onChange={(e) => onChange(type === "number" ? parseInt(e.target.value, 10) || 0 : e.target.value)}
      placeholder={placeholder}
      style={{
        padding: "8px 12px", border: "1.5px solid #E5E7EB", borderRadius: 8,
        fontSize: 14, fontFamily: mono ? "'DM Mono', monospace" : "inherit",
        outline: "none", background: "#FFFFFF", color: "#111827",
        width: "100%", boxSizing: "border-box", ...style
      }}
      onFocus={(e) => e.target.style.borderColor = "#57068C"}
      onBlur={(e) => e.target.style.borderColor = "#E5E7EB"}
    />
  );
}

function Textarea({ value, onChange, rows = 8, mono }) {
  return (
    <textarea
      value={value} onChange={(e) => onChange(e.target.value)} rows={rows}
      style={{
        padding: "10px 14px", border: "1.5px solid #E5E7EB", borderRadius: 8,
        fontSize: 13, fontFamily: mono ? "'DM Mono', monospace" : "inherit",
        outline: "none", background: "#FFFFFF", color: "#111827",
        width: "100%", boxSizing: "border-box", resize: "vertical", lineHeight: 1.55
      }}
      onFocus={(e) => e.target.style.borderColor = "#57068C"}
      onBlur={(e) => e.target.style.borderColor = "#E5E7EB"}
    />
  );
}

function Btn({ children, onClick, variant = "primary", small, disabled }) {
  const variants = {
    primary:   { bg: "#57068C", fg: "#FFFFFF", border: "none" },
    secondary: { bg: "#FFFFFF", fg: "#374151", border: "1px solid #E5E7EB" },
    danger:    { bg: "#FFFFFF", fg: "#B91C1C", border: "1px solid #FCA5A5" },
    dangerSolid: { bg: "#DC2626", fg: "#FFFFFF", border: "none" },
  };
  const v = variants[variant];
  return (
    <button
      onClick={onClick} disabled={disabled}
      style={{
        background: v.bg, color: v.fg, border: v.border,
        borderRadius: 8, padding: small ? "6px 12px" : "9px 16px",
        fontSize: small ? 12 : 13, fontWeight: 700, cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1, fontFamily: "inherit", whiteSpace: "nowrap"
      }}>
      {children}
    </button>
  );
}

function DangerRow({ title, description, status, button }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, padding: "14px 16px", border: "1px solid #E5E7EB", borderRadius: 10 }}>
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>{title}</div>
        <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>{description}</div>
        {status && <div style={{ marginTop: 6, fontSize: 11, color: status.color, fontWeight: 600 }}>{status.text}</div>}
      </div>
      {button}
    </div>
  );
}

function SettingsPage() {
  // ── Course info (read-only) ────────────────────────────────────────────────
  const course = {
    name: "Introduction to Engineering & Design",
    code: "EG 1004",
    semester: "Spring 2026",
    activeStudents: 412,
    docsIndexed: 12,
    chunks: 312,
  };

  // ── Editable settings ──────────────────────────────────────────────────────
  const [systemPrompt, setSystemPrompt] = React.useState(
    "You are Eggbert, a helpful and concise assistant for NYU Tandon's EG 1004 (Introduction to Engineering & Design). Answer questions strictly using the provided course materials. Always cite the document and page when possible. If the answer isn't in the retrieved context, say you don't know and suggest where the student should look."
  );
  const [topK, setTopK] = React.useState(8);
  const [similarityThreshold, setSimilarityThreshold] = React.useState(0.40);
  const [mqExpansions, setMqExpansions] = React.useState(3);
  const [llmRerank, setLlmRerank] = React.useState(true);
  const [semanticCache, setSemanticCache] = React.useState(true);
  const [maxQueriesPerDay, setMaxQueriesPerDay] = React.useState(50);
  const [maxQueriesPerMin, setMaxQueriesPerMin] = React.useState(5);
  const [answerModel, setAnswerModel] = React.useState("claude-sonnet-4-6");
  const [rerankModel, setRerankModel] = React.useState("");
  const [fallbackBehavior, setFallbackBehavior] = React.useState("eggbert");
  const [followUpEnabled, setFollowUpEnabled] = React.useState(true);
  const [profanityFilter, setProfanityFilter] = React.useState(true);
  const [requireFeedback, setRequireFeedback] = React.useState(false);
  const [logRetentionDays, setLogRetentionDays] = React.useState(90);
  const [semester, setSemester] = React.useState("Spring 2026");
  // Rate Limiting extras
  const [hardCapEnabled, setHardCapEnabled] = React.useState(true);
  // Models extras
  const [temperature, setTemperature] = React.useState(0.20);
  const [maxOutputTokens, setMaxOutputTokens] = React.useState(800);
  const [streaming, setStreaming] = React.useState(true);

  const [saved, setSaved] = React.useState(false);

  const onSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <>
      <SettingsHeader
        title="Settings"
        subtitle={`Configure ${course.name} (${course.code})`}
        actions={
          <Btn onClick={onSave} variant={saved ? "secondary" : "primary"}>
            {saved ? "✓ Saved" : "Save Settings"}
          </Btn>
        }
      />

      <div style={{ padding: "24px 32px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, width: "100%", boxSizing: "border-box", alignItems: "stretch" }}>

        {/* Course Info — full width */}
        <div style={{ gridColumn: "1 / -1" }}>
        <SettingsCard title="Course Info" description="Read-only course details">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 16 }}>
            <FieldRow label="Name"><ReadOnlyValue>{course.name}</ReadOnlyValue></FieldRow>
            <FieldRow label="Code"><ReadOnlyValue>{course.code}</ReadOnlyValue></FieldRow>
            <FieldRow label="Semester"><TextInput value={semester} onChange={setSemester} placeholder="Spring 2026"/></FieldRow>
            <FieldRow label="Active students"><ReadOnlyValue style={{ fontFamily: "'DM Mono', monospace" }}>{course.activeStudents}</ReadOnlyValue></FieldRow>
            <FieldRow label="Documents indexed"><ReadOnlyValue>{course.docsIndexed}</ReadOnlyValue></FieldRow>
            <FieldRow label="Chunks in vector store"><ReadOnlyValue>{course.chunks}</ReadOnlyValue></FieldRow>
          </div>
        </SettingsCard>
        </div>

        {/* System Prompt — full width */}
        <div style={{ gridColumn: "1 / -1" }}>
        <SettingsCard title="System Prompt" description="The base instructions sent to the LLM with every query">
          <Textarea value={systemPrompt} onChange={setSystemPrompt} rows={8} mono/>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: 11, color: "#9CA3AF" }}>
            <span>{systemPrompt.length.toLocaleString()} characters · {systemPrompt.split(/\s+/).filter(Boolean).length} words</span>
            <span style={{ color: "#57068C", cursor: "pointer", fontWeight: 600 }}>Restore default →</span>
          </div>
        </SettingsCard>
        </div>

        {/* RAG Configuration — left column, spans 2 rows visually paired with Models + Rate Limiting */}
        <SettingsCard title="RAG Configuration" description="Tuning parameters for retrieval-augmented generation">
          <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <label style={{ fontSize: 12, fontWeight: 700, color: "#374151" }}>Top K (chunks retrieved)</label>
                <span style={{ fontSize: 13, fontFamily: "'DM Mono', monospace", color: "#57068C", fontWeight: 700 }}>{topK}</span>
              </div>
              <Slider value={topK} min={1} max={20} step={1} onChange={setTopK}/>
              <div style={{ fontSize: 11, color: "#9CA3AF", marginTop: 4 }}>Higher = more context but slower & more $.  Default: 8</div>
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <label style={{ fontSize: 12, fontWeight: 700, color: "#374151" }}>Similarity threshold</label>
                <span style={{ fontSize: 13, fontFamily: "'DM Mono', monospace", color: "#57068C", fontWeight: 700 }}>{similarityThreshold.toFixed(2)}</span>
              </div>
              <Slider value={similarityThreshold} min={0} max={1} step={0.01} onChange={setSimilarityThreshold}/>
              <div style={{ fontSize: 11, color: "#9CA3AF", marginTop: 4 }}>Below this score, chunks are dropped. Lower = more lenient retrieval.</div>
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <label style={{ fontSize: 12, fontWeight: 700, color: "#374151" }}>Multi-query expansions</label>
                <span style={{ fontSize: 13, fontFamily: "'DM Mono', monospace", color: "#57068C", fontWeight: 700 }}>{mqExpansions}</span>
              </div>
              <Slider value={mqExpansions} min={1} max={8} step={1} onChange={setMqExpansions}/>
              <div style={{ fontSize: 11, color: "#9CA3AF", marginTop: 4 }}>How many paraphrased queries Haiku generates before retrieval.</div>
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", background: "#F9F7FC", borderRadius: 8 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>LLM rerank</div>
                <div style={{ fontSize: 12, color: "#6B7280" }}>Use Haiku to rerank top-K candidates for relevance.</div>
              </div>
              <PillToggle value={llmRerank} onChange={setLlmRerank}/>
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", background: "#F9F7FC", borderRadius: 8 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Semantic answer cache</div>
                <div style={{ fontSize: 12, color: "#6B7280" }}>Cache similar questions for 24h. Saves cost and latency.</div>
              </div>
              <PillToggle value={semanticCache} onChange={setSemanticCache}/>
            </div>
          </div>
        </SettingsCard>

        {/* Models — right column */}
        <SettingsCard title="Models" description="Override the default Anthropic model IDs used for this course. Leave blank to use platform defaults.">
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <FieldRow label="Answer model" hint="default: claude-sonnet-4-6">
              <TextInput value={answerModel} onChange={setAnswerModel} mono placeholder="claude-sonnet-4-6"/>
            </FieldRow>
            <FieldRow label="Rerank / expansion model" hint="default: claude-haiku-4-5-20251001">
              <TextInput value={rerankModel} onChange={setRerankModel} mono placeholder="claude-haiku-4-5-20251001"/>
            </FieldRow>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <FieldRow label="Temperature" hint="Lower = more deterministic">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <input type="range" min={0} max={1} step={0.05} value={temperature}
                    onChange={(e) => setTemperature(parseFloat(e.target.value))}
                    style={{ flex: 1, accentColor: "#57068C" }}/>
                  <span style={{ fontSize: 13, fontFamily: "'DM Mono', monospace", color: "#57068C", fontWeight: 700, minWidth: 36, textAlign: "right" }}>{temperature.toFixed(2)}</span>
                </div>
              </FieldRow>
              <FieldRow label="Max output tokens" hint="Cap on answer length">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <TextInput value={maxOutputTokens} onChange={setMaxOutputTokens} type="number" mono style={{ width: 100 }}/>
                  <span style={{ fontSize: 13, color: "#6B7280" }}>tokens</span>
                </div>
              </FieldRow>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", background: "#F9F7FC", borderRadius: 8 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Stream responses</div>
                <div style={{ fontSize: 12, color: "#6B7280" }}>Show tokens as they generate. Faster perceived latency.</div>
              </div>
              <PillToggle value={streaming} onChange={setStreaming}/>
            </div>
            <div style={{ padding: "10px 14px", background: "#F9F7FC", borderRadius: 8, fontSize: 12, color: "#6B7280" }}>
              <span style={{ fontWeight: 700, color: "#374151" }}>Embedding model (read-only):</span> <span style={{ fontFamily: "'DM Mono', monospace", color: "#111827" }}>qwen3-embedding-8b @ 1536d</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 14px", background: "#FEF3C7", border: "1px solid #FCD34D", borderRadius: 8 }}>
              <div style={{ fontSize: 12, color: "#92400E", lineHeight: 1.5 }}>
                If a model retires, the platform automatically falls back to a previous Claude version.
              </div>
              <button onClick={() => window.__setPage && window.__setPage("health")}
                style={{ background: "#FFFFFF", color: "#92400E", border: "1px solid #FCD34D", borderRadius: 6, padding: "6px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 4 }}>
                System Health →
              </button>
            </div>
          </div>
        </SettingsCard>

        {/* Rate Limiting & Abuse — left column */}
        <SettingsCard title="Rate Limiting & Abuse" description="Protect the API budget from runaway usage">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <FieldRow label="Per student / day" hint="Resets at midnight ET">
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <TextInput value={maxQueriesPerDay} onChange={setMaxQueriesPerDay} type="number" mono style={{ width: 100 }}/>
                <span style={{ fontSize: 13, color: "#6B7280" }}>queries</span>
              </div>
            </FieldRow>
            <FieldRow label="Per student / minute" hint="Burst limit, prevents scripted abuse">
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <TextInput value={maxQueriesPerMin} onChange={setMaxQueriesPerMin} type="number" mono style={{ width: 100 }}/>
                <span style={{ fontSize: 13, color: "#6B7280" }}>queries</span>
              </div>
            </FieldRow>
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", background: "#F9F7FC", borderRadius: 8, marginTop: 16 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Profanity & abuse filter</div>
              <div style={{ fontSize: 12, color: "#6B7280" }}>Flags inappropriate content for admin review.</div>
            </div>
            <PillToggle value={profanityFilter} onChange={setProfanityFilter}/>
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", background: "#F9F7FC", borderRadius: 8, marginTop: 10 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Hard course-wide cap</div>
              <div style={{ fontSize: 12, color: "#6B7280" }}>Pause Eggbert if monthly API spend exceeds budget.</div>
            </div>
            <PillToggle value={hardCapEnabled} onChange={setHardCapEnabled}/>
          </div>
        </SettingsCard>

        {/* Chat Behavior — right column */}
        <SettingsCard title="Chat Behavior" description="How Eggbert responds to students">
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <FieldRow label="Fallback behavior" hint="What Eggbert does when no relevant chunk is found">
              <div style={{ display: "flex", gap: 6, background: "#F3F4F6", borderRadius: 8, padding: 4 }}>
                {[
                  { id: "eggbert", label: "Friendly fallback" },
                  { id: "strict",  label: "Strict — refuse" },
                  { id: "general", label: "Allow general knowledge" },
                ].map(opt => (
                  <button key={opt.id} onClick={() => setFallbackBehavior(opt.id)}
                    style={{
                      flex: 1, padding: "7px 10px", borderRadius: 6, border: "none",
                      fontSize: 12, fontWeight: 700, cursor: "pointer",
                      background: fallbackBehavior === opt.id ? "#FFFFFF" : "transparent",
                      color: fallbackBehavior === opt.id ? "#57068C" : "#6B7280",
                      boxShadow: fallbackBehavior === opt.id ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
                      fontFamily: "inherit"
                    }}>{opt.label}</button>
                ))}
              </div>
            </FieldRow>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", background: "#F9F7FC", borderRadius: 8 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Suggest follow-up questions</div>
                <div style={{ fontSize: 12, color: "#6B7280" }}>Show 2–3 related questions after each answer.</div>
              </div>
              <PillToggle value={followUpEnabled} onChange={setFollowUpEnabled}/>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", background: "#F9F7FC", borderRadius: 8 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Require feedback before next question</div>
                <div style={{ fontSize: 12, color: "#6B7280" }}>Forces 👍/👎 prompt — boosts data quality but adds friction.</div>
              </div>
              <PillToggle value={requireFeedback} onChange={setRequireFeedback}/>
            </div>
          </div>
        </SettingsCard>

        {/* Save bar — full width */}
        <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end", gap: 8, padding: "8px 0" }}>
          <Btn variant="secondary">Discard changes</Btn>
          <Btn onClick={onSave}>{saved ? "✓ Saved" : "Save Settings"}</Btn>
        </div>

        {/* Danger Zone — full width */}
        <div style={{ gridColumn: "1 / -1" }}>
        <SettingsCard title="Danger Zone" description="Irreversible actions that affect production data" danger>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <DangerRow
              title="Clear semantic cache"
              description="Removes all cached responses. New queries will hit the LLM."
              button={<Btn variant="danger" small>Clear cache</Btn>}
            />
            <DangerRow
              title="Re-embed all documents"
              description="Reprocesses every document with fresh embeddings. Takes several minutes."
              button={<Btn variant="danger" small>Re-embed</Btn>}
            />
            <DangerRow
              title="Reset analytics"
              description="Clears all query logs, feedback, and clustering data. Aggregate counts reset to zero."
              button={<Btn variant="danger" small>Reset analytics</Btn>}
            />
            <DangerRow
              title="Archive course"
              description="Disables student chat and makes the course read-only. Documents and analytics are preserved."
              button={<Btn variant="danger" small>Archive</Btn>}
            />
            <DangerRow
              title="Delete course"
              description="Permanently deletes everything: documents, chunks, conversations, feedback, analytics."
              status={{ text: "Disabled — course is currently active", color: "#9CA3AF" }}
              button={<Btn variant="danger" small disabled>Delete course</Btn>}
            />
          </div>
        </SettingsCard>
        </div>

      </div>
    </>
  );
}

Object.assign(window, { SettingsPage });
