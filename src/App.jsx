import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRightLeft,
  Wallet,
  Calculator,
  CalendarClock,
  CircleDollarSign,
  ShieldCheck,
  TrendingDown,
} from "lucide-react";

const MARKET_RATES = {
  primeBase: 5.5,
  fixedUnlinked: 4.7,
  fixedLinked: 3.4,
  variableUnlinked: 4.4,
  variableLinked: 3.1,
};

const TRACK_TYPES = [
  { value: "prime", label: "פריים" },
  { value: "fixed_unlinked", label: "קבועה לא צמודה" },
  { value: "fixed_linked", label: "קבועה צמודה" },
  { value: "variable_unlinked", label: "משתנה לא צמודה" },
  { value: "variable_linked", label: "משתנה צמודה" },
];

const RISK_OPTIONS = [
  { value: "low", label: "שמרני" },
  { value: "medium", label: "מאוזן" },
  { value: "high", label: "גמיש" },
];

const GOAL_OPTIONS = [
  { value: "monthly", label: "להקטין החזר חודשי" },
  { value: "total", label: "לחסוך בעלות כוללת" },
  { value: "balanced", label: "פתרון מאוזן" },
];

function fmtCurrency(n) {
  return new Intl.NumberFormat("he-IL", {
    style: "currency",
    currency: "ILS",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(n) ? n : 0);
}

function fmtPercent(n) {
  return `${Number(n || 0).toFixed(2)}%`;
}

function payment(principal, annualRate, years) {
  const p = Number(principal) || 0;
  const r = (Number(annualRate) || 0) / 100 / 12;
  const n = (Number(years) || 0) * 12;
  if (!p || !n) return 0;
  if (r === 0) return p / n;
  return (p * r) / (1 - Math.pow(1 + r, -n));
}

function totalRepayment(principal, annualRate, years) {
  return payment(principal, annualRate, years) * years * 12;
}

function marketRateFor(type) {
  return MARKET_RATES[type] ?? 4.5;
}

function classifyTrack(type) {
  const isPrime = type === "prime";
  const isFixed = type === "fixed_unlinked" || type === "fixed_linked";
  const isVariable = !isFixed;
  const isIndexed = type === "fixed_linked" || type === "variable_linked";
  return { isPrime, isFixed, isVariable, isIndexed };
}

function currentTrackMonthly(track) {
  return Number(track.currentMonthly) > 0
    ? Number(track.currentMonthly)
    : payment(track.balance, track.rate, track.yearsLeft);
}

function currentTrackTotal(track) {
  return (
    totalRepayment(track.balance, track.rate, track.yearsLeft) +
    (Number(track.exitFee) || 0)
  );
}

function chooseAlternativeType(goal, riskLevel, currentType) {
  if (goal === "monthly") {
    if (riskLevel === "low") return "fixed_unlinked";
    if (riskLevel === "medium")
      return currentType === "prime" ? "variable_unlinked" : currentType;
    return currentType === "fixed_unlinked" ? "variable_unlinked" : currentType;
  }

  if (goal === "total") {
    if (currentType === "variable_linked") return "fixed_unlinked";
    if (currentType === "fixed_linked") return "fixed_unlinked";
    return riskLevel === "high" ? "prime" : "fixed_unlinked";
  }

  if (riskLevel === "low") return "fixed_unlinked";
  if (riskLevel === "high")
    return currentType === "fixed_linked" ? "variable_unlinked" : currentType;
  if (currentType === "variable_linked") return "variable_unlinked";
  return currentType;
}

function buildAlternative(track, preferences) {
  const altType = chooseAlternativeType(
    preferences.goal,
    preferences.riskLevel,
    track.type,
  );
  const baseRate = marketRateFor(altType);

  let years = Number(track.yearsLeft) || 0;
  if (preferences.goal === "monthly") years = Math.min(years + 5, 30);
  if (preferences.goal === "total") years = Math.max(5, years - 3);
  if (preferences.goal === "balanced") years = years;

  let rateAdjust = 0;
  if (
    preferences.riskLevel === "low" &&
    (altType === "fixed_unlinked" || altType === "fixed_linked")
  )
    rateAdjust += 0.15;
  if (
    preferences.riskLevel === "high" &&
    (altType === "prime" || altType === "variable_unlinked")
  )
    rateAdjust -= 0.1;
  if (
    track.nextChangeYears > 0 &&
    track.nextChangeYears <= 1 &&
    preferences.goal !== "monthly"
  )
    rateAdjust -= 0.1;

  const rate = Math.max(0, baseRate + rateAdjust);
  const monthly = payment(track.balance, rate, years);
  const total =
    totalRepayment(track.balance, rate, years) + (Number(track.exitFee) || 0);

  return {
    ...track,
    altType,
    altRate: rate,
    altYears: years,
    altMonthly: monthly,
    altTotal: total,
    monthlySaving: currentTrackMonthly(track) - monthly,
    totalSaving: currentTrackTotal(track) - total,
  };
}

function aggregateRisk(tracks) {
  const totalBalance = tracks.reduce((s, t) => s + (Number(t.balance) || 0), 0);
  if (!totalBalance) {
    return {
      fixedShare: 0,
      variableShare: 0,
      indexedShare: 0,
      primeShare: 0,
    };
  }

  let fixed = 0;
  let variable = 0;
  let indexed = 0;
  let prime = 0;

  for (const track of tracks) {
    const amount = Number(track.balance) || 0;
    const flags = classifyTrack(track.type);
    if (flags.isFixed) fixed += amount;
    if (flags.isVariable) variable += amount;
    if (flags.isIndexed) indexed += amount;
    if (flags.isPrime) prime += amount;
  }

  return {
    fixedShare: (fixed / totalBalance) * 100,
    variableShare: (variable / totalBalance) * 100,
    indexedShare: (indexed / totalBalance) * 100,
    primeShare: (prime / totalBalance) * 100,
  };
}

function trackLabel(type) {
  return TRACK_TYPES.find((t) => t.value === type)?.label || type;
}

function RiskPill({ value }) {
  let cls = "pill ok";
  if (value === "בינוני") cls = "pill warn";
  if (value === "גבוה") cls = "pill bad";
  return <span className={cls}>{value}</span>;
}

function Field({ label, value, onChange, type = "number", placeholder = "" }) {
  return (
    <div className="field">
      <label>{label}</label>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function SelectField({ label, value, onChange, options }) {
  return (
    <div className="field">
      <label>{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function Metric({ icon, label, value, sub }) {
  return (
    <div className="metric">
      <div className="metric-top">
        <span>{label}</span>
        {icon}
      </div>
      <div className="metric-value">{value}</div>
      {sub ? <div className="metric-sub">{sub}</div> : null}
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState("input");
  const [client, setClient] = useState({
    clientName: "",
    monthlyIncome: 24000,
    targetPayment: 7000,
    riskLevel: "medium",
    goal: "balanced",
  });

  const [tracks, setTracks] = useState([
    {
      id: crypto.randomUUID(),
      type: "prime",
      balance: 420000,
      rate: 5.9,
      yearsLeft: 22,
      exitFee: 0,
      nextChangeYears: 0,
      currentMonthly: "",
    },
    {
      id: crypto.randomUUID(),
      type: "fixed_unlinked",
      balance: 510000,
      rate: 5.2,
      yearsLeft: 18,
      exitFee: 28000,
      nextChangeYears: 0,
      currentMonthly: "",
    },
    {
      id: crypto.randomUUID(),
      type: "variable_linked",
      balance: 260000,
      rate: 3.4,
      yearsLeft: 20,
      exitFee: 3000,
      nextChangeYears: 1,
      currentMonthly: "",
    },
  ]);

  const computedCurrent = useMemo(() => {
    return tracks.map((t) => ({
      ...t,
      computedMonthly: currentTrackMonthly(t),
      computedTotal: currentTrackTotal(t),
    }));
  }, [tracks]);

  const alternativeTracks = useMemo(() => {
    return computedCurrent.map((t) => buildAlternative(t, client));
  }, [computedCurrent, client]);

  const currentSummary = useMemo(() => {
    const totalBalance = computedCurrent.reduce(
      (s, t) => s + (Number(t.balance) || 0),
      0,
    );
    const totalMonthly = computedCurrent.reduce(
      (s, t) => s + t.computedMonthly,
      0,
    );
    const totalCost = computedCurrent.reduce((s, t) => s + t.computedTotal, 0);
    return { totalBalance, totalMonthly, totalCost };
  }, [computedCurrent]);

  const alternativeSummary = useMemo(() => {
    const totalMonthly = alternativeTracks.reduce(
      (s, t) => s + t.altMonthly,
      0,
    );
    const totalCost = alternativeTracks.reduce((s, t) => s + t.altTotal, 0);
    return { totalMonthly, totalCost };
  }, [alternativeTracks]);

  const savings = useMemo(
    () => ({
      monthly: currentSummary.totalMonthly - alternativeSummary.totalMonthly,
      total: currentSummary.totalCost - alternativeSummary.totalCost,
    }),
    [currentSummary, alternativeSummary],
  );

  const currentRiskMix = useMemo(
    () => aggregateRisk(computedCurrent),
    [computedCurrent],
  );
  const altRiskMix = useMemo(
    () =>
      aggregateRisk(alternativeTracks.map((t) => ({ ...t, type: t.altType }))),
    [alternativeTracks],
  );

  const ptiCurrent = useMemo(
    () =>
      client.monthlyIncome
        ? (currentSummary.totalMonthly / client.monthlyIncome) * 100
        : 0,
    [client.monthlyIncome, currentSummary.totalMonthly],
  );
  const ptiAlt = useMemo(
    () =>
      client.monthlyIncome
        ? (alternativeSummary.totalMonthly / client.monthlyIncome) * 100
        : 0,
    [client.monthlyIncome, alternativeSummary.totalMonthly],
  );

  const recommendationText = useMemo(() => {
    const lines = [];

    if (savings.monthly > 0)
      lines.push(
        `החלופה המוצעת עשויה להקטין את ההחזר החודשי בכ-${fmtCurrency(savings.monthly)}.`,
      );
    if (savings.total > 0)
      lines.push(
        `בסך הכול, ההערכה היא לחיסכון של כ-${fmtCurrency(savings.total)} לאורך חיי ההלוואה.`,
      );
    if (currentRiskMix.indexedShare > altRiskMix.indexedShare)
      lines.push("החלופה מפחיתה חשיפה למסלולים צמודי מדד.");
    if (
      currentRiskMix.variableShare > 66.67 &&
      altRiskMix.variableShare <= 66.67
    )
      lines.push("החלופה מאזנת טוב יותר את רכיב הריבית המשתנה.");
    if (ptiAlt < ptiCurrent)
      lines.push("יחס ההחזר מההכנסה משתפר ביחס למצב הקיים.");
    if (savings.monthly <= 0 && savings.total <= 0)
      lines.push(
        "כרגע לא זוהתה חלופה מובהקת שחוסכת גם בהחזר וגם בעלות הכוללת. כדאי לבדוק מחדש מול הצעות בנקים בפועל.",
      );

    return lines;
  }, [savings, currentRiskMix, altRiskMix, ptiAlt, ptiCurrent]);

  const warnings = useMemo(() => {
    const list = [];
    if (currentRiskMix.variableShare > 66.67)
      list.push("בתמהיל הקיים רכיב הריבית המשתנה גבוה משני שלישים.");
    if (currentRiskMix.fixedShare < 33.33)
      list.push("בתמהיל הקיים רכיב הריבית הקבועה נמוך משליש.");
    if (ptiCurrent > 40) list.push("יחס ההחזר הקיים גבוה מ-40% מההכנסה.");
    if (
      computedCurrent.some(
        (t) => t.nextChangeYears > 0 && t.nextChangeYears <= 1,
      )
    )
      list.push("יש מסלול עם תחנת שינוי קרובה, וזה זמן טוב לבדוק מחזור.");
    if (
      computedCurrent.reduce((s, t) => s + (Number(t.exitFee) || 0), 0) > 50000
    )
      list.push(
        "סך קנסות היציאה גבוה יחסית, ולכן צריך לבדוק אם המחזור עדיין כדאי.",
      );
    return list;
  }, [currentRiskMix, ptiCurrent, computedCurrent]);

  const updateClient = (key, value) => {
    setClient((prev) => ({ ...prev, [key]: value }));
  };

  const updateTrack = (id, key, value) => {
    setTracks((prev) =>
      prev.map((track) =>
        track.id === id ? { ...track, [key]: value } : track,
      ),
    );
  };

  const addTrack = () => {
    setTracks((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        type: "fixed_unlinked",
        balance: 0,
        rate: 4.7,
        yearsLeft: 20,
        exitFee: 0,
        nextChangeYears: 0,
        currentMonthly: "",
      },
    ]);
  };

  const removeTrack = (id) => {
    setTracks((prev) => prev.filter((track) => track.id !== id));
  };

  const riskLabelCurrent =
    ptiCurrent <= 30 ? "נמוך" : ptiCurrent <= 40 ? "בינוני" : "גבוה";
  const riskLabelAlternative =
    ptiAlt <= 30 ? "נמוך" : ptiAlt <= 40 ? "בינוני" : "גבוה";

  return (
    <div dir="rtl" className="app-shell">
      <style>{styles}</style>
      <div className="container">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          className="hero card"
        >
          <div className="hero-icon">
            <ArrowRightLeft size={24} />
          </div>
          <div>
            <h1>בודק מחזור משכנתא</h1>
            <p>
              הזנת נתוני דוח סילוק, ניתוח התמהיל הקיים, והשוואת חלופה אפשרית לפי
              סביבת ריבית שוק.
            </p>
          </div>
        </motion.div>

        <div className="tabs card compact">
          <button
            className={tab === "input" ? "active" : ""}
            onClick={() => setTab("input")}
          >
            קליטת דוח סילוק
          </button>
          <button
            className={tab === "analysis" ? "active" : ""}
            onClick={() => setTab("analysis")}
          >
            ניתוח מצב קיים
          </button>
          <button
            className={tab === "alternatives" ? "active" : ""}
            onClick={() => setTab("alternatives")}
          >
            חלופות למחזור
          </button>
          <button
            className={tab === "summary" ? "active" : ""}
            onClick={() => setTab("summary")}
          >
            המלצה מסכמת
          </button>
        </div>

        {tab === "input" && (
          <>
            <div className="grid-two">
              <div className="card">
                <h2>פרטי לקוח</h2>
                <div className="form-grid">
                  <Field
                    label="שם לקוח"
                    type="text"
                    value={client.clientName}
                    onChange={(v) => updateClient("clientName", v)}
                    placeholder="שם מלא"
                  />
                  <Field
                    label="הכנסה חודשית נטו"
                    value={client.monthlyIncome}
                    onChange={(v) =>
                      updateClient("monthlyIncome", Number(v) || 0)
                    }
                  />
                  <Field
                    label="יעד החזר רצוי"
                    value={client.targetPayment}
                    onChange={(v) =>
                      updateClient("targetPayment", Number(v) || 0)
                    }
                  />
                  <SelectField
                    label="רמת סיכון רצויה"
                    value={client.riskLevel}
                    onChange={(v) => updateClient("riskLevel", v)}
                    options={RISK_OPTIONS}
                  />
                  <SelectField
                    label="מטרת המחזור"
                    value={client.goal}
                    onChange={(v) => updateClient("goal", v)}
                    options={GOAL_OPTIONS}
                  />
                </div>
              </div>

              <div className="card">
                <h2>סיכום מהיר</h2>
                <div className="metrics-grid">
                  <Metric
                    icon={<Wallet size={16} />}
                    label="יתרה כוללת"
                    value={fmtCurrency(currentSummary.totalBalance)}
                  />
                  <Metric
                    icon={<Calculator size={16} />}
                    label="החזר חודשי נוכחי"
                    value={fmtCurrency(currentSummary.totalMonthly)}
                  />
                  <Metric
                    icon={<CircleDollarSign size={16} />}
                    label="עלות עתידית משוערת"
                    value={fmtCurrency(currentSummary.totalCost)}
                  />
                  <Metric
                    icon={<ShieldCheck size={16} />}
                    label="יחס החזר נוכחי"
                    value={fmtPercent(ptiCurrent)}
                    sub={riskLabelCurrent}
                  />
                </div>
              </div>
            </div>

            <div className="card">
              <div className="row between middle mb16">
                <h2>מסלולים מתוך דוח סילוק</h2>
                <button className="primary-btn" onClick={addTrack}>
                  הוסף מסלול
                </button>
              </div>

              <div className="tracks-wrap">
                {tracks.map((track, index) => (
                  <div key={track.id} className="track-card">
                    <div className="row between middle mb12">
                      <h3>מסלול {index + 1}</h3>
                      {tracks.length > 1 ? (
                        <button
                          className="ghost-btn"
                          onClick={() => removeTrack(track.id)}
                        >
                          מחק
                        </button>
                      ) : null}
                    </div>

                    <div className="form-grid track-grid">
                      <SelectField
                        label="סוג מסלול"
                        value={track.type}
                        onChange={(v) => updateTrack(track.id, "type", v)}
                        options={TRACK_TYPES}
                      />
                      <Field
                        label="יתרה לסילוק"
                        value={track.balance}
                        onChange={(v) =>
                          updateTrack(track.id, "balance", Number(v) || 0)
                        }
                      />
                      <Field
                        label="ריבית נוכחית"
                        value={track.rate}
                        onChange={(v) =>
                          updateTrack(track.id, "rate", Number(v) || 0)
                        }
                      />
                      <Field
                        label="שנים שנותרו"
                        value={track.yearsLeft}
                        onChange={(v) =>
                          updateTrack(track.id, "yearsLeft", Number(v) || 0)
                        }
                      />
                      <Field
                        label="קנס יציאה"
                        value={track.exitFee}
                        onChange={(v) =>
                          updateTrack(track.id, "exitFee", Number(v) || 0)
                        }
                      />
                      <Field
                        label="תחנת שינוי בעוד כמה שנים"
                        value={track.nextChangeYears}
                        onChange={(v) =>
                          updateTrack(
                            track.id,
                            "nextChangeYears",
                            Number(v) || 0,
                          )
                        }
                      />
                      <Field
                        label="החזר חודשי משולם כיום"
                        value={track.currentMonthly || ""}
                        placeholder={`הערכה: ${fmtCurrency(payment(track.balance, track.rate, track.yearsLeft))}`}
                        onChange={(v) =>
                          updateTrack(
                            track.id,
                            "currentMonthly",
                            v === "" ? "" : Number(v) || 0,
                          )
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === "analysis" && (
          <>
            <div className="grid-two">
              <div className="card">
                <h2>תמונת מצב קיימת</h2>
                <div className="metrics-grid">
                  <Metric
                    icon={<TrendingDown size={16} />}
                    label="רכיב קבועה"
                    value={fmtPercent(currentRiskMix.fixedShare)}
                  />
                  <Metric
                    icon={<TrendingDown size={16} />}
                    label="רכיב משתנה"
                    value={fmtPercent(currentRiskMix.variableShare)}
                  />
                  <Metric
                    icon={<TrendingDown size={16} />}
                    label="רכיב פריים"
                    value={fmtPercent(currentRiskMix.primeShare)}
                  />
                  <Metric
                    icon={<TrendingDown size={16} />}
                    label="חשיפה למדד"
                    value={fmtPercent(currentRiskMix.indexedShare)}
                  />
                </div>
                <div className="note-box mt16">
                  לפי מגבלות הבנקים, לפחות שליש מהתמהיל צריך להיות בריבית קבועה,
                  ועד שני שלישים יכולים להיות בריבית משתנה. האפליקציה מסמנת
                  חריגות או נקודות לבדיקת עומק.
                </div>
              </div>

              <div className="card">
                <h2>אזהרות</h2>
                <div className="list-col">
                  {warnings.length ? (
                    warnings.map((w) => (
                      <div key={w} className="warn-item">
                        <AlertTriangle size={16} />
                        <span>{w}</span>
                      </div>
                    ))
                  ) : (
                    <div className="ok-box">
                      לא זוהו אזהרות מרכזיות בשלב זה.
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="card">
              <h2>פירוט מסלולים קיימים</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>מסלול</th>
                      <th>יתרה</th>
                      <th>ריבית</th>
                      <th>שנים</th>
                      <th>החזר חודשי</th>
                      <th>עלות עתידית</th>
                      <th>קנס יציאה</th>
                      <th>החזר משולם כיום</th>
                    </tr>
                  </thead>
                  <tbody>
                    {computedCurrent.map((track) => (
                      <tr key={track.id}>
                        <td>{trackLabel(track.type)}</td>
                        <td>{fmtCurrency(track.balance)}</td>
                        <td>{fmtPercent(track.rate)}</td>
                        <td>{track.yearsLeft}</td>
                        <td>{fmtCurrency(track.computedMonthly)}</td>
                        <td>{fmtCurrency(track.computedTotal)}</td>
                        <td>{fmtCurrency(track.exitFee)}</td>
                        <td>{fmtCurrency(track.computedMonthly)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {tab === "alternatives" && (
          <>
            <div className="grid-two">
              <div className="card">
                <h2>סביבת ריבית לשימוש בהמלצה</h2>
                <div className="metrics-grid">
                  <Metric
                    icon={<CalendarClock size={16} />}
                    label="פריים"
                    value={fmtPercent(MARKET_RATES.primeBase)}
                  />
                  <Metric
                    icon={<CalendarClock size={16} />}
                    label="קבועה לא צמודה"
                    value={fmtPercent(MARKET_RATES.fixedUnlinked)}
                  />
                  <Metric
                    icon={<CalendarClock size={16} />}
                    label="קבועה צמודה"
                    value={fmtPercent(MARKET_RATES.fixedLinked)}
                  />
                  <Metric
                    icon={<CalendarClock size={16} />}
                    label="משתנה לא צמודה"
                    value={fmtPercent(MARKET_RATES.variableUnlinked)}
                  />
                </div>
              </div>

              <div className="card">
                <h2>השוואת מצב מול חלופה</h2>
                <div className="metrics-grid">
                  <Metric
                    icon={<Wallet size={16} />}
                    label="החזר נוכחי"
                    value={fmtCurrency(currentSummary.totalMonthly)}
                  />
                  <Metric
                    icon={<Wallet size={16} />}
                    label="החזר חלופי"
                    value={fmtCurrency(alternativeSummary.totalMonthly)}
                  />
                  <Metric
                    icon={<TrendingDown size={16} />}
                    label="חיסכון חודשי"
                    value={fmtCurrency(savings.monthly)}
                  />
                  <Metric
                    icon={<TrendingDown size={16} />}
                    label="חיסכון כולל"
                    value={fmtCurrency(savings.total)}
                  />
                </div>
              </div>
            </div>

            <div className="card">
              <h2>חלופה מוצעת לכל מסלול</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>מסלול קיים</th>
                      <th>חלופה מוצעת</th>
                      <th>ריבית חדשה</th>
                      <th>שנים</th>
                      <th>החזר חדש</th>
                      <th>חיסכון חודשי</th>
                      <th>חיסכון כולל</th>
                    </tr>
                  </thead>
                  <tbody>
                    {alternativeTracks.map((track) => (
                      <tr key={track.id}>
                        <td>{trackLabel(track.type)}</td>
                        <td>{trackLabel(track.altType)}</td>
                        <td>{fmtPercent(track.altRate)}</td>
                        <td>{track.altYears}</td>
                        <td>{fmtCurrency(track.altMonthly)}</td>
                        <td>{fmtCurrency(track.monthlySaving)}</td>
                        <td>{fmtCurrency(track.totalSaving)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {tab === "summary" && (
          <div className="grid-two">
            <div className="card">
              <h2>המלצה מסכמת</h2>
              <div className="summary-stack">
                <div className="summary-box">
                  <div className="summary-title">מצב קיים</div>
                  <div className="summary-line">
                    החזר חודשי:{" "}
                    <strong>{fmtCurrency(currentSummary.totalMonthly)}</strong>
                  </div>
                  <div className="summary-line">
                    יחס החזר: <strong>{fmtPercent(ptiCurrent)}</strong>{" "}
                    <RiskPill value={riskLabelCurrent} />
                  </div>
                </div>
                <div className="summary-box alt">
                  <div className="summary-title">חלופה מוצעת</div>
                  <div className="summary-line">
                    החזר חודשי:{" "}
                    <strong>
                      {fmtCurrency(alternativeSummary.totalMonthly)}
                    </strong>
                  </div>
                  <div className="summary-line">
                    יחס החזר: <strong>{fmtPercent(ptiAlt)}</strong>{" "}
                    <RiskPill value={riskLabelAlternative} />
                  </div>
                </div>
              </div>

              <div className="recommendations mt16">
                {recommendationText.map((line) => (
                  <div key={line} className="rec-item">
                    • {line}
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <h2>פרשנות ליועץ</h2>
              <div className="note-box">
                האפליקציה מיועדת לשלב איסוף הנתונים והערכת הכדאיות הראשונית.
                בשלב הבא אפשר לחבר מסד נתונים, לשמור לקוחות, לייצא PDF, להעלות
                דוחות סילוק, ולהזין ריביות שוק מעודכנות דרך ממשק ניהול.
              </div>
              <div className="metrics-grid mt16">
                <Metric
                  icon={<ShieldCheck size={16} />}
                  label="רכיב קבועה בחלופה"
                  value={fmtPercent(altRiskMix.fixedShare)}
                />
                <Metric
                  icon={<ShieldCheck size={16} />}
                  label="רכיב משתנה בחלופה"
                  value={fmtPercent(altRiskMix.variableShare)}
                />
                <Metric
                  icon={<ShieldCheck size={16} />}
                  label="רכיב פריים בחלופה"
                  value={fmtPercent(altRiskMix.primeShare)}
                />
                <Metric
                  icon={<ShieldCheck size={16} />}
                  label="חשיפה למדד בחלופה"
                  value={fmtPercent(altRiskMix.indexedShare)}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const styles = `
html, body, #root {
  margin: 0;
  padding: 0;
  min-height: 100%;
}
* { box-sizing: border-box; }
body {
  font-family: Arial, sans-serif;
  background: #f4f6fb;
  color: #10233c;
}
button, input, select { font: inherit; }
.app-shell { min-height: 100vh; padding: 24px; }
.container { max-width: 1380px; margin: 0 auto; }
.card {
  background: #fff;
  border-radius: 26px;
  padding: 24px;
  box-shadow: 0 10px 35px rgba(15, 23, 42, 0.06);
  margin-bottom: 24px;
}
.compact { padding: 12px; }
.hero {
  display: flex;
  align-items: center;
  gap: 16px;
}
.hero h1 {
  margin: 0 0 8px;
  font-size: 34px;
}
.hero p {
  margin: 0;
  color: #64748b;
  line-height: 1.7;
}
.hero-icon {
  width: 58px;
  height: 58px;
  border-radius: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #0f172a;
  color: #fff;
  flex-shrink: 0;
}
.tabs {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
.tabs button {
  border: 0;
  border-radius: 16px;
  background: #e7edf5;
  color: #24364e;
  padding: 12px 16px;
  cursor: pointer;
}
.tabs button.active {
  background: #0f172a;
  color: #fff;
}
.grid-two {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
}
.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
.track-grid { grid-template-columns: repeat(3, 1fr); }
.field {
  display: flex;
  flex-direction: column;
}
.field label {
  margin-bottom: 8px;
  font-weight: 700;
  color: #334155;
}
.field input,
.field select {
  width: 100%;
  height: 48px;
  border: 1px solid #d9e2ec;
  border-radius: 14px;
  padding: 0 14px;
  background: #fff;
}
.field input:focus,
.field select:focus {
  outline: none;
  border-color: #94a3b8;
  box-shadow: 0 0 0 3px rgba(148, 163, 184, 0.15);
}
.metrics-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
}
.metric {
  background: #f8fbff;
  border-radius: 18px;
  padding: 16px;
}
.metric-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #64748b;
  margin-bottom: 10px;
  font-size: 14px;
}
.metric-value {
  font-size: 22px;
  font-weight: 700;
}
.metric-sub {
  margin-top: 6px;
  color: #64748b;
}
.primary-btn,
.ghost-btn {
  border: 0;
  border-radius: 14px;
  padding: 10px 14px;
  cursor: pointer;
}
.primary-btn {
  background: #0f172a;
  color: white;
}
.ghost-btn {
  background: #eef2f7;
  color: #1f2937;
}
.track-card {
  background: #fbfdff;
  border: 1px solid #edf2f7;
  border-radius: 20px;
  padding: 18px;
  margin-bottom: 16px;
}
.track-card h3,
.card h2 {
  margin-top: 0;
}
.row { display: flex; }
.between { justify-content: space-between; }
.middle { align-items: center; }
.mb12 { margin-bottom: 12px; }
.mb16 { margin-bottom: 16px; }
.mt16 { margin-top: 16px; }
.table-wrap {
  overflow-x: auto;
}
table {
  width: 100%;
  border-collapse: collapse;
}
th, td {
  text-align: right;
  padding: 12px;
  border-bottom: 1px solid #edf2f7;
  white-space: nowrap;
}
.note-box {
  background: #f8fbff;
  border: 1px dashed #cbd5e1;
  border-radius: 18px;
  padding: 16px;
  line-height: 1.8;
  color: #475569;
}
.list-col {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.warn-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  background: #fff7ed;
  color: #7c2d12;
  border: 1px solid #fed7aa;
  border-radius: 16px;
  padding: 14px;
  line-height: 1.7;
}
.ok-box {
  background: #ecfdf5;
  color: #065f46;
  border: 1px solid #a7f3d0;
  border-radius: 16px;
  padding: 14px;
}
.summary-stack {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
.summary-box {
  background: #f8fbff;
  border-radius: 18px;
  padding: 16px;
}
.summary-box.alt {
  background: #eefcf4;
}
.summary-title {
  font-weight: 700;
  margin-bottom: 12px;
}
.summary-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}
.recommendations {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.rec-item {
  background: #f8fbff;
  border-radius: 14px;
  padding: 12px 14px;
  line-height: 1.7;
}
.pill {
  border-radius: 999px;
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 700;
}
.pill.ok { background: #dcfce7; color: #166534; }
.pill.warn { background: #fef3c7; color: #92400e; }
.pill.bad { background: #ffe4e6; color: #9f1239; }
@media (max-width: 1100px) {
  .grid-two,
  .summary-stack,
  .track-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 760px) {
  .app-shell { padding: 14px; }
  .hero { flex-direction: column; align-items: flex-start; }
  .form-grid,
  .metrics-grid { grid-template-columns: 1fr; }
  .hero h1 { font-size: 28px; }
}
`;
