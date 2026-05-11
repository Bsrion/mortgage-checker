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
  SlidersHorizontal,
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
  { value: "fixed_unlinked", label: 'קל"צ / קבועה לא צמודה' },
  { value: "fixed_linked", label: 'ק"צ / קבועה צמודה' },
  { value: "variable_unlinked", label: "משתנה לא צמודה" },
  { value: "variable_linked", label: "משתנה צמודה" },
];

const AMORTIZATION_TYPES = [
  { value: "spitzer", label: "שפיצר" },
  { value: "equal_principal", label: "קרן שווה" },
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

function monthlyRateFromAnnual(annualRate) {
  return (Number(annualRate) || 0) / 100 / 12;
}

function payment(principal, annualRate, years) {
  const p = Number(principal) || 0;
  const r = monthlyRateFromAnnual(annualRate);
  const n = (Number(years) || 0) * 12;
  if (!p || !n) return 0;
  if (r === 0) return p / n;
  return (p * r) / (1 - Math.pow(1 + r, -n));
}

function totalRepayment(principal, annualRate, years) {
  return payment(principal, annualRate, years) * years * 12;
}

function paymentEqualPrincipalFirstMonth(principal, annualRate, years) {
  const p = Number(principal) || 0;
  const n = (Number(years) || 0) * 12;
  if (!p || !n) return 0;
  const principalPart = p / n;
  const interestPart = p * monthlyRateFromAnnual(annualRate);
  return principalPart + interestPart;
}

function paymentEqualPrincipalAverage(principal, annualRate, years) {
  const first = paymentEqualPrincipalFirstMonth(principal, annualRate, years);
  const last = (Number(principal) || 0) / ((Number(years) || 0) * 12 || 1);
  return (first + last) / 2;
}

function yearsFromPaymentSpitzer(principal, annualRate, monthlyPayment) {
  const p = Number(principal) || 0;
  const r = monthlyRateFromAnnual(annualRate);
  const m = Number(monthlyPayment) || 0;
  if (!p || !m) return null;
  if (r === 0) return p / m;
  if (m <= p * r) return null;
  const months = -Math.log(1 - (p * r) / m) / Math.log(1 + r);
  return Number.isFinite(months) ? months : null;
}

function yearsFromPaymentEqualPrincipal(principal, annualRate, monthlyPayment) {
  const p = Number(principal) || 0;
  const r = monthlyRateFromAnnual(annualRate);
  const m = Number(monthlyPayment) || 0;
  if (!p || !m) return null;
  const maxMonths = 360;
  for (let months = 1; months <= maxMonths; months += 1) {
    const principalPart = p / months;
    const firstMonth = principalPart + p * r;
    if (m >= firstMonth) return months;
  }
  return null;
}

function amountFromPaymentSpitzer(monthlyPayment, annualRate, years) {
  const m = Number(monthlyPayment) || 0;
  const r = monthlyRateFromAnnual(annualRate);
  const n = (Number(years) || 0) * 12;
  if (!m || !n) return 0;
  if (r === 0) return m * n;
  return (m * (1 - Math.pow(1 + r, -n))) / r;
}

function amountFromPaymentEqualPrincipal(monthlyPayment, annualRate, years) {
  const m = Number(monthlyPayment) || 0;
  const r = monthlyRateFromAnnual(annualRate);
  const n = (Number(years) || 0) * 12;
  if (!m || !n) return 0;
  return m / (1 / n + r);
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
    return { fixedShare: 0, variableShare: 0, indexedShare: 0, primeShare: 0 };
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

function effectiveRateFromCalculator(form) {
  const trackType = form.trackType;
  let baseRate = 0;

  if (trackType === "prime") {
    baseRate = (Number(form.primeBase) || 0) + (Number(form.primeMargin) || 0);
  } else if (form.useMarketRate) {
    baseRate = marketRateFor(trackType);
  } else {
    baseRate = Number(form.annualRate) || 0;
  }

  if (form.includeStressRate) baseRate += Number(form.stressRateExtra) || 0;
  if (form.includeIndexationBuffer)
    baseRate += Number(form.indexationBuffer) || 0;

  return Math.max(0, baseRate);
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

function Metric({ icon, label, value, sub, formula, explanation }) {
  const [showFormula, setShowFormula] = useState(false);

  return (
    <div className="metric">
      <div className="metric-top">
        <span>{label}</span>
        {icon}
      </div>
      <div className="metric-value">{value}</div>
      {sub ? <div className="metric-sub">{sub}</div> : null}

      {formula ? (
        <div className="formula-wrap">
          <button
            type="button"
            className="formula-btn"
            onClick={() => setShowFormula((v) => !v)}
          >
            {showFormula ? "הסתר נוסחה" : "הצג נוסחה"}
          </button>
          {showFormula ? (
            <div className="formula-box">
              <div className="formula-title">הנוסחה:</div>
              <code>{formula}</code>
              {explanation ? (
                <div className="formula-explanation">{explanation}</div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function CalculatorCheck({ label, checked, onChange }) {
  return (
    <label className="check-row">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

function IsraeliMortgageCalculator() {
  const [mode, setMode] = useState("payment_to_years");
  const [form, setForm] = useState({
    trackType: "fixed_unlinked",
    amortizationType: "spitzer",
    useMarketRate: true,
    annualRate: 4.8,
    primeBase: 5.5,
    primeMargin: -0.5,
    amount: 1000000,
    monthlyPaymentTarget: 6500,
    years: 25,
    includeIndexationBuffer: false,
    indexationBuffer: 0.8,
    includeInsuranceBuffer: false,
    insuranceBuffer: 250,
    includeStressRate: false,
    stressRateExtra: 1,
    variableChangeYears: 5,
  });

  const effectiveRate = useMemo(
    () => effectiveRateFromCalculator(form),
    [form],
  );

  const netMonthlyPayment = useMemo(() => {
    const gross = Number(form.monthlyPaymentTarget) || 0;
    const insurance = form.includeInsuranceBuffer
      ? Number(form.insuranceBuffer) || 0
      : 0;
    return Math.max(0, gross - insurance);
  }, [form]);

  const calculation = useMemo(() => {
    const isEqualPrincipal = form.amortizationType === "equal_principal";

    if (mode === "payment_to_years") {
      const months = isEqualPrincipal
        ? yearsFromPaymentEqualPrincipal(
            form.amount,
            effectiveRate,
            netMonthlyPayment,
          )
        : yearsFromPaymentSpitzer(
            form.amount,
            effectiveRate,
            netMonthlyPayment,
          );

      if (!months) {
        return {
          years: null,
          months: null,
          monthly: netMonthlyPayment,
          total: null,
          amount: Number(form.amount) || 0,
        };
      }

      return {
        amount: Number(form.amount) || 0,
        monthly: netMonthlyPayment,
        months,
        years: months / 12,
        total: (Number(form.monthlyPaymentTarget) || 0) * months,
      };
    }

    if (mode === "years_to_payment") {
      const monthly = isEqualPrincipal
        ? paymentEqualPrincipalFirstMonth(
            form.amount,
            effectiveRate,
            form.years,
          )
        : payment(form.amount, effectiveRate, form.years);

      const grossMonthly =
        monthly +
        (form.includeInsuranceBuffer ? Number(form.insuranceBuffer) || 0 : 0);
      return {
        amount: Number(form.amount) || 0,
        years: Number(form.years) || 0,
        months: (Number(form.years) || 0) * 12,
        monthly: grossMonthly,
        total: grossMonthly * ((Number(form.years) || 0) * 12),
      };
    }

    const amount = isEqualPrincipal
      ? amountFromPaymentEqualPrincipal(
          netMonthlyPayment,
          effectiveRate,
          form.years,
        )
      : amountFromPaymentSpitzer(netMonthlyPayment, effectiveRate, form.years);

    return {
      amount,
      years: Number(form.years) || 0,
      months: (Number(form.years) || 0) * 12,
      monthly: Number(form.monthlyPaymentTarget) || 0,
      total:
        (Number(form.monthlyPaymentTarget) || 0) *
        ((Number(form.years) || 0) * 12),
    };
  }, [mode, form, effectiveRate, netMonthlyPayment]);

  const warnings = useMemo(() => {
    const list = [];
    if (form.trackType === "prime")
      list.push("במסלול פריים התוצאה רגישה לשינויים בריבית בנק ישראל.");
    if (
      form.trackType === "fixed_linked" ||
      form.trackType === "variable_linked"
    )
      list.push(
        "זהו מסלול צמוד מדד, ולכן הקרן וההחזר עלולים לעלות לאורך השנים.",
      );
    if (
      form.trackType === "variable_unlinked" ||
      form.trackType === "variable_linked"
    )
      list.push(
        `במסלול משתנה כדאי לשים לב לתדירות שינוי הריבית: כל ${form.variableChangeYears} שנים.`,
      );
    if (calculation.years && calculation.years > 30)
      list.push(
        "התוצאה חורגת מ-30 שנה — כדאי לבדוק הגדלת החזר או הורדת ריבית.",
      );
    if (mode === "payment_to_years" && !calculation.months)
      list.push(
        "ההחזר שהוזן נמוך מדי ביחס לסכום ולריבית ולכן לא מכסה את ההלוואה.",
      );
    return list;
  }, [form, calculation, mode]);

  const friendlyModeLabel =
    mode === "payment_to_years"
      ? "מחשבים כמה שנים צריך לפי החזר חודשי"
      : mode === "years_to_payment"
        ? "מחשבים החזר חודשי לפי מספר שנים"
        : "מחשבים כמה אפשר ללוות לפי שנים והחזר";

  return (
    <div className="card calculator-card">
      <div className="row between middle mb16 wrap-gap">
        <div>
          <h2 className="no-margin">מחשבון ישראלי מלא</h2>
          <p className="calculator-subtitle">
            פריים, קל״צ, ק״צ, משתנה צמודה, משתנה לא צמודה, שפיצר וקרן שווה.
          </p>
        </div>
        <div className="calculator-badge">Israeli Mortgage Calculator</div>
      </div>

      <div className="mini-tabs mb16">
        <button
          className={mode === "payment_to_years" ? "active" : ""}
          onClick={() => setMode("payment_to_years")}
        >
          החזר ➜ שנים
        </button>
        <button
          className={mode === "years_to_payment" ? "active" : ""}
          onClick={() => setMode("years_to_payment")}
        >
          שנים ➜ החזר
        </button>
        <button
          className={mode === "payment_and_years_to_amount" ? "active" : ""}
          onClick={() => setMode("payment_and_years_to_amount")}
        >
          החזר + שנים ➜ סכום
        </button>
      </div>

      <div className="note-box mb16">{friendlyModeLabel}</div>

      <div className="calculator-grid">
        <div className="calculator-panel">
          <div className="form-grid">
            <SelectField
              label="סוג מסלול"
              value={form.trackType}
              onChange={(v) => setForm((s) => ({ ...s, trackType: v }))}
              options={TRACK_TYPES}
            />
            <SelectField
              label="שיטת סילוק"
              value={form.amortizationType}
              onChange={(v) => setForm((s) => ({ ...s, amortizationType: v }))}
              options={AMORTIZATION_TYPES}
            />

            <CalculatorCheck
              label="השתמש בריבית שוק מובנית"
              checked={form.useMarketRate}
              onChange={(checked) =>
                setForm((s) => ({ ...s, useMarketRate: checked }))
              }
            />

            {form.trackType === "prime" ? (
              <>
                <Field
                  label="ריבית פריים נוכחית"
                  value={form.primeBase}
                  onChange={(v) =>
                    setForm((s) => ({ ...s, primeBase: Number(v) || 0 }))
                  }
                />
                <Field
                  label="מרווח מהפריים"
                  value={form.primeMargin}
                  onChange={(v) =>
                    setForm((s) => ({ ...s, primeMargin: Number(v) || 0 }))
                  }
                  placeholder="למשל -0.5"
                />
              </>
            ) : !form.useMarketRate ? (
              <Field
                label="ריבית שנתית"
                value={form.annualRate}
                onChange={(v) =>
                  setForm((s) => ({ ...s, annualRate: Number(v) || 0 }))
                }
              />
            ) : (
              <div className="metric compact-metric">
                <div className="metric-top">
                  <span>ריבית שוק משמשת לחישוב</span>
                  <SlidersHorizontal size={16} />
                </div>
                <div className="metric-value">
                  {fmtPercent(marketRateFor(form.trackType))}
                </div>
              </div>
            )}

            {(mode === "payment_to_years" || mode === "years_to_payment") && (
              <Field
                label="סכום הלוואה"
                value={form.amount}
                onChange={(v) =>
                  setForm((s) => ({ ...s, amount: Number(v) || 0 }))
                }
              />
            )}

            {(mode === "payment_to_years" ||
              mode === "payment_and_years_to_amount") && (
              <Field
                label="החזר חודשי"
                value={form.monthlyPaymentTarget}
                onChange={(v) =>
                  setForm((s) => ({
                    ...s,
                    monthlyPaymentTarget: Number(v) || 0,
                  }))
                }
              />
            )}

            {(mode === "years_to_payment" ||
              mode === "payment_and_years_to_amount") && (
              <Field
                label="שנים"
                value={form.years}
                onChange={(v) =>
                  setForm((s) => ({ ...s, years: Number(v) || 0 }))
                }
              />
            )}

            {(form.trackType === "variable_unlinked" ||
              form.trackType === "variable_linked") && (
              <Field
                label="שינוי ריבית כל כמה שנים"
                value={form.variableChangeYears}
                onChange={(v) =>
                  setForm((s) => ({
                    ...s,
                    variableChangeYears: Number(v) || 0,
                  }))
                }
              />
            )}
          </div>

          <div className="checks-box">
            <CalculatorCheck
              label="הוסף כרית למדד / התייקרות"
              checked={form.includeIndexationBuffer}
              onChange={(checked) =>
                setForm((s) => ({ ...s, includeIndexationBuffer: checked }))
              }
            />
            {form.includeIndexationBuffer ? (
              <Field
                label="תוספת ריבית להערכה"
                value={form.indexationBuffer}
                onChange={(v) =>
                  setForm((s) => ({ ...s, indexationBuffer: Number(v) || 0 }))
                }
              />
            ) : null}

            <CalculatorCheck
              label="נכה ביטוחים מההחזר"
              checked={form.includeInsuranceBuffer}
              onChange={(checked) =>
                setForm((s) => ({ ...s, includeInsuranceBuffer: checked }))
              }
            />
            {form.includeInsuranceBuffer ? (
              <Field
                label="ביטוחים חודשיים משוערים"
                value={form.insuranceBuffer}
                onChange={(v) =>
                  setForm((s) => ({ ...s, insuranceBuffer: Number(v) || 0 }))
                }
              />
            ) : null}

            <CalculatorCheck
              label="בדיקת לחץ: הוסף עליית ריבית"
              checked={form.includeStressRate}
              onChange={(checked) =>
                setForm((s) => ({ ...s, includeStressRate: checked }))
              }
            />
            {form.includeStressRate ? (
              <Field
                label="תוספת לריבית בבדיקת לחץ"
                value={form.stressRateExtra}
                onChange={(v) =>
                  setForm((s) => ({ ...s, stressRateExtra: Number(v) || 0 }))
                }
              />
            ) : null}
          </div>
        </div>

        <div className="calculator-results">
          <div className="calculator-screen">
            <div className="screen-label">ריבית אפקטיבית לחישוב</div>
            <div className="screen-main">{fmtPercent(effectiveRate)}</div>
            <div className="screen-label">מסלול נבחר</div>
            <div className="screen-secondary">{trackLabel(form.trackType)}</div>
          </div>

          <div className="metrics-grid">
            <Metric
              icon={<Wallet size={16} />}
              label="סכום"
              value={calculation.amount ? fmtCurrency(calculation.amount) : "—"}
              formula={
                mode === "payment_and_years_to_amount"
                  ? form.amortizationType === "equal_principal"
                    ? "סכום ≈ החזר חודשי / (1/n + r)"
                    : "סכום = החזר חודשי × (1 - (1+r)^-n) / r"
                  : "זהו ערך קלט או סכום מחושב לפי מצב המחשבון"
              }
              explanation={`r = ריבית חודשית, n = מספר חודשי ההלוואה`}
            />
            <Metric
              icon={<Calculator size={16} />}
              label="החזר חודשי"
              value={
                calculation.monthly ? fmtCurrency(calculation.monthly) : "—"
              }
              formula={
                mode === "years_to_payment"
                  ? form.amortizationType === "equal_principal"
                    ? "החזר ראשון = קרן חודשית + (יתרה × ריבית חודשית)"
                    : "החזר חודשי = P × r / (1 - (1+r)^-n)"
                  : "זהו ערך קלט או החזר נטו/ברוטו לפי מצב המחשבון"
              }
              explanation={`P = סכום ההלוואה, r = ריבית חודשית, n = מספר חודשים`}
            />
            <Metric
              icon={<CalendarClock size={16} />}
              label="שנים"
              value={
                calculation.years
                  ? `${Math.round(calculation.years * 100) / 100}`
                  : "—"
              }
              formula={
                mode === "payment_to_years"
                  ? form.amortizationType === "equal_principal"
                    ? "נבדק מספר החודשים המינימלי שבו ההחזר החודשי מכסה את ההחזר הראשון"
                    : "n = -ln(1 - P×r/M) / ln(1+r), ואז שנים = n/12"
                  : "זהו ערך קלט או מספר שנים שמתקבל מהחישוב"
              }
              explanation={`P = סכום הלוואה, r = ריבית חודשית, M = החזר חודשי`}
            />
            <Metric
              icon={<CircleDollarSign size={16} />}
              label="תשלום כולל"
              value={calculation.total ? fmtCurrency(calculation.total) : "—"}
              formula="תשלום כולל ≈ החזר חודשי × מספר חודשי ההלוואה"
              explanation="זהו חישוב הערכתי פשוט, ללא פירוק מלא לחודשי מדד/שינויי ריבית עתידיים."
            />
          </div>

          <div className="note-box mt16">
            {form.amortizationType === "equal_principal"
              ? "בקרן שווה ההחזר מתחיל גבוה יותר ויורד עם הזמן. התוצאה כאן מתייחסת בעיקר להחזר הראשון או ליכולת כיסוי."
              : "בשפיצר ההחזר החודשי מחושב כהחזר קבוע לאורך התקופה, בכפוף לשינויים בריבית או מדד במסלולים רלוונטיים."}
          </div>

          <div className="calculator-notes mt16">
            {warnings.length ? (
              warnings.map((item) => <div key={item}>• {item}</div>)
            ) : (
              <div>• לא זוהו הערות מיוחדות למסלול שנבחר.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState("input");
  const [showQuickCalculator, setShowQuickCalculator] = useState(false);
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

  const computedCurrent = useMemo(
    () =>
      tracks.map((t) => ({
        ...t,
        computedMonthly: currentTrackMonthly(t),
        computedTotal: currentTrackTotal(t),
      })),
    [tracks],
  );
  const alternativeTracks = useMemo(
    () => computedCurrent.map((t) => buildAlternative(t, client)),
    [computedCurrent, client],
  );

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

  const updateClient = (key, value) =>
    setClient((prev) => ({ ...prev, [key]: value }));
  const updateTrack = (id, key, value) =>
    setTracks((prev) =>
      prev.map((track) =>
        track.id === id ? { ...track, [key]: value } : track,
      ),
    );
  const addTrack = () =>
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
  const removeTrack = (id) =>
    setTracks((prev) => prev.filter((track) => track.id !== id));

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
            className={showQuickCalculator ? "active" : ""}
            onClick={() => setShowQuickCalculator((v) => !v)}
          >
            מחשבון ישראלי
          </button>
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

        {showQuickCalculator && <IsraeliMortgageCalculator />}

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
                    formula="יתרה כוללת = סכום כל היתרות בכל המסלולים"
                  />
                  <Metric
                    icon={<Calculator size={16} />}
                    label="החזר חודשי נוכחי"
                    value={fmtCurrency(currentSummary.totalMonthly)}
                    formula="החזר חודשי נוכחי = סכום כל ההחזרים החודשיים של כל המסלולים"
                  />
                  <Metric
                    icon={<CircleDollarSign size={16} />}
                    label="עלות עתידית משוערת"
                    value={fmtCurrency(currentSummary.totalCost)}
                    formula="עלות עתידית = סכום העלות העתידית של כל מסלול + קנסות יציאה"
                  />
                  <Metric
                    icon={<ShieldCheck size={16} />}
                    label="יחס החזר נוכחי"
                    value={fmtPercent(ptiCurrent)}
                    sub={riskLabelCurrent}
                    formula="יחס החזר = (החזר חודשי כולל / הכנסה חודשית) × 100"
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
                    formula="החזר נוכחי = סכום כל ההחזרים החודשיים בתמהיל הקיים"
                  />
                  <Metric
                    icon={<Wallet size={16} />}
                    label="החזר חלופי"
                    value={fmtCurrency(alternativeSummary.totalMonthly)}
                    formula="החזר חלופי = סכום כל ההחזרים החודשיים בתמהיל החלופי"
                  />
                  <Metric
                    icon={<TrendingDown size={16} />}
                    label="חיסכון חודשי"
                    value={fmtCurrency(savings.monthly)}
                    formula="חיסכון חודשי = החזר נוכחי - החזר חלופי"
                  />
                  <Metric
                    icon={<TrendingDown size={16} />}
                    label="חיסכון כולל"
                    value={fmtCurrency(savings.total)}
                    formula="חיסכון כולל = עלות עתידית נוכחית - עלות עתידית חלופית"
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
.tabs,
.mini-tabs {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
.tabs button,
.mini-tabs button {
  border: 0;
  border-radius: 16px;
  background: #e7edf5;
  color: #24364e;
  padding: 12px 16px;
  cursor: pointer;
}
.tabs button.active,
.mini-tabs button.active {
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
.compact-metric {
  grid-column: span 2;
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
.card h2,
.no-margin {
  margin-top: 0;
}
.row { display: flex; }
.between { justify-content: space-between; }
.middle { align-items: center; }
.wrap-gap { gap: 12px; flex-wrap: wrap; }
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
.list-col,
.calculator-notes {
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
.calculator-card {
  background: linear-gradient(180deg, #ffffff 0%, #f8fbff 100%);
  border: 1px solid #e5edf6;
}
.calculator-subtitle {
  margin: 8px 0 0;
  color: #64748b;
  line-height: 1.7;
}
.calculator-badge {
  background: #0f172a;
  color: #fff;
  border-radius: 999px;
  padding: 10px 14px;
  font-size: 13px;
  font-weight: 700;
}
.calculator-grid {
  display: grid;
  grid-template-columns: 1.1fr 0.9fr;
  gap: 20px;
}
.calculator-panel,
.calculator-results {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.checks-box {
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: #fff;
  border: 1px solid #e6edf5;
  border-radius: 18px;
  padding: 16px;
}
.check-row {
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 700;
  color: #24364e;
}
.check-row input {
  width: 18px;
  height: 18px;
}
.calculator-screen {
  background: #0f172a;
  color: #fff;
  border-radius: 22px;
  padding: 20px;
  box-shadow: inset 0 0 0 1px rgba(255,255,255,0.08);
}
.screen-label {
  font-size: 13px;
  color: #cbd5e1;
  margin-bottom: 6px;
}
.screen-main {
  font-size: 34px;
  font-weight: 800;
  margin-bottom: 14px;
}
.screen-secondary {
  font-size: 24px;
  font-weight: 700;
}
.formula-wrap {
  margin-top: 12px;
}
.formula-btn {
  border: 0;
  background: #e2e8f0;
  color: #0f172a;
  border-radius: 12px;
  padding: 8px 12px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 700;
}
.formula-box {
  margin-top: 10px;
  background: #f8fafc;
  border: 1px dashed #cbd5e1;
  border-radius: 14px;
  padding: 12px;
}
.formula-title {
  font-weight: 700;
  margin-bottom: 8px;
}
.formula-box code {
  display: block;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: Menlo, Monaco, Consolas, monospace;
  font-size: 13px;
  direction: ltr;
  text-align: left;
}
.formula-explanation {
  margin-top: 8px;
  color: #475569;
  line-height: 1.6;
}
@media (max-width: 1100px) {
  .grid-two,
  .summary-stack,
  .track-grid,
  .calculator-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 760px) {
  .app-shell { padding: 14px; }
  .hero { flex-direction: column; align-items: flex-start; }
  .form-grid,
  .metrics-grid { grid-template-columns: 1fr; }
  .compact-metric { grid-column: span 1; }
  .hero h1 { font-size: 28px; }
}
`;
